// 標準字設計：個人審美 DNA 卡（第一批預設）
//
// 來源：使用者在即夢讚過的 73 筆標準字（2026-12 匯出，分類 A–H）。
// seedZh 盡量保留讚過的原句（簡體）——即夢使用者實測這種寫法最有效；文案鎖另由編譯器以繁中補上。
// bestModels 依 2026-12-14 實測：跨字連筆／共享借代只有 NB3 做得到，Qwen、Seedream 會退回一般粗黑體。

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
        bestModels: ['nb3'],
        seedZh: '线条流畅、舒展且具有艺术感，将字体进行抽象变形，似是而非，相邻两个字上一字的末笔是下一字的首笔，相邻字的笔划可以共享借代，使几个文字成为一个紧凑的整体，字与字之间有相互联系的笔划。高级感，扁平化。',
        skeleton: { zh: '流暢舒展、似是而非的抽象變形骨架', en: 'a fluid, expansive, abstractly deformed skeleton — recognisable yet reinvented' },
        strokeMods: {
            zh: '相鄰兩字中，上一字的末筆就是下一字的首筆，相鄰字的筆畫可以共享借代，讓整組字咬合成一個緊湊的整體，字與字之間有相互連繫的筆畫',
            en: 'between neighbouring characters, the last stroke of one character IS the first stroke of the next; adjacent characters share and borrow strokes so the whole word locks together into one compact emblem, with visible connecting strokes between characters (each character must remain readable)',
        },
    },
    {
        id: 'dna-sharp-curve-symbol', dna: 'B', name: '銳利×曲線＋符號融入', desc: '稜角分明加流暢曲線，主題符號長進筆畫',
        category: 'geometric', tier: 'stable', langs: ALL, flat: true, plate: 'black', usesMotif: true,
        bestModels: ['nb3', 'seedream'],
        seedZh: '字体设计富有动感与活力，笔画线条流畅、舒展且具有艺术感，将字体进行抽象变形，相邻字的笔划可以连笔和共用。夸张的笔画弧度，字体造型充满动感且棱角分明，融合尖锐边缘与流畅曲线，营造出大胆、视觉冲击力强的装饰性字体效果，笔画转角圆角处理，部分笔画延伸。',
        skeleton: { zh: '富有動感、稜角分明的抽象變形骨架', en: 'a dynamic, sharply angular, abstractly deformed skeleton' },
        strokeMods: {
            zh: '誇張的筆畫弧度，融合尖銳邊緣與流暢曲線，筆畫轉角局部圓角、部分筆畫延伸；相鄰字可以連筆共用；部分筆畫自然融入主題幾何符號（例如四角星、意象圖形）',
            en: 'exaggerated stroke arcs that fuse razor-sharp edges with flowing curves, some corners rounded, some strokes extended; neighbours may join; a few strokes naturally turn into small thematic geometric symbols (four-pointed stars or motif shapes)',
        },
    },
    {
        id: 'dna-soft-sharp-tilt', dna: 'C', name: '柔曲×銳直・動態傾斜', desc: '曲線飄逸、直線挺拔，橫向舒展略帶傾斜',
        category: 'brand', tier: 'stable', langs: ALL, flat: true, plate: 'black',
        bestModels: ['nb3', 'seedream'],
        seedZh: '字体笔画融合柔美曲线与锐利直线，曲线飘逸延伸，直线挺拔利落；字形呈横向舒展且略带动态倾斜的布局，字间笔画相互呼应、富有视觉流动感；笔画粗细对比细腻（主笔稳重、辅笔纤细轻盈），线条边缘光滑自然。',
        skeleton: { zh: '橫向舒展、略帶動態傾斜的骨架', en: 'a horizontally stretched skeleton with a slight dynamic slant' },
        strokeMods: {
            zh: '筆畫融合柔美曲線與銳利直線，曲線飄逸延伸、直線挺拔俐落；字間筆畫相互呼應、有視覺流動感；粗細對比細膩（主筆穩重、輔筆纖細輕盈），邊緣光滑',
            en: 'strokes blend graceful curves with crisp straight lines — curves float and extend, straights stand tall and clean; strokes echo each other across characters with visual flow; refined weight contrast (steady main strokes, light hairline secondary strokes), smooth edges',
        },
    },
    {
        id: 'dna-street-bounce', dna: 'D', name: '潮流跳躍錯落', desc: '大小跳躍、錯落排版，白字加高飽和單色點綴',
        category: 'promo', tier: 'stable', langs: ALL, flat: true, plate: 'black', usesMotif: true,
        bestModels: ['seedream', 'nb3'],
        seedZh: '充满力度与不规则感流动的、跳跃的效果，字体大小变化明显，错落有致排版，部分笔画延长，形态夸张变形，部分笔画带俏皮弧度或独特弯折，字体笔画粗厚醒目，打破常规方块结构。',
        skeleton: { zh: '粗厚醒目、打破方塊結構的潮流骨架', en: 'a bold, chunky streetwear skeleton that breaks the square character grid' },
        strokeMods: {
            zh: '字的大小變化明顯、上下錯落跳躍排版，部分筆畫誇張延長，部分筆畫帶俏皮弧度或獨特彎折，充滿力度與不規則的流動感；以單一高飽和點綴色做重點',
            en: 'characters vary strongly in size and bounce up and down in a staggered layout; some strokes stretch dramatically, others get playful arcs or unusual sharp bends; energetic and irregular; one high-saturation accent colour used for highlights',
        },
    },
    {
        id: 'dna-hairline-tall', dna: 'E', name: '極細高瘦・斷筆連筆', desc: '細如髮絲、中宮開放、重心偏上的高調性',
        category: 'serif', tier: 'stable', langs: ALL, flat: true, plate: 'black',
        bestModels: ['nb3', 'seedream', 'qwen', 'gpt'],
        seedZh: '高瘦体形搭配极细笔画，轮廓修长清雅，中宫开放，字形拉伸，笔画细如发丝，留白感强，重心偏上，整体构图疏朗轻盈；线条多为直线且粗细均匀，部分笔画有断笔、连笔处理。',
        skeleton: { zh: '高瘦修長、中宮開放、重心偏上的骨架', en: 'a tall, slender skeleton with open inner counters and a high centre of gravity' },
        strokeMods: {
            zh: '筆畫細如髮絲、粗細均勻、多為直線，字形縱向拉伸、留白感強；部分筆畫做斷筆、部分做連筆，整體疏朗輕盈、優雅知性',
            en: 'hair-thin, even, mostly straight strokes; vertically stretched forms with generous white space; some strokes deliberately broken, some joined; airy, light, elegant and intellectual',
        },
    },
    {
        id: 'dna-light-deconstruct', dna: 'F', name: '實驗光影解構', desc: '由光構築、局部消融的實驗字（非平面）',
        category: 'material3d', tier: 'experimental', langs: ALL, flat: false, plate: 'black',
        bestModels: ['gpt', 'nb3'],
        seedZh: '字体不再是平面的线条，而是由光线构筑的立体结构，某些棱角清晰，某些面则完全融于黑暗，通过光影的渐变来定义形态，现代实验艺术风格，视觉解构感。',
        skeleton: { zh: '由光線構築的立體結構骨架', en: 'a skeleton built from light as a three-dimensional structure' },
        strokeMods: {
            zh: '字不是平面線條，而是由光構築的立體結構：某些稜角清晰、某些面融入暗部，以光影漸變定義字形，有視覺解構感',
            en: 'the letters are not flat lines but structures built from light: some edges razor-sharp, some faces dissolving into darkness, form defined by gradients of light; experimental and deconstructed',
        },
        effects: { zh: '光影漸層定義形體，局部高光、局部隱沒，表面平滑無雜點', en: 'light gradients define the form, selective highlights and fades, smooth and noise-free' },
    },
    {
        id: 'dna-brush-rustic', dna: 'G', name: '書法飛白・拙趣', desc: '飛白枯筆、拙趣復古、國風意境',
        category: 'calligraphy', tier: 'stable', langs: CJK, flat: false, plate: 'black',
        bestModels: ['seedream', 'nb3'],
        seedZh: '字体经过独特设计，笔画形态别致，富有中式感与意境美，笔触带飞白与枯笔，朴实拙趣，笔画边缘不规则带有自然磨损，字体不是宋体也不是标准书法字体，风格独特。',
        skeleton: { zh: '朴實拙趣、帶中式意境的書寫骨架（不是宋體、也不是標準書法字）', en: 'a rustic, characterful hand-brushed skeleton with Eastern mood (not a Song typeface, not standard calligraphy)' },
        strokeMods: {
            zh: '筆觸帶飛白與枯筆，筆畫形態別致、邊緣不規則有自然磨損，字間錯落、拙中帶巧',
            en: 'dry-brush flying-white and frayed strokes, distinctive stroke shapes with irregular, naturally worn edges, slightly staggered characters — clumsy charm with craft',
        },
    },
    {
        id: 'dna-script-signature', dna: 'H', name: '文藝手寫・簽名', desc: '現代花體、手寫簽名感的文藝字',
        category: 'handwriting', tier: 'stable', langs: ALL, flat: true, plate: 'black',
        bestModels: ['nb3', 'seedream'],
        seedZh: '现代花体艺术字体，笔画唯美，字形优雅流畅，带有轻微的手写感，字间连笔顺滑无断点，撇捺延长带柔美卷曲装饰，体现自由与文艺气息。',
        skeleton: { zh: '優雅流暢、帶手寫感的現代花體骨架', en: 'an elegant, fluid modern script skeleton with a handwritten feel' },
        strokeMods: {
            zh: '字間連筆順滑無斷點，撇捺延長並帶柔美捲曲裝飾，筆畫唯美、有自由文藝氣息',
            en: 'smooth, unbroken joins between characters, sweeping strokes extended with soft curling flourishes, beautiful lines with a free, literary spirit',
        },
    },
];
