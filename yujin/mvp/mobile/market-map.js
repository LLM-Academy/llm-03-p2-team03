/* 재료를 파는 골목과 약도. 골목 이름과 자리는 부전마켓타운 안내도(https://bjm1206.iwinv.net/?sec=pictureMap, 2026-12-29 확인)를 보고 옮겼다.
   그림은 베끼지 않고 새로 그렸다. 길이와 각도는 어림이다. 점포는 현장조사 전이라 넣지 않는다. */
(function () {
  "use strict";
  // 자리는 원본 안내도를 1850px로 줄였을 때의 좌표다. 지하철 길이 가로로 눕도록 돌려서 그린다.
  const spot = ([x, y]) => [(0.545 * x - 0.839 * y + 905) * 0.285, (0.839 * x + 0.545 * y - 885) * 0.285], at = (p) => spot(p).map((n) => n.toFixed(1)).join(" "), line = (l) => "M" + l.map(at).join("L");
  // 골목이 만나는 곳까지 길을 따라 이어 그린다. 안내도의 이름표보다 길게 뻗은 곳이 있어 품목이 바뀌는 자리는 어림이다.
  const MID = [940, 1088], EAST = [1050, 905], SOUTH = [1140, 1195];
  const ALLEY = {
    farm: ["농산물·채소거리", [[512, 1097], [645, 1021]]], vegfruit: ["채소·과일거리", [[575, 1061], [622, 1235], [660, 1290]], [[622, 1235], [830, 1124], MID]], side: ["농산물·야채·부식거리", [[690, 1512], [823, 1286], MID]],
    fruitveg: ["과일·야채거리", [[823, 1286], [1003, 1415]]], dryside: ["건어물·부식·야채거리", [[887, 1176], [1076, 1298]]], vegsalt: ["야채·과일·젓갈거리", [[1003, 1415], SOUTH]],
    seaveg: ["해산물·야채·젓갈거리", [MID, EAST]], fish: ["생선·해산물·어묵거리", [EAST, [1150, 735]]], live: ["해산물·생선·족발·활어거리", [EAST, [1062, 985], SOUTH]],
    dry: ["건어물거리", [[828, 915], MID]], dry2: ["건어물·부식거리", [[955, 770], EAST]], fruit: ["과일거리", [[650, 840], [815, 1132]], [[750, 785], [828, 915]], [[838, 736], [985, 1012]]],
    meat: ["축산물거리", [SOUTH, [1250, 1290]]], nuts: ["어묵·식육·건과류·죽거리", [MID, SOUTH]], grain: ["쌀·곡물거리", [[750, 785], [838, 736]]],
  };
  // 재료 종류마다 색이 남을 골목. 이름에 그 품목이 적힌 골목 가운데 대표 품목이 같은 곳만 고른다.
  const KIND = { veg: ["farm", "vegfruit", "side", "fruitveg", "dryside", "vegsalt"], fruit: ["fruit"], fish: ["fish", "seaveg", "live"], dried: ["dry", "dry2"], salted: ["seaveg", "vegsalt"], meat: ["meat", "nuts"], nut: ["nuts"], grain: ["grain"], cake: ["fish", "nuts"], side: ["side", "dryside", "dry2"] };
  const ONLY = { strawberry: "fruit", lemon: "fruit", pear: "fruit", apple: "fruit", persimmon: "fruit", banana: "fruit", pineapple: "fruit", anchovy: "dried", kelp: "dried", seaweed: "dried", laver: "dried", salted_shrimp: "salted", peanut: "nut", walnut: "nut", almond: "nut", sticky_rice: "grain", mung_bean: "grain", soybean: "grain", fishcake: "cake", crabstick: "cake", tofu: "side", sprout: "side", kimchi: "side", egg: null };
  const ZONE = { "채소": "veg", "수산": "fish", "달걀·정육": "meat" };
  const kindOf = (f) => f.ingredient_id in ONLY ? ONLY[f.ingredient_id] : ZONE[f.zone] || null;
  // 안내도에 파는 골목이 적혀 있지 않은 재료는 빈 목록을 돌려준다.
  const where = (f) => (KIND[kindOf(f)] || []).map((id) => ({ id, name: ALLEY[id][0] }));

  const NS = "http://www.w3.org/2000/svg", el = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; };
  const AREA = [[[500, 915], [585, 872], [715, 1165], [790, 1130], [640, 860], [828, 762], [962, 1010], [945, 1075], [820, 1262], [530, 1280]], [[575, 900], [640, 862], [790, 1128], [715, 1165]], [[842, 745], [1012, 640], [1090, 760], [1200, 960], [1320, 1130], [1000, 1680], [900, 1612], [735, 1492], [668, 1420], [820, 1262], [945, 1075], [962, 1010]], [[1052, 640], [1110, 572], [1176, 612], [1118, 738]], [[1143, 800], [1190, 722], [1276, 752], [1196, 892]]];
  // 품목과 상관없이 늘 보이는 큰길
  const ROAD = [[[690, 1512], [945, 1082], [1150, 735]], [[915, 1555], [1140, 1195], [1050, 940]], [[480, 935], [840, 735], [1060, 600]], [[945, 1082], [1140, 1195], [1250, 1290]]];
  // 통합 지도: 골목마다 대표 품목 하나로 색칠하고 이름표를 붙인다. [이름, 색, 골목, 이름표 자리]
  const GROUP = [["🥬 채소", "#9ad63f", ["farm", "vegfruit", "side", "fruitveg", "dryside", "vegsalt"], [[70, 119], [54, 178]]], ["🍎 과일", "#ff8fb0", ["fruit"], [[172, 71]]], ["🐟 생선", "#62bdf2", ["seaveg", "fish", "live"], [[236, 159]]], ["🦑 건어물", "#d39a52", ["dry", "dry2"], [[181, 109]]], ["🥩 고기", "#ff7a5c", ["meat", "nuts"], [[181, 205]]], ["🌾 곡물", "#ffd12e", ["grain"], [[238, 33]]]];
  const GREY = "#c3bbb0";
  // keep에 든 골목만 색을 남기고 나머지는 회색으로 그린다. 없으면 모두 색을 칠한다.
  function draw(keep, label) {
    const s = el("svg", { viewBox: "0 -34 384 327", class: "mapart", role: "img", "aria-label": label }), on = (id) => !keep || keep.includes(id);
    for (const l of AREA) s.append(el("path", { d: line(l) + "Z", fill: "#dcd6cd", stroke: "#dcd6cd", "stroke-width": 5, "stroke-linejoin": "round" }));
    const way = (l, color, w) => el("path", { d: line(l), fill: "none", stroke: color, "stroke-width": w, "stroke-linecap": "round", "stroke-linejoin": "round" });
    for (const l of [...ROAD, ...Object.values(ALLEY).flatMap((a) => a.slice(1))]) s.append(way(l, "#fffaf0", 14));
    // 기찻길과 지하철 길. 품목 색과 헷갈리지 않게 갈색으로만 그린다.
    s.append(way([[380, 831], [1300, 290]], "#b9a48f", 3), way([[880, 1935], [1760, 560]], "#8a7362", 7));
    const pill = (t, x, y, w, high, cls) => s.append(el("rect", { x: x - w / 2, y: y - high / 2, width: w, height: high, rx: cls === "exit" ? 5 : high / 2, fill: cls === "exit" ? "#fbe5a6" : "#fffaf0", stroke: "#3d2b1f", "stroke-width": 1.5 }), el("text", { x, y: y + .5, class: cls }, t));
    const stop = (t, p, w) => { const [x, y] = spot(p); pill(t, x, y, w, 20, "stop"); };
    stop("← 서면역", [1078, 1625], 58); stop("부전역 동해선", [1055, 434], 84); stop("부전역 1호선", [1565, 866], 74);
    // 1호선 부전역 출구. 자리는 안내도를 따르되 글자가 겹치지 않게 조금 벌렸다.
    for (const [t, x, y, w] of [["1번 출구", 226, 229, 50], ["3번", 268, 229, 28], ["2번", 237, 278, 28], ["4번", 268, 278, 28], ["5번", 335, 229, 28], ["7번", 366, 229, 28], ["6번", 335, 278, 28], ["8번", 366, 278, 28]]) pill(t, x, y, w, 18, "exit");
    const lines = GROUP.flatMap(([, color, list]) => list.map((id) => [id, color])).sort((a, b) => on(a[0]) - on(b[0]));
    // 아낀 금액의 형광펜처럼 테두리 없이 칠한다. 한 묶음으로 비치게 해 만나는 자리가 얼룩지지 않는다.
    const pen = el("g", { opacity: .88 }), ends = Object.values(ALLEY).flatMap((a) => a.slice(1)).flat().map(String);
    for (const [id, color] of lines) for (const l of ALLEY[id].slice(1)) { const p = way(l, on(id) ? color : GREY, 10); p.setAttribute("stroke-linecap", "butt"); p.setAttribute("data-alley", id); if (on(id)) p.setAttribute("data-on", ""); pen.append(p);
      // 다른 골목과 만나는 끝만 둥글게 메워 모서리가 삐져나오지 않는다.
      for (const q of [l[0], l.at(-1)]) if (ends.filter((e) => e === String(q)).length > 1) { const [x, y] = spot(q); pen.append(el("circle", { cx: x, cy: y, r: 5, fill: on(id) ? color : GREY })); } }
    s.append(pen);
    for (const [t, , list, where] of GROUP) if (list.some(on)) for (const [x, y] of where) pill(t, x, y, t.split(" ")[1].length * 11 + 35, 21, "group");
    return s;
  }
  window.Market = { where, draw, groups: GROUP.map((g) => g[0].split(" ")[1]), guess: (f) => kindOf(f) === "side", url: "https://bjm1206.iwinv.net/?sec=pictureMap" };
})();
