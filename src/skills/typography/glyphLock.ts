// 標準字設計：三語言字形鎖、字數計算、易錯字形提示
//
// 實測（2026-12）：Qwen 3.0 Pro、Seedream 5.5 都會把繁中「綠」畫成日文新字體「緑」。
// 所以繁中模式要逐字列出「易被畫成日文／簡體」的字，明確指定正確字形。

export type TypographyLang = 'zh-Hant' | 'ja' | 'en';

export const LANG_LABEL: Record<TypographyLang, string> = {
    'zh-Hant': '繁體中文',
    ja: '日文',
    en: '英文',
};

/** 繁中 → [日本新字體, 簡體]：模型最常畫錯的字（只收字形真的不同的） */
const ZH_HANT_RISKY: Record<string, [string, string]> = {
    終: ['終', '终'], 綠: ['緑', '绿'], 氣: ['気', '气'], 讀: ['読', '读'], 團: ['団', '团'], 廣: ['広', '广'],
    鐵: ['鉄', '铁'], 圖: ['図', '图'], 學: ['学', '学'], 國: ['国', '国'], 樂: ['楽', '乐'],
    體: ['体', '体'], 戀: ['恋', '恋'], 櫻: ['桜', '樱'], 濱: ['浜', '滨'], 澤: ['沢', '泽'],
    龍: ['竜', '龙'], 黑: ['黒', '黑'], 發: ['発', '发'], 單: ['単', '单'], 戰: ['戦', '战'],
    對: ['対', '对'], 歲: ['歳', '岁'], 實: ['実', '实'], 寫: ['写', '写'], 會: ['会', '会'],
    來: ['来', '来'], 當: ['当', '当'], 點: ['点', '点'], 燈: ['灯', '灯'], 經: ['経', '经'],
    驛: ['駅', '驿'], 舊: ['旧', '旧'], 藥: ['薬', '药'], 號: ['号', '号'], 價: ['価', '价'],
    賣: ['売', '卖'], 從: ['従', '从'], 傳: ['伝', '传'], 圓: ['円', '圆'], 壓: ['圧', '压'],
    齒: ['歯', '齿'], 鹽: ['塩', '盐'], 劍: ['剣', '剑'], 參: ['参', '参'], 雙: ['双', '双'],
    變: ['変', '变'], 戲: ['戯', '戏'], 觀: ['観', '观'], 歡: ['歓', '欢'], 齊: ['斉', '齐'],
    淺: ['浅', '浅'], 錢: ['銭', '钱'], 靜: ['静', '静'], 晝: ['昼', '昼'], 畫: ['画', '画'],
    豐: ['豊', '丰'], 邊: ['辺', '边'], 鄉: ['郷', '乡'], 醫: ['医', '医'], 藝: ['芸', '艺'],
    譯: ['訳', '译'], 獨: ['独', '独'], 營: ['営', '营'], 榮: ['栄', '荣'], 縣: ['県', '县'],
    聲: ['声', '声'], 處: ['処', '处'], 觸: ['触', '触'], 檢: ['検', '检'], 險: ['険', '险'],
    驗: ['験', '验'], 屬: ['属', '属'], 擔: ['担', '担'], 斷: ['断', '断'], 續: ['続', '续'],
    碎: ['砕', '碎'], 粹: ['粋', '粹'], 澀: ['渋', '涩'], 爭: ['争', '争'], 稱: ['称', '称'],
    蟲: ['虫', '虫'], 與: ['与', '与'], 戶: ['戸', '户'], 歷: ['歴', '历'], 曆: ['暦', '历'],
    溫: ['温', '温'], 練: ['練', '练'], 輕: ['軽', '轻'], 這: ['这', '这'], 遲: ['遅', '迟'],
    // 2026-12-15 實測：Qwen 把「貓」畫成「猫」
    貓: ['猫', '猫'], 雞: ['鶏', '鸡'], 麵: ['麺', '面'], 鹹: ['鹹', '咸'],
    櫃: ['櫃', '柜'], 灣: ['湾', '湾'], 臺: ['台', '台'], 夢: ['夢', '梦'],
    魚: ['魚', '鱼'], 鳥: ['鳥', '鸟'], 馬: ['馬', '马'], 飲: ['飲', '饮'], 館: ['館', '馆'],
    樓: ['楼', '楼'], 舖: ['舗', '铺'], 鋪: ['舗', '铺'], 誕: ['誕', '诞'], 節: ['節', '节'],
};

const CJK_RE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々〆]/u;
const LATIN_RE = /[A-Za-z0-9]/;

/** 計算「要畫出來的字」數量：中日文算漢字＋假名，英文算英數字母（空白、標點不算） */
export function countGlyphs(text: string, lang: TypographyLang): number {
    const chars = Array.from(text.trim());
    if (lang === 'en') return chars.filter(c => LATIN_RE.test(c)).length;
    return chars.filter(c => CJK_RE.test(c) || LATIN_RE.test(c)).length;
}

/** 逐字列出（模型逐字對照，降低漏字／多字） */
export function glyphList(text: string, lang: TypographyLang): string[] {
    const chars = Array.from(text.trim());
    if (lang === 'en') return chars.filter(c => c.trim());
    return chars.filter(c => CJK_RE.test(c) || LATIN_RE.test(c));
}

/** 文案中容易被畫成日文／簡體字形的字（只在繁中模式有意義） */
export function riskyGlyphs(text: string, lang: TypographyLang): Array<{ ch: string; ja: string; sc: string }> {
    if (lang !== 'zh-Hant') return [];
    const seen = new Set<string>();
    const out: Array<{ ch: string; ja: string; sc: string }> = [];
    for (const ch of Array.from(text)) {
        const r = ZH_HANT_RISKY[ch];
        if (!r || seen.has(ch)) continue;
        if (r[0] === ch && r[1] === ch) continue; // 字形相同，沒有風險
        seen.add(ch);
        out.push({ ch, ja: r[0], sc: r[1] });
    }
    return out;
}

function wrongForms(r: { ch: string; ja: string; sc: string }): Array<{ kind: 'ja' | 'sc'; g: string }> {
    const out: Array<{ kind: 'ja' | 'sc'; g: string }> = [];
    if (r.ja !== r.ch) out.push({ kind: 'ja', g: r.ja });
    if (r.sc !== r.ch && r.sc !== r.ja) out.push({ kind: 'sc', g: r.sc });
    return out;
}
const wrongFormsZh = (r: { ch: string; ja: string; sc: string }) =>
    wrongForms(r).map(w => `${w.kind === 'ja' ? '日文' : '簡體'}「${w.g}」`).join('或');
const wrongFormsEn = (r: { ch: string; ja: string; sc: string }) =>
    wrongForms(r).map(w => `the ${w.kind === 'ja' ? 'Japanese' : 'Simplified'} ${w.g}`).join(' or ');

// 用筆畫位置描述曾混淆的字。只送出正確字形，部件名稱不當成額外文案。
const COMPONENTS: Record<string, { zh: string; en: string }> = {
    終: {
        zh: '「終」左側保留完整糸部與下方三筆，右側為冬',
        en: '終 keeps the full silk radical with three lower marks on the left and the winter component on the right',
    },
    綠: {
        zh: '「綠」左側保留完整糸部，右上是互相穿插的彑形，右下為水形',
        en: '綠 keeps the full silk radical on the left and the slanted, crossing strokes of 彑 above the water component on the right',
    },
    貓: {
        zh: '「貓」左側保留完整豸部的上方數筆與下方彎鉤，右側為苗',
        en: '貓 keeps the full left beast radical with its upper marks and lower hooked sweep, with grass above a field on the right',
    },
};

/** 中文版字形鎖（給 Seedream／Qwen／GPT 的中文提示詞） */
export function glyphLockZh(text: string, lang: TypographyLang): string {
    const list = glyphList(text, lang);
    const n = list.length;
    if (lang === 'en') {
        return `唯一的主文字是英文「${text.trim()}」（共 ${n} 個字母：${list.join(' ')}），拼字必須完全正確，不可多字母、少字母或換字母。`;
    }
    const base = `唯一的主文字是「${text.trim()}」（共 ${n} 個字，依序為：${list.join('、')}；一字不多一字不少${new Set(list).size < n ? '，重複字也要保留原次數' : ''}）。`;
    if (lang === 'ja') {
        return `${base}這是日文：漢字使用日本常用漢字（新字體）的正確字形，假名必須正確，不得出現中文簡體字或錯字。`;
    }
    const risky = riskyGlyphs(text, lang);
    const riskyLine = risky.length
        ? `字形細節（不另排字）：${risky.map(r => COMPONENTS[r.ch]?.zh ?? `「${r.ch}」保留台灣繁體筆畫，不可寫成${wrongFormsZh(r)}`).join('；')}。`
        : '';
    return `${base}所有中文字必須是筆畫正確的台灣繁體中文字形，不得出現簡體字、日本新字體、錯字或缺筆。${riskyLine}`;
}

/** 英文版字形鎖（給 Nano Banana／FLUX 的英文提示詞） */
export function glyphLockEn(text: string, lang: TypographyLang): string {
    const list = glyphList(text, lang);
    const n = list.length;
    if (lang === 'en') {
        return `The ONLY main text is "${text.trim()}" (exactly ${n} letters: ${list.join(', ')}). Spell it exactly; no extra, missing or swapped letters.`;
    }
    const kind = lang === 'ja' ? 'Japanese characters (standard Japanese jōyō kanji / shinjitai glyphs and correct kana)' : 'Traditional Chinese characters (Taiwan standard glyphs)';
    const base = `The ONLY main text is 「${text.trim()}」 — exactly ${n} ${kind}: ${list.join(', ')}. ${new Set(list).size < n ? 'Keep every repetition in this exact order.' : 'Each character appears exactly once, in this order; no extra, missing or wrong characters.'}`;
    if (lang === 'ja') return `${base} Do not use Simplified Chinese glyphs.`;
    const risky = riskyGlyphs(text, lang);
    const riskyLine = risky.length
        ? ` Glyph details (do not typeset these notes): ${risky.map(r => COMPONENTS[r.ch]?.en ?? `write ${r.ch} in its Traditional Chinese form, NOT ${wrongFormsEn(r)}`).join('; ')}.`
        : '';
    return `${base} Every character must use correct Traditional Chinese strokes — never Simplified Chinese or Japanese shinjitai forms.${riskyLine}`;
}

/** 把文案拆成行（使用者手動換行優先） */
export function splitLines(text: string): string[] {
    return text.split(/\n+/).map(s => s.trim()).filter(Boolean);
}

/** 中日文超過 6 字時建議兩行斷點：有空白就從空白斷，否則上行取前半（例：夏日橘子／綠茶氣泡飲） */
export function suggestLineBreak(text: string, lang: TypographyLang): string | null {
    if (lang === 'en' || splitLines(text).length > 1) return null;
    const t = text.trim();
    if (countGlyphs(t, lang) <= 6) return null;
    const bySpace = t.split(/[\s　]+/).filter(Boolean);
    if (bySpace.length === 2) return bySpace.join('\n');
    const chars = Array.from(t.replace(/[\s　]+/g, ''));
    const cut = Math.floor(chars.length / 2);
    return `${chars.slice(0, cut).join('')}\n${chars.slice(cut).join('')}`;
}
