// A renderer key belongs to siblings. Keep keyed ancestors in the public name
// and skip layout wrappers. Reserve "~" for names inferred by the host.
const segment = value => encodeURIComponent(value).replaceAll("~", "%7E");
export function namedView(view) {
  const candidates = new Map();
  function visit(node, parent) {
    if (node._tag !== "Element") return node;
    const explicit = node.elementKey;
    const action = node.handlers.click;
    const text = node.children.filter(c => c._tag === "Text").map(c => c.text).join("").trim();
    const label = node.attrs.id ?? node.attrs.name ?? node.attrs["aria-label"] ?? node.attrs.title
      ?? action?._tag ?? (node.tag === "button" || node.tag === "a" ? text : undefined);
    const tag = "~" + node.tag;
    const cue = explicit !== undefined ? segment(explicit) : label ? tag + "/" + segment(label) : tag;
    const key = parent + cue;
    const attrs = { ...node.attrs, "data-key": key };
    const group = candidates.get(key) ?? [];
    group.push({ attrs, text });
    candidates.set(key, group);
    const scope = explicit !== undefined || label ? key + "/" : parent;
    return { ...node, attrs, children: node.children.map(child => visit(child, scope)) };
  }
  const tree = visit(view, "");
  for (const [key, group] of candidates) {
    if (group.length === 1) continue;
    const counts = new Map();
    for (const { text } of group) counts.set(text, (counts.get(text) ?? 0) + 1);
    for (const { attrs, text } of group) {
      attrs["data-key"] = text && counts.get(text) === 1 ? key + "/~text/" + segment(text) : "";
    }
  }
  return tree;
}

export function selection(root, service) {
  const toggle = document.querySelector("#select");
  const result = document.querySelector("#selected");
  const form = document.querySelector("#comment-form");
  const pins = document.querySelector("#pins");
  const outline = document.querySelector("#outline");
  const controls = "button,input,select,textarea,a[href],[role=button],[contenteditable=true]";
  let enabled = false, pointed, selected, comments = [];
  const anonymous = new WeakMap();

  function name(node) {
    const owner = node.closest("[data-owner]");
    let key = node.dataset.key;
    if (!key) {
      // Indistinguishable anonymous views only have the live node's identity.
      // A fresh page must never attach that pin to some other anonymous node.
      if (!anonymous.has(node)) anonymous.set(node, "~node/" + crypto.randomUUID());
      key = anonymous.get(node);
    }
    return { place: owner.dataset.placeName, element: owner.dataset.owner, key };
  }
  function hit(target) {
    if (!(target instanceof Element) || !root.contains(target)) return;
    const node = target.closest(controls) ?? target.closest("[data-key]");
    if (node && node.closest("[data-owner]") === target.closest("[data-owner]")) return node;
  }
  function set(on) {
    enabled = on;
    toggle.setAttribute("aria-pressed", String(on));
    if (!on) { pointed = undefined; outline.hidden = true; }
    return on;
  }
  toggle.onclick = () => set(!enabled);
  window.addEventListener("pointermove", e => { if (enabled) pointed = hit(e.target); }, true);
  for (const type of ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "dblclick", "contextmenu"]) {
    window.addEventListener(type, event => {
      if (!enabled || !root.contains(event.target)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const node = hit(event.target);
      if (type === "click" && node) {
        pointed = node;
        selected = name(node);
        result.textContent = JSON.stringify(selected);
        form.hidden = false;
      }
    }, true);
  }
  form.onsubmit = async e => {
    e.preventDefault();
    const { place, element, key } = selected;
    const field = form.elements.text;
    try {
      await service.comment(place, element, key, field.value);
      field.value = "";
    } catch (error) { result.textContent = error.message; }
  };
  const matches = (a, b) => a.place === b.place && a.element === b.element && a.key === b.key;
  function locate(comment) {
    for (const el of root.querySelectorAll("[data-key]," + controls)) {
      if (el.closest("[data-owner]") && matches(name(el), comment)) return el;
    }
  }
  function align() {
    outline.hidden = !enabled || !pointed?.isConnected;
    if (!outline.hidden) {
      const r = pointed.getBoundingClientRect();
      Object.assign(outline.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
    }
    comments.forEach(({ comment, pin }) => {
      const node = locate(comment);
      pin.hidden = !node;
      if (node) {
        const r = node.getBoundingClientRect();
        pin.style.transform = `translate(${r.right - 22}px,${r.top + 2}px)`;
      }
    });
    requestAnimationFrame(align);
  }
  requestAnimationFrame(align);
  return { set, comments(list) {
    pins.replaceChildren();
    comments = list.map(comment => {
      const pin = document.createElement("button");
      pin.className = "pin";
      pin.title = comment.text;
      pin.setAttribute("aria-label", comment.text);
      pin.textContent = "✎";
      pin.onclick = () => { result.textContent = comment.text; };
      pins.append(pin);
      return { comment, pin };
    });
  } };
}
