import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";

const modules = join(homedir(), "dev/controlflow/hypermemetic/plexus-ui-LAYERS-39/node_modules");
const require = createRequire(join(dirname(modules), "package.json"));
const esbuild = require(join(modules, "esbuild"));
const acorn = require(join(modules, "acorn"));
const packages = new Map([
  ["effect", "EffectPackage"], ["@effect/ui", "UiPackage"],
  ["@effect/ui/html", "HtmlPackage"], ["@effect/ui-kit", "KitPackage"],
]);
const options = { bundle: true, platform: "browser", format: "esm", target: "es2022", nodePaths: [modules] };

export async function runtime(file) {
  const contents = [...packages].map(([spec, name]) => `export * as ${name} from ${JSON.stringify(spec)}`).join("\n");
  await esbuild.build({ ...options, stdin: { contents, resolveDir: dirname(modules) }, outfile: file, minify: true });
}

export async function buildElement(file) {
  const source = await readFile(file, "utf8");
  const { code } = await esbuild.transform(source, { loader: "ts", tsconfigRaw: { compilerOptions: { verbatimModuleSyntax: true } } });
  const ast = acorn.parse(code, { ecmaVersion: "latest", sourceType: "module" });
  const declaration = ast.body.find(s => s.type === "ExportNamedDeclaration" &&
    s.declaration?.kind === "const" && s.declaration.declarations[0].id.name === "uses");
  const array = declaration?.declaration.declarations[0].init;
  if (array?.type !== "ArrayExpression" || !array.elements.every(e => typeof e?.value === "string")) {
    throw Error("expected export const uses = [string literals]");
  }
  const uses = array.elements.map(e => e.value);
  // Keep a literal declaration for the activation's independent module check.
  const contents = code.slice(0, declaration.start) + code.slice(declaration.declaration.start);
  const result = await esbuild.build({ ...options, write: false,
    stdin: { contents, resolveDir: dirname(resolve(file)), sourcefile: basename(file) },
    plugins: [{ name: "page-runtime", setup(build) {
      build.onResolve({ filter: /^(effect|@effect\/ui(?:-kit)?)(\/.*)?$/ }, ({ path }) => {
        if (!packages.has(path)) throw Error("No shared runtime entry for " + path);
        return { path, namespace: "shared" };
      });
      build.onLoad({ filter: /.*/, namespace: "shared" }, ({ path }) => {
        const exports = Object.keys(require(path)).filter(key => /^[a-zA-Z_$][\w$]*$/.test(key) && key !== "default");
        return { contents: `import { ${packages.get(path)} as pkg } from "layers/runtime";\n` +
          exports.map(key => `const e_${key} = /* @__PURE__ */ (() => pkg.${key})(); export { e_${key} as ${key} };`).join("\n") };
      });
    } }], external: ["layers/runtime"], minify: true,
    footer: { js: `export const uses = ${JSON.stringify(uses)};` },
  });
  return result.outputFiles[0].text;
}

if (import.meta.main) {
  const [file, out] = process.argv.slice(2);
  if (file === "--runtime") await runtime(out);
  else await writeFile(out, await buildElement(file));
}
