import { Command, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Schema } from "effect";

export const uses = ["kiln.fire"];
const Message = UiSchema.TaggedEnum({ Fire: {}, Fired: {}, Failed: { why: Schema.String } });
class Fire extends Command.Service<Fire>()("kiln/Fire", { args: {}, success: Message, mode: "queue" }) {}
export const layer = services => Fire.toLayer(Effect.succeed(() =>
  Effect.tryPromise(() => services.Kiln.fire(6, 2, "Firing room")).pipe(Effect.match({
    onSuccess: () => Message.Fired(), onFailure: e => Message.Failed({ why: String(e) }),
  }))));
const rows = [["load", "Load the bisque ware"], ["vent", "Open the kiln vent"]];
export const transition = "firing-rows";
export const css = `
  ::view-transition-old(.firing-row):only-child { animation: row-out .45s ease-in both }
  ::view-transition-new(.firing-row):only-child { animation: row-in .9s ease-out both }
  @keyframes row-in { from { opacity:0; transform:translateX(-36px) } }
  @keyframes row-out { to { opacity:0; transform:translateX(36px) } }
`;
export default Html.component({
  name: "Log", props: Schema.Struct({}), model: Schema.Struct({ status: Schema.String }), message: Message,
}).make({
  init: () => ({ status: "" }),
  update: {
    Fire: $ => $.evolve({ status: "Firing…" }).run(Fire.make({})),
    Fired: $ => $.evolve({ status: "Firing complete" }),
    Failed: ($, m) => $.evolve({ status: m.why }),
  },
  view: (h, model) => h.section.class("log").children(
    h.header(h.h2("Firing log"), h.button.key("fire").on("click", Message.Fire()).children("Fire kiln")),
    h.ul(...rows.map(([id, label]) => h.li.key(id)
      .attr("style", "view-transition-name:match-element;view-transition-class:firing-row").children(label))),
    h.output(model.status)
  ),
});
