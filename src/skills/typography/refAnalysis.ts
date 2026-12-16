// 「照參考圖」：先請文字模型看參考圖，寫出具體、可套到任何字上的造字規則，
// 再放進生圖提示詞。只描述「怎麼造字」，不描述參考圖寫了什麼字。
import { newGenAI } from '../../ai/geminiClient';
import { GEMINI_TEXT_MODEL, getActiveGeminiTextModel } from '../../ai/geminiTextModels';

const SCHEMA = {
    type: 'object',
    properties: {
        zh: { type: 'array', items: { type: 'string' } },
        en: { type: 'array', items: { type: 'string' } },
    },
    required: ['zh', 'en'],
};

const ASK = `你是資深字體設計師。附圖是一套原創字體設計。請分析它的「造字規則」，讓別人能用同一套規則寫出完全不同的字。

要求：
1. 寫 3～6 條規則，只寫你從圖上看得非常確定的特徵（不確定就不要寫，寧缺勿錯；尤其要看清楚轉角是圓角還是方角、筆畫末端是平切還是圓頭）。每條都要具體到能照著畫，例如「所有轉角改成兩格的像素階梯」「口、日這類封閉部件改成 S 形的連續曲線，中間留一條細縫」「橫畫一律水平細線，豎畫粗兩倍」「點和短撇改成小實心圓」。
2. 涵蓋：筆畫粗細與對比、起筆收筆與轉角的形狀、哪些部件被簡化／合併／替換成什麼形狀、特殊招牌手法（出現在哪類筆畫上）、字的比例與字距、邊緣質感（乾淨／粗糙／網點等）。
3. 規則要能套到任何字上，用「某類筆畫或部件 → 改成什麼」的寫法；不要提參考圖裡寫的是哪些字，不要描述版面、背景、配色或其他裝飾。
4. 招牌手法要說明出現的頻率（例如「每個字至少一處」），避免只套在一兩個字上。
5. zh 用繁體中文，en 是同樣規則的英文版，條數與順序相同。
只輸出 JSON：zh、en。`;

/** 失敗或沒有 Key 回傳 null（生成照常進行，只是少了規則） */
export async function analyzeReferenceLettering(refImage: string, apiKey: string): Promise<{ zh: string[]; en: string[] } | null> {
    if (!apiKey || !refImage.startsWith('data:')) return null;
    const [header, data] = refImage.split(',');
    const mimeType = header.match(/data:([^;]+)/)?.[1] || 'image/png';
    try {
        const res = await newGenAI(apiKey).models.generateContent({
            // 看字形細節 Flash-Lite 常看錯圓角／方角，至少用 Flash（選了 Pro 就用 Pro）；每張參考圖只分析一次
            model: getActiveGeminiTextModel() === GEMINI_TEXT_MODEL.pro ? GEMINI_TEXT_MODEL.pro : GEMINI_TEXT_MODEL.flash,
            contents: [{ role: 'user', parts: [{ inlineData: { mimeType, data } }, { text: ASK }] }],
            config: { temperature: 0.4, responseMimeType: 'application/json', responseJsonSchema: SCHEMA, maxOutputTokens: 8192 },
        });
        const j = JSON.parse(res.text || '{}');
        const clean = (a: unknown) => (Array.isArray(a) ? a : []).filter((x): x is string => typeof x === 'string' && !!x.trim()).map(x => x.trim()).slice(0, 6);
        const out = { zh: clean(j.zh), en: clean(j.en) };
        return out.en.length ? out : null;
    } catch (err) {
        console.warn('[typography] 參考圖分析失敗', err);
        return null;
    }
}
