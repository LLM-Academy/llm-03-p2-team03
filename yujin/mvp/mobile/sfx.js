// 버튼을 누르면 '딸깍' 소리를 낸다. 화면의 모든 버튼에 한 번에 걸린다(새로 그려지는 버튼도).
// 설정(settings.js)의 효과음을 켰을 때만 나고, 효과음 크기를 따른다.
(() => {
  const SRC = "./sounds/click.wav";
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx = null, gain = null, ready = null;
  const on = () => !!window.Prefs && Prefs.get().fx;
  // 소리 파일은 효과음을 켠 사람만 받는다. 못 받으면 다음에 누를 때 다시 받는다.
  const load = () => ready || (ready = fetch(SRC).then((r) => { if (!r.ok) throw new Error(SRC); return r.arrayBuffer(); }).then((a) => new Promise((ok, no) => ctx.decodeAudioData(a, ok, no))).catch(() => { ready = null; return null; }));
  async function play() {
    if (!AC || !on()) return;
    if (!ctx) { ctx = new AC(); gain = ctx.createGain(); gain.connect(ctx.destination); }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    const buf = await load(); if (!buf || !on()) return;
    gain.gain.value = Prefs.get().fxVol / 100;
    const s = ctx.createBufferSource(); s.buffer = buf; s.connect(gain); s.start(0);
  }
  // 설정이 바뀐 다음에 판단한다. 그래서 효과음을 켜는 순간에는 나고, 끄는 순간에는 나지 않는다.
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("button, summary");
    if (b && !b.disabled) play();
  });
})();
