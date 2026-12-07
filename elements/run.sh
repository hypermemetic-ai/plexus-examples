#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
export CARGO_TARGET_DIR="$HOME/.cache/cargo-target/LAYERS-44"
export CARGO_BUILD_BUILD_DIR="$CARGO_TARGET_DIR/build"
export ELEMENTS_ASSETS="$CARGO_TARGET_DIR/web"
cargo build -p elements
mkdir -p "$ELEMENTS_ASSETS/modules"
node build.mjs --runtime "$ELEMENTS_ASSETS/runtime.js"
for name in app heat note log; do
    node build.mjs "src/$name.effect-ui.ts" "$ELEMENTS_ASSETS/modules/$name.js"
done
cp web/place.js web/select.js "$ELEMENTS_ASSETS/"
cargo build --locked --manifest-path ../../plexus-proto-web/Cargo.toml --profile web --target wasm32-unknown-unknown
cp "$CARGO_TARGET_DIR/wasm32-unknown-unknown/web/plexus_proto_web.wasm" "$ELEMENTS_ASSETS/"
node --no-warnings --input-type=module -e '
    import { stripTypeScriptTypes } from "node:module";
    import { readFileSync } from "node:fs";
    process.stdout.write(stripTypeScriptTypes(readFileSync("../../plexus-rt/plexus-rt.ts", "utf8")));
' > "$ELEMENTS_ASSETS/plexus-rt.js"
binary="$CARGO_TARGET_DIR/debug/elements"
for name in elements kiln; do
    "$binary" --client "$name" | node --no-warnings --input-type=module -e '
        import { stripTypeScriptTypes } from "node:module";
        import { readFileSync } from "node:fs";
        const source = readFileSync(0, "utf8");
        process.stdout.write(stripTypeScriptTypes(source).replace("\"./plexus-rt.ts\"", "\"./plexus-rt.js\""));
    ' > "$ELEMENTS_ASSETS/$name.js"
done
export ELEMENTS_HTTP_PORT=4802
exec "$binary" --ws "127.0.0.1:4801" --data "${ELEMENTS_DATA:-$CARGO_TARGET_DIR/data}"
