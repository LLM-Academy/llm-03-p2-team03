// 첫 실제 호출 확인: node check.js [재료]
// 블로그 검색은 카카오, 트렌드 판정은 네이버 키가 있을 때만 한다
const path = require("path");
const { createKakao } = require("./kakao");
const { createNaver } = require("./naver");
const { weekRange, judge, rank } = require("./trend");

const ANCHOR = "김치찌개"; // [가설] 계절을 덜 타는 기준 검색어
const item = process.argv[2] || "굴";
const DISHES = [`${item}전`, `${item}밥`, `${item}국밥`, `${item}무침`]; // 시험용 후보

async function main() {
  try { process.loadEnvFile(path.join(__dirname, "..", "..", ".env")); } catch {}
  const kakao = createKakao({ key: process.env.KAKAO_REST_API_KEY });

  const posts = await kakao.blog(`${item} 레시피`, 10);
  console.log(`블로그 최신 글 ${posts.length}개 (카카오)`);
  for (const p of posts.slice(0, 5)) console.log(`  ${p.date} ${p.title}`);
  console.log(`카카오 호출 ${kakao.used()}번`);

  const { NAVER_HUB_CLIENT_ID: id, NAVER_HUB_CLIENT_SECRET: secret } = process.env;
  if (!id || !secret) return console.log("\n트렌드 판정 건너뜀: 네이버 키가 없습니다");

  const naver = createNaver({ id, secret });
  const range = weekRange();
  const results = await naver.trend([ANCHOR, ...DISHES], range);
  const periods = results.flatMap((r) => r.data.map((d) => d.period));
  const unknown = [...new Set(periods.filter((p) => !range.weeks.includes(p)))];
  if (unknown.length) throw new Error("응답의 주 날짜가 계산과 다릅니다: " + unknown.slice(0, 3).join(", "));
  console.log(`\n조회 ${range.startDate} ~ ${range.endDate}, 마지막 응답 주 ${periods.sort().pop()}`);
  console.log(`묶음별 ratio 최댓값: ${results.map((r) => `${r.title} ${Math.max(0, ...r.data.map((d) => d.ratio))}`).join(" / ")}`);

  console.log("\n판정(추정)");
  for (const j of rank(judge(results, ANCHOR, range.weeks)))
    console.log(`  ${j.name}: ${j.label}, 작년 대비 ${j.yoy?.toFixed(2) ?? "-"}, 크기 ${j.size.toFixed(2)}`);
  console.log(`\n네이버 호출 ${naver.used()}번`);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
