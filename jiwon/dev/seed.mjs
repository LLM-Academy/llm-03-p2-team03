// 예시(가짜) 사용자 60명의 기록. 기기 번호가 demo- 로 시작해서 진짜 기록과 구별된다.
import { clean, AGES } from "../supabase/functions/_shared/rules.js";

export async function seedSample(store, catalog, now) {
  let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31); // 매번 같은 결과
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const recipeIds = [...catalog.recipes.keys()], fridge = ["egg", "kimchi", "tofu", "onion", "leek", "potato", "ramen", "spam", "tuna", "mandu"], H = 3600e3;
  let n = 0;
  for (let u = 0; u < 60; u++) {
    const device = `demo-${String(u).padStart(4, "0")}`;
    const age = rnd() < 0.85 ? pick(AGES.slice(0, 3)) : null;
    const pref = recipeIds.slice(u % 7 * 3, u % 7 * 3 + 12); // 비슷한 사람끼리 비슷한 메뉴
    for (let k = 0, times = 1 + Math.floor(rnd() * 3); k < times; k++) {
      const e = clean({ device, kind: "plan", age, mealBudget: 3000 + Math.round(rnd() * 8) * 500 + (age === "30대" ? 500 : 0),
        recipes: Array.from({ length: 3 + Math.floor(rnd() * 5) }, () => pick(pref)), have: fridge.filter(() => rnd() < 0.35) });
      await store.addEvent(e, now - (24 + Math.floor(rnd() * 19 * 24)) * H); n++;
    }
    // 어제 식단 짠 사람 14명
    if (u < 14) { await store.addEvent(clean({ device, kind: "plan", age, mealBudget: 5000, recipes: [pick(pref), pick(pref), recipeIds[0]], have: ["egg", "kimchi"] }), now - (10 + u % 10) * H); n++; }
    if (rnd() < 0.6) { const r = pick(pref.slice(0, 4)); await store.addEvent(clean({ device, kind: "fav", recipes: [r] }), now - Math.floor(24 + rnd() * 5 * 24) * H); n++; }
  }
  return n;
}
