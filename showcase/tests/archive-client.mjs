// Run with Node's TypeScript support and a built sibling plexus-rt.
// PLEXUS_RT may point at another checkout's plexus-rt.ts.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { copyFile, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

async function pages(request) {
  const items = [], cursors = new Set();
  let after;
  do {
    const page = await request(after);
    items.push(...page.items);
    after = page.next;
    if (after !== undefined) {
      assert.ok(!cursors.has(after), "cursor must advance");
      cursors.add(after);
    }
  } while (after !== undefined);
  return items;
}

test("the generated client opens and searches one-, three-, and five-key children over stdio", async (t) => {
  const examples = fileURLToPath(new URL("../../", import.meta.url));
  const rt = process.env.PLEXUS_RT ?? join(examples, "../plexus-rt/plexus-rt.ts");
  const dir = await mkdtemp(join(tmpdir(), "archive-client-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  for (const name of ["archive.plexus.ts", "project.plexus.ts"]) {
    await copyFile(join(examples, "ts", name), join(dir, name));
  }
  await copyFile(rt, join(dir, "plexus-rt.ts"));
  const { ArchiveClient } = await import(pathToFileURL(join(dir, "archive.plexus.ts")));
  const { Codec, Connection } = await import(pathToFileURL(join(dir, "plexus-rt.ts")));
  const codec = await Codec.load(await readFile(join(dirname(rt), "dist", "plexus_proto_web.wasm")));

  const child = spawn("cargo", ["run", "--quiet", "--locked", "-p", "showcase", "--example", "archive"], {
    cwd: examples, stdio: ["pipe", "pipe", "inherit"],
  });
  const exited = once(child, "exit");
  t.after(async () => {
    child.stdin.end();
    const [status] = await exited;
    assert.equal(status, 0, "native service exit");
  });
  const lines = createInterface({ input: child.stdout });
  const conn = new Connection({
    send(frame) { child.stdin.write(frame); child.stdin.write("\n"); },
    receive(on) { lines.on("line", line => on(Buffer.from(line))); },
    closed(on) { child.once("close", () => on("archive closed")); },
  }, codec, ArchiveClient.interface);
  await conn.ready;
  const archive = await new ArchiveClient(conn).bind();

  const label = { name: "a,b=c]d.e%2C" };
  const build = { ...label, run: 7, stable: false };
  const artifact = { ...build, lane: -2, tag: "main" };
  for (const [target, open, list, search] of [
    [label, k => archive.label(k), a => archive.labels(a, 3),
      (q, a) => archive.searchLabels(q.name, a, 3)],
    [build, k => archive.build(k), a => archive.builds(a, 3),
      (q, a) => archive.searchBuilds(q.name, q.run, q.stable, a, 3)],
    [artifact, k => archive.artifact(k), a => archive.artifacts(a, 3),
      (q, a) => archive.searchArtifacts(q.name, q.run, q.stable, q.lane, q.tag, a, 3)],
  ]) {
    const all = await pages(list);
    const fields = Object.keys(target);
    assert.equal(all.length, 2 ** fields.length);
    assert.deepEqual(all[0], target);
    for (const key of all) {
      const client = await open(key).bind();
      assert.equal(await client.read(), fields.map(field => key[field]).join("|"));
    }

    let filters = [{}];
    for (const field of fields) {
      filters = filters.concat(filters.map(q => ({ ...q, [field]: target[field] })));
    }
    for (const filter of filters) {
      const expected = all.filter(key => Object.entries(filter).every(([field, value]) => key[field] === value));
      assert.equal(expected.length, 2 ** (fields.length - Object.keys(filter).length));
      assert.deepEqual(await pages(after => search(filter, after)), expected);
    }
  }
});
