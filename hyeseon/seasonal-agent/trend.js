// 3단계: 트렌드 판정 (AI 없이 코드만)
// 네이버 검색어 트렌드의 ratio는 검색 횟수가 아니라 상댓값이다. 여기서 나온 값은 모두 '추정'이다.
const RISE = 1.2; // [가설] 작년 같은 때보다 이 배수 이상이면 "요즘 뜨는"
const MIN_SIZE = 0.1; // [가설] 기준 검색어의 10% 미만이면 뺀다

const WEEKS = 56;
const DAY = 24 * 3600e3;
const ymd = (ms) => new Date(ms).toISOString().slice(0, 10);

// 끝난 주까지의 56주 (월~일, 한국 시간). 작년 같은 4주까지 한 번에 받는다
function weekRange(now = Date.now()) {
  const kst = new Date(now + 9 * 3600e3);
  const today = Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate());
  const thisMonday = today - ((new Date(today).getUTCDay() + 6) % 7) * DAY;
  const weeks = Array.from({ length: WEEKS }, (_, i) => ymd(thisMonday - (WEEKS - i) * 7 * DAY));
  return { startDate: weeks[0], endDate: ymd(thisMonday - DAY), weeks };
}

// 검색량이 없는 주는 응답에서 빠질 수 있어 0으로 채운다 [가설: 첫 호출에서 확인]
function series(result, weeks) {
  const byWeek = new Map(result.data.map((d) => [d.period, d.ratio]));
  return weeks.map((w) => byWeek.get(w) || 0);
}

const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

// results: 검색어 트렌드 응답의 results. anchor: 모든 요청에 넣는 기준 검색어의 title
function judge(results, anchor, weeks) {
  const base = results.find((r) => r.title === anchor);
  if (!base) throw new Error("기준 검색어가 응답에 없습니다: " + anchor);
  const baseRecent = mean(series(base, weeks).slice(-4));
  if (!baseRecent) throw new Error("기준 검색어의 최근 검색량이 0입니다: " + anchor);
  return results.filter((r) => r.title !== anchor).map((r) => {
    const s = series(r, weeks);
    const recent = mean(s.slice(-4));
    const before = mean(s.slice(-12, -4)); // 직전 8주
    const lastYear = mean(s.slice(0, 4)); // 작년 같은 4주 (52주 전)
    const yoy = lastYear ? recent / lastYear : null;
    const momentum = before ? recent / before : null;
    const size = recent / baseRecent;
    const notFalling = momentum === null || momentum >= 1;
    const label = size < MIN_SIZE ? "제외"
      : yoy === null && notFalling ? "요즘 뜨는(새로 등장)"
      : yoy !== null && yoy >= RISE && notFalling ? "요즘 뜨는"
      : "제철 추천";
    return { name: r.title, yoy, momentum, size, label };
  });
}

// 새로 등장 → 요즘 뜨는 → 제철 추천 순, 같은 묶음 안에서는 작년 대비가 큰 순
function rank(judged) {
  const order = ["요즘 뜨는(새로 등장)", "요즘 뜨는", "제철 추천"];
  return judged.filter((j) => j.label !== "제외")
    .sort((a, b) => order.indexOf(a.label) - order.indexOf(b.label) || (b.yoy ?? 0) - (a.yoy ?? 0));
}

module.exports = { weekRange, judge, rank, RISE, MIN_SIZE };
