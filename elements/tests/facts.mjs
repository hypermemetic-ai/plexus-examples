import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const base = join(homedir(), "dev/controlflow/hypermemetic");
const modules = join(base, "plexus-ui-LAYERS-39/node_modules");
const { build } = require(join(modules, "esbuild"));
const { chromium } = require(join(base, "menger/perf/node_modules/playwright"));
const bundle = await build({
  entryPoints: [fileURLToPath(new URL("facts-browser.js", import.meta.url))],
  bundle: true, write: false, format: "esm", nodePaths: [modules],
});
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.on("pageerror", e => console.error(e));
  await page.addScriptTag({ type: "module", content: bundle.outputFiles[0].text });
  await page.waitForFunction(() => window.probe);
  const field = page.locator("textarea");
  await field.focus();
  let prefix = "";
  for (const char of "kiln") {
    prefix += char;
    await field.pressSequentially(char);
    assert.deepEqual(await page.evaluate(() => probe.model()), { text: prefix });
  }
  assert.equal(await field.inputValue(), "kiln");
  console.log("PASS 1: each keystroke reached root.model() before blur");
  const state = await page.evaluate(() => probe.startNext());
  assert.deepEqual(state, { text: "kiln" });
  assert.equal(await page.getByPlaceholder("Second version").inputValue(), state.text);
  console.log("PASS 2: the second component started with the decoded first Model");
  await page.waitForFunction(() => document.querySelector("output").textContent === "kiln");
  assert.equal(await page.evaluate(() => probe.same()), true);
  console.log("PASS 3: the changed view retained its textarea and output nodes");
  assert.equal(await page.evaluate(() => probe.negativeControl()), false);
  console.log("PASS negative control: a deliberately rebuilt subtree fails the identity predicate");
} finally {
  await browser.close();
}
