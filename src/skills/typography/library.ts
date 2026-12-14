// 標準字設計：風格庫（即夢讚過 73 筆＋素材集市 218 筆）
//
// 資料由 scripts/typography/build-library.py 產生成 library.json，前端延遲載入（不進主程式包）。
// 每筆都可以直接當風格卡：原始提示詞當作風格參考，文案鎖、背景、反電腦字體規則照常由編譯器加上。
// 「精選」存在 localStorage（與 docs/typography/dna-review.html 校正頁共用同一個 key）。

import type { TypographyStyle } from './styles';
import { registerTypographyStyles } from './compiler';

export interface LibraryEntry {
    id: string;               // L12（讚過）／S218（素材集市）
    src: 'liked' | 'sucai';
    title: string;
    text: string;
    category: string;
    tags: string[];
    prompt: string;           // 原始提示詞（多為簡體）
    plate: 'black' | 'white';
    flat: boolean;
    thumb: string;
}

export const LIBRARY_SOURCE_LABEL: Record<LibraryEntry['src'], string> = { liked: '我讚過的', sucai: '素材集市' };

let cache: Promise<LibraryEntry[]> | null = null;

/** 載入風格庫，並把每筆註冊成編譯器可用的風格卡（id = lib:L12） */
export function loadTypographyLibrary(): Promise<LibraryEntry[]> {
    if (!cache) {
        cache = import('./library.json').then(m => {
            const list = (m.default ?? m) as LibraryEntry[];
            registerTypographyStyles(list.map(libraryEntryToStyle));
            return list;
        });
    }
    return cache;
}

export const libraryStyleId = (e: LibraryEntry) => `lib:${e.id}`;

/** 原句中的原文案、副標、背景敘述會和新規則衝突：以子句為單位拿掉 */
const BG_CLAUSE = /背景|黑底|白底|底色/;
const SUB_CLAUSE = /小字|英文|拼音|副标|副標|年份|数字|搭配.*（文案）/;
export function cleanLibraryPrompt(p: string): string {
    const masked = p.replace(/[“"「『][^”"」』]{1,30}[”"」』]/g, '（文案）');
    return masked
        .split(/[，。；,;！!\n]+/)
        .map(c => c.trim())
        .filter(c => c && !BG_CLAUSE.test(c) && !SUB_CLAUSE.test(c))
        .join('，')
        .replace(/\s+/g, ' ') + '。';
}

export function libraryEntryToStyle(e: LibraryEntry): TypographyStyle {
    const ref = cleanLibraryPrompt(e.prompt);
    return {
        id: libraryStyleId(e),
        name: e.title || e.id,
        desc: e.category,
        category: 'brand',
        tier: 'stable',
        langs: ['zh-Hant', 'ja', 'en'],
        flat: e.flat,
        plate: e.plate,
        seedZh: `以下是風格參考（其中的原始文字內容與背景描述一律忽略，改用本提示詞規定的文案與背景）：${ref}`,
        skeleton: {
            zh: '依照風格參考的字體骨架',
            en: `Follow this Chinese style reference for the letterform design (ignore its original text content and background — use the text lock and background rules of this prompt instead): ${ref}`,
        },
        strokeMods: { zh: '', en: '' },
    };
}

// ── 精選（♥）──
const PICKS_KEY = 'yohaku-typo-picks-v1';
const LEGACY_KEY = 'yohaku-dna-picks-v1'; // 校正頁第一版：只有讚過 73 筆，key 是數字

export type PickMap = Record<string, 'y' | 'n'>;

export function readPicks(): PickMap {
    try {
        const cur = JSON.parse(localStorage.getItem(PICKS_KEY) || '{}') as PickMap;
        const legacy = JSON.parse(localStorage.getItem(LEGACY_KEY) || '{}') as Record<string, 'y' | 'n'>;
        for (const [n, v] of Object.entries(legacy)) if (v && !cur[`L${n}`]) cur[`L${n}`] = v;
        return cur;
    } catch {
        return {};
    }
}

export function writePick(id: string, v: 'y' | 'n' | null): PickMap {
    const picks = readPicks();
    if (v) picks[id] = v; else delete picks[id];
    localStorage.setItem(PICKS_KEY, JSON.stringify(picks));
    return picks;
}

// ── 搜尋：資料多為簡體，查詢字串先把常用繁體字轉簡體再比對 ──
const T2S_PAIRS = '書书體体圓圆幾几機机賽赛復复國国簽签連连寫写漸渐變变紅红綠绿藍蓝黃黄條条筆笔畫画劃划線线細细廣广東东氣气風风雲云電电動动態态質质據据極极簡简單单藝艺術术創创設设計计標标誌志號号飛飞龍龙鳳凤華华麗丽愛爱樂乐聖圣誕诞節节車车馬马魚鱼鳥鸟貓猫萬万歲岁團团圖图學学讀读詩诗夢梦燈灯碼码鐵铁銀银銅铜錦锦繡绣滿满歡欢慶庆戰战鬥斗遊游戲戏塗涂鴉鸦漫漫屬属賣卖買买價价貨货店店茶茶飲饮餐餐廳厅館馆園园藥药醫医護护膚肤妝妆髮发時时間间瞭了萊莱員员專专業业產产務务門门開开關关閃闪爍烁陰阴陽阳暈晕層层紋纹織织編编結结構构轉转對对稱称錯错亂乱壓压陣阵輕轻淺浅淚泪溫温熱热涼凉鮮鲜嫩嫩甜甜酸酸韻韵傳传統统現现實实歷历紀纪舊旧懷怀復复興兴優优雅雅靈灵氣气魂魂鬼鬼魔魔獸兽儀仪禮礼賀贺壽寿喜喜';

const T2S = new Map<string, string>();
for (let i = 0; i + 1 < T2S_PAIRS.length; i += 2) T2S.set(T2S_PAIRS[i], T2S_PAIRS[i + 1]);
const toSimplified = (s: string) => Array.from(s).map(c => T2S.get(c) ?? c).join('');

export function searchLibrary(list: LibraryEntry[], query: string): LibraryEntry[] {
    const q = query.trim().toLowerCase();
    if (!q) return list;
    const terms = q.split(/\s+/).filter(Boolean).map(t => [t, toSimplified(t)]);
    return list.filter(e => {
        const hay = `${e.title} ${e.text} ${e.category} ${e.tags.join(' ')} ${e.prompt}`.toLowerCase();
        return terms.every(([t, s]) => hay.includes(t) || hay.includes(s));
    });
}
