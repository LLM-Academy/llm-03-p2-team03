// 받는 값의 규칙. 앱(client)과 서버(api)가 같은 목록을 쓴다.
// 알레르기·성별·실명·위치·IP는 받지 않는다.

export const AGES = ["10대", "20대", "30대", "40대", "50대 이상"];
export const KINDS = ["plan", "fav", "unfav"]; // 식단 짬, 즐겨찾기 켬, 즐겨찾기 끔

export const MIN_GROUP = 5; // 연령대 묶음은 5명 미만이면 보여 주지 않는다 (누군지 짐작할 수 없게)
export const MIN_RANK = 2;  // 순위는 2명 이상 고른 것만 보여 준다
export const DAILY_CAP = 30; // 한 기기가 하루에 보낼 수 있는 기록 수

const ID = /^[A-Za-z0-9_]{1,32}$/;
const DEVICE = /^[A-Za-z0-9-]{8,40}$/;

// 받은 기록을 검사해 저장할 모양으로 바꾼다. 틀리면 null.
export function clean(body) {
  if (!body || typeof body !== "object") return null;
  const { device, kind } = body;
  if (typeof device !== "string" || !DEVICE.test(device)) return null;
  if (!KINDS.includes(kind)) return null;
  const ids = (v, max) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === "string" && ID.test(x)))].slice(0, max) : []);
  const budget = Number.isInteger(body.mealBudget) && body.mealBudget > 0 && body.mealBudget <= 150000 ? body.mealBudget : null;
  const e = {
    device,
    kind,
    age: AGES.includes(body.age) ? body.age : null,
    meal_budget: kind === "plan" ? budget : null,
    recipes: ids(body.recipes, 21),
    have: kind === "plan" ? ids(body.have, 50) : [],
  };
  if (kind !== "plan" && e.recipes.length !== 1) return null; // 즐겨찾기는 메뉴 하나
  if (kind === "plan" && !e.recipes.length) return null;
  return e;
}

// 저장소에서 읽은 줄을 분석용 모양으로 (at은 ms, 목록은 배열)
export const parse = (r) => ({
  ...r,
  at: new Date(r.at).getTime(),
  recipes: typeof r.recipes === "string" ? JSON.parse(r.recipes) : r.recipes,
  have: typeof r.have === "string" ? JSON.parse(r.have) : r.have,
});
