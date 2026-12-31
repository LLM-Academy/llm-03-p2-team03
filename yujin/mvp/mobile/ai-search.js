/* AI 검색 화면. 레시피 화면의 'AI로 더 찾기'로 연다. app.js 다음에 읽는다.
   서버(../api/search.mjs)가 AI와 네이버를 부른다. 여기에는 API 키가 없다. */
(function () {
  "use strict";
  const TRY = ["두부로 만드는 저녁 반찬", "부전시장 어묵 가게", "대파 오래 보관하는 법"];
  const WHY = { slow: "검색을 너무 자주 했습니다. 1분 뒤에 다시 해 주세요.", naver_limit: "오늘 쓸 수 있는 네이버 검색을 다 썼습니다. 내일 다시 해 주세요.", setup: "AI 검색이 아직 준비되지 않았습니다.", naver_key: "AI 검색이 아직 준비되지 않았습니다.", query: "2자에서 60자 사이로 써 주세요." };
  const HEAD = { used: "AI가 고른 검색", off: "쓴 말 그대로 찾았습니다", failed: "AI가 답하지 않아 쓴 말 그대로 찾았습니다" };
  let text = "", state = null, turn = 0; // 결과는 이 화면을 떠났다 돌아올 때만 쓰고 기기에 저장하지 않는다

  async function find(q) {
    q = q.trim(); text = q; const mine = ++turn;
    if (q.length < 2) { state = { error: WHY.query }; return draw(); }
    state = { busy: true }; draw();
    let next;
    try {
      const r = await fetch("/api/search/", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ q }), signal: AbortSignal.timeout(45000) });
      const j = await r.json().catch(() => null);
      next = r.ok && j && Array.isArray(j.groups) ? j : { error: WHY[j && j.error] || "지금은 검색할 수 없습니다. 잠시 뒤 다시 해 주세요." };
    } catch { next = { error: navigator.onLine ? "검색이 오래 걸려 멈췄습니다. 다시 해 주세요." : "인터넷 연결을 확인해 주세요." }; }
    if (mine === turn) { state = next; draw(); }
  }

  const row = (x) => h(x.link ? "a" : "div", { class: "found", ...(x.link && { href: x.link, target: "_blank", rel: "noopener noreferrer" }) }, h("b", {}, x.title), x.text && h("span", {}, x.text), x.note && h("small", {}, x.note));
  const group = (g) => h("section", { "data-kind": g.kind }, h("h2", {}, `네이버 ${g.label} 검색 결과`), h("p", { class: "hint" }, `검색어: ${g.query}`), h("div", { class: "card list" }, g.items.length ? g.items.map(row) : h("p", {}, "찾은 것이 없습니다.")));
  function results() {
    if (!state) return h("div", { class: "pills" }, TRY.map((t) => btn("pill", () => { find(t); }, t)));
    if (state.busy) return h("p", { class: "card tone sun" }, "AI가 검색어를 고르고 네이버에서 찾는 중입니다.");
    if (state.error) return h("p", { class: "card alert", role: "alert" }, state.error);
    if (!state.groups.length) return h("p", { class: "card" }, "음식이나 장보기에 관한 말로 다시 찾아 주세요.");
    return [h("div", { class: "card tone sun", id: "ai-plan" }, h("b", {}, HEAD[state.ai] || HEAD.used), state.groups.map((g, i) => h("small", {}, `${i + 1}. ${g.label}에서 '${g.query}' · ${g.items.length}건`))), state.groups.map(group)];
  }
  function draw() {
    const box = document.querySelector("#ai-results"); if (!box) return;
    box.replaceChildren(...[results()].flat(9)); box.setAttribute("aria-busy", String(!!(state && state.busy)));
    const f = document.querySelector("#ai-q"); if (f && document.activeElement !== f) f.value = text;
    document.querySelector("#ai-go").disabled = !!(state && state.busy);
  }
  VIEWS.find = () => ({ body: [back("AI로 더 찾기"),
    h("form", { class: "ai-form", onsubmit: (e) => { e.preventDefault(); if (state && state.busy) return; const f = e.target.querySelector("input"); f.blur(); find(f.value); } },
      h("input", { id: "ai-q", class: "field", type: "search", maxlength: 60, autocomplete: "off", enterkeyhint: "search", "aria-label": "찾고 싶은 것", placeholder: "무엇을 찾을까요?", value: text, oninput: (e) => { text = e.target.value; } }),
      h("button", { type: "submit", class: "round dark", id: "ai-go", "aria-label": "찾기", disabled: !!(state && state.busy) }, icon("search"))),
    h("p", { class: "hint" }, "쓴 말은 검색을 위해 Google(AI)과 네이버로 보내며, Google이 제품을 개선하는 데 쓸 수 있습니다. 이름, 연락처, 건강 정보는 쓰지 마세요."),
    h("div", { id: "ai-results", "aria-live": "polite", "aria-busy": String(!!(state && state.busy)) }, results()),
    h("p", { class: "hint" }, "검색 결과는 내 알레르기와 예산에 맞는지 확인하지 않은 바깥 글입니다. 재료를 꼭 확인하세요.")] });
})();
