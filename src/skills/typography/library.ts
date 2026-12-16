// 標準字設計：風格庫（即夢讚過 73 筆＋素材集市 218 筆＋即夢模板平面骨架 26 筆）
//
// 資料由 scripts/typography/build-library.py 產生成 library.json，前端延遲載入（不進主程式包）。
// 每筆都可以直接當風格卡：原始提示詞當作風格參考，文案鎖、背景、反電腦字體規則照常由編譯器加上。
// 面板收藏與校正頁的偏好紀錄分開保存。

import { TYPOGRAPHY_CATEGORIES, type TypographyCategory, type TypographyStyle } from './styles';
import { registerTypographyStyles } from './compiler';

export interface LibraryEntry {
    id: string;               // L12（讚過）／S218（素材集市）／J7（即夢模板去材質後的平面骨架）
    src: 'liked' | 'sucai' | 'jimeng';
    title: string;
    text: string;
    category: string;
    tags: string[];
    prompt: string;           // 原始提示詞（多為簡體）
    plate: 'black' | 'white';
    flat: boolean;
    thumb: string;
    /** 介面分類（和通用風格同一套），載入時由原始分類＋關鍵字推出 */
    group: TypographyCategory;
}

/** 原始 17 類（名稱長、彼此重疊）→ 介面上的 10 類 */
const GROUP_BY_SOURCE: Record<string, TypographyCategory> = {
    '卡通可愛・圓潤手繪與潮流趣味字': 'cute',
    '現代幾何・抽象變形與品牌標準字': 'geometric',
    '共享借代・筆畫連體抽象扁平字': 'geometric',
    '現代創意與自由結構字': 'geometric',
    '銳利稜角×流暢曲線＋幾何符號融入字': 'geometric',
    '3D立體・自然物與特殊材質特效字': 'material3d',
    '實驗質感・光影解構與立體特效字': 'material3d',
    '毛筆書法・狂草水墨與碑帖體': 'calligraphy',
    '書法飛白・復古拙趣與水墨體': 'calligraphy',
    '潮流塗鴉・賽博機甲與遊戲特效字': 'cyber',
    '潮流街頭・大小跳躍錯落派對字': 'cyber',
    '現代文藝手寫與藝術簽名字': 'handwriting',
    '現代手寫・連筆文藝與詩意字': 'handwriting',
    '藝術簽名與個性連筆字': 'handwriting',
    '國潮新中式・宋體與復古文藝字': 'serif',
    '極簡高瘦・扁平矢量品牌標準字': 'brand',
    '柔美曲線×銳利直線・動態傾斜現代字': 'brand',
};
/** 原始分類沒有復古、促銷：看提示詞關鍵字挑出來（書法除外） */
const GROUP_KEYWORDS: Array<[TypographyCategory, RegExp]> = [
    ['retro', /復古|复古|懷舊|怀旧|港風|港风|民國|民国|老上海|年代感|霓虹燈牌|vintage/i],
    ['promo', /促銷|促销|電商|电商|大促|爆款|折扣|雙十一|双十一|618|狂歡|狂欢|搶購|抢购/],
];
function libraryGroup(category: string, prompt: string, title: string): TypographyCategory {
    const base = GROUP_BY_SOURCE[category] ?? 'geometric';
    if (base === 'calligraphy') return base;
    for (const [g, re] of GROUP_KEYWORDS) if (re.test(prompt + title)) return g;
    return base;
}
const GROUP_LABEL = new Map(TYPOGRAPHY_CATEGORIES.map(c => [c.id, c.label]));

// 原始資料有部分卡片缺少作品標題，改以造型命名；原圖印有來源名稱，改用自己重畫的縮圖（thumbs/redraw/）。
const PLACEHOLDER_TITLES: Record<string, string> = {
    S133: '立體燙金', S152: '流彩機甲', S153: '裝甲切割', S195: '派對彎折',
};

// 分類修正（逐張看縮圖判斷）：原始分類放在 3D／光影特效、但字形本身是平面的，改到字形所屬的分類。
// flat: true＝完全平面；未標的保留原本的漸層、光暈等外觀描述。
const REGROUP: Record<string, { group: TypographyCategory; flat?: true }> = {
    L1: { group: 'handwriting', flat: true },   // 是自由與海風
    L6: { group: 'geometric', flat: true },     // 消失（風吹拉伸）
    S118: { group: 'cute', flat: true },        // 半畝花田
    S187: { group: 'calligraphy', flat: true }, // 趕集
    L8: { group: 'geometric' },                 // 光影構築
    L51: { group: 'serif' },                    // 星空學院
    S186: { group: 'calligraphy' },             // 疾風
    S165: { group: 'calligraphy' },             // 萬物競自由
    S91: { group: 'handwriting' },              // 可替換字體
    S212: { group: 'handwriting' },             // 女神來了
    S41: { group: 'retro' },                    // 港式甜點（霓虹管）
    // 反過來：原始分類不在 3D，但其實是立體／材質字，歸到 3D（面板會整類收起，改由進階外觀選特效）
    L29: { group: 'material3d' },               // 雙12·狂歡盛典
    L31: { group: 'material3d' },               // 心動感恩節
    S16: { group: 'material3d' },               // 618提前購
    S106: { group: 'material3d' },              // 東南西北（燙金立體）
    S179: { group: 'material3d' },              // 素材集市（石木立體）
    S53: { group: 'material3d' },               // 混沌（液態亮面）
};

let cache: Promise<LibraryEntry[]> | null = null;

/** 載入風格庫，並把每筆註冊成編譯器可用的風格卡（id = lib:L12） */
export function loadTypographyLibrary(): Promise<LibraryEntry[]> {
    if (!cache) {
        // library.json 由 build-library.py 產生；即夢平面骨架另存一檔，重建時不會被覆蓋
        cache = Promise.all([import('./library.json'), import('./library-jimeng.json')]).then(([m, j]) => {
            const raw = [...((m.default ?? m) as unknown[]), ...((j.default ?? j) as unknown[])] as Array<Omit<LibraryEntry, 'group'> & { group?: TypographyCategory }>;
            const list: LibraryEntry[] = raw.map(e => {
                const fix = REGROUP[e.id];
                if (fix?.flat) e = { ...e, flat: true };
                const group = fix?.group ?? e.group ?? libraryGroup(e.category, e.prompt, e.title);
                // 這幾張原圖印有來源名稱，不展示也不送作參考，改用重畫的縮圖。
                const title = PLACEHOLDER_TITLES[e.id];
                if (title) return { ...e, title, text: '', thumb: `/typography/thumbs/redraw/${e.id}.webp`, group };
                return { ...e, title: e.title || '灑脫手寫', group };
            });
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
    const structure: string[] = [], finish: string[] = [];
    for (const clause of cleanLibraryPrompt(e.prompt).split(/[，。]/).filter(Boolean)) {
        if (/裝飾圖案|插圖|點綴圖|邊框/.test(clause)) continue;
        const surface = /色|光澤|質感|紋理|漸層|陰影|材質|描邊|渲染|高光|光暈/.test(clause);
        (surface ? finish : structure).push(clause);
    }
    const rules = structure.join('，') || '重新安排筆畫交接與部件比例，讓相鄰字的輪廓彼此嵌合';
    const surface = finish.slice(0, 3).join('，');
    return {
        id: libraryStyleId(e),
        name: e.title || e.id,
        desc: GROUP_LABEL.get(e.group) ?? '',
        category: e.group,
        tier: 'stable',
        langs: ['zh-Hant', 'ja', 'en'],
        flat: e.flat,
        plate: e.plate,
        referenceThumb: e.thumb || undefined,
        classicSource: cleanLibraryPrompt(e.prompt),
        construction: {
            zh: `依這些字形特徵重新造字，忽略範例文案與背景。${rules}。`,
            en: `Rebuild the lettering using these structural cues in Chinese. Ignore sample text and background. ${rules}.`,
        },
        finish: surface ? { zh: surface, en: `Surface treatment in Chinese: ${surface}` } : undefined,
    };
}

// 僅顯示使用者在面板主動加入的收藏。
const PICKS_KEY = 'yohaku-typography-favorites-v1';
export type PickMap = Record<string, 'y'>;

export function readPicks(): PickMap {
    try {
        return JSON.parse(localStorage.getItem(PICKS_KEY) || '{}') ?? {};
    } catch {
        return {};
    }
}

export function writePick(id: string, v: 'y' | null): PickMap {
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
        const hay = `${e.title} ${e.text} ${GROUP_LABEL.get(e.group) ?? ''} ${e.tags.join(' ')} ${e.prompt}`.toLowerCase();
        return terms.every(([t, s]) => hay.includes(t) || hay.includes(s));
    });
}
