// AI가 부르는 도구 4개: 블로그 검색, 중복 메뉴 찾기, 가격 계산, 레시피 검사. 판단은 모두 코드가 한다.
const { loadApp, Planner } = require("./app-data");

const SIMILAR = 0.8; // [가설] 재료가 이 비율 이상 겹치고 종류가 같으면 비슷한 메뉴

// 한 글자 재료는 다른 낱말에 섞여 나온다. 지우고 난 뒤에도 남아 있어야 그 재료 글로 본다
const NOT_THIS = {
  굴: ["굴소스", "굴 소스", "굴비", "얼굴", "동굴", "굴러", "굴림"],
  김: ["김치", "김장", "튀김", "김이 모락"],
  무: ["무침", "무료", "나무", "너무", "무엇", "무조건", "무게"],
  배: ["배추", "배달", "택배", "배불", "배우", "배송"],
};

// 조리 순서에서 재료를 달리 부르는 말
const ALIASES = {
  계란: "egg", 에그: "egg", 통깨: "sesame_seed", 검은깨: "sesame_seed", 깨: "sesame_seed", 청고추: "green_chili", "청, 홍고추": "red_chili", 가는파: "scallion",
  새우살: "shrimp", 기름: "oil", 돼지고기: "pork", 등갈비: "pork_rib", 닭: "chicken", 생닭: "chicken", 닭가슴살: "chicken", 쇠고기: "beef", 소고기: "beef",
  정종: "rice_wine", 청주: "rice_wine", 맛술: "rice_wine", 참치: "tuna", 맛살: "crabstick", 홍합: "mussel", 콩: "soybean", 치즈: "cheese", 만두: "mandu",
  스팸: "spam", 소시지: "vienna", 너겟: "nugget", 우동: "udon", 우동면: "udon", 묵은지: "kimchi", 미역: "seaweed",
};
// 재료표에 없는데 알레르기가 있을 수 있는 말. 조리 순서에 있으면 보류한다
const NOT_IN_TABLE = ["부침가루", "빵가루", "두유", "생크림", "요거트", "들깨", "잣", "메밀", "어간장", "참치액"];
// 블로그 제목에서 찾을 짧은 이름
const SEARCH_NAME = { 마른미역: "미역", 깐홍합: "홍합" };

// 재료 이름처럼 보이지만 아닌 말, 또는 더 정확한 말로 바꿀 말
const REPHRASE = [
  [/김이 (오|나|올)|한 김|배(도록|게|어|면|를 갈라| 모양)|기름(기|진| 뺀|을 (제거|빼))|갖가지|가지(런|고 )|다이아몬드|전분(기)?을 (제거|빼)|(가지|나박)김치/g, " "],
  [/배추김치/g, "김치"], [/멸치액젓/g, "액젓"], [/토마토 ?케첩/g, "케첩"], [/감자 ?전분/g, "전분"],
];
// 목록에 오른쪽 재료가 있으면 왼쪽 이름은 그 재료를 줄여 부른 말로 본다
const SHORT_FOR = { oil: ["perilla_oil", "olive_oil", "sesame", "butter"], pork: ["pork_rib", "bacon", "ham"], mussel: ["mussel_shell"], vienna: ["spam"], tomato: ["cherry_tomato"], napa: ["eolgari", "big_napa"], big_napa: ["eolgari", "napa"], mussel_shell: ["mussel"] };

const key = (name) => String(name).replace(/\s+/g, "");

function createTools({ search, today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), data = loadApp() }) {
  const seen = new Map(); // 이번 실행에서 검색된 글 (url → 글). 출처는 여기 있는 것만 인정한다
  const ing = new Map(data.ingredients.map((i) => [i.ingredient_id, i]));
  const sea = new Map(data.seasonings.map((s) => [s.seasoning_id, s]));
  const allowed = (k) => new Set(data.recipes.map((r) => r[k]).filter(Boolean));
  const tools = new Set(data.recipes.flatMap((r) => r.tool.split(", ")));
  const styles = allowed("style"), tastes = allowed("taste");

  // 조리 순서 글에 나오는 재료·양념 id. 긴 이름부터 지워서 "굴소스"가 "굴"로 잡히지 않게 한다
  const names = [
    ...data.ingredients.map((i) => [i.name.replace(/\(.*\)/, "").trim(), i.ingredient_id]),
    ...data.seasonings.map((s) => [s.name.replace(/\(.*\)/, "").trim(), s.seasoning_id]),
    ...Object.entries(ALIASES),
  ].sort((a, b) => b[0].length - a[0].length);
  function mentioned(steps) {
    let text = REPHRASE.reduce((t, [from, to]) => t.replace(from, to), steps.join("\n"));
    const found = new Map();
    for (const [name, id] of names) {
      // 한 글자 이름은 앞이 띄어져 있고 뒤에 조사나 빈칸이 올 때만 센다
      const re = name.length > 1 ? new RegExp(name, "g")
        : new RegExp(`(?<![가-힣])${name}(?=[은는을를이가과와도,·\\s).]|$)`, "g");
      if (re.test(text)) { found.set(id, name); text = text.replace(re, " "); }
    }
    return found;
  }

  async function searchBlog({ query, ingredient, page = 1 }) {
    const posts = await search(query, page);
    const about = posts.filter((p) => {
      if (!ingredient) return true;
      const name = SEARCH_NAME[ingredient] || ingredient;
      let text = p.title;
      for (const word of NOT_THIS[name] || []) text = text.split(word).join(" ");
      return text.includes(name);
    });
    for (const p of about) seen.set(p.url, p);
    return about;
  }

  function findSimilar({ name, ingredients = [] }) {
    const mine = new Set(ingredients.map((x) => x.ingredient_id).filter(Boolean));
    return data.recipes.flatMap((r) => {
      const theirs = new Set(r.ingredients.map((x) => x.ingredient_id));
      const both = [...mine].filter((id) => theirs.has(id)).length;
      const overlap = both / (new Set([...mine, ...theirs]).size || 1);
      const sameName = key(r.name) === key(name);
      return sameName || overlap >= SIMILAR
        ? [{ recipe_id: r.recipe_id, name: r.name, style: r.style || "", sameName, overlap: Math.round(overlap * 100) / 100 }] : [];
    });
  }

  // 1인분을 만들려고 새로 살 때 내는 돈. 재료표에 없는 재료가 있으면 일부 합계를 보여 주지 않는다
  function price({ ingredients }) {
    const unknown = ingredients.filter((x) => !ing.has(x.ingredient_id)).map((x) => x.name || x.ingredient_id);
    if (unknown.length) return { total: null, unknown };
    const b = Planner.basket([{ ingredients }], data, { people: 1 });
    return {
      label: "추정", formula: "재료마다 (필요한 g ÷ 판매 단위 g, 올림) × 판매 단위 가격의 합. 양념값은 빼고 계산",
      total: b.total,
      items: b.items.map((i) => ({ name: i.name, pack: i.pack, packs: i.packs, cost: i.cost, source: i.source })),
      origins: Planner.origins(b.items, data),
    };
  }

  // 통과 / 고치기(AI가 다시) / 보류(사람이 재료표를 채워야 함)
  function checkRecipe(draft) {
    const errors = [], holds = [], warnings = [];
    const d = draft || {};
    const list = (v) => (Array.isArray(v) ? v : []);
    const ingredients = list(d.ingredients), seasonings = list(d.seasonings), steps = list(d.steps).map(String), sources = list(d.sources);

    if (!d.name) errors.push("이름이 없습니다");
    if (!ingredients.length) errors.push("재료가 없습니다");
    if (!steps.length) errors.push("조리 순서가 없습니다");
    if (d.servings !== 1) errors.push("servings는 1이어야 합니다");
    if (!(d.minutes > 0)) errors.push("minutes는 0보다 큰 숫자여야 합니다");
    if (!styles.has(d.style)) errors.push(`style은 ${[...styles].join(", ")} 중 하나입니다`);
    if (!tastes.has(d.taste)) errors.push(`taste는 ${[...tastes].join(", ")} 중 하나입니다`);
    if (!String(d.tool || "").split(", ").every((t) => tools.has(t))) errors.push(`tool은 ${[...tools].join(", ")}에서 고릅니다`);

    for (const x of ingredients) {
      if (!(x.grams > 0)) errors.push(`분량이 잘못됐습니다: ${x.name || x.ingredient_id}`);
      if (!ing.has(x.ingredient_id)) {
        const same = data.ingredients.find((i) => x.name && key(i.name) === key(x.name));
        if (x.ingredient_id || same || !x.name)
          errors.push(`id표에 없는 재료입니다: ${x.ingredient_id || x.name || "(이름 없음)"}. ${same ? `id는 ${same.ingredient_id}입니다` : "id표에서 고르고, 정말 없으면 id를 비우고 name을 쓰세요"}`);
        else holds.push(`재료 추가 필요: ${x.name}`);
        continue;
      }
      const used = data.recipes.flatMap((r) => r.ingredients.filter((y) => y.ingredient_id === x.ingredient_id).map((y) => y.grams));
      if (used.length && (x.grams > Math.max(...used) || x.grams < Math.min(...used)))
        warnings.push(`${ing.get(x.ingredient_id).name} ${x.grams}g: 기존 레시피 범위 ${Math.min(...used)}~${Math.max(...used)}g 밖 [가설: 사람이 확인]`);
    }
    for (const id of seasonings) if (!sea.has(id)) errors.push(`id표에 없는 양념입니다: ${id}`);
    for (const word of NOT_IN_TABLE) if (steps.some((s) => s.includes(word))) holds.push(`재료표에 없는 말이 조리 순서에 있습니다: ${word}`);

    const listed = new Set([...ingredients.map((x) => x.ingredient_id), ...seasonings]);
    for (const [id, name] of mentioned(steps))
      if (!listed.has(id) && !(SHORT_FOR[id] || []).some((x) => listed.has(x))) errors.push(`조리 순서에 있는 "${name}"(${id})이 재료·양념 목록에 없습니다`);

    if (!sources.length) errors.push("출처 URL이 없습니다");
    for (const url of sources) if (!seen.has(url)) errors.push(`검색 결과에 없는 URL입니다: ${url}`);

    const similar = findSimilar({ name: d.name || "", ingredients });
    for (const s of similar)
      if (s.sameName) errors.push(`같은 이름의 메뉴가 있습니다: ${s.name} (${s.recipe_id})`);
      else if (s.style === d.style) errors.push(`비슷한 메뉴가 있습니다: ${s.name} (재료 겹침 ${s.overlap})`);

    const status = errors.length ? "고치기" : holds.length ? "보류" : "통과";
    const parts = [...ingredients.map((x) => ing.get(x.ingredient_id)), ...seasonings.map((id) => sea.get(id))].filter(Boolean);
    return {
      status, errors, holds, warnings,
      // 모르는 재료가 있으면 알레르기와 금액을 확정하지 않는다
      allergens: holds.length ? null : [...new Set(parts.flatMap((p) => p.allergens))],
      price: holds.length || errors.length ? null : price({ ingredients }),
      // 번호와 표시 문구는 AI가 아니라 코드가 넣는다
      recipe: status !== "통과" ? null : {
        recipe_id: `AI-${today}-${key(d.name)}`, name: d.name, style: d.style, taste: d.taste, tool: d.tool,
        minutes: d.minutes, level: "처음", servings: 1, ingredients, seasonings, steps,
        review: `AI 생성 초안, 만들어 보기 전 (조사일 ${today})`,
        // 블로그 제목에는 사람 이름이 있을 수 있어 저장하지 않는다
        sources: sources.map((url) => ({ url, date: seen.get(url).date })),
      },
    };
  }

  // AI에게 알려 줄 id표와 허용값
  const promptTables = () => ({
    ingredients: data.ingredients.map((i) => `${i.ingredient_id}=${i.name}`),
    seasonings: data.seasonings.map((s) => `${s.seasoning_id}=${s.name}`),
    style: [...styles], taste: [...tastes], tool: [...tools],
  });

  return { searchBlog, findSimilar, price, checkRecipe, promptTables, mentioned };
}

module.exports = { createTools, SIMILAR, SEARCH_NAME };
