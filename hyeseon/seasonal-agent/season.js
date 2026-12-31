// 1단계: 이번 달 제철 재료 뽑기 (AI 없이 코드만)
// 실행: node season.js [월]
const fs = require("fs");
const path = require("path");

const { loadApp } = require("./app-data");

const DATA = path.join(__dirname, "..", "..", "yujin", "data");

// 따옴표 안의 쉼표를 지키는 CSV 읽기
function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  const s = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell.replace(/\r$/, "")); rows.push(row); }
  const [head, ...body] = rows;
  return body.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] || ""])));
}

const read = (file) => parseCsv(fs.readFileSync(path.join(DATA, file), "utf8"));

// 앱 재료표와 재료별 레시피 수
function appCounts() {
  const app = loadApp(), names = new Map(app.ingredients.map((i) => [i.ingredient_id, i.name])), count = new Map();
  for (const r of app.recipes)
    for (const id of new Set(r.ingredients.map((x) => x.ingredient_id))) count.set(id, (count.get(id) || 0) + 1);
  return { names, count };
}

// 여러 제철 자료를 합치고 같은 재료는 하나로 묶는다
function merge(month, sources, app) {
  const out = new Map();
  const add = (name, id, source) => {
    const inApp = app.names.has(id);
    const key = inApp ? id : name;
    if (!out.has(key))
      out.set(key, { name, id: inApp ? id : "", inApp, recipes: inApp ? app.count.get(id) || 0 : 0, sources: [] });
    const item = out.get(key);
    if (!item.sources.includes(source)) item.sources.push(source);
  };
  for (const r of sources.rda) if (Number(r.month) === month) add(r.name, r.app_ingredient_id, "농촌진흥청");
  for (const r of sources.nifs)
    if (r.months.split(" ").map(Number).includes(month)) add(r.app_name, r.app_ingredient_id, "국립수산과학원");
  for (const r of sources.mof)
    if (Number(r.month) === month) add(r.app_name || r.item, r.app_ingredient_id, "해양수산부");
  // 앱에 있는 재료를 먼저
  return [...out.values()].sort((a, b) => Number(b.inApp) - Number(a.inApp));
}

function seasonalIngredients(month) {
  const rdaFile = fs.readdirSync(DATA).filter((f) => /^season_foods_.*\.csv$/.test(f)).sort().pop();
  if (!rdaFile) throw new Error("season_foods_*.csv 파일이 없습니다");
  const sources = { rda: read(rdaFile), nifs: read("season_seafood_nifs.csv"), mof: read("season_seafood_2026.csv") };
  return merge(month, sources, appCounts());
}

module.exports = { parseCsv, merge, seasonalIngredients };

if (require.main === module) {
  const kstMonth = new Date(Date.now() + 9 * 3600e3).getUTCMonth() + 1;
  const month = Number(process.argv[2] || kstMonth);
  console.log(`${month}월 제철 재료`);
  for (const i of seasonalIngredients(month))
    console.log(`${i.inApp ? "앱에 있음" : "재료 추가 필요"}\t${i.name}\t레시피 ${i.recipes}개\t(${i.sources.join(", ")})`);
}
