import { Effect, Schema, Scope } from "effect";
import { UiSchema } from "@effect/ui";
import { BrowserHost, Html } from "@effect/ui/html";

const Message = UiSchema.TaggedEnum({ Typed: { text: Schema.String } });
const note = (placeholder) => Html.component({
  name: "Note", props: Schema.Struct({}), model: Schema.Struct({ text: Schema.String }), message: Message,
}).make({
  init: () => ({ text: "" }),
  update: { Typed: ($, m) => $.evolve({ text: m.text }) },
  view: (h, model) => h.div(
    h.textarea.value(model.text).attr("placeholder", placeholder)
      .on("input", ({ value }) => Message.Typed({ text: value })),
    h.output(model.text)
  ),
});

const scope = Effect.runSync(Scope.make());
async function mount(component, target) {
  return Effect.runPromise(BrowserHost.mountEffect(component, {}, target, { head: false })
    .pipe(Effect.provideService(Scope.Scope, scope)));
}
const first = note("First version");
const root = await mount(first, document.body.appendChild(document.createElement("section")));
const field = document.querySelector("textarea");
const output = document.querySelector("output");
window.probe = {
  model: () => Schema.encodeUnknownSync(first.model)(root.model()),
  same: () => field === document.querySelector("textarea") && output === document.querySelector("output"),
  async startNext() {
    const next = note("Second version");
    const model = Schema.decodeUnknownSync(next.model)(this.model());
    const seeded = Object.assign(Object.create(next), { init: () => ({ model, commands: [], events: [] }) });
    const second = await mount(seeded, document.body.appendChild(document.createElement("section")));
    return second.model();
  }
};
