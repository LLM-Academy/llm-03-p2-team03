// 저장소: Supabase 표(events, insights, runs). Edge Function 안에서는 SUPABASE_URL과
// SUPABASE_SERVICE_ROLE_KEY가 저절로 들어온다. 내 컴퓨터 시험용은 dev/store-sqlite.mjs (같은 함수 이름).


import { createClient } from "@supabase/supabase-js";
import { parse } from "./rules.js";

export function makeStore(env) {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) throw new Error("SUPABASE_URL과 SUPABASE_SERVICE_ROLE_KEY가 필요합니다");
  return supabaseStore(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
}

function supabaseStore(url, key) {
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const must = ({ data, error, count }) => { if (error) throw new Error(`Supabase ${error.code || ""} ${error.message}`); return count ?? data; };
  return {
    // 표는 supabase/migrations/*.sql 로 만든다 (여기서는 만들지 않음)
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
        const page = must(await db.from("events").select("at, device, kind, age, meal_budget, recipes, have").gte("at", new Date(ms).toISOString()).order("id").range(from, from + PAGE - 1));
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
    async getInsight(day) {
      const rows = must(await db.from("insights").select("payload").eq("day", day).limit(1));
      return rows[0]?.payload ?? null;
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
