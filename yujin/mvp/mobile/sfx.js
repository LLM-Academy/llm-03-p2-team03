// 버튼을 누르면 '딸깍' 소리를 낸다. 화면의 모든 버튼에 한 번에 걸린다(새로 그려지는 버튼도).
(() => {
  const SRC = "./sounds/click.wav";
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx = null, buf = null, tag = null;
  // 휴대폰에서 늦게 울리지 않도록 소리를 미리 풀어 둔다. 안 되면 <audio>로 대신 낸다.
  if (AC) {
    ctx = new AC();
    fetch(SRC).then((r) => r.arrayBuffer()).then((a) => new Promise((ok, no) => ctx.decodeAudioData(a, ok, no))).then((b) => { buf = b; }).catch(() => { ctx = null; });
  }
  const play = () => {
    if (ctx && buf) {
      if (ctx.state === "suspended") ctx.resume();
      const s = ctx.createBufferSource(); s.buffer = buf; s.connect(ctx.destination); s.start(0);
    } else {
      tag = tag || new Audio(SRC);
      const a = tag.cloneNode(); a.play().catch(() => {});
    }
  };
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("button");
    if (b && !b.disabled) play();
  }, true);
})();
