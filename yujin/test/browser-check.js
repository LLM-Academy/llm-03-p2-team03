// 실행: node yujin/test/browser-check.js [캡처를 저장할 폴더]
// Chrome을 화면 없이 띄워 시연 순서를 실제로 누른다. 추가 설치가 필요 없다.
const { spawn } = require("child_process"), http = require("http"), fs = require("fs"), path = require("path"), os = require("os");
const ROOT = path.join(__dirname, "../mvp"), OUT = process.argv[2];
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(fs.existsSync);
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = http.createServer((q, s) => { const f = path.join(ROOT, q.url === "/" ? "index.html" : decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, b) => { s.writeHead(e ? 404 : 200, { "content-type": (TYPES[path.extname(f)] || "application/octet-stream") + "; charset=utf-8" }); s.end(e ? "" : b); }); });

(async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${server.address().port}/`, running = [];
  const kill = setTimeout(() => { console.error("시간 초과"); running.forEach((c) => c.kill()); process.exit(2); }, 40000);
  async function open() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mwohae-"));
    const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${dir}`, "--no-first-run", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
    running.push(chrome);
    return new Promise((r) => { let b = ""; chrome.stderr.on("data", (d) => { b += d; const m = b.match(/ws:\/\/([^/]+)\//); if (m) r(m[1]); }); });
  }
  const results = [], ok = (w, name, pass, more = "") => results.push([w, name, !!pass, more]);

  async function session(w) {
    const base = await open(), t = (await (await fetch(`http://${base}/json/list`)).json()).find((x) => x.type === "page");
    const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
    let id = 0; const wait = {}, errors = [];
    ws.onmessage = (e) => { const m = JSON.parse(e.data);
      if (m.id) wait[m.id](m); else if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      else if (m.method === "Log.entryAdded" && m.params.entry.level === "error") errors.push(m.params.entry.text);
      else if (m.method === "Network.responseReceived" && m.params.response.status >= 400) errors.push(m.params.response.status + " " + m.params.response.url); };
    const send = (method, params = {}) => new Promise((r, no) => { const n = ++id, late = setTimeout(() => no(new Error(`5초 넘게 응답 없음: ${method} ${JSON.stringify(params).slice(0, 80)}`)), 5000); wait[n] = (m) => { clearTimeout(late); r(m); }; ws.send(JSON.stringify({ id: n, method, params })); });
    const js = async (x) => { const m = await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); if (m.result.exceptionDetails) throw new Error(m.result.exceptionDetails.exception.description); return m.result.result.value; };
    const click = async (sel) => { const p = await js(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;e.scrollIntoView({block:"center"});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`); if (!p) throw new Error("없음 " + sel); for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x: p[0], y: p[1], button: "left", clickCount: 1 }); await sleep(60); };
    const shot = async (n) => { if (!OUT || w !== 390) return; fs.mkdirSync(OUT, { recursive: true }); const m = await send("Page.captureScreenshot", { captureBeyondViewport: true, clip: await js("({x:0,y:0,width:innerWidth,height:document.documentElement.scrollHeight,scale:1})") }); fs.writeFileSync(path.join(OUT, n + ".png"), Buffer.from(m.result.data, "base64")); };
    const fits = async (name) => ok(w, name + " 가로 넘침 없음", await js("document.documentElement.scrollWidth<=innerWidth"));
    const total = () => js(`Number(document.querySelector("#total").textContent.replace(/\\D/g,""))`), h1 = () => js(`document.querySelector("h1").textContent`);
    for (const d of ["Page", "Runtime", "Log", "Network"]) await send(d + ".enable");
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: 844, deviceScaleFactor: 2, mobile: true });
    await send("Page.navigate", { url }); for (let i = 0; i < 50 && !(await js(`!!document.querySelector("#make")`)); i++) await sleep(100);

    ok(w, "샘플 데이터 배지 표시", (await js(`document.querySelector(".badge").textContent`)) === "테스트용 샘플 데이터");
    await click("#make"); ok(w, "빈 입력이면 빠진 항목 안내", (await js(`document.querySelector(".notice").textContent`)).includes("먹을 때, 예산"));
    await click("#demo"); await fits("조건 화면"); await shot("1-input");
    await click("#make"); const a = await total(), m1 = await js(`[...document.querySelectorAll("[data-recipe]")].map(e=>e.dataset.recipe)`);
    ok(w, "예시 조건 → 3끼, 예산 이하", m1.length === 3 && a <= 20000, `${a}원`); await fits("식단 화면");
    const sv = () => js(`Number(document.querySelector("#saved").dataset.saved)`), txt = (q) => js(`document.querySelector("${q}").textContent`);
    ok(w, "맨 위에 아낄 금액 = 배달 45,000원 − 총액", (await js(`document.querySelector("#app").firstElementChild.id`)) === "saved" && (await sv()) === 45000 - a && (await txt("#saved")).includes("아낄 수 있어요"), `${await sv()}원`);
    ok(w, "기준 금액과 빠진 재료값 표시", /15,000원 기준.*쌀과 양념값은 빠져/.test(await txt("#saved")));
    ok(w, "달걀 메뉴 없음", !m1.some((x) => ["R09", "R10"].includes(x)));
    ok(w, "끼니 금액의 합 = 총액", (await js(`[...document.querySelectorAll("[data-cost]")].reduce((s,e)=>s+Number(e.dataset.cost),0)`)) === a);
    ok(w, "내린 재료와 조사일 표시", /양파 840원.*부전시장 12월 17일/.test(await js(`document.querySelector("#drops").textContent`)));
    ok(w, "마트 비교: 출처와 빠진 재료 표시", /부전시장과 부산 대형유통의 12월 24일 조사값.*뺐습니다/.test(await txt("#mart")));
    ok(w, "재료별 출처: 부전시장 값과 아닌 값을 나눠 표시", /전국 상표 제품 12월 23일 \(두부\).*부전시장 12월 24일 \(양파.*부전시장 12월 23일 \(고등어\)/.test(await txt("#origins")));
    await js(`document.querySelectorAll("details").forEach(d=>d.open=true)`); await fits("레시피 펼친 화면"); await js(`document.querySelectorAll("details").forEach(d=>d.open=false)`); await shot("2-plan");
    await click(".swap"); const m2 = await js(`[...document.querySelectorAll("[data-recipe]")].map(e=>e.dataset.recipe)`);
    ok(w, "한 끼만 바뀜", m2[0] !== m1[0] && m2[1] === m1[1] && m2[2] === m1[2]);
    await click("#shop"); await fits("장보기 화면"); await shot("3-shop");
    await click(".buy"); ok(w, "샀어요 → 쓴 돈 반영", !(await js(`document.body.textContent`)).includes("쓴 돈 0원"));
    const gone = await js(`document.querySelector(".gone").closest("li").dataset.item`); await click(".gone");
    ok(w, "없어요 → 품목이 빠지고 까닭 안내", (await js(`!document.querySelector('[data-item="${gone}"]')&&/없어서/.test(document.querySelector(".notice").textContent)`)) && (await total()) <= 20000); await shot("4-soldout");
    const before = await total(); await click(".dear"); await fits("가격 입력"); await js(`(()=>{const e=document.querySelector("#real");e.value=9000;document.querySelector(".price-form").requestSubmit()})()`); await sleep(80);
    ok(w, "비싸요 → 다시 계산", /9,000원이라서/.test(await js(`document.querySelector(".notice").textContent`)) && (await total()) <= 20000, `${before}원 → ${await total()}원`); await shot("5-price"); await fits("재구성 화면");
    const bigId = await js(`document.querySelector(".big").closest("li").dataset.item`); await click(".big");
    ok(w, "양이 많아요 → 그 재료를 빼고 다시 짬", await js(`!document.querySelector('[data-item="${bigId}"]')&&/파는 양이 많아서/.test(document.body.textContent)`));
    for (let i = 0; i < 12 && (await js(`!!document.querySelector(".buy")`)); i++) await click(".buy");
    const paid = await total(); await click("#finish");
    ok(w, "장보기 완료 → 실제 금액으로 계산", (await h1()) === "장보기를 마쳤습니다" && (await sv()) === 45000 - paid && (await txt("#saved")).includes("더 아꼈어요"), `${await sv()}원`); await fits("아낀 금액 화면"); await shot("6-done");
    const put = async (q, v, b) => { await js(`document.querySelector("${q}").value=${v}`); await js(`document.querySelector("${q}").closest("form").requestSubmit()`); await sleep(60); };
    await put("#paid", 50000); ok(w, "배달보다 더 쓰면 그대로 알림", (await txt("#saved")).includes("이번에는 5,000원 더 들었어요"));
    await put("#base-new", 20000); ok(w, "기준 바꾸기 → 다시 계산", (await sv()) === 10000);
    await put("#base-new", 15000); await click("#report"); ok(w, "월 리포트: 예시 표시와 172,000원", (await txt("#example")).includes("예시 기록") && (await txt("#month")).includes("172,000원 아꼈어요")); await fits("월 리포트"); await shot("7-report"); await click("#back");
    await click("#menu"); ok(w, "막다른 화면 없음", await js(`!!document.querySelector("#saved-back")`));
    await js(`[...document.querySelectorAll("button")].find(b=>b.textContent==="아낀 금액 보기").click()`); await js(`[...document.querySelectorAll("button")].find(b=>b.textContent==="새 식단 짜기").click()`);
    await click("[data-fill='7']"); await js(`(()=>{const e=document.querySelector("#budget");e.value=40000;e.dispatchEvent(new Event("input"));[...document.querySelectorAll(".chip")].find(b=>b.textContent==="양파").click()})()`); await fits("7끼 조건 화면"); await click("#make");
    ok(w, "매일 저녁 7끼, 집에 있는 양파는 안 삼", (await js(`document.querySelectorAll("[data-recipe]").length`)) === 7 && (await total()) <= 40000, `${await total()}원`); await fits("7끼 식단 화면"); await shot("8-week");
    await click("#shop"); ok(w, "장보기 목록에 양파 없음", await js(`!document.querySelector('[data-item="onion"]')`));
    ok(w, "콘솔 오류·404 0건", !errors.length, errors.join(" / ")); ws.close();
  }
  try { await Promise.all([390, 375, 320].map((w) => session(w).catch((e) => ok(w, "시험 중단", false, e.message)))); }
  finally { clearTimeout(kill); running.forEach((c) => c.kill()); server.close(); }
  for (const [w, n, p, m] of results.sort((a, b) => b[0] - a[0])) console.log(`| ${w}px | ${n} | ${p ? "통과" : "실패"} | ${m} |`);
  const bad = results.filter((r) => !r[2]).length; console.log(`\n${results.length}개 중 실패 ${bad}개`); process.exit(bad ? 1 : 0);
})();
