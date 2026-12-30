// 저장소. Vercel에서는 Neon Postgres(무료 요금제, DATABASE_URL),
// 내 컴퓨터 시험에서는 Node 기본 SQLite 파일(MWOHAE_SQLITE)을 쓴다.
// 두 곳 다 같은 함수 다섯 개만 쓴다.

const parse = (r) => ({
  ...r,
  at: new Date(r.at).getTime(),
  recipes: typeof r.recipes === "string" ? JSON.parse(r.recipes) : r.recipes,
  have: typeof r.have === "string" ? JSON.parse(r.have) : r.have,
});

export async function makeStore(env = process.env) {
  if (env.DATABASE_URL) return neonStore(env.DATABASE_URL);
  if (env.MWOHAE_SQLITE) return sqliteStore(env.MWOHAE_SQLITE);
  throw new Error("DATABASE_URL(배포) 또는 MWOHAE_SQLITE(시험)가 필요합니다");
}

async function neonStore(url) {
  const { neon } = await import("@neondatabase/serverless");
  const sql = neon(url);
  return {
    async init() {
      await sql`CREATE TABLE IF NOT EXISTS events (id BIGSERIAL PRIMARY KEY, at TIMESTAMPTZ NOT NULL DEFAULT now(), device TEXT NOT NULL, kind TEXT NOT NULL, age TEXT, gender TEXT, meal_budget INT, recipes JSONB NOT NULL, have JSONB NOT NULL)`;
      await sql`CREATE INDEX IF NOT EXISTS events_at ON events (at)`;
      await sql`CREATE TABLE IF NOT EXISTS insights (day DATE PRIMARY KEY, made_at TIMESTAMPTZ NOT NULL DEFAULT now(), payload JSONB NOT NULL)`;
    },
    async countToday(device, sinceMs) {
      const [r] = await sql`SELECT count(*)::int AS n FROM events WHERE device = ${device} AND at >= ${new Date(sinceMs)}`;
      return r.n;
    },
    async addEvent(e, atMs = Date.now()) {
      await sql`INSERT INTO events (at, device, kind, age, gender, meal_budget, recipes, have) VALUES (${new Date(atMs)}, ${e.device}, ${e.kind}, ${e.age}, ${e.gender}, ${e.meal_budget}, ${JSON.stringify(e.recipes)}, ${JSON.stringify(e.have)})`;
    },
    async eventsSince(ms) {
      return (await sql`SELECT at, device, kind, age, gender, meal_budget, recipes, have FROM events WHERE at >= ${new Date(ms)}`).map(parse);
    },
    async saveInsight(day, payload) {
      await sql`INSERT INTO insights (day, payload) VALUES (${day}, ${JSON.stringify(payload)}) ON CONFLICT (day) DO UPDATE SET payload = EXCLUDED.payload, made_at = now()`;
    },
    async latestInsight() {
      const [r] = await sql`SELECT payload FROM insights ORDER BY day DESC LIMIT 1`;
      return r ? r.payload : null;
    },
    // 오래된 기록은 지운다 (분석은 30일치만 쓴다)
    async purge(beforeMs) { await sql`DELETE FROM events WHERE at < ${new Date(beforeMs)}`; },
  };
}

async function sqliteStore(file) {
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(file);
  return {
    async init() {
      db.exec(`CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, at TEXT NOT NULL, device TEXT NOT NULL, kind TEXT NOT NULL, age TEXT, gender TEXT, meal_budget INT, recipes TEXT NOT NULL, have TEXT NOT NULL);
               CREATE TABLE IF NOT EXISTS insights (day TEXT PRIMARY KEY, made_at TEXT NOT NULL, payload TEXT NOT NULL);`);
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
    async latestInsight() {
      const r = db.prepare("SELECT payload FROM insights ORDER BY day DESC LIMIT 1").get();
      return r ? JSON.parse(r.payload) : null;
    },
    async purge(beforeMs) { db.prepare("DELETE FROM events WHERE at < ?").run(new Date(beforeMs).toISOString()); },
  };
}
