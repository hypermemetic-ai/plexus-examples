import { Html } from "@effect/ui/html";
import { Schema } from "effect";

export const uses = [];
export const css = `.room .sub { margin:-6px 0 22px; font:italic 19px/1.4 Georgia,serif; color:#4d6b66 }`;
export default Html.component({
  name: "FiringRoom", props: Schema.Struct({ heading: Schema.optionalKey(Schema.String) }), model: Schema.Struct({}), message: Schema.Never,
}).make({
  init: () => ({}),
  update: $ => $.model,
  view: h => h.main.class("room").children(
    h.h1(h.props.heading ?? "The firing room, live"),
    h.p.key("sub").class("sub").children("Every part of this page is an element, replaced while you watch."),
    h.div.class("bench").children(
      ...["heat", "note", "log"].map(at => h.div.key(at).attr("data-place", at))
    )
  ),
});
