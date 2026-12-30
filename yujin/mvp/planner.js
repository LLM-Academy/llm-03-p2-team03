/* 뭐해먹장 계산 엔진. 화면과 AI 없이 혼자 돌아가며, 예산과 알레르기는 여기서만 판단한다. */
(function (root) {
  "use strict";
  const DIET = { "채식": ["소고기", "돼지고기", "닭고기", "생선", "해산물", "달걀"], "돼지고기 제외": ["돼지고기"], "소고기 제외": ["소고기"] };
  const ALLERGENS = ["달걀", "우유", "밀", "대두", "땅콩", "견과류", "갑각류", "생선", "조개류", "참깨", "소고기", "돼지고기", "닭고기", "오징어", "토마토", "메밀", "복숭아", "아황산류"];
  const ALIAS = { "계란": "달걀", "난류": "달걀", "콩": "대두", "밀가루": "밀", "참기름": "참깨", "새우": "갑각류", "게": "갑각류", "파": "대파", "돼지": "돼지고기", "닭": "닭고기", "소": "소고기", "쇠고기": "소고기", "한우": "소고기", "조개": "조개류", "문어": "오징어", "주꾸미": "오징어", "아황산": "아황산류", "이산화황": "아황산류" };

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
    // 도구가 둘 이상인 요리는 "찜기, 냄비"처럼 적혀 있고, 모두 있어야 만들 수 있다.
    const lack = r.tool.split(", ").filter((t) => !(c.tools || []).includes(t));
    if (lack.length) return `${lack.join(", ")} 없음`;
    if (r.minutes > (c.maxMinutes || 999)) return `${r.minutes}분 걸림`;
    const s = r.seasonings.find((x) => !(c.pantry || []).includes(x));
    if (s) return `${ix.sea[s].name} 없음`;
    return null;
  }

  // 필요한 양을 판매 단위로 올림해 실제 낼 돈을 계산한다. 이미 산 것은 먼저 쓰고 다시 값을 매기지 않는다.
  // lean이면 금액만 센다. 식단을 고를 때 수만 번 부르므로 품목 목록을 만들지 않는다.
  function basket(menu, data, c, ix, lean) {
    ix = ix || index(data);
    const need = {}, people = c.people || 1, bought = c.bought || {}, prices = c.prices || {}, have = c.have || [];
    // 집에 있다고 고른 재료는 넉넉히 있다고 보고 사지 않는다.
    for (const r of menu) for (const x of r.ingredients) if (!have.includes(x.ingredient_id)) need[x.ingredient_id] = (need[x.ingredient_id] || 0) + x.grams * people;
    const items = [], spent = Object.values(bought).reduce((s, b) => s + b.packs * b.price, 0);
    let more = 0, waste = 0;
    for (const id of Object.keys(bought).length ? new Set([...Object.keys(need), ...Object.keys(bought)]) : Object.keys(need)) {
      const i = ix.ing[id], g = need[id] || 0, had = bought[id] ? bought[id].packs : 0;
      const price = prices[id] != null ? prices[id] : i.price;
      const packs = Math.max(0, Math.ceil((g - had * i.pack_g) / i.pack_g - 1e-9));
      const left = (packs + had) * i.pack_g - g;
      more += packs * price;
      waste += left / i.pack_g * price;
      if (!lean) items.push({ id, name: i.name, zone: i.zone, stall: i.stall, pack: i.pack_label, needG: g, leftG: left, packs, had, price, changed: prices[id] != null, cost: packs * price, paid: bought[id] ? bought[id].packs * bought[id].price : 0, source: i.source, assumption: i.assumption, unused: g === 0 });
    }
    return { items, spent, more, total: spent + more, waste };
  }

  // 같은 메뉴가 겹치거나 단백질 재료가 없는 끼니에는 벌점을 준다. thrift는 예산이 빠듯할 때 쓰는 값싼 기준이다.
  const PROTEIN = ["tofu", "egg", "pork", "chicken", "mackerel", "shrimp", "soybean", "beef", "ham", "tuna", "crabstick", "fishcake", "cutlass", "croaker", "squid", "octopus", "crab", "clam", "mussel", "mussel_shell", "abalone", "pork_rib", "pollack", "oyster", "cockle", "mandu", "spam", "vienna", "bacon", "nugget"];

  // 자리마다 어울리는 메뉴만 놓는다. c.kinds가 없으면 모든 자리를 끼니로 본다.
  const fits = (r, kind) => !kind || (r.fits || ["meal"]).includes(kind);
  const kindAt = (c, i) => (c.kinds || [])[i];

  // 메뉴마다 한 번만 살펴보고 적어 둔다.
  const seen = new WeakMap(), hasProtein = (r) => { if (!seen.has(r)) seen.set(r, r.ingredients.some((x) => PROTEIN.includes(x.ingredient_id) && x.grams >= 20)); return seen.get(r); };

  function score(menu, data, c, ix, thrift) {
    const b = basket(menu, data, c, ix, true), count = {};
    menu.forEach((r) => { count[r.recipe_id] = (count[r.recipe_id] || 0) + 1; });
    const repeat = Object.values(count).reduce((s, n) => s + (n - 1) * n / 2, 0);
    const likes = menu.filter((r) => (c.likes || []).some((l) => r.style === l || r.taste === l)).length;
    // 고른 맛은 값 차이보다 앞세우되, 같은 메뉴가 겹치는 것보다는 뒤에 둔다. 예산은 언제나 지킨다.
    const liked = menu.filter((r) => (r.themes || []).some((t) => (c.themes || []).includes(t))).length;
    if (thrift) return { b, value: b.total + b.waste * 0.01 };
    // 집에 있다고 고른 재료는 종류마다 한 번은 쓰게 한다. 같은 메뉴가 겹치는 것보다는 뒤에 두고, 양념처럼 조금 드는 것은 세지 않는다.
    const used = (c.have || []).filter((id) => menu.some((r) => r.ingredients.some((x) => x.ingredient_id === id && x.grams >= 20))).length;
    const plain = menu.filter((r) => !hasProtein(r)).length;
    return { b, value: b.more + b.waste * 0.4 + repeat * 20000 + plain * 2500 - likes * 1500 - liked * 12000 - used * 12000 };
  }

  // 넓이를 제한한 탐색(beam search). 같은 조건이면 언제나 같은 답이 나온다.
  function search(n, pool, data, c, ix, fixed, thrift) {
    let beam = [{ menu: fixed.slice(), start: {} }];
    while (beam.length && beam[0].menu.length < n) {
      const next = [], kind = kindAt(c, beam[0].menu.length) || "";
      for (const b of beam) for (let k = b.start[kind] || 0; k < pool.length; k++) {
        if (!fits(pool[k], kind)) continue;
        const menu = [...b.menu, pool[k]], s = score(menu, data, c, ix, thrift);
        if (s.b.total <= c.budget) next.push({ menu, start: { ...b.start, [kind]: k }, value: s.value });
      }
      next.sort((a, z) => a.value - z.value);
      beam = next.slice(0, 80);
    }
    return beam.length ? beam[0].menu : null;
  }

  // 한 자리만 비운 식단에 메뉴 하나를 넣었을 때의 점수를 빠르게 어림한다. score와 식이 같고, 더하는 순서만 달라 소수점 끝이 다를 수 있다.
  function guess(rest, c, ix) {
    const need = {}, count = new Map(), people = c.people || 1, bought = c.bought || {}, prices = c.prices || {}, have = c.have || [], home = new Set();
    const uses = (r) => r.ingredients.filter((x) => x.grams >= 20 && have.includes(x.ingredient_id)).map((x) => x.ingredient_id);
    const extra = (r) => (hasProtein(r) ? 0 : 2500) - ((c.likes || []).some((l) => r.style === l || r.taste === l) ? 1500 : 0) - ((r.themes || []).some((t) => (c.themes || []).includes(t)) ? 12000 : 0);
    const cost = (id, g) => { const i = ix.ing[id], had = bought[id] ? bought[id].packs : 0, price = prices[id] != null ? prices[id] : i.price, packs = Math.max(0, Math.ceil((g - had * i.pack_g) / i.pack_g - 1e-9)); return packs * price + ((packs + had) * i.pack_g - g) / i.pack_g * price * 0.4; };
    const add = (to, r) => { for (const x of r.ingredients) if (!have.includes(x.ingredient_id)) to[x.ingredient_id] = (to[x.ingredient_id] || 0) + x.grams * people; return to; };
    let base = 0;
    for (const r of rest) { add(need, r); base += (count.get(r.recipe_id) || 0) * 20000 + extra(r); count.set(r.recipe_id, (count.get(r.recipe_id) || 0) + 1); uses(r).forEach((id) => home.add(id)); }
    for (const id of new Set([...Object.keys(need), ...Object.keys(bought)])) base += cost(id, need[id] || 0);
    base -= home.size * 12000;
    return (r) => {
      let v = base + (count.get(r.recipe_id) || 0) * 20000 + extra(r); const more = add({}, r);
      for (const id in more) v += cost(id, (need[id] || 0) + more[id]) - (need[id] || bought[id] ? cost(id, need[id] || 0) : 0);
      return v - new Set(uses(r).filter((id) => !home.has(id))).size * 12000;
    };
  }

  // 끼니가 많으면 위의 탐색만으로는 같은 메뉴가 몰린다. 한 끼씩 바꿔 보며 점수가 나아질 때만 바꾼다.
  function spreadOut(menu, kept, pool, data, c, ix) {
    let best = menu, value = score(menu, data, c, ix).value;
    for (let pass = 0; pass < 6; pass++) {
      const before = value;
      for (let k = kept; k < menu.length; k++) { const near = guess(best.filter((_, i) => i !== k), c, ix); for (const r of pool) {
        if (!fits(r, kindAt(c, k)) || near(r) > value + 1) continue; // 나아질 가망이 없으면 건너뛴다
        const next = best.slice(); next[k] = r;
        const s = score(next, data, c, ix);
        if (s.b.total <= c.budget && s.value < value) { best = next; value = s.value; }
      } }
      if (value === before) break;
    }
    return best;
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
    if (menu.length > 7) menu = spreadOut(menu, fixed.every((r, i) => menu[i] === r) ? Math.min(fixed.length, menu.length) : 0, from, data, c, ix);
    const b = basket(menu, data, c, ix);
    return { menu, meals: menu.length, asked: c.meals, short: menu.length < c.meals, blocked, poolSize: pool.length, unknown, budget: c.budget, remain: c.budget - b.total, ...b };
  }

  // 한 끼만 바꾼다. 나머지 끼니는 그대로 둔다.
  function swap(data, c, menuIds, at) {
    const ix = index(data), keep = menuIds.filter((_, i) => i !== at).map((id) => data.recipes.find((r) => r.recipe_id === id));
    const options = data.recipes.filter((r) => r.recipe_id !== menuIds[at] && fits(r, kindAt(c, at)) && !(c.avoid || []).includes(r.recipe_id) && !blockReason(r, data, c, ix))
      .map((r) => { const menu = keep.slice(); menu.splice(at, 0, r); return { menu, ...score(menu, data, c, ix) }; })
      .filter((o) => o.b.total <= c.budget).sort((a, z) => a.value - z.value);
    if (!options.length) return null;
    const o = options[0];
    return { ...plan(data, { ...c, meals: 0 }), menu: o.menu, meals: o.menu.length, asked: c.meals, short: o.menu.length < c.meals, remain: c.budget - o.b.total, ...basket(o.menu, data, c, ix) };
  }

  // 두 장보기 목록의 차이. 집에 있는 재료는 목록에 없으므로 세지 않고, 이미 샀지만 안 쓰게 된 재료는 빠진 것으로 센다.
  function listDiff(before, after) {
    const packs = (l) => new Map(l.filter((i) => !i.unused).map((i) => [i.id, i.packs + i.had])), a = packs(before), b = packs(after);
    return { added: [...b.keys()].filter((id) => !a.has(id)), removed: [...a.keys()].filter((id) => !b.has(id)), packs: [...b].reduce((s, [id, n]) => s + (a.has(id) ? Math.abs(n - a.get(id)) : 0), 0) };
  }

  // 시장에 없는 재료(gone)가 든 끼니만 바꾼다. 나머지 끼니는 그대로 두고, 지금 장보기 목록이 가장 덜 바뀌는 메뉴를 고른다.
  // 견주는 순서: 같은 메뉴가 덜 겹침 → 더해지고 빠지는 품목 수 → 새로 살 품목 수 → 봉지 수 → 평소 점수. 예산 안에 없으면 null.
  function replace(data, c, menuIds, gone) {
    const ix = index(data), all = { ...c, soldOut: [...(c.soldOut || []), gone] }, old = menuIds.map((id) => data.recipes.find((r) => r.recipe_id === id));
    if (old.some((r) => !r)) return null;
    const has = (r) => r.ingredients.some((x) => x.ingredient_id === gone), at = old.map((r, i) => has(r) ? i : -1).filter((i) => i >= 0);
    // 없는 재료가 목록에서 빠지는 것은 어느 메뉴를 골라도 같으므로 세지 않는다.
    const before = basket(old, data, c, ix).items.filter((i) => i.id !== gone), pool = data.recipes.filter((r) => !(c.avoid || []).includes(r.recipe_id) && !blockReason(r, data, all, ix));
    const rate = (menu) => {
      const now = menu.filter(Boolean), s = score(now, data, all, ix); if (s.b.total > c.budget) return null;
      const d = listDiff(before, basket(now, data, all, ix).items.filter((i) => i.id !== gone));
      return { menu, key: [now.length - new Set(now).size, d.added.length + d.removed.length, d.added.length, d.packs, s.value] };
    };
    const order = (a, z) => { for (let i = 0; i < a.key.length; i++) if (a.key[i] !== z.key[i]) return a.key[i] - z.key[i]; return 0; };
    const put = (menu, i, r) => { const m = menu.slice(); m[i] = r; return rate(m); };
    let beam = [rate(old.map((r) => has(r) ? null : r))].filter(Boolean);
    for (const i of at) beam = beam.flatMap((b) => pool.filter((r) => fits(r, kindAt(c, i))).map((r) => put(b.menu, i, r)).filter(Boolean)).sort(order).slice(0, 30);
    if (!beam.length) return null;
    // 바꾼 끼니를 하나씩 다시 견줘, 목록이 덜 바뀌는 쪽이 있으면 옮긴다.
    let best = beam[0];
    for (let pass = 0, moved = at.length > 1; moved && pass < 4; pass++) {
      moved = false;
      for (const i of at) for (const r of pool) if (fits(r, kindAt(c, i))) { const t = put(best.menu, i, r); if (t && order(t, best) < 0) { best = t; moved = true; } }
    }
    const b = basket(best.menu, data, all, ix);
    return { ...plan(data, { ...all, meals: 0 }), menu: best.menu, meals: best.menu.length, asked: c.meals, short: best.menu.length < c.meals, remain: c.budget - b.total, ...b };
  }

  // 배달보다 아낀 금액. 배달 한 끼 금액 × 끼니 수 × 인원 − 장보기 금액. 더 썼으면 음수 그대로 돌려준다.
  function savings(base, meals, people, cost) {
    const delivery = base * meals * people;
    return { delivery, cost, saved: delivery - cost };
  }

  // 끼니마다 드는 돈. 재료값을 그 재료를 쓰는 양대로 나눠, 끼니를 모두 더하면 총액이 된다(남는 재료값도 들어간다).
  // 샀지만 바뀐 식단에 안 쓰는 재료값은 어느 끼니에도 넣지 않고 other로 돌려준다.
  function mealCosts(menu, items, people) {
    const n = people || 1, exact = menu.map(() => 0);
    let other = 0;
    for (const i of items) {
      const cost = i.paid + i.cost;
      if (i.unused) { other += cost; continue; }
      menu.forEach((r, k) => { for (const x of r.ingredients) if (x.ingredient_id === i.id) exact[k] += cost * x.grams * n / i.needG; });
    }
    // 원 단위로 맞추되 합계가 어긋나지 않게, 버린 소수가 큰 끼니부터 1원씩 더한다.
    const costs = exact.map(Math.floor), rest = Math.round(exact.reduce((s, v) => s + v, 0)) - costs.reduce((s, v) => s + v, 0);
    exact.map((v, k) => [v - costs[k], k]).sort((a, z) => z[0] - a[0] || a[1] - z[1]).slice(0, rest).forEach(([, k]) => { costs[k] += 1; });
    return { costs, other };
  }

  // 같은 양을 같은 날 대형유통에서 살 때와 견준다. 두 값이 다 있는 재료만 더하고, 없는 재료는 이름을 돌려준다.
  function compareMart(items, data) {
    const ix = index(data), out = { market: 0, mart: 0, names: [], missing: [] };
    for (const i of items) {
      if (i.unused) continue;
      const g = ix.ing[i.id], n = i.packs + i.had;
      if (!g.mart_price) { out.missing.push(g.name); continue; }
      out.market += g.price * n; out.mart += g.mart_price * n; out.names.push(g.name);
    }
    return out;
  }

  // 지난주보다 조사값이 내린 재료의 차이. 지난주 값이 없거나 오르면 0.
  function drop(data, id) {
    const g = data.ingredients.find((i) => i.ingredient_id === id);
    return g && g.prev_price > g.price ? g.prev_price - g.price : 0;
  }

  // 재료값의 출처를 조사한 곳과 날짜가 같은 것끼리 묶는다. 부전시장 값과 아닌 값을 섞어 말하지 않게 한다.
  function origins(items, data) {
    const ix = index(data), out = [];
    for (const i of items) {
      const g = ix.ing[i.id];
      if (i.unused || i.changed) continue;
      const same = out.find((o) => o.origin === g.origin && o.date === g.price_date);
      if (same) same.names.push(g.name); else out.push({ origin: g.origin, date: g.price_date, names: [g.name] });
    }
    return out;
  }

  function monthly(base, people, weeks) {
    const list = weeks.map((w) => ({ week: w.week, meals: w.meals, ...savings(base, w.meals, people, w.spent) }));
    const sum = (k) => list.reduce((s, w) => s + w[k], 0);
    return { weeks: list, meals: sum("meals"), cost: sum("cost"), delivery: sum("delivery"), saved: sum("saved") };
  }

  // 한 끼 추천에 드는 주방도구. 썰거나 다지는 단계가 있으면 도마를 더한다[가정: 조리 순서 글로 판단].
  const CUT = /썰|썬다|썬 |다지|다져|자르|잘라|토막|저며|채 ?친/;
  const toolsOf = (r) => [...(r.steps.some((s) => CUT.test(s)) ? ["도마"] : []), ...r.tool.split(", ")];

  // 한 끼 추천 순위. 못 먹는 것·없는 도구·없는 양념이 든 메뉴는 먼저 빼고, 남은 메뉴에 100점 만점으로 점수를 매긴다.
  //   가진 재료 50점 = 50 × (집에 있는 재료 수 ÷ 재료 수)
  //   추가 구매 비용 30점 = 30 × (가장 비싼 메뉴 − 이 메뉴) ÷ (가장 비싼 메뉴 − 가장 싼 메뉴). 판매 단위로 사야 하는 값이다.
  //   주방도구 20점 = 20 × (가장 많은 도구 수 − 이 메뉴) ÷ (가장 많은 도구 수 − 가장 적은 도구 수)
  // 점수가 같으면 추가 비용이 적은 것, 그다음 자료 순서. 같은 조건이면 언제나 같은 순서가 나온다.
  const WEIGHT = { have: 50, cost: 30, tools: 20 };
  function rank(data, c, w) {
    w = w || WEIGHT;
    const ix = index(data), have = c.have || [];
    const rows = data.recipes.filter((r) => !blockReason(r, data, c, ix)).map((r, order) => {
      const b = basket([r], data, { people: c.people, have, prices: c.prices }, ix);
      return { r, order, own: r.ingredients.filter((x) => have.includes(x.ingredient_id)).map((x) => x.ingredient_id), need: r.ingredients.length, extra: b.more, buy: b.items.filter((i) => i.packs > 0), tools: toolsOf(r) };
    });
    if (!rows.length) return [];
    const lo = (f) => Math.min(...rows.map(f)), hi = (f) => Math.max(...rows.map(f));
    const part = (v, a, z) => z === a ? 1 : (z - v) / (z - a);
    const c0 = lo((x) => x.extra), c1 = hi((x) => x.extra), t0 = lo((x) => x.tools.length), t1 = hi((x) => x.tools.length);
    for (const x of rows) {
      x.score = { have: w.have * (x.need ? x.own.length / x.need : 1), cost: w.cost * part(x.extra, c0, c1), tools: w.tools * part(x.tools.length, t0, t1) };
      x.total = Math.round((x.score.have + x.score.cost + x.score.tools) * 1000) / 1000;
    }
    return rows.sort((a, z) => z.total - a.total || a.extra - z.extra || a.order - z.order);
  }

  const api = { rank, toolsOf, WEIGHT, fits, savings, monthly, mealCosts, compareMart, drop, origins, plan, swap, replace, listDiff, basket, blockReason, unknownWords, ALLERGENS, DIET };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Planner = api;
})(typeof window !== "undefined" ? window : globalThis);
