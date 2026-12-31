/* AI 메뉴 찾기 화면. 레시피 화면의 'AI에게 메뉴 물어보기'로 연다. app.js 다음에 읽는다.
   서버(../api/search.mjs)가 AI를 부르고 레시피 번호만 돌려준다. 여기에는 API 키가 없다. */
(function () {
  "use strict";
  const SHOW = 6, TRY = ["비 오는 날 따뜻한 국물", "두부로 만드는 간단한 저녁", "매콤하고 빨리 되는 메뉴"];
  const WHY = { slow: "너무 자주 물어봤습니다. 1분 뒤에 다시 해 주세요.", ai_limit: "지금은 AI를 더 쓸 수 없습니다. 잠시 뒤 다시 해 주세요.", setup: "AI가 아직 준비되지 않았습니다.", ai_key: "AI가 아직 준비되지 않았습니다.", query: "2자에서 60자 사이로 써 주세요." };
  let text = "", state = null, turn = 0; // 결과는 이 화면을 떠났다 돌아올 때만 쓰고 기기에 저장하지 않는다

  async function find(q) {
    q = q.trim(); text = q; const mine = ++turn;
    if (q.length < 2) { state = { error: WHY.query }; return draw(); }
    state = { busy: true }; draw();
    let next;
    try {
      const r = await fetch("/api/search/", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ q }), signal: AbortSignal.timeout(20000) });
      const j = await r.json().catch(() => null);
      next = r.ok && j && Array.isArray(j.picks) ? j : { error: WHY[j && j.error] || "지금은 AI가 답하지 않습니다. 잠시 뒤 다시 해 주세요." };
    } catch { next = { error: navigator.onLine ? "답이 오래 걸려 멈췄습니다. 다시 해 주세요." : "인터넷 연결을 확인해 주세요." }; }
    if (next.error) next.near = byWord(q);
    if (mine === turn) { state = next; draw(); }
  }

  // AI를 못 쓸 때: 쓴 말에 재료나 메뉴 이름이 들어 있으면 앱 안에서 찾는다
  function byWord(q) {
    const s = plain(q), has = (n) => n.length > 1 && s.includes(n);
    return D.recipes.map((r) => ({ id: r.recipe_id, n: (has(plain(r.name)) ? 9 : 0) + r.ingredients.filter((i) => has(plain(food(i.ingredient_id).name))).length })).filter((x) => x.n).sort((a, b) => b.n - a.n);
  }

  // 알레르기, 못 먹는 재료, 도구, 시간은 AI가 아니라 여기서 코드가 거른다
  function cards(picks) {
    const all = picks.map((p) => ({ ...p, r: recipe(p.id) })).filter((x) => x.r), fit = all.filter((x) => !blockedWhy(x.r)), show = fit.slice(0, SHOW), ids = show.map((x) => x.id), off = all.length - fit.length;
    return [show.length > 0 && h("div", { class: "card list" }, show.map((x) => h("button", { type: "button", class: "found", "data-found": x.id, onclick: () => go("recipe", { id: x.id, list: ids }) }, plate(x.r), h("span", {}, h("b", {}, x.r.name), x.why && h("em", {}, x.why), h("small", {}, `${x.r.minutes}분 · ${x.r.tool}`))))),
      off > 0 && h("p", { class: "hint" }, `내 조건에 맞지 않는 메뉴 ${off}개는 뺐습니다.`)];
  }
  function results() {
    if (!state) return h("div", { class: "pills" }, TRY.map((t) => btn("pill", () => { find(t); }, t)));
    if (state.busy) return h("p", { class: "card tone sun" }, "AI가 메뉴를 고르는 중입니다.");
    if (state.error) return [h("p", { class: "card alert", role: "alert" }, state.error), state.near?.length > 0 && [h("h2", {}, "쓴 말에 든 재료로 찾은 메뉴"), cards(state.near)]];
    if (!state.picks.length) return h("p", { class: "card" }, "어울리는 메뉴를 찾지 못했습니다. 먹고 싶은 맛이나 재료로 다시 물어봐 주세요.");
    return [h("h2", {}, "AI가 고른 메뉴"), cards(state.picks)];
  }
  function draw() {
    const box = document.querySelector("#ai-results"); if (!box) return;
    box.replaceChildren(...[results()].flat(9).filter(Boolean)); box.setAttribute("aria-busy", String(!!(state && state.busy)));
    const f = document.querySelector("#ai-q"); if (f && document.activeElement !== f) f.value = text;
    document.querySelector("#ai-go").disabled = !!(state && state.busy);
  }
  VIEWS.find = () => ({ body: [back("AI에게 물어보기"),
    h("form", { class: "ai-form", onsubmit: (e) => { e.preventDefault(); if (state && state.busy) return; const f = e.target.querySelector("input"); f.blur(); find(f.value); } },
      h("input", { id: "ai-q", class: "field", type: "search", maxlength: 60, autocomplete: "off", enterkeyhint: "search", "aria-label": "먹고 싶은 것", placeholder: "어떤 메뉴가 먹고 싶나요?", value: text, oninput: (e) => { text = e.target.value; } }),
      h("button", { type: "submit", class: "round dark", id: "ai-go", "aria-label": "물어보기", disabled: !!(state && state.busy) }, icon("search"))),
    h("p", { class: "hint" }, "쓴 말은 메뉴를 고르기 위해 Google(AI)로 보내며, Google이 제품을 개선하는 데 쓸 수 있습니다. 이름, 연락처, 건강 정보는 쓰지 마세요."),
    h("div", { id: "ai-results", "aria-live": "polite", "aria-busy": String(!!(state && state.busy)) }, results()),
    h("p", { class: "hint" }, "앱에 있는 레시피 안에서만 고릅니다. 고른 까닭은 AI가 쓴 글이라 틀릴 수 있습니다.")] });
})();
