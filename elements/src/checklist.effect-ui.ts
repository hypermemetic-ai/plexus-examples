import { UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";

// The pre-firing checklist. It calls no service: which steps are ticked is the person's own state, kept in the Model.
export const uses = [];
const Message = UiSchema.TaggedEnum({ Set: { id: Schema.String, done: Schema.Boolean }, Reset: {} });
const steps = [
  { id: "ware-dry", group: "Loading", label: "Ware is bone dry" },
  { id: "shelves-washed", group: "Loading", label: "Shelves are kiln-washed" },
  { id: "elements-clear", group: "Loading", label: "Nothing touches the elements" },
  { id: "cones-in-view", group: "Loading", label: "Witness cones are in view of the spyhole" },
  { id: "vent-open", group: "Before you start", label: "Vent is open" },
  { id: "area-clear", group: "Before you start", label: "The area around the kiln is clear" },
  { id: "programme-set", group: "Before you start", label: "The programme is set" },
  { id: "attended", group: "Before you start", label: "Someone will be here when it reaches temperature" },
];
const groups = ["Loading", "Before you start"];

export const css = `
  .checklist { background:#fffdf6; border:1px solid #d3d9cb; border-radius:10px; padding:22px 26px; box-sizing:border-box }
  .checklist h2 { margin:0 0 12px; font:600 21px/1.25 "Source Sans 3",sans-serif; color:#16353a }
  .checklist .progress-line { margin:0 0 8px; font-size:15px; color:#5b736d; font-variant-numeric:tabular-nums }
  .checklist .bar { height:6px; border-radius:3px; background:#e3e6da; overflow:hidden }
  .checklist .bar i { display:block; height:100%; background:#c8632a; transition:width .3s }
  .checklist .ready { margin-top:16px; padding:14px 16px; border-radius:8px; background:#193f46; color:#f2f8ee; font:600 16px/1.3 "Source Sans 3",sans-serif }
  .checklist h3 { margin:18px 0 4px; font:600 13px/1.3 "Source Sans 3",sans-serif; letter-spacing:.12em; text-transform:uppercase; color:#5b736d }
  .checklist ul { list-style:none; margin:0; padding:0 }
  .checklist li { display:flex; align-items:center; gap:10px; padding:7px 0; border-bottom:1px solid #d6dfd4; font-size:15px; color:#16353a }
  .checklist li input { width:18px; height:18px; margin:0; accent-color:#184644; cursor:pointer }
  .checklist li label { cursor:pointer; transition:color .2s }
  .checklist li.done label { text-decoration:line-through; color:#8a9a94 }
  .checklist li:has(input:focus-visible) { outline:2px solid #e8a76a; outline-offset:2px }
  .checklist .reset { margin-top:18px; border:0; border-radius:6px; padding:8px 14px; background:#184644; color:#fff; font:600 15px/1.2 "Source Sans 3",sans-serif; cursor:pointer; transition:background .2s }
  .checklist .reset:hover { background:#21595a }
  .checklist .reset:focus-visible { outline:2px solid #e8a76a; outline-offset:2px }
`;

export default Html.component({
  name: "Checklist", props: Schema.Struct({}),
  model: Schema.Struct({ ticked: Schema.Array(Schema.String) }), message: Message,
}).make({
  init: () => ({ ticked: [] }),
  update: {
    Set: ($, m) => $.evolve({
      ticked: m.done ? [...$.model.ticked.filter(x => x !== m.id), m.id] : $.model.ticked.filter(x => x !== m.id),
    }),
    Reset: $ => $.evolve({ ticked: [] }),
  },
  view: (h, model) => {
    const count = steps.filter(s => model.ticked.includes(s.id)).length;
    const pct = Math.round(count / steps.length * 100);
    return h.section.class("checklist").children(
      h.h2("Before firing"),
      h.p.key("progress-line").class("progress-line").children(count + " of " + steps.length + " done"),
      h.div.key("bar").class("bar").children(h.i.attr("style", "width:" + pct + "%")),
      ...(count === steps.length ? [h.div.key("ready").class("ready").children("Ready to fire. Every step is ticked.")] : []),
      ...groups.flatMap(group => [
        h.h3.key("group-" + group).children(group),
        h.ul.key("list-" + group).children(...steps.filter(s => s.group === group).map(s => {
          const done = model.ticked.includes(s.id);
          return h.li.key("step-" + s.id).class(done ? "done" : "").children(
            h.input.key("box-" + s.id).attr("type", "checkbox").attr("id", "step-" + s.id).checked(done)
              .on("change", ({ checked }) => Message.Set({ id: s.id, done: checked })),
            h.label.attr("for", "step-" + s.id).children(s.label)
          );
        })),
      ]),
      h.button.key("reset").class("reset").on("click", Message.Reset()).children("Reset")
    );
  },
});
