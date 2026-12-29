"use strict";
const DAYS = ["월", "화", "수", "목", "금", "토", "일"], TIMES = ["아침", "점심", "저녁"], MAX_MEALS = 7;
const app = document.getElementById("app");
const won = (n) => Math.round(n).toLocaleString("ko-KR") + "원";
// 받침에 맞는 조사를 붙인다.
const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c <= 11171 && c % 28 ? a : b); };
const ro = (w) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c <= 11171 && c % 28 && c % 28 !== 8 ? "으로" : "로"); };
let D = null, result = null, notice = null, editing = null, message = "";
const blank = () => ({ slots: [], people: 1, budget: "", base: D.delivery_base.price, paid: null, finished: false, allergies: [], noAllergy: false, allergyText: "", dislikeText: "", diets: [], likes: [], tools: [], have: [], maxMinutes: 20, pantry: D.seasonings.map((s) => s.seasoning_id), prices: {}, soldOut: [], bought: {} });
let S = null;

// 글자는 모두 textContent로 넣어, 입력한 말이 화면 코드로 실행되지 않게 한다.
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, ""); else if (v !== false && v != null) el.setAttribute(k, v);
  }
  el.append(...kids.flat().filter((x) => x != null && x !== false));
  return el;
}
const toggle = (list, v) => list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
const chip = (label, on, fn) => h("button", { type: "button", class: "chip", "aria-pressed": String(on), onclick: (e) => { const now = fn(); e.currentTarget.setAttribute("aria-pressed", String(now)); } }, label);
const chips = (key, options, label = (x) => x) => h("div", { class: "chips" }, options.map((o) => chip(label(o), S[key].includes(o), () => { S[key] = toggle(S[key], o); return S[key].includes(o); })));
const show = (...nodes) => { app.replaceChildren(...nodes.flat().filter(Boolean)); window.scrollTo(0, 0); app.focus({ preventScroll: true }); };

const cond = () => ({ meals: S.slots.length, people: S.people, budget: Number(S.budget), allergies: S.allergies, allergyText: S.allergyText, dislikeText: S.dislikeText, diets: S.diets, likes: S.likes, tools: S.tools, have: S.have, maxMinutes: S.maxMinutes, pantry: S.pantry, prices: S.prices, soldOut: S.soldOut, bought: S.bought });
const slotName = (i) => { const s = S.slots[i]; return s ? `${DAYS[s[0]]}요일 ${TIMES[s[1]]}` : ""; };
const sortSlots = () => S.slots.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
const day = (iso) => { const [, m, d] = iso.split("-"); return `${Number(m)}월 ${Number(d)}일`; };
const nameOf = (id) => D.ingredients.find((i) => i.ingredient_id === id).name;
// 지난주보다 조사값이 내린 재료. 현장에서 값을 고쳤으면 조사값 비교는 뜻이 없어 뺀다.
const dropped = () => result.items.filter((i) => !i.unused && !i.changed && Planner.drop(D, i.id) > 0);
const safety = () => h("p", { class: "hint" }, "추천은 안전을 보증하지 않으니 재료와 표시를 직접 확인하세요.");

function demo() {
  S = blank();
  Object.assign(S, { slots: [[0, 2], [1, 2], [2, 2]], budget: 20000, allergies: ["달걀"], tools: ["프라이팬", "전자레인지"] });
  message = "예시 조건을 채웠습니다. 바꾸고 싶은 것만 고치세요.";
  viewInput();
}

function viewInput(stay) {
  const at = window.scrollY;
  const count = h("p", { class: "hint", "aria-live": "polite" });
  const setCount = () => { count.textContent = S.slots.length ? `총 ${S.slots.length}끼를 골랐습니다.` : `먹을 때를 누르세요. 한 번에 ${MAX_MEALS}끼까지 짭니다.`; };
  setCount();
  const table = h("table", { class: "slots" },
    h("thead", {}, h("tr", {}, h("th", {}, h("span", { class: "vh" }, "요일")), TIMES.map((t) => h("th", { scope: "col" }, t)))),
    h("tbody", {}, DAYS.map((d, i) => h("tr", {}, h("th", { scope: "row" }, d), TIMES.map((t, j) => {
      const at = () => S.slots.findIndex((s) => s[0] === i && s[1] === j);
      return h("td", {}, h("button", { type: "button", "aria-label": `${d}요일 ${t}`, "aria-pressed": String(at() >= 0), onclick: (e) => {
        if (at() >= 0) S.slots.splice(at(), 1);
        else if (S.slots.length >= MAX_MEALS) { count.textContent = `한 번에 ${MAX_MEALS}끼까지 고를 수 있습니다.`; return; }
        else S.slots.push([i, j]);
        sortSlots(); const on = at() >= 0; e.currentTarget.setAttribute("aria-pressed", String(on)); e.currentTarget.textContent = on ? "먹어요" : ""; setCount();
      } }, at() >= 0 ? "먹어요" : ""));
    })))));
  const none = chip("없음", S.noAllergy, () => { S.noAllergy = !S.noAllergy; if (S.noAllergy) { S.allergies = []; box.querySelectorAll(".chip").forEach((b) => b !== none && b.setAttribute("aria-pressed", "false")); } return S.noAllergy; });
  const box = h("div", { class: "chips" }, none, Planner.ALLERGENS.map((a) => chip(a, S.allergies.includes(a), () => { S.allergies = toggle(S.allergies, a); S.noAllergy = false; none.setAttribute("aria-pressed", "false"); return S.allergies.includes(a); })));
  const people = h("div", { class: "chips" }), drawPeople = () => people.replaceChildren(...[1, 2].map((n) => chip(`${n}명`, S.people === n, () => { S.people = n; setTimeout(drawPeople); return true; }))); drawPeople();
  const mins = h("div", { class: "chips" }), drawMins = () => mins.replaceChildren(...[10, 20, 30, 999].map((n) => chip(n === 999 ? "상관없음" : `${n}분 이내`, S.maxMinutes === n, () => { S.maxMinutes = n; setTimeout(drawMins); return true; }))); drawMins();
  const text = (key, id, label, ph) => h("div", {}, h("label", { for: id }, label), h("input", { id, class: "field", value: S[key], placeholder: ph, maxlength: 60, oninput: (e) => { S[key] = e.target.value; } }));
  show(
    h("h1", {}, "이번 주 저녁, 예산 안에서 장부터 볼까요?"),
    h("p", { class: "lead" }, "먹을 때와 예산, 못 먹는 것을 고르면 식단과 부전시장 장보기 목록을 짭니다."),
    h("button", { type: "button", class: "text", id: "demo", onclick: demo }, "예시 조건으로 채우기"),
    message && h("p", { class: "notice" + (message.startsWith("예시") ? " ok" : ""), role: "status" }, message),
    h("section", {}, h("h2", {}, "언제 먹나요?"),
      h("div", { class: "chips" }, [["평일 저녁 5끼", 5], ["매일 저녁 7끼", 7]].map(([label, n]) => h("button", { type: "button", class: "chip", "data-fill": n, onclick: () => { S.slots = DAYS.slice(0, n).map((_, i) => [i, 2]); viewInput(true); } }, label))), table, count),
    h("section", {}, h("h2", {}, "몇 명이 먹나요?"), people),
    h("section", {}, h("h2", {}, h("label", { for: "budget" }, "장보기 예산은 얼마인가요?")), h("div", { class: "row" }, h("input", { id: "budget", class: "field money", type: "number", inputmode: "numeric", min: 1000, step: 1000, value: S.budget, oninput: (e) => { S.budget = e.target.value; } }), "원"),
      h("p", { class: "gap" }, h("label", { for: "base" }, "평소 배달 한 끼 금액")), h("div", { class: "row" }, h("input", { id: "base", class: "field money", type: "number", inputmode: "numeric", min: 1000, step: 500, value: S.base, oninput: (e) => { S.base = e.target.value; } }), "원"),
      h("p", { class: "hint" }, "배달보다 얼마나 아꼈는지 견줄 때 씁니다. 평소 시키는 금액으로 바꾸세요.")),
    h("section", { class: "stack" }, h("h2", {}, "알레르기가 있나요?"), box, text("allergyText", "allergyText", "목록에 없으면 직접 쓰세요", "예: 키위, 들깨"), h("p", { class: "hint" }, "아황산류는 포도주나 말린 과일 같은 제품에 들어 있을 수 있습니다. 재료 이름만으로는 걸러 내지 못하니 포장 표시를 확인하세요."), safety()),
    h("section", {}, h("h2", {}, "어떤 조리기구가 있나요?"), chips("tools", ["프라이팬", "냄비", "전자레인지", "찜기", "믹서"]), h("p", { class: "hint" }, "프라이팬, 냄비, 찜기는 가스나 인덕션이 있을 때 고르세요.")),
    h("section", {}, h("h2", {}, "집에 있는 재료가 있나요?"), chips("have", D.ingredients.map((i) => i.ingredient_id), nameOf), h("p", { class: "hint" }, "고른 재료는 넉넉히 있다고 보고 장보기에서 뺍니다. 없으면 넘어가세요.")),
    h("details", { class: "more" }, h("summary", {}, "시간, 취향, 집에 있는 양념 고르기"), h("div", { class: "stack" },
      h("h2", {}, "한 끼 조리 시간"), mins,
      h("h2", {}, "식단 제한"), chips("diets", ["채식", "돼지고기 제외"]),
      text("dislikeText", "dislikeText", "싫어하는 재료", "예: 버섯, 콩나물"),
      h("h2", {}, "좋아하는 것"), chips("likes", ["덮밥", "볶음", "찜", "국물", "매콤", "담백"]),
      h("h2", {}, "집에 있는 쌀과 양념"), chips("pantry", D.seasonings.map((s) => s.seasoning_id), (id) => D.seasonings.find((s) => s.seasoning_id === id).name),
      h("p", { class: "hint" }, "없는 양념은 눌러서 끄세요. 그 양념이 필요한 메뉴는 빠집니다."))),
    h("section", {}, h("button", { type: "button", class: "primary", id: "make", onclick: submit }, "식단 짜기")));
  message = "";
  if (stay === true) window.scrollTo(0, at);
}

function submit() {
  const miss = [!S.slots.length && "먹을 때", !(Number(S.budget) >= 1000) && "예산(1,000원 이상)", !(Number(S.base) >= 1000) && "배달 한 끼 금액(1,000원 이상)", !S.noAllergy && !S.allergies.length && !S.allergyText.trim() && "알레르기(없으면 '없음')", !S.tools.length && "조리기구"].filter(Boolean);
  if (miss.length) { message = `아직 고르지 않은 것이 있습니다: ${miss.join(", ")}`; return viewInput(); }
  S.prices = {}; S.soldOut = []; S.bought = {}; S.paid = null; S.finished = false; notice = null; editing = null;
  result = Planner.plan(D, cond());
  viewPlan();
}

function why(r) {
  const shared = r.ingredients.map((x) => x.ingredient_id).filter((id) => result.menu.some((m) => m !== r && m.ingredients.some((x) => x.ingredient_id === id)));
  const names = shared.map((id) => D.ingredients.find((i) => i.ingredient_id === id).name);
  return names.length ? `${josa(names.join(", "), "을", "를")} 다른 끼니와 나눠 써서 남는 재료를 줄입니다.` : "고른 예산과 시간, 기구에 맞는 메뉴입니다.";
}

const unknownNote = () => result.unknown.length ? h("p", { class: "notice", role: "alert" }, `"${result.unknown.join(", ")}" 항목은 우리 재료표에 없는 말이라 걸러 내지 못했습니다. 재료를 직접 확인하세요.`) : null;
const originNote = () => { const l = Planner.origins(result.items, D); return l.length ? `조사값의 출처: ${l.map((o) => `${o.origin} ${day(o.date)} (${o.names.join(", ")})`).join(", ")}. 오늘 가격이나 점포 가격과 다를 수 있습니다.` : ""; };
const noticeBox = () => notice ? h("p", { class: "notice ok", role: "status" }, notice) : null;

// 아낀 금액 카드. 장보기 전에는 예상, 마친 뒤에는 실제로 낸 돈으로 계산한다.
function savedCard(redraw) {
  const cost = S.finished && S.paid != null ? S.paid : result.total, r = Planner.savings(Number(S.base), result.meals, S.people, cost), n = won(Math.abs(r.saved)), max = Math.max(r.delivery, r.cost) || 1;
  const [lead, big] = r.saved > 0 ? ["배달했을 때보다", S.finished ? `${n} 더 아꼈어요` : `${n} 아낄 수 있어요`] : r.saved < 0 ? ["배달했을 때보다", S.finished ? `이번에는 ${n} 더 들었어요` : `${n} 더 들어요`] : ["배달했을 때와", "금액이 같아요"];
  const line = (cls, name, v) => h("div", { class: "cmp" }, h("span", {}, name), h("i", { class: cls, style: `width:${v / max * 100}%` }), h("b", {}, won(v)));
  return h("section", { class: "saved", id: "saved", "data-saved": r.saved, "aria-label": "배달과 견준 금액" },
    h("p", { class: "hero" + (r.saved < 0 ? " over" : "") }, h("span", {}, lead), h("strong", {}, big)),
    line("deliv", `배달 ${result.meals * S.people}끼`, r.delivery), line("shopb", S.finished ? "시장 장보기" : "예상 장보기", r.cost),
    h("p", { class: "hint" }, `배달 한 끼 ${won(Number(S.base))} 기준${S.people > 1 ? `, ${S.people}명` : ""}. 집에 있던 ${S.have.length ? "재료와 " : ""}쌀과 양념값은 빠져 있습니다.`),
    h("details", {}, h("summary", { id: "base-open" }, "기준 바꾸기"), h("form", { class: "price-form", onsubmit: (e) => { e.preventDefault(); const v = Number(document.getElementById("base-new").value); if (v >= 1000) { S.base = v; redraw(); } } },
      h("label", { for: "base-new", class: "vh" }, "배달 한 끼 금액"), h("input", { id: "base-new", class: "field", type: "number", inputmode: "numeric", min: 1000, value: S.base, required: true }), h("button", { type: "submit" }, "바꾸기"))));
}

// 같은 양을 같은 날 대형유통에서 살 때와 견준다. 현장 가격이 아니라 조사값끼리만 비교한다.
function martCard() {
  const m = Planner.compareMart(result.items, D), gap = m.mart - m.market;
  if (!m.names.length) return null;
  return h("section", { id: "mart", "data-gap": gap }, h("h2", {}, "같은 재료를 대형마트에서 산다면"),
    h("p", {}, `${m.names.join(", ")} 값은 부전시장 ${won(m.market)}, 대형유통 ${won(m.mart)}입니다. `, h("b", {}, gap > 0 ? `부전시장이 ${won(gap)} 쌉니다.` : gap < 0 ? `대형유통이 ${won(-gap)} 쌉니다.` : "값이 같습니다.")),
    h("p", { class: "hint" }, `부전시장과 부산 대형유통의 ${day(D.meta.price_date)} 조사값입니다(aT·KAMIS).${m.missing.length ? ` 대형유통 값이 없는 ${josa(m.missing.join(", "), "은", "는")} 뺐습니다.` : ""}`));
}

function finish() {
  for (const i of result.items) if (i.packs > 0) { const b = S.bought[i.id] || { packs: 0, price: 0 }; S.bought[i.id] = { packs: b.packs + i.packs, price: (b.packs * b.price + i.cost) / (b.packs + i.packs) }; }
  recount(); S.finished = true; S.paid = Math.round(result.total); notice = null; viewDone();
}

function viewDone() {
  show(savedCard(viewDone), h("h1", {}, "장보기를 마쳤습니다"), noticeBox(),
    h("section", {}, h("h2", {}, h("label", { for: "paid" }, "실제로 낸 돈")), h("form", { class: "price-form", onsubmit: (e) => { e.preventDefault(); const v = Number(document.getElementById("paid").value); if (!(v >= 0)) return; S.paid = v; notice = `실제로 낸 ${won(v)}으로 다시 계산했습니다.`; viewDone(); } },
      h("input", { id: "paid", class: "field", type: "number", inputmode: "numeric", min: 0, value: S.paid, required: true }), h("button", { type: "submit", id: "repay" }, "고치기")), h("p", { class: "hint" }, "처음 값은 장보기 목록의 합계입니다. 영수증과 다르면 고치세요.")),
    h("section", { class: "stack" }, h("button", { type: "button", class: "primary", id: "menu", onclick: () => { notice = null; viewPlan(); } }, "식단과 레시피 보기"), h("button", { type: "button", class: "text", id: "report", onclick: viewReport }, "월 리포트 예시 보기"), h("button", { type: "button", class: "text", onclick: viewInput }, "새 식단 짜기")));
}

function viewReport() {
  const ex = D.monthly_example, base = Number(S.base), m = Planner.monthly(base, ex.people, ex.weeks), max = Math.max(...m.weeks.map((w) => w.saved), 1);
  show(h("p", { class: "notice", id: "example" }, `${ex.label}. 이번에 장본 금액은 들어 있지 않습니다.`),
    h("section", { class: "saved", id: "month", "data-saved": m.saved }, h("p", { class: "hero" + (m.saved < 0 ? " over" : "") }, h("span", {}, "이번 달은 총"), h("strong", {}, `${won(Math.abs(m.saved))} ${m.saved < 0 ? "더 들었어요" : "아꼈어요"}`)),
      h("ol", { class: "weeks" }, m.weeks.map((w) => h("li", {}, h("b", {}, w.saved < 0 ? "-" + won(-w.saved) : won(w.saved)), h("i", { style: `height:${Math.max(0, w.saved) / max * 130}px` }), h("span", {}, w.week)))),
      h("p", {}, `해 먹은 ${m.meals}끼, 장보기 ${won(m.cost)}`), h("p", { class: "hint" }, `배달 한 끼 ${won(base)} × ${m.meals}끼 − 장보기 ${won(m.cost)}. ${ex.people}인 기준입니다.`)),
    h("h1", {}, "월 리포트"), h("section", { class: "stack" }, h("button", { type: "button", class: "primary", id: "back", onclick: viewDone }, "이번 장보기로 돌아가기")));
}

function viewPlan() {
  if (!result.menu.length) return viewEmpty();
  const left = result.items.filter((i) => i.leftG > 0 && !i.unused), low = dropped(), { costs, other } = Planner.mealCosts(result.menu, result.items, S.people);
  const home = S.have.filter((id) => result.menu.some((r) => r.ingredients.some((x) => x.ingredient_id === id)));
  show(savedCard(viewPlan),
    h("h1", {}, `${result.meals}끼 식단${S.finished ? "과 레시피" : "을 짰습니다"}`), noticeBox(), unknownNote(),
    result.short && h("p", { class: "notice" }, `이 조건과 예산으로는 ${result.asked}끼 중 ${result.meals}끼까지 됩니다. 예산을 올리거나 끼니를 줄여 보세요.`),
    h("div", { class: "total" }, h("b", { id: "total" }, won(result.total)), h("span", {}, `예산 ${won(result.budget)}`)),
    h("div", { class: "bar", role: "img", "aria-label": `예산의 ${Math.round(result.total / result.budget * 100)}퍼센트 사용` }, h("i", { style: `width:${Math.min(100, result.total / result.budget * 100)}%` })),
    h("p", { class: "hint", id: "origins" }, `${won(result.remain)} 남습니다. ${originNote()}`),
    low.length > 0 && h("p", { class: "notice ok", id: "drops" }, `지난주보다 내린 재료가 들어 있습니다: ${low.map((i) => `${i.name} ${won(Planner.drop(D, i.id))}`).join(", ")}. aT 부전시장 ${day(D.meta.prev_date)}과 ${day(D.meta.price_date)} 값을 견줬습니다.`),
    home.length > 0 && h("p", { id: "home" }, `집에 있는 재료를 씁니다: ${home.map(nameOf).join(", ")}`),
    h("ol", { class: "meals" }, result.menu.map((r, i) => h("li", { "data-recipe": r.recipe_id },
      h("span", { class: "when" }, slotName(i)), h("div", { class: "dish" }, h("h2", {}, r.name), h("b", { class: "cost", "data-cost": costs[i] }, `${S.people > 1 ? "1인 " : ""}${won(costs[i] / S.people)}`)),
      h("p", { class: "hint" }, `${r.minutes}분 · ${r.tool} · ${r.ingredients.map((x) => `${D.ingredients.find((g) => g.ingredient_id === x.ingredient_id).name} ${x.grams * S.people}g`).join(", ")}`),
      h("p", {}, why(r)),
      h("details", {}, h("summary", {}, `만드는 법 보기`), h("ol", {}, r.steps.map((t) => h("li", {}, t))), h("p", { class: "hint" }, `1인분 기준 · ${r.review}`)),
      !S.finished && h("button", { type: "button", class: "swap", onclick: () => swapMeal(i) }, "이 끼니 바꾸기")))),
    h("p", { class: "hint" }, `끼니 금액은 장보기 총액을 쓰는 양대로 나눈 추정입니다. 남는 재료값도 들어 있습니다.${other > 0 ? ` 바뀐 식단에 쓰지 않는 재료 ${won(other)}은 뺐습니다.` : ""}`),
    martCard(),
    left.length > 0 && h("section", {}, h("h2", {}, "장을 보고 나면 남는 재료"), h("p", {}, left.map((i) => `${i.name} ${Math.round(i.leftG)}g`).join(", ")), h("p", { class: "hint" }, "시장에서 파는 단위대로 사기 때문에 남습니다. 뼈와 껍질 무게가 들어 있습니다.")),
    safety(),
    h("section", { class: "stack" }, S.finished ? h("button", { type: "button", class: "primary", id: "saved-back", onclick: viewDone }, "아낀 금액 보기") : h("button", { type: "button", class: "primary", id: "shop", onclick: () => { notice = null; viewShop(); } }, "이 식단으로 장보기"), h("button", { type: "button", class: "text", onclick: viewInput }, "조건 고치기")));
}

function viewEmpty() {
  const reasons = {}; result.blocked.forEach((b) => { const k = b.why.replace(/ \(.*/, ""); reasons[k] = (reasons[k] || 0) + 1; });
  const top = Object.entries(reasons).sort((a, b) => b[1] - a[1]).slice(0, 3);
  show(h("h1", {}, "이 조건으로는 짤 수 있는 식단이 없습니다"), noticeBox(), unknownNote(),
    h("p", {}, result.poolSize ? `만들 수 있는 메뉴는 ${result.poolSize}개지만, 가장 싼 한 끼도 예산 ${won(result.budget)}을 넘습니다.` : "고른 조건이 모든 메뉴를 걸러 냈습니다."),
    top.length > 0 && h("ul", {}, top.map(([k, n]) => h("li", {}, `${k}: 메뉴 ${n}개가 빠졌습니다`))),
    result.spent > 0 && h("p", {}, `이미 산 재료는 ${won(result.spent)}입니다.`),
    h("button", { type: "button", class: "primary", onclick: viewInput }, "조건 고치기"));
}

function swapMeal(at) {
  const before = result.menu[at].name, r = Planner.swap(D, cond(), result.menu.map((m) => m.recipe_id), at);
  if (!r) notice = "예산 안에서 바꿀 수 있는 다른 메뉴가 없습니다.";
  else { result = { ...r, unknown: result.unknown }; notice = `${slotName(at)}을 ${before}에서 ${ro(r.menu[at].name)} 바꿨습니다.`; }
  viewPlan();
}

// 바뀐 재료를 쓰는 끼니만 다시 고르고, 나머지는 자리를 지킨다.
function replan(id, lead) {
  const old = result.menu, oldTotal = result.total;
  const keep = old.map((r) => r.ingredients.some((x) => x.ingredient_id === id) ? null : r.recipe_id);
  const next = Planner.plan(D, { ...cond(), meals: S.slots.length }, keep.filter(Boolean));
  const pool = next.menu.slice(), placed = keep.map((k) => { const i = k ? pool.findIndex((r) => r.recipe_id === k) : -1; return i >= 0 ? pool.splice(i, 1)[0] : null; });
  // 원래 메뉴가 그대로 살아 있으면 그 자리로 돌려놓는다.
  old.forEach((r, i) => { if (!placed[i]) { const k = pool.findIndex((p) => p.recipe_id === r.recipe_id); if (k >= 0) placed[i] = pool.splice(k, 1)[0]; } });
  for (let i = 0; i < placed.length; i++) if (!placed[i] && pool.length) placed[i] = pool.shift();
  next.menu = [...placed.filter(Boolean), ...pool]; result = next;
  const changed = old.map((r, i) => next.menu[i] && next.menu[i].recipe_id !== r.recipe_id ? `${r.name} → ${next.menu[i].name}` : null).filter(Boolean);
  notice = `${lead} ${changed.length ? "식단을 다시 짰습니다: " + changed.join(", ") + "." : "식단은 그대로 두었습니다."} 총액은 ${won(oldTotal)}에서 ${won(next.total)}이 됐습니다.${next.short ? ` 남은 예산으로는 ${next.meals}끼까지 됩니다.` : ""}`;
  editing = null;
  if (next.menu.length) viewShop(); else viewEmpty();
}

function viewShop() {
  const zones = ["채소", "두부·콩나물", "달걀·정육", "수산", "과일·가공식품"];
  const card = (i) => {
    const got = i.had > 0 && i.packs === 0, qty = i.packs || i.had;
    return h("li", { class: got ? "done" : "", "data-item": i.id },
      h("div", { class: "name" }, h("span", {}, `${i.name} ${i.pack}${qty > 1 ? ` × ${qty}` : ""}`), h("span", {}, won(got ? i.paid : i.cost))),
      h("p", { class: "hint" }, `${got ? "샀습니다. " : i.had ? `${i.had}개는 이미 샀습니다. ` : ""}${i.unused ? "바뀐 식단에는 쓰지 않습니다." : `${Math.round(i.needG)}g을 씁니다.`} 점포: ${i.stall}`),
      !i.unused && !i.changed && Planner.drop(D, i.id) > 0 && h("p", { class: "low" }, `지난주보다 ${won(Planner.drop(D, i.id))} 내렸습니다 (조사값)`),
      h("details", {}, h("summary", {}, "가격 근거"), h("p", { class: "hint" }, i.changed ? "현장에서 직접 입력한 가격입니다." : i.source), i.assumption && h("p", { class: "hint" }, `[가정] ${i.assumption}`)),
      !got && editing !== i.id && h("div", { class: "acts" },
        h("button", { type: "button", class: "buy", onclick: () => { const b = S.bought[i.id]; S.bought[i.id] = b ? { packs: b.packs + i.packs, price: (b.packs * b.price + i.cost) / (b.packs + i.packs) } : { packs: i.packs, price: i.price }; notice = null; refresh(); } }, "샀어요"),
        h("button", { type: "button", class: "dear", onclick: () => { editing = i.id; viewShop(); const el = document.getElementById("real"); if (el) el.focus(); } }, "비싸요"),
        h("button", { type: "button", class: "gone", onclick: () => { S.soldOut = [...S.soldOut, i.id]; replan(i.id, `${josa(i.name, "이", "가")} 없어서`); } }, "없어요"),
        h("button", { type: "button", class: "big", onclick: () => { S.soldOut = [...S.soldOut, i.id]; replan(i.id, `${josa(i.name, "은", "는")} 파는 양이 많아서`); } }, "양이 많아요")),
      editing === i.id && h("form", { class: "price-form", onsubmit: (e) => { e.preventDefault(); const v = Number(document.getElementById("real").value); if (!(v > 0)) return; S.prices[i.id] = v; replan(i.id, `${i.name} 값이 ${won(v)}이라서`); } },
        h("label", { for: "real", class: "vh" }, `${i.name} ${i.pack}의 실제 가격`), h("input", { id: "real", class: "field", type: "number", inputmode: "numeric", min: 1, placeholder: `${i.pack} 실제 가격`, required: true }), h("button", { type: "submit" }, "다시 짜기")));
  };
  const done = result.items.every((i) => i.packs === 0);
  show(
    h("h1", {}, "부전시장 장보기 목록"), noticeBox(), unknownNote(),
    h("div", { class: "total" }, h("b", { id: "total" }, won(result.total)), h("span", {}, `예산 ${won(result.budget)}`)),
    h("p", { class: "hint" }, `쓴 돈 ${won(result.spent)}, 앞으로 살 것 ${won(result.more)}. 품목 순서는 현장조사 전 임시 순서입니다.`),
    zones.map((z) => { const list = result.items.filter((i) => i.zone === z); return list.length ? h("section", {}, h("h2", {}, z), h("ul", { class: "items" }, list.map(card))) : null; }),
    h("section", { class: "stack" }, h("button", { type: "button", class: "primary", id: "finish", onclick: finish }, done ? "장보기 완료" : "남은 것도 다 샀어요, 장보기 완료"), h("button", { type: "button", id: "menu", onclick: () => { notice = null; viewPlan(); } }, "식단과 레시피 보기"), h("button", { type: "button", class: "text", onclick: viewInput }, "조건부터 다시 고르기")));
}
function recount() { const b = Planner.basket(result.menu, D, cond()); result = { ...result, ...b, remain: result.budget - b.total }; }
function refresh() { recount(); viewShop(); }

fetch("./assets/sample.json").then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((d) => { D = d; S = blank(); viewInput(); }).catch(() => {
  show(h("h1", {}, "가격표를 불러오지 못했습니다"), h("p", {}, "파일을 더블클릭하면 브라우저가 데이터를 막습니다. 이 폴더의 터미널에서 아래 명령을 실행한 뒤 ", h("code", {}, "http://localhost:8000"), " 을 여세요."), h("p", {}, h("code", {}, "python -m http.server 8000")), h("p", {}, "Microsoft Store가 열리면 ", h("code", {}, "py -m http.server 8000"), " 을 쓰세요."));
});
