import { Command, Query, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Layer, Schema, Stream } from "effect";

export const uses = ["kiln.fire", "kiln.heat"];
const Message = UiSchema.TaggedEnum({ Fire: {}, Fired: {}, Failed: { why: Schema.String } });
class Fire extends Command.Service<Fire>()("kiln/Fire", { args: {}, success: Message, mode: "queue" }) {}
// Every temperature of the firing a press started, as the kiln reads it. They are the kiln's: the Model
// keeps only which firing this is (`run`), and the readings are read from the kiln again.
const Reading = Schema.Struct({ minute: Schema.Number, celsius: Schema.Number, phase: Schema.String });
class Temps extends Query.StreamService<Temps>()("kiln/Temps", {
  args: { run: Schema.Number }, success: Schema.Array(Reading),
}) {}
export const layer = services => Layer.mergeAll(
  Fire.toLayer(Effect.succeed(() =>
    Effect.tryPromise(() => services.Kiln.fire(6, 2, "Firing room")).pipe(Effect.match({
      onSuccess: () => Message.Fired(), onFailure: e => Message.Failed({ why: String(e) }),
    })))),
  Temps.toLayer(() => Stream.fromAsyncIterable((async function* () {
    const seen = [];
    for await (const r of services.Kiln.heat(6, 2)) {
      seen.push({ minute: r.minute, celsius: r.celsius, phase: r.phase });
      yield [...seen];
      await new Promise(resolve => setTimeout(resolve, 200));
    }
  })(), String)),
);
// A Model from before the temperatures were logged has no `run`.
export const migrate = old => ({ status: old.status ?? "", run: old.run ?? 0 });
const rows = [["load", "Load the bisque ware"], ["vent", "Open the kiln vent"]];
export const transition = "firing-rows";
export const css = `
  ::view-transition-old(.firing-row):only-child { animation: row-out .45s ease-in both }
  ::view-transition-new(.firing-row):only-child { animation: row-in .9s ease-out both }
  @keyframes row-in { from { opacity:0; transform:translateX(-36px) } }
  @keyframes row-out { to { opacity:0; transform:translateX(36px) } }
  .log .temps { max-height:260px; overflow:auto; padding:0; margin:10px 0 0; list-style:none; font-variant-numeric:tabular-nums }
  .log .temps li { display:grid; grid-template-columns:7em 6em 1fr; padding:5px 0 }
  .log .temps:empty { display:none }
  .log h3 { margin:18px 0 0; font:600 15px/1.3 inherit }
`;
export default Html.component({
  name: "Log", props: Schema.Struct({}), model: Schema.Struct({ status: Schema.String, run: Schema.Number }), message: Message,
  queries: { temps: { query: Temps, args: ({ model }) => model.run > 0 ? { run: model.run } : undefined } },
}).make({
  init: () => ({ status: "", run: 0 }),
  update: {
    Fire: $ => $.evolve({ status: "Firing…", run: $.model.run + 1 }).run(Fire.make({})),
    Fired: $ => $.evolve({ status: "Firing complete" }),
    Failed: ($, m) => $.evolve({ status: m.why }),
  },
  view: (h, model) => { const temps = h.queries.temps.value ?? []; return h.section.class("log").children(
    h.header(h.h2("Firing log"), h.button.key("fire").on("click", Message.Fire()).children("Fire kiln")),
    h.ul(...rows.map(([id, label]) => h.li.key(id)
      .attr("style", "view-transition-name:match-element;view-transition-class:firing-row").children(label))),
    h.output(model.status),
    ...(model.run > 0 ? [h.h3.key("temps-heading").children("Firing " + model.run + " · " + temps.length + " temperatures")] : []),
    ...(model.run > 0 ? [h.div.key("progress").attr("style", "height:6px;margin-top:10px;border-radius:3px;background:#e3e6da;overflow:hidden").children(
      h.i.attr("style", "display:block;height:100%;transition:width .2s;background:#c8632a;width:" + Math.round(temps.length / 25 * 100) + "%"))] : []),
    h.ol.key("temps").class("temps").children(...[...temps].reverse().map(r => h.li.key("minute-" + r.minute).children(
      h.span("minute " + r.minute), h.span(Math.round(r.celsius) + " °C"), h.span(r.phase))))
  ); },
});
