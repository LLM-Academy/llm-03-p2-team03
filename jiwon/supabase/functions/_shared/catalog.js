// 메뉴·재료 이름 사전. 앱이 이미 올려 둔 assets/sample.json, mobile/extra.json을 그대로 읽는다.
// 사전에 없는 id는 통계에서 버린다 (아무 글자나 보내서 다른 사람 화면에 띄우지 못하게).

export function buildCatalog(sample, extra) {
  const recipes = new Map(), ingredients = new Map();
  for (const r of [...sample.recipes, ...extra.easy, ...extra.nights]) recipes.set(r.recipe_id, r.name);
  for (const i of [...sample.ingredients, ...extra.ingredients]) ingredients.set(i.ingredient_id, i.name);
  return { recipes, ingredients };
}

// 앱 사이트(MWOHAE_APP_URL, 예: https://mwohae-meokjang.vercel.app)에 올라가 있는 자료를 받는다.
// 내 컴퓨터 시험에서는 dev 쪽이 파일을 읽어 buildCatalog를 바로 부른다.
export async function loadCatalog(appUrl) {
  if (!appUrl) throw new Error("MWOHAE_APP_URL(앱 사이트 주소)이 필요합니다");
  const get = async (p) => { const r = await fetch(`${appUrl.replace(/\/$/, "")}/${p}`); if (!r.ok) throw new Error(`${p} ${r.status}`); return r.json(); };
  return buildCatalog(await get("assets/sample.json"), await get("mobile/extra.json"));
}
