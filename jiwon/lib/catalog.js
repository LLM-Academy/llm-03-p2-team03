// 메뉴·재료 이름 사전. 앱이 이미 올려 둔 assets/sample.json, mobile/extra.json을 그대로 읽는다.
// 사전에 없는 id는 통계에서 버린다 (아무 글자나 보내서 다른 사람 화면에 띄우지 못하게).

export function buildCatalog(sample, extra) {
  const recipes = new Map(), ingredients = new Map();
  for (const r of [...sample.recipes, ...extra.easy, ...extra.nights]) recipes.set(r.recipe_id, r.name);
  for (const i of [...sample.ingredients, ...extra.ingredients]) ingredients.set(i.ingredient_id, i.name);
  return { recipes, ingredients };
}

// 배포에서는 같은 사이트 주소에서 받고, 시험에서는 파일에서 읽는다.
export async function loadCatalog(env = process.env) {
  if (env.MWOHAE_APP_DIR) {
    const { readFile } = await import("node:fs/promises");
    const read = async (p) => JSON.parse(await readFile(`${env.MWOHAE_APP_DIR}/${p}`, "utf8"));
    return buildCatalog(await read("assets/sample.json"), await read("mobile/extra.json"));
  }
  const host = env.VERCEL_PROJECT_PRODUCTION_URL || env.VERCEL_URL;
  if (!host) throw new Error("사이트 주소를 알 수 없습니다");
  const get = async (p) => { const r = await fetch(`https://${host}/${p}`); if (!r.ok) throw new Error(`${p} ${r.status}`); return r.json(); };
  return buildCatalog(await get("assets/sample.json"), await get("mobile/extra.json"));
}
