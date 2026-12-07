# The firing room

From the LAYERS-44 examples worktree, start the demo in the foreground.

```sh
./elements/run.sh
```

Open [the firing room](http://127.0.0.1:4802/) in Chromium. WebSocket listens on 127.0.0.1:4801. Through the HTTPS proxy the same page connects to its own origin at `/ws`. Ctrl-C stops the service.

On this machine the script uses Node 24, the Rust wasm32-unknown-unknown target, and the installed packages in `~/dev/controlflow/hypermemetic/plexus-ui-LAYERS-39/node_modules`. It builds one shared browser runtime, compiles the four TypeScript sources locally, builds the codec and generated service clients, then starts the native binary. Startup puts the four modules and places app at `/`, with heat, note and log in its named places. Build products, generated modules and the default SQLite stores are under `~/.cache/cargo-target/LAYERS-44`.

## Build and put a change

With the page open, run this in a second terminal from the worktree root.

```sh
work="$HOME/.cache/cargo-target/LAYERS-44"
sed 's/Observations from this firing…/What changed in the glaze?/' \
  elements/src/note.effect-ui.ts > "$work/note.effect-ui.ts"
node elements/put.mjs note "$work/note.effect-ui.ts"
```

The put tool builds the source and prints the SHA-256 of the stored JavaScript. To inspect the module separately and then restore the original note, run

```sh
node elements/build.mjs "$work/note.effect-ui.ts" "$work/changed-note.js"
node elements/put.mjs note elements/src/note.effect-ui.ts
```

## Ask the open page

Type into the note. With one tab open, these commands list it and read its unsaved Model. With several tabs, choose the corresponding id from the list.

```sh
ws=ws://127.0.0.1:4801/
work="$HOME/.cache/cargo-target/LAYERS-44"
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

Run from the worktree root. Stop the foreground demo before the browser check, which starts its own service on 4801 and 4802 with a fresh store under the same target directory.

```sh
export CARGO_TARGET_DIR="$HOME/.cache/cargo-target/LAYERS-44"
export CARGO_BUILD_BUILD_DIR="$CARGO_TARGET_DIR/build"
export PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright"
node elements/tests/facts.mjs
env -u PLEXUS_DATA cargo test -p elements
node elements/tests/page.mjs
```

The browser check opens two Chromium pages and invokes the installed axon executable against the service. Its screenshots are [first paint](screenshots/first-paint.png), [row arriving](screenshots/row-arriving.png), [selection](screenshots/selection.png), and [comment after replacement](screenshots/comment-after-replacement.png).
