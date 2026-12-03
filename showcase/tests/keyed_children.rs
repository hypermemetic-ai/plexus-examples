use plexus::{Caller, Connection, Place, Remote, Server, pair};
use serde_json::{Value, json};
use showcase::f12_children::{commits, project, tickets};
use std::sync::Arc;

fn connect(server: Server, caller: &str) -> Connection {
    let (near, far) = pair();
    tokio::spawn(Arc::new(server).serve_as(far, Caller::new(caller)));
    let (conn, drive) = Connection::new(near, None);
    tokio::spawn(drive);
    conn
}

fn tickets(keys: impl IntoIterator<Item = (String, String)>) -> Connection {
    let projects = keys.into_iter().map(|(user, name)| {
        let project = project::Project { description: format!("{user}'s {name}") };
        ((user, name), project)
    }).collect();
    let mut server = Server::new();
    tickets::serve(tickets::Tickets::new(projects).unwrap(), &mut server, "parent");
    connect(server, "ada")
}

async fn page(conn: &Connection, method: &str, params: Value) -> tickets::ProjectPage {
    let answer = conn.call(method, params).await.unwrap();
    serde_json::from_str(answer.get()).unwrap()
}

#[test]
fn discovery_requires_addressable_project_keys() {
    for (user, name) in [("", "laptop"), ("ada", "line\nbreak")] {
        let project = project::Project { description: String::new() };
        let entries = [((user.to_owned(), name.to_owned()), project)].into();
        assert!(matches!(tickets::Tickets::new(entries), Err(e) if e.kind() == std::io::ErrorKind::InvalidInput));
    }
}

#[tokio::test]
async fn escaped_project_keys_round_trip_from_discovery_without_aliases() {
    let names = ["a,b", "a%2Cb", "b=c", "[x]", "résumé.txt", "😀%"];
    let conn = tickets(names.map(|name| ("ada".into(), name.into())));
    let found = page(&conn, "parent.projects", json!({"limit":50})).await;
    let mut listed: Vec<_> = found.items.iter().map(|k| k.name.as_str()).collect();
    listed.sort();
    let mut expected = names;
    expected.sort();
    assert_eq!(listed, expected);
    for name in listed {
        let encoded = plexus::ContextKeys::encode_value(name).unwrap();
        let answer = conn.call(&format!("parent.project[user=ada,name={encoded}].read"), ()).await.unwrap();
        assert_eq!(serde_json::from_str::<String>(answer.get()).unwrap(), format!("ada's {name}"));
    }
}

#[tokio::test]
async fn two_keys_select_a_project_or_return_its_typed_refusal() {
    let conn = tickets([("ada".into(), "laptop".into()), ("ben".into(), "laptop".into())]);
    let answer = conn.call("parent.project[user=ada,name=laptop].read", ()).await.unwrap();
    assert_eq!(answer.get(), r#""ada's laptop""#);
    for (user, name) in [("ada", "phone"), ("ben", "laptop")] {
        let path = format!("parent.project[user={user},name={name}].read");
        let err = conn.call(&path, ()).await.unwrap_err();
        assert_eq!(err.code(), Some("no-such-project"));
        assert_eq!(err.data().unwrap(), json!(format!("{user}/{name}")).to_string());
    }
    let tree = conn.call("_tree", ()).await.unwrap();
    let places: Vec<Place> = serde_json::from_str(tree.get()).unwrap();
    assert_eq!(places.iter().map(|p| p.place.as_str()).collect::<Vec<_>>(),
               ["parent", "parent.commits", "parent.project"]);
}

#[tokio::test]
async fn search_by_user_pages_only_matching_visible_pairs() {
    let conn = tickets(["ada", "ben", "public"].into_iter().flat_map(|user| {
        ["laptop", "phone"].map(|name| (user.into(), name.into()))
    }));
    let first = page(&conn, "parent.search-projects", json!({"user": "ada", "limit": 1})).await;
    assert_eq!(first.items.len(), 1);
    assert_eq!((&*first.items[0].user, &*first.items[0].name), ("ada", "laptop"));
    let second = page(&conn, "parent.search-projects",
        json!({"user": "ada", "after": first.next.unwrap(), "limit": 1})).await;
    assert_eq!(second.items.len(), 1);
    assert_eq!((&*second.items[0].user, &*second.items[0].name), ("ada", "phone"));
    assert!(second.next.is_none());
    let hidden = page(&conn, "parent.search-projects", json!({"user": "ben", "limit": 1})).await;
    assert!(hidden.items.is_empty());
    assert!(hidden.next.is_none());
    let visible = page(&conn, "parent.projects", json!({"limit": 50})).await;
    assert_eq!(visible.items.len(), 4);
    for key in visible.items {
        let path = format!("parent.project[user={},name={}].read", key.user, key.name);
        assert!(conn.call(&path, ()).await.is_ok(), "{path}");
    }
}

#[tokio::test]
async fn list_pages_two_thousand_distinct_projects() {
    let expected: Vec<_> = (0..2000).map(|i| ("ada".to_string(), format!("project-{i:04}"))).collect();
    let conn = tickets(expected.clone());
    let capped = page(&conn, "parent.projects", json!({"limit": 10_000})).await;
    assert_eq!(capped.items.len(), 50);
    let mut after = None;
    let mut seen = Vec::new();
    for i in 0..40 {
        let answer = page(&conn, "parent.projects", json!({"after": after, "limit": 50})).await;
        assert_eq!(answer.items.len(), 50, "page {i}");
        seen.extend(answer.items.into_iter().map(|key| (key.user, key.name)));
        after = answer.next;
        assert_eq!(after.is_some(), i < 39, "page {i}");
    }
    assert_eq!(seen, expected);
}

trait ProjectApi: plexus::Activation {}
impl ProjectApi for Remote {}

#[plexus::activation]
mod services {
    use super::ProjectApi;
    use plexus::{Activation, Remote, User};

    pub struct Services {
        pub project: Remote,
        pub commits: Remote,
    }

    pub enum Refused {
        NoSuchService,
    }

    impl Services {
        #[child]
        pub fn project(&self, name: &str) -> Result<Box<dyn ProjectApi>, Refused> {
            if name == "demo" { Ok(Box::new(self.project.clone())) } else { Err(Refused::NoSuchService) }
        }

        #[child]
        pub fn service(&self, slot: u32, caller: User) -> Result<Box<dyn Activation>, Refused> {
            match (caller.principal(), slot) {
                ("ada", 1) => Ok(Box::new(self.project.clone())),
                ("ada", 2) => Ok(Box::new(self.commits.clone())),
                _ => Err(Refused::NoSuchService),
            }
        }
    }
}

#[tokio::test]
async fn any_activation_answers_the_ir_held_under_its_typed_key() {
    let mut children = Server::new();
    project::serve(project::Project { description: "demo".into() }, &mut children, "p");
    commits::serve(commits::Commits, &mut children, "c");
    let far = connect(children, "service");
    let mut server = Server::new();
    services::serve(services::Services {
        project: Remote::new(far.clone(), "p"),
        commits: Remote::new(far, "c"),
    }, &mut server, "parent");
    let conn = connect(server, "ada");
    let ir: Value = serde_json::from_str(services::IR).unwrap();
    assert_eq!(ir["children"][0]["interface"], "project-api");
    assert_eq!(conn.call("parent.project[name=demo].read", ()).await.unwrap().get(), r#""demo""#);
    for (slot, ir) in [(1, project::IR), (2, commits::IR)] {
        let path = format!("parent.service[slot={slot}]._ir");
        assert_eq!(conn.call(&path, ()).await.unwrap().get(), ir.trim_end());
    }
    assert_eq!(conn.call("parent.service[slot=bad]._ir", ()).await.unwrap_err().code(),
               Some("invalid-context"));
}
