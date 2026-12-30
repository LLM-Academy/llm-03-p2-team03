// GET /functions/v1/insights : 앱의 '요즘' 탭과 가계부에 보일 결과
import { handleInsights } from "../_shared/handlers.js";
import { makeStore } from "../_shared/store.js";
import { readEnv } from "../_shared/env.js";

const store = makeStore(readEnv());
Deno.serve((req) => handleInsights(req, store));
