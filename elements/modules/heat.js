export const uses = ["kiln.heat"];

export function mount(target, { props, services, state }) {
  target.innerHTML = `
    <style>
      .pyrometer { box-sizing:border-box; height:100%; background:#193e4d; color:#f6faf8; padding:clamp(22px,3vw,38px); border-radius:18px }
      .pyrometer header,.pyrometer footer { display:flex; justify-content:space-between; align-items:baseline; gap:12px; flex-wrap:wrap }
      .pyrometer [data-phase] { color:#b5d4d7; text-transform:capitalize }
      .pyrometer strong { display:block; font-size:clamp(50px,7vw,82px); line-height:1.25; font-weight:400; font-variant-numeric:tabular-nums; letter-spacing:-.055em }
      .pyrometer canvas { width:100%; height:108px; display:block; margin:14px 0 12px }
      .pyrometer footer { font-size:.9rem; color:#d8e7e8 }
    </style>
    <section class="pyrometer"><header><h2></h2><span data-phase></span></header>
    <strong data-temperature></strong><canvas width="880" height="180" role="img" aria-label="Recent kiln temperatures"></canvas>
    <footer><span>Readings seen <b data-count></b></span><span data-minute></span></footer></section>`;
  const find = selector => target.querySelector(selector);
  const heading = find("h2"), temperature = find("[data-temperature]"), phase = find("[data-phase]");
  const counter = find("[data-count]"), minute = find("[data-minute]"), canvas = find("canvas");
  let count = state?.count ?? 0;
  const trace = [...(state?.trace ?? [])];
  let reading = state?.reading, stopped = false;

  function draw() {
    counter.textContent = count;
    temperature.textContent = reading ? Math.round(reading.celsius) + " °C" : "—";
    phase.textContent = reading?.phase ?? "";
    minute.textContent = reading ? "Firing minute " + reading.minute : "";
    const ctx = canvas.getContext("2d"), w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = "#557782";
    ctx.lineWidth = 1;
    for (const y of [8, h / 2, h - 8]) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    ctx.beginPath(); ctx.strokeStyle = "#ffbd79"; ctx.lineWidth = 4;
    for (const [i, value] of trace.entries()) {
      const x = 5 + i / 24 * (w - 10), y = h - 8 - value / 1250 * (h - 16);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
      if (i === trace.length - 1) {
        ctx.stroke(); ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2);
        ctx.fillStyle = "#ffbd79"; ctx.fill();
      }
    }
  }

  async function read() {
    // Each two-hour firing yields 25 readings. Resume at the sample after the snapshot.
    let skip = count % 25;
    while (!stopped) {
      for await (const next of services.Kiln.heat(6, 2)) {
        if (stopped) return;
        if (skip > 0) { skip--; continue; }
        await new Promise(resolve => setTimeout(resolve, 360));
        if (stopped) return;
        reading = next;
        count++;
        if (next.minute === 0) trace.length = 0;
        trace.push(next.celsius);
        draw();
      }
    }
  }

  function update(props) { heading.textContent = props.label ?? "Kiln temperature"; }
  update(props);
  draw();
  read().catch(error => { if (!stopped) phase.textContent = error.message; });
  return { update, snapshot: () => ({ count, trace: [...trace], reading }), destroy() { stopped = true; } };
}
