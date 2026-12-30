// Gemini API 직접 호출 (패키지 설치 필요 없음).
// 보내는 것은 이미 합친 통계 문장뿐이다. 사람 하나하나의 기록은 보내지 않는다.

export const DEFAULT_MODEL = "gemini-flash-lite-latest";

export function geminiGenerate(apiKey, model = DEFAULT_MODEL) {
  return async ({ system, prompt, maxOutputTokens = 1024 }) => {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens, temperature: 0.7, responseMimeType: "application/json" },
      }),
      signal: AbortSignal.timeout(20000),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`Gemini ${r.status} ${j.error?.status || ""}`.trim()); // 429 = 무료 한도 넘음
    const text = (j.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || "").join("");
    if (!text) throw new Error(`Gemini 빈 응답 ${j.candidates?.[0]?.finishReason || ""}`.trim());
    return { text };
  };
}
