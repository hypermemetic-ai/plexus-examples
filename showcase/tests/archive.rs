use plexus::{Caller, Connection, ContextKeys, Server, pair};
use serde_json::{Value, json};
use showcase::archive::archive;
use std::sync::Arc;

const PUNCTUATION: &str = "a,b=c]d.e%2C";

fn connect(server: &Arc<Server>, principal: &str) -> Connection {
    let (near, far) = pair();
    tokio::spawn(server.serve_as(far, Caller::new(principal)));
    let (conn, drive) = Connection::new(near, None);
    tokio::spawn(drive);
    conn
}

fn scalar(value: &Value) -> String {
    value.as_str().map(str::to_owned).unwrap_or_else(|| value.to_string())
}

/// Follow actual cursors at a page size of one. Bound the walk by the known fixture size.
async fn pages(conn: &Connection, method: &str, mut query: Value) -> Vec<Value> {
    query["limit"] = json!(1);
    let mut items = Vec::new();
    loop {
        let raw = conn.call(&format!("archive.{method}"), &query).await.unwrap();
        let page: Value = serde_json::from_str(raw.get()).unwrap();
        let rows = page["items"].as_array().unwrap();
        assert!(rows.len() <= 1, "{method}: {page}");
        items.extend_from_slice(rows);
        let Some(next) = page["next"].as_str() else { return items };
        assert_eq!(rows.len(), 1, "{method}: empty intermediate page");
        assert!(items.len() < 48, "{method}: cursor did not terminate");
        query["after"] = json!(next);
    }
}

async fn check_family(child: &str, list: &str, search: &str, arity: usize) {
    let mut server = Server::new();
    plexus::serve(archive::Archive::default(), &mut server);
    let server = Arc::new(server);
    let reader = connect(&server, "reader");
    let ada = connect(&server, "ada");

    let domains = [
        ("name", [json!(PUNCTUATION), json!("plain")]),
        ("run", [json!(7), json!(8)]),
        ("stable", [json!(false), json!(true)]),
        ("lane", [json!(-2), json!(3)]),
        ("tag", [json!("main"), json!("release")]),
    ];
    let fields = &domains[..arity];
    let count = 1 << arity;
    let mut expected = Vec::new();
    for index in 0..count {
        let mut row = json!({});
        for (i, (key, values)) in fields.iter().enumerate() {
            let bit = (index >> (arity - i - 1)) & 1;
            row[*key] = values[bit].clone();
        }
        expected.push(row);
    }
    let listed = pages(&reader, list, json!({})).await;
    assert_eq!(listed, expected, "{list}");
    for row in &listed {
        let values: Vec<_> = fields.iter().map(|(name, _)| scalar(&row[*name])).collect();
        let group = fields.iter().zip(&values).map(|((key, _), value)| {
            format!("{key}={}", ContextKeys::encode_value(value).unwrap())
        }).collect::<Vec<_>>().join(",");
        let path = format!("archive.{child}[{group}].read");
        let answer = reader.call(&path, ()).await.unwrap();
        assert_eq!(serde_json::from_str::<String>(answer.get()).unwrap(), values.join("|"), "{path}");
    }

    // Every filter can independently eliminate half the rows. An absent filter
    // stays absent from the wire, even when later parameters are supplied.
    let target = &expected[count / 2 - 1];
    for subset in 0..count {
        let mut filters = json!({});
        for (bit, (name, _)) in fields.iter().enumerate() {
            if subset & (1 << bit) != 0 {
                filters[*name] = target[*name].clone();
            }
        }
        let selected: Vec<_> = expected.iter().filter(|row| {
            filters.as_object().unwrap().iter().all(|(key, value)| row[key] == *value)
        }).cloned().collect();
        assert_eq!(pages(&reader, search, filters).await, selected, "{search} subset {subset:b}");
    }

    let private = json!({"name":"private"});
    assert!(pages(&reader, search, private.clone()).await.is_empty());
    let hidden = pages(&ada, search, private).await;
    assert_eq!(hidden.len(), count / 2);
    assert!(hidden.iter().all(|key| key["name"] == "private"));
    let mut group = vec!["name=private".to_string()];
    for (name, values) in &fields[1..] {
        group.push(format!("{name}={}", scalar(&values[0])));
    }
    let path = format!("archive.{child}[{}].read", group.join(","));
    assert_eq!(reader.call(&path, ()).await.unwrap_err().code(), Some("unknown-key"));
    assert!(ada.call(&path, ()).await.is_ok());
}

#[tokio::test]
async fn one_key_addresses_pages_and_every_filter_subset() {
    check_family("label", "labels", "search-labels", 1).await;
}

#[tokio::test]
async fn three_keys_address_pages_and_every_filter_subset() {
    check_family("build", "builds", "search-builds", 3).await;
}

#[tokio::test]
async fn five_keys_address_pages_and_every_filter_subset() {
    check_family("artifact", "artifacts", "search-artifacts", 5).await;
}
