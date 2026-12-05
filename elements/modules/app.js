export const uses = [];

export function mount(target, { props }) {
  target.innerHTML = `
    <style>
      body { margin:0; background:#e9f0f1; color:#153946; font:17px/1.45 "Source Sans 3","Lato",sans-serif }
      .room { max-width:1020px; margin:auto; padding:clamp(36px,8vw,100px) clamp(20px,5vw,64px) }
      .room h1 { margin:0 0 .55em; font:normal clamp(44px,7.5vw,90px)/1.06 "Instrument Serif","Nimbus Roman",serif; letter-spacing:-.048em }
      .bench { display:grid; grid-template-columns:minmax(0,1.65fr) minmax(0,1fr); align-items:stretch; gap:20px }
      .bench > div > div { height:100% }
      .bench h2,.bench label { font:600 22px/1.25 "Source Sans 3","Lato",sans-serif; margin:0 }
      @media (max-width:700px) { .bench { grid-template-columns:1fr } }
    </style>
    <main class="room"><h1></h1><div class="bench"><div data-place="heat"></div><div data-place="note"></div></div></main>`;
  const heading = target.querySelector("h1");
  function update(props) { heading.textContent = props.heading ?? "The firing room"; }
  update(props);
  return { update, snapshot: () => ({}), destroy() {} };
}
