// 센 숫자를 사용자에게 보일 문장으로 바꾼다.
// 기본은 정해 둔 문장. MWOHAE_AI=gemini 이고 GEMINI_API_KEY가 있으면 Gemini가 말투만 다듬고,
// AI 문장에 원래 없던 숫자가 하나라도 있으면 버리고 정해 둔 문장을 쓴다.
import { geminiGenerate, DEFAULT_MODEL } from "./gemini.js";

const won = (n) => `${n.toLocaleString("ko-KR")}원`;
const md = (day) => { const [, m, d] = day.split("-"); return `${+m}월 ${+d}일`; };
const eul = (w) => { const c = w.charCodeAt(w.length - 1); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? "을" : "를"; };
const ie = (w) => { const c = w.charCodeAt(w.length - 1); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? "이에요" : "예요"; };
const eun = (w) => { const c = w.charCodeAt(w.length - 1); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? "은" : "는"; };
const ga = (w) => { const c = w.charCodeAt(w.length - 1); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? "이" : "가"; };

export function templates(s) {
  const out = [];
  const y = s.yesterday;
  if (y.people > 0) {
    const t = y.topMenus[0];
    out.push({
      kind: "yesterday",
      text: t ? `어제 하루 ${y.people}명이 식단을 짰어요. ${t.name}${ga(t.name)} ${t.n}명에게 골라졌어요!` : `어제 하루 ${y.people}명이 식단을 짰어요!`,
      basis: `${md(y.day)} 뭐해먹장 이용 기록`,
    });
  }
  if (s.likes.length) {
    out.push({
      kind: "likes",
      text: `요즘 좋아요가 많은 메뉴는 ${s.likes.map((x) => x.name).join(", ")}${ie(s.likes.at(-1).name)}.`,
      basis: `${s.windows.likes} 즐겨찾기, 1위 ${s.likes[0].n}명`,
    });
  }
  if (s.have.length) {
    const h = s.have[0];
    out.push({
      kind: "have",
      text: `냉장고에 가장 많이 있는 재료는 ${h.name}${ie(h.name)}. ${h.name}${eul(h.name)} 쓰는 메뉴를 골라 보세요.`,
      basis: `${s.windows.have} 식단을 짠 사람 중 ${h.n}명`,
    });
  }
  for (const b of s.budgets) {
    out.push({
      kind: "budget",
      group: { age: b.age },
      text: `${b.age}${eun(b.age)} 한 끼 예산을 보통 ${won(b.avg)}으로 잡아요.`,
      basis: `${s.windows.budgets} ${b.n}명 평균(추정)`,
    });
  }
  return out;
}

const digits = (t) => (t.replace(/,/g, "").match(/\d+/g) || []);

// AI 문장이 원래 문장에 없는 숫자를 쓰지 않았는지 본다
export const sameNumbers = (orig, ai) => {
  const ok = new Set(digits(orig));
  return digits(ai).every((d) => ok.has(d)) && digits(orig).every((d) => digits(ai).includes(d));
};

export async function writeMessages(stats, { env = process.env, generate, model } = {}) {
  const base = templates(stats);
  if (!generate && env.MWOHAE_AI === "gemini" && env.GEMINI_API_KEY) {
    model = env.MWOHAE_AI_MODEL || DEFAULT_MODEL;
    generate = geminiGenerate(env.GEMINI_API_KEY, model);
  }
  if (!generate || !base.length) return { source: "template", messages: base };
  try {
    const { text } = await generate({
      system: "너는 자취생 식단 앱 '뭐해먹장'의 알림 문구 작가다. 받은 문장마다 말투만 더 친근하게 다듬는다. 숫자·메뉴 이름·재료 이름은 그대로 두고, 새 숫자나 사실을 더하지 않는다. 한 문장 40자 안팎. JSON 문자열 배열만 출력한다.",
      prompt: JSON.stringify(base.map((m) => m.text)),
    });
    const list = JSON.parse(text.slice(text.indexOf("["), text.lastIndexOf("]") + 1));
    let used = 0;
    const messages = base.map((m, i) => {
      const t = typeof list[i] === "string" ? list[i].trim() : "";
      if (t && t.length <= 80 && sameNumbers(m.text, t)) { used++; return { ...m, text: t, ai: true }; }
      return m; // 숫자가 달라졌거나 이상하면 원래 문장
    });
    return { source: used ? "ai" : "template", model, messages };
  } catch (err) {
    // 무료 한도를 넘었거나(429) 연결이 안 되면 정해 둔 문장을 쓴다
    return { source: "template", aiError: String(err?.message || err).slice(0, 200), messages: base };
  }
}
