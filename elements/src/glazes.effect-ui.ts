import { UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";

// A glaze shelf: ten glazes written in the source, searched and filtered by the person. It calls no service.
// The search text and the chosen cone are the person's own, so they live in the Model.
export const uses = [];
const Message = UiSchema.TaggedEnum({ Typed: { text: Schema.String }, Band: { band: Schema.String } });

// `band` is what the filter buttons match: "low", "6" or "10".
const glazes = [
  { name: "Celadon", band: "10", cone: "Cone 10", finish: "Gloss", hex: "#a9c9b6" },
  { name: "Tenmoku", band: "10", cone: "Cone 10", finish: "Gloss", hex: "#3a2418" },
  { name: "Shino", band: "10", cone: "Cone 10", finish: "Satin", hex: "#e6d2b8" },
  { name: "Oribe", band: "10", cone: "Cone 10", finish: "Gloss", hex: "#5f7f6a" },
  { name: "Chun Blue", band: "10", cone: "Cone 10", finish: "Gloss", hex: "#6f93a8" },
  { name: "Floating Blue", band: "6", cone: "Cone 6", finish: "Gloss", hex: "#2f5d8a" },
  { name: "Clear Gloss", band: "6", cone: "Cone 6", finish: "Gloss", hex: "#f4f1ea" },
  { name: "Rutile Blue", band: "6", cone: "Cone 6", finish: "Matte", hex: "#6f8fa6" },
  { name: "Honey Amber", band: "low", cone: "Cone 04", finish: "Gloss", hex: "#d9a441" },
  { name: "Majolica Turquoise", band: "low", cone: "Cone 04", finish: "Gloss", hex: "#3fa3a0" },
];
const bands = [["all", "All"], ["low", "Low"], ["6", "Cone 6"], ["10", "Cone 10"]];

export const css = `
  .glazes { background:#fffdf6; border:1px solid #d3d9cb; border-radius:10px; padding:22px 26px }
  .glazes .search { display:block; width:100%; box-sizing:border-box; padding:9px 12px; margin:6px 0 12px;
    font:15px/1.3 "Source Sans 3",sans-serif; color:#16353a; background:#fffdf6; border:1px solid #d3d9cb; border-radius:6px;
    transition:border-color .2s, box-shadow .2s }
  .glazes .search:focus { outline:none; border-color:#184644; box-shadow:0 0 0 3px rgba(24,70,68,.15) }
  .glazes .bands { display:flex; flex-wrap:wrap; gap:6px; margin:0 0 14px }
  .glazes .bands button { cursor:pointer; padding:6px 12px; border-radius:999px; border:1px solid #d3d9cb; background:#fffdf6;
    font:600 14px/1.2 "Source Sans 3",sans-serif; color:#5b736d; transition:background .2s, color .2s, border-color .2s }
  .glazes .bands button:hover { border-color:#184644; color:#16353a }
  .glazes .bands button[aria-pressed=true] { background:#184644; border-color:#184644; color:#fff }
  .glazes .bands button:focus-visible, .glazes .search:focus-visible { outline:2px solid #c8632a; outline-offset:2px }
  .glazes .count { margin:0 0 6px; font:14px/1.4 "Source Sans 3",sans-serif; color:#5b736d; font-variant-numeric:tabular-nums }
  .glazes ul { list-style:none; margin:0; padding:0 }
  .glazes li { display:grid; grid-template-columns:30px minmax(0,1fr) auto; align-items:center; gap:12px; padding:9px 0; border-top:1px solid #d6dfd4 }
  .glazes .swatch { width:26px; height:26px; border-radius:50%; box-shadow:inset 0 0 0 1px rgba(22,53,58,.18) }
  .glazes .name { font:600 16px/1.3 "Source Sans 3",sans-serif; color:#16353a }
  .glazes .meta { font:14px/1.3 "Source Sans 3",sans-serif; color:#5b736d; font-variant-numeric:tabular-nums; white-space:nowrap }
  .glazes .empty { padding:18px 4px; font:italic 16px/1.5 Georgia,serif; color:#5b736d }
`;

const shelfCount = (n, total) => "Showing " + n + " of " + total + " glazes";

export default Html.component({
  name: "Glazes", props: Schema.Struct({}),
  model: Schema.Struct({ query: Schema.String, band: Schema.String }), message: Message,
}).make({
  init: () => ({ query: "", band: "all" }),
  update: {
    Typed: ($, m) => $.evolve({ query: m.text }),
    Band: ($, m) => $.evolve({ band: m.band }),
  },
  view: (h, model) => {
    const q = model.query.trim().toLowerCase();
    const matches = glazes.filter(g =>
      g.name.toLowerCase().includes(q) && (model.band === "all" || g.band === model.band));
    return h.section.class("glazes").children(
      h.h2.attr("style", "margin:0 0 4px;font:600 21px/1.25 \"Source Sans 3\",sans-serif;color:#16353a").children("Glaze shelf"),
      h.input.key("search").class("search").attr("type", "search").attr("aria-label", "Search glazes by name")
        .attr("placeholder", "Search by name…").value(model.query)
        .on("input", ({ value }) => Message.Typed({ text: value })),
      h.div.key("bands").class("bands").attr("role", "group").attr("aria-label", "Filter by cone").children(
        ...bands.map(([id, label]) => h.button.key("band-" + id)
          .attr("aria-pressed", String(model.band === id))
          .on("click", Message.Band({ band: id })).children(label))
      ),
      h.p.key("count").class("count").children(shelfCount(matches.length, glazes.length)),
      matches.length === 0
        ? h.div.key("empty").class("empty").children("No glaze on the shelf matches that yet. Try a shorter word, or choose another cone.")
        : h.ul.key("list").children(...matches.map(g => h.li.key(g.name).children(
            h.span.class("swatch").attr("style", "display:block;background:" + g.hex).attr("aria-hidden", "true"),
            h.span.class("name").children(g.name),
            h.span.class("meta").children(g.cone + " · " + g.finish)
          )))
    );
  },
});
