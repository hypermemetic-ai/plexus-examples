import { namedView } from "./select.js";
import { EffectPackage, HtmlPackage, UiPackage } from "layers/runtime";
const { Effect, Exit, Layer, Schema, Scope } = EffectPackage;
const { BrowserHost, Html } = HtmlPackage;
const { View } = UiPackage;

const assignModel = Symbol("apply decoded state");
const close = scope => Effect.runPromise(Scope.close(scope, Exit.void));
async function mount(component, props, element, key, scope, layer = Layer.empty) {
  const context = await Effect.runPromise(Layer.buildWithScope(layer, scope));
  return Effect.runPromise(BrowserHost.mountEffect(component, props, element, { key, head: false })
    .pipe(Effect.provide(context), Effect.provideService(Scope.Scope, scope)));
}

export async function openPlace(at, target) {
  let live;
  const sheet = document.createElement("style");
  document.head.append(sheet);
  const scope = Effect.runSync(Scope.make());
  // The DOM belongs to one renderer for the entire lifetime of a place.
  const display = Html.component({
    name: "Place", model: Schema.Null, props: Schema.Unknown, message: Schema.Unknown,
  }).make({
    init: () => null,
    update: (_, message) => { live.root.send(message); return null; },
    view: h => h.props.view,
  });
  const paint = await mount(display, { view: View.text("") }, target, at, scope);

  function state() {
    return Schema.encodeUnknownSync(live.codec)(live.root.model());
  }

  async function replace(module, place, services) {
    const component = module.default;
    const codec = Schema.toCodecJson(component.model);
    const decode = Schema.decodeUnknownSync(codec);
    const next = { codec, scope: Effect.runSync(Scope.make()) };
    const previous = live;
    let notice = "", carried;
    function carry(initial) {
      carried = previous.root.model();
      const old = state();
      try { return { ...initial, model: decode(old) }; }
      catch (error) {
        if (module.migrate) {
          const model = decode(module.migrate(old));
          notice = place.element + " migrated its Model";
          return { ...initial, model };
        }
        notice = place.element + " began again: " + error.message;
        return initial;
      }
    }
    // Give each version its own commands, query cache and subscriptions. Its
    // view feeds the existing DOM renderer. Only a text sentinel is mounted here.
    const logic = Object.assign(Object.create(component), {
      init(props) {
        const initial = component.init(props);
        return previous?.element === place.element ? carry(initial) : initial;
      },
      update(model, message, ...rest) {
        if (message?.[assignModel]) return { model: message.model, commands: [], events: [] };
        return component.update(model, message, ...rest);
      },
      view(...args) {
        next.view = namedView(component.view(...args));
        if (live === next) paint.setProps({ view: next.view });
        return View.text("");
      },
    });
    try {
      next.root = await mount(logic, JSON.parse(place.props), document.createElement("div"),
        at, next.scope, module.layer?.(services));
      if (!next.view || next.root.model() === undefined) throw Error("component failed to start");
      next.element = place.element;
      const commit = () => {
        // A person can type while a layer starts or a transition captures the page.
        if (previous?.element === place.element && previous.root.model() !== carried) {
          const { model } = carry(component.init(JSON.parse(place.props)));
          next.root.send({ [assignModel]: true, model });
        }
        sheet.textContent = module.css ?? "";
        live = next;
        paint.setProps({ view: next.view });
      };
      if (previous && module.transition && document.startViewTransition) {
        const transition = document.startViewTransition({ types: [module.transition], update: commit });
        await transition.updateCallbackDone;
      } else commit();
    } catch (error) {
      if (live !== next) await close(next.scope);
      throw error;
    }
    if (previous) await close(previous.scope);
    return notice;
  }

  return {
    replace, state,
    decode: value => Schema.decodeUnknownSync(live.codec)(value),
    apply: model => live.root.send({ [assignModel]: true, model }),
    props: next => live.root.setProps(next),
    async destroy() {
      if (live) await close(live.scope);
      await close(scope);
      sheet.remove();
    },
  };
}
