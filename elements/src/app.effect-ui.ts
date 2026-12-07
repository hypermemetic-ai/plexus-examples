import { UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";

// The application: a sidebar of views, and in each view the places other elements fill. It holds nothing but
// which view and which tab are open; everything a view shows is an element of its own, placed by name.
export const uses = [];
const Message = UiSchema.TaggedEnum({ Go: { view: Schema.String }, Tab: { tab: Schema.String } });
const views = [
  ["overview", "Overview", "The kiln now, your notes and the log"],
  ["firings", "Firings", "Every firing in the kiln's log"],
  ["plan", "Plan a firing", "Choose a cone and a schedule, and see its curve"],
  ["prep", "Preparation", "The checklist before a firing, and the glazes on the shelf"],
];
const tabs = [["live", "Live"], ["log", "Firing log"]];
// A Model from before the application had views.
export const migrate = old => ({ view: old.view ?? "overview", tab: old.tab ?? "live" });
export const css = `
  body { margin:0 }
  .shell { display:grid; grid-template-columns:232px minmax(0,1fr); min-height:calc(100vh - 56px) }
  .side { background:#16353a; color:#dbe8e1; padding:22px 14px; display:flex; flex-direction:column; gap:18px }
  .side .brand { font:normal 30px/1 Georgia,serif; padding:0 10px; letter-spacing:-.02em }
  .side .brand small { display:block; margin-top:6px; font:600 11px/1.2 "Source Sans 3",sans-serif; letter-spacing:.14em; text-transform:uppercase; color:#8fb0a6 }
  .side nav { display:flex; flex-direction:column; gap:3px }
  .side nav button { all:unset; cursor:pointer; padding:9px 12px; border-radius:7px; font:600 15px/1.2 "Source Sans 3",sans-serif; color:#c6d8d0; transition:background .2s,color .2s }
  .side nav button:hover { background:#1f484d }
  .side nav button[aria-current=page] { background:#f3efe2; color:#16353a }
  .side nav button:focus-visible, .tabs button:focus-visible { outline:2px solid #e8a76a; outline-offset:2px }
  .side .foot { margin-top:auto; padding:0 10px; font:13px/1.4 "Source Sans 3",sans-serif; color:#8fb0a6 }
  .room { max-width:1080px; width:100%; box-sizing:border-box; padding:26px 34px 56px; margin:0 auto }
  .room .sub { margin:-6px 0 22px; font:italic 19px/1.4 Georgia,serif; color:#4d6b66 }
  .tabs { display:flex; gap:4px; margin:18px 0 16px; border-bottom:1px solid #cdd6cc }
  .tabs button { all:unset; cursor:pointer; padding:9px 16px; font:600 15px/1.2 "Source Sans 3",sans-serif; color:#5b736d; border-bottom:3px solid transparent; margin-bottom:-1px }
  .tabs button[aria-selected=true] { color:#16353a; border-bottom-color:#c8632a }
  .pair { display:grid; grid-template-columns:minmax(0,1.4fr) minmax(0,1fr); gap:18px; align-items:start }
  .stack { display:grid; gap:18px }
  @media (max-width:820px) { .shell { grid-template-columns:1fr } .side { flex-direction:row; align-items:center; flex-wrap:wrap } .side nav { flex-direction:row; flex-wrap:wrap } .side .foot { display:none } .pair { grid-template-columns:1fr } }
`;
const shown = on => on ? "" : "display:none";
export default Html.component({
  name: "FiringRoom", props: Schema.Struct({ heading: Schema.optionalKey(Schema.String) }),
  model: Schema.Struct({ view: Schema.String, tab: Schema.String }), message: Message,
}).make({
  init: () => ({ view: "overview", tab: "live" }),
  update: {
    Go: ($, m) => $.evolve({ view: m.view }),
    Tab: ($, m) => $.evolve({ tab: m.tab }),
  },
  view: (h, model) => {
    const [, title, about] = views.find(v => v[0] === model.view) ?? views[0];
    const place = at => h.div.key(at).attr("data-place", at);
    return h.div.class("shell").children(
      h.aside.class("side").children(
        h.div.class("brand").children("Kiln", h.small("the firing room")),
        h.nav(...views.map(([id, label]) => h.button.key("go-" + id)
          .attr("aria-current", model.view === id ? "page" : "false").on("click", Message.Go({ view: id })).children(label))),
        h.div.class("foot").children("Every part of this page is an element, replaced while you watch.")
      ),
      h.main.class("room").children(
        h.h1(model.view === "overview" ? (h.props.heading ?? "The firing room") : title),
        h.p.class("sub").children(about),
        h.div.attr("style", shown(model.view === "overview")).children(
          place("stats"),
          h.div.class("tabs").attr("role", "tablist").children(...tabs.map(([id, label]) => h.button.key("tab-" + id)
            .attr("role", "tab").attr("aria-selected", String(model.tab === id)).on("click", Message.Tab({ tab: id })).children(label))),
          h.div.class("pair").attr("style", shown(model.tab === "live")).children(place("heat"), place("note")),
          h.div.attr("style", shown(model.tab === "log")).children(place("log"))
        ),
        h.div.class("stack").attr("style", shown(model.view === "firings")).children(place("history")),
        h.div.class("pair").attr("style", shown(model.view === "plan")).children(place("curve"), place("planner")),
        h.div.class("pair").attr("style", shown(model.view === "prep")).children(place("checklist"), place("glazes"))
      )
    );
  },
});
