// 네이버 API HUB 호출 (블로그 검색, 검색어 트렌드). 1회 실행의 호출 수를 코드가 제한한다.
const BASE = "https://naverapihub.apigw.ntruss.com";
const LIMIT = 100;

function createNaver({ id, secret, fetch = globalThis.fetch, limit = LIMIT }) {
  if (!id || !secret) throw new Error(".env에 NAVER_HUB_CLIENT_ID, NAVER_HUB_CLIENT_SECRET을 넣어 주세요");
  let used = 0;
  async function call(url, options = {}) {
    if (used >= limit) throw new Error(`네이버 호출 상한 ${limit}번을 다 썼습니다`);
    used++;
    const res = await fetch(BASE + url, {
      ...options,
      headers: { "X-NCP-APIGW-API-KEY-ID": id, "X-NCP-APIGW-API-KEY": secret, ...options.headers },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`네이버 오류 ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return res.json();
  }
  const clean = (s) => s.replace(/<\/?b>/g, "").replace(/&quot;/g, '"').replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">").replace(/&amp;/g, "&");

  return {
    used: () => used,
    // 최신 글. 블로그 이름은 쓰지 않으므로 저장하지 않는다
    async blog(query, display = 100) {
      const q = new URLSearchParams({ query, display: String(display), sort: "date" });
      const json = await call(`/search/v1/blog?${q}`);
      return json.items.map((i) => ({
        title: clean(i.title), summary: clean(i.description), url: i.link, date: i.postdate,
      }));
    },
    // names: 최대 5개. 첫 번째를 기준 검색어로 쓴다
    async trend(names, { startDate, endDate }) {
      if (names.length > 5) throw new Error("검색어는 한 번에 5개까지입니다");
      const body = {
        startDate, endDate, timeUnit: "week",
        keywordGroups: names.map((n) => ({ groupName: n, keywords: [n] })),
      };
      const json = await call("/search-trend/v1/search", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      return json.results;
    },
  };
}

module.exports = { createNaver, LIMIT };
