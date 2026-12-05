export const uses = [];

export function mount(target, { props, state }) {
  target.innerHTML = `
    <style>
      .notebook { box-sizing:border-box; height:100%; padding:clamp(22px,3vw,38px); background:#fbfcf8; border-radius:5px 18px 18px 5px; border-left:6px solid #9ebec2 }
      .notebook label { display:block; margin-bottom:18px }
      .notebook textarea { box-sizing:border-box; width:100%; height:calc(5 * 32px + 2px); resize:vertical; border:0; border-radius:0;
        font:18px/32px "Instrument Serif","Nimbus Roman",serif; color:#183b46; padding:0 4px;
        background:repeating-linear-gradient(transparent 0 31px,#d3dfdd 31px 32px) }
      .notebook textarea::placeholder { color:#546d72 }
      .notebook textarea:focus-visible { outline:2px solid #326a79; outline-offset:4px }
    </style>
    <section class="notebook"><label>Firing notes<textarea></textarea></label></section>`;
  const field = target.querySelector("textarea");
  field.value = state?.text ?? "";
  function update(props) { field.placeholder = props.placeholder ?? "Observations from this firing…"; }
  update(props);
  return { update, snapshot: () => ({ text: field.value }), destroy() {} };
}
