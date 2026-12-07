import { Html } from "@effect/ui/html";
import { Schema } from "effect";

export const uses = [];
export default Html.component({
  name: "FiringRoom", props: Schema.Struct({ heading: Schema.optionalKey(Schema.String) }), model: Schema.Struct({}), message: Schema.Never,
}).make({
  init: () => ({}),
  update: $ => $.model,
  view: h => h.main.class("room").children(
    h.h1(h.props.heading ?? "The firing room"),
    h.div.class("bench").children(
      ...["heat", "note", "log"].map(at => h.div.key(at).attr("data-place", at))
    )
  ),
});
