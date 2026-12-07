import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createInterface } from "node:readline";

const placeholder = "Observations from this firing…";
const label = "Firing notes";
const broken = text => text.replace("text: m.text })", "text: m.text )");
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");

// list() alone cannot detect an orphaned module or source.
function storedVersions(data) {
  const db = new DatabaseSync(join(data, "elements/elements.db"), { readOnly: true });
  try {
    return db.prepare(`SELECT version, 'module' AS kind FROM module
      UNION ALL SELECT version, 'source' FROM authored ORDER BY version, kind`).all();
  } finally {
    db.close();
  }
}

export async function checkAuthoring({ ax, author, page, browser, url, data, note, log, pass }) {
  const list = () => ax("elements", "list");
  const original = await author("note", note);
  assert.equal(await author("note", note), original);
  const kept = await list();
  assert.deepEqual(kept.find(e => e.name === "note").versions, [original]);
  const runtime = await (await page.request.get(url + "runtime.js")).body();
  assert.deepEqual(kept.find(e => e.name === "runtime").versions, [sha256(runtime)]);
  pass("the same source twice");

  const edited = note.replace(placeholder, "Authored over Axon") + "\n// exact bytes\r\n";
  const version = await author("note", edited);
  assert.notEqual(version, original);
  assert.equal(await ax("elements", "source", "--version", version), edited);
  assert.equal(sha256(await ax("elements", "module", "--version", version)), version);
  await page.goto(url);
  const field = page.getByPlaceholder("Authored over Axon");
  await field.waitFor();
  const [{ id }] = await ax("elements", "pages");
  const snapshot = () => ax("elements", "snapshot", "--tab", id);
  assert.equal((await snapshot()).places.note.version, version);
  pass("authored with axon alone");

  const before = await list();
  const stored = storedVersions(data);
  for (const [scenario, source, refusal] of [
    ["a syntax error", broken(edited), /note:12:\d+:/],
    ["a method nobody serves", edited.replace("uses = []", 'uses = ["kiln.haet"]'), /unknown method kiln\.haet/],
    ["an import the page has not got", 'import "not-in-runtime";\n' + edited, /no shared runtime entry for not-in-runtime/],
  ]) {
    await assert.rejects(author("note", source), error => {
      assert.equal(error.code, 1);
      assert.match(error.stderr, refusal);
      console.log(error.stderr.trim());
      return true;
    });
    assert.deepEqual(await list(), before);
    assert.deepEqual(storedVersions(data), stored);
    assert.equal((await snapshot()).places.note.version, version);
    assert.equal(await field.isVisible(), true);
    pass(scenario);
  }

  const second = await browser.newPage();
  try {
    await second.goto(url);
    await Promise.all([page, second].map(async tab => {
      await tab.getByRole("heading", { name: "Firing log" }).waitFor();
      await tab.evaluate(() => { window.initialDocument = document; });
    }));
    const heading = "Firing log, second edition";
    await author("log", log.replace("Firing log", heading));
    for (const tab of [page, second]) {
      await tab.getByRole("heading", { name: heading }).waitFor();
      assert.equal(await tab.evaluate(() => window.initialDocument === document), true);
    }
    pass("two pages");
  } finally {
    await second.close();
  }
  await author("log", log);
}

export async function checkSaves({ ax, page, data, dir, note, eventually, pass }) {
  const file = join(data, "note.effect-ui.ts");
  await writeFile(file, note);
  const follower = spawn(join(dir, "follow.py"), ["note", file], { stdio: ["ignore", "pipe", "inherit"] });
  const exit = once(follower, "exit");
  const output = [];
  createInterface({ input: follower.stdout }).on("line", line => output.push(line));
  const next = async () => {
    await eventually(() => output.length, "file follower gave no answer");
    return output.shift();
  };
  const accepted = async () => {
    const line = await next();
    assert.match(line, /^[a-f0-9]{64} \(\d+\.\d ms\)$/);
    return line.slice(0, 64);
  };
  try {
    await accepted();
    await page.getByPlaceholder(placeholder).waitFor();
    const times = [];
    for (let i = 1; i <= 12; i++) {
      const text = "Firing notes, save " + i;
      const source = note.replace(label, text);
      // One monotonic clock. Start before the write and finish after a frame
      // with the new, visible label has had an opportunity to paint.
      const start = performance.now();
      if (i % 2) {
        await writeFile(file + ".new", source);
        await rename(file + ".new", file);
      } else {
        await writeFile(file, source);
      }
      await page.waitForFunction(expected => {
        const el = document.querySelector(".note label");
        return el?.innerText === expected && el.checkVisibility() && el.getBoundingClientRect().width > 0;
      }, text, { polling: "raf", timeout: 3000 });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      times.push(performance.now() - start);
      const version = await accepted();
      assert.equal(await ax("elements", "source", "--version", version), source);
    }
    console.log("save-to-drawn ms:", times.map(n => n.toFixed(1)).join(", "));
    const sorted = [...times].sort((a, b) => a - b);
    console.log("median", ((sorted[5] + sorted[6]) / 2).toFixed(1), "worst", sorted.at(-1).toFixed(1));
    assert.ok(sorted.at(-1) < 1000);
    pass("a save");

    const before = await ax("elements", "list");
    await writeFile(file, broken(note));
    assert.match(await next(), /note:12:\d+:/);
    assert.deepEqual(await ax("elements", "list"), before);
    assert.equal(await page.locator(".note label").innerText(), "Firing notes, save 12");
    await writeFile(file, note.replace(label, "Fixed firing notes"));
    await accepted();
    await page.getByLabel("Fixed firing notes").waitFor();
    pass("a save that does not compile, then one that does");
  } finally {
    follower.kill("SIGTERM");
    await exit;
  }
}
