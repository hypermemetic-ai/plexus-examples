use std::{
    env, io,
    net::{Ipv4Addr, SocketAddrV4},
    path::{Path, PathBuf},
    sync::Arc,
};

use ::elements::elements::{self, Elements};
use ::kiln::kiln::{self, Kiln};
use axum::{Router, http::header::CONTENT_TYPE, response::Html, routing::get};
use plexus::{Connection, Server};
use serde_json::json;

fn local_port(port: u16) -> io::Result<u16> {
    if port == 0 || (4450..=4460).contains(&port) || (4787..=4796).contains(&port) {
        return Err(io::Error::other("choose an available demo port"));
    }
    Ok(port)
}

async fn seed(server: Arc<Server>, assets: &Path) -> io::Result<()> {
    let (near, far) = plexus::pair();
    tokio::spawn(server.serve(far));
    let (conn, driving) = Connection::new(near, None);
    tokio::spawn(driving);
    for (name, at) in [
        ("heat", "heat"),
        ("note", "note"),
        ("log", "log"),
        ("app", "/"),
    ] {
        let source = assets.join("modules").join(format!("{name}.js"));
        let module = tokio::fs::read_to_string(source).await?;
        conn.call("elements.put", json!({ "name": name, "module": module }))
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

async fn http(server: Arc<Server>, ws: SocketAddrV4, port: u16, assets: PathBuf) -> io::Result<()> {
    let addr = SocketAddrV4::new(Ipv4Addr::LOCALHOST, port);
    let listener = tokio::net::TcpListener::bind(addr).await?;
    let page = include_str!("../web/index.html").replace("__WS_ADDRESS__", &ws.to_string());
    let mut app = Router::new().route("/", get(Html(page)));
    for file in [
        "plexus-rt.js",
        "plexus_proto_web.wasm",
        "elements.js",
        "kiln.js",
        "runtime.js",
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
    seed(server, &assets).await?;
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
        return Err(io::Error::other("use --ws 127.0.0.1:PORT --data DIR"));
    };
    let ws: SocketAddrV4 = addr.parse().map_err(io::Error::other)?;
    if flag != "--ws" || data_flag != "--data" || *ws.ip() != Ipv4Addr::LOCALHOST {
        return Err(io::Error::other("use --ws 127.0.0.1:PORT --data DIR"));
    }
    local_port(ws.port())?;
    let port = local_port(
        env::var("ELEMENTS_HTTP_PORT")
            .unwrap_or_else(|_| "4802".into())
            .parse()
            .map_err(io::Error::other)?,
    )?;
    let assets = env::var_os("ELEMENTS_ASSETS")
        .ok_or_else(|| io::Error::other("run elements/run.sh to prepare browser clients"))?;
    let elements = Elements::new(&[elements::IR, kiln::IR]);
    plexus::main(plexus::activations![elements, Kiln::default()])
        .with_listener(move |server| http(server, ws, port, assets.into()))
        .run()
}
