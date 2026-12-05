# The firing room

Open [the page](http://127.0.0.1:4798/) to watch the kiln and write a firing note. The heading and both panels are ES modules in the elements store. A put changes the open page.

## Run

From the examples worktree, with Node 24.2+ and the Rust target `wasm32-unknown-unknown` installed, run

```sh
./elements/run.sh
```

The script builds the native service and browser codec, strips the types from the sibling runtime and both macro-generated clients, and runs the service in the foreground. HTTP listens on 127.0.0.1:4798 and WebSocket on 127.0.0.1:4797. Each start puts the three files in `elements/modules/` and places them at their following names, with `app` at `/`. Older versions remain readable. Data and build products live under `~/.cache/cargo-target/LAYERS-42/`. Ctrl-C stops the service.

If a port is occupied, set `ELEMENTS_HTTP_PORT` or `ELEMENTS_WS_PORT` before running. Also set the latter for the put commands if using a different WebSocket port. `ELEMENTS_DATA` selects a different database directory.

## Change an open page

With the page open, run these commands from the worktree root in a second terminal. The first put changes the heat label. The second restores the checked-in module.

```sh
sed 's/Kiln temperature/Chamber temperature/' elements/modules/heat.js > /tmp/LAYERS-42-warmer.js
node elements/put.mjs heat /tmp/LAYERS-42-warmer.js
node elements/put.mjs heat elements/modules/heat.js
```

For an edited root or note, put its file the same way.

```sh
node elements/put.mjs app elements/modules/app.js
node elements/put.mjs note elements/modules/note.js
```

Each command prints the SHA-256 of the exact source text. Putting an older version promotes it to the head of its name. A pinned place holds its chosen hash. Props are JSON text on the wire and decoded values at mount and update.

## Author an element

Declare dependencies with a top-level `export const uses = ["kiln.heat"]` or `export const uses = []`. Put parses the array of string literals and checks each entry against the served interfaces. At mount, `services.Kiln` is the generated kiln client if the module declared a kiln method. The client is scoped by activation. Code runs in the page as a trusted local author.

Export a synchronous `mount(target, { props, services, state })` that draws inside the target and returns `update(props)`, `snapshot()`, and `destroy()`. Return local state from `snapshot` and release streams and listeners in `destroy`. A parent draws child locations with `data-place` marks. On replacement the host reuses the target and moves existing child targets to the new marks. If an import or mount throws, the previous element stays active. A throwing module is responsible for any side effects it started outside the target.

## Run the checks

From the worktree root, run the activation tests with an in-memory store.

```sh
export CARGO_TARGET_DIR="$HOME/.cache/cargo-target/LAYERS-42"
export CARGO_BUILD_BUILD_DIR="$CARGO_TARGET_DIR/build"
env -u PLEXUS_DATA cargo test -p elements
```

After `./elements/run.sh` has prepared the binary and clients, run the browser check. It starts its own loopback service on two available high ports, seeds a temporary store under the build target, and removes the store on exit. The Chromium clock controls the display interval so the test can replace heat at exactly 12 real service readings.

```sh
NODE_PATH="$HOME/dev/controlflow/hypermemetic/menger/perf/node_modules" node elements/tests/page.mjs
```

The check writes `first-paint.png` and `heat-replaced.png` under `$CARGO_TARGET_DIR/screenshots/`. Set `ELEMENTS_SCREENSHOTS` to choose an output directory. The checked-in captures show the first reading and the thirteenth, after replacing only heat.

[First paint](screenshots/first-paint.png) · [After replacing heat](screenshots/heat-replaced.png)
