import { Query } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema, Stream } from "effect";

export const uses = ["kiln.heat"];
class Heat extends Query.StreamService<Heat>()("kiln/Heat", {
  args: {}, success: Schema.Struct({
    count: Schema.Number, celsius: Schema.Number, minute: Schema.Number, phase: Schema.String,
    trace: Schema.Array(Schema.Struct({ minute: Schema.Number, celsius: Schema.Number })),
  }),
}) {}

export const layer = services => Heat.toLayer(() => Stream.fromAsyncIterable((async function* () {
  let count = 0;
  while (true) {
    const trace = [];
    for await (const reading of services.Kiln.heat(6, 2)) {
      trace.push({ minute: reading.minute, celsius: reading.celsius });
      yield { ...reading, count: ++count, trace: [...trace] };
      await new Promise(resolve => setTimeout(resolve, 360));
    }
  }
})(), String));

export default Html.component({
  name: "Heat", props: Schema.Struct({ label: Schema.optionalKey(Schema.String) }), model: Schema.Struct({}), message: Schema.Never,
  queries: { heat: { query: Heat, args: () => ({}) } },
}).make({
  init: () => ({}),
  update: $ => $.model,
  view: h => {
    const reading = h.queries.heat.value;
    return h.section.class("heat").children(
      h.header(h.h2(h.props.label ?? "Chamber temperature"), h.span(reading?.phase ?? "Connecting")),
      h.strong.attr("style", "transition:color .6s;color:" + ({ climbing: "#ffc98f", holding: "#ffffff", cooling: "#9fd3e6" }[reading?.phase] ?? "inherit"))
        .children(reading ? Math.round(reading.celsius) + " °C" : "—"),
      h.div.class("trace").attr("aria-label", "Recent temperatures").children(
        ...(reading?.trace ?? []).map(sample => h.i.key("minute-" + sample.minute)
          .attr("style", "height:" + (3 + sample.celsius / 13) + "%"))
      ),
      h.footer(h.span("Readings seen ", h.b.attr("data-count", "").children(String(reading?.count ?? 0))),
        h.span.key("peak").children("Peak " + (reading ? Math.round(Math.max(...reading.trace.map(s => s.celsius))) + " °C" : "—")),
        h.span("Firing minute " + (reading?.minute ?? "—")))
    );
  },
});
