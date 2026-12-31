/* 설정값과 소리. 화면은 app.js의 viewSettings가 그린다. 설정은 이 기기에만 남는다. */
(function () {
  "use strict";
  const KEY = "mwohae-prefs", SIZES = [1, 1.1, 1.2];
  // 소리는 시장이나 지하철에서 갑자기 나지 않게 처음에는 꺼 둔다.
  const FIRST = { size: 1, bgm: false, bgmVol: 50, fx: false, fxVol: 50, still: false, awake: true };
  const vol = (v) => Number.isInteger(v) && v >= 0 && v <= 100, bool = (v) => typeof v === "boolean";
  const GOOD = { size: (v) => SIZES.includes(v), bgm: bool, bgmVol: vol, fx: bool, fxVol: vol, still: bool, awake: bool };
  // 저장된 값이 깨졌으면 그 값만 처음 값으로 되돌린다.
  const clean = (o) => Object.fromEntries(Object.entries(FIRST).map(([k, v]) => [k, o && GOOD[k](o[k]) ? o[k] : v]));
  let now; try { now = clean(JSON.parse(localStorage.getItem(KEY))); } catch { now = clean(null); }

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
  // 배경음악을 넣는 법: 음악 파일을 mobile/sounds/에 두고 아래에 "./sounds/파일이름.mp3"로 적는다. 비어 있으면 아무것도 나지 않는다.
  const BGM_FILE = "";
  // 효과음은 파일 없이 만든다: [높이(Hz), 시작(초), 길이(초)]
  const TONES = { tap: [[660, 0, .05]], done: [[523, 0, .1], [659, .1, .1], [784, .2, .2]] };
  const Sound = (() => {
    let ctx = null, fxGain, bgmGain, source = null, loading = false;
    const wantsBgm = () => now.bgm && !!BGM_FILE;
    // 브라우저는 사용자가 화면을 누른 뒤에만 소리를 허락한다. 그래서 누를 때 처음 만든다.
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
    document.addEventListener("click", (e) => { if (wake()) startBgm(); if (e.target.closest && e.target.closest("button, summary")) play("tap"); });
    document.addEventListener("visibilitychange", () => { if (ctx) (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {}); });
    return { play, tune, hasBgm: !!BGM_FILE };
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

  window.Prefs = { SIZES, get: () => now, set, reset() { now = clean(null); apply(); }, stayAwake, play: Sound.play, hasBgm: Sound.hasBgm };
  apply();
})();
