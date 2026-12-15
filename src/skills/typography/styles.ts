// 標準字設計：造字規則與外觀分開，讓編譯器優先描述字形。
import type { TypographyLang } from './glyphLock';

export type TypographyCategory =
    | 'brand' | 'geometric' | 'serif' | 'calligraphy' | 'handwriting'
    | 'cute' | 'material3d' | 'cyber' | 'retro' | 'promo';

export const TYPOGRAPHY_CATEGORIES: Array<{ id: TypographyCategory; label: string }> = [
    { id: 'brand', label: '品牌極簡' },
    { id: 'geometric', label: '幾何・創意結構' },
    { id: 'serif', label: '宋明朝・新中式' },
    { id: 'calligraphy', label: '書法水墨' },
    { id: 'handwriting', label: '手寫・簽名' },
    { id: 'cute', label: '圓潤可愛' },
    { id: 'material3d', label: '3D・材質特效' },
    { id: 'cyber', label: '潮流・賽博・塗鴉' },
    { id: 'retro', label: '復古懷舊' },
    { id: 'promo', label: '電商促銷' },
];

/** 通用風格的範例圖（scripts 生成後放在 public/typography/thumbs/generic/） */
export type SampleVersion = 'A' | 'B';
export const genericThumbUrl = (id: string, version: SampleVersion = 'A') =>
    `/typography/thumbs/${version === 'B' ? 'generic-b' : 'generic'}/${id}.webp`;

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
    sampleText?: string;        // 縮圖範例，不帶進正式生成
    construction: Localized;    // 重組筆畫、部件、字間連結與留白
    finish?: Localized;         // 表面、描邊與材質
    flat: boolean;              // 純平面、適合轉向量
    plate: 'black' | 'white';   // 模型不支援原生透明時，先畫在哪種純色底上再反混合
    usesMotif?: boolean;        // 會把「意象」替換進筆畫
    referenceThumb?: string;    // 可供造字參考的縮圖
    classicSource?: string;     // 風格庫原始提示詞（已清理），給「指定一款」原句沿用
    dna?: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H';
}

const ALL: TypographyLang[] = ['zh-Hant', 'ja', 'en'];
const CJK: TypographyLang[] = ['zh-Hant', 'ja'];

export const TYPOGRAPHY_STYLES: (TypographyStyle & { sampleText: string })[] = [
    // ── 品牌極簡 ──
    {
        id: 'minimal-sans', name: '極簡無襯線', desc: '橫畫隔空相接，開口沿同一條軸線對齊',
        sampleText: '白晝',
        category: 'brand', tier: 'stable', langs: ALL, flat: true, plate: 'white',
        construction: {
            zh: '用等寬細線畫出舒展的無襯線字標。橫畫平直，豎畫修長，點壓成短橫，撇捺各取一條斜線，鉤縮成短折。保留封閉部件的完整外框與內橫，密集部件稍往上收。讓兩字相鄰的橫畫隔空呼應，只在伸出字框的末端留一個筆寬的斷口。',
            en: 'Open the upper right corner of enclosures. Suspend short bars between long fine stems. Flatten dots into dashes, straighten diagonals and reduce hooks to elbows. Lift dense crossbars to expose a tall lower counter. Extend neighbouring middle bars towards each other, stopping one stroke width apart on a common axis.',
        },
    },
    {
        id: 'cut-corner', name: '切角粗黑', desc: '斜切粗筆，兩字凹凸咬合成燕尾榫',
        sampleText: '鋒面',
        category: 'brand', tier: 'stable', langs: ALL, flat: true, plate: 'white',
        construction: {
            zh: '橫畫削去右上角，粗豎削去左下角，轉折內外都切成四十五度。點改成菱塊，撇捺改成寬斜板，鉤反折成三角。把密集部件壓成一組平行槽，前字橫端凸出的楔形嵌入後字豎側的凹口，接縫等寬。',
            en: 'Chamfer the upper right of bars and lower left of heavy stems at 45 degrees, inside and outside every corner. Build dots as diamonds, diagonals as slabs and hooks as folded triangles. Compress dense components into parallel slots. Dovetail a projecting crossbar into a matching notch in the next stem with an even hairline gap.',
        },
    },
    {
        id: 'block-unit', name: '方塊字塊', desc: '相鄰字共用豎牆，字內留白連成窄巷',
        sampleText: '合而為一',
        category: 'brand', tier: 'experimental', langs: CJK, flat: true, plate: 'white',
        construction: {
            zh: '把整組字當成一整塊去雕。橫畫分層鋪滿、相鄰兩字只留一道共用豎牆。點做方榫，撇捺折成直角階差，鉤向內折回。把口框縮成窄窗，內部挖出等寬的連續空隙，外緣由筆畫本身拼齊。',
            en: 'Carve one dense rectangular mass. Stack full horizontal slabs and give adjacent characters a single shared vertical wall. Square dots become pegs, diagonals become right-angle offsets, hooks fold inward. Compress box components into slit windows. Cut equal-width channels through the mass and align outer strokes to form its perimeter.',
        },
    },
    // ── 幾何重構 ──
    {
        id: 'geo-monoline', name: '幾何單線', desc: '直線與半圓相切，字間共用一段圓弧',
        sampleText: '日月軌道',
        category: 'geometric', tier: 'stable', langs: ALL, flat: true, plate: 'white',
        construction: {
            zh: '只用等寬直線與同半徑圓弧。橫豎相切轉彎，點縮成實圓，撇捺分拆為相向的半圓，鉤繞四分之一圈。將方框拉成兩端半圓的長孔，讓前字右弧兼作後字左弧，切點旁留一道窄口。',
            en: 'Construct with monolines tangent to circles of one radius. Turn horizontal bars into stems along arcs. Make dots discs, diagonals opposing semicircles and hooks quarter turns. Stretch boxes into capsule counters. A single arc serves both the right of one glyph and the left of the next. Break the line beside the tangent point.',
        },
    },
    {
        id: 'motif-swap', name: '意象筆畫替換', desc: '把點與部首化成意象，讓圖形接續筆路',
        sampleText: '山茶花',
        category: 'geometric', tier: 'stable', langs: CJK, flat: true, plate: 'white', usesMotif: true,
        construction: {
            zh: '從文案提取一個意象，用它的輪廓取代一個點和一組短筆。橫畫循輪廓起伏，豎畫穿入輪廓，撇捺兩側展開，鉤順弧回折。簡化重複部首，讓同一段曲線跨入下一字，輪廓內留出原筆畫的空隙，字外不另加圖。',
            en: 'Choose a single shape from the subject. Replace one dot and one compact component with its silhouette. Curve bars along its edge, run a stem into it, fan the diagonals and curl hooks back around it. Simplify repeated radicals. Let this contour flow into the next glyph and retain the original gaps inside it. Keep all imagery inside the lettering.',
        },
    },
    {
        id: 'negative-cut', name: '斷筆負空間', desc: '用貫穿字縫的斜切口刻出另一道筆畫',
        sampleText: '光隙',
        category: 'geometric', tier: 'stable', langs: ALL, flat: true, plate: 'white', usesMotif: true,
        construction: {
            zh: '將橫豎拓寬為厚板，轉折連成實塊，點化為斜楔，撇捺只保留外側輪廓，鉤削成缺口。相鄰部件併成同一塊，在兩字之間挖出連續斜縫，讓底色本身讀成貫穿兩字的一撇，中宮留通道。',
            en: 'Fuse broad horizontal and vertical slabs at solid corners. Wedge the dots, keep only outer contours of diagonals and cut hooks as notches. Merge neighbouring components into one mass. Carve a continuous diagonal slot across the join so the exposed background itself reads as a falling stroke shared by two characters. Open the inner counters into this slot.',
        },
    },
    {
        id: 'inline', name: '內線字', desc: '雙軌轉彎，內側細縫穿過相鄰兩字',
        sampleText: '環線',
        category: 'geometric', tier: 'stable', langs: ALL, flat: true, plate: 'white',
        construction: {
            zh: '把橫豎拆成兩條平行粗軌，轉角用同心弧，點縮成小環，撇捺在交叉處一上一下，鉤繞回另一軌。把相鄰口框合成一段迴路，中央等寬細縫從前字末筆穿到後字首筆，在交會處只斷內軌。',
            en: 'Split bars and stems into parallel tracks around a narrow open channel. Use concentric bends, ring dots, over-under diagonals and hooks returning on the opposite track. Merge neighbouring boxes into a circuit. Run the channel from one terminal into the next initial stroke. Interrupt only the inner track at crossings.',
        },
    },
    {
        id: 'pixel-grid', name: '像素格', desc: '點縮成單格，階梯撇捺共用一排像素',
        sampleText: '像素冒險',
        // 對照實驗中，帶圖保留了階梯斜筆與跨字共用的像素列。
        referenceThumb: genericThumbUrl('pixel-grid'),
        category: 'geometric', tier: 'stable', langs: ALL, flat: true, plate: 'black',
        construction: {
            zh: '用約七乘七的粗格逐格造字。橫豎拼成整列方塊，折角不倒圓，點只佔一格，撇捺走四十五度階梯，鉤回折一格。口框壓到最小，複雜部件縮成幾組方塊。兩字共用一整排像素作橫畫，在交接處刻意挖空一兩格。',
            en: 'Build each glyph cell by cell on a coarse grid of roughly 7 by 7. Bars and stems are rows of squares with hard corners, dots one cell, diagonals 45-degree stair steps, hooks one cell back. Minimise boxes and reduce dense components to clusters. Share an entire horizontal pixel row between two characters. Punch one or two cells out at their junction.',
        },
        finish: { zh: '金黃單色。', en: 'Solid golden yellow.' },
    },
    // ── 宋明朝 ──
    {
        id: 'mincho-dot', name: '明朝重構', desc: '細橫與厚豎交錯，弧形長捺托住鄰字',
        sampleText: '花樣年華',
        category: 'serif', tier: 'stable', langs: CJK, flat: true, plate: 'white',
        construction: {
            zh: '以電影片名美術字重新設計明朝體。橫畫如弦，豎筆飽滿，內側轉折收成細腰，外側帶銳角。將點化為短斜筆，只在一處鉤尾收成圓珠。壓低一組上部偏旁，撇捺一短一長，最長的一捺如絲帶向外舒展，從下一字下方輕輕托起。兩字曲線之間留出月牙形空隙，字面緊密、重心安定。',
            en: 'Draw a cinematic high-contrast Mincho title. Taut fine bars meet broad sculpted stems with pinched inner joins and sharp outer edges. Tilt dots like short pen strokes. Reserve a single pearl terminal for one hook. Lower one crown radical. Pair a short falling stroke with a long tapered ribbon sweep cradling the next character from below. Preserve a crescent of open space between the curves. Keep a compact, balanced silhouette.',
        },
        finish: { zh: '深酒紅單色。', en: 'Deep burgundy ink.' },
    },
    {
        id: 'hairline-song', name: '極細宋體', desc: '高瘦字身配細三角收筆，長弧穿入字間留白',
        sampleText: '山川之間',
        category: 'serif', tier: 'stable', langs: CJK, flat: true, plate: 'black',
        construction: {
            zh: '以詩集書名的節奏造字，字身修長，內部舒展。橫筆纖細平直，末端挑出小三角，細豎略粗於橫畫，點凝成梭形。轉折俐落，鉤細尖上揚。疏筆字收窄、密筆字略放寬，始終保留完整的框與內橫。撇捺順勢拉出一條極細且平緩的長弧，跨入相鄰字的下方留白，整組只延伸這一筆。',
            en: 'Design tall, delicate Song lettering for a poetry collection. Use hairline bars tipped with minute triangular serifs, slightly stronger slender stems, spindle dots, precise corners and needle-like ascending hooks. Condense sparse forms and give dense components more width, preserving closed counters and their inner strokes intact. Draw a single shallow, tapering arc from a falling stroke into the open space beneath a neighbour. Keep every other terminal short and restrained.',
        },
        finish: { zh: '溫潤象牙白單色。', en: 'Warm ivory ink.' },
    },
    {
        id: 'neo-chinese', name: '新中式印章', desc: '方折篆線迴繞，共用邊界圍出迷宮',
        sampleText: '山水印',
        category: 'serif', tier: 'stable', langs: CJK, flat: true, plate: 'white',
        construction: {
            zh: '將橫豎排成等寬篆線，所有彎折改為直角迴繞，點做短豎，撇捺折成相向的階梯，鉤迴轉兩次。將重複部件套疊成回字結構，相鄰字共用一道邊，留下貫通內外的等寬空道，外形由文字自然圍合。',
            en: 'Wind horizontal and vertical bands into a rectilinear seal. Use short stems for dots, opposing staircases for diagonals and double turns for hooks. Nest repeated components concentrically. Give neighbours one common boundary. Cut a uniform maze-like passage from centre to edge. Let the strokes form the perimeter themselves.',
        },
        finish: { zh: '朱紅平塗。', en: 'Flat vermilion.' },
    },
    // ── 書法 ──
    {
        id: 'brush-run', name: '行草毛筆', desc: '逆鋒壓入，撇捺提成跨字牽絲',
        sampleText: '山海經',
        category: 'calligraphy', tier: 'stable', langs: CJK, flat: false, plate: 'black',
        construction: {
            zh: '逆鋒頓入，橫畫側掃，豎畫下壓後突然提起。點接成兩次短頓，撇捺一收一放，轉折絞鋒，鉤甩出牽絲接下一字。把密集偏旁縮成一節連寫，主筆向外撐開，留一大塊不對稱空白。',
            en: 'Reverse the brush on entry. Sweep bars sideways, press stems down and lift abruptly. Pair dots as two pulses. Contract one diagonal and release the other. Twist at bends and whip a fine hook into the next initial stroke. Condense dense radicals into one running gesture and thrust the main stroke out around a large asymmetric void.',
        },
        finish: { zh: '僅筆腹帶枯墨飛白。', en: 'Dry brush streaks confined to the stroke interiors.' },
    },
    {
        id: 'brush-modern', name: '現代筆刷', desc: '斜掃寬橫，收筆像撕開的長鋒',
        sampleText: '破浪',
        category: 'calligraphy', tier: 'stable', langs: ALL, flat: false, plate: 'white',
        construction: {
            zh: '以扁刷斜向右上掃出寬橫，豎筆短促下砍。點化成刷角壓痕，撇捺拉出急尖拖尾，折處錯開半筆，鉤向上反彈。重疊部件併成一束，留出三角形裂口。讓最長的捺托住下一字的底部。',
            en: 'Drive a flat brush uphill for broad bars, then chop down for short stems. Stamp dots with the brush corner. Whip diagonals to split tips, offset elbows by half a stroke and rebound hooks upward. Combine overlapping parts into a bundle cut by triangular gaps. Carry the longest sweep beneath the next glyph.',
        },
        finish: { zh: '筆緣局部留刷痕。', en: 'Sparse bristle traces on the edges.' },
    },
    // ── 手寫 ──
    {
        id: 'signature', name: '簽名連筆', desc: '末筆回繞接起筆，字腹留出長環',
        sampleText: '林之夏',
        category: 'handwriting', tier: 'experimental', langs: ALL, flat: true, plate: 'white',
        construction: {
            zh: '從高挑的首豎起筆，橫畫順勢寫成細牽線，點以短頓帶過。撇捺交錯成狹長的環，折角轉腕不停，鉤回繞成下一字的起筆。連續小部件縮成起伏曲線，放大首尾，讓字腹的環透出底色。',
            en: 'Begin with a tall upstroke. Pull bars into fine threads and register dots as brief pauses. Cross the diagonals into elongated loops, roll through corners and return each hook into the next initial. Reduce small repeated components to ripples. Enlarge first and last gestures and keep the central loops open like a fast personal signature.',
        },
    },
    {
        id: 'marker-hand', name: '手寫麥克筆', desc: '短橫有高低，歪斜口框露出一角',
        sampleText: '放學見',
        category: 'handwriting', tier: 'stable', langs: ALL, flat: true, plate: 'white',
        construction: {
            zh: '圓頭筆畫出高低不同的短橫，豎筆故意外八。點用筆尖頓成扁豆形，撇捺一短一長，鉤往內彈，轉折圓鈍。把口框壓成歪四邊形，右下角不封口。前字伸出的橫畫鑽入後字抬起的部首下方。',
            en: 'Draw uneven short bars with a broad round marker. Splay stems outward and press dots into ovals. Pair short and long diagonals, spring hooks inward and soften elbows. Squash boxes into skew quadrilaterals open at the lower right. Slip one long crossbar below the lifted radical of the next character.',
        },
    },
    // ── 圓潤可愛 ──
    {
        id: 'rounded-pop', name: '圓體普普', desc: '上下錯位咬合，胖弧捲圈接進下一字',
        sampleText: '軟糖派對',
        category: 'cute', tier: 'stable', langs: ALL, flat: true, plate: 'white',
        construction: {
            zh: '把整組字揉成一團，讓上方凸出的筆畫嵌進下方凹口。橫畫鼓成厚拱，豎畫腰細腳胖，點壓成短胖彎豆，撇捺像兩瓣向外撐。轉折一律大圓彎，鉤向內捲一整圈，中央挖出清楚圓孔。把口框揉成橢圓，上一字的捲尾不停筆接入下一字，大小交錯。',
            en: 'Pack the word into a bouncy cluster. Nest bulges into recesses above and below. Bow chunky bars upward, pinch stems at the waist and swell their feet. Bend dots into fat beans and spread diagonals like paired lobes. Roll broad bends into full inward spirals with open round holes. Squash boxes into ovals. Carry a spiral tail straight into the next character in one unbroken gesture. Alternate large and small forms.',
        },
        finish: { zh: '深藍單色。', en: 'Solid deep blue.' },
    },
    {
        id: 'bubble-cartoon', name: '膨脹卡通', desc: '筆端膨成圓瓣，字縫擠出月牙缺口',
        sampleText: '泡泡星球',
        category: 'cute', tier: 'stable', langs: ALL, flat: true, plate: 'white', usesMotif: true,
        construction: {
            zh: '把橫豎吹成兩端肥大的短囊，轉折處向外鼓。點作圓球，撇捺做梨形，鉤往內摺成軟瓣。把小口框縮為橢圓孔，相鄰兩字像泡泡互擠，共用一條彎曲的接面，接面兩端各留一道月牙空隙。',
            en: 'Inflate bars and stems into short capsules swollen at both ends. Bulge the bends. Make dots balls, diagonals pear shapes and hooks folded lobes. Reduce small boxes to oval holes. Press two neighbouring forms together like bubbles sharing a curved side and pinch crescent gaps at both ends of the join.',
        },
        finish: { zh: '單層粗描邊。', en: 'One heavy outline.' },
    },
    // ── 3D 材質（非平面）──
    {
        id: 'jelly-3d', name: '3D 果凍玻璃', desc: '圓柱交融，鉤向內凹成水滴孔',
        sampleText: '水晶糖',
        category: 'material3d', tier: 'stable', langs: ALL, flat: false, plate: 'black',
        construction: {
            zh: '將橫畫塑成扁圓柱，豎畫沉成下寬的水柱。點收成水珠，撇捺拉成水滴，轉角自然融接，鉤向內彎圍出水滴孔。把細碎部件匯成短枝，讓相鄰字在腰部相接，接點上下各留弧形凹槽。',
            en: 'Sculpt bars as flattened cylinders and stems as bottom-heavy columns. Bead the dots, draw diagonals into drops, melt corners together and curl hooks around teardrop holes. Gather small components into short branches. Fuse neighbours at the waist with curved hollows above and below the bridge.',
        },
        finish: { zh: '半透明立體果凍玻璃，內部柔和折射，圓邊細亮高光。', en: 'Translucent 3D jelly glass with soft refraction and fine bright bevels.' },
    },
    {
        id: 'inflated-3d', name: '3D 充氣', desc: '寬窄氣囊交疊，折處收腰再鼓起',
        sampleText: '歡樂氣球',
        category: 'material3d', tier: 'stable', langs: ALL, flat: false, plate: 'white',
        construction: {
            zh: '把橫畫分成短氣囊，豎畫拉成長氣囊，轉折處束緊再鼓起。點做小球，撇捺扭成彎錐，鉤翻回壓在主幹上。把重複短筆併成波浪狀一節，前字擠入後字的凹處，接縫內陷，字腹保留通孔。',
            en: 'Build short horizontal chambers and long vertical ones. Cinch each bend before it swells again. Round dots into balls, twist diagonals into curved cones and fold hooks over the stem. Group repeated marks into one scalloped segment. Wedge one letter into its neighbour with pinched seams and clear through-holes.',
        },
        finish: { zh: '立體亮面充氣塑膠，柔和漸層與寬幅高光。', en: 'Glossy inflated 3D vinyl with soft gradients and broad highlights.' },
    },
    {
        id: 'neon-glow', name: '霓虹燈管', desc: '彎管跨字串接，交叉處錯開斷口',
        sampleText: '深夜食堂',
        category: 'material3d', tier: 'stable', langs: ALL, flat: false, plate: 'black',
        construction: {
            zh: '一條燈管沿橫畫繞入豎畫，轉角留足彎折半徑。點折成短弧，撇捺各走一道長彎，鉤迴繞成窄髮夾。重複橫畫改成來回蛇行，上一字管尾延伸成下一字的起點。交叉處只斷下層管，留等寬暗縫。',
            en: 'Bend a tube from bar to stem with generous radii. Curve dots into short arcs, diagonals into long bows and hooks into narrow hairpins. Route stacked bars as a single serpentine path. Run the tube end into the next initial. At crossings interrupt only the lower tube with an even dark air gap.',
        },
        finish: { zh: '明亮霓虹玻璃管，柔光緊貼管壁。', en: 'Luminous neon glass with a soft halo close to the tube.' },
    },
    // ── 賽博機甲 ──
    {
        id: 'mecha-sharp', name: '機甲尖銳', desc: '懸挑長橫插入鄰字，轉角錯開露出狹縫',
        sampleText: '鋼翼',
        category: 'cyber', tier: 'stable', langs: ALL, flat: true, plate: 'white',
        construction: {
            zh: '將橫畫拉成前端尖銳的懸臂，豎畫切成兩段錯位的甲片。點化成三角，撇捺展成折翼，鉤反切成倒齒，折角削尖。將密集部件組成斜向疊片，讓前字長橫穿入後字的槽口，上下露出狹長斜縫。',
            en: 'Cantilever a pointed bar far beyond its stem. Split stems into offset plates. Cut dots as triangles, fold diagonals into wings, reverse hooks into teeth and sharpen the bends. Stack dense components as slanted plates. Insert the overhanging bar into the next slot, leaving thin slits on both sides.',
        },
    },
    {
        id: 'circuit', name: '電路線路', desc: '折線繞過交點，筆端接成中空節點',
        sampleText: '電流迴路',
        category: 'cyber', tier: 'stable', langs: ALL, flat: true, plate: 'black',
        construction: {
            zh: '以直角橫豎布線，轉角提前一格斜折，點挖成環形接點。撇捺只走四十五度，鉤折回平行支線。密集部件改為平行走線，交會處繞開一格，從前字末端引出兩股線匯入後字同一個空心節點。',
            en: 'Route orthogonal bars and stems with one diagonal step before each bend. Use hollow terminals as dots, 45-degree diagonals and parallel return hooks. Rebuild dense components as parallel traces. Detour around crossings by one unit. Feed two traces from one terminal into a single open node on the next glyph.',
        },
        finish: { zh: '亮青單色。', en: 'Bright cyan.' },
    },
    // ── 復古 ──
    {
        id: 'showa-retro', name: '昭和復古', desc: '寬橫兩端上翹，捲尾兜住下一字',
        sampleText: '喫茶時光',
        category: 'retro', tier: 'experimental', langs: CJK, flat: true, plate: 'white',
        construction: {
            zh: '把字面壓扁，橫畫兩端翹起，豎畫向內弓。點做橢圓，撇捺末端展寬，鉤翻成向外的渦卷，轉角內方外圓。將上下部件壓成窄腰，讓前字捲尾兜住後字底腳，兩者之間留一彎細縫。',
            en: 'Squat the forms like hand-painted Showa shop lettering. Upturn both ends of broad bars and bow stems inward. Use oval dots, flared diagonals, outward spiral hooks and bends square inside but round outside. Pinch stacked parts together at the waist. Cradle the next foot in a curled terminal with a slender curved gap.',
        },
        finish: { zh: '磚紅平塗。', en: 'Flat brick red.' },
    },
    {
        id: 'art-deco', name: '裝飾藝術', desc: '三層階梯折角，雙豎夾出拱門',
        sampleText: '銀河舞廳',
        category: 'retro', tier: 'stable', langs: ALL, flat: true, plate: 'white',
        construction: {
            zh: '拉高字身，細橫集中在上緣，粗豎一分為二。點做窄菱形，撇捺對稱展開，鉤折成三層階梯，轉折沿同心弧上升。方框改成高拱門，相鄰字共用一根雙線立柱，柱間等寬鏤空。',
            en: 'Stretch the glyphs tall. Raise fine bars and split broad stems in two. Use narrow diamond dots, mirrored diagonals, three-step hooks and rising concentric bends. Rebuild box components as high archways. Let adjacent arches share one twin pillar with an even open slot between its uprights.',
        },
    },
    // ── 電商促銷 ──
    {
        id: 'promo-italic', name: '促銷斜體', desc: '楔形豎筆前傾，共用粗橫直衝箭形收筆',
        sampleText: '年終大促',
        category: 'promo', tier: 'stable', langs: ALL, flat: true, plate: 'white',
        construction: {
            zh: '整組右傾十二度。粗橫連成一條跨字共用的速度帶，豎畫上寬下窄。點切成短斜塊，撇捺拉成直尖刺，鉤折成銳角，所有轉角與端點同向斜切。縮短內部橫畫，保留傾斜透氣孔，最後一字末筆往右衝出箭頭。',
            en: 'Lean the forms twelve degrees forward. Fuse heavy bars into one shared horizontal speed band. Wedge stems wide at the top. Shear dots into short slabs, pull diagonals into spikes, snap hooks to acute angles and bevel bends and ends in the same direction. Shorten inner bars around slanted vents. Shoot the final stroke out to the right as an arrowhead.',
        },
        finish: { zh: '朱紅單色。', en: 'Solid scarlet.' },
    },
    {
        id: 'sticker-outline', name: '貼紙厚描邊', desc: '短橫翹起，字腳交疊成連續波浪',
        sampleText: '限時開搶',
        category: 'promo', tier: 'stable', langs: ALL, flat: true, plate: 'white',
        construction: {
            zh: '橫畫短而上翹，豎畫下端向外翻，點壓成胖三角，撇捺放大成不對稱圓腳。鉤繞成小耳，轉折處內凹。將上方部件縮小錯落堆疊，讓前後兩字的圓腳相扣成一條起伏的底邊，接點上方留小缺口。',
            en: 'Kick short bars upward, flare stem bases and press dots into plump triangles. Enlarge diagonals into uneven round feet. Loop hooks into ears and pinch the bends. Shrink and stagger upper components. Interlock neighbouring feet into one scalloped lower edge with a notch above each join.',
        },
        finish: { zh: '緊貼外輪廓的雙層對比描邊。', en: 'Two contrasting outlines hugging the silhouette.' },
    },
];

export const TYPOGRAPHY_STYLE_MAP = new Map(TYPOGRAPHY_STYLES.map(s => [s.id, s]));
export const DEFAULT_BOARD_FILL = ['motif-swap', 'negative-cut', 'mincho-dot', 'geo-monoline', 'rounded-pop', 'inline'];
