// 새 파일을 먼저 받고, 인터넷이 끊기면 저장해 둔 것을 쓴다. 시장 안에서 신호가 약해도 열리게 한다.
const CACHE = "mwohae-62";
// 사진 목록은 두 파일에서 그대로 읽는다. 사진을 늘려도 여기는 고치지 않는다.
self.window = self; importScripts("./photos-snack.js", "./photos-ai.js");
const FILES = ["./index.html", "./style.css", "./mwohae-stats.js", "./settings.js", "./app.js", "./roll.js", "./sfx.js", "./sounds/click.wav", "./sounds/pixel-kitchen.mp3", "./art.js", "./market-map.js", "./photos-snack.js", "./photos-ai.js", "./fonts/MwohaePixel-Regular.woff2", "./fonts/MwohaePixel-Bold.woff2", "./fonts/Pretendard-Medium.subset.woff2", "./fonts/Pretendard-Bold.subset.woff2", ...["logo-cut.webp", "cart.png", "tofu.png", "spoon.png", "tomato.png", "zucchini.png"].map((f) => "./stickers/" + f), ...["jangjji", "pyogo", "ssalnyang"].flatMap((n) => ["main", 1, 2, 3, 4, 5, 6].map((k) => `./mascots/${n}-${k}.webp`)), "./nutrition.json", "./extra.json", "./manifest.webmanifest", "./icons/icon.svg", "./icons/icon-192.png", "./icons/icon-512.png", "../planner.js", "../assets/sample.json", ...Object.entries(self.PHOTOS).filter(([id]) => !self.AI_PHOTOS[id]).map(([, p]) => "./photos/" + p.file), ...Object.values(self.AI_PHOTOS || {}).map((f) => "./photos/" + f)];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("mwohae-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  if (new URL(e.request.url).pathname.startsWith("/api/")) return; // 통계는 저장해 두지 않는다. 오래된 소식이 보이지 않게

  // 브라우저가 전에 받아 둔 파일을 그냥 쓰지 않고, 바뀌었는지 늘 서버에 묻게 한다.
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || (e.request.mode === "navigate" ? caches.match("./index.html") : Response.error()))));
});
