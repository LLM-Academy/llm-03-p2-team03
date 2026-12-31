// 실행: node --test test.js  (트렌드 숫자는 시험용 가짜 데이터)
const test = require("node:test");
const assert = require("node:assert");
const { parseCsv, seasonalIngredients } = require("./season");
const { weekRange, judge, rank } = require("./trend");
const { createNaver } = require("./naver");
const { createKakao } = require("./kakao");

test("따옴표 안의 쉼표는 나누지 않는다", () => {
  assert.deepStrictEqual(parseCsv('a,b\r\n"x, y",z\r\n'), [{ a: "x, y", b: "z" }]);
});

test("1월 제철 재료에 앱 재료 굴이 있고 앞쪽에 온다", () => {
  const list = seasonalIngredients(1);
  const oyster = list.find((i) => i.id === "oyster");
  assert.ok(oyster && oyster.inApp && oyster.recipes > 0);
  assert.ok(list.findIndex((i) => !i.inApp) > list.indexOf(oyster));
});

test("56주는 끝난 주까지만 센다", () => {
  const r = weekRange(Date.parse("2026-12-31T12:00:00+09:00")); // 목요일
  assert.strictEqual(r.weeks.length, 56);
  assert.strictEqual(r.endDate, "2026-12-27"); // 지난 일요일
  assert.strictEqual(r.weeks[55], "2026-12-21");
});

// 작년 같은 4주 / 그 사이 / 직전 8주 / 최근 4주의 ratio
function judgeFake(rows) {
  const { weeks } = weekRange(Date.parse("2026-12-31T12:00:00+09:00"));
  const make = ([title, lastYear, mid, before, recent]) => ({
    title,
    data: weeks.map((period, i) => ({ period, ratio: i < 4 ? lastYear : i < 44 ? mid : i < 52 ? before : recent }))
      .filter((d) => d.ratio),
  });
  return rank(judge([["기준", 50, 50, 50, 50], ...rows].map(make), "기준", weeks));
}

test("매년 겨울 똑같이 오르는 요리는 뜨는 것이 아니다", () => {
  const [dish] = judgeFake([["겨울 단골", 90, 10, 30, 90]]);
  assert.strictEqual(dish.label, "제철 추천");
});

test("새로 등장한 요리, 작년보다 오른 요리, 늘 많은 요리 순", () => {
  const out = judgeFake([
    ["늘 많은 요리", 100, 100, 100, 100],
    ["뜨는 요리", 10, 10, 20, 30],
    ["거의 안 찾는 요리", 1, 1, 1, 3],
    ["새로 생긴 요리", 0, 0, 0, 20],
  ]);
  assert.deepStrictEqual(out.map((o) => o.name), ["새로 생긴 요리", "뜨는 요리", "늘 많은 요리"]);
  assert.deepStrictEqual(out.map((o) => o.label), ["요즘 뜨는(새로 등장)", "요즘 뜨는", "제철 추천"]);
});

test("작년보다 많아도 최근에 식었으면 뜨는 것이 아니다", () => {
  const [dish] = judgeFake([["지나간 유행", 10, 20, 80, 40]]);
  assert.strictEqual(dish.label, "제철 추천");
});

test("네이버 호출은 상한을 넘지 않고 태그를 지운다 (가짜 응답)", async () => {
  const fetch = async () => ({ ok: true, json: async () => ({ items: [{ title: "<b>굴</b>전 &amp; 전", description: "", link: "u", postdate: "20261231" }] }) });
  const naver = createNaver({ id: "x", secret: "y", fetch, limit: 1 });
  assert.strictEqual((await naver.blog("굴"))[0].title, "굴전 & 전");
  await assert.rejects(() => naver.blog("굴"), /상한/);
});

test("카카오 응답을 같은 모양으로 바꾸고 상한을 넘지 않는다 (가짜 응답)", async () => {
  let asked;
  const fetch = async (url) => {
    asked = new URL(url);
    return { ok: true, json: async () => ({ documents: [{ title: "<b>굴</b>전 &amp; 전", contents: "<b>굴</b> 요약", url: "u", blogname: "b", datetime: "2026-12-31T18:50:07.000+09:00" }] }) };
  };
  const kakao = createKakao({ key: "x", fetch, limit: 1 });
  assert.deepStrictEqual(await kakao.blog("굴", 100), [{ title: "굴전 & 전", summary: "굴 요약", url: "u", date: "20261231" }]);
  assert.strictEqual(asked.searchParams.get("size"), "50");
  assert.strictEqual(asked.searchParams.get("sort"), "recency");
  await assert.rejects(() => kakao.blog("굴"), /상한/);
});
