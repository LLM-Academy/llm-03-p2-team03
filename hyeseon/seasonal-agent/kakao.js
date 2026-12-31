// 카카오(다음) 블로그 검색. 1회 실행의 호출 수를 코드가 제한한다.
// 검색어 트렌드는 카카오에 없다. 트렌드는 naver.js 또는 데이터랩에서 받는다.
const BASE = "https://dapi.kakao.com";
const LIMIT = 100;

function createKakao({ key, fetch = globalThis.fetch, limit = LIMIT }) {
  if (!key) throw new Error(".env에 KAKAO_REST_API_KEY를 넣어 주세요");
  let used = 0;
  const clean = (s) => s.replace(/<\/?b>/g, "").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, "&");

  return {
    used: () => used,
    // 최신 글. 블로그 이름과 미리보기 이미지는 쓰지 않으므로 저장하지 않는다. size는 최대 50
    async blog(query, size = 50, page = 1) {
      if (used >= limit) throw new Error(`카카오 호출 상한 ${limit}번을 다 썼습니다`);
      used++;
      const q = new URLSearchParams({ query, size: String(Math.min(size, 50)), sort: "recency", page: String(page) });
      const res = await fetch(`${BASE}/v2/search/blog?${q}`, {
        headers: { Authorization: `KakaoAK ${key}` },
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) throw new Error(`카카오 오류 ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const json = await res.json();
      // date는 네이버와 같은 YYYYMMDD
      return json.documents.map((d) => ({
        title: clean(d.title), summary: clean(d.contents), url: d.url, date: d.datetime.slice(0, 10).replace(/-/g, ""),
      }));
    },
  };
}

module.exports = { createKakao, LIMIT };
