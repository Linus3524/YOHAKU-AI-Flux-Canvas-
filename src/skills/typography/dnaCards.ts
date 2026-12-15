// 標準字設計：造字規則與外觀分開，讓編譯器優先描述字形。
import type { TypographyStyle } from './styles';

const ALL = ['zh-Hant', 'ja', 'en'] as TypographyStyle['langs'];
const CJK = ['zh-Hant', 'ja'] as TypographyStyle['langs'];

/** 每張 DNA 卡的示意縮圖：讚過作品編號（public/typography/thumbs/liked/NN.webp） */
export const DNA_THUMBS: Record<string, number[]> = {
    A: [11, 19, 22], B: [9, 14, 27], C: [36, 63, 64], D: [17, 18, 20],
    E: [3, 7, 24], F: [1, 6, 8], G: [5, 10, 13], H: [2, 4, 12],
};
export const likedThumbUrl = (n: number) => `/typography/thumbs/liked/${String(n).padStart(2, '0')}.webp`;

export const DNA_CARDS: TypographyStyle[] = [
    {
        id: 'dna-shared-ligature', dna: 'A', name: '共享借代連體', desc: '上一字末筆＝下一字首筆，多字咬合成一個圖騰',
        category: 'brand', tier: 'stable', langs: CJK, flat: true, plate: 'black', usesMotif: true,
        construction: {
            zh: '線條流暢、舒展且具有藝術感，將字體進行抽象變形，似是而非，相鄰兩個字上一字的末筆是下一字的首筆，相鄰字的筆劃可以共享借代，使幾個文字成為一個緊湊的整體，字與字之間有相互聯繫的筆劃。高級感，扁平化。',
            en: 'a fluid, expansive, abstractly deformed skeleton — recognisable yet reinvented. between neighbouring characters, the last stroke of one character IS the first stroke of the next; adjacent characters share and borrow strokes so the whole word locks together into one compact emblem, with visible connecting strokes between characters (each character must remain readable).',
        },
    },
    {
        id: 'dna-sharp-curve-symbol', dna: 'B', name: '銳利×曲線＋符號融入', desc: '稜角分明加流暢曲線，主題符號長進筆畫',
        category: 'geometric', tier: 'stable', langs: ALL, flat: true, plate: 'black', usesMotif: true,
        construction: {
            zh: '字體設計富有動感與活力，筆畫線條流暢、舒展且具有藝術感，將字體進行抽象變形，相鄰字的筆劃可以連筆和共用。誇張的筆畫弧度，字體造型充滿動感且稜角分明，融合尖銳邊緣與流暢曲線，營造出大膽、視覺衝擊力強的裝飾性字體效果，筆畫轉角圓角處理，部分筆畫延伸。把主題符號嵌入筆畫交接處。',
            en: 'a dynamic, sharply angular, abstractly deformed skeleton. exaggerated stroke arcs that fuse razor-sharp edges with flowing curves, some corners rounded, some strokes extended; neighbours may join; a few strokes naturally turn into small thematic geometric symbols (four-pointed stars or motif shapes).',
        },
    },
    {
        id: 'dna-soft-sharp-tilt', dna: 'C', name: '柔曲×銳直・動態傾斜', desc: '曲線飄逸、直線挺拔，橫向舒展略帶傾斜',
        category: 'brand', tier: 'stable', langs: ALL, flat: true, plate: 'black',
        construction: {
            zh: '字體筆畫融合柔美曲線與銳利直線，曲線飄逸延伸，直線挺拔利落；字形呈橫向舒展且略帶動態傾斜的佈局，字間筆畫相互呼應、富有視覺流動感；筆畫粗細對比細膩（主筆穩重、輔筆纖細輕盈），線條邊緣光滑自然。',
            en: 'a horizontally stretched skeleton with a slight dynamic slant. strokes blend graceful curves with crisp straight lines — curves float and extend, straights stand tall and clean; strokes echo each other across characters with visual flow; refined weight contrast (steady main strokes, light hairline secondary strokes), smooth edges.',
        },
    },
    {
        id: 'dna-street-bounce', dna: 'D', name: '潮流跳躍錯落', desc: '大小跳躍、錯落排版，白字加高飽和單色點綴',
        category: 'promo', tier: 'stable', langs: ALL, flat: true, plate: 'black', usesMotif: true,
        construction: {
            zh: '充滿力度與不規則感流動的、跳躍的效果，字體大小變化明顯，錯落有致排版，部分筆畫延長，形態誇張變形，部分筆畫帶俏皮弧度或獨特彎折，字體筆畫粗厚醒目，打破常規方塊結構。',
            en: 'a bold, chunky streetwear skeleton that breaks the square character grid. characters vary strongly in size and bounce up and down in a staggered layout; some strokes stretch dramatically, others get playful arcs or unusual sharp bends; energetic and irregular.',
        },
        finish: { zh: '少數筆畫用單一高飽和色。', en: 'Use one saturated accent on a few strokes.' },
    },
    {
        id: 'dna-hairline-tall', dna: 'E', name: '極細高瘦・斷筆連筆', desc: '細如髮絲、中宮開放、重心偏上的高調性',
        category: 'serif', tier: 'stable', langs: ALL, flat: true, plate: 'black',
        construction: {
            zh: '高瘦體形搭配極細筆畫，輪廓修長清雅，中宮開放，字形拉伸，筆畫細如髮絲，留白感強，重心偏上，整體構圖疏朗輕盈；線條多為直線且粗細均勻，部分筆畫有斷筆、連筆處理。',
            en: 'a tall, slender skeleton with open inner counters and a high centre of gravity. hair-thin, even, mostly straight strokes; vertically stretched forms with generous white space; some strokes deliberately broken, some joined; airy, light, elegant and intellectual.',
        },
    },
    {
        id: 'dna-light-deconstruct', dna: 'F', name: '實驗光影解構', desc: '由光構築、局部消融的實驗字（非平面）',
        category: 'material3d', tier: 'experimental', langs: ALL, flat: false, plate: 'black',
        construction: {
            zh: '字體不再是平面的線條，而是由光線構築的立體結構，某些稜角清晰，某些面則完全融於黑暗，通過光影的漸變來定義形態，現代實驗藝術風格，視覺解構感。',
            en: 'a skeleton built from light as a three-dimensional structure. the letters are not flat lines but structures built from light: some edges razor-sharp, some faces dissolving into darkness, form defined by gradients of light; experimental and deconstructed.',
        },
        finish: { zh: '光影漸層定義形體，局部高光、局部隱沒，表面平滑無雜點', en: 'light gradients define the form, selective highlights and fades, smooth and noise-free' },
    },
    {
        id: 'dna-brush-rustic', dna: 'G', name: '書法飛白・拙趣', desc: '飛白枯筆、拙趣復古、國風意境',
        category: 'calligraphy', tier: 'stable', langs: CJK, flat: false, plate: 'black',
        construction: {
            zh: '字體經過獨特設計，筆畫形態別緻，富有中式感與意境美，筆觸帶飛白與枯筆，樸實拙趣，筆畫邊緣不規則帶有自然磨損，字體不是宋體也不是標準書法字體，風格獨特。',
            en: 'a rustic, characterful hand-brushed skeleton with Eastern mood (not a Song typeface, not standard calligraphy). dry-brush flying-white and frayed strokes, distinctive stroke shapes with irregular, naturally worn edges, slightly staggered characters — clumsy charm with craft.',
        },
    },
    {
        id: 'dna-script-signature', dna: 'H', name: '文藝手寫・簽名', desc: '現代花體、手寫簽名感的文藝字',
        category: 'handwriting', tier: 'stable', langs: ALL, flat: true, plate: 'black',
        construction: {
            zh: '現代花體藝術字體，筆畫唯美，字形優雅流暢，帶有輕微的手寫感，字間連筆順滑無斷點，撇捺延長帶柔美捲曲裝飾，體現自由與文藝氣息。',
            en: 'an elegant, fluid modern script skeleton with a handwritten feel. smooth, unbroken joins between characters, sweeping strokes extended with soft curling flourishes, beautiful lines with a free, literary spirit.',
        },
    },
];
