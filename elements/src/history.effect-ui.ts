import { UiSchema, Query } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema, Stream, Layer } from "effect";

export const uses = ["kiln.log", "kiln.hottest", "kiln.get"];
const Message = UiSchema.TaggedEnum({ Open: { id: Schema.Number }, Close: {}, Refresh: {} });
const Firing = Schema.Struct({ id: Schema.Number, cone: Schema.Number, hours: Schema.Number, by: Schema.String });
// The kiln's log and its hottest firing; the Model keeps only `epoch`, which makes the read happen again.
class Log extends Query.StreamService<Log>()("kiln/HistoryLog", {
  args: { epoch: Schema.Number }, success: Schema.Struct({ rows: Schema.Array(Firing), hottest: Schema.Number }),
}) {}
class One extends Query.StreamService<One>()("kiln/HistoryOne", {
  args: { id: Schema.Number, epoch: Schema.Number }, success: Firing,
}) {}
const norm = r => ({ id: r.id, cone: r.cone, hours: r.hours, by: r["loaded-by"] ?? r.loadedBy ?? r.loaded_by ?? "" });
const once = p => Stream.fromAsyncIterable((async function* () { yield await p(); })(), String);
export const layer = services => Layer.mergeAll(
  Log.toLayer(() => once(async () => {
    const [rows, top] = await Promise.all([services.Kiln.log(), services.Kiln.hottest().catch(() => null)]);
    return { rows: rows.map(norm).sort((a, b) => b.id - a.id), hottest: top ? top.id : 0 };
  })),
  One.toLayer(({ id }) => once(async () => norm(await services.Kiln.get(id)))),
);

export const css = `
  .history { display:grid; gap:18px; color:#16353a; font:15px/1.45 "Source Sans 3", sans-serif }
  .history header { display:flex; align-items:flex-end; justify-content:space-between; gap:16px; flex-wrap:wrap }
  .history h2 { margin:0; font:600 21px/1.25 "Source Sans 3", sans-serif }
  .history .summary { margin:4px 0 0; color:#5b736d }
  .history .summary b { font:600 17px Georgia, serif; color:#16353a; font-variant-numeric:tabular-nums }
  .history .refresh { background:#184644; color:#fff; border:0; border-radius:6px; padding:8px 14px; font:inherit; cursor:pointer; transition:background .2s, transform .2s }
  .history .refresh:hover { background:#1f5a57 }
  .history .refresh:focus-visible, .history tr:focus-visible, .history .close:focus-visible { outline:2px solid #c8632a; outline-offset:2px }
  .history .layout { display:grid; grid-template-columns:minmax(0,1fr); gap:18px; align-items:start }
  .history .layout.open { grid-template-columns:minmax(0,1.6fr) minmax(240px,1fr) }
  .history .card { background:#fffdf6; border:1px solid #d3d9cb; border-radius:10px; padding:22px 26px }
  .history .tablecard { padding:10px 14px }
  .history table { width:100%; border-collapse:collapse; font-variant-numeric:tabular-nums }
  .history th { text-align:left; font-weight:600; font-size:13px; color:#5b736d; padding:8px 12px; border-bottom:1px solid #d6dfd4 }
  .history td { padding:11px 12px; border-bottom:1px solid #d6dfd4 }
  .history tr:last-child td { border-bottom:0 }
  .history th.num, .history td.num { text-align:right }
  .history tbody tr { cursor:pointer; transition:background .2s }
  .history tbody tr:hover { background:#f3f1e3 }
  .history tbody tr.sel { background:#efe9d3; box-shadow:inset 3px 0 0 #c8632a }
  .history .badge { display:inline-block; margin-left:8px; padding:1px 8px; border-radius:999px; background:#c8632a; color:#fff; font-size:12px; font-weight:600 }
  .history .state { color:#5b736d; text-align:center; padding:34px 0 }
  .history .state.loading { animation:hist-pulse 1.2s ease-in-out 6 }
  @keyframes hist-pulse { 50% { opacity:.45 } }
  .history .detail h3 { margin:0 0 4px; font:600 18px/1.3 "Source Sans 3", sans-serif }
  .history .detail .big { font:600 44px/1.1 Georgia, serif; font-variant-numeric:tabular-nums }
  .history .detail dl { display:grid; grid-template-columns:auto 1fr; gap:6px 16px; margin:14px 0 0 }
  .history .detail dt { color:#5b736d } .history .detail dd { margin:0 }
  .history .close { float:right; background:none; border:0; color:#5b736d; font-size:20px; cursor:pointer; line-height:1 }
  .history .close:hover { color:#c8632a }
`;

export default Html.component({
  name: "History", props: Schema.Struct({}), model: Schema.Struct({ open: Schema.Number, epoch: Schema.Number }), message: Message,
  queries: {
    log: { query: Log, args: ({ model }) => ({ epoch: model.epoch }) },
    one: { query: One, args: ({ model }) => model.open > 0 ? { id: model.open, epoch: model.epoch } : undefined },
  },
}).make({
  init: () => ({ open: 0, epoch: 0 }),
  update: {
    Open: ($, m) => $.evolve({ open: $.model.open === m.id ? 0 : m.id }),
    Close: $ => $.evolve({ open: 0 }),
    Refresh: $ => $.evolve({ epoch: $.model.epoch + 1 }),
  },
  view: (h, model) => {
    const data = h.queries.log.value;
    const rows = data?.rows ?? [];
    const hours = rows.reduce((s, r) => s + r.hours, 0);
    const f = h.queries.one.value;
    const table = !data
      ? h.div.key("loading").class("state loading").children("Reading the kiln log…")
      : rows.length === 0
        ? h.div.key("empty").class("state").children("No firings yet. The first one will appear here.")
        : h.table.key("table").children(
          h.thead(h.tr(h.th("Firing"), h.th.class("num").children("Cone"), h.th.class("num").children("Hours"), h.th("Loaded by"))),
          h.tbody(...rows.map(r => h.tr.key("row-" + r.id).class(r.id === model.open ? "sel" : "")
            .attr("tabindex", "0").attr("aria-selected", String(r.id === model.open))
            .on("click", Message.Open({ id: r.id })).children(
              h.td("#" + r.id, ...(r.id === data.hottest ? [h.span.key("hot").class("badge").children("Hottest")] : [])),
              h.td.class("num").children(String(r.cone)), h.td.class("num").children(r.hours.toFixed(1)), h.td(r.by)))));
    const detail = model.open === 0 ? [] : [h.aside.key("detail").class("card detail").children(
      h.button.key("close").class("close").attr("aria-label", "Close details").on("click", Message.Close()).children("×"),
      ...(!f ? [h.p.key("dl").class("state").children("Loading firing #" + model.open + "…")] : [
        h.h3("Firing #" + f.id + (f.id === data?.hottest ? " · hottest" : "")),
        h.div.class("big").children("Cone " + f.cone),
        h.dl(h.dt("Hours"), h.dd(f.hours.toFixed(1)), h.dt("Loaded by"), h.dd(f.by), h.dt("Firing"), h.dd("#" + f.id)),
      ]))];
    return h.section.class("history").children(
      h.header(
        h.div(h.h2("Firing log"), h.p.class("summary").children(
          h.b(data ? String(rows.length) : "–"), rows.length === 1 ? " firing · " : " firings · ", h.b(data ? hours.toFixed(1) : "–"), " hours in total")),
        h.button.key("refresh").class("refresh").on("click", Message.Refresh()).children("Refresh")),
      h.div.class("layout" + (model.open ? " open" : "")).children(
        h.div.key("table-card").class("card tablecard").children(table), ...detail));
  },
});
