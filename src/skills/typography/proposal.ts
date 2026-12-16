// 標準字「幫我提案」：使用者只給文案＋用途（＋一句話描述），
// 由文字模型挑 4 個風格方向、意象與配色；沒有 API Key 或失敗時退回用途預設。
import { newGenAI } from '../../ai/geminiClient';
import { getActiveGeminiTextModel } from '../../ai/geminiTextModels';
import { ALL_TYPOGRAPHY_STYLES, getTypographyStyle, type TypographyConfig, type TypographyLayout } from './compiler';
import { TECHNIQUES, techniqueById } from './techniques';
import { HIDDEN_STYLE_CATEGORIES } from './styles';
import type { TypographyLang } from './glyphLock';

export type TypographyUsage =
    | 'general' | 'food' | 'beauty' | 'fashion' | 'tech' | 'culture' | 'kids'
    | 'travel' | 'sport' | 'health' | 'home' | 'promo' | 'social';

interface UsagePreset {
    id: TypographyUsage;
    label: string;
    /** 這個用途優先考慮的風格（依序） */
    pool: string[];
    /** 主色／點綴色組合，「換配色」時輪替 */
    palettes: Array<[string, string]>;
}

// 用途＝「這是什麼行業」；最後兩個（活動標題、頻道・節目名稱）是特例：不是行業，但字形需求差很多
export const USAGE_PRESETS: UsagePreset[] = [
    {
        id: 'general', label: '不限',
        pool: ['dna-shared-ligature', 'geo-monoline', 'dna-soft-sharp-tilt', 'dna-script-signature', 'mincho-dot'],
        palettes: [['#1A1A1A', '#E4572E'], ['#0F2A44', '#C8963E'], ['#2B2B2B', '#2BB673']],
    },
    {
        id: 'food', label: '餐飲・咖啡茶飲',
        pool: ['dna-sharp-curve-symbol', 'motif-swap', 'rounded-pop', 'dna-brush-rustic', 'dna-soft-sharp-tilt'],
        palettes: [['#2B1A12', '#D9822B'], ['#1F4D3A', '#FF7A1A'], ['#7A1F1F', '#F2C14E']],
    },
    {
        id: 'beauty', label: '美妝保養',
        pool: ['dna-hairline-tall', 'dna-script-signature', 'hairline-song', 'dna-soft-sharp-tilt', 'mincho-dot'],
        palettes: [['#3A2E2A', '#E46A8A'], ['#1A1A1A', '#C8A27A'], ['#5B4B8A', '#F2B8C6']],
    },
    {
        id: 'fashion', label: '時尚服飾',
        pool: ['dna-hairline-tall', 'art-deco', 'signature', 'dna-soft-sharp-tilt', 'geo-monoline'],
        palettes: [['#111111', '#B08D57'], ['#2A2A2A', '#E8D5C4'], ['#1C2B4A', '#D94F4F']],
    },
    {
        id: 'tech', label: '科技・3C',
        pool: ['geo-monoline', 'dna-sharp-curve-symbol', 'pixel-grid', 'dna-shared-ligature'],
        palettes: [['#0F172A', '#22D3EE'], ['#1E1B4B', '#A3E635'], ['#111111', '#3D7BFF']],
    },
    {
        id: 'culture', label: '文創藝文',
        pool: ['dna-shared-ligature', 'dna-brush-rustic', 'mincho-dot', 'neo-chinese', 'dna-soft-sharp-tilt', 'dna-hairline-tall', 'brush-run'],
        palettes: [['#1E3B34', '#C8963E'], ['#1A1A1A', '#E4572E'], ['#2E2A6B', '#D9A441']],
    },
    {
        id: 'kids', label: '親子・童趣',
        pool: ['bubble-cartoon', 'rounded-pop', 'motif-swap', 'sticker-outline'],
        palettes: [['#2E2A6B', '#FF6FA5'], ['#0E7490', '#FDBA74'], ['#6D28D9', '#FDE047']],
    },
    {
        id: 'travel', label: '旅遊戶外',
        pool: ['dna-soft-sharp-tilt', 'brush-modern', 'motif-swap', 'signature', 'geo-monoline'],
        palettes: [['#1F4D3A', '#F2A541'], ['#0E4C6B', '#F4D35E'], ['#3B2F2F', '#7FB069']],
    },
    {
        id: 'sport', label: '運動健身',
        pool: ['promo-italic', 'dna-sharp-curve-symbol', 'brush-modern', 'dna-street-bounce'],
        palettes: [['#111111', '#C6FF3D'], ['#0B1F4B', '#FF5A1F'], ['#1A1A1A', '#00C2FF']],
    },
    {
        id: 'health', label: '健康醫療',
        pool: ['geo-monoline', 'rounded-pop', 'dna-soft-sharp-tilt', 'mincho-dot'],
        palettes: [['#0F4C5C', '#5FC9B5'], ['#1D3557', '#7BC67E'], ['#264653', '#E9A23B']],
    },
    {
        id: 'home', label: '居家生活',
        pool: ['dna-script-signature', 'rounded-pop', 'motif-swap', 'hairline-song', 'dna-soft-sharp-tilt'],
        palettes: [['#4A3B32', '#D8A47F'], ['#2F3E46', '#E07A5F'], ['#5C4D3C', '#A3B18A']],
    },
    {
        id: 'promo', label: '活動標題',
        pool: ['promo-italic', 'sticker-outline', 'dna-street-bounce', 'bubble-cartoon', 'rounded-pop'],
        palettes: [['#E11D48', '#FACC15'], ['#1D4ED8', '#FF8A00'], ['#111111', '#FF3DA5']],
    },
    {
        id: 'social', label: '頻道・節目名稱',
        pool: ['dna-street-bounce', 'brush-modern', 'sticker-outline', 'dna-sharp-curve-symbol', 'promo-italic'],
        palettes: [['#FFFFFF', '#C6FF3D'], ['#111111', '#FF4D2E'], ['#1E1B4B', '#3DE3FF']],
    },
];

/** 舊便利貼存的是「品牌 Logo」（brand）→ 對應到「不限」；找不到也用「不限」 */
export const getUsagePreset = (id: string | undefined) =>
    USAGE_PRESETS.find(u => u.id === (id === 'brand' ? 'general' : id)) ?? USAGE_PRESETS[0];

export interface ProposalPlan {
    styleIds: string[];
    techniques: string[][];
    motifs: string;
    mainColor: string;
    accentColor: string;
    layout: TypographyLayout;
}

const usable = (id: string, lang: TypographyLang) => {
    const s = getTypographyStyle(id);
    return !!s && s.langs.includes(lang);
};

/** 從用途候選裡挑 4 個（排除指定的），不足再從全部風格補 */
function fillStyles(usage: UsagePreset, lang: TypographyLang, avoid: string[] = []): string[] {
    const out: string[] = [];
    const push = (id: string) => { if (out.length < 4 && !out.includes(id) && usable(id, lang)) out.push(id); };
    usage.pool.filter(id => !avoid.includes(id)).forEach(push);
    ALL_TYPOGRAPHY_STYLES.filter(s => !HIDDEN_STYLE_CATEGORIES.has(s.category)).map(s => s.id).filter(id => !avoid.includes(id)).forEach(push);
    return out;
}

/** 沒有 API Key 或模型失敗時的預設提案 */
export function fallbackPlan(cfg: TypographyConfig, avoid: string[] = []): ProposalPlan {
    const usage = getUsagePreset(cfg.usage);
    const [mainColor, accentColor] = usage.palettes[0];
    return {
        styleIds: fillStyles(usage, cfg.lang, avoid),
        techniques: [['share'], ['extend'], ['cut', 'simplify'], ['stagger', 'join']],
        motifs: cfg.motifs, mainColor, accentColor, layout: cfg.layout,
    };
}

// 限制輸出形狀，避免模型把一組手法串成以逗號分隔的字串。
const PROPOSAL_SCHEMA = {
    type: 'object',
    properties: {
        styleIds: { type: 'array', minItems: 4, maxItems: 4, items: { type: 'string' } },
        techniques: {
            type: 'array', minItems: 4, maxItems: 4,
            items: { type: 'array', minItems: 1, maxItems: 2, items: { type: 'string', enum: TECHNIQUES.map(t => t.id) } },
        },
        motifs: { type: 'string' },
        mainColor: { type: 'string' },
        accentColor: { type: 'string' },
        layout: { type: 'string', enum: ['horizontal', 'vertical'] },
    },
    required: ['styleIds', 'techniques', 'motifs', 'mainColor', 'accentColor', 'layout'],
};

const HEX = /^#[0-9a-f]{6}$/i;

function validTechniques(value: unknown): value is string[][] {
    if (!Array.isArray(value) || value.length !== 4) return false;
    const groups = new Set<string>();
    for (const row of value) {
        if (!Array.isArray(row) || row.length < 1 || row.length > 2 || new Set(row).size !== row.length) return false;
        for (const id of row) {
            const t = techniqueById.get(id);
            if (!t || (t.excludes && row.includes(t.excludes))) return false;
        }
        groups.add([...row].sort().join(','));
    }
    return groups.size > 1;
}

/** 風格與手法必須成對保留，避免過濾掉無效風格後造成手法錯位。 */
export function parseProposal(raw: string, cfg: TypographyConfig, avoid: string[] = []): ProposalPlan {
    const fallback = fallbackPlan(cfg, avoid);
    let parsed: unknown;
    try {
        parsed = JSON.parse(raw.trim().replace(/^```(?:json)?|```$/g, ''));
    } catch {
        return fallback;
    }
    // 模型有時把物件包成陣列回傳
    const plan = (Array.isArray(parsed) ? parsed[0] : parsed) as Partial<ProposalPlan> | null;
    if (!plan || !validTechniques(plan.techniques) ||
        !Array.isArray(plan.styleIds) || plan.styleIds.length !== 4 || new Set(plan.styleIds).size !== 4 ||
        plan.styleIds.some(id => !usable(id, cfg.lang) || avoid.includes(id)) ||
        typeof plan.motifs !== 'string' || typeof plan.mainColor !== 'string' || !HEX.test(plan.mainColor) ||
        typeof plan.accentColor !== 'string' || !HEX.test(plan.accentColor) ||
        (plan.layout !== 'horizontal' && plan.layout !== 'vertical')) return fallback;
    return {
        styleIds: plan.styleIds, techniques: plan.techniques, motifs: plan.motifs.trim(),
        mainColor: plan.mainColor, accentColor: plan.accentColor,
        layout: cfg.lang === 'en' ? 'horizontal' : plan.layout,
    };
}

/** 將這次的提案帶到生成流程，手動手法留在原設定中。 */
export function applyProposal(cfg: TypographyConfig, plan: ProposalPlan): TypographyConfig {
    const { techniques, ...directions } = plan;
    return { ...cfg, ...directions, proposal: plan.styleIds, proposalTechniques: techniques };
}

/** 請文字模型依文案、用途、描述挑 4 個風格方向＋意象＋配色 */
export async function planProposal(cfg: TypographyConfig, apiKey: string, avoid: string[] = []): Promise<ProposalPlan> {
    const usage = getUsagePreset(cfg.usage);
    if (!apiKey) return fallbackPlan(cfg, avoid);

    const catalog = ALL_TYPOGRAPHY_STYLES
        .filter(s => s.langs.includes(cfg.lang) && !avoid.includes(s.id) && !HIDDEN_STYLE_CATEGORIES.has(s.category))
        .map(s => `${s.id}｜${s.name}｜${s.desc}${usage.pool.includes(s.id) ? '｜★適合此用途' : ''}`)
        .join('\n');

    const ask = `你是資深品牌字體設計師。請為下面這組標準字挑出 4 個「彼此差異明顯」的設計方向，並給出意象符號與配色。

文案：${cfg.text.replace(/\n+/g, ' ')}
語言：${cfg.lang === 'zh-Hant' ? '繁體中文' : cfg.lang === 'ja' ? '日文' : '英文'}
用途：${usage.label}
描述：${cfg.brief.trim() || '（無）'}

可用風格（id｜名稱｜說明）：
${catalog}

規則：
1. styleIds 只能從上面的 id 選 4 個，優先考慮標 ★ 的，但 4 個要涵蓋不同感覺（例如一個穩重、一個活潑、一個精緻、一個有個性）。
2. motifs：2～3 個和文案或描述有關、能長進筆畫的簡單圖形，用「、」分隔，繁體中文；想不到就給空字串。
3. mainColor、accentColor：#RRGGBB，主色在白底與深色底上都要看得清楚，點綴色和主色對比明顯。
4. layout：中日文 4 字以內、偏文藝或東方感可用 "vertical"，其他用 "horizontal"。
5. techniques 依 styleIds 的順序列出 4 組造字手法，每組選 1～2 個不同的手法 id，依風格做出各自的招牌筆畫。四組不能全相同，open 和 tight 不能同組。
造字手法：${TECHNIQUES.map(t => t.id + '＝' + t.label).join('、')}
只輸出一個 JSON 物件，欄位依序為 styleIds（四個字串的陣列）、techniques（四組字串陣列）、motifs、mainColor、accentColor、layout。請依每個風格的特徵挑手法，特別留意能改造這組文案的哪一筆。`;

    try {
        const res = await newGenAI(apiKey).models.generateContent({
            model: getActiveGeminiTextModel(),
            contents: ask,
            config: {
                temperature: 0.9, responseMimeType: 'application/json', responseJsonSchema: PROPOSAL_SCHEMA,
                maxOutputTokens: 1024, thinkingConfig: { thinkingBudget: 0 },
            },
        });
        return parseProposal(res.text || '', cfg, avoid);
    } catch (err) {
        console.warn('[typography] 提案規劃失敗，改用預設', err);
        return fallbackPlan(cfg, avoid);
    }
}

/** 「換配色」：在用途配色裡輪替到下一組（目前配色不在清單裡就從第一組開始） */
export function nextPalette(cfg: TypographyConfig): [string, string] {
    const pals = getUsagePreset(cfg.usage).palettes;
    const i = pals.findIndex(([m]) => m.toLowerCase() === cfg.mainColor.toLowerCase());
    return pals[(i + 1) % pals.length];
}

/** 2×2 提案格的位置名稱（與編譯器排列順序一致） */
export const BOARD_CELLS = ['左上', '右上', '左下', '右下'];

// ───────── 「AI 建議」：依文案填入意象、配色、英文副標（「我自己選」「指定一款」用） ─────────

export interface DetailSuggestion { motifs: string; mainColor: string; accentColor: string; subText: string }

const DETAIL_SCHEMA = {
    type: 'object',
    properties: {
        motifs: { type: 'string' },
        mainColor: { type: 'string' },
        accentColor: { type: 'string' },
        subText: { type: 'string' },
    },
    required: ['motifs', 'mainColor', 'accentColor', 'subText'],
};

export function parseDetails(raw: string): DetailSuggestion | null {
    try {
        const parsed = JSON.parse(raw.trim().replace(/^```(?:json)?|```$/g, ''));
        const d = (Array.isArray(parsed) ? parsed[0] : parsed) as Partial<DetailSuggestion> | null;
        if (!d || typeof d.motifs !== 'string' || typeof d.subText !== 'string'
            || typeof d.mainColor !== 'string' || !HEX.test(d.mainColor)
            || typeof d.accentColor !== 'string' || !HEX.test(d.accentColor)) return null;
        return { motifs: d.motifs.trim(), mainColor: d.mainColor, accentColor: d.accentColor, subText: d.subText.trim() };
    } catch {
        return null;
    }
}

/** 依主文案（＋選的風格）建議（不看「幫我想」的描述欄：其他模式看不到那欄，沿用舊值會帶偏）意象、主色／點綴色與英文副標；失敗回傳 null */
export async function suggestDetails(cfg: TypographyConfig, styleNames: string[], apiKey: string): Promise<DetailSuggestion | null> {
    if (!apiKey || !cfg.text.trim()) return null;
    const ask = `你是資深品牌字體設計師。請為下面這組標準字建議細節。

文案：${cfg.text.replace(/\n+/g, ' ')}
語言：${cfg.lang === 'zh-Hant' ? '繁體中文' : cfg.lang === 'ja' ? '日文' : '英文'}
選用風格：${styleNames.join('、') || '（未選）'}

規則：
0. 先判斷整個文案是什麼：如果是店名或品牌，判斷它是哪一類店（例如「冰室」是賣刨冰、冰品與冷飲的店，「書店」賣書，「茶屋」賣茶），以及它賣什麼、在什麼場景。不要逐字拆解字面。
1. motifs：2～3 個能代表這家店的商品或場景、能長進筆畫的簡單圖形，用「、」分隔，繁體中文（例：浪花冰室 → 浪花、刨冰、冰飲杯；森林麵包坊 → 樹葉、麥穗、麵包）。
2. mainColor、accentColor：#RRGGBB，符合店的氣質與選用風格；主色在白底與深色底上都看得清楚，點綴色和主色對比明顯。
3. subText：字標下方的英文副標，2～5 個英文單字、全大寫，要準確說明店的類型（例：浪花冰室 → WAVE SHAVED ICE、山海茶屋 → MOUNTAIN SEA TEA HOUSE）；文案本身是英文就給空字串。
只輸出一個 JSON 物件：motifs、mainColor、accentColor、subText。`;
    try {
        const res = await newGenAI(apiKey).models.generateContent({
            model: getActiveGeminiTextModel(),
            contents: ask,
            config: {
                temperature: 0.8, responseMimeType: 'application/json', responseJsonSchema: DETAIL_SCHEMA,
                maxOutputTokens: 512, thinkingConfig: { thinkingBudget: 0 },
            },
        });
        return parseDetails(res.text || '');
    } catch (err) {
        console.warn('[typography] AI 建議失敗', err);
        return null;
    }
}
