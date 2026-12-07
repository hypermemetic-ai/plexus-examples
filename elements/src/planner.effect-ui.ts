import { Command, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Layer, Schema } from "effect";

export const uses = ["kiln.fire"];
const Message = UiSchema.TaggedEnum({
  SetCone: { cone: Schema.Number },
  SetHours: { hours: Schema.String },
  SetLoader: { who: Schema.String },
  Start: {},
  Started: { id: Schema.Number },
  Refused: { code: Schema.String, why: Schema.String },
});
class Fire extends Command.Service<Fire>()("kiln/PlannerFire", {
  args: { cone: Schema.Number, hours: Schema.Number, who: Schema.String }, success: Message, mode: "queue",
}) {}
// A refusal arrives as { code, message } (or as text holding them); read both shapes.
const refusal = e => {
  let code = e?.code ?? e?.error?.code, why = e?.message ?? e?.error?.message;
  if (!code) {
    const s = String(e?.message ?? e);
    code = /too-hot/.test(s) ? "too-hot" : /unattended/.test(s) ? "unattended" : "";
    why = s;
  }
  return Message.Refused({ code: String(code), why: String(why ?? "") });
};
export const layer = services => Layer.mergeAll(
  Fire.toLayer(Effect.succeed(({ cone, hours, who }) =>
    Effect.tryPromise({ try: () => services.Kiln.fire(cone, hours, who), catch: e => e }).pipe(Effect.match({
      onSuccess: r => Message.Started({ id: Number(r?.id ?? 0) }), onFailure: refusal,
    })))),
);
const uses_ = {
  1: "Low-fire: overglaze, china paint, lustre",
  2: "Low-fire: earthenware, decals",
  3: "Low-fire: earthenware glaze",
  4: "Bisque for lower-fire clays",
  5: "Bisque for stoneware and porcelain",
  6: "Earthenware glaze, standard bisque",
  7: "Mid-range: glossy glazes on stoneware",
  8: "Mid-range stoneware glaze",
  9: "Stoneware and porcelain glaze",
  10: "Stoneware glaze, the kiln's ceiling",
  11: "Beyond this kiln: high porcelain",
  12: "Beyond this kiln: industrial",
};
export const css = `
  .planner { background:#fffdf6; border:1px solid #d3d9cb; border-radius:10px; padding:22px 26px; color:#16353a; font:15px/1.45 "Source Sans 3", sans-serif }
  .planner h2 { margin:0 0 16px; font:600 21px/1.25 "Source Sans 3", sans-serif }
  .planner .conerow { display:flex; align-items:center; justify-content:flex-start; gap:14px; margin-top:4px }
  .planner .what { flex:1; text-align:left !important; margin:0 !important }
  .planner .big { font:700 56px/1 Georgia, serif; font-variant-numeric:tabular-nums; min-width:1.3em; transition:color .3s }
  .planner .big.hot { color:#c8632a }
  .planner .what { color:#5b736d; transition:opacity .2s }
  .planner .field { display:block; margin:0 0 16px }
  .planner .label { display:block; font-weight:600; margin-bottom:6px }
  .planner input[type=range] { width:100%; accent-color:#c8632a }
  .planner input[type=text], .planner input[type=number] { box-sizing:border-box; width:100%; padding:8px 10px; border:1px solid #d3d9cb; border-radius:6px; background:#fff; color:#16353a; font:inherit; transition:border-color .2s, box-shadow .2s }
  .planner input:hover { border-color:#9fb0a5 }
  .planner input:focus-visible { outline:none; border-color:#184644; box-shadow:0 0 0 3px #18464433 }
  .planner .bad input { border-color:#b8321f }
  .planner .err { margin:6px 0 0; color:#b8321f; font-size:14px }
  .planner .ticks { display:flex; justify-content:space-between; color:#5b736d; font-size:12px; font-variant-numeric:tabular-nums }
  .planner .summary { margin:4px 0 16px; padding:10px 0; border-top:1px solid #d6dfd4; border-bottom:1px solid #d6dfd4; color:#5b736d }
  .planner button { background:#184644; color:#fff; border:0; border-radius:6px; padding:8px 14px; font:inherit; font-weight:600; cursor:pointer; transition:background .2s, opacity .2s }
  .planner button:hover:not(:disabled) { background:#0f3231 }
  .planner button:focus-visible { outline:2px solid #c8632a; outline-offset:2px }
  .planner button:disabled { opacity:.55; cursor:progress }
  .planner .ok { margin:14px 0 0; color:#1f6b45; font-weight:600 }
`;
export default Html.component({
  name: "Planner", props: Schema.Struct({}),
  model: Schema.Struct({
    cone: Schema.Number, hours: Schema.String, who: Schema.String, busy: Schema.Boolean,
    code: Schema.String, why: Schema.String, done: Schema.Number,
  }),
  message: Message,
}).make({
  init: () => ({ cone: 6, hours: "8", who: "", busy: false, code: "", why: "", done: 0 }),
  update: {
    SetCone: ($, m) => $.evolve({ cone: m.cone }),
    SetHours: ($, m) => $.evolve({ hours: m.hours }),
    SetLoader: ($, m) => $.evolve({ who: m.who }),
    Start: $ => $.model.busy ? $ : $.evolve({ busy: true, code: "", why: "", done: 0 })
      .run(Fire.make({ cone: $.model.cone, hours: Number($.model.hours) || 0, who: $.model.who })),
    Started: ($, m) => $.evolve({ busy: false, done: m.id }),
    Refused: ($, m) => $.evolve({ busy: false, code: m.code, why: m.why }),
  },
  view: (h, model) => {
    const hoursErr = model.hours.trim() === "" || !(Number(model.hours) > 0) ? "Enter a number of hours above zero." : "";
    const coneErr = model.code === "too-hot" ? "This kiln only goes to cone 10 — pick a lower cone." : "";
    const whoErr = model.code === "unattended" ? "Someone has to be named as loading the kiln." : "";
    const other = model.code && !coneErr && !whoErr ? model.why || "The kiln refused this firing." : "";
    const hours = Number(model.hours);
    const summary = "Cone " + model.cone + " for " + (hoursErr ? "…" : hours + (hours === 1 ? " hour" : " hours")) +
      ", loaded by " + (model.who.trim() || "…");
    return h.section.class("planner").children(
      h.h2("Plan a firing"),
      h.div.key("cone-field").class("field" + (coneErr ? " bad" : "")).children(
        h.label.attr("for", "planner-cone").class("label").children("Cone"),
        h.div.class("conerow").children(
          h.span.key("cone-big").class("big" + (model.cone > 10 ? " hot" : "")).children(String(model.cone)),
          h.span.key("cone-what").class("what").children(uses_[model.cone])),
        h.input.key("cone").attr("id", "planner-cone").attr("type", "range").attr("min", "1").attr("max", "12").attr("step", "1")
          .value(String(model.cone)).on("input", ({ value }) => Message.SetCone({ cone: Number(value) })),
        h.div.class("ticks").children(...[1, 3, 5, 7, 9, 12].map(n => h.span.key("tick-" + n).children(String(n)))),
        ...(coneErr ? [h.p.key("cone-err").class("err").attr("role", "alert").children(coneErr)] : [])),
      h.div.key("hours-field").class("field" + (hoursErr && model.hours !== "" ? " bad" : "")).children(
        h.label.attr("for", "planner-hours").class("label").children("Hours"),
        h.input.key("hours").attr("id", "planner-hours").attr("type", "number").attr("min", "0.5").attr("step", "0.5")
          .value(model.hours).on("input", ({ value }) => Message.SetHours({ hours: value })),
        ...(hoursErr ? [h.p.key("hours-err").class("err").children(hoursErr)] : [])),
      h.div.key("who-field").class("field" + (whoErr ? " bad" : "")).children(
        h.label.attr("for", "planner-who").class("label").children("Loaded by"),
        h.input.key("who").attr("id", "planner-who").attr("type", "text").attr("placeholder", "Who loaded the kiln?")
          .value(model.who).on("input", ({ value }) => Message.SetLoader({ who: value })),
        ...(whoErr ? [h.p.key("who-err").class("err").attr("role", "alert").children(whoErr)] : [])),
      h.p.key("summary").class("summary").children(summary),
      h.button.key("start").attr("type", "button").disabled(model.busy || !!hoursErr)
        .on("click", Message.Start()).children(model.busy ? "Starting…" : "Start firing"),
      ...(other ? [h.p.key("other-err").class("err").attr("role", "alert").children(other)] : []),
      ...(model.done ? [h.p.key("ok").class("ok").attr("role", "status").children("Firing #" + model.done + " started.")] : []),
    );
  },
});
