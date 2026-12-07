use std::{
    env, io,
    net::{Ipv4Addr, SocketAddrV4},
    path::PathBuf,
    sync::Arc,
};

use ::elements::elements::{self, Elements};
use ::kiln::kiln::{self, Kiln};
use axum::{Router, http::header::CONTENT_TYPE, response::Html, routing::get};
use plexus::{Connection, Server};
use serde_json::json;

async fn seed(server: Arc<Server>, runtime: &str) -> io::Result<()> {
    let (near, far) = plexus::pair();
    tokio::spawn(server.serve(far));
    let (conn, driving) = Connection::new(near, None);
    tokio::spawn(driving);
    conn.call(
        "elements.put",
        json!({ "name": "runtime", "module": runtime }),
    )
    .await
    .map_err(io::Error::other)?;
    for (name, at, source) in [
        ("heat", "heat", include_str!("heat.effect-ui.ts")),
        ("note", "note", include_str!("note.effect-ui.ts")),
        ("log", "log", include_str!("log.effect-ui.ts")),
        ("stats", "stats", include_str!("stats.effect-ui.ts")),
        ("history", "history", include_str!("history.effect-ui.ts")),
        ("curve", "curve", include_str!("curve.effect-ui.ts")),
        ("planner", "planner", include_str!("planner.effect-ui.ts")),
        ("checklist", "checklist", include_str!("checklist.effect-ui.ts")),
        ("glazes", "glazes", include_str!("glazes.effect-ui.ts")),
        ("app", "/", include_str!("app.effect-ui.ts")),
    ] {
        conn.call("elements.author", json!({ "name": name, "source": source }))
            .await
            .map_err(io::Error::other)?;
        conn.call(
            "elements.place",
            json!({ "at": at, "element": name, "version": null, "props": "{}" }),
        )
        .await
        .map_err(io::Error::other)?;
    }
    Ok(())
}

async fn http(server: Arc<Server>, ws: SocketAddrV4, assets: PathBuf) -> io::Result<()> {
    let addr = SocketAddrV4::new(Ipv4Addr::LOCALHOST, 4804);
    let listener = tokio::net::TcpListener::bind(addr).await?;
    let page = include_str!("../web/index.html").replace("__WS_ADDRESS__", &ws.to_string());
    let runtime = tokio::fs::read_to_string(assets.join("runtime.js")).await?;
    seed(server, &runtime).await?;
    let runtime = axum::body::Bytes::from(runtime);
    let mut app = Router::new().route("/", get(Html(page))).route(
        "/runtime.js",
        get(move || async move { ([(CONTENT_TYPE, "text/javascript")], runtime) }),
    );
    for file in [
        "plexus-rt.js",
        "plexus_proto_web.wasm",
        "elements.js",
        "kiln.js",
        "place.js",
        "select.js",
    ] {
        let mime = if file.ends_with(".wasm") {
            "application/wasm"
        } else {
            "text/javascript"
        };
        let body = axum::body::Bytes::from(tokio::fs::read(assets.join(file)).await?);
        app = app.route(
            &format!("/{file}"),
            get(move || async move { ([(CONTENT_TYPE, mime)], body) }),
        );
    }
    println!("http://{addr}/");
    axum::serve(listener, app).await
}

fn main() -> io::Result<()> {
    let args: Vec<_> = env::args().skip(1).collect();
    if let [flag, service] = args.as_slice()
        && flag == "--client"
    {
        let client = match service.as_str() {
            "elements" => elements::CLIENT_TS,
            "kiln" => kiln::CLIENT_TS,
            _ => return Err(io::Error::other("unknown service")),
        };
        print!("{client}");
        return Ok(());
    }
    let [flag, addr, data_flag, _dir] = args.as_slice() else {
        return Err(io::Error::other("use --ws 127.0.0.1:4803 --data DIR"));
    };
    let ws: SocketAddrV4 = addr.parse().map_err(io::Error::other)?;
    if flag != "--ws" || data_flag != "--data" || ws != SocketAddrV4::new(Ipv4Addr::LOCALHOST, 4803)
    {
        return Err(io::Error::other("use --ws 127.0.0.1:4803 --data DIR"));
    }
    let assets = env::var_os("ELEMENTS_ASSETS")
        .ok_or_else(|| io::Error::other("run elements/run.sh to prepare browser clients"))?;
    let elements = Elements::new(&[elements::IR, kiln::IR]);
    plexus::main(plexus::activations![elements, Kiln::default()])
        .with_listener(move |server| http(server, ws, assets.into()))
        .run()
}
