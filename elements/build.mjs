import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";
import packages from "./runtime.json" with { type: "json" };

const base = join(homedir(), "dev/controlflow/hypermemetic/plexus-ui-LAYERS-39");
const require = createRequire(join(base, "package.json"));
const [flag, outfile] = process.argv.slice(2);
if (flag !== "--runtime" || !outfile) throw Error("usage: node build.mjs --runtime FILE");

const exports = [];
for (const [name, { namespace, members }] of Object.entries(packages)) {
  const from = JSON.stringify(name);
  exports.push(`export * as ${namespace} from ${from};`);
  const bindings = members.map(key => `${key} as ${namespace}_${key}`);
  exports.push(`export { ${bindings.join(", ")} } from ${from};`);
}
await require("esbuild").build({
  stdin: { contents: exports.join("\n"), resolveDir: base }, outfile,
  bundle: true, platform: "browser", format: "esm", target: "es2022", minify: true,
  footer: { js: "export const uses = [];" },
});
