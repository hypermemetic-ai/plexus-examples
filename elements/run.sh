#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
export CARGO_TARGET_DIR="$HOME/.cache/cargo-target/LAYERS-46"
export CARGO_BUILD_BUILD_DIR="$CARGO_TARGET_DIR/build"
export ELEMENTS_ASSETS="$CARGO_TARGET_DIR/web"
cargo build --locked -p elements
mkdir -p "$ELEMENTS_ASSETS"
node build.mjs --runtime "$ELEMENTS_ASSETS/runtime.js"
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
exec "$binary" --ws "127.0.0.1:4803" --data "${ELEMENTS_DATA:-$CARGO_TARGET_DIR/data}"
