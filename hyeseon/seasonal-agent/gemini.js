// Gemini generateContent 호출. 결제를 연결하지 않은 키만 쓴다. 1회 실행의 호출 수를 코드가 제한한다.
const MODEL = "gemini-3.8-flash";
const LIMIT = 20;

function createGemini({ key, model = MODEL, fetch = globalThis.fetch, limit = LIMIT, wait = 5000 }) {
  if (!key) throw new Error(".env에 GEMINI_API_KEY를 넣어 주세요");
  let used = 0;
  async function generate({ system, contents, declarations }, retried = false) {
    if (used >= limit) throw new Error(`AI 호출 상한 ${limit}번을 다 썼습니다`);
    used++;
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents, tools: [{ functionDeclarations: declarations }] }),
      signal: AbortSignal.timeout(90000),
    });
    // 잠깐 붐비는 오류(503)만 한 번 다시 한다. 한도 초과(429)는 그 자리에서 멈춘다
    if (res.status === 503 && !retried) {
      await new Promise((r) => setTimeout(r, wait));
      return generate({ system, contents, declarations }, true);
    }
    if (!res.ok) throw new Error(`Gemini 오류 ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const content = (await res.json()).candidates?.[0]?.content;
    if (!content?.parts) throw new Error("Gemini 응답이 비었습니다");
    return content; // 서명 값이 들어 있으므로 고치지 않고 다음 요청에 그대로 붙인다
  }
  return { generate, used: () => used, model };
}

module.exports = { createGemini, MODEL, LIMIT };
