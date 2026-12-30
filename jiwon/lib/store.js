// 저장소. Vercel에서는 Supabase(무료 요금제, SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY),
// 내 컴퓨터 시험에서는 Node 기본 SQLite 파일(MWOHAE_SQLITE)을 쓴다.
// 두 곳 다 같은 이름의 함수를 쓴다.

const parse = (r) => ({
  ...r,
  at: new Date(r.at).getTime(),
  recipes: typeof r.recipes === "string" ? JSON.parse(r.recipes) : r.recipes,
  have: typeof r.have === "string" ? JSON.parse(r.have) : r.have,
});

export async function makeStore(env = process.env) {
  if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) return supabaseStore(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  if (env.MWOHAE_SQLITE) return sqliteStore(env.MWOHAE_SQLITE);
  throw new Error("SUPABASE_URL과 SUPABASE_SERVICE_ROLE_KEY(배포) 또는 MWOHAE_SQLITE(시험)가 필요합니다");
}

async function supabaseStore(url, key) {
  const { createClient } = await import("@supabase/supabase-js");
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const must = ({ data, error, count }) => { if (error) throw new Error(`Supabase ${error.code || ""} ${error.message}`); return count ?? data; };
  return {
    // 표는 schema.sql을 Supabase SQL Editor에서 한 번 실행해 만든다 (여기서는 만들지 않음)
    async init() {},
    async countToday(device, sinceMs) {
      return must(await db.from("events").select("id", { count: "exact", head: true }).eq("device", device).gte("at", new Date(sinceMs).toISOString()));
    },
    async addEvent(e, atMs = Date.now()) {
      must(await db.from("events").insert({ ...e, at: new Date(atMs).toISOString() }));
    },
    async eventsSince(ms) {
      const rows = [], PAGE = 1000; // Supabase는 한 번에 1,000줄까지 준다
      for (let from = 0; ; from += PAGE) {
        const page = must(await db.from("events").select("at, device, kind, age, gender, meal_budget, recipes, have").gte("at", new Date(ms).toISOString()).order("id").range(from, from + PAGE - 1));
        rows.push(...page);
        if (page.length < PAGE) break;
      }
      return rows.map(parse);
    },
    async saveInsight(day, payload) {
      must(await db.from("insights").upsert({ day, payload, made_at: new Date().toISOString() }));
    },
    async logRun(r) {
      must(await db.from("runs").insert({ at: new Date(r.at).toISOString(), day: r.day, ok: r.ok, source: r.source ?? null, ai_error: r.aiError ?? null, error: r.error ?? null, count: r.count ?? null }));
    },
    async lastRuns(n = 10) {
      return must(await db.from("runs").select("at, day, ok, source, ai_error, error, count").order("at", { ascending: false }).limit(n));
    },
    async latestInsight() {
      const rows = must(await db.from("insights").select("payload").order("day", { ascending: false }).limit(1));
      return rows[0]?.payload ?? null;
    },
    // 오래된 기록은 지운다 (분석은 30일치만 쓴다)
    async purge(beforeMs) {
      must(await db.from("events").delete().lt("at", new Date(beforeMs).toISOString()));
      must(await db.from("runs").delete().lt("at", new Date(beforeMs - 60 * 864e5).toISOString())); // 실행 기록은 90일
    },
  };
}

async function sqliteStore(file) {
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(file);
  return {
    async init() {
      db.exec(`CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, at TEXT NOT NULL, device TEXT NOT NULL, kind TEXT NOT NULL, age TEXT, gender TEXT, meal_budget INT, recipes TEXT NOT NULL, have TEXT NOT NULL);
               CREATE TABLE IF NOT EXISTS insights (day TEXT PRIMARY KEY, made_at TEXT NOT NULL, payload TEXT NOT NULL);
               CREATE TABLE IF NOT EXISTS runs (id INTEGER PRIMARY KEY, at TEXT NOT NULL, day TEXT NOT NULL, ok INT NOT NULL, source TEXT, ai_error TEXT, error TEXT, count INT);`);
    },
    async countToday(device, sinceMs) {
      return db.prepare("SELECT count(*) AS n FROM events WHERE device = ? AND at >= ?").get(device, new Date(sinceMs).toISOString()).n;
    },
    async addEvent(e, atMs = Date.now()) {
      db.prepare("INSERT INTO events (at, device, kind, age, gender, meal_budget, recipes, have) VALUES (?,?,?,?,?,?,?,?)")
        .run(new Date(atMs).toISOString(), e.device, e.kind, e.age, e.gender, e.meal_budget, JSON.stringify(e.recipes), JSON.stringify(e.have));
    },
    async eventsSince(ms) {
      return db.prepare("SELECT at, device, kind, age, gender, meal_budget, recipes, have FROM events WHERE at >= ?").all(new Date(ms).toISOString()).map((r) => parse({ ...r }));
    },
    async saveInsight(day, payload) {
      db.prepare("INSERT OR REPLACE INTO insights (day, made_at, payload) VALUES (?,?,?)").run(day, new Date().toISOString(), JSON.stringify(payload));
    },
    async logRun(r) {
      db.prepare("INSERT INTO runs (at, day, ok, source, ai_error, error, count) VALUES (?,?,?,?,?,?,?)").run(new Date(r.at).toISOString(), r.day, r.ok ? 1 : 0, r.source ?? null, r.aiError ?? null, r.error ?? null, r.count ?? null);
    },
    async lastRuns(n = 10) {
      return db.prepare("SELECT at, day, ok, source, ai_error, error, count FROM runs ORDER BY id DESC LIMIT ?").all(n).map((r) => ({ ...r, ok: !!r.ok }));
    },
    async latestInsight() {
      const r = db.prepare("SELECT payload FROM insights ORDER BY day DESC LIMIT 1").get();
      return r ? JSON.parse(r.payload) : null;
    },
    async purge(beforeMs) {
      db.prepare("DELETE FROM events WHERE at < ?").run(new Date(beforeMs).toISOString());
      db.prepare("DELETE FROM runs WHERE at < ?").run(new Date(beforeMs - 60 * 864e5).toISOString());
    },
  };
}
