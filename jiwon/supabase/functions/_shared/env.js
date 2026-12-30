// Edge Function 안의 환경 변수. SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY는 Supabase가 저절로 넣고,
// 나머지는 `supabase secrets set`으로 넣는다 (GEMINI_API_KEY, MWOHAE_AI, MWOHAE_APP_URL).
const KEYS = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "GEMINI_API_KEY", "MWOHAE_AI", "MWOHAE_AI_MODEL", "MWOHAE_APP_URL"];
export const readEnv = () => Object.fromEntries(KEYS.map((k) => [k, globalThis.Deno?.env.get(k)]).filter(([, v]) => v));
