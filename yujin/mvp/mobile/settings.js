/* 설정값과 소리. 화면은 app.js의 viewSettings가 그린다. 설정은 이 기기에만 남는다. */
(function () {
  "use strict";
  const KEY = "mwohae-prefs", SIZES = [1, 1.1, 1.2];
  // 소리는 처음부터 켜져 있다. 브라우저가 막으면 화면을 처음 누를 때부터 난다.
  const FIRST = { v: 2, size: 1, bgm: true, bgmVol: 50, fx: true, fxVol: 50, still: false, awake: true };
  const vol = (v) => Number.isInteger(v) && v >= 0 && v <= 100, bool = (v) => typeof v === "boolean";
  const GOOD = { v: (v) => v === 2, size: (v) => SIZES.includes(v), bgm: bool, bgmVol: vol, fx: bool, fxVol: vol, still: bool, awake: bool };
  // 저장된 값이 깨졌으면 그 값만 처음 값으로 되돌린다.
  const clean = (o) => Object.fromEntries(Object.entries(FIRST).map(([k, v]) => [k, o && GOOD[k](o[k]) ? o[k] : v]));
  // v가 없는 옛 저장값의 '소리 끔'은 고른 것이 아니라 그때의 처음 값이라, 새 처음 값(켬)으로 바꾼다.
  const old = (o) => { if (o && o.v !== 2) { delete o.bgm; delete o.fx; } return o; };
  let now; try { now = clean(old(JSON.parse(localStorage.getItem(KEY)))); } catch { now = clean(null); }

  function apply() {
    const root = document.documentElement;
    root.style.setProperty("--zoom", now.size); root.classList.toggle("still", now.still); root.classList.toggle("big", now.size > 1);
    Sound.tune();
  }
  function set(more) {
    now = clean({ ...now, ...more }); apply();
    try { localStorage.setItem(KEY, JSON.stringify(now)); return true; } catch { return false; }
  }

  /* ---------- 소리 ---------- */
  // 배경음악을 바꾸려면 음악 파일을 mobile/sounds/에 두고 아래와 sw.js의 파일 이름을 고친다.
  const BGM_FILE = "./sounds/pixel-kitchen.mp3";
  // 장보기를 마칠 때 나는 소리는 파일 없이 만든다: [높이(Hz), 시작(초), 길이(초)]. 누를 때 나는 소리는 sfx.js가 낸다.
  const TONES = { done: [[523, 0, .1], [659, .1, .1], [784, .2, .2]] };
  const Sound = (() => {
    let ctx = null, fxGain, bgmGain, source = null, loading = false;
    const wantsBgm = () => now.bgm;
    // 브라우저는 대개 사용자가 화면을 누른 뒤에만 소리를 허락한다. 막혀 있으면 멈춘 채로 있다가 누를 때 다시 켠다.
    function wake() {
      if (!now.fx && !wantsBgm()) return false;
      const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return false;
      if (!ctx) { ctx = new Ctx(); fxGain = ctx.createGain(); bgmGain = ctx.createGain(); fxGain.connect(ctx.destination); bgmGain.connect(ctx.destination); tune(); }
      if (ctx.state === "suspended" && !document.hidden) ctx.resume().catch(() => {});
      return true;
    }
    async function startBgm() {
      if (source || loading || !ctx || !wantsBgm()) return; loading = true;
      try { const r = await fetch(BGM_FILE); if (!r.ok) throw new Error(BGM_FILE); const buffer = await ctx.decodeAudioData(await r.arrayBuffer()); if (wantsBgm()) { source = ctx.createBufferSource(); source.buffer = buffer; source.loop = true; source.connect(bgmGain); source.start(); } }
      catch { /* 음악을 못 받아도 앱은 그대로 쓴다 */ }
      loading = false;
    }
    function tune() {
      if (!ctx) return;
      fxGain.gain.value = now.fx ? now.fxVol / 100 * .3 : 0; bgmGain.gain.value = now.bgm ? now.bgmVol / 100 : 0;
      if (!wantsBgm() && source) { source.stop(); source = null; }
    }
    function play(name) {
      if (!now.fx || !TONES[name] || !wake()) return;
      for (const [hz, at, long] of TONES[name]) {
        const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "triangle"; o.frequency.value = hz; g.gain.setValueAtTime(1, t); g.gain.exponentialRampToValueAtTime(.001, t + long); o.connect(g).connect(fxGain); o.start(t); o.stop(t + long);
      }
    }
    const begin = () => { if (wake()) startBgm(); };
    for (const type of ["pointerup", "keydown", "click"]) document.addEventListener(type, begin);
    // 앱을 열 때 음악을 미리 걸어 둔다. 허락된 기기에서는 바로, 막힌 기기에서는 처음 손대는 순간 처음부터 나온다.
    if (wantsBgm()) begin();
    document.addEventListener("visibilitychange", () => { if (ctx) (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {}); });
    return { play, tune };
  })();

  /* ---------- 요리하는 동안 화면 켜 두기 ---------- */
  // 돌려준 함수를 부르면 풀린다. 다른 앱에 다녀오면 브라우저가 풀어 버리므로 돌아올 때 다시 건다.
  function stayAwake() {
    if (!now.awake || !navigator.wakeLock) return null;
    let lock = null, off = false;
    const ask = () => { if (off || document.hidden) return; navigator.wakeLock.request("screen").then((l) => { if (off) l.release().catch(() => {}); else lock = l; }).catch(() => {}); };
    ask(); document.addEventListener("visibilitychange", ask);
    return () => { off = true; document.removeEventListener("visibilitychange", ask); if (lock) lock.release().catch(() => {}); };
  }

  window.Prefs = { SIZES, get: () => now, set, reset() { now = clean(null); apply(); }, stayAwake, play: Sound.play };
  apply();
})();
