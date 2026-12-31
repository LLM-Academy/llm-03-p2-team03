// 앱의 재료·양념·레시피를 읽는다. yujin/은 읽기만 한다.
const path = require("path");
const MVP = path.join(__dirname, "..", "..", "yujin", "mvp");

function loadApp() {
  const sample = require(path.join(MVP, "assets", "sample.json"));
  const extra = require(path.join(MVP, "mobile", "extra.json"));
  const own = new Set(sample.ingredients.map((i) => i.ingredient_id));
  return {
    ...sample, // 겹치는 재료는 앱처럼 sample을 쓴다
    ingredients: [...sample.ingredients, ...extra.ingredients.filter((i) => !own.has(i.ingredient_id))],
    recipes: [...sample.recipes, ...extra.easy, ...extra.nights, ...extra.desserts],
  };
}

module.exports = { loadApp, Planner: require(path.join(MVP, "planner.js")) };
