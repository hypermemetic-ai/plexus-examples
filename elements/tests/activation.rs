use elements::elements::{Elements, ElementsError, IR};
use futures::{FutureExt, StreamExt, executor::block_on};

const HEAT: &str = "export const uses = ['kiln.heat'];";
const CHANGED: &str = "export const uses = ['kiln.heat']; // warmer";

fn service() -> Elements {
    Elements::new(&[IR, kiln::kiln::IR])
}

#[test]
fn two_versions() {
    block_on(async {
        let e = service();
        let first = e.put("heat".into(), HEAT.into()).await.unwrap().version;
        let next = e.put("heat".into(), CHANGED.into()).await.unwrap().version;
        assert_eq!(e.list().await[0].versions, [next.clone(), first.clone()]);
        assert_eq!(e.module(first).await.unwrap(), HEAT);
        assert_eq!(e.module(next).await.unwrap(), CHANGED);
    })
}

#[test]
fn same_text_twice() {
    block_on(async {
        let e = service();
        let first = e.put("heat".into(), HEAT.into()).await.unwrap().version;
        assert_eq!(
            first,
            "688f11057589e4a4d623559b091179142475f7f3536f221f7c42d6b2d7a73c6d"
        );
        assert_eq!(
            e.put("heat".into(), HEAT.into()).await.unwrap().version,
            first
        );
        assert_eq!(e.list().await[0].versions, [first]);
    })
}

#[test]
fn a_typo() {
    block_on(async {
        let e = service();
        e.put("heat".into(), HEAT.into()).await.unwrap();
        let before = serde_json::to_value(e.list().await).unwrap();
        let code = "// export const uses = [];\nexport const uses = ['kiln.haet'];";
        assert!(matches!(e.put("heat".into(), code.into()).await,
            Err(ElementsError::UnknownMethod(m)) if m == "kiln.haet"));
        assert_eq!(serde_json::to_value(e.list().await).unwrap(), before);
    })
}

#[test]
fn following() {
    block_on(async {
        let e = service();
        let mut page = Box::pin(e.page());
        assert!(page.next().await.unwrap().places.is_empty());
        let keep = e.put("heat".into(), HEAT.into()).await.unwrap();
        assert!(page.next().now_or_never().is_none());
        e.place("heat".into(), "heat".into(), None, "{}".into())
            .await
            .unwrap();
        let next = e.put("heat".into(), CHANGED.into()).await.unwrap();
        assert_eq!(page.next().await.unwrap().places[0].version, keep.version);
        assert_eq!(page.next().await.unwrap().places[0].version, next.version);
        e.put("heat".into(), CHANGED.into()).await.unwrap();
        assert!(page.next().now_or_never().is_none());
        e.put("heat".into(), HEAT.into()).await.unwrap();
        assert_eq!(page.next().await.unwrap().places[0].version, keep.version);
        assert_eq!(e.list().await[0].versions, [keep.version, next.version]);
    })
}

#[test]
fn pinned() {
    block_on(async {
        let e = service();
        let pin = e.put("heat".into(), HEAT.into()).await.unwrap().version;
        e.place("heat".into(), "heat".into(), Some(pin.clone()), "{}".into())
            .await
            .unwrap();
        let mut page = Box::pin(e.page());
        assert_eq!(page.next().await.unwrap().places[0].version, pin);
        let next = e.put("heat".into(), CHANGED.into()).await.unwrap();
        assert!(page.next().now_or_never().is_none());
        assert_eq!(
            Box::pin(e.page()).next().await.unwrap().places[0].version,
            pin
        );
        e.place("heat".into(), "heat".into(), None, "{}".into())
            .await
            .unwrap();
        assert_eq!(page.next().await.unwrap().places[0].version, next.version);
    })
}

#[test]
fn a_slow_reader_receives_each_change_in_order() {
    block_on(async {
        let e = service();
        e.put("note".into(), "export const uses = [];".into())
            .await
            .unwrap();
        let mut page = Box::pin(e.page());
        for n in 0..70 {
            e.place("note".into(), "note".into(), None, n.to_string())
                .await
                .unwrap();
        }
        assert!(page.next().await.unwrap().places.is_empty());
        for n in 0..70 {
            assert_eq!(page.next().await.unwrap().places[0].props, n.to_string());
        }
        assert!(page.next().now_or_never().is_none());
    })
}

#[test]
fn a_comment_is_listed_and_taken_away() {
    block_on(async {
        let e = service();
        let kept = e
            .comment("log".into(), "log".into(), "vent".into(), "check".into())
            .await
            .unwrap();
        assert_eq!(e.comments().await.iter().map(|c| c.id).collect::<Vec<_>>(), [kept.id]);
        assert!(e.uncomment(kept.id).await.unwrap());
        assert!(e.comments().await.is_empty());
        assert!(matches!(e.uncomment(kept.id).await, Err(ElementsError::Missing(_))));
    })
}
