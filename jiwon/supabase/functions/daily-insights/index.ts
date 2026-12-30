// POST /functions/v1/daily-insights : 분석 에이전트. pg_cron이 매일 06·07시(한국 시간)에 부른다.
import { handleDaily } from "../_shared/handlers.js";
import { makeStore } from "../_shared/store.js";
import { loadCatalog } from "../_shared/catalog.js";
import { readEnv } from "../_shared/env.js";

const env = readEnv(), store = makeStore(env);
Deno.serve((req) => handleDaily(req, { store, catalog: () => loadCatalog(env.MWOHAE_APP_URL), env }));
