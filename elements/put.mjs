import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export async function connect(port = process.env.ELEMENTS_WS_PORT ?? 4797) {
  const assets = join(homedir(), ".cache/cargo-target/LAYERS-42/web");
  const { ElementsClient } = await import(pathToFileURL(join(assets, "elements.js")));
  const { Codec, Connection, socketChannel } = await import(pathToFileURL(join(assets, "plexus-rt.js")));
  const channel = socketChannel("ws://127.0.0.1:" + port);
  try {
    const conn = new Connection(channel, await Codec.load());
    await conn.ready;
    const elements = await new ElementsClient(conn).bind();
    return { elements, close: () => channel.socket.close() };
  } catch (error) {
    channel.socket.close();
    throw error;
  }
}

if (import.meta.main) {
  const [name, path] = process.argv.slice(2);
  if (!path) throw new Error("usage: node elements/put.mjs NAME FILE");
  const source = await readFile(path, "utf8");
  const { elements, close } = await connect();
  try { console.log((await elements.put(name, source)).version); }
  catch (error) { console.error(error.code, error.payload ?? error.message); process.exitCode = 1; }
  finally { close(); }
}
