import { UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";

export const uses = [];
const Message = UiSchema.TaggedEnum({ Typed: { text: Schema.String } });
export default Html.component({
  name: "Note", props: Schema.Struct({ placeholder: Schema.optionalKey(Schema.String) }),
  model: Schema.Struct({ text: Schema.String }), message: Message,
}).make({
  init: () => ({ text: "" }),
  update: { Typed: ($, m) => $.evolve({ text: m.text }) },
  view: (h, model) => h.section.class("note").children(
    h.label.attr("for", "firing-note").children("Firing notes"),
    h.textarea.key("draft").attr("id", "firing-note").value(model.text)
      .attr("placeholder", h.props.placeholder ?? "Observations from this firing…")
      .on("input", ({ value }) => Message.Typed({ text: value }))
  ),
});
