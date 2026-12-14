// 標準字設計：風格卡（MVP 自寫版）
//
// 每張卡拆成「骨架」與「筆畫改造」兩段（中英各一份），由 compiler 依模型組裝。
// 實測準則（2026-12，Qwen 3.0 Pro／Seedream 5.5）：
//  - 具體的「哪個筆畫換成什麼／怎麼切」做得到 → tier: 'stable'
//  - 抽象的結構手法（字與字共用筆畫、連筆成一體）常退回現成字體 → tier: 'experimental'

import type { TypographyLang } from './glyphLock';

export type TypographyCategory =
    | 'brand' | 'geometric' | 'serif' | 'calligraphy' | 'handwriting'
    | 'cute' | 'material3d' | 'cyber' | 'retro' | 'promo';

export const TYPOGRAPHY_CATEGORIES: Array<{ id: TypographyCategory; label: string }> = [
    { id: 'brand', label: '品牌極簡' },
    { id: 'geometric', label: '幾何重構' },
    { id: 'serif', label: '宋明朝・新中式' },
    { id: 'calligraphy', label: '書法水墨' },
    { id: 'handwriting', label: '手寫連筆' },
    { id: 'cute', label: '圓潤可愛' },
    { id: 'material3d', label: '3D 材質' },
    { id: 'cyber', label: '賽博機甲' },
    { id: 'retro', label: '復古懷舊' },
    { id: 'promo', label: '電商促銷' },
];

/** 輸出底色：透明（預設，原生透明或亮度反混合）／保留純白底／保留純黑底 */
export type TypographyBackground = 'transparent' | 'white' | 'black';

/** 模型族群：決定提示詞組裝方式 */
export type TypographyModelFamily = 'nb3' | 'seedream' | 'qwen' | 'gpt' | 'flux' | 'gemini';

export const MODEL_FAMILY_LABEL: Record<TypographyModelFamily, string> = {
    nb3: 'Nano Banana 3', seedream: 'Seedream', qwen: 'Qwen', gpt: 'GPT Image', flux: 'FLUX', gemini: 'Gemini',
};

export interface Localized { zh: string; en: string }

export interface TypographyStyle {
    id: string;
    name: string;
    desc: string;               // 卡片上的一行說明
    category: TypographyCategory;
    tier: 'stable' | 'experimental';
    langs: TypographyLang[];
    skeleton: Localized;        // 字體骨架層
    strokeMods: Localized;      // 筆畫改造層（具體指令）
    effects?: Localized;        // 材質光影層（平面風格留空）
    flat: boolean;              // 純平面、適合轉向量
    plate: 'black' | 'white';   // 模型不支援原生透明時，先畫在哪種純色底上再反混合
    usesMotif?: boolean;        // 會把「意象」替換進筆畫
    /** 個人審美 DNA 卡（來自即夢讚過 73 筆的分類 A–H） */
    dna?: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H';
    /** 實測擅長這個手法的模型；選到其他模型時介面會提醒 */
    bestModels?: TypographyModelFamily[];
    /** 讚過的原句（簡體原文）：Seedream／Qwen 直接用，比改寫有效 */
    seedZh?: string;
}

const ALL: TypographyLang[] = ['zh-Hant', 'ja', 'en'];
const CJK: TypographyLang[] = ['zh-Hant', 'ja'];

export const TYPOGRAPHY_STYLES: TypographyStyle[] = [
    // ── 品牌極簡 ──
    {
        id: 'minimal-sans', name: '極簡無襯線', desc: '更瘦更輕的無襯線，字距拉開、大量留白',
        category: 'brand', tier: 'stable', langs: ALL, flat: true, plate: 'white',
        skeleton: { zh: '比現代黑體更瘦更輕的極簡無襯線骨架，字形方正，重心穩定', en: 'an ultra-light minimal sans-serif skeleton, thinner than standard gothic, square and stable proportions' },
        strokeMods: { zh: '筆畫粗細完全一致，刻意拉開字距，轉角俐落，去掉所有多餘筆鋒，呈現大量留白的簡淨感', en: 'perfectly uniform stroke weight, generous tracking, crisp corners, all decorative stroke terminals removed, airy and clean' },
    },
    {
        id: 'cut-corner', name: '切角粗黑', desc: '粗黑體＋統一角度切角，硬朗現代',
        category: 'brand', tier: 'stable', langs: ALL, flat: true, plate: 'white',
        skeleton: { zh: '粗壯方正的黑體骨架，字面飽滿', en: 'a heavy, square, full-bodied gothic skeleton' },
        strokeMods: { zh: '所有筆畫的轉角與末端統一做 45 度切角，橫豎粗細一致，字距緊湊，形成硬朗現代的品牌字塊', en: 'every corner and stroke end is cut at a consistent 45-degree chamfer, uniform weight, tight spacing, forming a solid modern brand block' },
    },
    {
        id: 'block-unit', name: '方塊字塊', desc: '字距極緊、整組字排成一個方塊',
        category: 'brand', tier: 'experimental', langs: CJK, flat: true, plate: 'white',
        skeleton: { zh: '超粗方正黑體，字距接近零', en: 'an extra-bold square gothic with near-zero spacing' },
        strokeMods: { zh: '所有字的外輪廓對齊成一個緊密的方塊，相鄰字的橫畫延伸對齊、豎畫盡量共用，整組字讀起來像一個完整的 logo 字塊，而不是分開的單字', en: 'all characters align into one tight rectangular block; neighbouring horizontals extend and align, verticals are shared where possible, so the word reads as one compact logo unit rather than separate characters' },
    },
    // ── 幾何重構 ──
    {
        id: 'geo-monoline', name: '幾何單線', desc: '等寬細線＋直線圓弧重構，現代乾淨',
        category: 'geometric', tier: 'stable', langs: ALL, flat: true, plate: 'white',
        skeleton: { zh: '以等寬細線重構的幾何字形，只用直線、正圓弧與直角構成', en: 'a geometric monoline construction using only straight lines, true circular arcs and right angles' },
        strokeMods: { zh: '筆畫寬度完全一致、末端圓頭，點畫改成正圓點，彎鉤改成四分之一圓弧，結構清晰透氣', en: 'perfectly even stroke width with round caps, dots become perfect circles, hooks become quarter arcs, open and airy structure' },
    },
    {
        id: 'motif-swap', name: '意象筆畫替換', desc: '把部首或點畫換成意象圖形（實測最有識別性）',
        category: 'geometric', tier: 'stable', langs: CJK, flat: true, plate: 'white', usesMotif: true,
        skeleton: { zh: '細線幾何骨架，筆畫寬度一致', en: 'a thin geometric monoline skeleton with even stroke width' },
        strokeMods: { zh: '挑選 2–3 個合適的部件換成意象圖形：例如把「口」換成實心圓形意象、把點畫換成小圓點意象、把草字頭換成葉片形狀；替換後每個字仍清楚可讀，其餘筆畫保持乾淨幾何', en: 'replace 2–3 suitable components with motif shapes — e.g. a box radical becomes a solid round motif, dots become small motif circles, a grass radical becomes leaf shapes; every character stays clearly legible and the remaining strokes stay clean and geometric' },
    },
    {
        id: 'negative-cut', name: '斷筆負空間', desc: '超粗字重＋斜切斷口，留白形成圖形',
        category: 'geometric', tier: 'stable', langs: ALL, flat: true, plate: 'white', usesMotif: true,
        skeleton: { zh: '超粗字重的方正骨架', en: 'an ultra-bold square skeleton' },
        strokeMods: { zh: '在筆畫上做統一角度的斜切斷口，斷口留白；在較粗的筆畫內挖出小圓孔或意象形狀的負空間，形成第二層圖形', en: 'consistent diagonal cuts break the strokes with white gaps; small round or motif-shaped negative-space holes are cut into the thickest strokes as a second graphic layer' },
    },
    {
        id: 'inline', name: '內線字', desc: '粗筆畫中間走一條細白線',
        category: 'geometric', tier: 'stable', langs: ALL, flat: true, plate: 'white',
        skeleton: { zh: '粗壯的圓角黑體骨架', en: 'a bold rounded gothic skeleton' },
        strokeMods: { zh: '每一筆的中央都有一條連續的細白內線沿著筆畫走，內線寬度一致、轉角平順，像霓虹管或賽道', en: 'a single continuous thin white inline runs through the centre of every stroke, even width and smooth turns, like a neon tube or race track' },
    },
    {
        id: 'pixel-grid', name: '像素格', desc: '用正方形像素拼出字形，8-bit 現代感',
        category: 'geometric', tier: 'stable', langs: ALL, flat: true, plate: 'white',
        skeleton: { zh: '以正方形像素網格構成的點陣字', en: 'a bitmap letterform built from a strict square pixel grid' },
        strokeMods: { zh: '所有筆畫由等大的正方形像素拼成，斜筆畫用階梯表現，像素之間沒有縫隙也不畫格線', en: 'every stroke is assembled from equal square pixels, diagonals rendered as stair steps, no gaps between pixels and no grid lines drawn' },
    },
    // ── 宋明朝 ──
    {
        id: 'mincho-dot', name: '明朝重構', desc: '高對比明朝，襯線改圓點、撇末收水滴',
        category: 'serif', tier: 'stable', langs: CJK, flat: true, plate: 'white',
        skeleton: { zh: '高對比的明朝／宋體骨架，橫畫極細、豎畫極粗', en: 'a high-contrast Mincho/Song skeleton with hairline horizontals and heavy verticals' },
        strokeMods: { zh: '把橫畫末端的三角形襯線全部改成小圓點，撇畫末端捲成水滴形，字距緊湊，優雅又有現代感', en: 'all triangular serifs at horizontal ends become small round dots, left-falling strokes end in teardrop curls, tight spacing, elegant yet modern' },
    },
    {
        id: 'hairline-song', name: '極細宋體', desc: '細如髮絲、高瘦、重心偏上的奢華感',
        category: 'serif', tier: 'stable', langs: CJK, flat: true, plate: 'white',
        skeleton: { zh: '高瘦的極細宋體骨架，字形縱向拉伸，中宮開放，重心偏上', en: 'a tall, condensed hairline Song skeleton, vertically stretched, open inner spaces, high centre of gravity' },
        strokeMods: { zh: '筆畫細如髮絲，保留銳利的三角收筆，少數筆畫延伸成優雅的細長曲線，整體疏朗輕盈', en: 'hairline strokes with sharp triangular terminals, a few strokes extend into long elegant curves, overall light and spacious' },
    },
    {
        id: 'neo-chinese', name: '新中式印章', desc: '方正篆意字＋朱紅小方印',
        category: 'serif', tier: 'stable', langs: CJK, flat: true, plate: 'white',
        skeleton: { zh: '帶有篆書意味的方正結構，筆畫粗細均勻', en: 'a square structure with seal-script flavour and even stroke weight' },
        strokeMods: { zh: '轉折改成方折、弧線拉直，字形填滿方格；右下角搭配一枚朱紅色小方印，整體現代而有東方韻味', en: 'turns become square folds, curves are straightened, each character fills its square cell; a small vermilion square seal sits at the lower right, modern with an Eastern feel' },
    },
    // ── 書法 ──
    {
        id: 'brush-run', name: '行草毛筆', desc: '逆鋒起筆、飛白枯筆，黑底白字最適合',
        category: 'calligraphy', tier: 'stable', langs: CJK, flat: false, plate: 'black',
        skeleton: { zh: '行草毛筆書法骨架，大小錯落', en: 'a running-cursive brush calligraphy skeleton with varied character sizes' },
        strokeMods: { zh: '逆鋒起筆、中鋒側鋒交替，起筆粗重收筆細尖，相鄰筆畫自然連筆，筆畫尾端帶枯筆與飛白，飛白紋理只在筆畫內局部出現', en: 'reverse-tip entries, alternating centre and side brush, heavy starts and sharp tapered ends, natural ligatures between strokes, dry-brush flying-white texture only inside the strokes' },
    },
    {
        id: 'brush-modern', name: '現代筆刷', desc: '粗筆刷手寫，有速度感的潮流書寫',
        category: 'calligraphy', tier: 'stable', langs: ALL, flat: false, plate: 'white',
        skeleton: { zh: '粗筆刷手寫骨架，向右上傾斜', en: 'a bold brush-pen hand-lettered skeleton slanting up to the right' },
        strokeMods: { zh: '筆畫有明顯速度感與粗細變化，收筆甩出細長拖尾，邊緣保留少量乾筆質感但輪廓清楚', en: 'strokes show speed and strong thick-thin variation, finishing strokes flick into long thin tails, slight dry-brush edges but clean silhouettes' },
    },
    // ── 手寫 ──
    {
        id: 'signature', name: '簽名連筆', desc: '整組字一筆連成，像個人簽名',
        category: 'handwriting', tier: 'experimental', langs: ALL, flat: true, plate: 'white',
        skeleton: { zh: '流暢的草寫連筆骨架', en: 'a fluid cursive connected-script skeleton' },
        strokeMods: { zh: '字與字之間用流暢的曲線筆跡連接，像一筆寫完的簽名，筆畫粗細一致，仍要能讀出每個字', en: 'characters are joined by flowing curved pen strokes like a single-stroke signature, even line weight, each character still readable' },
    },
    {
        id: 'marker-hand', name: '手寫麥克筆', desc: '圓頭麥克筆手寫，親切輕鬆',
        category: 'handwriting', tier: 'stable', langs: ALL, flat: true, plate: 'white',
        skeleton: { zh: '圓頭麥克筆手寫骨架，字形略有大小與高低起伏', en: 'a round-tip marker handwriting skeleton with slight size and baseline bounce' },
        strokeMods: { zh: '筆畫粗細一致、末端圓潤，帶一點手寫的不完美但整體平衡，點畫可以改成小愛心或小星星', en: 'even stroke weight with rounded ends, a touch of handwritten imperfection but balanced overall; dots may become tiny hearts or stars' },
    },
    // ── 圓潤可愛 ──
    {
        id: 'rounded-pop', name: '圓體普普', desc: '粗圓體、軟角、活潑撞色',
        category: 'cute', tier: 'stable', langs: ALL, flat: true, plate: 'white',
        skeleton: { zh: '粗壯圓潤的圓體骨架，字形略寬', en: 'a heavy, rounded, slightly wide round-gothic skeleton' },
        strokeMods: { zh: '所有轉角都是大圓角，筆畫末端圓頭，字與字之間可以上下錯落，活潑有彈性', en: 'every corner is a large radius, round stroke ends, characters may bounce up and down, playful and springy' },
    },
    {
        id: 'bubble-cartoon', name: '膨脹卡通', desc: '圓滾膨脹、厚描邊的卡通字',
        category: 'cute', tier: 'stable', langs: ALL, flat: true, plate: 'white', usesMotif: true,
        skeleton: { zh: '圓滾膨脹的卡通手寫骨架', en: 'a puffy, inflated cartoon lettering skeleton' },
        strokeMods: { zh: '筆畫像氣球一樣鼓起、末端圓胖，外圍一圈粗描邊，字邊點綴一兩個小意象插圖', en: 'strokes puff up like balloons with chubby ends, a thick outer outline, one or two tiny motif doodles beside the letters' },
    },
    // ── 3D 材質（非平面）──
    {
        id: 'jelly-3d', name: '3D 果凍玻璃', desc: '半透明果凍質感立體字（不適合轉向量）',
        category: 'material3d', tier: 'stable', langs: ALL, flat: false, plate: 'black',
        skeleton: { zh: '圓潤飽滿的膨脹骨架', en: 'a full, rounded, inflated skeleton' },
        strokeMods: { zh: '筆畫本身是立體雕塑造型，而不是平面字貼材質', en: 'the strokes themselves are sculpted 3D forms, not flat text with a texture applied' },
        effects: { zh: '正面為半透明果凍玻璃材質，內部有柔和折射與氣泡，邊緣有細亮高光，適度立體擠出與倒角，柔和附著光影，表面平滑無雜點', en: 'translucent jelly-glass material with soft internal refraction and tiny bubbles, thin bright rim highlights, moderate extrusion and bevel, soft contact lighting, perfectly smooth surface without noise' },
    },
    {
        id: 'inflated-3d', name: '3D 充氣', desc: '亮面充氣塑膠字（不適合轉向量）',
        category: 'material3d', tier: 'stable', langs: ALL, flat: false, plate: 'white',
        skeleton: { zh: '粗圓的膨脹骨架', en: 'a bold, rounded inflated skeleton' },
        strokeMods: { zh: '筆畫像充氣塑膠一樣鼓起，接縫處自然內凹', en: 'strokes puff up like inflatable plastic, seams naturally pinched inward' },
        effects: { zh: '亮面塑膠質感，柔和漸層與大片光澤高光，輕微陰影，乾淨無雜點', en: 'glossy plastic finish, soft gradient shading and large specular highlights, subtle shadow, clean and noise-free' },
    },
    {
        id: 'neon-glow', name: '霓虹燈管', desc: '單線燈管發光字，黑底最適合',
        category: 'material3d', tier: 'stable', langs: ALL, flat: false, plate: 'black',
        skeleton: { zh: '等寬單線燈管骨架，轉角圓順', en: 'an even monoline neon-tube skeleton with smooth rounded turns' },
        strokeMods: { zh: '每一筆都是一根連續的燈管，燈管之間保留斷點，像真的霓虹招牌', en: 'each stroke is one continuous tube with small breaks between tubes, like a real neon sign' },
        effects: { zh: '燈管發出明亮的色光，外圍有柔和光暈，光暈只在字的周圍，不擴散到整個畫面', en: 'tubes glow brightly with a soft halo that stays close to the letters and does not wash over the whole image' },
    },
    // ── 賽博機甲 ──
    {
        id: 'mecha-sharp', name: '機甲尖銳', desc: '大塊幾何＋白色切口＋三角收筆',
        category: 'cyber', tier: 'stable', langs: ALL, flat: true, plate: 'white',
        skeleton: { zh: '大塊黑色幾何結構的尖銳骨架', en: 'a sharp skeleton made of large solid geometric blocks' },
        strokeMods: { zh: '筆畫內部用白色負空間切割出細長切口，加入向右延伸的超長橫筆、銳利三角收筆、斜向連接與局部懸挑結構，冷峻精準有未來感', en: 'thin white negative-space slits cut inside the strokes, an extra-long horizontal extending to the right, sharp triangular terminals, diagonal connectors and cantilevered parts — cold, precise and futuristic' },
    },
    {
        id: 'circuit', name: '電路線路', desc: '筆畫延伸成電路走線與節點',
        category: 'cyber', tier: 'stable', langs: ALL, flat: true, plate: 'black',
        skeleton: { zh: '等寬直角的線性骨架', en: 'an even, right-angled linear skeleton' },
        strokeMods: { zh: '筆畫只走水平、垂直與 45 度，末端變成小圓形節點，少數筆畫延伸出去成為電路走線', en: 'strokes run only horizontal, vertical or at 45 degrees, ends become small round nodes, a few strokes extend outward as circuit traces' },
    },
    // ── 復古 ──
    {
        id: 'showa-retro', name: '昭和復古', desc: '橫畫拉長、圓潤捲角的懷舊招牌字',
        category: 'retro', tier: 'experimental', langs: CJK, flat: true, plate: 'white',
        skeleton: { zh: '昭和時期招牌風格的粗圓骨架，字形略扁', en: 'a Showa-era signboard style bold rounded skeleton, slightly wide' },
        strokeMods: { zh: '橫畫向外拉長延伸，部分筆畫末端捲成小圓圈，豎筆略帶弧度，有懷舊喫茶店招牌的味道', en: 'horizontals stretch outward, some stroke ends curl into small loops, verticals slightly curved, like a nostalgic Japanese kissaten sign' },
    },
    {
        id: 'art-deco', name: '裝飾藝術', desc: '高瘦、平行線裝飾的 Art Deco 風',
        category: 'retro', tier: 'stable', langs: ALL, flat: true, plate: 'white',
        skeleton: { zh: '高瘦挺拔的幾何骨架，對稱感強', en: 'a tall, slender, strongly symmetrical geometric skeleton' },
        strokeMods: { zh: '粗筆畫內加入兩到三條平行細線裝飾，轉角使用階梯狀與扇形元素，典雅復古', en: 'two or three parallel pinstripes decorate the thick strokes, stepped and fan-shaped details at corners, elegant and vintage' },
    },
    // ── 電商促銷 ──
    {
        id: 'promo-italic', name: '促銷斜體', desc: '超粗斜體＋速度線，大促標題',
        category: 'promo', tier: 'stable', langs: ALL, flat: true, plate: 'white',
        skeleton: { zh: '超粗壓縮黑體骨架，整體向右傾斜，重心偏低', en: 'an ultra-bold condensed gothic skeleton slanted to the right with a low centre of gravity' },
        strokeMods: { zh: '筆畫厚重飽滿，部分橫畫末端拉成速度線，轉角略帶圓角，強烈衝擊感', en: 'heavy, full strokes, some horizontal ends stretch into speed lines, slightly rounded corners, strong impact' },
    },
    {
        id: 'sticker-outline', name: '貼紙厚描邊', desc: '雙層描邊、貼紙感的吸睛標題',
        category: 'promo', tier: 'stable', langs: ALL, flat: true, plate: 'white',
        skeleton: { zh: '粗壯圓角黑體骨架', en: 'a bold rounded gothic skeleton' },
        strokeMods: { zh: '字外圍有兩層平面描邊（內層主色、外層白色），像貼紙一樣，描邊寬度一致、轉角圓順', en: 'two flat outlines around the letters (inner in the main colour, outer in white) like a sticker, even outline width, smooth corners' },
    },
];

export const TYPOGRAPHY_STYLE_MAP = new Map(TYPOGRAPHY_STYLES.map(s => [s.id, s]));
export const DEFAULT_BOARD_FILL = ['motif-swap', 'negative-cut', 'mincho-dot', 'geo-monoline', 'rounded-pop', 'inline'];
