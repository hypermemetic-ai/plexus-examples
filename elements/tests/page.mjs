import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { homedir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { connect } from "../put.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? "playwright");
const target = join(homedir(), ".cache/cargo-target/LAYERS-42");
const screenshots = process.env.ELEMENTS_SCREENSHOTS ?? join(target, "screenshots");

async function listen() {
  const socket = createServer();
  socket.listen(0, "127.0.0.1");
  await once(socket, "listening");
  assert.ok(socket.address().port > 4798, "expected a high ephemeral port");
  return socket;
}

async function eventually(check, message) {
  for (let n = 0; n < 150; n++) {
    if (await check()) return;
    await sleep(40);
  }
  assert.fail(message);
}

const [ws, http] = await Promise.all([listen(), listen()]);
const wsPort = ws.address().port, httpPort = http.address().port;
const data = await mkdtemp(join(target, "browser-store-"));
await Promise.all([ws, http].map(socket => new Promise(resolve => socket.close(resolve))));
const server = spawn(join(target, "debug/elements"), ["--ws", "127.0.0.1:" + wsPort, "--data", data], {
  env: { ...process.env, ELEMENTS_ASSETS: join(target, "web"), ELEMENTS_HTTP_PORT: String(httpPort) },
  stdio: ["ignore", "pipe", "inherit"],
});
const exited = once(server, "exit");
let stdout = "", browser, peer;
server.stdout.on("data", chunk => stdout += chunk);
try {
  const url = "http://127.0.0.1:" + httpPort + "/";
  await eventually(() => stdout.includes(url), "test service failed to seed and listen");
  peer = await connect(wsPort);
  const { elements } = peer;
  const source = name => readFile(new URL("../modules/" + name + ".js", import.meta.url), "utf8");
  const heat = await source("heat"), note = await source("note"), app = await source("app");
  const replace = (code, old, next) => {
    assert.ok(code.includes(old), "fixture changed: " + old);
    return code.replace(old, next);
  };

  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1120, height: 720 } });
  const errors = [];
  let loads = 0;
  page.on("pageerror", error => errors.push(error.message));
  page.on("load", () => loads++);
  const start = new Date("2026-01-01T12:00:00Z");
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(+start + 1000));
  await page.goto(url);
  const heading = page.getByRole("heading", { level: 1 });
  const heatLabel = page.getByRole("heading", { level: 2 });
  const field = page.getByRole("textbox", { name: "Firing notes" });
  const counter = page.locator("[data-count]");
  const count = async () => Number(await counter.textContent({ timeout: 2000 }));
  const untilCount = async n => {
    for (let i = 0; i < 60 && await count() < n; i++) {
      await page.clock.runFor(180);
      await sleep(8);
    }
    assert.equal(await count(), n);
  };
  await heading.waitFor();
  assert.equal(await heading.innerText(), "The firing room");
  await field.waitFor();
  assert.ok(await field.isVisible() && await heatLabel.isVisible());
  await untilCount(1);
  assert.match(await page.locator("[data-temperature]").innerText(), /°C/);
  await mkdir(screenshots, { recursive: true });
  await page.screenshot({ path: join(screenshots, "first-paint.png") });
  await untilCount(2);
  console.log("PASS first paint and continuing kiln readings");
  const timeOrigin = await page.evaluate(() => performance.timeOrigin);
  await page.evaluate(() => { window.firstHeatTarget = document.querySelector("[data-place=heat]").firstElementChild; });
  await untilCount(12);
  const warmer = replace(heat, "Kiln temperature", "Chamber temperature");
  await elements.put("heat", warmer);
  await eventually(async () => await heatLabel.innerText() === "Chamber temperature", "heat label did not change");
  assert.equal(await count(), 12);
  assert.ok(await page.evaluate(() => window.firstHeatTarget === document.querySelector("[data-place=heat]").firstElementChild));
  await untilCount(13);
  assert.equal(await page.evaluate(() => performance.timeOrigin), timeOrigin);
  assert.equal(loads, 1);
  await page.screenshot({ path: join(screenshots, "heat-replaced.png") });
  console.log("PASS count carried from 12 to 13 on the original target and page");

  const text = "Test tile by the spyhole";
  await field.fill(text);
  await page.evaluate(() => { window.firstField = document.querySelector("textarea"); });
  await elements.put("app", replace(app, "The firing room", "Evening firing"));
  await eventually(async () => await heading.innerText() === "Evening firing", "root did not change");
  assert.ok(await heatLabel.isVisible() && await field.isVisible());
  assert.equal(await field.inputValue(), text);
  assert.ok(await page.evaluate(() => window.firstField === document.querySelector("textarea")));
  await untilCount(14);
  assert.equal(loads, 1);
  console.log("PASS application replaced with both children still live");

  const newNote = replace(note, "Observations from this firing…", "Add a glaze observation…");
  await elements.put("note", newNote);
  await eventually(async () => await field.getAttribute("placeholder") === "Add a glaze observation…", "note did not change");
  assert.equal(await field.inputValue(), text);
  assert.ok(await page.evaluate(() => window.firstField !== document.querySelector("textarea")));
  console.log("PASS typed text carried into the replacement field");

  const alert = page.getByRole("alert");
  await page.evaluate(() => { window.lastMeter = document.querySelector("[data-count]"); });
  for (const [failure, code] of [
    ["mount rejected", 'export function mount(target) { target.replaceChildren(); target.hidden = true; throw Error("mount rejected"); }'],
    ["import rejected", 'throw Error("import rejected"); export function mount() {}'],
  ]) {
    const before = await count();
    await elements.put("heat", 'export const uses = ["kiln.heat"];\n' + code);
    await eventually(async () => (await alert.allTextContents()).some(msg => msg.includes("heat") && msg.includes(failure)), failure);
    assert.ok(await counter.isVisible());
    assert.ok(await page.evaluate(() => window.lastMeter === document.querySelector("[data-count]")));
    await untilCount(before + 1);
  }
  console.log("PASS broken mount and broken import kept the previous stream and named the error");

  await elements.put("heat", warmer);
  await eventually(async () => await alert.count() === 0, "error did not clear on recovery");
  const probe = replace(replace(newNote, "{ props, state }", "{ props, services, state }"),
    'field.value = state?.text ?? "";',
    'field.value = state?.text ?? ""; field.dataset.kiln = typeof services.Kiln; field.dataset.keys = JSON.stringify(Object.keys(services));');
  await elements.put("note", probe);
  await eventually(async () => await field.getAttribute("data-kiln") === "undefined", "undeclared service was visible");
  assert.equal(await field.getAttribute("data-keys"), "[]");
  console.log("PASS undeclared Kiln absent and service map empty");

  await elements.place("note", "note", undefined, JSON.stringify({ placeholder: "Cooling notes" }));
  await eventually(async () => await field.getAttribute("placeholder") === "Cooling notes", "props did not update");
  assert.equal(await field.inputValue(), text);
  await assert.rejects(elements.put("note", 'export const uses = ["kiln.haet"];'),
    error => error.payload?.val === "kiln.haet");
  assert.equal(loads, 1);
  assert.equal(await page.evaluate(() => performance.timeOrigin), timeOrigin);
  assert.deepEqual(errors, []);
  console.log("PASS props update, typed wire refusal, one navigation, zero uncaught page errors");
} finally {
  peer?.close();
  await browser?.close();
  server.kill();
  await exited;
  await rm(data, { recursive: true, force: true });
}
