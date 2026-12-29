// 실행: node yujin/test/mobile-check.js [캡처를 저장할 폴더] [한 갈래만: 질문·예시·추가·저장]
// Chrome을 화면 없이 띄워 모바일 앱을 실제로 누른다. 추가 설치가 필요 없다.
const { spawn } = require("child_process"), http = require("http"), fs = require("fs"), path = require("path"), os = require("os");
const ROOT = path.join(__dirname, "../mvp"), OUT = process.argv[2];
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(fs.existsSync);
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".woff": "font/woff", ".webmanifest": "application/manifest+json" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const makeServer = () => http.createServer((q, s) => { let p = decodeURIComponent(q.url.split("?")[0]); if (p.endsWith("/")) p += "index.html"; const f = path.join(ROOT, p); fs.readFile(f, (e, b) => { s.writeHead(e ? 404 : 200, { "content-type": (TYPES[path.extname(f)] || "application/octet-stream") + "; charset=utf-8" }); s.end(e ? "" : b); }); });
const results = [], ok = (w, name, pass, more = "") => results.push([w, name, !!pass, more]), running = [];

async function session(w, flow) {
  const server = makeServer(); await new Promise((r) => server.listen(0, "127.0.0.1", r)); const url = `http://127.0.0.1:${server.address().port}/mobile/`;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mwohae-m-"));
  const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${dir}`, "--no-first-run", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] }); running.push(chrome);
  const base = await new Promise((r) => { let b = ""; chrome.stderr.on("data", (d) => { b += d; const m = b.match(/ws:\/\/([^/]+)\//); if (m) r(m[1]); }); });
  const t = (await (await fetch(`http://${base}/json/list`)).json()).find((x) => x.type === "page"), ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const wait = {}, errors = [];
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) wait[m.id](m); else if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); else if (m.method === "Log.entryAdded" && m.params.entry.level === "error") errors.push(m.params.entry.text); };
  const send = (method, params = {}) => new Promise((r, no) => { const n = ++id, late = setTimeout(() => no(new Error("응답 없음: " + method)), 6000); wait[n] = (m) => { clearTimeout(late); r(m); }; ws.send(JSON.stringify({ id: n, method, params })); });
  const js = async (x) => { const m = await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); if (m.result.exceptionDetails) throw new Error(m.result.exceptionDetails.exception.description); return m.result.result.value; };
  // 실제 손가락 위치를 누른다. 다른 것에 가려져 있으면 실패로 본다.
  const click = async (sel) => { const p = await js(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return "없음";e.scrollIntoView({block:"center",behavior:"instant"});const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,top=document.elementFromPoint(x,y);return e.contains(top)?[x,y]:"가려짐: "+(top&&(top.id||top.className))})()`); if (typeof p === "string") throw new Error(`${sel} ${p}`); for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x: p[0], y: p[1], button: "left", clickCount: 1 }); await sleep(70); };
  const say = async (text, scope = "#phone") => { const ok = await js(`(()=>{document.querySelectorAll("[data-t]").forEach(e=>e.removeAttribute("data-t"));const e=[...document.querySelectorAll("${scope} button")].find(b=>b.textContent.trim()===${JSON.stringify(text)}||b.getAttribute("aria-label")===${JSON.stringify(text)});if(e)e.setAttribute("data-t","");return !!e})()`); if (!ok) throw new Error("단추 없음: " + text); await click("[data-t]"); };
  const txt = (q) => js(`(document.querySelector(${JSON.stringify(q)})||{textContent:""}).textContent`), num = (q) => txt(q).then((s) => Number(s.replace(/\D/g, "")));
  const shot = async (n) => { if (!OUT || w !== 390) return; await js(`Promise.race([Promise.all([...document.querySelectorAll("#phone img")].map(i=>i.decode().catch(()=>0))),new Promise(r=>setTimeout(r,1500))]).then(()=>1)`); fs.mkdirSync(OUT, { recursive: true }); const m = await send("Page.captureScreenshot"); fs.writeFileSync(path.join(OUT, n + ".png"), Buffer.from(m.result.data, "base64")); };
  const look = async (name) => { const bad = await js(`(()=>{const p=document.querySelector("#phone").getBoundingClientRect(),out=[];document.querySelectorAll("#phone *").forEach(e=>{if(e.closest("svg")||e.closest(".logo,.scroller,.plate,.rings,.banner")||e.closest("[hidden]")||e.closest(".notes"))return;const r=e.getBoundingClientRect();if(r.width&&(r.right>p.right+1||r.left<p.left-1))out.push(e.className||e.tagName)});document.querySelectorAll("#phone button").forEach(e=>{const r=e.getBoundingClientRect();if(r.width&&(r.height<44||r.width<39))out.push("작은 단추 "+(e.id||e.className)+" "+Math.round(r.width)+"x"+Math.round(r.height)+" 줄 "+Math.round(e.parentElement.getBoundingClientRect().width))});return [...new Set(out)].join(", ")})()`); ok(w, `${name}: 넘침 없음, 단추 44px 이상`, !bad, bad); await shot(name); };
  const home = async () => { for (let i = 0; i < 80 && !(await js(`!!document.querySelector("#plan-fix,#fix")`)); i++) await sleep(100); };
  const goBack = async () => { await js("history.back()"); await sleep(150); };
  for (const d of ["Page", "Runtime", "Log"]) await send(d + ".enable");
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: w === 320 ? 640 : 844, deviceScaleFactor: 2, mobile: true });
  await send("Page.navigate", { url }); for (let i = 0; i < 60 && !(await js(`!!document.querySelector("#start")`)); i++) await sleep(100);

  try { await ({ 질문: asks, 예시: trip, 추가: extras, 저장: keeps })[flow]({ w, js, click, say, txt, num, look, home, goBack, send, server }); } catch (e) { ok(w, `${flow} 시험 중단`, false, e.message); await shot("중단-" + flow); }
  const real = errors.filter((e) => !/ERR_CONNECTION_REFUSED/.test(e)); ok(w, `${flow}: 콘솔 오류·404 0건`, !real.length, real.join(" / ")); ws.close(); server.closeAllConnections(); server.close();
}

// 1. 질문을 하나씩 답한다.
async function asks({ w, js, click, say, txt, num, look, home, goBack }) {
  const locked = () => js(`document.querySelector("#next").disabled`), next = () => click("#next"), tap = (word) => js(`(()=>{document.querySelectorAll("[data-t]").forEach(e=>e.removeAttribute("data-t"));[...document.querySelectorAll(".pick")].find(b=>b.textContent.includes(${JSON.stringify(word)})).setAttribute("data-t","")})()`).then(() => click("[data-t]"));
  await js(`Promise.all([document.fonts.ready,document.querySelector(".logo img").decode()]).then(()=>1)`); ok(w, "깍두기 도면체 적용", await js(`[...document.fonts].filter(f=>f.family==="Kkakdugi"&&f.status==="loaded").length===2`)); ok(w, "첫 화면에 로고가 보임", await js(`(()=>{const i=document.querySelector(".logo img"),r=i.getBoundingClientRect();return i.naturalWidth>0&&r.height>200&&document.querySelector("#start").getBoundingClientRect().bottom<=innerHeight})()`)); await sleep(150);
  ok(w, "첫 화면에 마스코트 셋", await js(`(async()=>{const l=[...document.querySelectorAll(".crew img")];await Promise.all(l.map(i=>i.decode()));return l.length===3&&l.every(i=>i.naturalWidth>0)})()`));
  await look("01-첫화면"); await click("#start"); await say("어른 늘리기"); await say("아이 늘리기"); ok(w, "인원: 어른 2, 아이 1", (await txt(".who strong")) === "3"); await look("02-인원"); await next();
  ok(w, "안 고르면 계속을 누를 수 없음", await locked()); await tap("매일"); await look("03-요일"); await next();
  for (const m of ["아침", "점심", "저녁"]) await tap(m); await look("04-끼니"); ok(w, "7일 × 3끼 = 21끼", (await txt("#app")).includes("21끼")); await next();
  ok(w, "여러 끼면 맛을 묻지 않고 부엌으로", /부엌/.test(await txt("h1")) && (await txt(".bar small")) === "4/10");
  for (const m of ["전자레인지", "프라이팬", "냄비", "찜기", "믹서"]) await tap(m); const slow = () => js(`Planner.blockReason(recipe("R60"), D, { ...cond(), allergies: [], diets: [], soldOut: [] })`); ok(w, "처음에는 30분 이내, 40분 요리는 빠짐", (await txt("#minutes [aria-pressed=true]")) === "30분 이내" && (await slow()) === "40분 걸림"); await tap("상관없음"); ok(w, "시간 상관없음이면 40분 요리도 나옴", (await slow()) === null); await look("06-부엌"); await goBack(); ok(w, "휴대폰 뒤로 가기 → 앞 질문, 답은 그대로", (await js("S.meals.join()")) === "0,1,2" && /언제 먹을까요/.test(await txt("h1"))); await next(); await next();
  const held = (k) => js(`document.querySelectorAll("[data-${k}][aria-pressed=true]").length`), all = await js("D.seasonings.length");
  ok(w, "양념: 처음에는 다 켜져 있고 장류가 맨 앞", (await held("pantry")) === all && (await js(`[...document.querySelectorAll("[data-pantry]")].slice(0,3).map(e=>e.textContent).join()`)) === "간장,된장,고추장"); await look("06b-양념");
  await tap("하나도"); ok(w, "양념: 모두 끄기", (await held("pantry")) === 0); await tap("다 있어요"); await click('[data-pantry="gochujang"]'); ok(w, "양념: 고추장만 끔", (await held("pantry")) === all - 1 && !(await js(`[...document.querySelectorAll(".pick.pill[aria-pressed=true]")].length`))); await next();
  ok(w, "집에 있는 재료: 15개만 보이고 '없어요'가 켜져 있어 바로 넘어갈 수 있음", (await js(`document.querySelectorAll("[data-have]").length`)) === 15 && await js(`document.querySelector("#have-none").getAttribute("aria-pressed")==="true"&&!document.querySelector("#next").disabled`)); await look("06c-냉장고처음");
  const find = (q) => js(`(()=>{const e=document.querySelector("#find");e.value=${JSON.stringify(q)};e.dispatchEvent(new Event("input"))})()`), shown = () => js(`[...document.querySelectorAll("#found [data-have]")].map(e=>e.dataset.have).join()`);
  ok(w, "냉장고: 모든 재료를 이름으로 찾을 수 있음", await js(`D.ingredients.every(i=>findFood(i.name).includes(i.ingredient_id))&&findFood("계란").includes("egg")`));
  await find("당근"); ok(w, "냉장고: 찾은 재료만 나옴", (await shown()) === "carrot"); await click('#found [data-have="carrot"]'); await find(""); ok(w, "냉장고: 찾아서 고른 것은 검색어를 지워도 남음", (await shown()) === "carrot" && (await js("S.have.join()")) === "carrot" && await js(`document.querySelector("#have-none").getAttribute("aria-pressed")==="false"`));
  await find("망고"); ok(w, "냉장고: 없는 재료는 없다고 알림", (await txt("#found")).includes("재료표에 없습니다")); await look("06d-냉장고검색"); await click("#have-none"); ok(w, "냉장고: '없어요'를 누르면 모두 풀림", (await js("S.have.length")) === 0 && (await shown()) === ""); await click('[data-have="onion"]'); await click('[data-have="tofu"]'); await look("06c-냉장고");
  await goBack(); await next(); ok(w, "냉장고: 돌아와도 고른 것이 남음", (await held("have")) === 2); await next();
  await tap("해산물까지"); await look("07-식단제한"); await next();
  await tap("땅콩"); await tap("양파"); await tap("다 잘 먹어요"); ok(w, "'다 잘 먹어요'를 누르면 고른 것이 모두 풀림", (await js(`document.querySelectorAll(".small[aria-pressed=true]").length`)) === 0); await tap("달걀"); await tap("버섯"); ok(w, "못 먹는 것 한 화면에 같은 이름이 두 번 없음", await js(`(()=>{const l=[...document.querySelectorAll(".pick.small b")].map(e=>e.textContent);return l.length===Planner.ALLERGENS.length+DISLIKE.length&&new Set(l).size===l.length})()`)); await look("08-못먹는것"); await next(); await tap("네,"); await look("10-칼로리"); await next();
  ok(w, "예산이 마지막 질문", (await txt(".bar small")) === "10/10" && (await txt("#next")) === "식단 짜기");
  // 냉장고에 양파와 두부가 있다고 답했으므로 5,000원으로도 끼니는 다 채워진다.
  const drag = async (v) => { await js(`(()=>{const e=document.querySelector("#budget");e.value=${v};e.dispatchEvent(new Event("input"))})()`); await sleep(500); return txt("#budget-fit"); };
  const fits = [await drag(5000), await drag(20000), await drag(140000)]; ok(w, "예산 막대를 끄는 중에도 문구가 바뀜", fits.join() === "같은 메뉴가 겹칩니다,같은 메뉴가 겹칩니다,충분합니다", fits.join(", "));
  await js(`(()=>{const e=document.querySelector("#budget");e.value=140000;e.dispatchEvent(new Event("input"));e.dispatchEvent(new Event("change"))})()`); await look("05-예산"); ok(w, "예산 막대", (await num("#budget-now")) === 140000 && (await js(`document.querySelector("#budget").step`)) === "5000"); await next();
  await js("new Promise(r=>setTimeout(r,900))"); await look("11-짜는중"); await home();
  const ids = await js(`[...document.querySelectorAll("[data-recipe]")].map(e=>e.dataset.recipe)`);
  const D = JSON.parse(fs.readFileSync(path.join(ROOT, "assets/sample.json"), "utf8")), bad = ids.filter((id) => D.recipes.find((r) => r.recipe_id === id).ingredients.some((x) => ["egg", "oyster_m", "enoki", "button_m", "king_oyster", "shiitake", "pork", "ham", "chicken", "beef"].includes(x.ingredient_id)));
  ok(w, "21끼에 달걀·버섯·고기가 없음", ids.length === 21 && !bad.length, `${ids.length}끼 ${bad}`);
  ok(w, "없는 고추장이 드는 메뉴가 없음", !ids.some((id) => D.recipes.find((r) => r.recipe_id === id).seasonings.includes("gochujang")));
  ok(w, "냉장고의 양파·두부는 장보기에 없음", await js(`S.have.join()==="onion,tofu"&&!result.items.some(i=>S.have.includes(i.id))`), await js(`"양파·두부를 쓰는 끼니 "+result.menu.filter(r=>r.ingredients.some(x=>S.have.includes(x.ingredient_id))).length+"개"`));
  await look("12-21끼홈"); await click("#see-all"); ok(w, "끼니 금액의 합 = 총액 (어른 2, 아이 1)", (await js(`[...document.querySelectorAll("[data-cost]")].reduce((s,e)=>s+Number(e.dataset.cost),0)`)) === (await js(`Number(document.querySelector(".card.sun").textContent.split("장보기")[1].replace(/\\D/g,""))`))); await look("13-21끼전체");
}

// 3. 끼니와 당기는 맛. 자리마다 맞는 메뉴가 오는지, 예산과 아낀 금액이 맞는지 본다.
async function extras({ w, js, click, say, txt, look, home, goBack }) {
  const make = async (x) => { await js(`(()=>{S=blank();Object.assign(S,{days:[0,1,2],meals:[0,1,2],budget:80000,tools:["전자레인지","프라이팬","냄비"],diet:"",noAllergy:true,kcal:0},${JSON.stringify(x)});build()})()`); await home(); };
  const good = () => js(`(()=>{const r=result;return r.menu.length===S.slots.length&&r.total<=S.budget&&r.menu.every((m,i)=>Planner.fits(m,kindOf(S.slots[i].m))&&!Planner.blockReason(m,D,cond()))})()`);
  await make({}); ok(w, "아침·점심·저녁 9끼가 서로 다름", (await good()) && (await js("result.menu.length")) === 9 && (await js("new Set(result.menu).size")) === 9);
  ok(w, "야식·디저트 전용 메뉴가 남아 있지 않음", await js(`D.recipes.every(r=>r.fits.includes("meal"))&&TIMES.join()==="아침,점심,저녁"`)); await js(`go("recipes")`); await say("전부"); ok(w, "레시피 '전부'에도 디저트가 없음", !(await js(`!!document.querySelector("[data-card^=S],[data-card=N04]")`))); await goBack();
  ok(w, "바꿔도 종류가 그대로", await js(`(()=>{for(let i=0;i<S.slots.length;i++){swapMeal(i);if(!result.items.length)return false}return true})()`) && (await good()));
  await js(`(()=>{const i=1;S.cooked[0]=true;const id=result.menu[i].ingredients[0].ingredient_id;S.soldOut=[id];replan(id,"시험")})()`); ok(w, "재료가 없어 다시 짜도 종류와 예산이 맞음", await good());
  const unused = await js(`(()=>{const out=[];for(const id of QUICK){S=blank();Object.assign(S,{days:[0,1,2],meals:[2],budget:30000,tools:["전자레인지","프라이팬","냄비"],diet:"",noAllergy:true,kcal:0,have:[id]});build();if(!result.menu.some(r=>r.ingredients.some(x=>x.ingredient_id===id))||result.items.some(i=>i.id===id))out.push(food(id).name)}return out})()`); ok(w, "집에 있다고 고른 재료 15개는 저마다 식단에 쓰이고 장보기에서 빠짐", !unused.length, unused.join(", "));
  ok(w, "간편식 끼니 자료가 맞음", await js(`(()=>{const l=D.recipes.filter(r=>/^E/.test(r.recipe_id)),sea=D.seasonings.map(s=>s.seasoning_id);return l.length===21&&l.every(r=>r.ingredients.every(x=>food(x.ingredient_id)&&N.foods[x.ingredient_id]&&x.grams>0)&&r.seasonings.every(s=>sea.includes(s))&&nutri(r).kcal>0)&&findFood("스팸").join()==="spam"&&findFood("만두").join()==="mandu"})()`));
  ok(w, "만두·캔햄·소시지는 채식과 돼지고기 제외에서 빠짐", await js(`["채식","돼지고기 제외"].every(t=>D.recipes.filter(r=>r.ingredients.some(x=>["mandu","spam","vienna","bacon"].includes(x.ingredient_id))).every(r=>Planner.blockReason(r,D,{...cond(),diets:[t],have:[],soldOut:[]})))`));
  await make({ meals: [2] }); await js(`go("shop")`); await click("#home-pick"); await look("35-집에있는재료"); const cut = await js(`(()=>{const need=new Set(result.menu.flatMap(r=>r.ingredients.map(x=>x.ingredient_id))),l=[...document.querySelectorAll("#sheet .pick")],was=result.total;const one=result.items[0].id;l.find(b=>b.textContent===food(one).name).click();return {n:l.length===need.size,less:result.total<was,gone:!result.items.some(i=>i.id===one),same:result.menu.length}})()`);
  ok(w, "장보기: 필요한 재료만 보이고, 고르면 빠지고 총액이 줄어듦", cut.n && cut.less && cut.gone && cut.same === 3, JSON.stringify(cut)); await js("closeSheet()"); await look("36-장보기위쪽");
  for (const t of await js("THEME.map(t=>t[0])")) { await make({ days: [1], meals: [1], themes: [t], maxMinutes: 999, tools: ["전자레인지", "프라이팬", "냄비", "찜기", "믹서"] }); ok(w, `맛: ${t} 1끼 중 1끼`, (await good()) && (await txt("#taste")).includes("1끼 중 1끼"), await js("result.menu.map(m=>m.name).join(', ')+' '+result.total")); }
  // 예산 화면의 말이 바로 뒤에 짠 식단과 맞는지, 짜 보기가 지금 식단을 바꾸지 않는지 본다.
  const fits = await js(`(()=>{const out=[],seen=new Set();for(const x of [{},{allergies:["달걀"],tools:["프라이팬","전자레인지"]},{allergies:["대두","밀"],tools:["전자레인지"]},{have:["onion","tofu","egg"],kcal:500},{meals:[0,1,2],diet:"채식"}])for(const budget of [5000,8000,12000,20000,60000]){S=blank();Object.assign(S,{days:[0,1,2,3,4],meals:[2],tools:["전자레인지","프라이팬","냄비"],diet:"",kcal:0},x,{budget});go("ask",4);const say=document.querySelector("#budget-fit").textContent,kept=!S.slots.length&&!S.dropped.length;build();const n=result.menu.length,want=!n&&!result.poolSize?"맞는 메뉴가 없습니다":result.short||S.dropped.some(t=>t.startsWith("예산이"))?"조금 모자랍니다":new Set(result.menu).size<n?"같은 메뉴가 겹칩니다":"충분합니다";seen.add(say);if(say!==want||!kept)out.push(JSON.stringify(x)+budget+say+"/"+want)}return {out,seen:[...seen]}})()`);
  ok(w, "예산 화면의 말 = 실제로 짠 식단 (조건 5 × 예산 5)", !fits.out.length && fits.seen.length >= 3, fits.out.join(" ") || fits.seen.join(", "));
  ok(w, "맞는 메뉴가 없으면 예산 탓으로 말하지 않음", await js(`(()=>{S=blank();Object.assign(S,{days:[0],meals:[2],tools:["오븐"],diet:"",kcal:0,maxMinutes:20,pantry:[]});go("ask",4);return document.querySelector("#budget-fit").textContent+document.querySelector("#budget-more").textContent})()`).then((t) => /맞는 메뉴가 없습니다예산을 늘려도/.test(t)));
  const wait35 = await js(`(()=>{S=blank();Object.assign(S,{days:[0,1,2,3,4,5,6],meals:[0,1,2],budget:60000,tools:TOOL.map(t=>t[0]),diet:"",kcal:0,maxMinutes:999});const t=performance.now();trial();return Math.round(performance.now()-t)})()`); ok(w, "가장 긴 식단도 1초 안에 판단", wait35 < 1000, `${wait35}ms`);
  await js(`S=blank();S.days=[0];go("ask",2)`); ok(w, "끼니 선택지는 아침·점심·저녁 셋", (await js(`[...document.querySelectorAll(".meal b")].map(b=>b.textContent).join()`)) === "아침,점심,저녁"); for (const i of [1, 2, 3]) await click(`.meal:nth-of-type(${i})`); await look("33-끼니셋");
  // 당기는 맛은 끼니가 딱 하나일 때만 묻는다.
  const has = () => js(`asking().includes(3)`), set = (days, meals) => js(`S=blank();S.days=${JSON.stringify(days)};S.meals=${JSON.stringify(meals)};go("ask",2)`);
  const when = []; for (const [d, m, want] of [[[1], [1], true], [[1], [0], true], [[1], [1, 2], false], [[1, 2], [1], false]]) { await set(d, m); if ((await has()) !== want) when.push(`${d}/${m}`); } ok(w, "맛은 딱 한 끼일 때만 물음 (4가지)", !when.length, when.join(" "));
  await set([1], [1]); await click("#next"); ok(w, "화요일 점심만 고르면 맛을 물음", /당기는 맛/.test(await txt("h1")) && (await txt(".bar small")) === "4/11" && await js(`document.querySelector("#next").disabled`)); await look("04b-맛");
  await click(".tile:nth-of-type(4)"); await click(".tile:nth-of-type(6)"); ok(w, "'아무거나'를 누르면 고른 맛이 풀림", (await js("S.themes.length")) === 0); await click(".tile:nth-of-type(1)"); await click("#next");
  await goBack(); await goBack(); await click(".meal:nth-of-type(3)"); await click("#next"); ok(w, "끼니를 늘리면 고른 맛을 버리고 건너뜀", /부엌/.test(await txt("h1")) && (await js("S.themes.length")) === 0);
  await js(`S=blank();Object.assign(S,{days:[0],meals:[2]});S.themes=["특별한 날"];go("ask",5)`); ok(w, "특별한 날은 시간 안내가 나옴", /30분이 넘습니다/.test(await txt("#slow-note")));
  const big = await js(`(()=>{Object.assign(S,{days:[0,1,2,3,4,5,6],meals:[0,1,2],budget:150000,tools:TOOL.map(t=>t[0]),diet:"",kcal:0,maxMinutes:999});const t=performance.now();build();return Math.round(performance.now()-t)})()`); await home(); ok(w, "7일 × 3끼도 3초 안에 짬", (await good()) && big < 3000, `${big}ms, ${await js("planText()")}`);
}

// 4. 설정을 저장하고, 앱을 새로 연 뒤 불러와 질문 네 개로 짠다.
async function keeps({ w, js, click, txt, look, home, goBack, send }) {
  const next = () => click("#next"), stored = () => js(`JSON.parse(localStorage.getItem("mwohae-setup"))`), reopen = async () => { await js("window.old=1"); await send("Page.navigate", { url: (await js("location.href")) }); for (let i = 0; i < 60 && !(await js(`!window.old&&!!document.querySelector("#start")`)); i++) await sleep(100); };
  const full = () => js(`(()=>{S=blank();Object.assign(S,{adults:2,days:[0,1],meals:[2],budget:40000,tools:["프라이팬","전자레인지","냄비"],diet:"",allergies:["달걀"],allergyText:"키위",dislikes:["버섯"],have:["onion"],kcal:0,pantry:S.pantry.filter(x=>x!=="gochujang")});go("ask",4)})()`);
  const guide = async (word) => { await click("#load"); await sleep(150); return (await txt("#sheet")).includes(word); };
  ok(w, "저장 전에도 불러오기가 보이고 첫 화면에 다 들어옴", await js(`!!document.querySelector("#start.primary")&&["#load","#demo"].every(q=>{const r=document.querySelector(q).getBoundingClientRect();return r.height>=44&&r.bottom<=innerHeight})`)); await look("38-저장전첫화면");
  ok(w, "저장한 것이 없으면 저장하는 법을 알려 줌", await guide("아직 저장한 설정이 없습니다")); await look("39-저장안내"); await click("#load-start"); ok(w, "안내에서 바로 첫 질문으로", (await txt(".bar small")) === "1/10" && await js("sheet.hidden"));
  await full(); await next(); await home(); ok(w, "고르지 않으면 아무것도 저장하지 않음", (await stored()) === null);
  await full(); await click(".keep"); await look("40-저장고르기"); await next(); await home(); const o = await stored(); ok(w, "저장을 고르면 기기에 남음", o && o.allergies.join() === "달걀" && o.noPantry.join() === "gochujang" && !("have" in o));
  await reopen(); ok(w, "다시 열면 불러오기가 보이고 첫 화면에 다 들어옴", await js(`!!document.querySelector("#load.primary")&&document.querySelector("#demo").getBoundingClientRect().bottom<=innerHeight`)); await look("41-불러오기");
  await click("#load"); ok(w, "짜기 전에 알레르기를 보여 줌", (await txt("#usual-9")).includes("달걀, 버섯, 키위") && (await txt("#usual-6")).includes("고추장")); await look("42-저장한설정");
  await click("#usual-9"); await js(`(()=>{const e=[...document.querySelectorAll(".pick.small")].find(b=>b.textContent.includes("우유"));e.click()})()`); await look("43-하나고치기"); await goBack(); ok(w, "저장을 안 누르고 돌아오면 그대로", !(await txt("#usual-9")).includes("우유") && (await stored()).allergies.join() === "달걀");
  await click("#usual-9"); await js(`[...document.querySelectorAll(".pick.small")].find(b=>b.textContent.includes("우유")).click()`); await next(); await sleep(150); ok(w, "하나만 고쳐 저장", (await txt("#usual-9")).includes("달걀, 우유, 버섯, 키위"));
  await click("#use"); ok(w, "질문이 네 개로 줄고 요일이 채워져 있음", (await txt(".bar small")) === "1/4" && (await js("S.days.join()")) === "0,1"); await next(); await next(); await next(); ok(w, "네 번째가 마지막이고 예산, 냉장고는 비어 있음", (await txt("#next")) === "식단 짜기" && (await js("S.have.length")) === 0 && (await js(`!!document.querySelector("#budget-now")`))); await look("44-마지막질문"); await next(); await home();
  ok(w, "불러온 알레르기·양념·인원으로 짬", await js(`result.menu.length===2&&S.adults===2&&["달걀","우유"].every(a=>cond().allergies.includes(a))&&result.menu.every(r=>!Planner.blockReason(r,D,cond())&&!r.seasonings.includes("gochujang"))`));
  await js("addSheet()"); await look("45-더하기"); await click("#add-edit"); ok(w, "조건 고치기는 열 개를 모두 보여 줌", (await txt(".bar small")) === "1/10"); await goBack();
  await js("addSheet()"); await click("#add-new"); await click("#wipe"); await look("46-지우기"); await click("#wipe-ok"); ok(w, "지우면 기기에서 사라지고 처음 화면으로", (await stored()) === null && await js(`!!document.querySelector("#start.primary")&&!document.querySelector("#load.primary")`));
  await js(`localStorage.setItem("mwohae-setup",JSON.stringify({...${JSON.stringify(o)},allergies:["없는이름"]}))`); await reopen(); ok(w, "앱과 맞지 않는 저장값은 쓰지 않고 새로 물음", !(await js(`!!document.querySelector("#load.primary")`)) && await guide("읽지 못했습니다"));
  const old = { ...o, allergies: [], noAllergy: true, allergyText: "", noDislike: false, dislikes: ["버섯", "새우", "달걀", "오징어·낙지", "조개·홍합"] };
  await js(`localStorage.setItem("mwohae-setup",${JSON.stringify(JSON.stringify(old))})`); await reopen(); await click("#load"); ok(w, "전에 저장한 싫어하는 재료도 못 먹는 것으로 불러옴", (await txt("#usual-9")).includes("갑각류, 달걀, 오징어, 조개류, 버섯"), await txt("#usual-9"));
  await click("#usual-9"); ok(w, "불러온 뒤 '다 잘 먹어요'는 꺼져 있음", await js(`document.querySelector(".pick.row").getAttribute("aria-pressed")==="false"`)); await goBack(); await goBack();
  await js(`localStorage.setItem("mwohae-setup",JSON.stringify({...${JSON.stringify(o)},meals:[2,3,4]}))`); await reopen(); ok(w, "전에 저장한 야식·디저트는 버리고 나머지는 불러옴", await js(`savedSetup().meals.join()==="2"&&savedSetup().allergies.join()==="달걀"`));
  await js(`localStorage.setItem("mwohae-setup","{깨짐")`); await reopen(); ok(w, "깨진 저장값에도 앱이 열림", await js(`!!document.querySelector("#start.primary")`));
}

// 2. 예시 조건으로 홈, 레시피, 장보기를 돈다.
async function trip({ w, js, click, say, txt, num, look, home, goBack, send, server }) {
  await click("#demo"); await home(); await look("20-홈");
  ok(w, "예시: 3끼, 14,077원, 30,923원 아낌", (await num("#total")) === 14077 && (await js(`document.querySelectorAll("[data-recipe]").length`)) === 3 && (await js(`document.querySelector(".sv").dataset.saved`)) === "30923");
  ok(w, "메뉴마다 아낀 금액의 합 = 전체 아낀 금액", Math.abs((await js(`[...document.querySelectorAll("[data-save]")].reduce((s,e)=>s+Number(e.dataset.save),0)`)) - 30923) <= 3 && (await txt(".sv mark")) === "30,923원" && /45,000원/.test(await txt(".versus")));
  ok(w, "조사값 출처와 샘플 표시", /전국 상표 제품 12월 23일 \(두부\)/.test(await txt("#app")) && /샘플 데이터/.test(await txt("#status")));
  await click("[data-recipe] .name"); await look("21-레시피"); ok(w, "열량에 추정 표시와 출처", /추정.*USDA/.test(await txt("#nutri"))); await say("만드는 법 · 4단계"); await look("22-만드는법");
  ok(w, "사진이 예시임을 표시", /비슷한 요리의 예시/.test(await txt("#app"))); await click("#cook"); await look("23-요리"); ok(w, "요리: 모든 단계가 한 화면에 있고 다음·타이머가 없음", await js(`document.querySelectorAll("#app.cook .steps li").length===4&&!document.querySelector("#step,.timer,.clock")`)); await click("#cook-done"); await goBack();
  ok(w, "다 만들면 해 먹은 끼니로 표시", (await js(`document.querySelectorAll(".dish.done").length`)) === 1);
  const m1 = await js(`[...document.querySelectorAll("[data-recipe]")].map(e=>e.dataset.recipe)`); await click("[data-more='1']"); await look("20b-끼니창"); await click("#meal-swap"); const m2 = await js(`[...document.querySelectorAll("[data-recipe]")].map(e=>e.dataset.recipe)`); ok(w, "한 끼만 바뀜", m1[0] === m2[0] && m1[1] !== m2[1] && m1[2] === m2[2] && (await num("#total")) <= 20000);
  await click("#see-all"); await look("20c-전체식단"); await click("[data-swap='2']"); await goBack(); ok(w, "전체 식단에서도 바꿈", (await js(`document.querySelectorAll("[data-recipe]")[2].dataset.recipe`)) !== m2[2] && (await num("#total")) <= 20000);
  // 손잡이를 끌어 끼니를 맞바꾼다. 해 먹은 표시는 메뉴를 따라가고 총액은 그대로다.
  const plan = () => js(`JSON.stringify([result.menu.map(m=>m.recipe_id),result.menu.map((_,i)=>!!S.cooked[i]),result.total])`).then(JSON.parse), spot = (i) => js(`(()=>{const r=document.querySelector("[data-grip='${i}']").getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
  await click("#see-all"); await js("app.scrollTop=0"); const p0 = await plan(), [gx, g0] = await spot(0), touch = (type, y) => send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: gx, y }] });
  await touch("touchStart", g0); await touch("touchMove", g0 + 20);
  // 놓을 끼니가 화면 밖이면 아래 끝에 대고 저절로 내려오기를 기다린다.
  const tall = await js("innerHeight"); let g2 = (await spot(2))[1]; for (let i = 0; i < 40 && g2 > tall - 75; i++) { await touch("touchMove", tall - 20); await sleep(50); g2 = (await spot(2))[1]; }
  await touch("touchMove", g2); await sleep(60); await look("20d-끌기"); await touch("touchEnd"); await sleep(120); const p1 = await plan();
  ok(w, "손가락으로 끌면 두 끼니만 맞바뀌고 총액은 그대로", p1[0].join() === [p0[0][2], p0[0][1], p0[0][0]].join() && p1[1].join() === [p0[1][2], p0[1][1], p0[1][0]].join() && p1[2] === p0[2], await txt("#toast"));
  await js("app.scrollTop=0"); await touch("touchStart", (await spot(0))[1]); await touch("touchMove", 5); await sleep(60); await touch("touchEnd"); await sleep(80); ok(w, "빈 곳에 놓으면 그대로", (await plan()).join() === p1.join());
  await click("[data-grip='0']"); await click("[data-grip='2']"); ok(w, "손잡이 두 개를 차례로 눌러도 맞바뀜", (await plan()).join() === p0.join()); await goBack();
  await click("#tab-journal"); await look("24b-기록");
  await js(`document.querySelector(".slide").scrollIntoView({block:"center",behavior:"instant"})`); await sleep(80); const fat = () => js(`(()=>{const g=[...document.querySelectorAll("#kcal .gauge")].pop().getBoundingClientRect(),p=document.querySelector("#kcal").getBoundingClientRect();return g.right<=p.right})()`), pull = async (sel, dx) => { const [x, y] = await js(`(()=>{const r=document.querySelector("${sel}").getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`); for (const [type, at] of [["mousePressed", x], ["mouseMoved", x + dx / 2], ["mouseMoved", x + dx], ["mouseReleased", x + dx]]) await send("Input.dispatchMouseEvent", { type, x: at, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 }); await sleep(80); };
  const cutOff = !(await fat()); await pull(".slide i", 120); const shown = await fat(); await look("24c-지방"); await pull("#kcal .gauges", 200); const backTo = !(await fat()); await pull("#kcal .gauges", -140); ok(w, "열량: 가로 바나 칸을 끌면 지방 칸이 다 보임", cutOff && shown && backTo && (await fat()), [cutOff, shown, backTo].join()); await js("app.scrollTop=0"); ok(w, "기록: 전체 = 먹은 것 + 남은 것", await js(`(()=>{const [a,b,c]=[...document.querySelectorAll("#kcal .meter b")].map(e=>+e.textContent.replace(/\\D/g,""));return a===b+c&&c>0})()`)); await click("#saved"); ok(w, "기록에서 아낀 금액으로", await js(`!!document.querySelector("#saved-card")`)); await goBack();
  // 옆의 바를 마우스로 잡아 내린다.
  await click("#tab-recipes"); await sleep(80);
  await js(`app.scrollTop=0`); await sleep(80); const hold = await js(`(()=>{const k=document.querySelector("#roll>div").getBoundingClientRect();return [k.x+k.width/2,k.y+k.height/2]})()`), mouse = (type, y) => send("Input.dispatchMouseEvent", { type, x: hold[0], y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
  await mouse("mousePressed", hold[1]); await mouse("mouseMoved", hold[1] + 60); await mouse("mouseMoved", hold[1] + 120); await look("35-바"); await mouse("mouseReleased", hold[1] + 120); await sleep(60); const down = await js("app.scrollTop"), knob = await js(`document.querySelector("#roll>div").getBoundingClientRect().y+22`) - hold[1]; await mouse("mouseMoved", hold[1] + 200);
  ok(w, "바를 잡고 내리면 화면이 내려가고, 놓으면 멈춤", down > 100 && Math.abs(knob - 120) < 3 && (await js("app.scrollTop")) === down, `화면 ${Math.round(down)}px, 조각 ${Math.round(knob)}px`); await js(`app.scrollTop=0`);
  await click("#tab-recipes"); await look("24-레시피목록"); ok(w, "맞는 메뉴에 달걀 요리 없음", !(await js(`!!document.querySelector("[data-card=R09],[data-card=R10]")`))); await say("전부"); ok(w, "전부에서는 빠진 까닭 표시", (await js(`document.querySelector("[data-card=R09]").textContent`)).includes("달걀 알레르기"));
  ok(w, "아래 탭은 넷, 내린 값 없음", (await js(`[...document.querySelectorAll("#tabs button")].map(b=>b.title).join()`)) === "레시피,식단,장보기,기록");
  await click("#tab-shop"); await look("26-장보기"); const before = await num("#total"), first = await js(`document.querySelector("[data-home]").dataset.home`);
  await click(`[data-home=${first}]`); ok(w, "집에 있어요 → 목록과 총액에서 빠짐", (await num("#total")) < before && !(await js(`!!document.querySelector("[data-item=${first}]")`))); await click(".chipb"); ok(w, "다시 넣으면 총액이 돌아옴", (await num("#total")) === before);
  await click(".tick"); ok(w, "샀어요 표시", (await js(`document.querySelectorAll(".shop.done").length`)) === 1); await click(".tick"); ok(w, "다시 누르면 취소", (await js(`document.querySelectorAll(".shop.done").length`)) === 0);
  const last = await js(`[...document.querySelectorAll("[data-item]")].pop().dataset.item`); await click(`[data-item=${last}] .name`); await look("27-값이다를때"); await click("#gone"); ok(w, "없어요 → 그 재료 없이 다시 짬", !(await js(`!!document.querySelector("[data-item=${last}]")`)) && (await num("#total")) <= 20000, await txt("#toast"));
  await click("[data-item] .name"); await goBack(); ok(w, "창이 열린 채 뒤로 가기 → 창만 닫힘", await js(`document.querySelector("#sheet").hidden&&!!document.querySelector("#finish")`));
  await click("[data-item] .name"); await js(`(()=>{const e=document.querySelector("#real");e.value=9000;e.form.requestSubmit()})()`); await js("new Promise(r=>setTimeout(r,80))"); ok(w, "비싸요 → 예산 안에서 다시 짬", /9,000원이라서/.test(await txt("#toast")) && (await num("#total")) <= 20000, await txt("#toast"));
  const sum = await num("#total"); await click("#finish"); await sleep(250); ok(w, "장보기 완료 → 캐릭터 셋이 응원", (await txt("#cheer")).includes("아자!") && await js(`(async()=>{const l=[...document.querySelectorAll("#cheer img")];await Promise.all(l.map(i=>i.decode()));return l.length===3&&l.every(i=>i.naturalWidth>0)})()`)); await look("27b-응원");
  await sleep(2600); ok(w, "응원은 저절로 사라짐", !(await js(`!!document.querySelector("#cheer")`))); await look("28-아낀금액"); ok(w, "장보기 완료 → 아낀 금액", (await js(`+document.querySelector("#saved-card").dataset.saved`)) === 45000 - sum && (await txt("#saved-card")).includes("더 아꼈어요"));
  await js(`(()=>{const e=document.querySelector("#paid");e.value=50000;e.form.requestSubmit()})()`); ok(w, "더 썼으면 그대로 알림", (await txt("#saved-card")).includes("이번에는 5,000원 더 들었어요"));
  await click("#report"); await look("29-월리포트"); ok(w, "월 리포트 예시 표시, 172,000원", (await txt("#example")).includes("예시 기록") && (await txt("#month")).includes("172,000원"));
  // 인터넷이 끊겨도 다시 열리는지 본다.
  const man = (await send("Page.getInstallabilityErrors")).result.installabilityErrors; ok(w, "휴대폰에 설치할 수 있는 조건을 갖춤", !man.length, JSON.stringify(man));
  await js("navigator.serviceWorker.ready.then(()=>1)"); server.closeAllConnections(); server.close(); await sleep(200); await send("Page.reload"); await sleep(300); const t0 = Date.now(); while (Date.now() - t0 < 15000 && !(await js(`!!document.querySelector("#start")`))) await sleep(100); const late = Date.now() - t0;
  ok(w, "서버를 꺼도 앱이 다시 열림", await js(`!!document.querySelector("#start")`), `${late}ms`); await click("#demo"); await home(); ok(w, "서버를 꺼도 식단을 짬", (await num("#total")) === 14077);
}

(async () => {
  const kill = setTimeout(() => { console.error("시간 초과"); running.forEach((c) => c.kill()); process.exit(2); }, 150000);
  // Chrome을 한꺼번에 네 개까지만 띄운다. 더 띄우면 느려져 멀쩡한 시험이 "응답 없음"으로 멈춘다.
  const jobs = [[390, "예시"], [320, "예시"], [390, "질문"], [320, "질문"], [390, "추가"], [320, "추가"], [390, "저장"], [320, "저장"]].filter(([, f]) => !process.argv[3] || f === process.argv[3]); const worker = async () => { while (jobs.length) { const [w, f] = jobs.shift(); await session(w, f).catch((e) => ok(w, f + " 시험 중단", false, e.message)); } };
  try { await Promise.all(Array.from({ length: 4 }, worker)); }
  finally { clearTimeout(kill); running.forEach((c) => c.kill()); }
  for (const [w, n, p, m] of results.sort((a, b) => b[0] - a[0])) console.log(`| ${w}px | ${n} | ${p ? "통과" : "실패"} | ${m} |`);
  const bad = results.filter((r) => !r[2]).length; console.log(`\n${results.length}개 중 실패 ${bad}개`); process.exit(bad ? 1 : 0);
})();
