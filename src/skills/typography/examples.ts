// 標準字「從範例開始」：實際做出好結果的整組設定（2026-12-14～15 實測）。
// 點範例會帶入模式、風格、手法、配色、排列、背景；不切換模型（費用由使用者決定）。
// 主文案已有內容時不覆蓋，意象與副標會清空，改請使用者按「AI 建議」依自己的店名填。
import type { TypographyConfig } from './compiler';

export interface TypographyExample {
    id: string;
    label: string;          // 卡片標題：類型・感覺
    text: string;           // 範例店名（主文案是空的時候才帶入）
    thumb: string;
    model: string;          // 範例當時用的模型（只顯示，不切換）
    note?: string;          // 卡片上的補充說明
    patch: Partial<TypographyConfig>;
    motifs: string;
    subText: string;
}

const thumb = (id: string) => `/typography/examples/${id}.webp`;

export const TYPOGRAPHY_EXAMPLES: TypographyExample[] = [
    {
        id: 'shanhai', label: '茶館・山水直排', text: '山海茶屋', thumb: thumb('shanhai'), model: 'Nano Banana 3',
        motifs: '山形、海浪、茶葉', subText: 'MOUNTAIN SEA TEA HOUSE',
        patch: { entry: 'single', classicMode: 'single', classicStyleIds: ['dna-shared-ligature'], mainColor: '#1E3B34', accentColor: '#C8963E', layout: 'vertical', background: 'transparent', lang: 'zh-Hant' },
    },
    {
        id: 'yohaku', label: '咖啡・符號融入', text: 'よはく珈琲', thumb: thumb('yohaku'), model: 'Seedream 5.5',
        motifs: '咖啡豆、蒸氣、四角星', subText: 'YOHAKU COFFEE',
        patch: { entry: 'single', classicMode: 'single', classicStyleIds: ['dna-sharp-curve-symbol'], mainColor: '#2B1A12', accentColor: '#D9822B', layout: 'horizontal', background: 'transparent', lang: 'ja' },
    },
    {
        id: 'xiari', label: '飲品・兩行活潑', text: '夏日橘子\n綠茶氣泡飲', thumb: thumb('xiari'), model: 'Nano Banana 3',
        motifs: '橘瓣、氣泡、茶葉', subText: 'CITRUS GREEN TEA SODA',
        patch: { entry: 'single', classicMode: 'single', classicStyleIds: ['dna-sharp-curve-symbol'], mainColor: '#1F4D3A', accentColor: '#FF7A1A', layout: 'horizontal', background: 'transparent', lang: 'zh-Hant' },
    },
    {
        id: 'xingye', label: '書店・細線連筆', text: '星夜書店', thumb: thumb('xingye'), model: 'Nano Banana 3',
        motifs: '星星、書頁', subText: 'STARRY NIGHT BOOKSTORE',
        patch: { entry: 'manual', styleIds: ['dna-hairline-tall', 'dna-shared-ligature'], techniques: ['share', 'extend'], mainColor: '#1B2440', accentColor: '#E8C35A', layout: 'vertical', background: 'transparent', lang: 'zh-Hant' },
    },
    {
        id: 'langhua', label: '冰品・清爽', text: '浪花冰室', thumb: thumb('langhua'), model: 'Nano Banana 3',
        motifs: '浪花、冰塊', subText: 'WAVE SHAVED ICE',
        patch: { entry: 'single', classicMode: 'single', classicStyleIds: ['dna-sharp-curve-symbol'], mainColor: '#0F3D5E', accentColor: '#4FC3E8', layout: 'vertical', background: 'transparent', lang: 'zh-Hant' },
    },
    {
        id: 'senlin', label: '烘焙・交給 AI 挑', text: '森林麵包坊', thumb: thumb('senlin'), model: 'Nano Banana 3',
        note: '幫我想：每次方向不同',
        motifs: '', subText: 'FOREST BAKERY',
        patch: { entry: 'auto', usage: 'food', brief: '手作歐式麵包，溫暖木質感', layout: 'vertical', background: 'transparent', lang: 'zh-Hant' },
    },
];

/**
 * 套用範例：主文案是空的就整組帶入（含範例店名、意象、副標）；
 * 已有主文案則保留文案，清空意象與副標（範例的只適合那家店）。
 */
export function applyTypographyExample(cfg: TypographyConfig, ex: TypographyExample): { patch: Partial<TypographyConfig>; keptText: boolean } {
    const keptText = !!cfg.text.trim();
    return {
        keptText,
        patch: {
            ...ex.patch,
            note: '',
            ...(keptText
                ? { motifs: '', subText: '' }
                : { text: ex.text, motifs: ex.motifs, subText: ex.subText, subLang: 'en' as const }),
        },
    };
}
