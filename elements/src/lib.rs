mod declaration;

/// Content-addressed modules and the places that display them.
#[plexus::activation]
pub mod elements {
    use futures::{Stream, StreamExt, channel::mpsc, stream};
    use plexus::store::{Row, Store};
    use sha2::{Digest, Sha256};
    use std::collections::{BTreeMap, BTreeSet};
    use std::{cell::RefCell, sync::Arc};

    pub struct Kept {
        pub version: String,
    }
    pub struct Element {
        pub name: String,
        pub versions: Vec<String>,
    }
    pub struct Placed {
        pub at: String,
        pub element: String,
        pub version: String,
        pub pin: Option<String>,
        pub props: String,
        pub uses: Vec<String>,
    }
    pub struct PageState {
        pub places: Vec<Placed>,
    }
    pub enum ElementsError {
        Invalid(String),
        UnknownMethod(String),
        Missing(String),
        Storage(String),
    }
    pub struct Elements {
        store: Store,
        methods: BTreeSet<String>,
        readers: RefCell<Vec<mpsc::UnboundedSender<Arc<PageState>>>>,
    }

    impl From<plexus::store::Error> for ElementsError {
        fn from(e: plexus::store::Error) -> Self {
            Self::Storage(e.to_string())
        }
    }

    fn placed(row: &Row) -> plexus::store::Result<Placed> {
        let uses: String = row.get(5)?;
        Ok(Placed {
            at: row.get(0)?,
            element: row.get(1)?,
            version: row.get(2)?,
            pin: row.get(3)?,
            props: row.get(4)?,
            uses: serde_json::from_str(&uses).map_err(|e| plexus::store::Error(e.to_string()))?,
        })
    }

    impl Elements {
        pub fn new(interfaces: &[&str]) -> Self {
            let mut methods = BTreeSet::new();
            for ir in interfaces {
                let ir: serde_json::Value = serde_json::from_str(ir).expect("generated interface");
                let namespace = ir["activation"].as_str().unwrap();
                for m in ir["methods"].as_array().unwrap() {
                    methods.insert(format!("{namespace}.{}", m["name"].as_str().unwrap()));
                }
            }
            Self {
                store: Store::open("elements", include_str!("schema.sql")),
                methods,
                readers: RefCell::default(),
            }
        }

        fn snapshot(&self) -> PageState {
            PageState {
                places: self
                    .store
                    .query("SELECT * FROM resolved ORDER BY at", &[], placed)
                    .expect("read the page"),
            }
        }

        fn changed(&self) {
            let mut readers = self.readers.borrow_mut();
            if !readers.is_empty() {
                let page = Arc::new(self.snapshot());
                readers.retain(|tx| tx.unbounded_send(page.clone()).is_ok());
            }
        }

        /// Keep a module and move its name to this version.
        pub async fn put(&self, name: String, module: String) -> Result<Kept, ElementsError> {
            let uses = crate::declaration::uses(&module)?;
            for entry in &uses {
                if !self.methods.contains(entry) {
                    return Err(ElementsError::UnknownMethod(entry.clone()));
                }
            }
            let version = format!("{:x}", Sha256::digest(module.as_bytes()));
            let name = name.into();
            let hash: plexus::store::Value = version.as_str().into();
            let moved = self.store.transaction(|db| {
                let head: Option<String> = db.query_one(
                    "SELECT version FROM history WHERE name=? ORDER BY seq DESC LIMIT 1",
                    std::slice::from_ref(&name),
                    |r| r.get(0),
                )?;
                if head.as_ref() == Some(&version) {
                    return Ok(false);
                }
                db.execute(
                    "INSERT OR IGNORE INTO module VALUES (?, ?, ?)",
                    &[
                        hash.clone(),
                        module.into(),
                        serde_json::to_string(&uses).unwrap().into(),
                    ],
                )?;
                // Re-putting an older version promotes the existing association.
                db.execute(
                    "INSERT OR REPLACE INTO history(name, version) VALUES (?, ?)",
                    &[name.clone(), hash],
                )?;
                db.query_one(
                    "SELECT EXISTS(SELECT 1 FROM place WHERE element=? AND pin IS NULL)",
                    &[name],
                    |r| r.get(0),
                )
                .map(Option::unwrap)
            })?;
            if moved {
                self.changed();
            }
            Ok(Kept { version })
        }

        /// Fill a place, optionally pinning one version of that name.
        pub async fn place(
            &self,
            at: String,
            element: String,
            version: Option<String>,
            props: String,
        ) -> Result<Placed, ElementsError> {
            serde_json::from_str::<serde_json::Value>(&props)
                .map_err(|e| ElementsError::Invalid(e.to_string()))?;
            if self
                .store
                .query_one(
                    "SELECT 1 FROM history WHERE name=?1 AND (?2 IS NULL OR version=?2) LIMIT 1",
                    &[element.as_str().into(), version.as_deref().into()],
                    |_| Ok(()),
                )?
                .is_none()
            {
                return Err(ElementsError::Missing(version.unwrap_or(element)));
            }
            let changed = self.store.execute(
                "INSERT INTO place VALUES (?1, ?2, ?3, ?4) ON CONFLICT(at) DO UPDATE SET
                 element=?2, pin=?3, props=?4 WHERE element!=?2 OR pin IS NOT ?3 OR props!=?4",
                &[
                    at.as_str().into(),
                    element.into(),
                    version.into(),
                    props.into(),
                ],
            )?;
            if changed > 0 {
                self.changed();
            }
            Ok(self
                .store
                .query_one("SELECT * FROM resolved WHERE at=?", &[at.into()], placed)?
                .unwrap())
        }

        /// The initial page and each subsequent change, in commit order.
        pub fn page(&self) -> impl Stream<Item = PageState> {
            let (tx, rx) = mpsc::unbounded();
            let mut readers = self.readers.borrow_mut();
            readers.retain(|tx| !tx.is_closed());
            readers.push(tx);
            stream::iter([self.snapshot()]).chain(rx.map(|page| (*page).clone()))
        }

        /// Read the exact text kept under this SHA-256.
        pub async fn module(&self, version: String) -> Result<String, ElementsError> {
            self.store
                .query_one(
                    "SELECT source FROM module WHERE version=?",
                    &[version.as_str().into()],
                    |r| r.get(0),
                )?
                .ok_or(ElementsError::Missing(version))
        }

        /// List every name with its most recently put version first.
        pub async fn list(&self) -> Vec<Element> {
            let mut names = BTreeMap::<String, Vec<String>>::new();
            for (name, version) in self
                .store
                .query(
                    "SELECT name, version FROM history ORDER BY name, seq DESC",
                    &[],
                    |r| Ok((r.get(0)?, r.get(1)?)),
                )
                .expect("read the history")
            {
                names.entry(name).or_default().push(version);
            }
            names
                .into_iter()
                .map(|(name, versions)| Element { name, versions })
                .collect()
        }
    }
}
