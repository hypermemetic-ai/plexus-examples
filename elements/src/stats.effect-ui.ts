import { Command, Query, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Layer, Schema } from "effect";

export const uses = ["kiln.log"];
const Message = UiSchema.TaggedEnum({ Refresh: {} });
// One firing as the kiln's client decodes it: the wire's `loaded-by` arrives as `loadedBy`.
const Firing = Schema.Struct({
  id: Schema.Number, cone: Schema.Number, hours: Schema.Number, loadedBy: Schema.String,
});
// The log is the kiln's: nothing of it is copied into the Model. The query reads it again on Refresh.
class Log extends Query.Service<Log>()("stats/Log", {
  args: {}, success: Schema.Array(Firing), staleTime: "30 seconds",
}) {}
// Refresh runs nothing of its own: invalidating the log makes its query read the kiln again.
class Refresh extends Command.Service<Refresh>()("stats/Refresh", {
  args: {}, mode: "queue", invalidates: () => [Log],
}) {}
export const layer = services => Layer.mergeAll(
  Refresh.toLayer(Effect.succeed(() => Effect.void)),
  // The kiln's log is oldest first, so the last firing is the most recent. A failed read shows as empty.
  Log.toLayer(() => Effect.promise(() => services.Kiln.log().catch(() => []))),
);
export const css = `
  .stats { margin:0 0 22px }
  .stats .bar { display:flex; justify-content:flex-end; margin:0 0 10px }
  .stats .refresh { all:unset; cursor:pointer; padding:5px 10px; border-radius:6px; font:600 13px/1.2 "Source Sans 3",sans-serif; color:#5b736d; transition:background .2s,color .2s }
  .stats .refresh:hover { background:#e7ede3; color:#16353a }
  .stats .refresh:focus-visible { outline:2px solid #c8632a; outline-offset:2px }
  .stats .grid { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:14px }
  @media (max-width:720px) { .stats .grid { grid-template-columns:repeat(2,minmax(0,1fr)) } }
  .stats .tile { background:#fffdf6; border:1px solid #d3d9cb; border-radius:10px; padding:22px 26px; min-width:0; transition:border-color .3s }
  .stats .tile:hover { border-color:#b9c4b4 }
  .stats .label { display:block; font:600 13px/1.3 "Source Sans 3",sans-serif; color:#5b736d; letter-spacing:.02em }
  .stats .value { display:block; margin-top:10px; font:400 34px/1.1 Georgia,serif; color:#16353a; font-variant-numeric:tabular-nums; overflow-wrap:anywhere; transition:color .3s }
  .stats .unit { font-size:16px; color:#5b736d; margin-left:4px }
`;
const dash = "—";
export default Html.component({
  name: "Stats", props: Schema.Struct({}), model: Schema.Struct({}), message: Message,
  queries: { log: { query: Log, args: () => ({}) } },
}).make({
  init: () => ({}),
  update: {
    Refresh: $ => $.evolve({}).run(Refresh.make({})),
  },
  view: (h, model) => {
    const firings = h.queries.log.value ?? [];
    const empty = firings.length === 0;
    const count = empty ? dash : String(firings.length);
    const hours = empty ? dash : String(Math.round(firings.reduce((sum, f) => sum + f.hours, 0) * 10) / 10);
    const hottest = empty ? dash : String(Math.max(...firings.map(f => f.cone)));
    const last = empty ? dash : firings[firings.length - 1].loadedBy;
    const tile = (key, label, value, unit) => h.div.key(key).class("tile").children(
      h.span.class("label").children(label),
      h.span.class("value").children(value, unit ? h.span.class("unit").children(unit) : ""),
    );
    return h.section.class("stats").children(
      h.div.class("bar").children(
        h.button.key("refresh").class("refresh").on("click", Message.Refresh()).children("Refresh"),
      ),
      h.div.class("grid").children(
        tile("firings", "Firings", count),
        tile("hours", "Hours fired", hours, empty ? "" : "h"),
        tile("hottest", "Hottest cone", hottest),
        tile("last", "Last loaded by", last),
      ),
    );
  },
});
