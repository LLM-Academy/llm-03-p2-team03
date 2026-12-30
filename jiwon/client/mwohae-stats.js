// 앱(브라우저)에 붙이는 조각. app.js보다 먼저 <script src="./mwohae-stats.js"></script>로 읽는다.
// 사용자가 "익명 통계에 보태기"를 켰을 때만 보낸다. 기본은 꺼짐.
(function () {
  const AGES = ["10대", "20대", "30대", "40대", "50대 이상"], GENDERS = ["여성", "남성"];
  const KEY = "mwohae-profile", DEV = "mwohae-device";
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장이 막힌 브라우저 */ } };

  function profile() { return { age: null, gender: null, share: false, ...(read(KEY) || {}) }; }
  function setProfile(p) { const cur = profile(); write(KEY, { ...cur, ...p }); }

  // 기기 무작위 번호. 이름·전화번호와 이어지지 않는다. 통계 끄면 지운다.
  function device() {
    let id = read(DEV);
    if (!id) { id = (crypto.randomUUID && crypto.randomUUID()) || String(Math.random()).slice(2) + Date.now(); write(DEV, id); }
    return id;
  }

  function send(kind, data) {
    const p = profile();
    if (!p.share) return;
    const body = JSON.stringify({ device: device(), kind, age: p.age, gender: p.gender, ...data });
    fetch("/api/events", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true }).catch(() => {});
  }

  window.MwohaeStats = {
    AGES, GENDERS, profile, setProfile,
    stopSharing() { setProfile({ share: false }); try { localStorage.removeItem(DEV); } catch { /* 무시 */ } },
    // 식단을 짰을 때: 한 끼 예산(원), 고른 메뉴 id들, 집에 있는 재료 id들
    plan(mealBudget, recipeIds, haveIds) { send("plan", { mealBudget: Math.round(mealBudget), recipes: recipeIds, have: haveIds }); },
    fav(recipeId, on) { send(on ? "fav" : "unfav", { recipes: [recipeId] }); },
    // 첫 화면 카드용 문장. 실패하면 빈 목록.
    async insights() { try { const r = await fetch("/api/insights"); return r.ok ? r.json() : { messages: [] }; } catch { return { messages: [] }; } },
  };
})();
