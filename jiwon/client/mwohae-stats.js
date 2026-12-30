// 앱(브라우저)에 붙이는 조각. app.js보다 먼저 <script src="./mwohae-stats.js"></script>로 읽는다.
// 사용자가 "익명 통계에 보태기"를 켰을 때만 보낸다. 기본은 꺼짐.
(function () {
  const AGES = ["10대", "20대", "30대", "40대", "50대 이상"];
  const KEY = "mwohae-profile", DEV = "mwohae-device";
  // 내 컴퓨터에서 열면(python 서버, 시험) /api가 없으니 부르지 않는다. jiwon/dev/server.mjs는 MWOHAE_LIVE를 켠다
  const LIVE = window.MWOHAE_LIVE === true || location.protocol === "https:" && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장이 막힌 브라우저 */ } };

  function profile() { const p = { age: null, share: false, asked: false, ...(read(KEY) || {}) }; if (!AGES.includes(p.age)) p.age = null; return p; }
  function setProfile(p) { const cur = profile(); write(KEY, { ...cur, ...p }); }

  // 기기 무작위 번호. 이름·전화번호와 이어지지 않는다. 통계 끄면 지운다.
  function device() {
    let id = read(DEV);
    if (!id) { id = (crypto.randomUUID && crypto.randomUUID()) || String(Math.random()).slice(2) + Date.now(); write(DEV, id); }
    return id;
  }

  function send(kind, data) {
    const p = profile();
    if (!p.share || !LIVE) return;
    const body = JSON.stringify({ device: device(), kind, age: p.age, ...data });
    fetch("/api/events", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true }).catch(() => {});
  }

  window.MwohaeStats = {
    AGES, profile, setProfile,
    stopSharing() { setProfile({ share: false }); try { localStorage.removeItem(DEV); } catch { /* 무시 */ } },
    // 식단을 짰을 때: 한 끼 예산(원), 고른 메뉴 id들, 집에 있는 재료 id들
    plan(mealBudget, recipeIds, haveIds) { send("plan", { mealBudget: Math.round(mealBudget), recipes: recipeIds, have: haveIds }); },
    fav(recipeId, on) { send(on ? "fav" : "unfav", { recipes: [recipeId] }); },
    // 첫 화면 카드용 문장. 실패하면 빈 목록.
    async insights() { if (!LIVE) return { messages: [] }; try { const r = await fetch("/api/insights", { cache: "no-store" }); return r.ok ? r.json() : { messages: [] }; } catch { return { messages: [] }; } },
  };
})();
