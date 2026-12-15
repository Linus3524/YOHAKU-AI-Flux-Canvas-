import type { Localized } from './styles';

interface Technique extends Localized {
    id: string;
    label: string;
    excludes?: string;
}

/** 面板、提案模型與編譯器共用同一份手法清單。 */
export const TECHNIQUES: Technique[] = [
    {
        id: 'share', label: '筆畫共用',
        zh: '讓相鄰兩字共用同一筆，拿掉原本重複的那一筆。',
        en: 'Give two adjacent glyphs one shared stroke in place of two separate strokes.',
    },
    {
        id: 'join', label: '連筆',
        zh: '沿著前字末筆的走向不停筆，順勢寫進下一字的起筆。',
        en: 'Continue the last stroke directly into the next initial in one unbroken gesture.',
    },
    {
        id: 'extend', label: '筆畫延伸',
        zh: '挑一筆拉到原來的兩倍長，伸入相鄰部件的空隙。',
        en: 'Double the length of one dominant stroke and reach into a neighbouring gap.',
    },
    {
        id: 'cut', label: '斷筆、負空間',
        zh: '在筆畫交會處切出等寬斷口，讓留白接續原來的筆路。',
        en: 'Cut equal gaps at junctions so negative space completes the missing segments.',
    },
    {
        id: 'motif', label: '意象替換筆畫',
        zh: '用指定或文案暗示的意象取代一個點或短筆，沿原筆路銜接，字外不另加圖案。',
        en: 'Replace a dot or short stroke with the specified or implied motif along the stroke path. Keep it inside the glyph.',
    },
    {
        id: 'simplify', label: '部件簡化',
        zh: '把最密集的部件歸納成兩三個形塊，保留辨識所需的開口與轉折。',
        en: 'Distil the densest component into two or three shapes while keeping its identifying openings and bends.',
    },
    {
        id: 'stagger', label: '打破方塊結構',
        zh: '讓字有大有小、上下錯落，將小字嵌入大字騰出的空間。',
        en: 'Stagger large and small forms on different baselines and nest a smaller glyph in the space left by a larger one.',
    },
    {
        id: 'open', label: '中宮放大', excludes: 'tight',
        zh: '把內側筆畫往外推，放大字心的留白。',
        en: 'Push interior strokes outward to enlarge the central counter.',
    },
    {
        id: 'tight', label: '中宮收緊', excludes: 'open',
        zh: '把內側筆畫向字心收攏，讓外側主筆舒展。',
        en: 'Pull interior strokes together around a compact core and let the outer strokes spread.',
    },
];

export const techniqueById = new Map(TECHNIQUES.map(t => [t.id, t]));

export function techniqueRules(ids: string[], lang: keyof Localized): string {
    const rules = TECHNIQUES.filter(t => ids.includes(t.id)).map(t => t[lang]);
    if (!rules.length) return '';
    return lang === 'zh' ? '優先採用的造字手法：' + rules.join('') : 'Priority construction techniques: ' + rules.join(' ');
}
