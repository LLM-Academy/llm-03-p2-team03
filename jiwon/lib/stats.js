// 숫자는 여기서만 센다. AI는 이 결과를 문장으로 바꾸기만 하고 숫자를 만들지 않는다.
import { MIN_GROUP, MIN_RANK } from "./rules.js";

const KST = 9 * 3600e3;
const DAY = 24 * 3600e3;

// 한국 시간 날짜 "YYYY-MM-DD"
export const kstDay = (t) => new Date(new Date(t).getTime() + KST).toISOString().slice(0, 10);
// 한국 시간 그날 0시의 실제 시각(ms)
export const kstStart = (day) => Date.parse(`${day}T00:00:00Z`) - KST;
export const prevDay = (day) => kstDay(kstStart(day) - 1);

// 기기마다 가장 최근 기록 하나만 남긴다 (한 사람이 여러 번 짜도 한 번으로 센다)
function latestPerDevice(rows) {
  const m = new Map();
  for (const r of rows) { const o = m.get(r.device); if (!o || r.at > o.at) m.set(r.device, r); }
  return [...m.values()];
}

// 항목마다 몇 명(기기)이 골랐는지
function countDevices(rows, pick) {
  const m = new Map();
  for (const r of rows) for (const id of new Set(pick(r))) { if (!m.has(id)) m.set(id, new Set()); m.get(id).add(r.device); }
  return [...m].map(([id, s]) => ({ id, n: s.size }));
}

const top = (list, names, k = 3) => list
  .filter((x) => names.has(x.id) && x.n >= MIN_RANK) // 사전에 없는 이름은 버린다
  .sort((a, b) => b.n - a.n || a.id.localeCompare(b.id))
  .slice(0, k)
  .map((x) => ({ id: x.id, name: names.get(x.id), n: x.n }));

/**
 * @param events  { at(ms), device, kind, age, gender, meal_budget, recipes[], have[] }
 * @param catalog { recipes: Map(id→이름), ingredients: Map(id→이름) }
 * @param today   분석하는 날(한국 날짜). "어제"는 그 전날이다.
 */
export function computeStats(events, catalog, today) {
  const yesterday = prevDay(today), y0 = kstStart(yesterday), y1 = kstStart(today);
  const since = (days) => events.filter((e) => e.at >= y1 - days * DAY && e.at < y1);
  const plans = (rows) => rows.filter((e) => e.kind === "plan");

  // ① 어제 하루
  const yPlans = plans(events.filter((e) => e.at >= y0 && e.at < y1));
  const yesterdayStat = {
    day: yesterday,
    people: new Set(yPlans.map((e) => e.device)).size,
    meals: latestPerDevice(yPlans).reduce((s, e) => s + e.recipes.length, 0),
    topMenus: top(countDevices(yPlans, (e) => e.recipes), catalog.recipes),
  };

  // ② 최근 7일 좋아요 많은 메뉴: 기기마다 메뉴별 마지막 행동이 '켬'인 것만 센다
  const last = new Map();
  for (const e of since(7).filter((e) => e.kind !== "plan").sort((a, b) => a.at - b.at)) last.set(`${e.device}|${e.recipes[0]}`, e);
  const liked = [...last.values()].filter((e) => e.kind === "fav");
  const likes = top(countDevices(liked, (e) => e.recipes), catalog.recipes);

  // ③ 최근 7일 냉장고에 가장 많이 있는 재료 (사람마다 최근 식단 하나 기준)
  const week = latestPerDevice(plans(since(7)));
  const have = top(countDevices(week, (e) => e.have), catalog.ingredients);

  // ④ 최근 30일 연령·성별 한 끼 예산 평균 (5명 미만 묶음은 숨김)
  const month = latestPerDevice(plans(since(30)).filter((e) => e.age && e.gender && e.meal_budget));
  const groups = new Map();
  for (const e of month) { const k = `${e.age}|${e.gender}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e.meal_budget); }
  const budgets = [...groups]
    .filter(([, v]) => v.length >= MIN_GROUP)
    .map(([k, v]) => { const [age, gender] = k.split("|"); return { age, gender, n: v.length, avg: Math.round(v.reduce((s, x) => s + x, 0) / v.length / 100) * 100 }; })
    .sort((a, b) => a.age.localeCompare(b.age) || a.gender.localeCompare(b.gender));

  return {
    today, yesterday: yesterdayStat, likes, have, budgets,
    windows: { likes: "최근 7일", have: "최근 7일", budgets: "최근 30일" },
    hidden: { budgetGroups: groups.size - budgets.length },
    formula: {
      budget: "한 끼 예산 = 장보기 예산 ÷ 끼니 수 ÷ 인원(아이는 0.5명). 묶음 평균은 사람마다 가장 최근 값 하나로 계산하고 100원 단위로 반올림",
      count: "사람 수는 기기 수로 센다. 같은 기기가 여러 번 해도 한 번",
    },
  };
}
