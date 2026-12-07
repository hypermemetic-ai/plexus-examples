import { Query, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Layer, Schema, Stream } from "effect";

export const uses = ["kiln.heat"];
const Message = UiSchema.TaggedEnum({ Cone: { cone: Schema.Number }, Hours: { hours: Schema.Number } });
const Reading = Schema.Struct({ minute: Schema.Number, celsius: Schema.Number, phase: Schema.String });
// The readings are the kiln's: the Model keeps only which cone and hours the person chose.
class Curve extends Query.StreamService<Curve>()("kiln/Curve", {
  args: { cone: Schema.Number, hours: Schema.Number }, success: Schema.Array(Reading),
}) {}
export const layer = services => Layer.mergeAll(
  Curve.toLayer(({ cone, hours }) => Stream.fromAsyncIterable((async function* () {
    const seen = [];
    for await (const r of services.Kiln.heat(cone, hours)) {
      seen.push({ minute: r.minute, celsius: r.celsius, phase: r.phase });
      yield [...seen];
      await new Promise(resolve => setTimeout(resolve, 90));
    }
  })(), String)),
);

const cones = [2, 6, 10];
const hoursOptions = [2, 6, 10];
const phases = [["climbing", "Climbing", "#c8632a"], ["holding", "Holding", "#184644"], ["cooling", "Cooling", "#4f8fa8"]];
const W = 640, H = 330, L = 54, R = 30, T = 20, B = 40, PW = W - L - R, PH = H - T - B, YMAX = 1400;

export const css = `
  .curve { background:#fffdf6; border:1px solid #d3d9cb; border-radius:10px; padding:22px 26px; color:#16353a; font:15px/1.45 "Source Sans 3",sans-serif }
  .curve header { display:flex; justify-content:space-between; align-items:baseline; gap:12px; flex-wrap:wrap }
  .curve h2 { margin:0; font:600 21px/1.25 "Source Sans 3",sans-serif }
  .curve .status { color:#5b736d; font-variant-numeric:tabular-nums; font-size:14px }
  .curve .choices { display:flex; flex-wrap:wrap; gap:8px 22px; margin:14px 0 6px }
  .curve .group { display:flex; align-items:center; gap:6px }
  .curve .group > span { color:#5b736d; font-size:13px; text-transform:uppercase; letter-spacing:.08em; margin-right:4px }
  .curve .choices button { all:unset; cursor:pointer; padding:6px 12px; border:1px solid #d3d9cb; border-radius:6px; font-weight:600; background:#fff; transition:background .2s,color .2s,border-color .2s }
  .curve .choices button:hover { border-color:#184644 }
  .curve .choices button:focus-visible { outline:2px solid #e8a76a; outline-offset:2px }
  .curve .choices button[aria-pressed=true] { background:#184644; color:#fff; border-color:#184644 }
  .curve svg { display:block; width:100%; height:auto; margin-top:6px }
  .curve svg text { font:12px "Source Sans 3",sans-serif; fill:#5b736d; font-variant-numeric:tabular-nums }
  .curve svg .peak-label { fill:#16353a; font-weight:600; font-size:13px }
  .curve svg .axis-title { fill:#5b736d; font-size:12px }
  .curve .legend { display:flex; gap:18px; flex-wrap:wrap; margin-top:8px; font-size:14px; color:#5b736d }
  .curve .legend i { display:inline-block; width:18px; height:4px; border-radius:2px; margin-right:7px; vertical-align:middle }
  .curve .empty { text-align:center; color:#5b736d; padding:60px 0 }
`;

const nice = n => String(Math.round(n));
export default Html.component({
  name: "Curve", props: Schema.Struct({}), model: Schema.Struct({ cone: Schema.Number, hours: Schema.Number }), message: Message,
  queries: { heat: { query: Curve, args: ({ model }) => ({ cone: model.cone, hours: model.hours }) } },
}).make({
  init: () => ({ cone: 6, hours: 2 }),
  update: {
    Cone: ($, m) => $.evolve({ cone: m.cone }),
    Hours: ($, m) => $.evolve({ hours: m.hours }),
  },
  view: (h, model) => {
    const pts = h.queries.heat.value ?? [];
    const total = model.hours * 60;
    const x = m => L + (m / total) * PW, y = c => T + PH - (Math.min(c, YMAX) / YMAX) * PH;
    const peak = pts.reduce((a, p) => (!a || p.celsius > a.celsius ? p : a), null);
    const last = pts[pts.length - 1];
    const done = last && last.minute >= total;
    const tick = total <= 150 ? 30 : total <= 400 ? 60 : 120;
    const xs = []; for (let m = 0; m <= total; m += tick) xs.push(m);
    const ys = [0, 350, 700, 1050, 1400];
    // each phase's span of readings, joined to the last reading of the one before so the line is continuous
    const runs = phases.map(([id]) => {
      const idx = pts.map((p, i) => (p.phase === id ? i : -1)).filter(i => i >= 0);
      if (!idx.length) return null;
      const from = Math.max(0, idx[0] - 1);
      return pts.slice(from, idx[idx.length - 1] + 1);
    });
    const poly = run => run.map(p => x(p.minute).toFixed(1) + "," + y(p.celsius).toFixed(1)).join(" ");
    const area = pts.length > 1
      ? "M" + x(pts[0].minute).toFixed(1) + "," + y(0).toFixed(1) + " " + pts.map(p => "L" + x(p.minute).toFixed(1) + "," + y(p.celsius).toFixed(1)).join(" ")
        + " L" + x(last.minute).toFixed(1) + "," + y(0).toFixed(1) + " Z"
      : "";
    const labelX = peak ? Math.min(Math.max(x(peak.minute), L + 50), W - R - 50) : 0;

    const chart = h.svg.key("chart").attrs({ viewBox: "0 0 " + W + " " + H, role: "img",
      "aria-label": "Temperature curve for cone " + model.cone + " over " + model.hours + " hours" }).children(
      // phase bands, tinted behind the plot
      ...phases.map(([id, , color], i) => {
        const run = runs[i]; if (!run) return h.g.key("band-" + id);
        const a = x(run[0].minute), b = x(run[run.length - 1].minute);
        return h.rect.key("band-" + id).attrs({ x: String(a), y: String(T), width: String(Math.max(0, b - a)), height: String(PH), fill: color, "fill-opacity": "0.07" });
      }),
      ...ys.map(c => h.g.key("y-" + c).children(
        h.line.attrs({ x1: String(L), x2: String(W - R), y1: String(y(c)), y2: String(y(c)), stroke: "#d6dfd4", "stroke-width": "1" }),
        h.svgText.attrs({ x: String(L - 8), y: String(y(c) + 4), "text-anchor": "end" }).children(String(c)))),
      ...xs.map(m => h.g.key("x-" + m).children(
        h.line.attrs({ x1: String(x(m)), x2: String(x(m)), y1: String(T), y2: String(T + PH), stroke: "#e6ece3", "stroke-width": "1" }),
        h.svgText.attrs({ x: String(x(m)), y: String(T + PH + 17), "text-anchor": "middle" }).children(total > 150 ? (m / 60) + " h" : m + " min"))),
      h.line.key("axis-x").attrs({ x1: String(L), x2: String(W - R), y1: String(T + PH), y2: String(T + PH), stroke: "#5b736d", "stroke-width": "1.2" }),
      h.svgText.key("title-y").attrs({ x: "14", y: String(T + PH / 2), "text-anchor": "middle", transform: "rotate(-90 14 " + (T + PH / 2) + ")", class: "axis-title" }).children("Temperature (°C)"),
      h.svgText.key("title-x").attrs({ x: String(L + PW / 2), y: String(H - 6), "text-anchor": "middle", class: "axis-title" }).children("Time into the firing"),
      h.path.key("area").attrs({ d: area || "M0,0", fill: "#c8632a", "fill-opacity": area ? "0.13" : "0" }),
      ...phases.map(([id, , color], i) => runs[i] && runs[i].length > 1
        ? h.polyline.key("line-" + id).attrs({ points: poly(runs[i]), fill: "none", stroke: color, "stroke-width": "3", "stroke-linejoin": "round", "stroke-linecap": "round" })
        : h.g.key("line-" + id)),
      ...(peak ? [h.g.key("peak").children(
        h.line.attrs({ x1: String(x(peak.minute)), x2: String(x(peak.minute)), y1: String(y(peak.celsius)), y2: String(T + PH), stroke: "#16353a", "stroke-width": "1", "stroke-dasharray": "3 3", opacity: "0.5" }),
        h.circle.attrs({ cx: String(x(peak.minute)), cy: String(y(peak.celsius)), r: "5.5", fill: "#fffdf6", stroke: "#16353a", "stroke-width": "2.5" }),
        h.svgText.attrs({ x: String(labelX), y: String(y(peak.celsius) - 12), "text-anchor": "middle", class: "peak-label" }).children("Peak " + nice(peak.celsius) + " °C · min " + peak.minute))] : [])
    );

    const group = (label, key, opts, current, make, fmt) => h.div.key("group-" + key).class("group").children(
      h.span(label),
      ...opts.map(o => h.button.key(key + "-" + o).attr("aria-pressed", String(current === o)).on("click", make(o)).children(fmt(o))));

    return h.section.class("curve").children(
      h.header(h.h2("Temperature curve"),
        h.span.key("status").class("status").children(!last ? "Reading the kiln…" : done ? "Complete · " + total + " minutes" : "Reading · minute " + last.minute + " of " + total)),
      h.div.key("choices").class("choices").children(
        group("Cone", "cone", cones, model.cone, o => Message.Cone({ cone: o }), o => "Cone " + o),
        group("Hours", "hours", hoursOptions, model.hours, o => Message.Hours({ hours: o }), o => o + " h")),
      pts.length ? chart : h.div.key("empty").class("empty").children("Waiting for the first reading…"),
      h.div.key("legend").class("legend").children(...phases.map(([id, label, color]) =>
        h.span.key("legend-" + id).children(h.i.attr("style", "background:" + color), label)))
    );
  },
});
