/* 재료를 파는 골목과 약도. 골목 이름과 자리는 부전마켓타운 안내도(https://bjm1206.iwinv.net/?sec=pictureMap, 2026-12-29 확인)를 보고 옮겼다.
   그림은 베끼지 않고 새로 그렸다. 길이와 각도는 어림이다. 점포는 현장조사 전이라 넣지 않는다. */
(function () {
  "use strict";
  // 자리는 원본 안내도를 1850px로 줄였을 때의 좌표다. 지하철 길이 가로로 눕도록 돌려서 그린다.
  const spot = ([x, y]) => [(0.545 * x - 0.839 * y + 905) * 0.285, (0.839 * x + 0.545 * y - 885) * 0.285], at = (p) => spot(p).map((n) => n.toFixed(1)).join(" "), line = (l) => "M" + l.map(at).join("L");
  const ALLEY = {
    farm: ["농산물·채소거리", [[512, 1095], [628, 1028]]], vegfruit: ["채소·과일거리", [[702, 1192], [830, 1122]], [[588, 1190], [646, 1280]]], side: ["농산물·야채·부식거리", [[704, 1490], [800, 1332]]],
    fruitveg: ["과일·야채거리", [[838, 1290], [950, 1372]]], dryside: ["건어물·부식·야채거리", [[900, 1180], [1058, 1282]]], vegsalt: ["야채·과일·젓갈거리", [[1012, 1392], [1118, 1232]]],
    seaveg: ["해산물·야채·젓갈거리", [[955, 1050], [1040, 915]]], fish: ["생선·해산물·어묵거리", [[1060, 880], [1140, 748]]], live: ["해산물·생선·족발·활어거리", [[1055, 965], [1128, 1150]]],
    dry: ["건어물거리", [[838, 940], [915, 1062]]], dry2: ["건어물·부식거리", [[972, 812], [1032, 900]]], fruit: ["과일거리", [[668, 875], [722, 968]], [[768, 818], [828, 915]], [[838, 778], [895, 868]]],
    meat: ["축산물거리", [[1150, 1202], [1242, 1282]]], nuts: ["어묵·식육·건과류·죽거리", [[962, 1100], [1098, 1192]]], grain: ["쌀·곡물거리", [[738, 772], [830, 722]]],
  };
  // 골목 번호는 재료와 상관없이 늘 같다. 위에 적은 차례가 번호다.
  const NO = Object.fromEntries(Object.keys(ALLEY).map((id, i) => [id, i + 1]));
  // 종류마다 안내도 이름에 그 품목이 적힌 골목만 넣는다.
  const KIND = { veg: ["farm", "vegfruit", "side", "fruitveg", "dryside", "vegsalt", "seaveg"], fruit: ["fruit", "vegfruit", "fruitveg", "vegsalt"], fish: ["fish", "seaveg", "live"], dried: ["dry", "dry2", "dryside"], salted: ["seaveg", "vegsalt"], meat: ["meat", "nuts"], nut: ["nuts"], grain: ["grain"], cake: ["fish", "nuts"], side: ["side", "dryside", "dry2"] };
  const ONLY = { strawberry: "fruit", lemon: "fruit", pear: "fruit", apple: "fruit", persimmon: "fruit", banana: "fruit", pineapple: "fruit", anchovy: "dried", kelp: "dried", seaweed: "dried", laver: "dried", salted_shrimp: "salted", peanut: "nut", walnut: "nut", almond: "nut", sticky_rice: "grain", mung_bean: "grain", soybean: "grain", fishcake: "cake", crabstick: "cake", tofu: "side", sprout: "side", kimchi: "side", egg: null };
  const ZONE = { "채소": "veg", "수산": "fish", "달걀·정육": "meat" };
  const kindOf = (f) => f.ingredient_id in ONLY ? ONLY[f.ingredient_id] : ZONE[f.zone] || null;
  // 안내도에 파는 골목이 적혀 있지 않은 재료는 빈 목록을 돌려준다.
  const where = (f) => (KIND[kindOf(f)] || []).map((id) => ({ id, no: NO[id], name: ALLEY[id][0] })).sort((a, b) => a.no - b.no);

  const NS = "http://www.w3.org/2000/svg", el = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; };
  const AREA = [["#cfe6ef", [[500, 915], [585, 872], [715, 1165], [790, 1130], [640, 860], [828, 762], [962, 1010], [945, 1075], [820, 1262], [530, 1280]]], ["#c9dfa0", [[575, 900], [640, 862], [790, 1128], [715, 1165]]], ["#fbe5a6", [[842, 745], [1012, 640], [1090, 760], [1200, 960], [1320, 1130], [1000, 1680], [900, 1612], [735, 1492], [668, 1420], [820, 1262], [945, 1075], [962, 1010]]], ["#f9bda5", [[1052, 640], [1110, 572], [1176, 612], [1118, 738]]], ["#f9bda5", [[1143, 800], [1190, 722], [1276, 752], [1196, 892]]]];
  // 품목과 상관없이 늘 보이는 큰길
  const ROAD = [[[690, 1512], [945, 1082], [1150, 735]], [[915, 1555], [1140, 1195], [1050, 940]], [[480, 935], [840, 735], [1060, 600]], [[945, 1082], [1140, 1195], [1250, 1290]]];
  const NAME = [["새벽시장", [555, 1165]], ["서면종합시장", [700, 1080]], ["부전상가", [880, 1440]], ["부전시장", [1200, 805]]];
  // 통합 지도: 골목마다 대표 품목 하나로 색칠하고 이름표를 붙인다. [이름, 색, 골목, 이름표 자리]
  const GROUP = [["🥬 채소", "#a9cc6a", ["farm", "vegfruit", "side", "fruitveg", "dryside", "vegsalt"], [[70, 119], [54, 178]]], ["🍎 과일", "#ff9fae", ["fruit"], [[172, 71]]], ["🐟 생선", "#7dbbe0", ["seaveg", "fish", "live"], [[236, 159]]], ["🦑 건어물", "#cda775", ["dry", "dry2"], [[181, 109]]], ["🥩 고기", "#f2836b", ["meat", "nuts"], [[181, 205]]], ["🌾 곡물", "#ecca55", ["grain"], [[238, 33]]]];
  // ids가 없으면 통합 지도를 그린다.
  function draw(ids, label) {
    const s = el("svg", { viewBox: "0 0 384 293", class: "mapart", role: "img", "aria-label": label });
    for (const [fill, l] of AREA) s.append(el("path", { d: line(l) + "Z", fill, stroke: fill, "stroke-width": 5, "stroke-linejoin": "round" }));
    const way = (l, color, w) => el("path", { d: line(l), fill: "none", stroke: color, "stroke-width": w, "stroke-linecap": "round", "stroke-linejoin": "round" });
    for (const l of ROAD) s.append(way(l, "#fffaf0", 9));
    for (const id in ALLEY) for (const l of ALLEY[id].slice(1)) s.append(way(l, "#fffaf0", 7));
    // 기찻길과 지하철 길
    s.append(way([[560, 725], [1300, 290]], "#a68d78", 3), way([[880, 1935], [1760, 560]], "#3d2b1f", 9), way([[880, 1935], [1760, 560]], "#f0815f", 6));
    const word = (t, p, cls) => { const [x, y] = spot(p); s.append(el("text", { x: x.toFixed(1), y: y.toFixed(1), class: cls || "" }, t)); };
    if (ids) for (const [t, p] of NAME) word(t, p);
    const stop = (t, p, w) => { const [x, y] = spot(p); s.append(el("rect", { x: x - w / 2, y: y - 10, width: w, height: 20, rx: 10, fill: "#fffaf0", stroke: "#3d2b1f", "stroke-width": 1.5 })); word(t, p, "stop"); };
    stop("← 서면역", [1078, 1625], 58); stop("부전역 동해선", [1055, 434], 84); stop("부전역 1호선", [1565, 866], 74);
    // 1호선 부전역 출구. 자리는 안내도를 따르되 글자가 겹치지 않게 조금 벌렸다.
    for (const [t, x, y, w] of [["1번 출구", 226, 229, 50], ["3번", 268, 229, 28], ["2번", 237, 278, 28], ["4번", 268, 278, 28], ["5번", 335, 229, 28], ["7번", 366, 229, 28], ["6번", 335, 278, 28], ["8번", 366, 278, 28]]) s.append(el("rect", { x: x - w / 2, y: y - 9, width: w, height: 18, rx: 5, fill: "#f0815f", stroke: "#3d2b1f", "stroke-width": 1.5 }), el("text", { x, y, class: "exit" }, t));
    if (!ids) {
      for (const [, color, list] of GROUP) for (const id of list) for (const l of ALLEY[id].slice(1)) s.append(way(l, "#3d2b1f", 12), way(l, color, 9));
      for (const [t, color, , where] of GROUP) for (const [x, y] of where) { const w = t.split(" ")[1].length * 11 + 35; s.append(el("rect", { x: x - w / 2, y: y - 10.5, width: w, height: 21, rx: 10.5, fill: "#fffaf0", stroke: "#3d2b1f", "stroke-width": 1.6 }), el("text", { x, y: y + .5, class: "group" }, t)); }
      return s;
    }
    // 고른 재료를 파는 골목은 색을 칠하고 크게, 나머지는 번호만 흐리게 둔다.
    const dots = [], here = (id) => ids.includes(id);
    for (const id of Object.keys(ALLEY).sort((a, b) => here(a) - here(b))) for (const l of ALLEY[id].slice(1)) {
      if (here(id)) s.append(way(l, "#3d2b1f", 11), way(l, "#ff8a5c", 8));
      const [a, b] = l.map(spot); dots.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, id]);
    }
    for (const [x, y, id] of dots) s.append(el("circle", { cx: x, cy: y, r: here(id) ? 11 : 7.5, fill: here(id) ? "#f8cd62" : "#fffaf0", stroke: here(id) ? "#3d2b1f" : "#b9a48f", "stroke-width": here(id) ? 1.8 : 1 }), el("text", { x, y, class: here(id) ? "num" : "num far" }, NO[id]));
    return s;
  }
  window.Market = { where, draw, groups: GROUP.map((g) => g[0].split(" ")[1]), all: () => draw(null, `부전시장 지도: ${GROUP.map((g) => g[0].split(" ")[1]).join(", ")} 파는 골목. 1호선 부전역 1번 출구가 가깝습니다.`), guess: (f) => kindOf(f) === "side", url: "https://bjm1206.iwinv.net/?sec=pictureMap" };
})();
