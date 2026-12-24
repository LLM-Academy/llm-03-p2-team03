/* 뭐해먹장 계산 엔진. 화면과 AI 없이 혼자 돌아가며, 예산과 알레르기는 여기서만 판단한다. */
(function (root) {
  "use strict";
  const DIET = { "채식": ["돼지고기", "닭고기", "생선", "해산물", "달걀"], "돼지고기 제외": ["돼지고기"], "소고기 제외": ["소고기"] };
  const ALLERGENS = ["달걀", "우유", "밀", "대두", "땅콩", "견과류", "갑각류", "생선", "조개류", "참깨"];
  const ALIAS = { "계란": "달걀", "난류": "달걀", "콩": "대두", "밀가루": "밀", "참기름": "참깨", "새우": "갑각류", "게": "갑각류", "파": "대파", "돼지": "돼지고기", "닭": "닭고기" };

  const words = (t) => String(t || "").split(/[,\s/·]+/).map((w) => w.trim()).filter(Boolean);

  function index(data) {
    return {
      ing: Object.fromEntries(data.ingredients.map((i) => [i.ingredient_id, i])),
      sea: Object.fromEntries(data.seasonings.map((s) => [s.seasoning_id, s])),
    };
  }

  // 직접 쓴 말이 데이터의 이름이나 알레르기 분류와 맞는지 본다. 모르는 말은 숨기지 않고 돌려준다.
  function matchWord(word, item) {
    const w = ALIAS[word] || word;
    return item.allergens.includes(w) || item.kind === w || item.name === w || (w.length >= 2 && item.name.includes(w));
  }

  function unknownWords(data, text) {
    const items = [...data.ingredients, ...data.seasonings];
    return words(text).filter((w) => !ALLERGENS.includes(ALIAS[w] || w) && !items.some((i) => matchWord(w, i)));
  }

  // 레시피를 쓸 수 없는 까닭을 돌려준다. null이면 쓸 수 있다.
  function blockReason(r, data, c, ix) {
    ix = ix || index(data);
    const parts = [...r.ingredients.map((x) => ix.ing[x.ingredient_id]), ...r.seasonings.map((s) => ix.sea[s])];
    for (const p of parts) {
      const a = (c.allergies || []).find((x) => p.allergens.includes(x));
      if (a) return `${a} 알레르기 (${p.name})`;
      const w = [...words(c.allergyText), ...words(c.dislikeText)].find((x) => matchWord(x, p));
      if (w) return `${w} 제외 (${p.name})`;
      const d = (c.diets || []).find((x) => (DIET[x] || []).includes(p.kind));
      if (d) return `${d} (${p.name})`;
    }
    const out = r.ingredients.find((x) => (c.soldOut || []).includes(x.ingredient_id));
    if (out) return `${ix.ing[out.ingredient_id].name} 뺌`;
    if (!(c.tools || []).includes(r.tool)) return `${r.tool} 없음`;
    if (r.minutes > (c.maxMinutes || 999)) return `${r.minutes}분 걸림`;
    const s = r.seasonings.find((x) => !(c.pantry || []).includes(x));
    if (s) return `${ix.sea[s].name} 없음`;
    return null;
  }

  // 필요한 양을 판매 단위로 올림해 실제 낼 돈을 계산한다. 이미 산 것은 먼저 쓰고 다시 값을 매기지 않는다.
  function basket(menu, data, c, ix) {
    ix = ix || index(data);
    const need = {}, people = c.people || 1, bought = c.bought || {}, prices = c.prices || {};
    for (const r of menu) for (const x of r.ingredients) need[x.ingredient_id] = (need[x.ingredient_id] || 0) + x.grams * people;
    const items = [], spent = Object.values(bought).reduce((s, b) => s + b.packs * b.price, 0);
    let more = 0, waste = 0;
    for (const id of new Set([...Object.keys(need), ...Object.keys(bought)])) {
      const i = ix.ing[id], g = need[id] || 0, had = bought[id] ? bought[id].packs : 0;
      const price = prices[id] != null ? prices[id] : i.price;
      const packs = Math.max(0, Math.ceil((g - had * i.pack_g) / i.pack_g - 1e-9));
      const left = (packs + had) * i.pack_g - g;
      more += packs * price;
      waste += left / i.pack_g * price;
      items.push({ id, name: i.name, zone: i.zone, stall: i.stall, pack: i.pack_label, needG: g, leftG: left, packs, had, price, changed: prices[id] != null, cost: packs * price, paid: bought[id] ? bought[id].packs * bought[id].price : 0, source: i.source, assumption: i.assumption, unused: g === 0 });
    }
    return { items, spent, more, total: spent + more, waste };
  }

  // 같은 메뉴가 겹치거나 단백질 재료가 없는 끼니에는 벌점을 준다. thrift는 예산이 빠듯할 때 쓰는 값싼 기준이다.
  const PROTEIN = ["tofu", "egg", "pork", "chicken", "mackerel", "shrimp"];

  function score(menu, data, c, ix, thrift) {
    const b = basket(menu, data, c, ix), count = {};
    menu.forEach((r) => { count[r.recipe_id] = (count[r.recipe_id] || 0) + 1; });
    const repeat = Object.values(count).reduce((s, n) => s + (n - 1) * n / 2, 0);
    const likes = menu.filter((r) => (c.likes || []).some((l) => r.style === l || r.taste === l)).length;
    if (thrift) return { b, value: b.total + b.waste * 0.01 };
    const plain = menu.filter((r) => !r.ingredients.some((x) => PROTEIN.includes(x.ingredient_id))).length;
    return { b, value: b.more + b.waste * 0.4 + repeat * 20000 + plain * 2500 - likes * 1500 };
  }

  // 넓이를 제한한 탐색(beam search). 같은 조건이면 언제나 같은 답이 나온다.
  function search(n, pool, data, c, ix, fixed, thrift) {
    let beam = [{ menu: fixed.slice(), start: 0 }];
    while (beam.length && beam[0].menu.length < n) {
      const next = [];
      for (const b of beam) for (let k = b.start; k < pool.length; k++) {
        const menu = [...b.menu, pool[k]], s = score(menu, data, c, ix, thrift);
        if (s.b.total <= c.budget) next.push({ menu, start: k, value: s.value });
      }
      next.sort((a, z) => a.value - z.value);
      beam = next.slice(0, 80);
    }
    return beam.length ? beam[0].menu : null;
  }

  function plan(data, c, fixedIds) {
    const ix = index(data), blocked = [], pool = [];
    for (const r of data.recipes) {
      const why = blockReason(r, data, c, ix);
      if (why) blocked.push({ name: r.name, why }); else pool.push(r);
    }
    const unknown = unknownWords(data, c.allergyText);
    const usable = pool.filter((r) => !(c.avoid || []).includes(r.recipe_id));
    const from = usable.length ? usable : pool;
    const fixed = (fixedIds || []).map((id) => pool.find((r) => r.recipe_id === id)).filter(Boolean).slice(0, c.meals);
    let menu = null, n = c.meals;
    if (pool.length) for (; n > 0 && !menu; n--) {
      menu = search(n, from, data, c, ix, fixed.slice(0, n));
      if (!menu && fixed.length) menu = search(n, from, data, c, ix, []);
      if (!menu) menu = search(n, pool, data, c, ix, [], true);
      if (menu) break;
    }
    menu = menu || [];
    const b = basket(menu, data, c, ix);
    return { menu, meals: menu.length, asked: c.meals, short: menu.length < c.meals, blocked, poolSize: pool.length, unknown, budget: c.budget, remain: c.budget - b.total, ...b };
  }

  // 한 끼만 바꾼다. 나머지 끼니는 그대로 둔다.
  function swap(data, c, menuIds, at) {
    const ix = index(data), keep = menuIds.filter((_, i) => i !== at).map((id) => data.recipes.find((r) => r.recipe_id === id));
    const options = data.recipes.filter((r) => r.recipe_id !== menuIds[at] && !(c.avoid || []).includes(r.recipe_id) && !blockReason(r, data, c, ix))
      .map((r) => { const menu = keep.slice(); menu.splice(at, 0, r); return { menu, ...score(menu, data, c, ix) }; })
      .filter((o) => o.b.total <= c.budget).sort((a, z) => a.value - z.value);
    if (!options.length) return null;
    const o = options[0];
    return { ...plan(data, { ...c, meals: 0 }), menu: o.menu, meals: o.menu.length, asked: c.meals, short: o.menu.length < c.meals, remain: c.budget - o.b.total, ...o.b };
  }

  // 배달보다 아낀 금액. 배달 한 끼 금액 × 끼니 수 × 인원 − 장보기 금액. 더 썼으면 음수 그대로 돌려준다.
  function savings(base, meals, people, cost) {
    const delivery = base * meals * people;
    return { delivery, cost, saved: delivery - cost };
  }

  function monthly(base, people, weeks) {
    const list = weeks.map((w) => ({ week: w.week, meals: w.meals, ...savings(base, w.meals, people, w.spent) }));
    const sum = (k) => list.reduce((s, w) => s + w[k], 0);
    return { weeks: list, meals: sum("meals"), cost: sum("cost"), delivery: sum("delivery"), saved: sum("saved") };
  }

  const api = { savings, monthly, plan, swap, basket, blockReason, unknownWords, ALLERGENS, DIET };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Planner = api;
})(typeof window !== "undefined" ? window : globalThis);
