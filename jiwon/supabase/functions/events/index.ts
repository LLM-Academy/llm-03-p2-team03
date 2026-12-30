// POST /functions/v1/events : 앱이 보내는 익명 이용 기록 받기
import { handleEvents } from "../_shared/handlers.js";
import { makeStore } from "../_shared/store.js";
import { readEnv } from "../_shared/env.js";

const store = makeStore(readEnv());
Deno.serve((req) => handleEvents(req, store));
