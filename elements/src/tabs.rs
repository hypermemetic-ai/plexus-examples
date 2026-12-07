use crate::elements::{Ask, ElementsError, OpenPage};
use futures::{
    Stream, StreamExt,
    channel::{mpsc, oneshot},
};
use plexus::Json;
use std::{
    collections::BTreeMap,
    sync::{Arc, Mutex},
    time::Duration,
};

type Answer = Result<Json, ElementsError>;

struct Tab {
    url: String,
    asks: mpsc::UnboundedSender<Ask>,
    waiting: BTreeMap<u32, oneshot::Sender<Answer>>,
}

#[derive(Default)]
struct Registry {
    tabs: BTreeMap<String, Tab>,
    serial: u32,
}

#[derive(Default, Clone)]
pub(crate) struct Tabs(Arc<Mutex<Registry>>);

struct Cleanup<F: FnMut()>(F);
impl<F: FnMut()> Drop for Cleanup<F> {
    fn drop(&mut self) {
        (self.0)()
    }
}

fn closed(tab: &str) -> ElementsError {
    ElementsError::Missing(format!("page {tab} is closed"))
}

impl Tabs {
    pub fn follow(
        &self,
        id: String,
        url: String,
    ) -> Result<impl Stream<Item = Ask> + use<>, ElementsError> {
        let (asks, stream) = mpsc::unbounded();
        let mut registry = self.0.lock().unwrap();
        if registry.tabs.contains_key(&id) {
            return Err(ElementsError::Invalid("duplicate page id".into()));
        }
        registry.tabs.insert(
            id.clone(),
            Tab {
                url,
                asks,
                waiting: BTreeMap::new(),
            },
        );
        let tabs = self.clone();
        let lifetime = Cleanup(move || {
            tabs.0.lock().unwrap().tabs.remove(&id);
        });
        Ok(stream.map(move |ask| {
            let _alive = &lifetime;
            ask
        }))
    }

    pub fn list(&self) -> Vec<OpenPage> {
        self.0
            .lock()
            .unwrap()
            .tabs
            .iter()
            .map(|(id, tab)| OpenPage {
                id: id.clone(),
                url: tab.url.clone(),
            })
            .collect()
    }

    pub async fn ask(&self, id: &str, action: &str, body: Json) -> Answer {
        let (send, answer) = oneshot::channel();
        let serial = {
            let mut registry = self.0.lock().unwrap();
            registry.serial = registry
                .serial
                .checked_add(1)
                .ok_or_else(|| ElementsError::Invalid("request ids exhausted".into()))?;
            let serial = registry.serial;
            let tab = registry.tabs.get_mut(id).ok_or_else(|| closed(id))?;
            tab.asks
                .unbounded_send(Ask {
                    serial,
                    action: action.into(),
                    body,
                })
                .map_err(|_| closed(id))?;
            tab.waiting.insert(serial, send);
            serial
        };
        let _pending = Cleanup(|| {
            if let Some(tab) = self.0.lock().unwrap().tabs.get_mut(id) {
                tab.waiting.remove(&serial);
            }
        });
        tokio::time::timeout(Duration::from_secs(10), answer)
            .await
            .map_err(|_| ElementsError::Invalid(format!("page {id} did not answer")))?
            .map_err(|_| closed(id))?
    }

    pub fn reply(&self, id: &str, serial: u32, answer: Answer) -> Result<(), ElementsError> {
        let mut registry = self.0.lock().unwrap();
        let tab = registry.tabs.get_mut(id).ok_or_else(|| closed(id))?;
        let pending = tab
            .waiting
            .remove(&serial)
            .ok_or_else(|| ElementsError::Missing(format!("request {serial}")))?;
        let _ = pending.send(answer);
        Ok(())
    }
}
