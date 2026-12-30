// 내 컴퓨터 시험용 저장소: Node 기본 SQLite 파일. Supabase 저장소(supabase/functions/_shared/store.js)와 함수 이름이 같다.
import { DatabaseSync } from "node:sqlite";
import { parse } from "../supabase/functions/_shared/rules.js";

export function sqliteStore(file) {
  const db = new DatabaseSync(file);
  return {
    async init() {
      db.exec(`CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, at TEXT NOT NULL, device TEXT NOT NULL, kind TEXT NOT NULL, age TEXT, meal_budget INT, recipes TEXT NOT NULL, have TEXT NOT NULL);
               CREATE TABLE IF NOT EXISTS insights (day TEXT PRIMARY KEY, made_at TEXT NOT NULL, payload TEXT NOT NULL);
               CREATE TABLE IF NOT EXISTS runs (id INTEGER PRIMARY KEY, at TEXT NOT NULL, day TEXT NOT NULL, ok INT NOT NULL, source TEXT, ai_error TEXT, error TEXT, count INT);`);
    },
    async countToday(device, sinceMs) {
      return db.prepare("SELECT count(*) AS n FROM events WHERE device = ? AND at >= ?").get(device, new Date(sinceMs).toISOString()).n;
    },
    async addEvent(e, atMs = Date.now()) {
      db.prepare("INSERT INTO events (at, device, kind, age, meal_budget, recipes, have) VALUES (?,?,?,?,?,?,?)")
        .run(new Date(atMs).toISOString(), e.device, e.kind, e.age, e.meal_budget, JSON.stringify(e.recipes), JSON.stringify(e.have));
    },
    async eventsSince(ms) {
      return db.prepare("SELECT at, device, kind, age, meal_budget, recipes, have FROM events WHERE at >= ?").all(new Date(ms).toISOString()).map((r) => parse({ ...r }));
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
    async getInsight(day) {
      const r = db.prepare("SELECT payload FROM insights WHERE day = ?").get(day);
      return r ? JSON.parse(r.payload) : null;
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
