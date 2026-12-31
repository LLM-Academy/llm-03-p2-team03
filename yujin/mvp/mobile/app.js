"use strict";
// 뭐해먹장 모바일. 계산은 ../planner.js, 값과 레시피는 ../assets/sample.json을 시제품 v0과 함께 쓴다.
const $ = (q) => document.querySelector(q), app = $("#app"), tabs = $("#tabs"), sheet = $("#sheet"), toastBox = $("#toast");
const DAYS = ["월", "화", "수", "목", "금", "토", "일"], TIMES = ["아침", "점심", "저녁"], KID = 0.5;
const { scrap, ing, plate, sticker, kitchen, icon } = window.Art;
const TONE = ["lime", "mint", "lav", "sun", "peach"], tone = (i) => "tone " + TONE[i % TONE.length];
// 고리 그래프가 든 작은 칸. 0~1을 받는다.
const ring = (v, c, e) => h("i", { class: "donut", style: `--v:${Math.max(0, Math.min(1, v))};--c:${c}`, "aria-hidden": "true" }, e);
const gauge = (v, big, label, color, art) => h("div", { class: "gauge" }, h("div", { class: "line" }, h("b", { class: "grow" }, big), ring(v, color, art)), h("small", {}, label));
const won = (n) => Math.round(n).toLocaleString("ko-KR") + "원";
const batchim = (w) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 ? c % 28 : 0; };
const josa = (w, a, b) => w + (batchim(w) ? a : b), ro = (w) => w + (batchim(w) && batchim(w) !== 8 ? "으로" : "로");
let D = null, N = null, S = null, planned = null, result = null, now = { n: "welcome" }, leaveView = null, toastTimer = 0;
let favs = []; try { favs = JSON.parse(localStorage.getItem("mwohae-favs")) || []; } catch { favs = []; }
// 나이대와 익명 통계(jiwon/client/mwohae-stats.js). 그 파일이 없어도 앱은 그대로 돈다.
const Stats = window.MwohaeStats || { AGES: [], profile: () => ({ age: null, share: false, asked: true }), setProfile() {}, stopSharing() {}, plan() {}, fav() {}, insights: async () => ({ messages: [] }) };
const AGE = 10, ageNow = () => { const p = Stats.profile(); return { age: p.age || "", share: !!p.share, askAge: !p.asked && Stats.AGES.length > 0 }; };

// 처음부터 많이 고를 만한 값을 켜 둔다. "계속"만 눌러도 식단이 나온다(2026-12-30 멘토 피드백).
const blank = () => ({ adults: 1, kids: 0, days: [0, 1, 2, 3, 4], meals: [2], themes: [], noTheme: true, dropped: [], asked: 0, budget: 30000, tools: ["전자레인지", "프라이팬", "냄비"], maxMinutes: 30, diet: "", allergies: [], noAllergy: true, allergyText: "", dislikes: [], base: D.delivery_base.price, slots: [], prices: {}, soldOut: [], bought: {}, have: [], pantry: D.seasonings.map((s) => s.seasoning_id), cooked: {}, finished: false, paid: null , ...ageNow() });

// 글자는 모두 textContent로 넣어, 입력한 말이 화면 코드로 실행되지 않게 한다.
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) { if (k.startsWith("on")) el.addEventListener(k.slice(2), v); else if (v === true) el.setAttribute(k, ""); else if (v !== false && v != null) el.setAttribute(k, v); }
  el.append(...kids.flat(9).filter((x) => x != null && x !== false && x !== ""));
  return el;
}
const btn = (cls, fn, ...kids) => h("button", { type: "button", class: cls, onclick: fn }, ...kids);
const act = (id, cls, fn, ...kids) => { const b = btn(cls, fn, ...kids); b.id = id; return b; };
const toggle = (l, v) => l.includes(v) ? l.filter((x) => x !== v) : [...l, v];
const food = (id) => D.ingredients.find((i) => i.ingredient_id === id), recipe = (id) => D.recipes.find((r) => r.recipe_id === id);
const people = () => S.adults + S.kids * KID, who = () => `어른 ${S.adults}명${S.kids ? `, 아이 ${S.kids}명` : ""}`;
// 야식(3)과 디저트(4)는 2026-12-29에 선택지에서 뺐다. 자리 종류를 나누는 계산은 남겨 두었다.
const SWEET = 4, kindOf = (m) => m === SWEET ? "dessert" : m === 3 ? "night" : "meal", isSweet = (r) => Planner.fits(r, "dessert");
const mealCount = () => S.days.length * S.meals.length;
// 디저트는 끼니로 세지 않는다. 배달 한 끼와 견주면 아낀 금액이 부풀려진다.
const countText = (ms) => { const d = ms.filter((m) => m === SWEET).length; return [ms.length > d && `${ms.length - d}끼`, d && `디저트 ${d}번`].filter(Boolean).join(", "); };
const askText = () => countText(S.days.flatMap(() => S.meals)), planText = () => countText(S.slots.slice(0, result.menu.length).map((s) => s.m)), mains = () => result.menu.filter((_, i) => S.slots[i].m !== SWEET).length;
// 고른 때에 먹는 메뉴만 센다.
const menus = () => D.recipes.filter((r) => S.meals.some((m) => Planner.fits(r, kindOf(m))));
const day = (iso) => { const [, m, d] = iso.split("-"); return `${+m}월 ${+d}일`; };
const priceNote = () => { const l = Planner.origins(result.items, D); return l.length ? `조사값의 출처: ${l.map((o) => `${o.origin} ${day(o.date)} (${o.names.join(", ")})`).join(", ")}. 오늘 가격이나 점포 가격과 다를 수 있습니다.` : ""; };
const safety = () => h("p", { class: "hint" }, "알레르기가 있으면 재료 표시를 꼭 확인하세요.");
// 출처와 계산 기준은 지우지 않고 접어 둔다. 화면에는 "참고" 한 줄만 보인다.
const about = (...lines) => h("details", { class: "about" }, h("summary", {}, "참고"), lines.flat(9).filter(Boolean).map((t) => typeof t === "string" ? h("p", { class: "hint" }, t) : t));
function toast(t) { toastBox.textContent = t; toastBox.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { toastBox.hidden = true; }, 4200); }

/* ---------- 움직임: 들어가면 오른쪽에서, 돌아오면 왼쪽에서, 탭은 아래에서 올라온다. 모양과 시간은 style.css의 '움직임'에 있다 ---------- */
const calm = () => Prefs.get().still || matchMedia("(prefers-reduced-motion: reduce)").matches, EASE = "cubic-bezier(.05,.7,.1,1)";
let way = "";
// 방금 켠 것만 톡 튄다. 화면을 다시 그려도 다른 칸은 움직이지 않는다.
const pop = (el) => { if (el && el.getAttribute("aria-pressed") === "true") el.classList.add("pop"); };
const hit = (i) => app.querySelectorAll("[data-recipe], [data-cost]")[i]?.classList.add("hit");
// 큰 금액은 0부터 올라가고, 끝나면 원래 글자로 되돌린다.
function countUp(el) {
  const end = el.textContent, n = Number(end.replace(/\D/g, "")), t0 = performance.now(); if (!n || calm() || document.hidden) return;
  const tick = (t) => { if (!el.isConnected) return; const p = Math.min(1, Math.max(0, t - t0) / 700); el.textContent = p < 1 ? won(n * (1 - (1 - p) ** 3)) : end; if (p < 1) requestAnimationFrame(tick); };
  tick(t0);
}

/* ---------- 화면 옮기기: 휴대폰의 뒤로 가기 단추도 앱 안에서 움직인다 ---------- */
const TABS = ["home", "shop", "recipes", "trend", "journal"], TAB = { home: ["calendar", "이번 식단"], shop: ["spark", "부전시장 장보기"], recipes: ["chef", "레시피"], trend: ["chart", "요즘 뭐해먹장"], journal: ["clip", "기록"] };
// 아이콘 아래 작은 이름. 무엇을 가리키는지 바로 알 수 있게
const TAB_NAME = { home: "식단", shop: "장보기", recipes: "레시피", trend: "요즘", journal: "기록" };
function go(n, a, replace) {
  way = n === "building" ? "" : TABS.includes(n) && (now.n === "building" || TABS.includes(now.n)) ? "in-tab" : "in-push";
  // 레시피를 열 때 보던 자리를 적어 두고, 뒤로 오면 그 자리로 돌아간다.
  if (n === "recipe" && !replace) { seen = null; history.replaceState({ ...now, y: app.scrollTop }, ""); }
  now = { n, a }; closeSheet(); toastBox.hidden = true;
  history[replace || (TABS.includes(n) && TABS.includes(history.state && history.state.n)) ? "replaceState" : "pushState"](now, "");
  render();
}
// 레시피 화면의 좌우 단추. 기록을 쌓지 않아 뒤로 한 번이면 목록으로 간다.
// 레시피 탭에서는 보던 목록 순서, 이번 식단에서는 끼니 순서다. 같은 메뉴가 두 번 있을 수 있어 끼니는 자리 번호로 센다.
let seen = null;
function beside(a, by) {
  if (a.at != null) { const m = result && result.menu[a.at + by]; return m ? { ...a, id: m.recipe_id, at: a.at + by } : null; }
  const id = a.list && a.list[a.list.indexOf(a.id) + by]; return id ? { ...a, id } : null;
}
function step(a, by) {
  const to = beside(a, by); if (!to) return;
  seen = to; now = { n: "recipe", a: to }; way = by < 0 ? "in-back" : "in-push"; toastBox.hidden = true; history.replaceState(now, ""); render();
  const b = $(by < 0 ? "#prev-recipe" : "#next-recipe"); if (!b.disabled) b.focus({ preventScroll: true });
}
// 좌우로 넘겨 보다가 돌아왔는데 마지막에 본 메뉴가 화면 밖이면 그 메뉴를 보인다.
function showSeen() {
  if (!seen || !["recipes", "home", "plan"].includes(now.n)) return; const card = seen.at == null ? app.querySelector(`[data-card="${seen.id}"]`) : app.querySelector(`[data-slot="${seen.at}"], .dish:has([data-more="${seen.at}"])`); seen = null; if (!card) return;
  const c = card.getBoundingClientRect(), a = app.getBoundingClientRect(), low = tabs.hidden ? a.bottom : tabs.getBoundingClientRect().top;
  if (c.top < a.top || c.bottom > low) card.scrollIntoView({ block: "center", behavior: "instant" });
}
window.addEventListener("popstate", (e) => {
  if (!sheet.hidden) { closeSheet(); history.pushState(now, ""); return; }
  now = e.state || { n: "welcome" }; way = "in-back";
  if (!result && !["welcome", "ask", "usual", "settings"].includes(now.n) && !(picks && ["pick", "recipe", "cook"].includes(now.n))) { now = { n: "welcome" }; history.replaceState(now, ""); }
  if (now.n === "building") { now = { n: "ask", a: asking().at(-1) }; history.replaceState(now, ""); }
  render(); showSeen();
});
function render(keep) {
  // 첫 화면에서 새로 고르다가 그만두고 돌아오면, 보던 식단의 조건을 되살린다.
  // 추천 화면과 거기서 연 레시피는 방금 답한 조건(draft)을 쓴다. 안 그러면 새로 고른 알레르기가 버려진다.
  if (draft && (now.n === "pick" || (now.n === "recipe" && now.a.pick))) S = draft;
  else if (planned && !["welcome", "ask", "usual", "fix"].includes(now.n)) S = planned;
  // 질문·레시피·요리 화면은 안쪽 칸(.scroll)이 따로 스크롤되므로 그 자리도 기억한다.
  const y = app.scrollTop, inner = app.querySelector(".scroll")?.scrollTop || 0, from = app.querySelector(".progress i")?.style.width, how = keep === true ? "" : way; way = ""; $("#cheer")?.remove();
  if (leaveView) { leaveView(); leaveView = null; }
  const v = VIEWS[now.n](now.a);
  app.className = [v.cls, how].filter(Boolean).join(" "); $("#phone").classList.toggle("hello", now.n === "welcome"); app.replaceChildren(...[v.body].flat(9).filter(Boolean));
  const tab = TABS.includes(now.n); tabs.hidden = !tab; if (tab) drawTabs();
  app.scrollTop = keep === true ? y : how === "in-back" && now.y || 0; if (keep === true && inner) { const box = app.querySelector(".scroll"); if (box) box.scrollTop = inner; } if (keep !== true) app.focus({ preventScroll: true });
  const line = app.querySelector(".progress i"); if (how && from && line && !calm()) line.animate([{ width: from }, { width: line.style.width }], { duration: 300, easing: EASE });
  if (how && how !== "in-back") app.querySelectorAll("[data-up]").forEach(countUp);
}
const again = () => render(true);
// 단추는 한 번만 만들고, 노란 동그라미가 고른 자리로 미끄러진다.
function drawTabs() {
  if (!tabs.childElementCount) tabs.append(h("i", { class: "tab-dot", "aria-hidden": "true" }), ...TABS.map((n) => { const [i, label] = TAB[n], b = act("tab-" + n, "tab", () => go(n), icon(i), h("small", { class: "tab-name", "aria-hidden": "true" }, TAB_NAME[n])); b.setAttribute("aria-label", label); b.title = label; return b; }));
  tabs.style.setProperty("--at", TABS.indexOf(now.n));
  for (const b of tabs.querySelectorAll(".tab")) if (b.id === "tab-" + now.n) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
}
let sheetFrom = null;
function openSheet(title, ...kids) {
  sheetFrom = document.activeElement; toastBox.hidden = true;
  sheet.replaceChildren(h("div", { class: "sheet-back", onclick: closeSheet }), h("section", { class: "sheet-box", role: "dialog", "aria-modal": "true", "aria-label": title }, h("div", { class: "sheet-head" }, h("h2", {}, title), h("button", { type: "button", class: "round", "aria-label": "닫기", onclick: closeSheet }, icon("close"))), ...kids));
  sheet.hidden = false; app.inert = true; tabs.inert = true; sheet.querySelector(".round").focus({ preventScroll: true });
}
// 창은 바로 닫고, 내려가는 모습만 껍데기로 잠깐 남긴다.
function sheetGone() {
  const y = sheet.querySelector(".sheet-box").scrollTop, g = h("div", { class: "sheet-gone", "aria-hidden": "true" }, [...sheet.childNodes]), end = () => g.remove();
  g.inert = true; g.querySelectorAll("[id]").forEach((e) => e.removeAttribute("id")); sheet.after(g); g.querySelector(".sheet-box").scrollTop = y;
  g.querySelector(".sheet-box").addEventListener("animationend", end); setTimeout(end, 400);
}
function closeSheet() { if (sheet.hidden) return; if (!calm()) sheetGone(); sheet.hidden = true; sheet.replaceChildren(); app.inert = false; tabs.inert = false; if (sheetFrom && sheetFrom.isConnected) sheetFrom.focus(); }
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeSheet(); });

/* ---------- 저장한 설정: 거의 안 바뀌는 답만 이 기기에 둔다. 사용자가 고를 때만 저장한다 ---------- */
const KEEP = "mwohae-setup", USUAL = [9, 8, 0, 5, 6], WEEK = [1, 2, 3, 7, AGE, 4];
const KEPT = ["adults", "kids", "tools", "maxMinutes", "diet", "allergies", "noAllergy", "allergyText", "dislikes", "base", "days", "meals", "budget"];
// 양념은 없는 것을 적어 둔다. 나중에 양념 목록이 늘어도 새 양념은 처음처럼 켜져 있다.
function saveSetup() {
  const o = { v: 1, noPantry: D.seasonings.map((s) => s.seasoning_id).filter((id) => !S.pantry.includes(id)) }; KEPT.forEach((k) => { o[k] = S[k]; });
  try { localStorage.setItem(KEEP, JSON.stringify(o)); return true; } catch { return false; }
}
// 전에 '싫어하는 재료'로 저장한 것 가운데 알레르기 목록과 겹치는 것은 양념까지 거르는 알레르기 쪽으로 옮긴다.
const MOVED = { "달걀": "달걀", "돼지고기": "돼지고기", "닭고기": "닭고기", "소고기": "소고기", "새우": "갑각류", "오징어·낙지": "오징어", "조개·홍합": "조개류" };
function moveOld(o) {
  const old = o.dislikes.filter((n) => MOVED[n]); o.allergies = [...new Set([...o.allergies, ...old.map((n) => MOVED[n])])]; o.dislikes = o.dislikes.filter((n) => !MOVED[n]);
  if (o.allergies.length || o.dislikes.length) o.noAllergy = false;
}
// 하나라도 지금 앱과 맞지 않으면 통째로 쓰지 않는다. 알레르기가 조용히 빠지는 일을 막는다.
function savedSetup() {
  const was = S;
  try {
    const o = JSON.parse(localStorage.getItem(KEEP)); if (!o || o.v !== 1) return null; moveOld(o);
    const s = blank(), int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, some = (l, all) => Array.isArray(l) && l.every((v) => all.includes(v));
    const good = int(o.adults, 1, 4) && int(o.kids, 0, 4) && int(o.budget, 5000, 150000) && o.base > 0 && [20, 30, 999].includes(o.maxMinutes) && ["", "채식", "돼지고기 제외", "해산물"].includes(o.diet) && typeof o.allergyText === "string"
      && some(o.allergies, Planner.ALLERGENS) && some(o.dislikes, DISLIKE.map((d) => d.name)) && some(o.tools, TOOL.map((t) => t[0])) && some(o.days, [0, 1, 2, 3, 4, 5, 6]) && some(o.meals, [0, 1, 2, 3, 4]) && Array.isArray(o.noPantry);
    if (!good) return null;
    KEPT.forEach((k) => { s[k] = o[k]; }); s.pantry = s.pantry.filter((id) => !o.noPantry.includes(id)); s.meals = s.meals.filter((m) => m < TIMES.length); s.short = true; s.budget = Math.round(s.budget / 5000) * 5000; // 예산은 5,000원 단위로 맞춘다. 전에 저장한 야식과 디저트는 버린다
   
    S = s; return USUAL.every((i) => ASK[i].ok()) ? s : null;
  } catch { return null; } finally { S = was; }
}
const KEEP_FAIL = "이 기기에 저장하지 못했습니다. 브라우저 설정을 확인하세요.";
function viewUsual() {
  const s = savedSetup(); if (!s) return viewWelcome();
  const off = D.seasonings.filter((x) => !s.pantry.includes(x.seasoning_id)).map((x) => x.name), few = (l) => l.length > 4 ? `${l.slice(0, 4).join(", ")} 외 ${l.length - 4}개` : l.join(", ");
  const text = { 9: ["못 먹는 것", [...s.allergies, ...s.dislikes, s.allergyText.trim()].filter(Boolean).join(", ") || "없음"], 8: ["식단", { "": "가리는 것 없음", "해산물": "해산물까지" }[s.diet] || s.diet], 0: ["먹는 사람", `어른 ${s.adults}명${s.kids ? `, 아이 ${s.kids}명` : ""}`], 5: ["부엌", `${s.tools.join(", ")} · ${s.maxMinutes === 999 ? "시간 상관없음" : `${s.maxMinutes}분 이내`}`], 6: ["양념", off.length === D.seasonings.length ? "하나도 없어요" : off.length ? `없는 것: ${few(off)}` : "다 있어요"] };
  const wipe = () => openSheet("저장한 설정을 지울까요?", h("p", {}, "다음에는 질문을 처음부터 고릅니다."), act("wipe-ok", "primary", () => { try { localStorage.removeItem(KEEP); } catch {} go("welcome", null, true); toast("저장한 설정을 지웠습니다."); }, "지우기"));
  return { cls: "ask", body: [
    h("header", { class: "bar" }, h("button", { type: "button", class: "round", "aria-label": "뒤로", onclick: () => history.back() }, icon("back")), h("b", {}, "저장한 설정")),
    h("div", { class: "scroll", id: "usual" }, h("div", { class: "qhead" }, h("h1", {}, "그대로 쓸까요?"), scrap("ssalnyang-3")), h("p", { class: "hint" }, "바뀐 것이 있으면 눌러서 고치세요."),
      USUAL.map((i) => { const b = act("usual-" + i, "menu", () => { S = savedSetup(); go("fix", i); }, h("span", { class: "grow" }, h("small", {}, text[i][0]), h("b", {}, text[i][1])), icon("next")); b.setAttribute("aria-label", `${text[i][0]}: ${text[i][1]}. 고치기`); return b; }), safety(), act("wipe", "text", wipe, "저장한 설정 지우기")),
    h("footer", { class: "foot" }, act("use", "primary", () => { S = savedSetup(); go("ask", WEEK[0]); }, "이대로 식단 짜기"), h("p", { class: "center hint why" }, `질문 ${weekly(s).length}개만 더 고르면 됩니다`))] };
}

/* ---------- 1. 질문 ---------- */
const mark = () => h("span", { class: "check" }, icon("check"));
// 여럿 가운데 고르는 칸. on이면 진한 초록으로 바뀐다.
const pick = (cls, on, fn, ...kids) => { const b = btn("pick " + cls, () => { const at = [...app.querySelectorAll(".pick")].indexOf(b); fn(); again(); pop(app.querySelectorAll(".pick")[at]); }, ...kids); b.setAttribute("aria-pressed", String(!!on)); return b; };
function stepper(label, note, key, min, max, big) {
  const v = S[key], b = (d, i, name) => { const x = h("button", { type: "button", class: "round" + (d > 0 ? " dark" : ""), "aria-label": `${label} ${name}`, disabled: v + d < min || v + d > max, onclick: () => { S[key] = v + d; again(); const again2 = app.querySelector(`[aria-label="${label} ${name}"]`); if (again2 && !again2.disabled) again2.focus(); } }, icon(i)); return x; };
  return h("div", { class: "stepper" + (big ? " big" : "") }, h("div", { class: "grow" }, h("b", {}, label), note && h("small", {}, note)), b(-1, "minus", "줄이기"), h("output", { "aria-label": `${label} 수` }, v), b(1, "plus", "늘리기"));
}
const EMO = { "달걀": "🥚", "우유": "🥛", "밀": "🌾", "대두": "🫘", "땅콩": "🥜", "견과류": "🌰", "갑각류": "🦐", "생선": "🐟", "조개류": "🦪", "참깨": "🥯", "소고기": "🐄", "돼지고기": "🐖", "닭고기": "🐔", "오징어": "🦑", "토마토": "🍅", "메밀": "🍜", "복숭아": "🍑", "아황산류": "🍷" };
// 알레르기 목록에 없는 못 먹는 재료. 겹치는 것(달걀, 고기, 새우, 오징어, 조개)은 알레르기 쪽에서만 고른다.
const DISLIKE = [["oyster_m", "enoki", "button_m", "king_oyster", "shiitake"], ["onion"], ["leek", "scallion"], ["zucchini"], ["cabbage", "napa", "big_napa", "eolgari"], ["potato"], ["sprout"], ["tofu"], ["mackerel"], ["eggplant"], ["kimchi"]].map((ids, i) => ({ ids, name: ["버섯", "양파", "대파", "애호박", "배추·양배추", "감자", "콩나물", "두부", "고등어", "가지", "김치"][i] }));
const ALSO = { "갑각류": "새우, 게", "조개류": "홍합, 굴", "오징어": "낙지도" };
const TOOL = [["전자레인지", 7, 10, 38, 26], ["프라이팬", 12, 50, 34, 19], ["냄비", 56, 41, 34, 28], ["찜기", 54, 11, 23, 23], ["믹서", 79, 7, 17, 27], ["에어프라이어", 37, 73, 26, 23], ["오븐", 69, 73, 26, 23]];

// 고른 맛. 앞의 셋은 레시피 값으로 나누고, 특별한 날은 팀이 고른 목록(extra.json)을 쓴다.
const THEME = [["자극적인 맛", "🌶️", "매콤한 메뉴", (r) => r.taste === "매콤"], ["따뜻한 집밥", "🍲", "국, 찌개, 찜", (r) => (r.style === "국물" || r.style === "찜") && !r.name.includes("냉국")], ["간편하게", "⏱️", "15분 이내", (r) => r.minutes <= 15], ["특별한 날", "🎉", "손이 더 가는 요리", (r, x) => x.special.includes(r.recipe_id)]];
const themed = (t) => menus().filter((r) => r.themes.includes(t));

// 집에 있는 것. 양념은 다 있다고 켜 두고 없는 것을 끄게 하고, 냉장고 재료는 있는 것만 켜게 한다.
const SEASON = [["장류", ["soy", "doenjang", "gochujang"]], ["기본 양념", ["rice", "salt", "sugar", "chili", "pepper", "sesame_seed", "vinegar", "rice_wine", "syrup"]], ["기름", ["oil", "sesame", "perilla_oil", "olive_oil", "butter"]], ["소스", ["ketchup", "mayo", "fish_sauce", "oyster_sauce"]], ["가루", ["flour", "starch", "fry_mix"]]];
// 집에 있는 재료 질문에 바로 보이는 것. 자취생 집에 흔한 것으로 팀이 고른 초안이다. 나머지는 이름으로 찾는다.
const HOME = [["냉장고", ["egg", "kimchi", "tofu", "onion", "leek", "potato"]], ["냉동·가공식품", ["ramen", "somen", "bread", "mandu", "nugget", "spam", "vienna", "tuna", "fishcake"]]], QUICK = HOME.flatMap((x) => x[1]);
// 같은 뜻으로 섞어 쓰는 말을 하나로 맞춘다. 찾는 말과 자료 양쪽에 똑같이 쓴다. 띄어쓰기와 치는 중인 낱자(ㄱ, ㅏ)는 무시한다.
const SAME = [["계란", "달걀"], ["쇠고기", "소고기"], ["스파게티", "파스타"], ["브로컬리", "브로콜리"], ["오뎅", "어묵"], ["만두국", "만둣국"], ["찌게", "찌개"], ["떡볶기", "떡볶이"]];
const plain = (t) => SAME.reduce((s, [a, b]) => s.replaceAll(a, b), t.normalize("NFC").toLowerCase().replace(/[\sㄱ-ㅎㅏ-ㅣ]/g, ""));
const findFood = (q) => { const w = plain(q); return w ? D.ingredients.filter((i) => plain(i.name).includes(w) || i.kind === w).map((i) => i.ingredient_id) : []; };
// 목록에 적지 않은 재료도 마지막 칸에 모두 나오게 한다.
const shelves = (list, all, last) => { const put = new Set(list.flatMap((x) => x[1])), rest = all.filter((id) => !put.has(id)); return [...list.map(([n, ids]) => [n, ids.filter((id) => all.includes(id))]), ...(rest.length ? [[last, rest]] : [])]; };
// 누를 때 화면을 다시 그리지 않아, 펼친 칸과 보던 자리가 그대로 남는다.
const stock = (key, ids, name, after = () => {}) => h("div", { class: "pills" }, ids.map((id) => { const b = btn("pill", () => { S[key] = toggle(S[key], id); b.setAttribute("aria-pressed", String(S[key].includes(id))); pop(b); after(id); }, name(id)); b.dataset[key] = id; b.setAttribute("aria-pressed", String(S[key].includes(id))); return b; }));

const ASK = [
  { q: "누가 먹나요?", ok: () => true, body: () => [
    h("div", { class: "card who" }, h("strong", {}, S.adults + S.kids), h("span", {}, "명"), h("div", { class: "faces" }, Array.from({ length: S.adults + S.kids }, (_, i) => h("i", { class: i < S.adults ? "" : "kid" }, icon("person"))))),
    h("div", { class: "card list" }, stepper("어른", "", "adults", 1, 4), stepper("아이", "", "kids", 0, 4)), S.kids > 0 && about("[가정] 아이는 어른 양의 절반으로 계산합니다.")] },
  { q: "무슨 요일에 해 먹나요?", ok: () => S.days.length, no: "하루 이상 고르세요", body: () => {
    const set = [["평일", [0, 1, 2, 3, 4]], ["매일", [0, 1, 2, 3, 4, 5, 6]], ["주말", [5, 6]]];
    return [h("div", { class: "pills" }, set.map(([n, d]) => pick("pill", String(S.days) === String(d), () => { S.days = d.slice(); }, n))),
      h("div", { class: "days" }, DAYS.map((d, i) => { const b = pick("day", S.days.includes(i), () => { S.days = toggle(S.days, i).sort(); }, h("b", {}, d), mark()); b.setAttribute("aria-label", d + "요일"); return b; }))]; } },
  { q: "언제 먹을까요?", ok: () => S.meals.some((m) => m !== SWEET), no: () => S.meals.length ? "디저트와 함께 먹을 끼니도 고르세요" : "하나 이상 고르세요", body: () => [
    TIMES.map((t, i) => pick("meal", S.meals.includes(i), () => { S.meals = toggle(S.meals, i).sort(); }, plate(recipe(["R10", "R04", "R01"][i]) || D.recipes[i]), h("span", { class: "grow" }, h("b", {}, t)), mark())),
    S.meals.length > 0 && h("p", { class: "center hint" }, `한 주에 ${askText()}`)] },
  { q: "오늘 당기는 맛은?", ok: () => S.noTheme || S.themes.length, no: "하나 이상 고르세요. 없으면 '아무거나 좋아요'를 누르세요", body: () => [
    h("div", { class: "grid2" }, THEME.map(([t, e]) => pick("tile", S.themes.includes(t), () => { S.themes = toggle(S.themes, t); S.noTheme = false; }, h("span", { class: "emo", "aria-hidden": "true" }, e), mark(), h("b", {}, t))),
      pick("tile", S.noTheme, () => { S.noTheme = !S.noTheme; if (S.noTheme) S.themes = []; }, h("span", { class: "emo", "aria-hidden": "true" }, "😋"), mark(), h("b", {}, "아무거나 좋아요"))),
    about("고른 맛을 먼저 넣고, 모자라면 다른 메뉴로 채웁니다.", S.meals.includes(SWEET) && "디저트에는 이 맛을 적용하지 않습니다.")] },
  { q: "장보기 예산은 얼마인가요?", ok: () => true, body: () => {
    let timer = 0; const each = h("b", {}), fit = h("b", { id: "budget-fit" }), more = h("p", { class: "center hint", id: "budget-more" }), amount = h("strong", { id: "budget-now" });
    const draw = () => { amount.textContent = won(S.budget); each.textContent = won(S.budget / mealCount() / people()); };
    // 앞에서 고른 조건으로 실제 식단을 짜 보고 말한다. 다 채워도 같은 메뉴가 겹치면 충분하다고 하지 않는다.
    const test = () => { clearTimeout(timer); const { r, asked, lost } = trial(), again = new Set(r.menu).size < r.menu.length, poor = r.short || lost.some((t) => t.startsWith("예산이"));
      const none = !r.menu.length && !r.poolSize; fit.textContent = none ? "맞는 메뉴가 없습니다" : poor ? "조금 모자랍니다" : again ? "같은 메뉴가 겹칩니다" : "충분합니다"; fit.className = none || poor || again ? "warn" : "";
      more.textContent = [...(none ? ["예산을 늘려도 짤 수 없습니다. 앞에서 고른 조건을 바꿔 보세요."] : lost), !none && !poor && again && r.poolSize < asked && `조건에 맞는 메뉴가 ${r.poolSize}개라 예산을 늘려도 겹칩니다.`].filter(Boolean).join(" "); };
    // 막대를 끄는 동안에도 잠깐 멈추면 다시 계산한다.
    const soon = () => { clearTimeout(timer); timer = setTimeout(() => { if (fit.isConnected) test(); }, 200); };
    draw(); test();
    return [h("div", { class: "card money" }, h("div", { class: "notes", "aria-hidden": "true" }, h("i", {}, "천원"), h("i", {}, "오천원"), h("i", {}, "만원")), amount, h("span", {}, `${askText()} 장보기`),
      h("input", { id: "budget", type: "range", min: 5000, max: 150000, step: 5000, value: S.budget, "aria-label": "장보기 예산", oninput: (e) => { S.budget = +e.target.value; draw(); soon(); }, onchange: test }), h("div", { class: "ends" }, h("small", {}, won(5000)), h("small", {}, won(150000)))),
      h("div", { class: "two" }, h("p", { class: "card" }, each, h("small", {}, S.meals.includes(SWEET) ? "한 사람 한 번" : "한 사람 한 끼")), h("p", { class: "card" }, fit, h("small", {}, who()))), more,
      about("앞에서 고른 조건으로 식단을 짜 보고 알려 드립니다.", "조사값으로 계산하며, 고른 금액을 넘기지 않습니다. 쌀과 양념은 집에 있다고 보고 뺐습니다.")]; } },
  { q: "부엌에 무엇이 있나요?", ok: () => S.tools.length, no: "하나 이상 고르세요", body: () => [
    h("div", { class: "kitchen" }, kitchen(), TOOL.map(([t, x, y, w, k]) => { const b = pick("tool", S.tools.includes(t), () => { S.tools = toggle(S.tools, t); }, h("span", {}, icon("check"), t)); b.style.cssText = `left:${x}%;top:${y}%;width:${w}%;height:${k}%`; return b; })),
    h("p", { class: "lbl" }, "요리 시간은 얼마나 되나요?"), h("div", { class: "pills", id: "minutes" }, [[20, "20분 이내"], [30, "30분 이내"], [999, "상관없음"]].map(([v, l]) => pick("pill", S.maxMinutes === v, () => { S.maxMinutes = v; }, l))),
    S.maxMinutes <= 30 && S.themes.includes("특별한 날") && h("p", { class: "hint", id: "slow-note" }, `특별한 날 메뉴 중 ${themed("특별한 날").filter((r) => r.minutes > 30).length}개는 30분이 넘습니다.`)] },
  { q: "집에 어떤 양념이 있나요?", ok: () => true, body: () => { const all = D.seasonings.map((s) => s.seasoning_id);
    const yes = pick("pill", false, () => { S.pantry = all; }, "다 있어요"), no = pick("pill", false, () => { S.pantry = []; }, "하나도 없어요"), light = () => { yes.setAttribute("aria-pressed", String(S.pantry.length === all.length)); no.setAttribute("aria-pressed", String(!S.pantry.length)); }; light(); return [
    h("p", { class: "hint" }, "없는 것은 눌러서 끄세요."),
    h("div", { class: "pills" }, yes, no),
    shelves(SEASON, all, "그 밖에").map(([n, ids]) => [h("p", { class: "lbl" }, n), stock("pantry", ids, (id) => D.seasonings.find((s) => s.seasoning_id === id).name, light)]),
    about("끈 양념이 들어가는 메뉴는 빠집니다. 양념값은 장보기 금액에 들어 있지 않습니다.")]; } },
  { q: "집에 어떤 재료가 있나요?", ok: () => true, body: () => {
    const name = (id) => food(id).name, quick = h("div", {}), found = h("div", { id: "found", "aria-live": "polite" });
    const none = btn("pick row", () => { S.have = []; field.value = ""; draw(); }, h("b", { class: "grow" }, "없어요, 다 살게요"), mark()); none.id = "have-none";
    const field = h("input", { id: "find", class: "field", type: "search", maxlength: 20, autocomplete: "off", placeholder: "예: 당근", oninput: () => draw() });
    // 검색칸은 그대로 두고 단추만 다시 그린다. 찾아서 고른 것은 검색어를 지워도 남는다.
    const draw = (id) => {
      const q = field.value.trim(), hits = q ? findFood(q) : [], more = [...new Set([...S.have.filter((x) => !QUICK.includes(x)), ...hits])];
      quick.replaceChildren(...HOME.flatMap(([n, ids]) => [h("p", { class: "lbl" }, n), stock("have", ids, name, draw)])); none.setAttribute("aria-pressed", String(!S.have.length));
      found.replaceChildren(...[more.length > 0 && stock("have", more, name, draw), q && !hits.length && h("p", { class: "hint" }, `'${q}'${josa(q, "은", "는").slice(q.length)} 재료표에 없습니다. 넘어가도 됩니다.`)].filter(Boolean));
      const same = id && app.querySelector(`[data-have="${id}"]`); if (same) same.focus({ preventScroll: true });
    };
    draw(); return [none, quick, h("label", { for: "find", class: "lbl" }, "다른 재료 찾기"), field, found,
      about("고른 재료를 쓰는 메뉴를 먼저 고릅니다. 넉넉히 있다고 보고 장보기에서 뺍니다.", "나머지는 식단을 짠 뒤 장보기 화면에서 뺄 수 있습니다.")]; } },
  { q: "가려 먹는 것이 있나요?", ok: () => S.diet !== null, no: "하나를 고르세요", body: () => [
    h("div", { class: "grid2" }, [["", "🍽️", "없어요"], ["채식", "🥕", "채식"], ["돼지고기 제외", "🐖", "돼지고기 제외"], ["해산물", "🐟", "해산물까지"]].map(([v, e, n]) => pick("tile", S.diet === v, () => { S.diet = v; }, h("span", { class: "emo", "aria-hidden": "true" }, e), mark(), h("b", {}, n)))),
    about("채식은 고기, 생선, 달걀을 뺍니다. 해산물까지는 고기만 뺍니다.")] },
  { q: "못 먹는 것이 있나요?", ok: () => S.noAllergy || S.allergies.length || S.dislikes.length || S.allergyText.trim(), no: "하나 이상 고르세요. 없으면 '다 잘 먹어요'를 누르세요", body: () => [
    pick("row", S.noAllergy, () => { S.noAllergy = !S.noAllergy; if (S.noAllergy) { S.allergies = []; S.dislikes = []; S.allergyText = ""; } }, h("b", { class: "grow" }, "다 잘 먹어요"), mark()), h("p", { class: "or" }, "알레르기가 있으면 꼭 고르세요. 싫어하는 것도 뺄 수 있어요"),
    h("div", { class: "grid3" }, Planner.ALLERGENS.map((a) => pick("small", S.allergies.includes(a), () => { S.allergies = toggle(S.allergies, a); S.noAllergy = false; }, h("span", { "aria-hidden": "true" }, EMO[a]), h("b", {}, a), ALSO[a] && h("small", {}, ALSO[a])))),
    h("p", { class: "lbl" }, "이런 재료도 뺄 수 있어요"), h("div", { class: "grid3" }, DISLIKE.map((d) => pick("small", S.dislikes.includes(d.name), () => { S.dislikes = toggle(S.dislikes, d.name); S.noAllergy = false; }, ing(d.ids[0]), h("b", {}, d.name)))),
    h("label", { for: "allergyText", class: "lbl" }, "목록에 없으면 직접 쓰세요"), h("input", { id: "allergyText", class: "field", maxlength: 60, value: S.allergyText, placeholder: "예: 키위", oninput: (e) => { S.allergyText = e.target.value; if (S.allergyText.trim() && S.noAllergy) { S.noAllergy = false; app.querySelector(".pick.row").setAttribute("aria-pressed", "false"); } drawNext(); } }),
    S.allergies.includes("아황산류") && h("p", { class: "card alert", role: "alert" }, "아황산류는 재료 이름만으로 걸러 내지 못합니다. 포장 표시를 확인하세요."), safety(), about("위 칸의 재료는 양념까지 살펴 뺍니다. '이런 재료도'에서 고른 것은 장 볼 재료만 빼고, 양념 속에 든 것은 거르지 못합니다.", "추천은 안전을 보증하지 않습니다.", "못 먹는 것은 설정 저장을 고를 때만 이 기기에 저장합니다. 밖으로 보내지 않습니다.")] },
  // 10. 나이대: 처음 한 번만 묻는다. 고르지 않아도 넘어간다. 나중에 첫 화면 소식 카드에서 고친다.
  { q: "나이대를 알려 주세요", ok: () => true, body: () => { Stats.setProfile({ asked: true }); return ageBody(); } },
];
// 나이대와 익명 통계 고르기. 질문(10)과 첫 화면 소식 창에서 함께 쓴다.
function ageBody(redraw = again) {
  const save = () => Stats.setProfile({ age: S.age || null, share: S.share, asked: true });
  const choose = (a) => { const b = btn("pill", () => { S.age = S.age === a ? "" : a; save(); redraw(); }, a); b.setAttribute("aria-pressed", String(S.age === a)); return b; };
  const share = btn("pick row keep", () => { S.share = !S.share; if (!S.share) Stats.stopSharing(); save(); redraw(); }, h("span", { class: "grow" }, h("b", {}, "익명 통계에 보태기"), h("small", {}, "고른 메뉴, 집에 있는 재료, 한 끼 예산, 나이대를 이름 없이 보냅니다")), mark());
  share.id = "share"; share.setAttribute("aria-pressed", String(S.share));
  return [h("p", { class: "hint" }, "비슷한 나이대가 한 끼에 얼마를 쓰는지 알려 드려요. 말하고 싶지 않으면 고르지 않고 넘어가세요."), h("div", { class: "pills", id: "ages" }, Stats.AGES.map(choose)), share,
    about("나이대는 5명 넘게 모인 나이대의 평균만 보여 줄 때 씁니다.", "알레르기, 못 먹는 것, 이름, 위치는 보내지 않습니다.", "보태기는 처음에 꺼져 있습니다. 끄면 이 기기의 익명 번호도 지우고, 이미 보낸 기록은 31일 뒤 지워집니다.")];
}
// 당기는 맛(3)은 끼니가 딱 하나일 때만 묻는다. 디저트는 끼니로 세지 않는다.
const oneMeal = (s = S) => s.days.length * s.meals.filter((m) => m !== SWEET).length === 1, tasteOk = (s = S) => (i) => (i !== 3 || oneMeal(s)) && (i !== AGE || s.askAge), weekly = (s = S) => WEEK.filter(tasteOk(s));
const dropTaste = () => { if (!oneMeal()) { S.themes = []; S.noTheme = true; } };
// 묻는 순서. 예산(4)은 다른 답을 모두 알아야 충분한지 말할 수 있어 맨 끝에 묻는다.
const ORDER = [...ASK.keys()].filter((i) => i !== 4).concat(4);
// 질문마다 옆에 붙는 마스코트. ASK와 순서가 같다.
const BUDDY = ["ssalnyang-1", "pyogo-2", "ssalnyang-6", "ssalnyang-5", "jangjji-2", "ssalnyang-4", "ssalnyang-3", "pyogo-1", "jangjji-3", "pyogo-3", "jangjji-1"];
let drawNext = () => {};
// 저장한 설정을 불러왔으면 매주 바뀌는 것만 묻는다.
const asking = () => S.short ? weekly() : ORDER.filter(tasteOk()), editAll = () => { S.short = false; go("ask", 0); };
// one이면 저장한 설정에서 이 질문 하나만 고친다.
function viewAsk(i, one) {
  // 뒤로 가기로 지금은 묻지 않는 질문에 오면 끼니 질문을 보여 준다.
  if (!ASK[i]) i = 0; if (!one && i === 3 && !oneMeal()) i = 2;
  if (!one && i !== 1 && i !== 2) dropTaste();
  if (!one && !asking().includes(i)) S.short = false;
  const list = one ? [i] : asking(), at = list.indexOf(i), last = at === list.length - 1;
  const a = ASK[i], next = act("next", "primary", () => { if (one) { const done = saveSetup(); history.back(); if (!done) setTimeout(() => toast(KEEP_FAIL), 100); } else if (last) suggest(); else go("ask", list[at + 1]); }, one ? "저장" : last ? "추천 받기" : "계속"), why = h("p", { class: "center hint why" });
  drawNext = () => { const ok = !!a.ok(); next.disabled = !ok; why.textContent = ok ? "" : typeof a.no === "function" ? a.no() : a.no; }; drawNext();
  return { cls: "ask", body: [
    h("header", { class: "bar" }, h("button", { type: "button", class: "round", "aria-label": "뒤로", onclick: () => history.back() }, icon("back")), h("b", {}, "뭐해먹장"), !one && h("small", {}, `${at + 1}/${list.length}`)),
    !one && h("div", { class: "progress", role: "progressbar", "aria-label": "질문 진행", "aria-valuemin": 0, "aria-valuemax": list.length, "aria-valuenow": at + 1 }, h("i", { style: `width:${(at + 1) / list.length * 100}%` })),
    h("div", { class: "scroll" }, h("div", { class: "qhead" }, h("h1", {}, a.q), scrap(BUDDY[i])), a.body(),
      !one && last && !S.short && [pick("row keep", S.keep, () => { S.keep = !S.keep; }, h("span", { class: "grow" }, h("b", {}, savedSetup() ? "저장한 설정을 이걸로 바꾸기" : "다음에도 이 설정 쓰기"), h("small", {}, "알레르기, 부엌, 양념 등을 이 기기에만 저장합니다")), mark())]), h("footer", { class: "foot" }, next, why)] };
}
// 저장한 것이 없거나 읽지 못하면 까닭과 저장하는 법을 알려 준다.
function noSetup() {
  let broken = false; try { broken = !!localStorage.getItem(KEEP); } catch {}
  openSheet(broken ? "저장한 설정을 읽지 못했습니다" : "아직 저장한 설정이 없습니다", h("p", {}, broken ? "지금 앱과 맞지 않아 쓰지 않았습니다. 다시 골라 저장해 주세요." : "이 기기에서 한 번 저장하면 다음부터 불러올 수 있습니다."), h("p", {}, "마지막 질문에서 '다음에도 이 설정 쓰기'를 켜세요."), act("load-start", "primary", () => { S = blank(); go("ask", 0); }, "식단 짜러 가기"));
}
const gear = () => { const b = act("open-settings", "round gear", () => go("settings"), icon("gear")); b.setAttribute("aria-label", "설정"); return b; };
function viewWelcome() {
  const kept = savedSetup(), fresh = (cls, t) => act("start", cls, () => { S = blank(); go("ask", 0); }, t);
  return { cls: "welcome", body: [gear(), h("div", { class: "logo" }, h("img", { src: "./stickers/logo-cut.webp", alt: "뭐해먹장", width: 664, height: 615 })), h("div", { class: "crew" }, scrap("jangjji-1"), scrap("ssalnyang-main"), scrap("pyogo-1")), h("h1", {}, "이번 주 뭐 해 먹지?"), h("p", { class: "lead" }, "예산만 정하면 식단을 짜고, 배달보다 얼마나 아끼는지 보여 드립니다."),
    // 세 단추는 크기가 같고, 먼저 누를 만한 것 하나만 노랗다. 예시만 작게 둔다.
    h("footer", { class: "foot" }, result && result.menu.length > 0 && act("resume", "ghost", () => go("home"), "보던 식단으로 돌아가기"), fresh(kept ? "ghost" : "primary", "식단 짜러 가기"), act("load", kept ? "primary" : "ghost", kept ? () => go("usual") : noSetup, "설정 불러오기"), act("demo", "text", demo, "예시로 보기"))] };
}
// '요즘' 탭과 가계부 또래 비교: 분석 에이전트(jiwon)가 하루 한 번 익명 기록으로 만든 결과. 받지 못했거나 없으면 보이지 않는다.
let newsCache = null, newsWait = null;
const loadNews = () => newsWait || (newsWait = Stats.insights().then((d) => (newsCache = d || { messages: [] })));
const myAge = () => Stats.profile().age;
// 예산 문장은 내 나이대 것만 보인다.
const myNews = () => ((newsCache && newsCache.messages) || []).filter((m) => m.kind !== "budget" || (m.group && m.group.age === myAge()));
const newsSay = (kind) => myNews().find((m) => m.kind === kind);
function openAge() {
  Object.assign(S, ageNow()); const box = h("div", {}), set = () => { box.replaceChildren(...ageBody(set)); if (now.n === "trend" || now.n === "journal") render(true); };
  box.replaceChildren(...ageBody(set)); openSheet("나이대와 통계 보태기", box);
}
function viewTrend() {
  if (!newsCache) loadNews().then(() => { if (now.n === "trend") render(true); });
  const box=(c,...kids)=>h("div",{class:c},...kids);
  const top=box("mast",box("issue","★  뭐해먹장 편집부",h("b",{},newsCache?.day?.replaceAll("-",".") || "KITCHEN CLUB")),
    h("h1",{},h("em",{},"요즘")," 뭐해먹장",h("i",{},"!")),
    box("pals",scrap("jangjji-main"),scrap("ssalnyang-main"),scrap("pyogo-main")));
  const lead=(who,k,title,sub)=>box("lead",scrap(who),box("copy",h("b",{},k),h("h2",{},title),h("small",{},sub.filter(Boolean).join(" · "))));
  const set = act("trend-age", "ghost wide", openAge, "나이대·통계 보태기 설정"), d = newsCache && newsCache.data;
  const wrap = (...kids) => ({ cls: "trend", body: [top, ...kids] });
  if (!newsCache) return wrap(h("p", { class: "center hint" }, "소식을 불러오는 중입니다."));
  if (!d) return wrap(h("div", { class: "card", id: "trend-empty" }, h("b", {}, "아직 모인 소식이 없어요"), h("small", {}, "익명 통계에 보태 주시면 하루 한 번 모아서 보여 드려요.")), set);
  const age = myAge(), mine = d.budgets.find((b) => b.age === age), max = Math.max(...d.budgets.map((b) => b.avg), 1), [, mm, dd] = newsCache.day.split("-");
  const said = (kind) => { const m = newsSay(kind); return m && m.ai && h("p", { class: "said" }, m.text); }; // 정해 둔 문장은 제목과 같은 말이라 AI가 다듬었을 때만
  const tile = (r, i, note) => h("button", { type: "button", class: `tilecard ${tone(i + 2)}`, "data-card": r.recipe_id, onclick: () => go("recipe", { id: r.recipe_id }) }, h("span", { class: "line" }, plate(r)), h("span", { class: "line" }, h("span", { class: "grow" }, h("b", {}, r.name), note && h("small", {}, note))));
  const liked = d.likes.map((x) => [recipe(x.id), x.n]).filter(([r]) => r), first = d.have[0];
  const uses = first ? D.recipes.filter((r) => r.ingredients.some((g) => g.ingredient_id === first.id) && (!result || !blockedWhy(r))).sort((a, b) => a.minutes - b.minutes).slice(0, 2) : [];
  return wrap(
    d.yesterday.people > 0 && h("div", { class: "card tone sun", id: "trend-yesterday" }, h("small", {}, "어제의 식탁"), h("b", {}, newsSay("yesterday") ? newsSay("yesterday").text : `${d.yesterday.people}명이 식단을 짰어요`)),
    box("index",...[["likes","인기 메뉴",liked.length],["have","냉장고",d.have.length],["budget","한 끼 예산",1]].filter(x=>x[2]).map(([key,label])=>btn("",()=>document.getElementById("trend-"+key).scrollIntoView({behavior:calm()?"instant":"smooth"}),label))),
    liked.length > 0 && h("section", { id: "trend-likes" }, lead("ssalnyang-2","01  쌀냥의 인기 차트","하트 많이 받은 한 끼",[d.windows?.likes,"사진을 눌러 레시피 보기"]), said("likes"), h("div", { class: "grid2" }, liked.map(([r, n], i) => tile(r, i, `♥ ${n}명`)))),
    d.have.length > 0 && h("section", { id: "trend-have" }, lead("pyogo-4","02  표고의 냉장고 탐방","다들 뭘 쟁여 뒀을까?",[d.windows?.have,"냉장고 속 단골 재료"]), said("have"),
      h("div", { class: "have-top" }, d.have.map((x, i) => h("div", { class: "card line" }, h("b", { class: "rank" }, `${i + 1}`), ing(x.id), h("b", { class: "grow" }, x.name), h("small", {}, `${x.n}명`)))),
      uses.length > 0 && [h("p", { class: "lbl" }, `${ro(first.name)} 만드는 메뉴`), h("div", { class: "grid2" }, uses.map((r, i) => tile(r, i + 3, `${r.minutes}분`)))]),
    h("section", { id: "trend-budget" }, lead("jangjji-3","03  장찌의 가계부","한 끼에 얼마 써?",[d.windows?.budgets,"나이대별 평균 예산"]),
      mine ? h("div", { class: "card", id: "my-budget" }, h("small", {}, `${age} 평균`), h("strong", {}, won(mine.avg)), h("small", {}, `${mine.n}명 · ${d.windows.budgets} · 추정`))
        : age ? h("p", { class: "hint" }, `아직 ${josa(age, "은", "는")} 5명이 안 모였어요. 5명이 넘으면 보여 드려요.`) : act("pick-age", "ghost wide", openAge, "내 나이대 고르고 비교하기"),
      d.budgets.length ? d.budgets.map((b) => h("div", { class: "meter fill" + (b.age === age ? " me" : "") }, h("i", { style: `width:${b.avg / max * 100}%` }), h("span", { class: "grow" }, b.age), h("b", {}, won(b.avg)))) : h("p", { class: "hint" }, "아직 5명 넘게 모인 나이대가 없어요.")),
    h("p", { class: "hint", id: "trend-basis" }, `뭐해먹장 이용자가 익명으로 보탠 기록을 하루 한 번 셉니다(${+mm}월 ${+dd}일 분석). 사람 수는 기기 수, 예산은 평균(추정)입니다.${newsCache.source === "ai" ? " 문장은 AI(Gemini)가 다듬었습니다." : ""}`), set);
}
function demo() { S = blank(); Object.assign(S, { demo: true, days: [0, 1, 2], meals: [2], budget: 20000, tools: ["프라이팬", "전자레인지"], maxMinutes: 20, diet: "", allergies: ["달걀"], noAllergy: false }); build(); }

/* ---------- 2. 식단 짜기 ---------- */
const cond = () => {
  const off = DISLIKE.filter((d) => S.dislikes.includes(d.name)).flatMap((d) => d.ids);
  return { meals: S.slots.length, kinds: S.slots.map((s) => kindOf(s.m)), themes: S.themes, people: people(), budget: S.budget, allergies: S.allergies, allergyText: S.allergyText, diets: S.diet === "해산물" ? ["돼지고기 제외", "소고기 제외"] : S.diet ? [S.diet] : [], tools: S.tools, maxMinutes: S.maxMinutes, pantry: S.pantry, prices: S.prices, bought: S.bought, have: S.have,
    // 싫은 재료와 '닭고기'까지 빼는 해산물 식단은 품절과 같은 길로 뺀다.
    soldOut: [...new Set([...S.soldOut, ...off, ...(S.diet === "해산물" ? ["chicken"] : [])])] };
};
const book = () => ({ ...D, recipes: menus() });
// 식단을 짜고 S.slots를 채운 자리만 남긴다. keep은 그대로 둘 메뉴(자리마다 번호 또는 null)이다.
// 맞는 메뉴가 없는 자리는 빼고, 예산이 모자라면 디저트부터 뺀다.
function solve(keep = []) {
  const all = S.slots.map((s, i) => ({ s, k: kindOf(s.m), id: keep[i] || null, i })), data = book();
  const run = (list) => {
    const order = [...list.filter((x) => x.id), ...list.filter((x) => !x.id)], kinds = order.map((x) => x.k);
    const r = Planner.plan(data, { ...cond(), meals: order.length, kinds }, order.filter((x) => x.id).map((x) => x.id));
    return { r, at: order.slice(0, r.menu.length).map((x, j) => ({ ...x, m: r.menu[j] })).sort((a, b) => a.i - b.i) };
  };
  const has = (k) => data.recipes.some((r) => Planner.fits(r, k) && !Planner.blockReason(r, D, cond()));
  const can = { meal: has("meal"), night: has("night"), dessert: has("dessert") }, dry = (l) => l.filter((x) => x.k !== "dessert");
  let list = all.filter((x) => can[x.k]); if (!dry(list).length) list = [];
  let best = run(list);
  if (best.r.short && dry(list).length < list.length) { const b = run(dry(list)); if (dry(b.at).length > dry(best.at).length || !b.r.short) best = b; }
  const lost = all.filter((x) => !best.at.some((y) => y.i === x.i));
  S.dropped = [...S.dropped, ...["night", "dessert"].filter((k) => lost.some((x) => x.k === k && !can[k])).map((k) => `맞는 메뉴가 없어 ${k === "night" ? "야식을" : "디저트를"} 뺐습니다.`), ...(can.dessert && lost.some((x) => x.k === "dessert") ? [`예산이 모자라 디저트를 ${lost.filter((x) => x.k === "dessert").length}번 뺐습니다.`] : [])];
  S.slots = best.at.map((x) => x.s);
  return { result: { ...best.r, menu: best.at.map((x) => x.m) }, from: best.at.map((x) => x.i) };
}
// 종류가 같은 자리끼리만 순서를 바꾼다.
const byKind = (menu, fn) => { const out = menu.slice(); for (const k of ["meal", "night", "dessert"]) { const at = S.slots.map((s, i) => kindOf(s.m) === k ? i : -1).filter((i) => i >= 0 && i < menu.length); fn(at.map((i) => menu[i]), at).forEach((r, j) => { out[at[j]] = r; }); } return out; };
// 같은 메뉴가 두 번 이상이면 되도록 떨어진 날에 놓는다. 겹치지 않으면 순서를 바꾸지 않는다.
function spread(menu) {
  const left = menu.slice(), out = [];
  if (new Set(menu).size === menu.length) return menu;
  while (left.length) {
    const count = (r) => left.filter((x) => x === r).length, gap = (r) => { const k = out.lastIndexOf(r); return k < 0 ? 99 : out.length - k; };
    const best = left.slice().sort((a, b) => Math.min(gap(b), 4) - Math.min(gap(a), 4) || count(b) - count(a) || left.indexOf(a) - left.indexOf(b))[0];
    out.push(best); left.splice(left.indexOf(best), 1);
  }
  return out;
}
function makeSlots() {
  const t = new Date(); t.setHours(12, 0, 0, 0); const today = (t.getDay() + 6) % 7;
  S.slots = S.days.flatMap((d) => { const date = new Date(t); date.setDate(t.getDate() + (d - today + 7) % 7); return S.meals.map((m) => ({ d, m, date, off: (d - today + 7) % 7 })); }).sort((a, b) => a.off - b.off || a.m - b.m);
}
const RESET = () => ({ prices: {}, soldOut: [], bought: {}, dropped: [] });
// 지금 조건으로 한 번 짜 보기만 한다. 이미 짠 식단은 건드리지 않는다.
function trial() {
  const was = { ...S };
  try { Object.assign(S, RESET()); makeSlots(); const asked = S.slots.length, r = solve().result; return { r, asked, lost: S.dropped }; } finally { Object.assign(S, was); }
}
function build() {
  dropTaste();
  if (S.keep) { S.keep = false; if (!saveSetup()) setTimeout(() => toast(KEEP_FAIL), 100); }
  Object.assign(S, RESET(), { cooked: {}, finished: false, paid: null }); makeSlots(); S.asked = S.slots.filter((s) => s.m !== SWEET).length;
  result = solve().result; result.menu = byKind(result.menu, spread); planned = S;
  if (!S.demo && result.menu.length) Stats.plan(S.budget / mealCount() / people(), result.menu.map((r) => r.recipe_id), S.have); // 보태기를 켰을 때만 보낸다
  go("building");
}
/* ---------- 2-1. 한 끼 추천: 잘 맞는 메뉴를 하나씩 보여 준다. 점수는 순서에만 쓰고 화면에는 보이지 않는다 ---------- */
// 점수 계산은 Planner.rank. 끼니 메뉴만 본다(디저트 제외).
// 고른 맛에 맞는 메뉴를 먼저 점수순으로 보여 주고, 다 보면 나머지를 점수순으로 이어서 보여 준다.
let picks = null, pickAt = 0;
let draft = null;
function suggest() {
  if (S.keep) { S.keep = false; if (!saveSetup()) setTimeout(() => toast(KEEP_FAIL), 100); }
  const pool = D.recipes.filter((r) => Planner.fits(r, "meal"));
  const all = Planner.rank({ ...D, recipes: pool }, { ...cond(), people: people() });
  all.forEach((x) => { x.liked = x.r.themes.some((t) => S.themes.includes(t)); });
  picks = [...all.filter((x) => x.liked), ...all.filter((x) => !x.liked)]; pickAt = 0; draft = S;
  go("pick");
}
const whyRow = (label, value, note) => h("div", { class: "irow" }, h("div", { class: "grow" }, h("b", {}, label), note && h("small", {}, note)), h("b", {}, value));
function viewPick() {
  const top = h("header", { class: "bar" }, h("button", { type: "button", class: "round", "aria-label": "뒤로", onclick: () => history.back() }, icon("back")), h("b", {}, "오늘 한 끼"), picks.length > 0 && h("small", { id: "pick-at" }, `${pickAt + 1}/${picks.length}`));
  if (!picks.length) return { cls: "ask", body: [top, h("div", { class: "scroll" }, scrap("pyogo-3", "memo"), h("p", { class: "card", id: "pick-empty" }, "고른 조건에 맞는 메뉴가 없습니다. 알레르기, 부엌, 양념 답을 확인해 보세요.")), h("footer", { class: "foot" }, act("fix", "primary", editAll, "조건 고치기"))] };
  const x = picks[pickAt], r = x.r, liked = picks.filter((p) => p.liked).length;
  const own = x.own.map((id) => food(id).name), buy = x.buy;
  const nextPick = () => { if (pickAt + 1 >= picks.length) { pickAt = 0; toast("마지막 메뉴였습니다. 처음 메뉴로 돌아갑니다."); } else pickAt += 1; render(); };
  return { cls: "ask pick-view", body: [top,
    h("div", { class: "scroll" },
      h("article", { class: "card tone sun pick-card", "data-pick": r.recipe_id }, h("div", { class: "line" }, plate(r), h("div", { class: "grow" }, h("h1", { id: "pick-name" }, r.name), h("small", {}, `${r.minutes}분 · ${x.tools.join(", ")}`))),
        x.liked && h("p", { class: "pick-total" }, h("span", { class: "chipb tag" }, "고른 맛"))),
      h("section", { class: "card list", id: "pick-why" },
        whyRow("집에 있는 재료", x.need ? `${x.need}개 중 ${x.own.length}개` : "필요 없음", own.join(", ")),
        whyRow("더 사야 할 돈", won(x.extra), own.length ? "집에 있는 재료는 뺀 값이에요" : ""),
        whyRow("주방도구", `${x.tools.length}개`, x.tools.join(", "))),
      buy.length > 0 && h("div", { class: "card list" }, h("p", { class: "lbl" }, "더 살 재료"), buy.map((i) => h("div", { class: "irow" }, ing(i.id), h("b", { class: "grow" }, i.name), h("span", {}, i.pack + (i.packs > 1 ? ` × ${i.packs}` : "")), h("span", { class: "won" }, won(i.cost))))),
      unknownNote(), safety(),
      about("집에 있는 재료를 많이 쓰고, 더 사야 할 돈이 적고, 주방도구가 적게 드는 메뉴부터 보여 줍니다.", "더 사야 할 돈은 판매 단위로 사는 값이며, 집에 있다고 고른 재료와 쌀, 양념값은 빠져 있습니다.", "양념은 '집에 있어요'로 고른 것만 쓰는 메뉴를 추천합니다. 썰거나 다지는 단계가 있으면 도마를 도구로 셉니다[가정].", liked ? `고른 맛(${S.themes.join(", ")})에 맞는 메뉴 ${liked}개를 먼저 보여 줍니다.` : S.themes.length ? "고른 맛에 맞는 메뉴가 없어 모든 메뉴를 보여 줍니다." : "", `${people() === 1 ? "1인분" : `${who()} 양`} 기준입니다.`, priceSrc(buy), "추천은 안전을 보증하지 않습니다.")),
    h("footer", { class: "foot" }, act("pick-ok", "primary", () => go("recipe", { id: r.recipe_id, pick: true }), "이 메뉴로 할게요"), h("div", { class: "two" }, act("pick-next", "ghost", nextPick, icon("swap"), "다른 메뉴"), act("pick-week", "text", build, "한 주 식단 짜기")))] };
}
const unknownNote = () => { const u = Planner.unknownWords(D, S.allergyText); return u.length > 0 && h("p", { class: "card alert", role: "alert" }, `"${u.join(", ")}" 항목은 재료표에 없는 말이라 걸러 내지 못했습니다. 재료를 직접 확인하세요.`); };
const priceSrc = (items) => { const l = Planner.origins(items, D); return l.length ? `가격 출처: ${l.map((o) => `${o.origin} ${day(o.date)} (${o.names.join(", ")})`).join(", ")}. 오늘 가격과 다를 수 있습니다.` : ""; };

const lows = () => result.items.filter((i) => !i.unused && !i.changed && Planner.drop(D, i.id) > 0);
function viewBuilding() {
  const out = [...S.allergies, ...S.dislikes], low = lows();
  const steps = [`메뉴 ${menus().length}개 가운데 ${result.poolSize}개가 맞습니다`, out.length ? `${josa(out.join(", "), "을", "를")} 뺐습니다` : "못 먹는 것을 확인했습니다", `${won(S.budget)} 안에 맞췄습니다`, low.length ? `지난주보다 내린 재료 ${low.length}개를 찾았습니다` : "지난주 값과 견줬습니다", savings().saved > 0 ? `배달보다 ${won(savings().saved)} 아낍니다` : "장보기 목록을 썼습니다"];
  const ring = h("div", { class: "ring" }, h("b", {}, "0%")), rows = steps.map((s) => h("li", {}, mark(), s)), quick = calm(), all = quick ? 300 : 2600, t0 = performance.now();
  const timer = setInterval(() => { const p = Math.min(1, (performance.now() - t0) / all); ring.style.setProperty("--p", p); ring.firstChild.textContent = Math.round(p * 100) + "%"; rows.forEach((r, i) => r.classList.toggle("on", p >= (i + 1) / rows.length)); if (p === 1) { clearInterval(timer); leaveView = null; go("home", null, true); } }, 40);
  leaveView = () => clearInterval(timer);
  return { cls: "building", body: [scrap("pyogo-2"), ring, h("h1", {}, "한 주를 짜고 있습니다"), h("p", {}, `${who()}, ${askText()}`), h("ol", {}, rows)] };
}

/* ---------- 3. 홈 ---------- */
const slotDay = (s) => s.off === 0 ? "오늘" : `${DAYS[s.d]}요일`, slotName = (i) => `${slotDay(S.slots[i])} ${TIMES[S.slots[i].m]}`, md = (s) => `${s.date.getMonth() + 1}월 ${s.date.getDate()}일`;
const savings = () => Planner.savings(S.base, mains(), people(), S.finished && S.paid != null ? S.paid : result.total);
// 아낀 금액은 형광펜으로 칠해 가장 크게 보인다. 더 든 때도 똑같은 크기로 알린다.
const savedText = (v) => { const n = h("mark", { class: v < 0 ? "over" : "", "data-up": "" }, won(Math.abs(v))); return v > 0 ? [n, S.finished ? " 더 아꼈어요" : " 아껴요"] : v < 0 ? (S.finished ? ["이번에는 ", n, " 더 들었어요"] : [n, " 더 들어요"]) : ["금액이 같아요"]; };
const saveTag = (cost, i) => { if (isSweet(result.menu[i])) return null; const v = Math.round(S.base * people() - cost); return h("span", { class: "save" + (v < 0 ? " over" : ""), "data-save": v }, v < 0 ? `배달보다 ${won(-v)} 더` : `배달보다 ${won(v)} ↓`); };
// 탭 화면 제목 줄. 왼쪽 화살표는 휴대폰의 뒤로 가기와 똑같이 움직인다.
const header = (title, emo, side) => h("header", { class: "top" }, h("button", { type: "button", class: "round top-back", "aria-label": "뒤로", onclick: () => history.back() }, icon("back")), h("h1", { class: "grow" }, title, emo && h("span", { "aria-hidden": "true" }, emo)), side);
const unknown = () => result.unknown.length > 0 && h("p", { class: "card alert", role: "alert" }, `"${result.unknown.join(", ")}" 항목은 재료표에 없는 말이라 걸러 내지 못했습니다. 재료를 직접 확인하세요.`);
function empty() {
  const why = {}; result.blocked.forEach((b) => { const k = b.why.replace(/ \(.*/, ""); why[k] = (why[k] || 0) + 1; });
  return [header("맞는 식단이 없습니다"), scrap("pyogo-3", "memo"), unknown(), h("div", { class: "card", id: "empty" }, h("p", {}, result.poolSize ? `만들 수 있는 메뉴는 ${result.poolSize}개지만, 예산 ${won(S.budget)} 안에 들어오지 않습니다.` : "고른 조건이 모든 메뉴를 걸러 냈습니다."), Object.entries(why).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => h("p", { class: "hint" }, `${k}: 메뉴 ${n}개가 빠졌습니다`))), act("fix", "primary", editAll, "조건 고치기")];
}
const swapBtn = (i) => h("button", { type: "button", class: "round soft", "aria-label": `${slotName(i)} ${result.menu[i].name} 바꾸기`, "data-swap": i, onclick: () => swapMeal(i) }, icon("swap"));
// 시안의 Meal Plan. 자세한 날짜와 금액은 '전체 보기'에 있다.
const basis = () => [`아낀 금액은 배달 한 끼 ${won(S.base)} 기준이며 쌀과 양념값은 빠져 있습니다.${mains() < result.menu.length ? " 디저트는 배달 끼니로 세지 않았고, 재료값은 장보기에 들어 있습니다." : ""}`, priceNote()];
const plus = (label, fn, attrs) => h("button", { type: "button", class: "round plus", "aria-label": label, onclick: fn, ...attrs }, icon("plus"));
const nextMeal = () => result.menu.findIndex((_, i) => !S.cooked[i]);
function viewHome() {
  if (!result.menu.length) return { body: empty() };
  const sv = savings(), { costs } = Planner.mealCosts(result.menu, result.items, people()), trio = [...new Set([...result.menu, ...D.recipes])].slice(0, 3);
  return { body: [header("이번 식단", scrap("ssalnyang-6"), h("button", { type: "button", class: "round", id: "to-first", "aria-label": "첫 화면으로", onclick: () => go("welcome") }, icon("home"))), unknown(),
    h("section", { class: "banner" }, h("div", { class: "sv", "data-saved": sv.saved }, h("h2", {}, savedText(sv.saved))), act("go-shop", "primary", () => go("shop"), "장보러 가기"), scrap("jangjji-main"), h("div", { class: "trio", "aria-hidden": "true" }, trio.map((m) => plate(m)), h("i", {}, icon("cutlery")))),
    mains() < S.asked && h("p", { class: "card alert" }, `이 조건과 예산으로는 ${S.asked}끼 중 ${mains()}끼까지 됩니다.`),
    [...new Set(S.dropped)].map((t) => h("p", { class: "card alert", "data-dropped": "" }, t)),
    h("div", { class: "cap" }, h("h2", {}, [...new Set(S.slots.map((s) => s.m))].sort().map((m) => TIMES[m]).join(" · ")), act("see-all", "seeall", () => go("plan"), "전체 보기")),
    result.menu.map((m, i) => h("article", { class: `dish ${tone(i)}${S.cooked[i] ? " done" : ""}`, "data-recipe": m.recipe_id }, plate(m), heart(m), plus(`${slotName(i)} ${m.name} 더 보기`, () => mealSheet(i), { "data-more": i }),
      h("button", { type: "button", class: "name", onclick: () => go("recipe", { id: m.recipe_id, at: i }) }, h("b", {}, m.name)), h("span", { class: "time" }, icon(S.cooked[i] ? "seal" : "clock"), S.cooked[i] ? "먹었어요" : `${m.minutes}분`), saveTag(costs[i], i))),
    about((S.allergies.length > 0 || S.dislikes.length > 0 || S.allergyText.trim()) && safety(), S.themes.length > 0 && h("p", { class: "hint", id: "taste" }, `${S.themes.join(", ")}: ${mains()}끼 중 ${result.menu.filter((m) => !isSweet(m) && m.themes.some((t) => S.themes.includes(t))).length}끼에 넣었습니다.`), `조건: ${who()}, 예산 ${won(S.budget)}, ${S.maxMinutes > 60 ? "시간 상관없음" : `${S.maxMinutes}분 이내`}${S.allergies.length + S.dislikes.length ? `, ${[...S.allergies, ...S.dislikes].join(", ")} 제외` : ""}.`, basis(), "추천은 안전을 보증하지 않습니다.")] };
}
function mealSheet(i) {
  const m = result.menu[i], cost = Planner.mealCosts(result.menu, result.items, people()).costs[i];
  openSheet(m.name, h("p", { class: "hint" }, `${slotName(i)} · ${m.minutes}분 · 이 끼니 몫 ${won(cost)}(추정)`),
    menuItem("cook", "play", "요리 시작", `${m.steps.length}단계`, () => go("cook", { id: m.recipe_id, at: i })),
    !S.finished && menuItem("meal-swap", "swap", "다른 메뉴로 바꾸기", "", () => { closeSheet(); swapMeal(i); }),
    menuItem("meal-done", "check", S.cooked[i] ? "먹은 표시 지우기" : "해 먹었어요", "", () => { S.cooked[i] = !S.cooked[i]; closeSheet(); again(); hit(i); }));
}
// 두 끼니의 자리만 맞바꾼다. 해 먹은 표시는 메뉴를 따라간다. 재료는 한꺼번에 사므로 장보기 목록과 총액은 그대로다.
function trade(a, b) {
  const flip = (l) => { [l[a], l[b]] = [l[b], l[a]]; };
  result.menu = result.menu.slice(); flip(result.menu); flip(S.cooked);
  again(); app.querySelector(`[data-grip="${b}"]`).focus({ preventScroll: true });
  toast(`${josa(slotName(a), "과", "와")} ${josa(slotName(b), "을", "를")} 맞바꿨습니다. 장보기 총액은 그대로입니다.`);
}
// 전체 식단의 손잡이. 끌어서 다른 끼니 위에 놓거나, 손잡이 두 개를 차례로 누르면 맞바꾼다.
function gripMaker() {
  let picked = null;
  const choose = (i) => { picked = i; app.querySelectorAll("[data-grip]").forEach((g) => { const on = +g.dataset.grip === i; g.setAttribute("aria-pressed", String(on)); g.closest(".irow").classList.toggle("picked", on); }); };
  return (i) => {
    let from = null, y = 0, moved = false, over = null;
    const row = () => g.closest(".irow"), mark = (r) => { if (over !== r) { over?.classList.remove("over"); r?.classList.add("over"); over = r; } };
    // 칸 사이 틈에 조금 벗어나 놓아도 가장 가까운 끼니로 본다. 원래 있던 자리에 놓으면 그대로 둔다.
    const target = () => {
      const home = from.box.top - (app.scrollTop - from.top) * Prefs.get().size; if (y >= home && y <= home + from.box.height) return null;
      let best = null, near = 24;
      for (const r of app.querySelectorAll("[data-slot]")) { if (r === row()) continue; const b = r.getBoundingClientRect(), d = Math.max(b.top - y, y - b.bottom, 0); if (d < near) { near = d; best = r; } }
      return best;
    };
    const draw = () => {
      row().style.transform = `translateY(${(y - from.y) / Prefs.get().size + app.scrollTop - from.top}px)`;
      mark(target());
    };
    // 화면 위아래 끝으로 끌고 가면 저절로 스크롤한다.
    const edge = () => { if (!from || !g.isConnected) return; const b = app.getBoundingClientRect(), v = y < b.top + 70 ? -8 : y > b.bottom - 70 ? 8 : 0; if (moved && v) { const max = from.max; app.scrollTop = Math.max(0, Math.min(max, app.scrollTop + v)); draw(); } requestAnimationFrame(edge); };
    const end = (drop) => { if (!from) return; const to = over; from = null; mark(null); row().style.transform = ""; row().classList.remove("drag"); if (drop && to) trade(i, +to.dataset.slot); };
    const g = h("button", { type: "button", class: "grip", "data-grip": i, "aria-pressed": "false", "aria-label": `${slotName(i)} ${result.menu[i].name} 자리 옮기기`,
      onclick: () => { if (moved) { moved = false; return; } if (picked == null) { choose(i); toast("맞바꿀 끼니의 손잡이를 누르세요."); } else if (picked === i) { choose(null); toastBox.hidden = true; } else trade(picked, i); } }, icon("grip"));
    g.addEventListener("pointerdown", (e) => { if (e.button) return; moved = false; y = e.clientY; from = { y, box: row().getBoundingClientRect(), top: app.scrollTop, max: app.scrollHeight - app.clientHeight }; g.setPointerCapture(e.pointerId); requestAnimationFrame(edge); });
    g.addEventListener("pointermove", (e) => { if (!from) return; y = e.clientY; if (!moved && Math.abs(y - from.y) < 6) return; if (!moved) { moved = true; choose(null); row().classList.add("drag"); } draw(); });
    g.addEventListener("pointerup", () => end(moved)); g.addEventListener("pointercancel", () => end(false));
    return g;
  };
}
function viewPlan() {
  const grip = gripMaker(), many = result.menu.length > 1;
  const { costs } = Planner.mealCosts(result.menu, result.items, people()), slots = S.slots.slice(0, result.menu.length), offs = [...new Set(slots.map((s) => s.off))];
  const t = new Date(), strip = Array.from({ length: 7 }, (_, k) => { const d = new Date(t); d.setDate(t.getDate() + k); const on = offs.includes(k); return h("button", { type: "button", class: k ? "" : "now", disabled: !on, "aria-label": `${d.getMonth() + 1}월 ${d.getDate()}일${on ? " 식단 보기" : " 식단 없음"}`, onclick: () => app.querySelector(`[data-day="${k}"]`).scrollIntoView({ behavior: calm() ? "auto" : "smooth", block: "start" }) }, h("small", {}, k ? DAYS[(d.getDay() + 6) % 7] : "오늘"), h("b", {}, d.getDate()), on && h("i", {})); });
  const row = (i) => { const m = result.menu[i]; return h("div", { class: "irow", "data-cost": costs[i], "data-slot": i }, many && grip(i), plate(m), h("button", { type: "button", class: "grow name", onclick: () => go("recipe", { id: m.recipe_id, at: i }) }, h("b", {}, m.name), h("small", {}, `${TIMES[S.slots[i].m]} · ${m.minutes}분${S.cooked[i] ? " · 먹었어요" : ""}`)), h("b", {}, won(costs[i])), !S.finished && swapBtn(i)); };
  return { body: [back("전체 식단"), h("div", { class: "strip" }, strip), many && h("p", { class: "hint center" }, "왼쪽 손잡이를 끌어 다른 끼니 위에 놓으면 서로 바뀝니다."), offs.map((o) => { const ids = slots.map((s, i) => s.off === o ? i : -1).filter((i) => i >= 0); return h("section", { class: "dayset", "data-day": o }, h("header", {}, h("b", {}, slotDay(S.slots[ids[0]])), h("small", { class: "grow" }, md(S.slots[ids[0]])), h("small", {}, won(ids.reduce((s, i) => s + costs[i], 0)))), h("div", { class: "card list" }, ids.map(row))); }),
    h("p", { class: "card line tone sun" }, h("b", { class: "grow" }, `${planText()} 장보기`), h("b", {}, won(result.total))), about("끼니 금액은 장보기 총액을 쓰는 양대로 나눈 추정입니다.", basis())] };
}
// 시안의 Journal
// 옆으로 넘기는 칸 아래의 가로 바. 바를 잡아 끌거나, 마우스로 칸을 직접 끌 수 있다. 손가락으로 미는 것은 브라우저가 맡는다.
function slider(box) {
  const knob = h("i", {}), rail = h("div", { class: "slide", "aria-hidden": "true" }, knob);
  const draw = () => { rail.hidden = box.scrollWidth <= box.clientWidth + 1; knob.style.width = box.clientWidth / box.scrollWidth * 100 + "%"; knob.style.left = box.scrollLeft / box.scrollWidth * 100 + "%"; };
  const drag = (el, speed, mouseOnly) => {
    let from = null;
    el.addEventListener("pointerdown", (e) => { if (mouseOnly && e.pointerType !== "mouse") return; from = { x: e.clientX, left: box.scrollLeft }; el.setPointerCapture(e.pointerId); });
    el.addEventListener("pointermove", (e) => { if (from) box.scrollLeft = from.left + (e.clientX - from.x) * speed(); });
    for (const n of ["pointerup", "pointercancel"]) el.addEventListener(n, () => { from = null; });
  };
  drag(rail, () => box.scrollWidth / rail.clientWidth); drag(box, () => -1, true);
  box.addEventListener("scroll", draw); new ResizeObserver(draw).observe(box);
  return [box, rail];
}
// 월 리포트. 한 달치는 예시 기록이고, 지금 식단의 값은 칸마다 맨 아래에 따로 적는다.
// 가계부 한 칸: 내가 잡은 한 끼 예산과 또래(같은 나이대)가 잡은 한 끼 예산 평균. 분석 에이전트(jiwon) 결과
function peers() {
  if (!newsCache) { loadNews().then(() => { if (now.n === "journal") render(true); }); return null; }
  const d = newsCache.data; if (!d) return null;
  const age = myAge(), g = d.budgets.find((b) => b.age === age), me = S.budget / mealCount() / people(), max = Math.max(me, g ? g.avg : 0, 1);
  const bar = (cls, n, v) => h("div", { class: "meter fill " + cls }, h("i", { style: `width:${v / max * 100}%` }), h("span", { class: "grow" }, n), h("b", {}, won(Math.round(v / 100) * 100)));
  return h("div", { id: "peers" }, h("p", { class: "lbl" }, "또래는 한 끼에 얼마를 잡을까?"),
    !age ? act("pick-age", "ghost wide", openAge, "내 나이대 고르고 비교하기")
      : !g ? h("p", { class: "hint" }, `아직 ${josa(age, "은", "는")} 5명이 안 모였어요. 5명이 넘으면 보여 드려요.`)
      : [bar("me", "내가 잡은 한 끼 예산", me), bar("peer", `${age} 평균`, g.avg), h("p", { class: "hint" }, `${g.n}명 · ${d.windows.budgets} · 뭐해먹장 이용자가 익명으로 보탠 예산의 평균(추정)입니다. 실제로 쓴 돈이 아니라 처음에 잡은 예산입니다.`)]);
}
function viewJournal() {
  const ex = D.monthly_example, m = Planner.monthly(S.base, ex.people, ex.weeks);
  const chart = (cls, label, vals, text) => { const max = Math.max(...vals, 1); return [h("p", { class: "lbl" }, label), h("ol", { class: "weeks " + cls }, vals.map((v, i) => h("li", {}, h("b", {}, text(v)), h("i", { style: `height:${v / max * 96}px` }), h("span", {}, ex.weeks[i].week))))]; };
  const meter = (cls, n, v) => h("div", { class: "meter fill " + cls }, h("i", { style: `width:${v / Math.max(m.delivery, m.cost, 1) * 100}%` }), h("span", { class: "grow" }, n), h("b", {}, won(v)));
  const mine = (id, label, text, to) => act(id, "mine", () => go(to), h("span", { class: "grow" }, h("small", {}, label), h("b", {}, text)), icon("next"));
  const on = result.menu.length > 0, sv = savings();
  return { body: [header("월 리포트", scrap("pyogo-main"), gear()),
    h("section", { class: "panel journal", id: "month", "data-saved": m.saved }, h("div", { class: "line" }, scrap("jangjji-5"), h("div", { class: "grow" }, h("h2", {}, "가계부"), h("small", {}, `이번 달 ${m.meals}끼 장보기`))),
      h("strong", { class: "big" }, h("small", {}, "배달보다"), h("mark", { class: m.saved < 0 ? "over" : "", "data-up": "" }, won(Math.abs(m.saved))), m.saved < 0 ? " 더 들었어요" : " 아꼈어요"),
      meter("deliv", "배달했다면", m.delivery), meter("market", "장보기로 쓴 돈", m.cost), chart("minty", "주마다 장보기로 쓴 돈 (원)", m.weeks.map((w) => w.cost), (v) => v.toLocaleString("ko-KR")),
      on && peers(),
      on && mine("saved", S.finished ? "이번 장보기로 쓴 돈" : "이번 예상 장보기", `${won(sv.cost)}, ${sv.saved < 0 ? `${won(-sv.saved)} 더 ${S.finished ? "들었어요" : "들어요"}` : `${won(sv.saved)} ${S.finished ? "아꼈어요" : "아껴요"}`}`, "saved")),
    h("p", { class: "hint", id: "example" }, `${ex.label}. 이번 식단은 가계부 맨 아래에 따로 적었습니다.`),
    about(`배달 한 끼 ${won(S.base)} × ${m.meals}끼 − 장보기 ${won(m.cost)}. ${ex.people}인 기준이며 쌀과 양념값은 빠져 있습니다.`, on && priceNote())] };
}
function swapMeal(at) {
  const before = result.menu[at].name, r = Planner.swap(book(), cond(), result.menu.map((m) => m.recipe_id), at);
  if (!r) return toast("예산 안에서 바꿀 수 있는 다른 메뉴가 없습니다.");
  result = { ...r, unknown: result.unknown }; delete S.cooked[at];
  toast(`${before}에서 ${ro(r.menu[at].name)} 바꿨습니다. 총액은 ${won(r.total)}입니다.`); again(); hit(at);
}
function viewSaved() {
  const r = savings(), max = Math.max(r.delivery, r.cost) || 1, meter = (cls, n, v) => h("div", { class: "meter fill " + cls }, h("i", { style: `width:${Math.abs(v) / max * 100}%` }), h("span", { class: "grow" }, n), h("b", {}, won(Math.abs(v))));
  const ate = Object.values(S.cooked).filter(Boolean).length, got = result.items.filter((i) => i.had > 0 && i.packs === 0).length, chart = h("button", { type: "button", class: "round soft", "aria-label": "월 리포트 예시 보기", onclick: () => go("journal") }, icon("chart"));
  return { body: [back("아낀 금액"), h("div", { class: "panel" }, h("div", { class: "line", id: "saved-card", "data-saved": r.saved }, scrap(r.saved < 0 ? "pyogo-3" : "jangjji-6"), h("div", { class: "grow" }, h("small", {}, r.saved > 0 ? `배달했을 때보다 ${Math.round(r.saved / r.delivery * 100)}% 적게` : "배달했을 때보다"), h("strong", {}, savedText(r.saved))), chart),
      meter("deliv", `배달 ${mains()}끼`, r.delivery), meter("market", S.finished ? "시장 장보기" : "예상 장보기", r.cost), meter("hatch", r.saved < 0 ? "더 든 돈" : "아낀 돈", r.saved),
      h("div", { class: "gauges" }, gauge(ate / result.menu.length, `${ate}/${result.menu.length}`, "해 먹은 메뉴", "#ffb300"), gauge(got / (result.items.length || 1), `${got}/${result.items.length}`, "산 재료", "#ff7a2f"), gauge(r.cost / result.budget, `${Math.round(r.cost / result.budget * 100)}%`, "예산에서 쓴 몫", "#8f7bf2")),
      about(`배달 한 끼 ${won(S.base)} × ${mains()}끼 × ${people()}인분.${mains() < result.menu.length ? " 디저트는 배달 끼니에서 뺐습니다." : ""} 집에 있던 ${S.have.length ? "재료와 " : ""}쌀과 양념값은 빠져 있습니다.`)),
    numberCard("paid", S.finished && "실제로 낸 돈", S.paid, 0, (v) => { S.paid = v; }),
    numberCard("base", "평소 배달 한 끼 금액", S.base, 1000, (v) => { S.base = v; }), martCard(), act("report", "ghost wide", () => go("journal"), icon("chart"), "월 리포트 예시 보기")] };
}
const numberCard = (id, label, value, min, set) => label && h("form", { class: "card", onsubmit: (e) => { e.preventDefault(); const el = document.getElementById(id); if (el.value === "" || !(+el.value >= min)) return; set(+el.value); again(); toast("다시 계산했습니다."); } }, h("label", { for: id, class: "lbl" }, label), h("div", { class: "line" }, h("input", { id, class: "field", type: "number", inputmode: "numeric", min, value, required: true }), h("button", { type: "submit", class: "ghost" }, "고치기")));
const back = (title) => h("header", { class: "bar" }, h("button", { type: "button", class: "round", "aria-label": "뒤로", onclick: () => history.back() }, icon("back")), h("h1", {}, title), h("small", {}));
function martCard() {
  const m = Planner.compareMart(result.items, D), gap = m.mart - m.market; if (!m.names.length) return null;
  return h("div", { class: "card tone lav", id: "mart", "data-gap": gap }, h("b", {}, gap > 0 ? `대형마트보다 ${won(gap)} 쌉니다` : gap < 0 ? `대형마트가 ${won(-gap)} 쌉니다` : "대형마트와 값이 같습니다"), h("p", {}, `${m.names.join(", ")}: 시장 ${won(m.market)}, 대형유통 ${won(m.mart)}`), about(`시장 값은 aT 부전시장이나 KAMIS 부산 전통시장, 대형유통 값은 부산의 ${day(D.meta.price_date)} 조사값입니다.${m.missing.length ? ` 대형유통 값이 없는 ${josa(m.missing.join(", "), "은", "는")} 뺐습니다.` : ""}`));
}

/* ---------- 4. 레시피 ---------- */
function heart(r) { const on = favs.includes(r.recipe_id), b = h("button", { type: "button", class: "round fav", "aria-pressed": String(on), "aria-label": `${r.name} 즐겨찾기`, onclick: () => { favs = toggle(favs, r.recipe_id); Stats.fav(r.recipe_id, favs.includes(r.recipe_id)); try { localStorage.setItem("mwohae-favs", JSON.stringify(favs)); } catch { /* 저장이 막힌 브라우저에서는 이번에만 기억한다 */ } b.setAttribute("aria-pressed", String(favs.includes(r.recipe_id))); pop(b); } }, icon("heart")); return b; }
let filter = "맞는 메뉴";
const blockedWhy = (r) => { const w = Planner.blockReason(r, D, cond()); if (w) { const off = DISLIKE.find((d) => S.dislikes.includes(d.name) && r.ingredients.some((x) => d.ids.includes(x.ingredient_id))); return / 뺌$/.test(w) && off ? `${off.name} 뺌` : w; } return null; };
// 화면에서 나누는 종류. 레시피의 style을 쓰되, 면과 빵, 밥은 이름으로 먼저 가른다. 앞에서부터 처음 맞는 종류에 넣는다.
const CATS = [["면·빵", (r) => r.name !== "밥 샌드위치" && /라면|국수|파스타|스파게티|우동|떡볶이|라볶이|수제비|샌드위치|토스트|식빵/.test(r.name)], ["밥", (r) => r.style === "덮밥" || /볶음밥/.test(r.name)], ["국·찌개", (r) => r.style === "국물"], ["볶음", (r) => r.style === "볶음"], ["구이·전", (r) => r.style === "구이"], ["찜·조림", (r) => r.style === "찜" || r.style === "조림"], ["반찬", () => true]];
const CAT_ORDER = ["밥", "면·빵", "국·찌개", "볶음", "구이·전", "찜·조림", "반찬"], catOf = (r) => CATS.find((c) => c[1](r))[0];
const CAT_EMOJI = { "밥": "🍚", "면·빵": "🍜", "국·찌개": "🍲", "볶음": "🥘", "구이·전": "🍳", "찜·조림": "🥣", "반찬": "🥗" };
// 펼쳐 둔 종류. 레시피를 보고 돌아와도 그대로다. 즐겨찾기는 몇 개 안 되어 처음부터 펼쳐 둔다.
let opened = new Set(CAT_ORDER.map((c) => `즐겨찾기|${c}`)), query = "";
// 재료표의 이름이 부위라서 '돼지고기'로 못 찾는 것을 보탠다.
const PORK = ["pork", "pork_rib"];
// 낱말을 모두 갖춘 메뉴를 찾는다. 이름이 맞는 것을 재료만 맞는 것보다 앞에 둔다.
function search(list, q) {
  const words = q.split(/\s+/).map(plain).filter(Boolean); if (!words.length) return list;
  const hits = list.map((x) => { const name = plain(x.r.name), all = [name, ...x.r.ingredients.map((i) => plain(food(i.ingredient_id).name) + (PORK.includes(i.ingredient_id) ? ",돼지고기" : ""))]; return { x, named: words.every((w) => name.includes(w)), ok: words.every((w) => all.some((t) => t.includes(w))) }; }).filter((y) => y.ok);
  return [...hits.filter((y) => y.named), ...hits.filter((y) => !y.named)].map((y) => y.x);
}
function viewRecipes() {
  const every = filter === "전부", base = D.recipes.map((r) => ({ r, why: blockedWhy(r), c: catOf(r) })).filter(({ r, why }) => every || (filter === "즐겨찾기" ? favs.includes(r.recipe_id) : !why));
  const card = ({ r, why }, i, l) => h("button", { type: "button", class: `tilecard ${tone(i + 2)}${why ? " off" : ""}`, "data-card": r.recipe_id, onclick: () => go("recipe", { id: r.recipe_id, list: l.map((x) => x.r.recipe_id) }) }, h("span", { class: "line" }, plate(r)),h("span", { class: "line" }, h("span", { class: "grow" }, h("b", {}, r.name), why && h("small", {}, why)), h("i", { class: "round plus" }, icon("plus"))));
  const grid = (l) => h("div", { class: "grid2" }, l.map(card)), box = h("div", { id: "cards" }), count = h("p", { class: "hint", id: "found-count", role: "status" });
  // 종류 한 줄. 누르면 바로 아래에 메뉴가 펼쳐지고, 다시 누르면 접힌다.
  const fold = ([c, l]) => {
    const key = `${filter}|${c}`, b = btn("card fold", () => { opened = new Set(toggle([...opened], key)); show(); b.scrollIntoView({ block: "nearest" }); }, h("span", { class: "emo", "aria-hidden": "true" }, CAT_EMOJI[c]), h("b", { class: "grow" }, c), h("small", {}, `${l.length}개`), icon("next")), part = h("section", { "data-fold": c }, h("h2", {}, b));
    const show = () => { const on = opened.has(key); b.setAttribute("aria-expanded", String(on)); part.querySelector(".grid2")?.remove(); if (on) part.append(grid(l)); };
    b.dataset.cat = c; show(); return part;
  };
  // 글자를 치는 동안 검색칸은 그대로 두고 목록만 다시 그린다. 찾은 메뉴는 접지 않고 바로 보인다.
  const draw = () => {
    const q = every ? query.trim() : "", list = search(base, q);
    count.textContent = q && list.length ? `메뉴 ${list.length}개를 찾았습니다.` : "";
    const none = q ? `'${q}'${josa(q, "으로", "로").slice(q.length)} 찾은 메뉴가 없습니다.` : filter === "즐겨찾기" ? "하트를 누른 레시피가 여기에 모입니다." : "맞는 메뉴가 없습니다.";
    box.replaceChildren(...(!list.length ? [h("p", { class: "card" }, none)] : q ? [grid(list)] : CAT_ORDER.map((c) => [c, list.filter((x) => x.c === c)]).filter(([, l]) => l.length).map(fold)));
  };
  const field = every && h("input", { id: "search", class: "field", type: "search", maxlength: 20, autocomplete: "off", enterkeyhint: "search", "aria-label": "메뉴나 재료 찾기", placeholder: "메뉴나 재료 찾기 (예: 계란)", value: query, oninput: (e) => { query = e.target.value; draw(); } });
  draw();
  return { body: [header("레시피", scrap("ssalnyang-2"), (() => { const b = pick("all", every, () => { filter = "전부"; }, icon("search"), "전부"); b.id = "all"; return b; })()),
    h("div", { class: "seg big" }, ["맞는 메뉴", "즐겨찾기"].map((f) => pick("", filter === f, () => { filter = f; }, f))), field, act("ai-find", "ghost wide", () => go("find"), icon("search"), "AI에게 메뉴 물어보기"), count, box,
    about("레시피는 팀이 만들어 보기 전 초안입니다.")] };
}
// 그림이 AI로 만든 것이라는 안내는 여기(설정의 출처) 한 곳에만 적는다.
const credits = () => h("p", { class: "hint", id: "image-credit" }, "요리 그림은 팀원이 AI(Gemini)로 만들었습니다. 실제로 만든 음식과 다를 수 있습니다.");
let part = "재료";
function viewRecipe(a) {
  const { id, at, list } = a, side = (by) => { const to = beside(a, by), word = by < 0 ? "앞" : "다음", what = at == null ? "레시피" : "끼니"; return h("button", { type: "button", class: `round side ${by < 0 ? "left" : "right"}`, id: by < 0 ? "prev-recipe" : "next-recipe", disabled: !to, "aria-label": to ? `${word} ${what}: ${at == null ? "" : slotName(to.at) + " "}${recipe(to.id).name}` : `${word} ${what} 없음`, onclick: () => step(a, by) }, icon("play")); }; // 뒤로 단추(<)와 헷갈리지 않게 노란 삼각형
  const r = recipe(id), inPlan = at != null && result.menu[at] === r, items = inPlan ? result.items : Planner.basket([r], D, { people: people(), have: S.have, prices: S.prices }).items, total = inPlan ? Planner.mealCosts(result.menu, result.items, people()).costs[at] : items.reduce((s, i) => s + i.cost, 0), why = blockedWhy(r);
  const rowCost = (x) => { const i = items.find((y) => y.id === x.ingredient_id); return i ? won((i.paid + i.cost) * x.grams * people() / i.needG) : "집에 있음"; };
  const seg = h("div", { class: "seg" }, [["재료", "재료"], ["만드는 법", `만드는 법 · ${r.steps.length}단계`]].map(([v, l]) => pick("", part === v, () => { part = v; }, l)));
  return { cls: "recipe", body: [h("div", { class: "cover " + tone(D.recipes.indexOf(r)) }, plate(r), h("button", { type: "button", class: "round", "aria-label": "뒤로", onclick: () => history.back() }, icon("back")), heart(r), (inPlan ? result.menu.length > 1 : list && list.length > 1) && [side(-1), side(1)]),
    h("div", { class: "scroll page" }, h("h1", {}, r.name), h("p", { class: "hint", id: "when" }, [inPlan && slotName(at), `${r.minutes}분`, r.tool, ...r.review.split(", ").filter((t) => /따로|바꿈/.test(t))].filter(Boolean).join(" · ")), why && h("p", { class: "card alert", role: "alert" }, `내 조건에 맞지 않습니다: ${why}`),
      h("div", { class: "card line tone sun" }, h("div", { class: "grow" }, h("b", {}, won(total)), h("small", {}, inPlan ? " 이번 식단에서 이 끼니 몫" : r.ingredients.some((x) => S.have.includes(x.ingredient_id)) ? " 이 메뉴만 장볼 때 · 집에 있는 재료는 뺌" : " 이 메뉴만 장볼 때")), h("span", {}, who())), seg,
      part === "재료" ? h("div", { class: "card list" }, r.ingredients.map((x) => h("div", { class: "irow" }, ing(x.ingredient_id), h("b", { class: "grow" }, food(x.ingredient_id).name), h("span", {}, `${Math.round(x.grams * people())}g`), h("span", { class: "won" }, rowCost(x)))), h("p", { class: "hint" }, !r.seasonings.length ? "양념은 따로 필요 없습니다." : `집에 있어야 할 것: ${r.seasonings.map((s) => D.seasonings.find((y) => y.seasoning_id === s).name).join(", ")}`))
        : h("ol", { class: "steps" }, r.steps.map((s, i) => h("li", { class: "card" }, h("i", {}, i + 1), h("div", {}, h("p", {}, s), chips(r, s), times(s).length > 0 && h("small", { class: "time" }, icon("clock"), times(s).map((t) => t.label).join(", ")))))), part !== "재료" && people() !== 1 && h("p", { class: "hint" }, "만드는 법의 양은 1인분입니다."), safety(), about(`${r.review}.`, r.source && `레시피 출처: ${r.source}`)),
    h("footer", { class: "foot" }, act("cook", "primary", () => go("cook", { id, at }), icon("play"), "요리 시작"))] };
}
const WORD = { cheese: ["치즈"], ramen: ["라면", "면을", "면과"], somen: ["소면"], walnut: ["호두", "견과"], almond: ["아몬드", "견과"], bread: ["식빵", "빵"], pork: ["돼지고기", "고기", "등심"], chicken: ["닭"], oyster_m: ["버섯"], enoki: ["팽이버섯", "버섯"], button_m: ["양송이"], egg: ["달걀", "계란"], beef: ["소고기", "쇠고기"], zucchini: ["애호박", "호박"], green_chili: ["풋고추", "청고추", "청홍고추"], red_chili: ["홍고추", "붉은 고추"], scallion: ["쪽파", "실파"], radish: ["무를", "무는", "무가", "무와", "무 위", "나박썬 무", "썬 무"], pear: ["배즙", "배는", "배를"], big_napa: ["배추", "배춧잎"], seaweed: ["미역"], mussel: ["홍합"], mussel_shell: ["홍합"], tuna: ["참치"], soybean: ["콩을", "콩은"], broccoli: ["브로콜리", "브로컬리"] };
const chips = (r, s) => { const hit = r.ingredients.filter((x) => (WORD[x.ingredient_id] || [food(x.ingredient_id).name]).some((w) => s.includes(w))); return hit.length > 0 && h("div", { class: "chips" }, hit.map((x) => h("span", {}, ing(x.ingredient_id), `${food(x.ingredient_id).name} ${x.grams}g`))); };
const times = (s) => [...s.matchAll(/(\d+)(분|초)/g)].map((m) => ({ label: m[0], sec: +m[1] * (m[2] === "분" ? 60 : 1) }));
// 모든 단계를 한 화면에 이어 놓고 스크롤로 내려 본다.
function viewCook({ id, at }) {
  const r = recipe(id), done = () => { if (at != null && result.menu[at] === r) { S.cooked[at] = true; toast(`${r.name}, 해 먹은 끼니로 표시했습니다.`); } history.back(); };
  leaveView = Prefs.stayAwake();
  return { cls: "cook", body: [back(r.name), h("div", { class: "scroll" }, h("p", { class: "lead" }, `모두 ${r.steps.length}단계 · 1인분 기준`),
    h("ol", { class: "steps" }, r.steps.map((s, i) => h("li", { class: "card" }, h("i", {}, i + 1), h("div", {}, h("p", {}, s), chips(r, s))))),
    h("div", { class: "pal" }, scrap("ssalnyang-6", "plaid")), act("cook-done", "primary", done, "다 만들었어요"))] };
}

/* ---------- 5. 장보기 ---------- */
function recount() { const b = Planner.basket(result.menu, D, cond()); result = { ...result, ...b, remain: result.budget - b.total }; }
function buy(i) { const b = S.bought[i.id]; S.bought[i.id] = b ? { packs: b.packs + i.packs, price: (b.packs * b.price + i.cost) / (b.packs + i.packs) } : { packs: i.packs, price: i.price }; }
function atHome(id) {
  S.have = toggle(S.have, id); recount();
  toast(S.have.includes(id) ? `집에 있는 ${josa(food(id).name, "을", "를")} 뺐습니다. 총액은 ${won(result.total)}입니다.` : result.total > result.budget ? `다시 넣으니 예산을 ${won(result.total - result.budget)} 넘습니다. 끼니를 바꿔 보세요.` : `${josa(food(id).name, "을", "를")} 다시 넣었습니다.`);
}
// 체크리스트 위에 늘 보이는 통합 지도. 접으면 다시 그려도 접힌 채로 둔다.
// 재료의 핀을 누르면 그 재료를 파는 골목만 색이 남고, 다시 누르거나 이름표를 누르면 모두 돌아온다.
let mapOpen = true, mapPick = null;
function marketMap() {
  if (!result.items.some((i) => i.id === mapPick && !i.had)) mapPick = null;
  const f = mapPick && food(mapPick), l = f ? Market.where(f) : [], name = f && f.name + (Market.guess(f) ? " [가설]" : "");
  const label = f ? `${name} 파는 골목: ${l.map((x) => x.name).join(", ")}` : `부전시장 지도: ${Market.groups.join(", ")} 파는 골목`;
  return h("details", { class: "market", id: "market-map", open: mapOpen, ontoggle: (e) => { mapOpen = e.target.open; } }, h("summary", {}, "부전시장 지도"), h("button", { type: "button", class: "map", "aria-label": `${label}. 크게 보기`, onclick: () => bigMap(name || "부전시장 지도", Market.draw(f && l.map((x) => x.id), `${label}. 1호선 부전역 1번 출구가 가깝습니다.`)) }, Market.draw(f && l.map((x) => x.id), label), h("i", { class: "glass" }, icon("search"))), h("a", { class: "mapsrc", href: Market.url, target: "_blank", rel: "noopener", "aria-label": "원본 안내도 열기 (새 창)" }, h("span", {}, "원본 안내도", icon("out"))), f && h("button", { type: "button", class: "mapname", "aria-label": `${name}만 보는 중, 전체 보기`, onclick: () => pickMap(null) }, name, icon("close")));
}
// 크게 보는 지도. 한 손가락이나 마우스로 밀고, 두 손가락이나 단추로 키우고 줄인다.
function bigMap(title, map) {
  const box = h("div", { class: "zoom", tabindex: 0, role: "group", "aria-label": "밀어서 볼 수 있는 큰 지도" }, map); let size = 2.2, pinch = null, from = null;
  // 가리킨 자리(x, y)가 움직이지 않게 크기를 바꾼다.
  const zoom = (to, x = box.clientWidth / 2, y = box.clientHeight / 2) => { const next = Math.max(1, Math.min(5, to)), k = next / size, left = (box.scrollLeft + x) * k - x, top = (box.scrollTop + y) * k - y; size = next; map.style.width = size * 100 + "%"; box.scrollLeft = left; box.scrollTop = top; less.disabled = size <= 1; more.disabled = size >= 5; };
  const button = (i, label, k) => h("button", { type: "button", class: "round", "aria-label": label, onclick: () => zoom(size * k) }, icon(i)), less = button("minus", "지도 줄이기", 1 / 1.4), more = button("plus", "지도 키우기", 1.4);
  const Z = Prefs.get().size, two = (e) => { const [a, b] = e.touches, r = box.getBoundingClientRect(); return { gap: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: ((a.clientX + b.clientX) / 2 - r.left) / Z, y: ((a.clientY + b.clientY) / 2 - r.top) / Z }; };
  box.addEventListener("touchstart", (e) => { if (e.touches.length === 2) { e.preventDefault(); pinch = { ...two(e), size }; } }, { passive: false });
  box.addEventListener("touchmove", (e) => { if (pinch && e.touches.length === 2) { e.preventDefault(); const t = two(e); zoom(pinch.size * t.gap / pinch.gap, t.x, t.y); } }, { passive: false });
  box.addEventListener("touchend", (e) => { if (e.touches.length < 2) pinch = null; });
  box.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse" && !e.button) { from = { x: e.clientX / Z + box.scrollLeft, y: e.clientY / Z + box.scrollTop }; box.setPointerCapture(e.pointerId); } });
  box.addEventListener("pointermove", (e) => { if (from) { box.scrollLeft = from.x - e.clientX / Z; box.scrollTop = from.y - e.clientY / Z; } });
  for (const n of ["pointerup", "pointercancel"]) box.addEventListener(n, () => { from = null; });
  openSheet(title, box, h("div", { class: "zoomers" }, less, more));
  // 처음에는 시장 한가운데를 보인다.
  zoom(size); box.scrollLeft = box.scrollWidth * .36 - box.clientWidth / 2; box.scrollTop = box.scrollHeight * .52 - box.clientHeight / 2;
}
function pickMap(id) {
  mapPick = id === mapPick ? null : id; if (mapPick) mapOpen = true;
  $("#market-map").replaceWith(marketMap()); app.querySelectorAll("[data-where]").forEach((p) => p.setAttribute("aria-pressed", String(p.dataset.where === mapPick)));
  if (mapPick) $("#market-map").scrollIntoView({ block: "start", behavior: calm() ? "auto" : "smooth" });
}
function viewShop() {
  if (!result.menu.length) return { body: empty() };
  const got = (i) => i.had > 0 && i.packs === 0, done = result.items.filter(got).length;
  const row = (i) => { const d = i.unused || i.changed ? 0 : Planner.drop(D, i.id), n = i.packs || i.had; return h("div", { class: "irow shop" + (got(i) ? " done" : ""), "data-item": i.id },
    h("button", { type: "button", class: "tick", "aria-pressed": String(got(i)), "aria-label": `${i.name} 샀어요`, disabled: S.finished, onclick: () => { if (got(i)) delete S.bought[i.id]; else buy(i); recount(); again(); pop(app.querySelector(`[data-item="${i.id}"] .tick`)); } }, icon("check")), ing(i.id),
    h("div", { class: "grow" }, h("div", { class: "named" }, h("button", { type: "button", class: "name", "aria-label": `${i.name} 값이 다르거나 없을 때`, disabled: S.finished || got(i), onclick: () => itemSheet(i) }, h("b", {}, i.name), i.unused ? h("small", {}, "바뀐 식단에는 쓰지 않습니다") : h("small", {}, `${Math.round(i.needG)}g`)), !S.finished && !i.had && Market.where(food(i.id)).length > 0 && h("button", { type: "button", class: "pin", "aria-label": `${i.name}, 파는 골목 보기`, "data-where": i.id, "aria-pressed": String(mapPick === i.id), onclick: () => pickMap(i.id) }, icon("pin"))), d > 0 && h("small", { class: "sale" }, h("em", {}, "내림"), h("s", {}, won(i.price + d)))),
    h("div", { class: "right" }, h("b", {}, won(got(i) ? i.paid : i.cost)), h("small", {}, `${i.pack}${n > 1 ? ` × ${n}` : ""}`)), !S.finished && !i.had && h("button", { type: "button", class: "round soft", "aria-label": `${i.name}, 집에 있어요`, "data-home": i.id, onclick: () => { atHome(i.id); again(); } }, icon("home"))); };
  const used = S.have.filter((id) => result.menu.some((r) => r.ingredients.some((x) => x.ingredient_id === id)));
  return { body: [header("장보기", scrap("jangjji-4"), act("tab-add", "round plus", addSheet, icon("plus"))), unknown(),
    h("div", { class: "promo" }, h("p", { class: "line" }, h("strong", { id: "total" }, won(result.total)), h("span", {}, `예산 ${won(result.budget)}`)), h("span", { class: "track" }, h("i", { style: `width:${Math.min(100, result.total / result.budget * 100)}%` })), h("small", {}, `${done}/${result.items.length}개 샀어요`)),
    !S.finished && marketMap(),
    ["채소", "두부·콩나물", "달걀·정육", "수산", "과일·가공식품"].map((z) => { const l = result.items.filter((i) => i.zone === z); return l.length > 0 && [h("h2", {}, z), h("div", { class: "card list" }, l.map(row))]; }),
    used.length > 0 && [h("h2", {}, "집에 있어서 뺐어요"), h("div", { class: "chips" }, used.map((id) => btn("chipb", () => { atHome(id); again(); }, ing(id), food(id).name, icon("close"))))],
    about(`쓴 돈은 ${won(result.spent)}입니다.`, "쌀과 양념값은 빠져 있습니다.", priceNote(), h("p", { class: "hint" }, "지도는 부전마켓타운 안내도(2026-12-29 확인)를 보고 새로 그렸습니다. 거리와 방향은 어림이고, 여러 가지를 파는 골목은 대표 품목 하나로 칠했습니다. 골목을 길 끝까지 이어 그려서 품목이 바뀌는 자리도 어림입니다. [가설] 두부, 콩나물, 김치는 안내도에 따로 없어 '부식' 골목으로 어림잡았습니다."), "핀이 없는 재료는 안내도에 파는 골목이 적혀 있지 않습니다.", "품목 순서는 현장조사 전 임시 순서입니다. 점포: [현장조사 필요]"),
    S.finished ? act("finish", "primary", () => go("saved"), "아낀 금액 보기") : act("finish", "primary", finish, done === result.items.length ? "장보기 완료" : "남은 것도 다 샀어요, 장보기 완료")] };
}
function itemSheet(i) {
  const src = food(i.id);
  openSheet(`${i.name} ${i.pack}`,
    h("form", { onsubmit: (e) => { e.preventDefault(); const v = +$("#real").value; if (!(v > 0)) return; S.prices[i.id] = v; replan(i.id, `${i.name} 값이 ${won(v)}이라서`); } }, h("label", { for: "real", class: "lbl" }, "비싸요. 실제 가격은"), h("div", { class: "line" }, h("input", { id: "real", class: "field", type: "number", inputmode: "numeric", min: 1, required: true, placeholder: String(i.price) }), h("button", { type: "submit", class: "primary" }, "다시 짜기"))),
    act("gone", "ghost wide", () => soldOut(i), "없어요"), about(i.changed ? "현장에서 직접 입력한 가격입니다." : src.source, `[가정] ${src.assumption}`));
}
// 시장에 없는 재료: 바로 바꾸지 않고, 무엇이 어떻게 바뀌는지 먼저 보여 주고 손님이 고르게 한다.
function soldOut(i) {
  const r = Planner.replace(book(), cond(), result.menu.map((m) => m.recipe_id), i.id);
  const uses = result.menu.filter((m) => m.ingredients.some((x) => x.ingredient_id === i.id)).map((m) => m.name);
  const changed = r ? result.menu.map((m, k) => m === r.menu[k] ? null : `${m.name} → ${r.menu[k].name}`).filter(Boolean) : [];
  const what = !r ? `${josa(uses.join(", "), "을", "를")} 예산 안에서 다시 짭니다.`
    : changed.length ? `바뀌는 메뉴: ${changed.join(", ")}. 총액 ${won(result.total)} → ${won(r.total)}` : `장보기 목록에서만 뺍니다. 총액 ${won(result.total)} → ${won(r.total)}`;
  const from = sheetFrom;
  openSheet(`${josa(i.name, "이", "가")} 없나요?`,
    h("p", { class: "lbl" }, "메뉴를 바꿀까요?"), h("p", { class: "hint", id: "swap-what" }, what),
    act("swap-yes", "primary wide", () => swapFor(i, r), "바꿀게요"),
    act("swap-no", "ghost wide", () => { closeSheet(); toast("식단은 그대로 두었습니다."); }, "그대로 둘게요"));
  sheetFrom = from;
}
// 손님이 "바꿀게요"를 누르면: 그 재료를 쓰는 끼니만, 지금 장보기 목록과 집에 있는 재료가 가장 덜 바뀌는 메뉴로 바꾼다. 예산 안에 없으면 전처럼 다시 짠다.
function swapFor(i, r) {
  const old = result, lead = `${josa(i.name, "이", "가")} 없어서`;
  S.soldOut = [...S.soldOut, i.id];
  if (!r) return replan(i.id, lead);
  result = { ...r, unknown: old.unknown };
  const changed = old.menu.map((m, k) => { if (m === r.menu[k]) return null; delete S.cooked[k]; return `${m.name} → ${r.menu[k].name}`; }).filter(Boolean);
  const d = Planner.listDiff(old.items, r.items), names = (l) => l.map((id) => food(id).name).join(", "), off = d.removed.filter((id) => id !== i.id);
  closeSheet(); again(); toast(`${lead} ${changed.length ? `바꿨습니다: ${changed.join(", ")}.` : "목록에서 뺐습니다."} ${d.added.length ? `새로 살 것: ${names(d.added)}.` : "새로 살 것은 없습니다."}${off.length ? ` 안 사도 되는 것: ${names(off)}.` : ""} 총액 ${won(old.total)} → ${won(r.total)}`);
}
// 바뀐 재료를 쓰는 끼니만 다시 고르고, 나머지는 자리를 지킨다.
function replan(id, lead) {
  const old = result.menu, oldTotal = result.total, unknownWords = result.unknown, keep = old.map((r) => r.ingredients.some((x) => x.ingredient_id === id) ? null : r.recipe_id);
  const { result: next, from } = solve(keep), was = from.map((i) => old[i]);
  next.menu = byKind(next.menu, (list, at) => {
    const pool = list.slice(), placed = at.map((i) => { const k = pool.indexOf(was[i]); return k >= 0 ? pool.splice(k, 1)[0] : null; });
    return placed.map((r) => r || pool.shift());
  });
  next.unknown = unknownWords; result = next;
  const changed = was.map((r, i) => next.menu[i] !== r ? `${r.name} → ${next.menu[i].name}` : null).filter(Boolean), lost = old.filter((_, i) => !from.includes(i)).map((r) => `${r.name} 빠짐`);
  S.cooked = Object.fromEntries(from.flatMap((i, k) => S.cooked[i] && next.menu[k] === old[i] ? [[k, true]] : []));
  closeSheet(); again(); toast(`${lead} ${changed.length || lost.length ? `다시 짰습니다: ${[...changed, ...lost].join(", ")}.` : "식단은 그대로 두었습니다."} 총액 ${won(oldTotal)} → ${won(next.total)}${lost.length ? `. ${planText()}까지 됩니다.` : ""}`);
}
function finish() { for (const i of result.items) if (i.packs > 0) buy(i); recount(); S.finished = true; S.paid = Math.round(result.total); go("saved"); cheer(); }
// 장보기를 마치면 마스코트 셋이 잠깐 뛰어오른다. 누르는 것을 막지 않고 저절로 사라진다.
function cheer() {
  const box = h("div", { class: "cheer", id: "cheer", role: "status" }, h("strong", {}, "아자!"), h("div", { class: "jump" }, ["pyogo-6", "jangjji-6", "ssalnyang-6"].map((n) => scrap(n))), h("span", {}, "장보기 완료!")); Prefs.play("done");
  toastBox.before(box); setTimeout(() => box.remove(), 2400);
}

const menuItem = (id, i, t, s, fn) => act(id, "menu", fn, icon(i), h("span", { class: "grow" }, h("b", {}, t), s && h("small", {}, s)), icon("next"));
function addSheet() {
  openSheet("더하기", menuItem("add-new", "plus", "새 식단 짜기", "지금 식단은 사라집니다", () => { if (savedSetup()) return go("usual"); S = { ...blank(), base: S.base, pantry: S.pantry }; go("ask", 0); }), menuItem("add-edit", "swap", "조건 고치기", "", editAll), menuItem("add-keep", "check", savedSetup() ? "저장한 설정을 이걸로 바꾸기" : "이 설정 저장하기", "알레르기, 부엌, 양념 등을 이 기기에만", () => { const done = saveSetup(); closeSheet(); toast(done ? "저장했습니다. 다음에는 불러오기만 하면 됩니다." : KEEP_FAIL); }), menuItem("add-report", "chart", "월 리포트 예시", "", () => go("journal")));
}

/* ---------- 6. 설정: 첫 화면과 월 리포트의 오른쪽 위 톱니바퀴로 연다. 값과 소리는 settings.js ---------- */
function viewSettings() {
  const p = Prefs.get(), save = (o) => { if (!Prefs.set(o)) toast("이 브라우저에서는 저장이 막혀 있어 지금만 바뀝니다."); };
  const choice = (id, label, key, list) => h("div", { class: "setrow tall", id }, h("b", {}, label), h("div", { class: "seg", style: `grid-template-columns:repeat(${list.length},1fr)` }, list.map(([v, t]) => pick("", p[key] === v, () => save({ [key]: v }), t))));
  const onoff = (key, label, note) => h("button", { type: "button", class: "setrow", id: "set-" + key, role: "switch", "aria-checked": String(p[key]), onclick: () => { save({ [key]: !p[key] }); again(); $("#set-" + key)?.focus({ preventScroll: true }); } }, h("span", { class: "grow" }, h("b", {}, label), note && h("small", {}, note)), h("i", { class: "switch", "aria-hidden": "true" }));
  const volume = (key, on, label) => { const out = h("output", {}, p[key] + "%"); return h("div", { class: "setrow volume" }, h("input", { type: "range", id: "set-" + key, min: 0, max: 100, step: 5, value: p[key], disabled: !p[on], "aria-label": label, oninput: (e) => { save({ [key]: +e.target.value }); out.textContent = e.target.value + "%"; }, onchange: () => { if (on === "fx") Prefs.play("tap"); } }), out); };
  const link = (id, label, note, fn) => act(id, "setrow", fn, h("span", { class: "grow" }, h("b", {}, label), note && h("small", {}, note)), icon("next"));
  const group = (title, ...rows) => [h("h2", {}, title), h("div", { class: "card list settings" }, rows)];
  return { cls: "set-view", body: [back("설정"),
    group("내 정보", link("set-usual", "저장한 식단 조건", "알레르기, 부엌, 양념 등", () => savedSetup() ? go("usual") : noSetup()), Stats.AGES.length > 0 && link("set-age", "나이대와 익명 통계", "", openAge), link("set-wipe", "이 기기의 기록 지우기", "즐겨찾기, 저장한 조건, 설정", askWipe)),
    group("글씨", choice("set-size", "크기", "size", [[1, "보통"], [1.1, "크게"], [1.2, "아주 크게"]]), h("p", { class: "hint", id: "font-help" }, "글꼴이 다르게 보이나요? 삼성 인터넷이라면 브라우저 설정의 실험실에서 “기기 글꼴을 웹페이지에 사용”을 끄고 다시 열어 주세요.")),
    group("소리", onoff("bgm", "배경음악", ""), volume("bgmVol", "bgm", "배경음악 크기"), onoff("fx", "효과음", "누를 때와 장보기를 마칠 때"), volume("fxVol", "fx", "효과음 크기")),
    group("화면", onoff("awake", "요리할 때 화면 켜 두기", navigator.wakeLock ? "요리 화면에서만 켜져 있어요" : "이 브라우저에서는 쓸 수 없어요"), onoff("still", "움직임 줄이기", "화면이 미끄러지거나 튀지 않아요")),
    group("앱 정보", link("set-privacy", "개인정보 안내", "", privacy), link("set-credits", "출처", "그림, 글꼴, 소리", () => openSheet("출처", credits(), h("p", { class: "hint" }, "글꼴은 Mona12(Monad ABXY)와 Pretendard를 고쳐 썼습니다. 모두 OFL 라이선스입니다."), h("p", { class: "hint", id: "sound-credit" }, "배경음악과 버튼 효과음은 팀원이 AI(ChatGPT)로 만들었습니다."))))] };
}
const privacy = () => openSheet("개인정보 안내", h("p", {}, "이름, 연락처, 위치는 묻지 않습니다."), h("p", { class: "hint" }, "'AI에게 메뉴 물어보기'에 쓴 말은 메뉴를 고르기 위해 Google(Gemini)로 보냅니다. 이 앱은 쓴 말을 저장하지 않지만, Google이 제품을 개선하는 데 쓸 수 있습니다."), h("p", { class: "hint" }, "즐겨찾기, 저장한 조건, 설정은 이 기기에만 남습니다."), h("p", { class: "hint" }, "'익명 통계에 보태기'를 켰을 때만 고른 메뉴, 집에 있는 재료, 한 끼 예산, 나이대를 기기 무작위 번호와 함께 보냅니다. 알레르기는 보내지 않고, 보낸 기록은 31일 뒤 지워집니다."));
function askWipe() {
  openSheet("이 기기의 기록을 지울까요?", h("p", {}, "즐겨찾기, 저장한 조건, 나이대, 설정과 지금 식단이 모두 사라집니다. 되돌릴 수 없습니다."), h("p", { class: "hint" }, "익명 통계로 이미 보낸 기록은 31일 뒤 지워집니다."), act("wipe-all", "primary", () => {
    let done = true; try { Object.keys(localStorage).filter((k) => k.startsWith("mwohae-")).forEach((k) => localStorage.removeItem(k)); } catch { done = false; }
    Prefs.reset(); favs = []; planned = null; draft = null; picks = null; result = null; S = blank(); go("welcome", null, true); toast(done ? "이 기기의 기록을 지웠습니다." : "이 브라우저에서는 저장한 기록을 지우지 못했습니다.");
  }, "모두 지우기"), act("wipe-no", "ghost wide", closeSheet, "그만두기"));
}

// 컴퓨터에서 볼 때만 시안처럼 시계를 보인다. 휴대폰은 자기 시계가 있다.
const clockTick = () => { const d = new Date(); $("#clock").textContent = `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`; }; clockTick(); setInterval(clockTick, 10000);
const VIEWS = { settings: viewSettings, trend: viewTrend, pick: viewPick, plan: viewPlan, journal: viewJournal, welcome: viewWelcome, ask: (i) => viewAsk(i), fix: (i) => viewAsk(i, true), usual: viewUsual, building: viewBuilding, home: viewHome, saved: viewSaved, recipes: viewRecipes, recipe: viewRecipe, cook: viewCook, shop: viewShop };
const load = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(u); return r.json(); });
Promise.all([load("../assets/sample.json"), load("./nutrition.json"), load("./extra.json")]).then(([d, n, x]) => {
  N = { ...n, foods: { ...x.foods, ...n.foods } }; const own = new Set(d.ingredients.map((i) => i.ingredient_id)), night = x.nights.map((r) => ({ level: "처음", servings: 1, review: "팀이 만들어 보기 전 초안", ...r, fits: r.fits || ["night"], themes: THEME.filter((t) => t[3](r, x)).map((t) => t[0]) }));
  const easy = x.easy.map((r) => ({ level: "처음", servings: 1, review: "팀이 만들어 보기 전 초안", ...r, fits: ["meal", "night"], themes: THEME.filter((t) => t[3](r, x)).map((t) => t[0]) }));
  D = { ...d, ingredients: [...d.ingredients, ...x.ingredients.filter((i) => !own.has(i.ingredient_id))], recipes: [...d.recipes.map((r) => ({ ...r, fits: r.fits || (x.night.includes(r.recipe_id) ? ["meal", "night"] : ["meal"]), themes: THEME.filter((t) => t[3](r, x)).map((t) => t[0]) })), ...easy, ...night].filter((r) => Planner.fits(r, "meal")) };
  S = blank(); history.replaceState(now, ""); render(); })
  .catch(() => app.replaceChildren(h("h1", {}, "가격표를 불러오지 못했습니다"), h("p", {}, "인터넷 연결을 확인하고 다시 여세요. 파일을 더블클릭해서 열었다면 mvp 폴더에서 python -m http.server 8000 을 실행하고 http://localhost:8000/mobile/ 을 여세요.")));
if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
