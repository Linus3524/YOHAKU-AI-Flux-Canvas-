// 標準字「套用外觀」：字形定案後，只換表面的顏色、材質與立體效果。
// 寫法參考即夢字體模板的材質字：先鎖字形骨架，再描述材質；立體時分層指定正面／描邊／厚底顏色，正視圖、背景乾淨。
import type { TypographyConfig } from './compiler';

export type FinishColor = 'solid' | 'gradient' | 'duo';
export type FinishDepth = 'flat' | 'emboss' | 'extrude';

export interface TypographyFinish {
    color: FinishColor;
    material: string; // 'none' 或 FINISH_MATERIALS 的 id
    depth: FinishDepth;
}

export const DEFAULT_FINISH: TypographyFinish = { color: 'solid', material: 'none', depth: 'flat' };

export const isDefaultFinish = (f: TypographyFinish) => f.color === 'solid' && f.material === 'none' && f.depth === 'flat';

export type MaterialGroup = 'common' | 'nature' | 'clear' | 'metal' | 'industrial' | 'light' | 'fantasy' | 'culture' | 'bio';

export const MATERIAL_GROUPS: Array<{ id: MaterialGroup; label: string }> = [
    { id: 'common', label: '常用' },
    { id: 'nature', label: '自然・岩石化石' },
    { id: 'clear', label: '透明・液體' },
    { id: 'metal', label: '金屬' },
    { id: 'industrial', label: '工業' },
    { id: 'light', label: '光影特效' },
    { id: 'fantasy', label: '奇幻' },
    { id: 'culture', label: '文化工藝' },
    { id: 'bio', label: '生物科技' },
];

interface Material {
    id: string;
    group: MaterialGroup;
    label: string;
    zh: string;
    en: string;
    /** 材質本身決定顏色（例如燙金、大理石），主色只當基調 */
    ownColor?: boolean;
}

// 這幾類多半有自己的天然色：主色只當基調
const OWN_COLOR_GROUPS: MaterialGroup[] = ['nature', 'metal', 'industrial', 'culture'];
const m = (group: MaterialGroup, id: string, label: string, zh: string, en: string, ownColor?: boolean): Material =>
    ({ id, group, label, zh, en, ownColor: ownColor ?? OWN_COLOR_GROUPS.includes(group) });

// 常用 12 種＋即夢字體模板「標題規範」材質表（已轉繁體、去掉算圖術語與重複項）
export const FINISH_MATERIALS: Material[] = [
    m('common', 'gold-foil', '燙金', '燙金箔質感：細緻的金屬顆粒與柔和反光，邊緣銳利乾淨', 'hot-stamped gold foil: fine metallic grain, soft sheen, crisp clean edges', true),
    m('common', 'metal', '金屬', '拋光金屬：光滑曲面上有流動的高光與反射，像液態金屬', 'polished metal: smooth surfaces with flowing highlights and reflections, like liquid metal', false),
    m('common', 'glass', '玻璃', '玻璃：半透明、晶瑩剔透，稜角處有折射光與邊緣高光', 'glass: translucent and crystal clear, refracted light and bright edge highlights on the bevels'),
    m('common', 'jade', '玉石', '玉石／瑪瑙：溫潤半透光，帶細緻天然紋理與柔和油潤光澤', 'jade / agate: warm translucent stone with fine natural veining and a soft waxy sheen'),
    m('common', 'ice', '冰', '冰塊：由主色到透明的漸變，表面有冰裂紋與霜白高光', 'ice: fading from the main colour to clear, with crackle lines and frosty white highlights'),
    m('common', 'jelly', '果凍', '果凍：Q 彈半透明，內部有細小氣泡，表面有圓潤高光', 'jelly: bouncy and translucent, tiny bubbles inside, round glossy highlights'),
    m('common', 'paper', '剪紙', '剪紙：紙張裁切後疊層，看得到紙纖維紋理與層間細薄陰影', 'cut paper: layered paper cut-outs with visible paper fibre and thin shadows between layers'),
    m('common', 'clay', '陶土', '陶土：手作捏塑質感，邊緣略不規則，有燒製後的深淺變化', 'clay: hand-modelled pottery, slightly irregular edges, kiln-fired tonal variation'),
    m('common', 'embroidery', '刺繡', '刺繡：用絲線或金銀線繡出筆畫，針腳方向沿著筆路，帶織物紋理', 'embroidery: strokes stitched in silk or metallic thread, stitches following the stroke direction, fabric texture'),
    m('common', 'yarn', '毛線', '毛線：柔軟粗毛線沿筆路纏繞編織而成', 'yarn: soft chunky yarn wound and knitted along each stroke'),
    m('common', 'paint', '厚塗顏料', '厚塗顏料：油畫或壓克力的厚重筆觸，顏料堆疊的肌理', 'thick paint: heavy oil or acrylic brush marks with impasto texture'),
    m('common', 'neon', '霓虹', '霓虹燈管：筆畫是發光的燈管，柔和光暈只貼著筆畫', 'neon: strokes become glowing tubes with a soft glow hugging the strokes only'),

    m('nature', 'cherry-burl', '櫻桃木瘤紋', '櫻桃木瘤紋：溫暖紅褐木色，漩渦狀木瘤紋理與細微凹凸', 'cherry burl wood: warm red-brown, swirling burl grain with subtle relief'),
    m('nature', 'marble', '大理石', '大理石：青灰色基底，黑色細脈紋，打磨後的柔和光澤', 'marble: blue-grey base with fine black veining and a honed soft sheen'),
    m('nature', 'lava-crack', '熔岩裂紋', '熔岩裂紋：黑色岩面裂開，裂縫透出橙紅色的光', 'lava crackle: black rock split by glowing orange-red fissures'),
    m('nature', 'sandstone', '砂岩風化', '砂岩風化：細密顆粒、低飽和沙色、風蝕孔洞與層積紋路', 'weathered sandstone: fine grain, muted sand tones, wind-eroded pits and layered strata'),
    m('nature', 'honey', '蜂蜜', '蜂蜜：琥珀色半透明，黏稠拉絲、溫潤反光', 'honey: amber translucent, sticky drips and strands, warm glossy highlights', false),
    m('nature', 'water-drops', '水珠附著', '水珠附著：表面布滿透明水珠，每顆水珠有折射與高光點', 'water droplets: surface covered in clear beads, each with refraction and a highlight', false),
    m('nature', 'amber', '琥珀', '琥珀：暖黃透光的樹脂，內有細小氣泡與植物碎片，不規則外皮', 'amber: warm golden translucent resin with tiny bubbles and plant flecks, rough outer skin'),
    m('nature', 'bark', '樹皮', '樹皮皸裂：深縱溝紋，縫中長著苔蘚，內外皮有色差', 'cracked tree bark: deep vertical furrows, moss in the cracks, two-tone inner and outer bark'),
    m('nature', 'weathered-rock', '風化岩石', '風化岩石：表面剝落，有礦物結晶沉積與深縫陰影', 'weathered rock: flaking surface, mineral crystal deposits and deep shadowed cracks'),
    m('nature', 'rust', '生鏽金屬', '生鏽金屬：紅褐氧化鏽斑、腐蝕孔洞、剝落的邊緣', 'rusted metal: red-brown rust patches, corrosion pits and flaking edges'),
    m('nature', 'carved-wood', '古木雕紋', '古木雕紋：年輪漩渦、蟲蛀小孔、乾裂紋理', 'aged carved wood: swirling growth rings, wormholes and dry cracks'),
    m('nature', 'moss', '青苔', '青苔覆蓋：絨面苔蘚、斑駁深淺綠、略帶潮濕反光', 'moss-covered: velvety moss in mottled greens with a damp sheen'),
    m('nature', 'cooled-lava', '熔岩凝固', '熔岩凝固：龜裂的黑色硬殼，縫隙透出內部熾光，邊緣焦黑', 'cooled lava: cracked black crust with inner glow showing through, charred edges'),
    m('nature', 'croc-leather', '鱷魚皮革', '鱷魚皮革：凸起鱗片、壓印花紋、啞光表面', 'crocodile leather: raised scales, embossed pattern, matte finish'),
    m('nature', 'honeycomb', '蜂巢', '蜂巢：六邊形孔洞、蜂蠟質感、孔內蜂蜜反光', 'honeycomb: hexagonal cells, beeswax texture, honey glinting inside'),
    m('nature', 'coral-fossil', '珊瑚化石', '珊瑚化石：多孔鈣化、細小分支紋路、海底沉積色', 'coral fossil: porous calcified texture, fine branching marks, seabed sediment colours'),
    m('nature', 'crackle-clay', '龜裂陶土', '龜裂陶土：泥坯收縮紋、陶釉開片、出土文物般的質感', 'crazed clay: shrinkage cracks, crackle glaze, an excavated-artifact feel'),
    m('nature', 'raw-jade', '翡翠原石', '翡翠原石：翠綠脈狀內含物、粗礪外皮、蠟狀光澤', 'raw jadeite: emerald veins inside, rough outer rind, waxy lustre'),
    m('nature', 'dry-leaf', '乾枯樹葉', '乾枯樹葉：葉脈凸起、邊緣捲曲、秋色漸變', 'dried leaf: raised veins, curled edges, autumn colour gradient'),
    m('nature', 'glacier', '冰川斷面', '冰川斷面：藍冰層理、密布氣泡、嵌著碎石', 'glacier cross-section: layered blue ice, dense bubbles, embedded grit'),
    m('nature', 'pumice', '火山浮石', '火山浮石：多孔海綿狀、灰黑色調、輕質碎屑', 'pumice: porous sponge-like stone, grey-black, light crumbly flakes'),
    m('nature', 'meteorite', '隕石', '隕石表面：熔殼光澤、鎳鐵結晶紋、拇指狀凹坑', 'meteorite: fusion-crust sheen, nickel-iron crystal pattern, thumbprint dimples'),
    m('nature', 'bone', '獸骨風化', '獸骨風化：骨質多孔、細裂紋、鈣化的白', 'weathered bone: porous bone, fine cracks, chalky white'),
    m('nature', 'desert-rose', '沙漠玫瑰石', '沙漠玫瑰石：片狀晶簇聚成玫瑰形，沾著沙粒', 'desert rose: bladed crystal clusters forming rosettes, dusted with sand'),
    m('nature', 'sea-sponge', '深海海綿', '深海海綿：生物孔洞、細緻的矽質骨架紋', 'deep-sea sponge: organic pores and a fine silica skeleton pattern'),
    m('nature', 'malachite', '孔雀石', '孔雀石切片：同心環紋、翠綠深淺漸變、絲絨光澤', 'malachite slice: concentric bands in graded greens, velvety lustre'),
    m('nature', 'tortoise-fossil', '龜甲化石', '龜甲化石：盾片接縫、骨板紋理、礦化變色', 'tortoise shell fossil: scute seams, bony plate texture, mineral staining'),
    m('nature', 'charcoal', '雷擊木炭', '雷擊木炭：閃電狀焦痕、多孔碳化、灰白餘燼', 'lightning-struck charcoal: forked burn marks, porous char, pale ash'),
    m('nature', 'moon-soil', '月壤', '月壤：灰色細粉、細小隕石坑、粉塵附著', 'lunar regolith: fine grey dust, tiny craters, clinging powder'),
    m('nature', 'permafrost', '極地凍土', '極地凍土：多邊形冰楔、泥炭層、凍結結晶', 'permafrost: polygonal ice wedges, peat layers, frozen crystals'),

    m('clear', 'crystal', '水晶', '水晶：稜角反光、內部折射、彩虹光暈', 'crystal: faceted reflections, internal refraction, rainbow glints'),
    m('clear', 'molten-glass', '熔融玻璃', '熔融玻璃：高溫軟化下垂的形態、流動光澤、表面釉光', 'molten glass: softened sagging forms, flowing light, glazed surface'),
    m('clear', 'ice-crystal', '冰晶', '冰晶：霜凍裂紋、冷藍透光、尖銳冰凌', 'ice crystal: frost cracks, cold blue translucence, sharp icicles'),
    m('clear', 'soap-bubble', '肥皂泡', '肥皂泡：虹彩薄膜、薄脆邊緣、流動的彩色反光', 'soap bubble: iridescent thin film, delicate rims, shifting rainbow reflections'),
    m('clear', 'water', '液態水', '液態水：流動的水體、水面折射、漣漪波紋', 'liquid water: flowing water forms, surface refraction, ripples'),
    m('clear', 'candy-wrapper', '彩色糖紙', '彩色糖紙：皺褶反光、糖果色半透明', 'candy wrapper: crinkled reflective cellophane in translucent candy colours'),
    m('clear', 'bio-gel', '生物凝膠', '生物凝膠：黏稠表面、細胞狀結構、螢光斑點', 'bio gel: viscous surface, cell-like structure, fluorescent specks'),
    m('clear', 'oil-drop', '油滴', '油滴：虹彩干涉色、圓凸變形、液體張力', 'oil droplets: iridescent interference colours, bulging round shapes, surface tension'),
    m('clear', 'jam', '果醬', '果醬：濃稠滴落、果肉顆粒、高光澤', 'jam: thick drips, fruit bits, high gloss'),
    m('clear', 'neon-acrylic', '霓虹壓克力', '霓虹壓克力：螢光透光、雷射切割的邊、磨砂霧面', 'neon acrylic: fluorescent see-through sheet, laser-cut edges, frosted face'),
    m('clear', 'jellyfish', '水母', '水母：自體發光、半透明傘膜、細絲紋理', 'jellyfish: bioluminescent, translucent bell membrane, fine tendril texture'),
    m('clear', 'liquid-oxygen', '液態氧', '液態氧：極寒白霧、淡藍沸騰的液體', 'liquid oxygen: freezing white vapour, pale blue boiling liquid'),
    m('clear', 'holo-film', '全息薄膜', '全息薄膜：隨角度變色、繞射光柵彩紋、透明基底', 'holographic film: angle-shifting colours, diffraction rainbow, clear base'),
    m('clear', 'frosted-glass', '磨砂玻璃', '磨砂玻璃：模糊的折射、柔和擴散的光', 'frosted glass: blurred refraction, soft diffused light'),
    m('clear', 'cut-crystal', '切割水晶', '切割水晶：稜鏡色散、焦散光斑', 'cut crystal: prismatic dispersion, caustic light spots'),
    m('clear', 'sea-water', '透光海水', '透光海水：淺藍漸變、波紋扭曲的光影', 'clear sea water: pale blue gradient, rippled caustic light'),
    m('clear', 'acrylic', '彩色壓克力', '彩色壓克力：硬邊高光、鮮豔純色', 'coloured acrylic: hard-edged highlights, vivid solid colour'),
    m('clear', 'frosted-plastic', '磨砂塑膠', '磨砂塑膠：低反光、柔和邊緣', 'frosted plastic: low reflection, soft edges'),

    m('metal', 'mercury', '液態水銀', '液態水銀：鏡面流動、厚重金屬反光、表面張力形成的圓珠', 'liquid mercury: flowing mirror surface, heavy metallic reflections, beading from surface tension'),
    m('metal', 'forged-steel', '鍛造鋼鐵', '鍛造鋼鐵：錘擊凹痕、淬火藍斑、碳化邊緣', 'forged steel: hammer dents, quench-blue patches, darkened edges'),
    m('metal', 'bronze', '青銅', '青銅氧化：銅綠鏽層、砂鑄肌理', 'oxidised bronze: verdigris patina, sand-cast texture'),
    m('metal', 'future-alloy', '未來合金', '未來合金：細密蜂窩紋、雷射切割面、霓虹光邊', 'futuristic alloy: fine honeycomb texture, laser-cut facets, neon edge light', false),
    m('metal', 'liquid-gold', '液態黃金', '液態黃金：熔融流動、24K 高反光、飛濺的小金珠', 'liquid gold: molten flow, 24K high reflectance, small splashed gold beads'),
    m('metal', 'mech-armor', '機甲裝甲', '機甲裝甲：鈦合金鍍層、鉚釘細節、戰損刮痕', 'mech armour: titanium plating, rivet details, battle scratches'),
    m('metal', 'anodized', '陽極鋁', '鋁板電解氧化：彩虹暈彩、細小蝕孔', 'anodised aluminium: rainbow oxide sheen, fine pitting'),
    m('metal', 'brass', '黃銅懷舊', '黃銅懷舊：手工拋光、使用磨損、溫潤包漿', 'vintage brass: hand-polished, worn from use, warm patina'),
    m('metal', 'chrome', '鍍鉻鏡面', '鍍鉻鏡面：完全反射的鏡面、清楚映出環境', 'chrome: full mirror reflection with a clear environment reflection'),
    m('metal', 'pewter', '錫器', '錫器：灰黑鈍化層、捶打肌理、啞光', 'pewter: dark grey patina, hammered texture, matte'),
    m('metal', 'tungsten', '鎢鋼', '鎢鋼刀具：磨砂刃口、金屬拉絲、冷冽工業光', 'tungsten steel: ground blade edges, brushed metal, cold industrial light'),
    m('metal', 'copper-mesh', '銅網', '銅網編織：金屬經緯線、網格透光、焊點', 'woven copper mesh: metal warp and weft, see-through grid, solder points'),
    m('metal', 'wax-seal', '火漆', '火漆封印：厚重蠟質、壓印凹陷、蠟質光澤', 'wax seal: thick sealing wax, pressed impression, waxy sheen', false),
    m('metal', 'gallium', '液態鎵', '液態鎵：銀白低溫熔融、流動浸潤的邊緣', 'liquid gallium: silvery melt, flowing wetted edges'),
    m('metal', 'ferrofluid', '磁流體', '磁流體：深黑液體被磁場拉出尖刺', 'ferrofluid: jet-black liquid pulled into magnetic spikes'),

    m('industrial', 'stainless', '不鏽鋼', '不鏽鋼鏡面：強烈環境反射、銳利高光', 'stainless steel: strong environment reflections, sharp highlights'),
    m('industrial', 'carbon-fiber', '碳纖維', '碳纖維：斜紋編織、細膩高光', 'carbon fibre: twill weave with fine highlights'),
    m('industrial', 'circuit', '電路板', '電路板蝕刻：銅線路、凸起元件、銅綠氧化', 'etched circuit board: copper traces, raised components, slight verdigris'),
    m('industrial', 'concrete', '混凝土', '混凝土：粗糙顆粒、低反光', 'raw concrete: coarse grain, low sheen'),
    m('industrial', 'rubber', '橡膠', '橡膠凸點：啞光、有彈性的凸點表面', 'rubber: matte, bouncy surface with raised dots', false),
    m('industrial', 'foil', '鋁箔', '鋁箔褶皺：皺褶處的細碎高光', 'crinkled foil: scattered highlights across the creases'),
    m('industrial', 'enamel', '琺瑯', '琺瑯釉面：光滑高光、鮮豔色塊', 'enamel: smooth glossy glaze in vivid colour blocks', false),
    m('industrial', 'rusty-sheet', '生鏽鐵皮', '生鏽鐵皮：紅褐色基底、剝落感', 'rusty sheet metal: red-brown base, flaking surface'),

    m('light', 'hologram', '全息投影', '全息投影：光譜色偏移、邊緣粒子消散、透明疊層', 'hologram: spectral colour shift, particles dissolving at the edges, transparent layers'),
    m('light', 'laser', '能量雷射', '能量雷射：白熱的光核、向外輻射的光暈', 'energy laser: white-hot core with radiating glow'),
    m('light', 'fire', '火焰', '火焰文字：分層焰色、熱浪扭曲、邊緣碳化', 'fire: layered flame colours, heat shimmer, charred edges'),
    m('light', 'nebula', '星雲', '深空星雲：宇宙塵埃雲與發光的星點填滿筆畫', 'nebula: cosmic dust clouds and glowing stars filling the strokes'),
    m('light', 'glitch', '故障藝術', '故障藝術：RGB 色版錯位、掃描線、數位破損', 'glitch: RGB channel offset, scan lines, digital corruption'),
    m('light', 'aurora', '極光', '極光漸變：綠紫流動的光帶', 'aurora: flowing green and violet light bands'),
    m('light', 'lens-flare', '雷射炫光', '雷射炫光：繞射光斑、彩虹條紋、高光溢出', 'laser flare: diffraction spots, rainbow streaks, blooming highlights'),
    m('light', 'particles', '電子微粒', '電子微粒：像素化消散、軌跡拖尾、螢光藍綠', 'digital particles: pixel dissolve, trailing streaks, fluorescent cyan-green'),
    m('light', 'fluorescent', '螢光塗料', '螢光塗料：啞光自發光、輕微顆粒', 'fluorescent paint: matte self-glow with slight grain'),
    m('light', 'phosphor', '夜光', '燐光夜明：在暗處發光、光漸漸衰減', 'glow-in-the-dark phosphor: luminous with a gentle falloff'),
    m('light', 'lightsaber', '光劍', '能量光劍：強烈光核與輝光尾跡', 'energy blade: intense core light with a glowing trail'),
    m('light', 'electric-arc', '靜電電弧', '靜電電弧：樹枝狀分叉的紫藍電光', 'electric arcs: branching violet-blue lightning'),
    m('light', 'starry', '星空', '星空閃爍：深空底色上隨機的閃爍光點', 'starry sky: deep-space fill with random twinkling points'),

    m('fantasy', 'cosmos', '宇宙星塵', '宇宙星雲：星塵粒子、深空漸變', 'cosmic stardust: star particles, deep-space gradient'),
    m('fantasy', 'rune', '魔法符文', '魔法符文：筆畫裡流動著發光能量，周圍浮著小符號（不能是可讀文字）', 'magic runes: glowing energy flowing through the strokes, tiny floating sigils (no readable letters)'),
    m('fantasy', 'liquid-magic', '液態魔法', '液態魔法：螢光色漩渦在筆畫裡流動', 'liquid magic: fluorescent swirls flowing inside the strokes'),
    m('fantasy', 'frost-barrier', '寒冰結界', '寒冰結界：冰晶沿筆畫生長，周圍冷霧繚繞', 'frost barrier: ice crystals growing along the strokes, cold mist around'),
    m('fantasy', 'lava-core', '熔岩核心', '熔岩核心：黑曜石外殼，裂縫透出橙紅內光', 'lava core: obsidian shell with orange-red light through the cracks'),
    m('fantasy', 'venom', '毒液', '毒液黏稠：深綠螢光、黏滑表面', 'venom: deep fluorescent green, slimy surface'),
    m('fantasy', 'ghost', '幽靈半透明', '幽靈半透：半透明、邊緣霧化', 'ghostly: semi-transparent with misty edges'),
    m('fantasy', 'crystal-energy', '水晶能量', '水晶能量：紫水晶內部發光、稜鏡折射', 'crystal energy: amethyst glowing from within, prismatic refraction'),
    m('fantasy', 'holy-gold', '黃金聖光', '黃金聖光：金屬高光與神聖光暈', 'holy gold: metallic highlights with a divine halo glow', true),
    m('fantasy', 'dark-corrosion', '暗黑腐蝕', '暗黑腐蝕：紫黑煙霧、表面剝落', 'dark corrosion: purple-black smoke, peeling surface'),

    m('culture', 'cloisonne', '掐絲琺瑯', '掐絲琺瑯：金色細線分隔出釉色區塊，釉面堆疊', 'cloisonné: thin gold wires dividing layered enamel colours'),
    m('culture', 'dunhuang', '敦煌壁畫', '敦煌壁畫：礦物顏料剝落、泥底裂縫、殘留金箔', 'Dunhuang mural: flaking mineral pigments, cracked plaster, traces of gold leaf'),
    m('culture', 'urushi', '日式漆器', '日式漆器：多層堆塗的深色漆面、金蒔繪', 'Japanese lacquer: deep multi-layer lacquer with gold maki-e'),
    m('culture', 'maya-stone', '瑪雅石刻', '瑪雅石刻：石灰岩浮雕、紅色彩繪（不要加任何符號文字）', 'Maya stone carving: limestone relief with red pigment (no glyph text)'),
    m('culture', 'persian-tile', '波斯琉璃', '波斯琉璃：鈷藍釉彩、金色蔓藤紋、馬賽克', 'Persian tile: cobalt glaze, golden arabesques, mosaic'),
    m('culture', 'stained-glass', '哥德彩窗', '哥德彩窗：鉛條分割、寶石色透光', 'Gothic stained glass: lead cames, jewel-tone light shining through'),
    m('culture', 'batik', '蠟染', '蠟染：靛藍浸染、防染裂紋、手工褶皺', 'batik: indigo dye, wax-resist crackle, hand-made creases'),
    m('culture', 'blue-white', '青花瓷', '青花瓷：白瓷上鈷藍勾線、釉下彩、細冰裂', 'blue-and-white porcelain: cobalt line work under glaze, fine crackle'),
    m('culture', 'miniature', '細密畫', '印度細密畫：金粉勾邊、礦物顏料、繁複花紋', 'Indian miniature: gold-dust outlines, mineral pigments, intricate patterns'),
    m('culture', 'celtic-gold', '凱爾特金飾', '凱爾特金飾：螺旋交織紋、琺瑯鑲嵌、錘揲肌理', 'Celtic gold: interlaced spirals, enamel inlay, hammered texture'),
    m('culture', 'faience', '埃及彩陶', '埃及彩陶：藍綠釉、陶胎質感（不要加象形符號）', 'Egyptian faience: turquoise glaze over ceramic body (no hieroglyphs)'),
    m('culture', 'ukiyoe-wave', '浮世繪浪', '浮世繪海浪：靛藍漸變、木版紋理、白色浪花', 'ukiyo-e waves: indigo gradient, woodblock grain, white foam'),
    m('culture', 'gilt-bronze', '鎏金銅雕', '鎏金銅雕：鎏金表面、綠松石鑲嵌', 'gilt bronze: gold-plated surface with turquoise inlay'),
    m('culture', 'ink-paper', '宣紙墨跡', '宣紙墨跡：墨在宣紙纖維裡暈開、飛白筆觸', 'ink on xuan paper: ink bleeding into paper fibres, dry-brush streaks'),
    m('culture', 'native-weave', '民族編織', '民族編織：幾何色塊、天然染料、粗麻紋理', 'tribal weaving: geometric colour blocks, natural dyes, coarse fibre texture'),

    m('bio', 'bioluminescence', '生物發光', '生物發光：深海生物般的冷光、半透明薄膜', 'bioluminescence: deep-sea glow through translucent membranes'),
    m('bio', 'neuron', '神經突觸', '神經突觸：樹突狀分支、閃爍的藍紫電訊號', 'neurons: dendritic branches with flickering blue-violet signals'),
    m('bio', 'virus', '病毒顯微', '病毒顯微：蛋白質外殼上的刺突、螢光標記色', 'micro virus: protein shell with spikes, fluorescent stain colours'),
    m('bio', 'cell', '細胞培養', '細胞培養：分裂中的細胞、膠質基底', 'cell culture: dividing cells on a gel base'),
    m('bio', 'dna', 'DNA 雙螺旋', 'DNA 雙螺旋：沿筆畫纏繞的螺旋鏈、彩色鹼基', 'DNA: double helix strands winding along the strokes with coloured base pairs'),
];

export const FINISH_COLORS: Array<{ id: FinishColor; label: string }> = [
    { id: 'solid', label: '單色' },
    { id: 'gradient', label: '漸層' },
    { id: 'duo', label: '雙色' },
];

export const FINISH_DEPTHS: Array<{ id: FinishDepth; label: string }> = [
    { id: 'flat', label: '平面' },
    { id: 'emboss', label: '淺浮雕' },
    { id: 'extrude', label: '厚底立體' },
];

const colorsOf = (cfg: TypographyConfig) => ({
    main: cfg.mainColor.trim() || '原本的主色',
    acc: cfg.accentColor.trim() || '一個和主色搭配的點綴色',
});

export function finishLabel(f: TypographyFinish): string {
    const m = FINISH_MATERIALS.find(x => x.id === f.material);
    return [
        f.color !== 'solid' && FINISH_COLORS.find(x => x.id === f.color)?.label,
        m?.label,
        f.depth !== 'flat' && FINISH_DEPTHS.find(x => x.id === f.depth)?.label,
    ].filter(Boolean).join('＋') || '單色平面';
}

/** 套用外觀的修改說明（接在「字形完全不變」之後） */
export function finishTaskZh(cfg: TypographyConfig, f: TypographyFinish): string {
    const { main, acc } = colorsOf(cfg);
    const m = FINISH_MATERIALS.find(x => x.id === f.material);
    const color = m?.ownColor ? (m.id === 'gold-foil' || m.id === 'holy-gold' ? '' : `顏色：保留材質本身的天然色，可帶一點 ${main} 的色調。`)
        : f.color === 'gradient' ? `顏色：由 ${main} 平滑漸層到 ${acc}，漸層方向一致、不髒不花。`
        : f.color === 'duo' ? `顏色：以 ${main} 為主，少數筆畫或符號用 ${acc}。`
        : `顏色：以 ${main} 為主。`;
    const depth = f.depth === 'emboss' ? '立體：淺浮雕，筆畫有輕微厚度與柔和的明暗，正視角度。'
        : f.depth === 'extrude' ? `立體：厚底立體字，正視圖。分三層——正面${m ? '是上述材質' : `用 ${main}`}，外描邊用 ${f.color === 'solid' ? '比主色亮一階的顏色' : acc}，下方厚底用比主色深的顏色，厚度往正下方。`
        : '保持平面：不要厚度、斜面或投影。';
    return [
        m ? `材質：${m.zh}。` : '材質：不加材質，維持乾淨的色面。',
        color,
        depth,
        '材質與立體效果都只附著在原本的筆畫上，不要加外框、底板、背景元素或額外裝飾。',
    ].filter(Boolean).join('');
}

export function finishTaskEn(cfg: TypographyConfig, f: TypographyFinish): string {
    const main = cfg.mainColor.trim() || 'the original main colour';
    const acc = cfg.accentColor.trim() || 'a matching accent colour';
    const m = FINISH_MATERIALS.find(x => x.id === f.material);
    const color = m?.ownColor ? (m.id === 'gold-foil' || m.id === 'holy-gold' ? '' : `Colour: keep the material's natural colours, with a hint of ${main}.`)
        : f.color === 'gradient' ? `Colour: a smooth, consistent gradient from ${main} to ${acc}.`
        : f.color === 'duo' ? `Colour: mainly ${main}, with ${acc} on a few strokes or symbols.`
        : `Colour: mainly ${main}.`;
    const depth = f.depth === 'emboss' ? 'Depth: shallow emboss — slight thickness and soft shading, front view.'
        : f.depth === 'extrude' ? `Depth: extruded 3D letters, front view. Three layers — face ${m ? 'in the material above' : `in ${main}`}, outline in ${f.color === 'solid' ? 'a shade lighter than the main colour' : acc}, extrusion in a darker shade of the main colour going straight down.`
        : 'Keep it flat: no thickness, bevel or drop shadow.';
    return [
        m ? `Material: ${m.en}.` : 'Material: none, keep clean colour fills.',
        color,
        depth,
        'The material and depth apply only to the existing strokes — no frames, plates, background elements or extra ornaments.',
    ].filter(Boolean).join(' ');
}
