# The firing room

From the LAYERS-46 worktree root, start the demo in the foreground.

```sh
./elements/run.sh
```

Open the firing room at [127.0.0.1:4804](http://127.0.0.1:4804/). Axon connects to the WebSocket on 127.0.0.1:4803. Through an HTTPS proxy, the page connects to its own origin at `/ws`. Ctrl-C stops the service.

Startup builds the shared Effect runtime once with esbuild, prepares the browser codec and clients, and starts the native service. The service puts the runtime, authors app, heat, note and log from their TypeScript, and places app at `/` with the three children in their named places. The generated assets, Axon cache and default SQLite data live under `~/.cache/cargo-target/LAYERS-46`. Startup requires Rust with the wasm32-unknown-unknown target, Node 24 and the pinned packages in `~/dev/controlflow/hypermemetic/plexus-ui-LAYERS-39/node_modules`.

## Author with Axon

In another terminal, from the worktree root, send the file and read its exact text back. The answer's version is the SHA-256 of the emitted JavaScript.

```sh
ws=ws://127.0.0.1:4803/
export XDG_CACHE_HOME="$HOME/.cache/cargo-target/LAYERS-46"
version=$(axon -j "$ws" elements author --name note --source @elements/src/note.effect-ui.ts | jq -er .version)
axon -j "$ws" elements source --version "$version" | jq -j . > "$XDG_CACHE_HOME/note.effect-ui.ts"
cmp elements/src/note.effect-ui.ts "$XDG_CACHE_HOME/note.effect-ui.ts"
```

Follow that copy, then edit and save it while watching the page. The follower sends its current contents immediately and prints the version or refusal and elapsed milliseconds for each save. It uses system Python 3 with PyGObject/Gio and Axon. The elapsed time covers the file event through the service reply. The browser check below measures through drawing.

```sh
./elements/follow.py note "$XDG_CACHE_HOME/note.effect-ui.ts"
```

The Rust compiler accepts static named and namespace imports from `effect`, `@effect/ui`, `@effect/ui/html` and `@effect/ui-kit`. Type-only imports from those packages are erased. The runtime builder and compiler share the export inventory in `elements/runtime.json`. The compiler strips TypeScript types, checks the literal `export const uses` against served methods, and includes a source digest so whitespace and type-only edits round-trip. It performs syntax checks without type checking or executing the element. A refusal reports the element and its one-based source line and column. Dynamic imports, package re-exports, CommonJS imports, decorators and TSX are outside this compiler's input format.

## Ask the open page

Type into the note. With one tab open, these commands list it and read its unsaved Model. With several tabs, choose the corresponding id from the list.

```sh
ws=ws://127.0.0.1:4803/
work="$HOME/.cache/cargo-target/LAYERS-46"
export XDG_CACHE_HOME="$work"
axon -j "$ws" elements pages
tab=$(axon -j "$ws" elements pages | jq -er '.[0].id')
axon -j "$ws" elements snapshot --tab "$tab" > "$work/snapshot.json"
jq . "$work/snapshot.json"
```

Submit just the note's entry. The version and element identify the view to which the edit applies.

```sh
jq '{places:{note:(.places.note | .state.text = "Check the witness cone")}}' \
  "$work/snapshot.json" > "$work/edit.json"
axon -j "$ws" elements submit --tab "$tab" --state "@$work/edit.json"
```

Turn on selection, hover over a row or button, and click to read its three-part name. Leave a comment either in the page's selection form or with the command below. Toggle selection off to use the kiln button.

```sh
axon -j "$ws" elements select --tab "$tab" --enabled true
axon -j "$ws" elements comment --place log --element log --key vent --text 'Check before firing'
axon -j "$ws" elements select --tab "$tab" --enabled false
```

## Authoring

Each `src/*.effect-ui.ts` exports a default `Html.component(…).make(…)` and a literal `export const uses = […];`. An optional `layer(services)` supplies its Effect commands or queries. The heat source follows the kiln through a stream query. Its Model is an empty struct. A new version reads the service again.

The host encodes and decodes Models with `Schema.toCodecJson`. When a saved value fails to decode, an optional `migrate(oldEncoded)` returns the new encoded value. Without it, the new version starts from its own `init` and the page displays the schema error. A shared-state submission validates every referenced place before applying the first edit.

Use `.key("vent")` on a view node for a durable comment target. Keyed ancestors distinguish repeated keys in separate groups. The host reflects view keys into DOM attributes. For unkeyed views it derives names from the view's tag, id, field name, label, title, click message or text. Indistinguishable unkeyed nodes have only a live-node identity. A separate tab needs a distinguishable view key to resolve a pin on those nodes. Text belongs to its enclosing element.

The optional `css` export supplies a stylesheet. A `transition` string asks the host to start a browser view transition around the replacement. Log gives each row `view-transition-name:match-element` and styles the entry and exit snapshots with its own keyframes.

## Checks

Run from the worktree root. Stop the foreground demo before the browser check, which starts its own service on 4803 and 4804 with a fresh store under the same target directory.

```sh
export CARGO_TARGET_DIR="$HOME/.cache/cargo-target/LAYERS-46"
export CARGO_BUILD_BUILD_DIR="$CARGO_TARGET_DIR/build"
export PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright"
node elements/tests/facts.mjs
env -u PLEXUS_DATA cargo test --locked -p elements
node elements/tests/page.mjs
```

The browser check invokes Axon against a fresh service, opens Chromium pages and follows a scratch copy of note. It checks twelve alternating in-place writes and atomic replacements, verifies each printed version, and prints every save-to-drawn time, the median and the worst. Screenshots and the test database are saved under a new `browser-*/` directory in the target directory for each run.
