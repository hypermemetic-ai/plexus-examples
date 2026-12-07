import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";
import { checkAuthoring, checkSaves } from "./authoring.mjs";

const run = promisify(execFile);
const dir = fileURLToPath(new URL("../", import.meta.url));
const target = join(homedir(), ".cache/cargo-target/LAYERS-46");
const require = createRequire(import.meta.url);
const { chromium } = require(join(homedir(), "dev/controlflow/hypermemetic/menger/perf/node_modules/playwright"));
const url = "http://127.0.0.1:4804/";
const address = "ws://127.0.0.1:4803/";
const pass = name => console.log("PASS " + name);

async function ax(place, ...args) {
  const { stdout } = await run("axon", ["-j", address, place, ...args], {
    env: { ...process.env, XDG_CACHE_HOME: target }, timeout: 15000,
  });
  return JSON.parse(stdout);
}
async function eventually(fn, label) {
  for (let i = 0; i < 200; i++) {
    if (await fn()) return;
    await sleep(25);
  }
  assert.fail(label);
}
await mkdir(target, { recursive: true });
const data = await mkdtemp(join(target, "browser-"));
const shots = join(data, "screenshots");
await mkdir(shots);
const server = spawn("./run.sh", [], { cwd: dir, env: { ...process.env, ELEMENTS_DATA: data },
  stdio: ["ignore", "pipe", "inherit"] });
const exit = once(server, "exit");
let browser;
try {
  // Only test the process we started, including when another demo owns these ports.
  await Promise.race([
    (async () => { let output = ""; for await (const chunk of server.stdout) {
      output += chunk; if (output.includes(url)) return;
    } throw Error("test service exited before listening"); })(),
    exit.then(([code]) => { throw Error("test service exited " + code); }),
  ]);
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
  page.setDefaultTimeout(8000);
  let loads = 0;
  const errors = [];
  page.on("pageerror", error => { errors.push(error.message); console.error(error); });
  page.on("load", () => loads++);
  const source = name => readFile(join(dir, "src", name + ".effect-ui.ts"), "utf8");
  const note = await source("note"), log = await source("log");
  const author = async (name, code) => {
    const file = join(data, name + ".ts");
    await writeFile(file, code);
    return (await ax("elements", "author", "--name", name, "--source", "@" + file)).version;
  };
  const context = { ax, author, page, browser, url, data, dir, note, log, pass, eventually };
  await checkAuthoring(context);
  await checkSaves(context);
  await author("note", note);
  const field = page.getByRole("textbox", { name: "Firing notes" });
  const count = page.locator("[data-count]");
  await field.waitFor();
  await page.waitForFunction(() => Number(document.querySelector("[data-count]")?.textContent) >= 1);
  await page.locator(".log li").first().waitFor();
  await page.screenshot({ path: join(shots, "first-paint.png") });
  assert.equal(await page.locator("h1").innerText(), "The firing room");
  await field.pressSequentially("typed, still here");
  const [{ id: tab, url: listed }] = await ax("elements", "pages");
  assert.equal(listed, url);
  const snapshot = () => ax("elements", "snapshot", "--tab", tab);
  let snap = await snapshot();
  assert.deepEqual(snap.places.note.state, { text: "typed, still here" });
  assert.doesNotMatch(note, /snapshot|mount\(/);
  pass("an unsaved field");

  await page.waitForFunction(() => document.querySelector("[data-count]")?.textContent === "12");
  snap = await snapshot();
  assert.equal(await count.innerText(), "12");
  assert.deepEqual(snap.places.heat.state, {});
  pass("nothing of the kiln's");
  const heat = await source("heat");
  await author("heat", heat.replace("Kiln temperature", "Chamber temperature"));
  await page.getByRole("heading", { name: "Chamber temperature" }).waitFor();
  await eventually(async () => +await count.innerText() > 0 && +await count.innerText() < 12,
    "new heat version did not re-read the kiln");

  await field.evaluate(el => { window.originalField = el; el.setSelectionRange(4, 4); });
  await author("note", note.replace("Observations from this firing…", "Record the glaze"));
  await page.getByPlaceholder("Record the glaze").waitFor();
  assert.deepEqual(await field.evaluate(el => [el === originalField, document.activeElement === el,
    el.selectionStart, el.selectionEnd, el.value]), [true, true, 4, 4, "typed, still here"]);
  pass("typed text through an authoring");
  const app = await source("app");
  await author("app", app.replace("The firing room", "Evening firing"));
  await page.getByRole("heading", { name: "Evening firing" }).waitFor();
  assert.equal(await field.evaluate(el => el === originalField && document.activeElement === el), true);
  await author("app", app);
  await page.getByRole("heading", { name: "The firing room" }).waitFor();
  pass("application replacement keeps its child places");

  const rowCode = log.replace('["vent", "Open the kiln vent"]', '["vent", "Open the kiln vent"], ["glaze", "Check the glaze"]');
  await page.evaluate(() => {
    window.oldRows = [...document.querySelectorAll(".log li")];
    window.frameCounts = [];
    window.sampleRows = function sample() {
      frameCounts.push(document.querySelectorAll(".log li").length);
      window.sampleFrame = requestAnimationFrame(sample);
    };
    sampleRows();
  });
  await author("log", rowCode);
  await page.getByText("Check the glaze").waitFor();
  // Pause the browser's actual entry animation inside its active interval.
  await page.waitForFunction(() => {
    const entry = document.getAnimations().find(a => a.animationName === "row-in");
    if (!entry || entry.playState !== "running") return false;
    entry.pause();
    entry.currentTime = 350;
    window.entering = entry;
    return true;
  });
  await page.screenshot({ path: join(shots, "row-arriving.png") });
  assert.deepEqual(await page.evaluate(() => {
    const rows = document.querySelectorAll(".log li");
    return [rows[0] === oldRows[0], rows[1] === oldRows[1], Math.min(...frameCounts), entering.effect.getComputedTiming().progress];
  }).then(([one,two,min,progress]) => [one,two,min,progress > 0 && progress < 1]), [true,true,2,true]);
  await page.evaluate(() => { cancelAnimationFrame(sampleFrame); entering.finish(); });
  pass("a row arrives");

  const submit = (state) => ax("elements", "submit", "--tab", tab, "--state", JSON.stringify(state));
  const change = await snapshot();
  const version = change.places.note.version;
  assert.equal(change.places.note.state.text, "typed, still here");
  change.places.note.state.text = "agent wrote this";
  assert.equal(await submit(change), true);
  await eventually(async () => await field.inputValue() === "agent wrote this", "agent's text not drawn");
  assert.equal((await snapshot()).places.note.version, version);
  assert.equal(loads, 1);
  pass("an agent reads and writes a field");
  change.places.note.state = { text: 7 };
  await assert.rejects(submit(change), error => error.code === 1 && /\["text"\]/.test(JSON.parse(error.stderr).data));
  assert.equal(await field.inputValue(), "agent wrote this");
  pass("a state that does not fit");

  const renamed = note.replaceAll(/\btext\b/g, "body");
  await author("note", renamed + "\nexport const migrate = old => ({ body: old.text });");
  await page.getByText("note migrated its Model").waitFor();
  assert.deepEqual((await snapshot()).places.note.state, { body: "agent wrote this" });
  assert.equal(await field.inputValue(), "agent wrote this");
  pass("a field renamed");
  await author("note", note);
  await page.getByText(/note began again.*text/s).waitFor();
  assert.equal(await field.inputValue(), "");
  pass("no way over");

  const fire = page.getByRole("button", { name: "Fire kiln" });
  const firings = await ax("kiln", "log");
  assert.equal(await ax("elements", "select", "--tab", tab, "--enabled", "true"), true);
  await fire.hover();
  await eventually(async () => page.locator("#outline").evaluate(el => !el.hidden &&
    Math.abs(el.getBoundingClientRect().left - document.querySelector(".log button").getBoundingClientRect().left) < 1), "outline missed fire");
  await page.screenshot({ path: join(shots, "selection.png") });
  await fire.click();
  assert.deepEqual(JSON.parse(await page.locator("#selected").innerText()), { place: "log", element: "log", key: "fire" });
  assert.deepEqual(await ax("kiln", "log"), firings);
  pass("selecting");

  const row = page.getByText("Open the kiln vent");
  await row.click();
  await page.getByRole("textbox", { name: "Comment" }).fill("Check before firing");
  await page.getByRole("button", { name: "Leave comment" }).click();
  await page.getByTitle("Check before firing").waitFor();
  // The host's own bar is selected as anything else is; Escape turns the tool off.
  await page.locator("#select").click();
  assert.deepEqual(JSON.parse(await page.locator("#selected").innerText()), { place: "~host", element: "host", key: "select" });
  assert.equal(await page.locator("#select").getAttribute("aria-pressed"), "true");
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#select").getAttribute("aria-pressed"), "false");
  pass("the bar is selected, and Escape ends selecting");
  await author("log", rowCode.replace("Firing log", "Kiln logbook"));
  await page.getByRole("heading", { name: "Kiln logbook" }).waitFor();
  const assertPin = p => eventually(async () => p.evaluate(() => {
    const pin = document.querySelector(".pin"), row = document.querySelector('.log [data-key="vent"]');
    if (!pin || !row || pin.hidden || pin.title !== "Check before firing") return false;
    const r = row.getBoundingClientRect(), b = pin.getBoundingClientRect();
    return Math.abs(b.top - r.top - 2) < 1 && Math.abs(b.left - r.right + 22) < 1;
  }), "pin missed its row");
  await assertPin(page);
  await page.evaluate(() => Promise.all(document.getAnimations().map(a => a.finished.catch(() => {}))));
  await page.screenshot({ path: join(shots, "comment-after-replacement.png") });
  const other = await browser.newPage();
  await other.goto(url);
  await assertPin(other);
  pass("a comment that stays");
  const kept = await ax("elements", "comments");
  assert.deepEqual(kept.map(c => [c.place, c.key, c.text]), [["log", "vent", "Check before firing"]]);
  await page.getByTitle("Check before firing").click();
  await page.getByRole("button", { name: "Delete comment" }).click();
  await eventually(async () => (await other.locator(".pin").count()) === 0 && (await page.locator(".pin").count()) === 0, "the pin stayed");
  assert.deepEqual(await ax("elements", "comments"), []);
  await assert.rejects(() => ax("elements", "uncomment", "--id", String(kept[0].id)));
  pass("a comment is listed, deleted on every page, and gone");
  await other.getByRole("button", { name: "Fire kiln" }).click();
  await other.getByText("Firing complete").waitFor();
  assert.equal((await ax("kiln", "log")).length, firings.length + 1);
  pass("the same button fires with selection off");
  await author("log", log);
  await other.waitForFunction(() => document.getAnimations().some(a => a.animationName === "row-out"));
  pass("the element animates a departing row");
  await page.close();
  await eventually(async () => !(await ax("elements", "pages")).some(p => p.id === tab), "closed tab still listed");
  await assert.rejects(snapshot(), error => error.code === 1 && /closed/.test(error.stderr));
  pass("nobody there");
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.kill("SIGTERM");
  await exit;
}
