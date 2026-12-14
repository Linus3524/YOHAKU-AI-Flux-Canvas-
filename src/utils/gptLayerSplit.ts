/**
 * GPT Image 2 魔法分層（重構版）
 *
 * 定位策略：Gemini 回傳 bbox 座標 → 用於回貼位置（接近原圖）
 * 視覺策略：GPT Image 2 Edit 隔離 → BiRefNet/Chroma Key 去背（保持品質）
 * 效能策略：前景任務以 concurrency 3 佇列處理，背景補全同步開跑
 *
 * 流程：
 *   Gemini（bbox + category + bgColor + edgeComplexity）
 *   → [佇列] GPT Image 2 隔離 → BiRefNet/Chroma Key 去背（含獨立 timeout/retry）
 *     - complex edge：timeout 3min；simple edge：timeout 2min
 *   → [同步] GPT Image 2 背景補全
 *   → LayerResult[]（cropRatio 來自 Gemini bbox，位置接近原圖）
 */

import { newGenAI } from '../ai/geminiClient';
import { getActiveGeminiTextModel } from '../ai/geminiTextModels';
import { callAtlasImg2Img, compressForAtlas, detectClosestRatio, atlasModelSupportsTransparency, type AtlasGenerationModel } from './atlasImage';
import { birefnetRemoveBg, selectBiRefNetModel } from './geminiLayer';
import { triangulationMatte, isMatteTrustworthy, isCleanWhitePlate } from './triangulationMatting';
import { trimTransparentPixels, LayerResult } from './falImage';
import { detectBackgroundColor } from './imageProcessing';

export type MagicLayerModel = 'gemini' | 'nano-banana-3' | 'gpt-image-2' | 'seedream-v5-pro' | 'gpt-image-2.5-sunburst' | 'gpt-image-2.5-flare' | 'gpt-image-2.6-sunburst' | 'gpt-image-2.6-flare';
/** 與 ai/pipelines/nanoBanana3 的 NB3_MIN/MAX_FOREGROUND 一致（這裡不 import，避免循環依賴） */
const NB3_FOREGROUND_MIN = 2;
const NB3_FOREGROUND_MAX = 5;

export type MagicLayerGroupingStrategy = 'smart' | 'separate' | 'category' | 'custom';

/** 規劃層內的原子物件。保留下來才能在面板上把一層「拆開」回各個成員。 */
export interface MagicLayerMember {
    label: string;
    labelEn: string;
    category: 'SUBJECT' | 'PRODUCT' | 'OBJECTS' | 'DECOR' | 'TEXT';
    bbox: { x: number; y: number; w: number; h: number };
    description?: string;
    bgColor: BgColorKey;
    edgeComplexity: 'simple' | 'complex';
    /** 僅建立規劃時使用：併入本成員的部件（存進規劃時會攤平成同層成員） */
    parts?: MagicLayerMember[];
}

export interface MagicLayerPlanItem {
    id: string;
    label: string;
    labelEn: string;
    category: 'SUBJECT' | 'PRODUCT' | 'OBJECTS' | 'DECOR' | 'TEXT';
    memberLabels: string[];
    bbox: { x: number; y: number; w: number; h: number };
    description: string;
    groupReason: string;
    bgColor: BgColorKey;
    edgeComplexity: 'simple' | 'complex';
    /** 組成這一層的原子物件（舊存檔可能沒有 → 視為單一成員）。 */
    members?: MagicLayerMember[];
}

export interface MagicLayerPlan {
    detectedObjectCount: number;
    targetForegroundCount: number;
    layers: MagicLayerPlanItem[];
}

export interface MagicLayerOptions {
    model: MagicLayerModel;
    layerCount: 'auto' | number;
    categories: string[];
    customInstruction: string;
    includeBackground: boolean;
    preservePosition: boolean;
    autoArrange: boolean;
    groupingStrategy: MagicLayerGroupingStrategy;
    /**
     * 高精度邊緣：隔離到純白底後，再生一張純黑底版，用三角測量反解連續 alpha
     * （α = 1 - (W-K)/255）。髮絲、玻璃、煙霧會有真正的中間調而非硬邊。
     * 代價：每個物件多一次生成。失敗自動退回 BiRefNet。
     */
    highPrecisionEdge: boolean;
    /** 執行前確認過的 runtime plan，不進畫布存檔。 */
    plan?: MagicLayerPlan;
    /** 單層重做用：只重跑背景補全，不提取任何前景層（plan.layers 僅用來告知要移除哪些物件）。 */
    backgroundOnly?: boolean;
}

export interface MagicLayerExecutionCallbacks {
    onLayerComplete?: (taskId: string, result: LayerResult) => void;
    onLayerFailed?: (taskId: string, message: string) => void;
}

export const DEFAULT_MAGIC_LAYER_OPTIONS: MagicLayerOptions = {
    model: 'gemini',
    layerCount: 'auto',
    categories: [],
    customInstruction: '',
    includeBackground: true,
    preservePosition: true,
    autoArrange: true,
    groupingStrategy: 'smart',
    highPrecisionEdge: false,
};

// ── 隔離背景方案 ────────────────────────────────────────────────────────────
// 物件層：依物件本身顏色自動挑對比色（中飽和三色 + 深灰），
//   確保物件任何部位（含白衣白髮）都不會與底色同色而被 matting 吃掉。
// 文字/Logo 層：只用白/淺灰/深灰，避免彩色底在反鋸齒字邊緣染色。
const BG_COLOR_MAP = {
    GREEN:     { hex: '#00BB44', rgb: '0,187,68' },    // 中綠：暖色系與白色物件
    BLUE:      { hex: '#2255CC', rgb: '34,85,204' },   // 中藍：綠色/自然系物件
    RED:       { hex: '#CC2200', rgb: '204,34,0' },    // 中紅：藍色/冷色系物件
    DARKGRAY:  { hex: '#3A3A3A', rgb: '58,58,58' },    // 深灰：多彩物件、白色文字
    WHITE:     { hex: '#FFFFFF', rgb: '255,255,255' }, // 白：深色/彩色文字 Logo
    LIGHTGRAY: { hex: '#DADADA', rgb: '218,218,218' }, // 淺灰：深淺混合的文字 Logo
} as const;

type BgColorKey = keyof typeof BG_COLOR_MAP;
type BgColorEntry = { hex: string; rgb: string };

/**
 * 為有色半透明物件產生「帶色調的淡灰」底色（魔法分層用）。
 * 原理同 DynamicBackgroundRemoval：用物件主色的淡化版當底色，
 * 透過玻璃/薄紗時自然增強原色而非灰化。
 */
function buildTintedGrayForLayer(hue: number, isDark: boolean = false): BgColorEntry {
    const baseLightness = isDark ? 0.82 : 0.50;
    const saturation = 0.15;
    const h = ((hue % 360) + 360) % 360;
    const c = (1 - Math.abs(2 * baseLightness - 1)) * saturation;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = baseLightness - c / 2;
    let r1 = 0, g1 = 0, b1 = 0;
    if (h < 60)       { r1 = c; g1 = x; b1 = 0; }
    else if (h < 120) { r1 = x; g1 = c; b1 = 0; }
    else if (h < 180) { r1 = 0; g1 = c; b1 = x; }
    else if (h < 240) { r1 = 0; g1 = x; b1 = c; }
    else if (h < 300) { r1 = x; g1 = 0; b1 = c; }
    else              { r1 = c; g1 = 0; b1 = x; }
    const r = Math.round((r1 + m) * 255);
    const g = Math.round((g1 + m) * 255);
    const b = Math.round((b1 + m) * 255);
    const hex = '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
    return { hex, rgb: `${r},${g},${b}` };
}

// ── 偵測結果 ─────────────────────────────────────────────────────────────────
interface DetectedObject {
    id: string;
    label: string;
    labelEn: string;
    category: 'SUBJECT' | 'PRODUCT' | 'OBJECTS' | 'DECOR' | 'TEXT';
    bgColor: BgColorKey;
    /**
     * simple = 邊緣乾淨（幾何形、硬邊）→ Chroma Key 可處理
     * complex = 邊緣複雜（頭髮、毛邊、羽毛、透明玻璃）→ 需要 BiRefNet，timeout 延長至 3min
     */
    edgeComplexity: 'simple' | 'complex';
    /** 在原圖中的相對位置（0~1 比例），用於回貼定位 */
    bbox: { x: number; y: number; w: number; h: number };
    /** Gemini 自動描述（語意編輯器 Prompt 用） */
    description?: string;
    /** 有色半透明物件的主色色相 (0-359)，用於產生帶色調的淡灰底色 */
    subjectHue?: number;
    /** 是否為深色半透明物件（墨鏡、深酒瓶等） */
    darkTranslucent?: boolean;
    /** 幾乎完全位在本物件範圍內的部件（眼鏡、手上的物品…）。預設跟著本物件同一層，可在面板拆開。 */
    parts?: DetectedObject[];
}

// ── withTimeout 包裹 ─────────────────────────────────────────────────────────
function withTimeout<T>(
    promise: Promise<T>,
    ms: number,
    onTimeout: () => Promise<T>,
): Promise<T> {
    let didTimeout = false;
    const timer = new Promise<never>((_, reject) =>
        setTimeout(() => { didTimeout = true; reject(new Error('timeout')); }, ms)
    );
    return Promise.race([promise, timer]).catch(err => {
        if (didTimeout || err.message === 'timeout') {
            console.warn(`[withTimeout] timed out after ${ms}ms, falling back`);
            return onTimeout();
        }
        throw err;
    });
}

// ── Gemini 偵測：bbox + category + bgColor ───────────────────────────────────
async function detectObjects(imageBase64: string, apiKey: string, options?: Partial<MagicLayerOptions>): Promise<DetectedObject[]> {
    const ai = newGenAI(apiKey);
    const cleanBase64 = imageBase64.split(',')[1] || imageBase64;
    const mimeType = imageBase64.match(/data:(.*);base64/)?.[1] ?? 'image/png';

    const requestedCategories = options?.categories?.length ? options.categories.join(', ') : '自動判斷最適合的類別';
    const response = await ai.models.generateContent({
        model: getActiveGeminiTextModel(),
        contents: {
            parts: [
                { inlineData: { mimeType, data: cleanBase64 } },
                {
                    text: `You are a professional design layer segmentation AI. Analyze this image and identify distinct visual elements that should become independent design layers.

━━━ INCLUSION CRITERIA ━━━
Only include an element if ALL conditions are true:
1. It is a self-contained recognizable object, person, product, text, or illustration
2. It could stand alone on a transparent background and still be meaningful
3. It occupies a coherent bounded region in the image
4. It has clear, identifiable edges (even if complex)

━━━ STRICT EXCLUSION LIST ━━━
Do NOT include any of these as separate layers:
- Cast shadows, drop shadows, inner shadows (shadows belong to their parent object)
- Color gradients, vignettes, background wash effects
- Glow, bloom, light rays, lens flare, bokeh
- Large plain background fills covering >35% of the image
- Reflections on surfaces (water, glass, floor)
- Atmospheric haze, fog, depth-of-field blur areas
- Texture overlays spanning the entire image

━━━ ATOMIC DETECTION RULES (important) ━━━
This pass is an inventory, not the final layer plan. Detect every meaningful atomic object separately.
- Person, held prop, chair, vehicle, product, stand, package, logo icon and text must be separate objects when each has visible boundaries.
- Similar repeated objects should be separate when their positions can be identified independently.
- Do not merge objects merely because they touch or are functionally related.
- A later planning pass will decide which atomic objects belong in the same output layer.

━━━ NO DUPLICATES (critical) ━━━
Do not return the same semantic object twice under different names.
Atomic objects may overlap or contain one another when they are genuinely distinct, such as a hand holding a cup or text inside a logo badge.
Before returning, self-check that each entry represents a distinct editable object.

━━━ OBJECT COUNT RULES ━━━
Return every meaningful atomic object visible in the image, up to 20 objects.
Do not reduce the inventory to match a requested final layer count.

━━━ CATEGORIES ━━━
- SUBJECT: main person, character, model, portrait
- PRODUCT: featured product, hero item, merchandise, food dish
- OBJECTS: props, tools, secondary items, accessories
- DECOR: decorative shapes, patterns, icons, illustrations, badges
- TEXT: text overlays, logos, typography, labels, titles

━━━ BBOX RULES (critical) ━━━
box_2d = tightest possible rectangle enclosing ALL visible pixels of this element only.
- Format: [ymin, xmin, ymax, xmax], each an integer from 0 to 1000, normalized to the image height (y) and width (x). Origin is the top-left corner.
- Use this SAME 0–1000 scale for every object. Never use pixels, percentages or 0–1 fractions.
- The box must TOUCH the outermost visible pixel on all four sides — no padding, no rounding outward
- Bad: whole-image box for a small object. Good: tight box that just wraps the object
- A small object (an apple, a pair of glasses, a logo) must get a small box around itself only, never the box of the larger thing it sits on

━━━ ISOLATION BACKGROUND ━━━
Pick the isolation background with MAXIMUM contrast against the object's own colors. The background will be removed by software matting/chroma-key afterwards, so the chosen color must NOT appear anywhere ON the object itself.

TRANSLUCENT / TRANSPARENT objects override every other rule below (glass, crystal, ice, plastic bags, sheer fabric, veils, wedding dresses, smoke, tinted glass, colored translucent plastic):
- The background shows THROUGH a translucent object and mixes into its color.
- COLORED translucent (blue bottle, amber glass, tinted plastic, colored sheer fabric): return bgColor "TINTED_GRAY" AND add two extra fields: "subjectHue":<0-359> (the object's own dominant hue, e.g. blue glass≈220, amber≈30, red glass≈0, green bottle≈120) and "darkTranslucent":true|false. We will generate a gray tinted with the object's own hue so its color is preserved, not washed out.
- COLORLESS transparent (clear glass cup, plastic wrap, ice): return bgColor "DARKGRAY" — dark gray lets white highlights and refraction show. No subjectHue needed.
- DARK translucent (sunglasses, deep dark bottle): return bgColor "TINTED_GRAY" with "darkTranslucent":true — we will use a lighter tinted base.

For opaque SUBJECT / PRODUCT / OBJECTS / DECOR (auto-pick among 3 colors + dark gray):
- GREEN: warm-toned objects (skin, red/orange/yellow/pink/brown) AND objects with white / off-white / pale parts (white clothing, white hair, white products — green rarely appears on them)
- BLUE: green / plant / nature / teal objects
- RED: blue / cyan / cool-toned objects
- DARKGRAY: multicolored objects that already contain green AND blue AND red areas, or when unsure
- NEVER use WHITE for these categories — any white/pale part of the object would be eaten by matting. LIGHTGRAY is allowed only via the translucent rule above.

For TEXT (typography, logos, wordmarks, labels) use neutral backgrounds only:
- WHITE: dark or colored text/logo
- LIGHTGRAY: logos mixing light and dark elements
- DARKGRAY: white or very pale text/logo
- Never use GREEN/BLUE/RED for TEXT — saturated backgrounds tint anti-aliased glyph edges.

━━━ EDGE COMPLEXITY ━━━
- "simple": clean geometric or hard edges (products, text, simple shapes, solid objects)
- "complex": fine/irregular edges needing AI matting (hair, fur, feathers, transparent glass, smoke, intricate cutouts)
Complex edges are handled by software matting; do not change the background choice solely because an edge is complex.

━━━ DESCRIPTION FIELD ━━━
Also add a "description" field: a concise English visual description of the element (15-40 words).
Describe: what it is, appearance, color, pose/state, any notable visual details.
This will be used as an image generation prompt — be specific and visual.
Example: "A young East Asian woman in her 20s wearing a white collared shirt, smiling, looking at camera, with long straight dark hair."

━━━ USER REQUEST ━━━
Preferred categories to notice: ${requestedCategories}.
Additional instruction: ${options?.customInstruction?.trim() || 'None'}.

Return ONLY a valid JSON array — no markdown, no explanation, no extra text:
[{"label":"人物","labelEn":"person","category":"SUBJECT","bgColor":"GREEN","edgeComplexity":"complex","box_2d":[50,100,900,450],"description":"A young East Asian woman wearing a white shirt, smiling at camera."},{"label":"藍色玻璃瓶","labelEn":"blue glass bottle","category":"PRODUCT","bgColor":"TINTED_GRAY","subjectHue":220,"darkTranslucent":false,"edgeComplexity":"complex","box_2d":[200,600,700,750],"description":"A translucent blue glass bottle with highlights."},{"label":"標題文字","labelEn":"headline text","category":"TEXT","bgColor":"DARKGRAY","edgeComplexity":"simple","box_2d":[80,550,200,930],"description":"White bold sans-serif headline text in two lines."}]`
                }
            ]
        },
    });

    const text = response.text ?? '';
    const stripped = text.replace(/```(?:json)?\s*/gi, '').replace(/```/g, '').trim();
    const match = stripped.match(/\[[\s\S]*\]/);
    if (!match) throw new Error('Gemini 未回傳物件偵測結果');

    let objects: DetectedObject[];
    try {
        objects = JSON.parse(match[0]);
    } catch {
        throw new Error('Gemini 回傳 JSON 解析失敗');
    }
    if (!objects || objects.length === 0) throw new Error('Gemini 未偵測到任何物件');
    // 先把座標統一成 0~1（模型可能回 box_2d、0–1000、百分比或像素），框不合法的物件直接丟掉
    const boxes = normalizeDetectedBoxes(objects);
    objects = objects.map((object, index) => ({ ...object, bbox: boxes[index]! })).filter(object => !!object.bbox);
    if (objects.length === 0) throw new Error('Gemini 回傳的物件位置無法解析，請重新分析');
    objects = objects.slice(0, 20).map((object, index) => ({ ...object, id: `object_${index + 1}` }));

    // 按重要性排序，確保截取時重要層（主體、產品、文字）優先保留
    const CATEGORY_PRIORITY: Record<string, number> = {
        SUBJECT: 0, PRODUCT: 1, TEXT: 2, OBJECTS: 3, DECOR: 4,
    };
    objects.sort((a, b) =>
        (CATEGORY_PRIORITY[a.category] ?? 5) - (CATEGORY_PRIORITY[b.category] ?? 5)
    );

    // 原子盤點只移除幾乎完全相同的重複框；接觸、包含或 logo/text 關係留給第二階段規劃。
    type BBox = DetectedObject['bbox'];
    const intersectArea = (a: BBox, b: BBox): number => {
        const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
        const iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
        return ix * iy;
    };
    const iou = (a: BBox, b: BBox): number => {
        const inter = intersectArea(a, b);
        const union = a.w * a.h + b.w * b.h - inter;
        return union > 0 ? inter / union : 0;
    };
    const deduplicated: DetectedObject[] = [];
    for (const obj of objects) {
        const duplicate = deduplicated.some(kept => {
            const overlap = iou(kept.bbox, obj.bbox);
            // 幾何上就是同一塊 → 不管標籤與類別叫什麼都是重複。
            // 舊版要求 labelEn 完全相同，但 Gemini 會把同一個人回報成
            // "woman" 與 "person"（或 SUBJECT 與 OBJECTS），標籤一不同就漏掉，
            // 兩個框都存活 → 人物被拆成兩層。物件已按 CATEGORY_PRIORITY 排序，
            // 先進 deduplicated 的是較重要的類別，保留它即可。
            if (overlap > 0.85) return true;
            // 標籤與類別都相同時放寬一點，容忍框稍微歪掉
            return kept.category === obj.category &&
                kept.labelEn?.toLowerCase() === obj.labelEn?.toLowerCase() &&
                overlap > 0.7;
        });
        if (duplicate) continue;
        deduplicated.push(obj);
    }
    objects = deduplicated;

    // ── 包含關係吸收：治「同一個主體被拆成兩層」──────────────────────────────
    // 上面的 IoU 去重只擋得掉「幾乎同一個框」。但偵測階段刻意允許包含關係
    // （見 prompt：objects may contain one another），而第二階段規劃只用物件 ID
    // 去重 —— ID 唯一不代表像素不重疊。「人物」與「她的上衣」是兩個 ID，分到
    // 不同層時上衣的像素會在兩層各出現一次，就是實測看到的重複。
    // 這裡把「幾乎整個被另一個框包住」的小物件吸收進大物件，成為同一層的成員。
    // 只看包含比例、不看 IoU：手握杯子那種接觸但露出大半的關係包含比低，不受影響。
    const containedRatio = (inner: BBox, outer: BBox): number => {
        const innerArea = inner.w * inner.h;
        return innerArea > 0 ? intersectArea(inner, outer) / innerArea : 0;
    };
    const CONTAINMENT_THRESHOLD = 0.85;
    // 被吸收者必須明顯小於吸收者才算「部件」。沒有這條的話，兩個面積相近、
    // 只是剛好重疊的同類物件會互相吞噬。
    const PART_MAX_AREA_RATIO = 0.6;
    // 滿版物件不得當吸收者。實測 Gemini 會回報一個涵蓋整張圖的「背景」物件，
    // 它幾乎包住畫面上每一樣東西 —— 若允許它吸收，人物、手機、文字會一次全部
    // 消失，盤點只剩它自己（實測就是「偵測 1 個物件」）。
    const FRAME_COVER_LIMIT = 0.8;
    const area = (b: BBox) => b.w * b.h;
    // 「盡量分開」與「依照指令」是使用者明講要細拆，部件不併入主體（眼鏡、手上的東西要能各自成層）。
    // 其餘策略照舊併入，但部件不再丟掉 —— 它們成為同一層的成員，面板上按「拆開」就能獨立出來。
    const absorbParts = options?.groupingStrategy !== 'separate' && options?.groupingStrategy !== 'custom';
    const absorbed = new Map<string, string>(); // 部件 id → 吸收它的物件 id
    for (const inner of absorbParts ? objects : []) {
        if (absorbed.has(inner.id)) continue;
        for (const outer of objects) {
            if (inner.id === outer.id || absorbed.has(outer.id)) continue;
            if (area(outer.bbox) >= FRAME_COVER_LIMIT) continue;
            // 吸收者的類別重要性必須「不低於」被吸收者（數字小 = 重要）。
            // 「同類別才吸收」太嚴，人物(SUBJECT) 吸不掉它的上衣(OBJECTS)，
            // 兩個框都活著就會把人物拆成兩層；反過來也必須擋住 ——
            // 背景(DECOR) 絕不能吸收人物(SUBJECT)，否則主體整個消失。
            const innerPri = CATEGORY_PRIORITY[inner.category] ?? 5;
            const outerPri = CATEGORY_PRIORITY[outer.category] ?? 5;
            if (outerPri > innerPri) continue;
            if (area(outer.bbox) <= area(inner.bbox)) continue;
            if (area(inner.bbox) > area(outer.bbox) * PART_MAX_AREA_RATIO) continue;
            if (containedRatio(inner.bbox, outer.bbox) >= CONTAINMENT_THRESHOLD) {
                absorbed.set(inner.id, outer.id);
                console.info(`[magicLayer] 「${inner.label}」是「${outer.label}」的部件（同類別、面積 ${(area(inner.bbox) / area(outer.bbox) * 100).toFixed(0)}%、包含 ${(containedRatio(inner.bbox, outer.bbox) * 100).toFixed(0)}%）→ 併入後者，避免像素重複`);
                break;
            }
        }
    }
    if (absorbed.size > 0) {
        const byId = new Map(objects.map(o => [o.id, o]));
        const rootOf = (id: string): string => {
            let current = id;
            for (let hops = 0; hops < 20 && absorbed.has(current); hops++) current = absorbed.get(current)!;
            return current;
        };
        for (const partId of absorbed.keys()) {
            const root = byId.get(rootOf(partId));
            const part = byId.get(partId);
            if (root && part && root !== part) (root.parts ??= []).push(part);
        }
        objects = objects.filter(o => !absorbed.has(o.id));
    }

    // 安全夾值：bbox + edgeComplexity 預設值
    return objects.map(o => ({
        ...o,
        edgeComplexity: (o.edgeComplexity === 'complex' || o.edgeComplexity === 'simple')
            ? o.edgeComplexity
            : 'simple' as const,
        bbox: clampBBox(o.bbox),
    }));
}

type RatioBBox = { x: number; y: number; w: number; h: number };

/** 夾進圖片範圍：左上角在圖內，且框不超出右／下邊界。 */
function clampBBox(box: Partial<RatioBBox> | undefined): RatioBBox {
    const x = Math.max(0, Math.min(0.99, Number(box?.x) || 0));
    const y = Math.max(0, Math.min(0.99, Number(box?.y) || 0));
    const w = Math.max(0.01, Math.min(1 - x, Number(box?.w) || 1));
    const h = Math.max(0.01, Math.min(1 - y, Number(box?.h) || 1));
    return { x, y, w, h };
}

/**
 * 把模型回傳的各種座標格式統一成 0~1 的 {x,y,w,h}。
 *
 * 實測 Gemini 不一定照 prompt 指定的格式回：同一份回應裡，有的物件給 0~1 比例、
 * 有的給它原生的 0–1000 刻度。舊版直接把數值夾到 0~1，於是 0–1000 的框全部變成
 * {x:1,y:1,w:1,h:1} —— 面板上的框線整個掉到圖外右下角，後續的位置提示與特寫裁切也跟著錯。
 * 接受的輸入：box_2d / bbox 陣列 [ymin,xmin,ymax,xmax]、{x,y,w,h}、{x,y,width,height}、
 * {xmin,ymin,xmax,ymax}；刻度由「整批物件的最大值」判斷（單看一個小物件會分不出百分比與千分比）。
 * 回傳陣列與輸入等長；無法解析者為 null。
 */
function normalizeDetectedBoxes(rawObjects: any[]): Array<RatioBBox | null> {
    const parsed = rawObjects.map(raw => {
        const source = raw?.box_2d ?? raw?.bbox ?? raw?.box;
        let x: number, y: number, w: number, h: number;
        if (Array.isArray(source) && source.length >= 4) {
            const [ymin, xmin, ymax, xmax] = source.map(Number);
            x = xmin; y = ymin; w = xmax - xmin; h = ymax - ymin;
        } else if (source && typeof source === 'object') {
            if (source.xmin !== undefined && source.xmax !== undefined) {
                x = Number(source.xmin); y = Number(source.ymin);
                w = Number(source.xmax) - x; h = Number(source.ymax) - y;
            } else {
                x = Number(source.x); y = Number(source.y);
                w = Number(source.w ?? source.width); h = Number(source.h ?? source.height);
            }
        } else {
            return null;
        }
        if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return null;
        return { x, y, w, h };
    });
    const extentOf = (box: RatioBBox) => Math.max(box.x + box.w, box.y + box.h);
    // 只看「不是 0~1 比例」的那些框來決定刻度
    const scaled = parsed.filter((box): box is RatioBBox => !!box && extentOf(box) > 1.5);
    const maxExtent = scaled.reduce((max, box) => Math.max(max, extentOf(box)), 0);
    const divisor = maxExtent <= 100 ? 100 : maxExtent <= 1000 ? 1000 : maxExtent;
    return parsed.map(box => {
        if (!box) return null;
        const d = extentOf(box) > 1.5 ? divisor : 1;
        return clampBBox({ x: box.x / d, y: box.y / d, w: box.w / d, h: box.h / d });
    });
}

function unionObjectBboxes(objects: Array<{ bbox: DetectedObject['bbox'] }>): DetectedObject['bbox'] {
    const left = Math.min(...objects.map(object => object.bbox.x));
    const top = Math.min(...objects.map(object => object.bbox.y));
    const right = Math.max(...objects.map(object => object.bbox.x + object.bbox.w));
    const bottom = Math.max(...objects.map(object => object.bbox.y + object.bbox.h));
    return { x: left, y: top, w: right - left, h: bottom - top };
}

function buildPlanItem(members: MagicLayerMember[], index: number, label?: string, reason?: string): MagicLayerPlanItem {
    const categoryPriority: Record<string, number> = { SUBJECT: 0, PRODUCT: 1, TEXT: 2, OBJECTS: 3, DECOR: 4 };
    const primary = [...members].sort((a, b) => (categoryPriority[a.category] ?? 5) - (categoryPriority[b.category] ?? 5))[0];
    // 部件攤平成同層成員：名稱與提示詞仍以主體為準，但面板可把它們拆開成獨立圖層
    const expanded = members.flatMap(member => [member, ...(member.parts ?? [])]);
    return {
        id: `layer_${index + 1}`,
        label: label?.trim() || members.map(member => member.label).join('＋'),
        labelEn: members.map(member => member.labelEn).join(' and '),
        category: primary.category,
        memberLabels: expanded.map(member => member.label),
        bbox: unionObjectBboxes(expanded),
        description: members.map(member => member.description).filter(Boolean).join('; '),
        groupReason: reason?.trim() || (members.length === 1 ? '獨立物件' : '依目標層數合併'),
        bgColor: primary.bgColor,
        edgeComplexity: members.some(member => member.edgeComplexity === 'complex') ? 'complex' : 'simple',
        members: expanded.map(member => ({
            label: member.label,
            labelEn: member.labelEn,
            category: member.category,
            bbox: member.bbox,
            description: member.description,
            bgColor: member.bgColor,
            edgeComplexity: member.edgeComplexity,
        })),
    };
}

// ── 規劃的手動編輯（面板用，純函式）──────────────────────────────────────────
let planEditSeq = 0;
const newPlanItemId = () => `layer_e${Date.now().toString(36)}_${++planEditSeq}`;

function membersOfPlanItem(item: MagicLayerPlanItem): MagicLayerMember[] {
    if (item.members?.length) return item.members;
    return [{
        label: item.label,
        labelEn: item.labelEn,
        category: item.category,
        bbox: item.bbox,
        description: item.description,
        bgColor: item.bgColor,
        edgeComplexity: item.edgeComplexity,
    }];
}

/** 把多個規劃層合併成一層（成員全部保留，之後仍可拆開）。 */
export function mergeMagicLayerPlanItems(items: MagicLayerPlanItem[]): MagicLayerPlanItem {
    const merged = buildPlanItem(items.flatMap(membersOfPlanItem), 0, undefined, '手動合併');
    return { ...merged, id: newPlanItemId() };
}

/** 把一層拆回各個成員；只有一個成員時原樣回傳。 */
export function splitMagicLayerPlanItem(item: MagicLayerPlanItem): MagicLayerPlanItem[] {
    const members = membersOfPlanItem(item);
    if (members.length < 2) return [item];
    return members.map(member => ({ ...buildPlanItem([member], 0, undefined, '手動拆開'), id: newPlanItemId() }));
}

/**
 * 追加一層：使用者在預覽圖上拉框和／或輸入名稱，只針對那一個物件做辨識，
 * 不重跑整張圖的盤點（重跑會把已調整好的規劃洗掉，也常常再漏一次同一個東西）。
 */
export async function describeMagicLayerRegion(
    imageBase64: string,
    apiKey: string,
    request: { bbox?: { x: number; y: number; w: number; h: number }; hint?: string },
): Promise<MagicLayerPlanItem> {
    const hint = request.hint?.trim() ?? '';
    const userBox = request.bbox;
    if (!userBox && !hint) throw new Error('請在圖上拉框，或輸入要追加的物件名稱');

    const clamp = (box: { x: number; y: number; w: number; h: number }) => {
        const x = Math.max(0, Math.min(0.99, box.x ?? 0));
        const y = Math.max(0, Math.min(0.99, box.y ?? 0));
        return { x, y, w: Math.max(0.01, Math.min(1 - x, box.w ?? 1)), h: Math.max(0.01, Math.min(1 - y, box.h ?? 1)) };
    };
    const fallback = (): MagicLayerPlanItem => {
        if (!userBox) throw new Error(`找不到「${hint}」，請改在圖上拉框指出位置`);
        const label = hint || '自訂區域';
        return {
            ...buildPlanItem([{
                label, labelEn: hint || 'the element inside the marked region', category: 'OBJECTS',
                bbox: clamp(userBox), description: hint, bgColor: 'DARKGRAY', edgeComplexity: 'complex',
            }], 0, label, '手動追加'),
            id: newPlanItemId(),
        };
    };

    try {
        const ai = newGenAI(apiKey);
        const cleanBase64 = imageBase64.split(',')[1] || imageBase64;
        const mimeType = imageBase64.match(/data:(.*);base64/)?.[1] ?? 'image/png';
        const target = userBox
            ? `The user drew a rectangle at x=${userBox.x.toFixed(3)}, y=${userBox.y.toFixed(3)}, w=${userBox.w.toFixed(3)}, h=${userBox.h.toFixed(3)} (fractions of image width/height, origin top-left). Identify the ONE main element inside that rectangle${hint ? ` — the user calls it "${hint}"` : ''}. Return its tight bbox; it must stay inside or very close to the rectangle.`
            : `Locate the ONE element the user calls "${hint}" and return its tight bbox.`;
        const response = await ai.models.generateContent({
            model: getActiveGeminiTextModel(),
            contents: { parts: [
                { inlineData: { mimeType, data: cleanBase64 } },
                { text: `You are adding one extra editable design layer to an existing layer plan.
${target}
Fields:
- label: short Traditional Chinese name${hint ? ' (use the user\'s wording)' : ''}; labelEn: short English name.
- category: SUBJECT (person/character), PRODUCT (hero product), OBJECTS (props), DECOR (shapes/icons/illustrations), TEXT (text/logo).
- box_2d: [ymin, xmin, ymax, xmax], integers 0–1000 normalized to image height/width, tightest box around the visible pixels.
- bgColor: isolation background with maximum contrast against the element. Opaque elements: GREEN (warm or white/pale objects), BLUE (green/nature objects), RED (blue/cool objects), DARKGRAY (multicolored or unsure). TEXT: WHITE (dark/colored text), LIGHTGRAY (mixed), DARKGRAY (white/pale text). Never GREEN/BLUE/RED for TEXT.
- edgeComplexity: "simple" (hard clean edges) or "complex" (hair, fur, glass, smoke).
- description: 15-40 word English visual description usable as an image prompt.
Return ONLY one JSON object, no markdown:
{"label":"招牌","labelEn":"shop sign","category":"OBJECTS","bgColor":"GREEN","edgeComplexity":"simple","box_2d":[100,100,200,300],"description":"..."}` },
            ] },
        });
        const match = (response.text ?? '').replace(/```(?:json)?\s*/gi, '').replace(/```/g, '').match(/\{[\s\S]*\}/);
        if (!match) return fallback();
        const raw = JSON.parse(match[0]) as Partial<MagicLayerMember>;
        const detected = normalizeDetectedBoxes([raw])[0];
        if (!detected && !userBox) return fallback();
        let bbox = detected ?? clamp(userBox!);
        if (userBox) {
            // 模型回傳的框跑到使用者框外 → 以使用者拉的框為準
            const ix = Math.max(0, Math.min(bbox.x + bbox.w, userBox.x + userBox.w) - Math.max(bbox.x, userBox.x));
            const iy = Math.max(0, Math.min(bbox.y + bbox.h, userBox.y + userBox.h) - Math.max(bbox.y, userBox.y));
            if ((ix * iy) / (bbox.w * bbox.h) < 0.6) bbox = clamp(userBox);
        }
        const categories = ['SUBJECT', 'PRODUCT', 'OBJECTS', 'DECOR', 'TEXT'];
        const label = hint || raw.label?.trim() || '追加圖層';
        const member: MagicLayerMember = {
            label,
            labelEn: raw.labelEn?.trim() || hint || 'element',
            category: categories.includes(raw.category as string) ? raw.category! : 'OBJECTS',
            bbox,
            description: raw.description,
            bgColor: (raw.bgColor && raw.bgColor in BG_COLOR_MAP) ? raw.bgColor : 'DARKGRAY',
            edgeComplexity: raw.edgeComplexity === 'simple' ? 'simple' : 'complex',
        };
        return { ...buildPlanItem([member], 0, label, '手動追加'), id: newPlanItemId() };
    } catch (error) {
        console.warn('[magicLayer] describeMagicLayerRegion fallback:', error);
        return fallback();
    }
}

function fallbackLayerPlan(objects: DetectedObject[], targetCount: number): MagicLayerPlanItem[] {
    const buckets = Array.from({ length: targetCount }, () => [] as DetectedObject[]);
    objects.forEach((object, index) => buckets[index % targetCount].push(object));
    return buckets.filter(bucket => bucket.length > 0).map((bucket, index) => buildPlanItem(bucket, index));
}

async function planObjectLayers(
    objects: DetectedObject[],
    apiKey: string,
    options: Partial<MagicLayerOptions>,
): Promise<MagicLayerPlan> {
    // ── 依類別：純程式規則，不經過 LLM ─────────────────────────────────────
    // 「智慧分組」把層數交給 LLM 決定成員，實測它不照使用者的意圖走（文字、Logo、
    // 手機、剪影全擠一層）。設計師心裡的分層通常就是類別：主體一層、產品一層、
    // 所有文字/Logo 一層。category 在盤點階段已經算好，直接照它分組即可，
    // 沒有模型發揮的空間，層數與成員都可預測。
    if (options.groupingStrategy === 'category') {
        const CATEGORY_LABEL: Record<string, string> = {
            SUBJECT: '主體／人物',
            PRODUCT: '商品／產品',
            OBJECTS: '道具／小物',
            DECOR:   '裝飾／圖形',
            TEXT:    '文字／Logo',
        };
        const order = ['SUBJECT', 'PRODUCT', 'OBJECTS', 'DECOR', 'TEXT'];
        const byCategory = new Map<string, DetectedObject[]>();
        for (const object of objects) {
            const key = object.category ?? 'OBJECTS';
            if (!byCategory.has(key)) byCategory.set(key, []);
            byCategory.get(key)!.push(object);
        }
        const groups = order
            .filter(key => byCategory.has(key))
            .map(key => ({ key, members: byCategory.get(key)! }));
        // 不在預設順序內的類別接在後面，確保沒有物件被丟掉
        for (const [key, members] of byCategory) {
            if (!order.includes(key)) groups.push({ key, members });
        }
        return {
            detectedObjectCount: objects.length,
            targetForegroundCount: groups.length,
            layers: groups.map((group, index) =>
                buildPlanItem(group.members, index, CATEGORY_LABEL[group.key] ?? group.key, '依類別分組')),
        };
    }

    if (options.groupingStrategy === 'custom') {
        const instruction = options.customInstruction?.trim();
        if (!instruction) throw new Error('使用「依照指令」時，請先填寫要拆出的物件');

        const ai = newGenAI(apiKey);
        const response = await ai.models.generateContent({
            model: getActiveGeminiTextModel(),
            contents: { parts: [{ text: `You are selecting editable layers from an atomic object inventory.
The user's instruction is an EXCLUSIVE WHITELIST. Select only objects explicitly requested by the user. Do not add other detected objects, do not fill a target count, and do not require every object ID to appear.
Create one group per item requested by the user, unless the user explicitly asks to group items together. If a requested item has multiple atomic parts, include those parts in the same group.
User instruction: ${instruction}
Return ONLY JSON: [{"memberIds":["object_1"],"label":"人物","reason":"explicitly requested"}]
Objects: ${JSON.stringify(objects.map(object => ({ id: object.id, label: object.label, labelEn: object.labelEn, category: object.category, bbox: object.bbox, description: object.description })))}` }] },
        });
        const match = (response.text ?? '').replace(/```(?:json)?\s*/gi, '').replace(/```/g, '').match(/\[[\s\S]*\]/);
        if (!match) throw new Error('無法依照指令建立圖層，請把物件名稱寫得更明確');
        const rawGroups = JSON.parse(match[0]) as Array<{ memberIds?: string[]; label?: string; reason?: string }>;
        const byId = new Map(objects.map(object => [object.id, object]));
        const used = new Set<string>();
        const groups = rawGroups.slice(0, 20).map(group => {
            const members = (group.memberIds ?? []).filter(id => byId.has(id) && !used.has(id)).map(id => {
                used.add(id);
                return byId.get(id)!;
            });
            return { members, label: group.label, reason: group.reason };
        }).filter(group => group.members.length > 0);
        if (groups.length === 0) throw new Error('指令中的物件未能對應到圖片內容，請換成更明確的名稱');
        return {
            detectedObjectCount: objects.length,
            targetForegroundCount: groups.length,
            layers: groups.map((group, index) => buildPlanItem(group.members, index, group.label, group.reason)),
        };
    }

    const requested = typeof options.layerCount === 'number'
        ? options.layerCount - (options.includeBackground === false ? 0 : 1)
        : Math.min(8, Math.max(1, Math.ceil(objects.length * 0.7)));
    // Nano Banana 3：層數「自動」時控制在單次請求的 2–5 層（最便宜、各層出自同一次生成最一致）；
    // 使用者自己指定更多層時不限制，執行時會自動分批
    const nb3Capped = options.model === 'nano-banana-3' && typeof options.layerCount !== 'number'
        ? Math.min(NB3_FOREGROUND_MAX, Math.max(Math.min(NB3_FOREGROUND_MIN, objects.length), requested))
        : requested;
    const targetForegroundCount = Math.max(1, Math.min(objects.length, nb3Capped));
    if (objects.length <= targetForegroundCount) {
        return {
            detectedObjectCount: objects.length,
            targetForegroundCount,
            layers: objects.map((object, index) => buildPlanItem([object], index)),
        };
    }

    const strategyInstruction = options.groupingStrategy === 'separate'
        ? 'Keep objects separate whenever possible. Only group the least important related objects when required to meet the exact target count.'
        : 'Group objects that form one meaningful design unit, while keeping major subjects, products and text independently editable.';
    const ai = newGenAI(apiKey);
    try {
        const response = await ai.models.generateContent({
            model: getActiveGeminiTextModel(),
            contents: { parts: [{ text: `You are planning editable design layers from an atomic object inventory.
Create exactly ${targetForegroundCount} foreground layer groups. Every object ID must appear exactly once.
${strategyInstruction}
Preferred categories: ${options.categories?.join(', ') || 'automatic'}.
Return ONLY JSON: [{"memberIds":["object_1"],"label":"人物","reason":"main subject"}]
Objects: ${JSON.stringify(objects.map(object => ({ id: object.id, label: object.label, labelEn: object.labelEn, category: object.category, bbox: object.bbox, description: object.description })))}` }] },
        });
        const match = (response.text ?? '').replace(/```(?:json)?\s*/gi, '').replace(/```/g, '').match(/\[[\s\S]*\]/);
        if (!match) throw new Error('規劃器未回傳 JSON');
        const rawGroups = JSON.parse(match[0]) as Array<{ memberIds?: string[]; label?: string; reason?: string }>;
        const byId = new Map(objects.map(object => [object.id, object]));
        const used = new Set<string>();
        const groups = rawGroups.slice(0, targetForegroundCount).map(group => {
            const members = (group.memberIds ?? []).filter(id => byId.has(id) && !used.has(id)).map(id => {
                used.add(id);
                return byId.get(id)!;
            });
            return { members, label: group.label, reason: group.reason };
        }).filter(group => group.members.length > 0);
        const remaining = objects.filter(object => !used.has(object.id));
        remaining.forEach((object, index) => groups[index % Math.max(1, groups.length)]?.members.push(object));
        if (groups.length !== targetForegroundCount) throw new Error('規劃層數不符');
        return {
            detectedObjectCount: objects.length,
            targetForegroundCount,
            layers: groups.map((group, index) => buildPlanItem(group.members, index, group.label, group.reason)),
        };
    } catch (error) {
        console.warn('[magicLayer] Layer planner fallback:', error);
        return {
            detectedObjectCount: objects.length,
            targetForegroundCount,
            layers: fallbackLayerPlan(objects, targetForegroundCount),
        };
    }
}

export async function analyzeMagicLayerPlan(
    imageBase64: string,
    geminiApiKey: string,
    options: Partial<MagicLayerOptions>,
): Promise<MagicLayerPlan> {
    const objects = await detectObjects(imageBase64, geminiApiKey, options);
    return planObjectLayers(objects, geminiApiKey, options);
}

// ── Gemini 背景重繪（移除前景物件，補全背景）────────────────────────────────
async function geminiInpaintBackground(
    imageBase64: string,
    objects: DetectedObject[],
    bgDescription: string,
    apiKey: string,
    model: string,
): Promise<string | null> {
    try {
        const ai = newGenAI(apiKey);
        const cleanBase64 = imageBase64.split(',')[1] || imageBase64;
        const mimeType = imageBase64.match(/data:(.*);base64/)?.[1] ?? 'image/jpeg';
        const labelsList = objects.map(o => `"${o.labelEn}" (${o.label})`).join(', ');

        const prompt = bgDescription
            ? `Remove these foreground elements from the image: ${labelsList}.
Fill each removed area by naturally extending the surrounding background.
Background reference: ${bgDescription}
Rules:
- Match exact edge colors and textures pixel-by-pixel where elements were removed
- Continue gradients, textures, and patterns seamlessly into the gaps
- Do NOT change, recolor, or alter any area of the image that was not occupied by the removed elements
- Minimal reconstruction: only fill what is missing, preserve everything else exactly as-is`
            : `Remove these foreground elements from the image: ${labelsList}.
Fill each removed area by naturally extending the surrounding background.
Rules:
- Match exact edge colors and textures where elements were removed
- Continue existing patterns seamlessly
- Do NOT change any part of the image that was not occupied by the removed elements`;

        const response = await ai.models.generateContent({
            model,
            contents: { parts: [{ inlineData: { data: cleanBase64, mimeType } }, { text: prompt }] },
        });

        const part = response.candidates?.[0]?.content?.parts?.find((p: { inlineData?: { data: string } }) => p.inlineData);
        if (!part?.inlineData?.data) return null;
        return `data:image/png;base64,${part.inlineData.data}`;
    } catch (e) {
        console.warn('[geminiBackground] Failed:', e);
        return null;
    }
}

// ── Gemini 快速分析背景類型，回傳英文描述供背景重繪 prompt 使用 ───────────────
async function analyzeBackground(imageBase64: string, apiKey: string): Promise<string> {
    try {
        const ai = newGenAI(apiKey);
        const cleanBase64 = imageBase64.split(',')[1] || imageBase64;
        const mimeType = imageBase64.match(/data:(.*);base64/)?.[1] ?? 'image/png';
        const response = await ai.models.generateContent({
            model: getActiveGeminiTextModel(),
            contents: {
                parts: [
                    { inlineData: { mimeType, data: cleanBase64 } },
                    {
                        text: `Analyze ONLY the background of this image (ignore all foreground subjects, people, products, text).
Return a single JSON object with these fields — no markdown, no extra text:
{
  "scene": "one sentence describing the background location and atmosphere",
  "colors": "dominant background colors with approximate hex or descriptive values (e.g. soft sky blue #87CEEB, warm sand #F5DEB3)",
  "lighting": "lighting direction, quality and color temperature (e.g. soft diffused light from upper-left, warm 5500K)",
  "texture": "surface textures or patterns visible in background (e.g. smooth concrete, bokeh blur, gradient sky)",
  "gradient": "if applicable, describe gradient direction and colors (e.g. top-to-bottom light blue to white)"
}`,
                    },
                ],
            },
        });
        const raw = response.text?.trim() ?? '';
        // 解析 JSON，組合成精準描述字串
        try {
            const stripped = raw.replace(/```(?:json)?\s*/gi, '').replace(/```/g, '').trim();
            const parsed = JSON.parse(stripped);
            const parts = [
                parsed.scene,
                parsed.colors   ? `Colors: ${parsed.colors}`   : '',
                parsed.lighting ? `Lighting: ${parsed.lighting}` : '',
                parsed.texture  ? `Texture: ${parsed.texture}`  : '',
                parsed.gradient ? `Gradient: ${parsed.gradient}` : '',
            ].filter(Boolean);
            return parts.join('. ');
        } catch {
            return raw; // 解析失敗就直接用原始文字
        }
    } catch {
        return '';
    }
}

// ── 背景補全圖裁切至原圖比例（cover-crop）────────────────────────────────────
// GPT/Gemini 輸出比例受 detectClosestRatio 影響，可能與原圖不一致；
// 回貼畫布時會硬套原圖寬高，比例不合就被拉伸 → 先置中裁切到原圖 AR
function coverCropToAspect(base64: string, targetAR: number): Promise<string> {
    return new Promise(resolve => {
        const img = new Image();
        img.onload = () => {
            const w = img.naturalWidth, h = img.naturalHeight;
            const srcAR = w / h;
            if (Math.abs(srcAR - targetAR) < 0.01) { resolve(base64); return; }
            let cw = w, ch = h;
            if (srcAR > targetAR) cw = Math.max(1, Math.round(h * targetAR));
            else ch = Math.max(1, Math.round(w / targetAR));
            const sx = Math.round((w - cw) / 2), sy = Math.round((h - ch) / 2);
            const canvas = document.createElement('canvas');
            canvas.width = cw; canvas.height = ch;
            canvas.getContext('2d')!.drawImage(img, sx, sy, cw, ch, 0, 0, cw, ch);
            resolve(canvas.toDataURL('image/png'));
        };
        img.onerror = () => resolve(base64);
        img.src = base64;
    });
}

function getDims(base64: string): Promise<{ w: number; h: number } | null> {
    return new Promise(resolve => {
        const img = new Image();
        img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
        img.onerror = () => resolve(null);
        img.src = base64;
    });
}

// ── 用 Gemini bbox 陣列生成黑白遮罩（白=要填補、黑=保留）────────────────────
function generateBboxMask(imageBase64: string, objects: DetectedObject[]): Promise<string> {
    return new Promise(resolve => {
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width  = img.naturalWidth;
            canvas.height = img.naturalHeight;
            const ctx = canvas.getContext('2d')!;
            // 黑底（全部保留）
            ctx.fillStyle = '#000000';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            // 每個物件 bbox 畫白色（指示 GPT 需填補的區域）
            ctx.fillStyle = '#FFFFFF';
            for (const obj of objects) {
                // 微幅擴大邊緣，確保殘影被覆蓋（過大會讓背景大範圍重繪）
                const pad = 0.02;
                const x = Math.max(0, (obj.bbox.x - pad)) * canvas.width;
                const y = Math.max(0, (obj.bbox.y - pad)) * canvas.height;
                const w = Math.min(canvas.width  - x, (obj.bbox.w + pad * 2) * canvas.width);
                const h = Math.min(canvas.height - y, (obj.bbox.h + pad * 2) * canvas.height);
                ctx.fillRect(x, y, w, h);
            }
            resolve(canvas.toDataURL('image/png'));
        };
        img.onerror = () => resolve('');
        img.src = imageBase64;
    });
}

// ── 底色遮罩：只認「跟圖片邊緣相連」的平坦底色 ─────────────────────────────
// 舊版是全圖逐像素色鍵（門檻 60/110），物件內任何接近底色的像素都會被挖掉：
// 照片畫在深灰底上時，黑窗框、深色葉子、陰影全部破洞。改為從邊緣往內擴散，
// 並依實測底色雜訊決定門檻（生成模型的底色極平整，實測 p95≈4；物件上的
// 近似色像素如黑窗框對深灰底只差 11–30，寫死的大門檻會一路吃進物件）。
interface PlateMask {
    plate: Uint8Array;       // 1 = 底色
    dist: Float32Array;      // 每個像素與底色的 RGB 距離
    color: [number, number, number];
    threshold: number;
}

function hexToRgb(hex: string): [number, number, number] {
    return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

function computePlateMask(
    d: Uint8ClampedArray,
    w: number,
    h: number,
    hintHex: string,
    allowEnclosed: boolean,
): PlateMask {
    const n = w * h;
    const border: number[] = [];
    for (let x = 0; x < w; x++) border.push(x, (h - 1) * w + x);
    for (let y = 1; y < h - 1; y++) border.push(y * w, y * w + w - 1);

    // 實際底色取邊緣像素眾數：模型畫的底色常與要求的色碼差幾個單位。
    // 眾數若離要求色太遠，代表邊緣大多是物件本身 → 改信任要求色。
    const hint = hexToRgb(hintHex);
    const bucket = (p: number) => { const i = p * 4; return ((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3); };
    const counts = new Map<number, number>();
    for (const p of border) { const k = bucket(p); counts.set(k, (counts.get(k) ?? 0) + 1); }
    let modeKey = -1, modeCount = 0;
    counts.forEach((c, k) => { if (c > modeCount) { modeCount = c; modeKey = k; } });
    let sr = 0, sg = 0, sb = 0, sn = 0;
    for (const p of border) {
        if (bucket(p) !== modeKey) continue;
        const i = p * 4; sr += d[i]; sg += d[i + 1]; sb += d[i + 2]; sn++;
    }
    const mode: [number, number, number] = [sr / sn, sg / sn, sb / sn];
    const modeFromHint = Math.hypot(mode[0] - hint[0], mode[1] - hint[1], mode[2] - hint[2]);
    const color = modeCount / border.length >= 0.25 && modeFromHint <= 60 ? mode : hint;

    const dist = new Float32Array(n);
    for (let p = 0; p < n; p++) {
        const i = p * 4;
        dist[p] = Math.hypot(d[i] - color[0], d[i + 1] - color[1], d[i + 2] - color[2]);
    }

    const nearBorder = border.map(p => dist[p]).filter(v => v < 30).sort((a, b) => a - b);
    const noise = nearBorder.length ? nearBorder[Math.floor(nearBorder.length * 0.95)] : 6;
    const threshold = Math.min(24, Math.max(8, noise * 1.5 + 4));

    const plate = new Uint8Array(n);
    const queue = new Int32Array(n);
    let head = 0, tail = 0;
    const visit = (q: number) => {
        if (!plate[q] && dist[q] < threshold) { plate[q] = 1; queue[tail++] = q; }
    };
    for (const p of border) visit(p);
    while (head < tail) {
        const p = queue[head++];
        const x = p % w;
        if (x > 0) visit(p - 1);
        if (x < w - 1) visit(p + 1);
        if (p >= w) visit(p - w);
        if (p < n - w) visit(p + w);
    }

    // 被物件包住的底色（字的內框、把手孔洞）只在文字/裝飾類挖除：照片類物件內
    // 常有與底色幾乎同色的平坦區（實測窗框直欄與底色只差 5.7–7.2，底色雜訊 3.7），
    // 單靠顏色無法區分，挖掉就會破洞。
    if (allowEnclosed) {
        const seen = new Uint8Array(n);
        const minArea = Math.max(64, Math.round(n * 0.00005));
        for (let s = 0; s < n; s++) {
            if (plate[s] || seen[s] || dist[s] >= threshold) continue;
            let h2 = 0, t2 = 0;
            queue[t2++] = s; seen[s] = 1;
            while (h2 < t2) {
                const p = queue[h2++];
                const x = p % w;
                const neighbors = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p >= w ? p - w : -1, p < n - w ? p + w : -1];
                for (const q of neighbors) {
                    if (q >= 0 && !seen[q] && !plate[q] && dist[q] < threshold) { seen[q] = 1; queue[t2++] = q; }
                }
            }
            if (t2 >= minArea) for (let k = 0; k < t2; k++) plate[queue[k]] = 1;
        }
    }

    return { plate, dist, color, threshold };
}

function loadImageData(base64: string): Promise<{ canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; imageData: ImageData } | null> {
    return new Promise(resolve => {
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = img.naturalWidth;
            canvas.height = img.naturalHeight;
            const ctx = canvas.getContext('2d')!;
            ctx.drawImage(img, 0, 0);
            resolve({ canvas, ctx, imageData: ctx.getImageData(0, 0, canvas.width, canvas.height) });
        };
        img.onerror = () => resolve(null);
        img.src = base64;
    });
}

// ── 通用 Chroma Key 去背（任意底色）─────────────────────────────────────────
async function removeColorBackground(base64: string, bgHex: string, allowEnclosed: boolean): Promise<string> {
    const loaded = await loadImageData(base64);
    if (!loaded) return base64;
    const { canvas, ctx, imageData } = loaded;
    const d = imageData.data;
    const w = canvas.width, h = canvas.height;
    const { plate, dist, threshold } = computePlateMask(d, w, h, bgHex, allowEnclosed);

    for (let p = 0; p < w * h; p++) {
        if (plate[p]) { d[p * 4 + 3] = 0; continue; }
        // 緊鄰底色的邊緣帶：以「往物件內 2px 的顏色」當純物件色，估計此像素的混色比例
        const x = p % w, y = (p / w) | 0;
        let dx = 0, dy = 0;
        if (x > 0 && plate[p - 1]) dx = 1; else if (x < w - 1 && plate[p + 1]) dx = -1;
        if (y > 0 && plate[p - w]) dy = 1; else if (y < h - 1 && plate[p + w]) dy = -1;
        if (!dx && !dy) continue;
        const rx = Math.min(w - 1, Math.max(0, x + 2 * dx));
        const ry = Math.min(h - 1, Math.max(0, y + 2 * dy));
        const r = ry * w + rx;
        const ref = Math.max(plate[r] ? 0 : dist[r], dist[p]);
        const alpha = ref < threshold ? 1 : Math.min(1, dist[p] / ref);
        d[p * 4 + 3] = Math.round(d[p * 4 + 3] * alpha);
    }

    ctx.putImageData(imageData, 0, 0);
    return canvas.toDataURL('image/png');
}

// ── Step 1.5：背景均一化（輸出底色可能有雜訊，清乾淨讓 BiRefNet 看到好對比）──
// 只重上色底色遮罩內的像素；物件內剛好同色的像素保持原色。
async function uniformizeBackground(base64: string, bgHex: string, allowEnclosed: boolean): Promise<string> {
    const loaded = await loadImageData(base64);
    if (!loaded) return base64;
    const { canvas, ctx, imageData } = loaded;
    const d = imageData.data;
    const { plate, color } = computePlateMask(d, canvas.width, canvas.height, bgHex, allowEnclosed);
    const [r, g, b] = color.map(Math.round);
    for (let p = 0; p < plate.length; p++) {
        if (!plate[p]) continue;
        const i = p * 4;
        d[i] = r; d[i + 1] = g; d[i + 2] = b;
    }
    ctx.putImageData(imageData, 0, 0);
    return canvas.toDataURL('image/png');
}

// 原生透明輸出是否真的有透明度：模型偶爾無視 background=transparent 回傳不透明圖
function measureAlpha(base64: string): Promise<{ transparent: number; opaque: number } | null> {
    return loadImageData(base64).then(loaded => {
        if (!loaded) return null;
        const d = loaded.imageData.data;
        const n = d.length / 4;
        let transparent = 0, opaque = 0;
        for (let i = 3; i < d.length; i += 4) {
            if (d[i] < 16) transparent++;
            else if (d[i] > 240) opaque++;
        }
        return { transparent: transparent / n, opaque: opaque / n };
    });
}

// ── Step 2b.5：Despill — 清除 Chroma Key 邊緣的背景色污染 ────────────────────
// BiRefNet 路徑不需要（BiRefNet alpha 本身已乾淨）；只在 Chroma Key 路徑使用
async function despillEdges(transparentBase64: string, bgHex: string): Promise<string> {
    const tR = parseInt(bgHex.slice(1, 3), 16);
    const tG = parseInt(bgHex.slice(3, 5), 16);
    const tB = parseInt(bgHex.slice(5, 7), 16);
    return new Promise(resolve => {
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
            const ctx = canvas.getContext('2d')!;
            ctx.drawImage(img, 0, 0);
            const id = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const d = id.data;
            for (let i = 0; i < d.length; i += 4) {
                const alpha = d[i + 3];
                if (alpha > 10 && alpha < 245) {
                    // 逆向去除背景色污染：original = (blended - bg*(1-t)) / t
                    const t = alpha / 255;
                    d[i]     = Math.round(Math.min(255, Math.max(0, (d[i]     - tR * (1 - t)) / t)));
                    d[i + 1] = Math.round(Math.min(255, Math.max(0, (d[i + 1] - tG * (1 - t)) / t)));
                    d[i + 2] = Math.round(Math.min(255, Math.max(0, (d[i + 2] - tB * (1 - t)) / t)));
                }
            }
            ctx.putImageData(id, 0, 0);
            resolve(canvas.toDataURL('image/png'));
        };
        img.onerror = () => resolve(transparentBase64);
        img.src = transparentBase64;
    });
}

// ── Step 2c：原圖 RGB + Alpha Mask 合成（像素 100% 來自原圖）──────────────────
// alphaMask 會自動縮放至原圖尺寸（處理壓縮圖與原圖解析度不一致的問題）
async function compositeOriginalWithAlpha(
    originalBase64: string,
    alphaMaskBase64: string,
): Promise<string> {
    return new Promise(resolve => {
        const origImg = new Image(), alphaImg = new Image();
        let loaded = 0;
        const onLoad = () => {
            if (++loaded < 2) return;
            const canvas = document.createElement('canvas');
            canvas.width  = origImg.naturalWidth;
            canvas.height = origImg.naturalHeight;
            const ctx = canvas.getContext('2d')!;
            ctx.drawImage(origImg, 0, 0);
            ctx.globalCompositeOperation = 'destination-in';
            ctx.drawImage(alphaImg, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/png'));
        };
        origImg.onload = onLoad; alphaImg.onload = onLoad;
        origImg.onerror = () => resolve(originalBase64);
        alphaImg.onerror = () => resolve(originalBase64);
        origImg.src = originalBase64; alphaImg.src = alphaMaskBase64;
    });
}

// ── Gemini Fallback：無 Atlas Key 時用 Gemini Flash Image 生成隔離圖 ──────────
async function geminiIsolateOnSolidBg(
    obj: DetectedObject,
    imageBase64: string,
    apiKey: string,
    model: string,
    bgColor: BgColorEntry,
    perspectiveHint = '',
): Promise<string> {
    const ai = newGenAI(apiKey);
    const cleanBase64 = imageBase64.split(',')[1] || imageBase64;
    const mimeType    = imageBase64.match(/data:(.*);base64/)?.[1] ?? 'image/png';
    const isTintedGray = obj.bgColor === ('TINTED_GRAY' as BgColorKey) && typeof obj.subjectHue === 'number';
    const translucentHint = isTintedGray
        ? ` CRITICAL for this translucent/glass/sheer object: keep the object's own coloration and internal transparency VIVID and INTACT. The colored transparency must remain as saturated and vibrant as in the original image. Do NOT desaturate, gray-out, or neutralize the colored transparent areas. The background color (${bgColor.hex}) is intentionally tinted to match the object — let it show through the transparent parts naturally.`
        : '';
    const prompt =
        `In this image, keep ONLY the "${obj.labelEn}" (${obj.label}) visible at its exact original position and scale. ` +
        `Replace ALL other areas with a perfectly solid flat background color (RGB ${bgColor.rgb} / hex ${bgColor.hex}). ` +
        `Preserve every detail of the "${obj.labelEn}": exact colors, lighting, proportions, edges and position. ` +
        `The background must be a perfectly uniform solid color with NO gradients, NO shadows, NO variations. ` +
        `Do NOT blend or feather the object edges into the background. Hard, clean boundary required.` +
        translucentHint +
        perspectiveHint + EXCLUSIVITY_HINT + OCCLUSION_COMPLETION_HINT + buildPositionHint(obj.bbox);
    const response = await ai.models.generateContent({
        model,
        contents: { parts: [{ inlineData: { data: cleanBase64, mimeType } }, { text: prompt }] },
    });
    const part = response.candidates?.[0]?.content?.parts?.find((p: any) => p.inlineData);
    if (!part?.inlineData?.data) throw new Error('Gemini isolation 未回傳圖片');
    return `data:image/png;base64,${part.inlineData.data}`;
}

// ── 隔離輸出還原原圖比例 ────────────────────────────────────────────────────
// 生成模型只能輸出自家支援的比例（見 SEEDREAM_PRO_SIZES 等），且部分比例是別的
// 比例的別名——例如 4:5 實際送出 1728*2304，那是 3:4。img2img 會把輸入圖擠進目標
// 比例再生成，於是整個畫面被壓扁，物件跟著變形（實測 Seedream 5 Pro 的分層有拉伸）。
//
// 背景層早有 coverCropToAspect 校正，前景層沒有：trimTransparentPixels 量到的
// pixelWidth/Height 是「被壓扁後」的物件，回貼畫布時照著它保比例，等於把變形保留下來。
// 這裡用非等比縮放把整張還原回原圖比例，抵銷生成時的擠壓。不用 cover-crop 是因為
// 前景物件可能延伸到邊緣，裁切會切掉內容。
function restoreOriginalAspect(base64: string, targetAR: number): Promise<string> {
    return new Promise(resolve => {
        const img = new Image();
        img.onload = () => {
            const w = img.naturalWidth, h = img.naturalHeight;
            const srcAR = w / h;
            if (!isFinite(srcAR) || srcAR <= 0 || Math.abs(srcAR - targetAR) < 0.01) { resolve(base64); return; }
            // 維持像素總量，只把長寬比拉回目標
            const outW = srcAR > targetAR ? Math.round(h * targetAR) : w;
            const outH = srcAR > targetAR ? h : Math.round(w / targetAR);
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, outW);
            canvas.height = Math.max(1, outH);
            const ctx = canvas.getContext('2d')!;
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, 0, 0, w, h, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/png'));
        };
        img.onerror = () => resolve(base64);
        img.src = base64;
    });
}

// ── 隔離共用指示：遮擋補完 + 位置消歧 ───────────────────────────────────────

// 被遮擋處要「補完整」而非填底色。分層的價值就是各層能獨立移動——人物被手機
// 擋住的部分若只填成底色，移開手機那層就會看到一個洞（實測就是那塊白色實心補丁）。
// 同時明確禁止把移除的元素留成白補丁／黑剪影／幽靈輪廓（實測的另一個症狀）。
// 重疊物件也必須移除。實測人物層把她手邊的手機一起留下來了 —— prompt 只說
// 「保留 X」，模型會把緊貼、交疊、被握住的東西當成 X 的一部分。分層要的是
// 每個物件各自獨立，所以得明講：即使重疊、接觸、被握住，也一律移除。
const EXCLUSIVITY_HINT =
    ` Remove EVERY other object, even if it overlaps, touches, is held by, rests on, or is worn over the target. ` +
    `A product, device, prop or piece of text that merely sits in front of or against the target is NOT part of the target — ` +
    `delete it and rebuild whatever it was covering. Keep only what genuinely belongs to the target object itself.`;

const OCCLUSION_COMPLETION_HINT =
    ` If the target object is partially hidden behind other elements that you are removing, ` +
    `RECONSTRUCT those hidden parts naturally and seamlessly so the object comes out whole and complete — ` +
    `continue its own shape, contours, colors, material, texture, pattern and lighting as they would plausibly be. ` +
    `CRITICAL: never leave a white patch, black silhouette, gray plate, hole, cut-out gap, or ghost outline ` +
    `where a removed element used to be. Every pixel that is not the target object must be the exact solid background color, ` +
    `and every pixel of the target object must be fully painted — no gaps.`;

/**
 * 點名「已規劃成獨立圖層」的重疊物件。
 * EXCLUSIVITY_HINT 只是泛稱「其他物件」，模型會把戴著的眼鏡、穿著的上衣當成主體的一部分
 * 留下來（實測人物層還戴著眼鏡、穿著上衣，蘋果倒是移掉了）。規劃清單本身就是使用者的意圖：
 * 某樣東西既然自成一層，就不該再出現在別層，被它蓋住的地方要補回來。
 * 想讓它留在主體上 → 在面板把兩層合併即可。
 */
function buildSeparateLayersHint(target: DetectedObject, all: DetectedObject[]): string {
    const overlaps = (a: DetectedObject['bbox'], b: DetectedObject['bbox']) =>
        Math.min(a.x + a.w, b.x + b.w) > Math.max(a.x, b.x) && Math.min(a.y + a.h, b.y + b.h) > Math.max(a.y, b.y);
    const others = all.filter(other => other.id !== target.id && overlaps(other.bbox, target.bbox)).slice(0, 12);
    if (others.length === 0) return '';
    const pct = (v: number) => Math.round(v * 100);
    const list = others.map(other =>
        `"${other.labelEn}" (${other.label}, around x ${pct(other.bbox.x)}%–${pct(other.bbox.x + other.bbox.w)}%, y ${pct(other.bbox.y)}%–${pct(other.bbox.y + other.bbox.h)}%)`,
    ).join('; ');
    return ` The following elements are extracted as their OWN separate layers, so they must NOT appear in this output at all, ` +
        `even though they overlap, are worn by, held by, attached to or cover the target: ${list}. ` +
        `Remove each of them completely and repaint the area it covered so the target looks as it would WITHOUT that element ` +
        `(for example: removing eyewear reveals the eyes, brows and skin; removing clothing or an accessory reveals what is underneath it; removing a held item reveals the hand or body behind it), ` +
        `drawn in the same art style, line quality, colors and lighting as the rest of the target.`;
}

/** 位置消歧：畫面有多個相似物件時，只靠名字模型無從分辨要哪一個 */
function buildPositionHint(bbox: { x: number; y: number; w: number; h: number }): string {
    const pct = (v: number) => Math.round(v * 100);
    return ` The target occupies approximately x ${pct(bbox.x)}%–${pct(bbox.x + bbox.w)}% and ` +
        `y ${pct(bbox.y)}%–${pct(bbox.y + bbox.h)}% of the image (origin at top-left). ` +
        `If several similar objects appear in the image, keep ONLY the one at that location and remove the others.`;
}

// ── 三角測量：把「物件在白底上」那張改成純黑底 ─────────────────────────────
// 關鍵是「編輯白底版」而非重新生成原物件 —— 前景才會 pixel-aligned，
// α = 1 - (W-K)/255 的數學才成立。任一步失敗回傳空字串，呼叫端落回一般去背。
const BLACK_PLATE_LAYER_PROMPT =
    `Change ONLY the background color of this image from white to PURE BLACK (#000000, RGB 0,0,0). ` +
    `Absolute requirements: ` +
    `1. Do NOT move, resize, re-pose, re-light, re-crop, or redraw the foreground object in ANY way. ` +
    `2. Every foreground pixel must stay identical to the input — same position, same scale, same colors, same brightness, same detail. ` +
    `3. The background must be 100% pure black, perfectly flat: no gradient, no vignette, no glow, no scenery. ` +
    `4. Do NOT add any shadow or reflection cast onto the background. ` +
    `5. Keep the exact same image dimensions and framing. ` +
    `This is a background-plate swap for a matting pipeline, not a creative edit.`;

async function generateBlackPlateForLayer(
    whitePlate: string,
    obj: DetectedObject,
    detectedRatio: string,
    atlasKey: string | undefined,
    atlasModel: AtlasGenerationModel,
    geminiApiKey: string,
    geminiImageModel: string,
): Promise<string> {
    const prompt = BLACK_PLATE_LAYER_PROMPT +
        ` The foreground object is the "${obj.labelEn}" (${obj.label}).`;
    if (atlasKey) {
        const out = await callAtlasImg2Img(
            prompt, atlasModel, atlasKey, whitePlate, 1,
            atlasModel === 'seedream-v5-pro' ? { ratio: detectedRatio, quality: '2K' } : { ratio: detectedRatio },
        );
        return out[0] ?? '';
    }
    const ai = newGenAI(geminiApiKey);
    const cleanBase64 = whitePlate.split(',')[1] || whitePlate;
    const mimeType = whitePlate.match(/data:(.*);base64/)?.[1] ?? 'image/png';
    const response = await ai.models.generateContent({
        model: geminiImageModel,
        contents: { parts: [{ inlineData: { data: cleanBase64, mimeType } }, { text: prompt }] },
    });
    const part = response.candidates?.[0]?.content?.parts?.find((p: any) => p.inlineData);
    return part?.inlineData?.data ? `data:image/png;base64,${part.inlineData.data}` : '';
}

// ── 參考圖裁切：從原解析度原圖按 bbox + padding 裁出物件特寫 ─────────────────
// PRODUCT/TEXT 類隔離時附上，作為視角與字形的像素級錨點（防止模型把斜的轉正、字寫錯）
function cropBBoxWithPad(
    imageBase64: string,
    bbox: { x: number; y: number; w: number; h: number },
    padFrac = 0.04,
): Promise<string> {
    return new Promise(resolve => {
        const img = new Image();
        img.onload = () => {
            const W = img.naturalWidth, H = img.naturalHeight;
            const x = Math.max(0, (bbox.x - padFrac)) * W;
            const y = Math.max(0, (bbox.y - padFrac)) * H;
            const w = Math.max(1, Math.min(W - x, (bbox.w + padFrac * 2) * W));
            const h = Math.max(1, Math.min(H - y, (bbox.h + padFrac * 2) * H));
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(w); canvas.height = Math.round(h);
            canvas.getContext('2d')!.drawImage(img, x, y, w, h, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/png'));
        };
        img.onerror = () => resolve('');
        img.src = imageBase64;
    });
}

// ── 單一物件提取（供 Promise.all 並發）──────────────────────────────────────
async function extractOneLayer(
    obj: DetectedObject,
    compressedImage: string,       // 預壓縮好的圖（只壓一次，給隔離模型用）
    detectedRatio: string,
    atlasKey: string | undefined,
    atlasModel: AtlasGenerationModel,
    falKey: string | undefined,
    geminiApiKey: string,          // Gemini fallback 用
    geminiImageModel: string,      // Gemini 隔離 model
    onProgress?: (msg: string) => void,
    referenceCrop?: string,        // PRODUCT/TEXT：原圖 bbox 特寫，視角與字形錨點
    highPrecisionEdge = false,     // 三角測量：隔離到純白 → 再生純黑版 → 反解連續 alpha
    originalAR?: number,           // 原圖長寬比：用於抵銷生成模型的比例擠壓
    separateLayersHint = '',       // 與本層重疊、但已規劃成獨立圖層的其他物件（要移除並補全）
): Promise<LayerResult | null> {
    // TEXT / DECOR 類別：硬邊幾何形狀，BiRefNet 反而會誤判字母負空間
    // → 強制走 Chroma Key（純色背景下效果更準確）
    const isTextLayer = obj.category === 'TEXT' || obj.category === 'DECOR';
    const useBiRefNet = !!falKey && !isTextLayer;
    // GPT 2.5 / 2.6 有原生 alpha 輸出：直接要透明背景，免去實色底 + 軟體去背
    //（軟體色鍵會把物件上接近底色的像素一起挖掉）。三角測量需要白/黑兩版實色底，
    // 與原生透明互斥；原生 alpha 本身已有半透明邊緣，故此時略過三角測量。
    const nativeAlpha = !!atlasKey && atlasModelSupportsTransparency(atlasModel);
    highPrecisionEdge = highPrecisionEdge && !nativeAlpha;
    // fallback：文字/Logo 用白底（灰階最安全）；一般物件用中綠（含白色部位也吃得掉）
    // 有色半透明物件 → 用帶色調的淡灰底色（保留透明色調）
    const isTintedGray = !highPrecisionEdge
        && obj.bgColor === ('TINTED_GRAY' as BgColorKey) && typeof obj.subjectHue === 'number';
    // 高精度邊緣一律隔離到純白：三角測量要的是白/黑兩版。
    // 這也讓 TINTED_GRAY 那套補償失去必要性 —— 有色半透明本來就是靠帶色底色避免被
    // 洗成灰，而三角測量是直接把透明度算出來，不需要用底色去「補」顏色。
    const bgColor: BgColorEntry = highPrecisionEdge
        ? BG_COLOR_MAP.WHITE
        : isTintedGray
            ? buildTintedGrayForLayer(obj.subjectHue!, !!obj.darkTranslucent)
            : (BG_COLOR_MAP[obj.bgColor] ?? (obj.category === 'TEXT' ? BG_COLOR_MAP.WHITE : BG_COLOR_MAP.GREEN));

    try {
        // ── 2a：隔離生成（GPT Image 2 優先；無 Atlas Key 降級 Gemini Flash Image）──
        // A'：條件式視角約束（只套 PRODUCT/TEXT——產品與文字最常被模型「轉正」成型錄視角；
        // 條件式寫法：斜的保持斜、正面的保持正面，不會誘發反向錯誤）
        // 原本只套 PRODUCT/TEXT，但實測 OBJECTS 類的眼鏡被拆成正面型錄視角、還補出原圖
        // 看不到的鏡腳。分層的原則是每一層疊回去要跟原圖完全重合，所以所有類別都鎖。
        const perspectiveHint =
            ` GEOMETRY LOCK: the output must overlay pixel-for-pixel on the source image. Reproduce the "${obj.labelEn}" at the EXACT same position, size, viewing angle, perspective, rotation, tilt and foreshortening as it appears in the source — if it is seen at an angle, three-quarter view or tilted, keep that exact angle; if frontal, keep it frontal. ` +
            `Do NOT turn it to face the camera, straighten it, re-pose it, re-draw it as a standalone catalog/icon view, or change its proportions or drawing style. ` +
            `Any part you reconstruct because it was hidden must follow the same perspective and stay within the object's natural silhouette at that angle — do not invent extra parts that would not be visible from this viewpoint (for example the full temple arms of glasses worn on a face).` +
            (obj.category === 'TEXT' ? ` Text and letterforms must keep their original font, weight, spacing, and angle.` : '');
        // B：參考圖用途說明（特寫只當視角/字形錨點，不要複製它的背景）
        const refHint = referenceCrop
            ? ` The second image is a close-up crop of this exact object from the source image — use it ONLY as a reference for the precise viewing angle, proportions and letterforms. Do NOT copy its background.`
            : '';

        let isolatedSrc: string;
        if (atlasKey) {
            const isSeedreamPro = atlasModel === 'seedream-v5-pro';
            const isolated = await callAtlasImg2Img(
                nativeAlpha
                    ? `In this image, keep ONLY the "${obj.labelEn}" (${obj.label}) visible at its exact original position and scale. ` +
                      `Remove every other element so all remaining areas are fully transparent. ` +
                      `Preserve every detail of the "${obj.labelEn}": exact colors, lighting, proportions, edges and position, including dark, black and white areas of the object. ` +
                      `Solid parts of the object must stay fully opaque; only keep partial transparency where the object is genuinely translucent in the source (glass, smoke, liquid, sheer fabric, fine hair).` +
                      perspectiveHint + refHint + EXCLUSIVITY_HINT + separateLayersHint + OCCLUSION_COMPLETION_HINT + buildPositionHint(obj.bbox)
                    : isSeedreamPro
                    ? `Extract ONLY the "${obj.labelEn}" (${obj.label}) and place it on a perfectly solid, uniform flat background color (RGB ${bgColor.rgb} / hex ${bgColor.hex}). ` +
                      `Do not make the output transparent. Do not add a checkerboard, scenery, shadow plate, border, texture, gradient or matte to the background. ` +
                      `Preserve the exact original position, scale, perspective, colors, materials, lighting and edges. ` +
                      `Preserve the source object's original opacity: solid objects such as paper, sticky notes, labels, products, logos and text panels must remain solid and must not become translucent, faded, ghosted or see-through. ` +
                      `Only preserve translucency when it is clearly present in the source, such as glass, smoke, liquid, sheer fabric or glow. Preserve shadows and highlights without reducing the opacity of the object's main body.` +
                      (isTintedGray ? ` CRITICAL for this translucent/glass/sheer object: keep the object's own coloration and internal transparency VIVID and INTACT. The colored transparency must remain as saturated and vibrant as in the original image. Do NOT desaturate, gray-out, or neutralize the colored transparent areas. The background color (${bgColor.hex}) is intentionally tinted to match the object — let it show through the transparent parts naturally.` : '') +
                      perspectiveHint + refHint + EXCLUSIVITY_HINT + separateLayersHint + OCCLUSION_COMPLETION_HINT + buildPositionHint(obj.bbox)
                    : `In this image, keep ONLY the "${obj.labelEn}" (${obj.label}) visible at its exact original position and scale. ` +
                      `Replace ALL other areas with a perfectly solid flat background color (RGB ${bgColor.rgb} / hex ${bgColor.hex}). ` +
                      `Preserve every detail of the "${obj.labelEn}": exact colors, lighting, proportions, edges and position. ` +
                      `The background must be a perfectly uniform solid color with NO gradients, shadows, or variations. ` +
                      `CRITICAL: Do NOT blend or feather the object edges into the background. ` +
                      `The boundary between the "${obj.labelEn}" and the background must be hard and clean — ` +
                      `no color from the background (${bgColor.hex}) should tint or contaminate the object's edge pixels.` +
                      (isTintedGray ? ` CRITICAL for this translucent/glass/sheer object: keep the object's own coloration and internal transparency VIVID and INTACT. The colored transparency must remain as saturated and vibrant as in the original image. Do NOT desaturate, gray-out, or neutralize the colored transparent areas. The background color (${bgColor.hex}) is intentionally tinted to match the object — let it show through the transparent parts naturally.` : '') +
                      perspectiveHint + refHint + EXCLUSIVITY_HINT + separateLayersHint + OCCLUSION_COMPLETION_HINT + buildPositionHint(obj.bbox),
                atlasModel,
                atlasKey,
                compressedImage,
                1,
                isSeedreamPro
                    ? { ratio: detectedRatio, quality: '2K' }
                    : nativeAlpha
                    // complexity 只有 GPT 2.6 會送出：隔離是「照原樣取出」而非重新構圖，
                    // 預設的 high 規劃較多、較容易自作主張改視角，降到 medium。
                    ? { ratio: detectedRatio, transparentBackground: true, complexity: 'medium' as const }
                    : { ratio: detectedRatio },
                referenceCrop ? [referenceCrop] : undefined,
            );
            if (!isolated[0]) return null;
            isolatedSrc = isolated[0];
        } else {
            isolatedSrc = await geminiIsolateOnSolidBg(obj, compressedImage, geminiApiKey, geminiImageModel, bgColor, perspectiveHint + separateLayersHint);
        }

        // 抵銷生成時的比例擠壓，必須在 trim 之前 —— trim 量到的 pixelWidth/Height
        // 決定回貼畫布的長寬比，先還原才不會把變形一路帶到畫布上。
        if (originalAR && originalAR > 0) {
            isolatedSrc = await restoreOriginalAspect(isolatedSrc, originalAR);
        }

        let transparent = isolatedSrc;

        // 原生透明：確認模型真的給了 alpha；沒給就落回下方一般去背
        let nativeAlphaOk = false;
        if (nativeAlpha) {
            const alpha = await measureAlpha(isolatedSrc);
            if (alpha && alpha.opaque < 0.002) {
                console.warn(`[magicLayer] "${obj.label}" 原生透明輸出幾乎全空，略過`, alpha);
                return null;
            }
            if (alpha && alpha.transparent >= 0.01) {
                nativeAlphaOk = true;
            } else {
                console.warn(`[magicLayer] "${obj.label}" 模型未回傳透明背景，改用一般去背`, alpha);
                onProgress?.(`↩️ ${obj.label}：模型未回傳透明背景，改用一般去背`);
            }
        }

        // ── 2b'：高精度邊緣（三角測量）──────────────────────────────────────
        // isolatedSrc 已經是「物件在純白底上」，等於白底版；只要再生一張黑底版，
        // 就能反解連續 alpha。髮絲/玻璃/煙霧會有真正的中間調而非硬邊，
        // 也不需要 uniformizeBackground 去「洗」底色（三角測量不在乎底色純不純）。
        // 代價：每個物件多一次生成。任何一步失敗就落回下方 BiRefNet/Chroma 主路。
        let triangulated = false;
        if (highPrecisionEdge) {
            try {
                // 防呆：隔離結果不見得真的是乾淨白底（模型可能加了陰影、漸層、
                // 或根本沒照做）。白底版不合格的話 α = 1-(W-K)/255 會整片算錯，
                // 先驗過再花那次黑底版生成，不合格就直接落回 BiRefNet。
                const plateCheck = await isCleanWhitePlate(isolatedSrc);
                if (!plateCheck.ok) {
                    console.warn(`[魔法分層/三角測量] ${obj.label} 隔離結果非乾淨白底，跳過`, plateCheck);
                    onProgress?.(`↩️ ${obj.label}：隔離底色不夠純（${plateCheck.reason}），改用一般去背`);
                    throw new Error('white-plate-check-failed');
                }
                onProgress?.(`✂️ 高精度邊緣：${obj.label}（生成黑底版）`);
                const blackPlate = await generateBlackPlateForLayer(
                    isolatedSrc, obj, detectedRatio, atlasKey, atlasModel, geminiApiKey, geminiImageModel,
                );
                if (blackPlate) {
                    const { src: matted, stats } = await triangulationMatte(isolatedSrc, blackPlate);
                    const trust = isMatteTrustworthy(stats);
                    console.log(`[魔法分層/三角測量] ${obj.label}`, stats, trust);
                    if (trust.ok) {
                        transparent = matted;
                        triangulated = true;
                    } else {
                        onProgress?.(`↩️ ${obj.label}：三角測量不可信（${trust.reason}），改用一般去背`);
                    }
                }
            } catch (e) {
                console.warn(`[魔法分層/三角測量] ${obj.label} 失敗，退回一般去背`, e);
            }
        }

        if (!triangulated && !nativeAlphaOk) {
            // 非原生透明模型（或原生透明失敗）：實色背景 → 軟體去背建立 Alpha。
            // 原生透明失敗時並未要求特定底色，同 Seedream 改用偵測值。
            const fallbackBgColor = atlasModel === 'seedream-v5-pro' || nativeAlpha
                ? await detectBackgroundColor(isolatedSrc)
                : bgColor.hex;
            isolatedSrc = await uniformizeBackground(isolatedSrc, fallbackBgColor, isTextLayer);
            const birefnetModel = selectBiRefNetModel(obj.edgeComplexity, obj.category);
            const method = useBiRefNet ? `BiRefNet(${birefnetModel})` : 'Chroma Key';
            onProgress?.(`✂️ 去背：${obj.label}（${method}）`);
            const birefnetTimeout = obj.edgeComplexity === 'complex' ? 180_000 : 120_000;
            if (useBiRefNet) {
                transparent = await withTimeout(
                    birefnetRemoveBg(isolatedSrc, falKey!, birefnetModel),
                    birefnetTimeout,
                    () => removeColorBackground(isolatedSrc, fallbackBgColor, isTextLayer),
                );
            } else {
                transparent = await removeColorBackground(isolatedSrc, fallbackBgColor, isTextLayer);
            }
        }

        // ── 2c：裁切透明邊緣 ──────────────────────────────────────────────────
        const trimmed = await trimTransparentPixels(transparent);

        return {
            base64:      trimmed.base64,
            cropRatioX:  trimmed.cropRatioX,
            cropRatioY:  trimmed.cropRatioY,
            cropRatioW:  trimmed.cropRatioW,
            cropRatioH:  trimmed.cropRatioH,
            pixelWidth:  trimmed.pixelWidth,
            pixelHeight: trimmed.pixelHeight,
            bboxW:       obj.bbox.w,
            bboxH:       obj.bbox.h,
            name:        obj.label,
            category:    obj.category,
            prompt:      obj.description,
            bbox:        obj.bbox,
        };
    } catch (e) {
        console.warn(`[magicLayer] Skip "${obj.label}":`, e);
        return null;
    }
}

// ── 路線 0：SAM2 精確輪廓遮罩 + 本機 LaMa 補背景 ─────────────────────────────
// 零 API 費用、真 inpaint（洞外像素完全不動）、不會畫框線。
// 遮罩優先序：本機 SAM2 → fal.ai SAM2 → bbox 矩形（單一物件失敗時退級）
// 模型未下載或物件面積過大（LaMa 512 推論會糊）→ 回傳 null 交給 GPT 路線
async function lamaBackgroundFill(
    imageBase64: string,
    objects: DetectedObject[],
    falKey: string | undefined,
    onProgress?: (msg: string) => void,
): Promise<string | null> {
    const { getModelStatus } = await import('./onnxModelCache');
    if (await getModelStatus('lama') !== 'ready') return null;

    // 面積門檻：bbox 總面積 > 35% 時大面積紋理延伸超出 LaMa 能力，交給 GPT 語意補圖
    const totalArea = objects.reduce((s, o) => s + o.bbox.w * o.bbox.h, 0);
    if (totalArea > 0.35) {
        console.info(`[magicLayer] 物件總面積 ${(totalArea * 100).toFixed(0)}% 過大，LaMa 跳過改走 GPT`);
        return null;
    }

    const semUtils = await import('../components/SemanticEditor/semanticLayerUtils');
    const dims = await getDims(imageBase64);
    if (!dims) return null;

    // ── 每個物件的精確輪廓遮罩 ──
    const masks: string[] = [];
    const localSam2Ready =
        (await getModelStatus('sam2_encoder')) === 'ready' &&
        (await getModelStatus('sam2_decoder')) === 'ready';

    if (localSam2Ready) {
        const { sam2EncodeInWorker, sam2DecodeInWorker, terminateSam2Worker } =
            await import('./sam2WorkerClient');
        try {
            onProgress?.('🧠 本機 SAM2 計算輪廓遮罩...');
            await sam2EncodeInWorker(imageBase64);
            for (const o of objects) {
                try {
                    const png = await sam2DecodeInWorker(
                        { bbox: { x: o.bbox.x * dims.w, y: o.bbox.y * dims.h, w: o.bbox.w * dims.w, h: o.bbox.h * dims.h } },
                        imageBase64,
                    );
                    masks.push(await semUtils.transparentPngToInpaintMask(png));
                } catch {
                    masks.push(await generateBboxMask(imageBase64, [o]));
                }
            }
        } finally {
            terminateSam2Worker(); // 釋放 SAM2 記憶體再跑 LaMa，降低峰值
        }
    } else if (falKey) {
        onProgress?.('✂️ fal.ai SAM2 計算輪廓遮罩...');
        const results = await Promise.all(objects.map(async o => {
            try {
                const png = await semUtils.sam2Segment(imageBase64, falKey, dims, { bbox: o.bbox });
                return await semUtils.transparentPngToInpaintMask(png);
            } catch {
                return generateBboxMask(imageBase64, [o]);
            }
        }));
        masks.push(...results);
    } else {
        for (const o of objects) masks.push(await generateBboxMask(imageBase64, [o]));
    }

    // ── 逐物件區域填補：小區域讓 512 推論解析度集中 → 填補銳利 ──
    let current = imageBase64;
    for (let i = 0; i < objects.length; i++) {
        if (!masks[i]) continue;
        onProgress?.(`🧹 LaMa 補背景 ${i + 1}/${objects.length}：${objects[i].label}`);
        current = await semUtils.lamaInpaintRegion(current, masks[i], objects[i].bbox);
    }
    return current;
}

/**
 * 原圖是否真的有「背景」可補。
 * 透明底的圖（去背過的角色、貼圖、Logo）把前景全部拿掉後什麼都不剩，硬補只會生出
 * 一張白底／亂畫的背景，白花一次生成。判準：圖上有明顯透明區域，且所有圖層框以外
 * 幾乎沒有不透明像素。讀不到像素（跨網域圖片）時保守回傳 true。
 */
export function magicLayerNeedsBackground(
    imageBase64: string,
    layers: Array<{ bbox: { x: number; y: number; w: number; h: number } }>,
): Promise<boolean> {
    return new Promise(resolve => {
        const img = new Image();
        img.onload = () => {
            try {
                const scale = Math.min(1, 256 / Math.max(img.naturalWidth, img.naturalHeight));
                const w = Math.max(1, Math.round(img.naturalWidth * scale));
                const h = Math.max(1, Math.round(img.naturalHeight * scale));
                const canvas = document.createElement('canvas');
                canvas.width = w; canvas.height = h;
                const ctx = canvas.getContext('2d')!;
                ctx.drawImage(img, 0, 0, w, h);
                const data = ctx.getImageData(0, 0, w, h).data;
                const total = w * h;
                let transparent = 0, opaqueOutside = 0;
                for (let y = 0; y < h; y++) {
                    for (let x = 0; x < w; x++) {
                        const alpha = data[(y * w + x) * 4 + 3];
                        if (alpha < 16) { transparent++; continue; }
                        if (alpha < 128) continue;
                        const rx = (x + 0.5) / w, ry = (y + 0.5) / h;
                        const inside = layers.some(({ bbox }) => rx >= bbox.x && rx <= bbox.x + bbox.w && ry >= bbox.y && ry <= bbox.y + bbox.h);
                        if (!inside) opaqueOutside++;
                    }
                }
                resolve(!(transparent / total >= 0.05 && opaqueOutside / total < 0.02));
            } catch {
                resolve(true);
            }
        };
        img.onerror = () => resolve(true);
        img.src = imageBase64;
    });
}

// ── 主要入口 ─────────────────────────────────────────────────────────────────
export async function gptLayerSegment(
    imageBase64: string,
    geminiApiKey: string,
    atlasKey: string | undefined,  // 可選：有則用 GPT Image 2，無則 Gemini fallback
    falKey?: string,
    onProgress?: (msg: string) => void,
    geminiImageModel = 'gemini-nano-banana-2.1',
    atlasModel: AtlasGenerationModel = 'gpt-image-2',
    options: Partial<MagicLayerOptions> = {},
    callbacks: MagicLayerExecutionCallbacks = {},
): Promise<LayerResult[]> {

    // Step 1：使用面板已確認的 plan；沒有 plan 時才在執行階段補分析。
    onProgress?.('🔍 載入已確認的分層規劃...');
    const plan = options.plan ?? await analyzeMagicLayerPlan(imageBase64, geminiApiKey, options);
    const objects: DetectedObject[] = plan.layers.map(layer => ({
        id: layer.id,
        label: layer.label,
        labelEn: layer.labelEn,
        category: layer.category,
        bgColor: layer.bgColor,
        edgeComplexity: layer.edgeComplexity,
        bbox: layer.bbox,
        description: layer.description,
    }));
    const bgMethod = falKey ? 'BiRefNet' : 'Chroma Key';
    onProgress?.(`✨ 偵測到 ${objects.length} 個元素，使用 ${bgMethod} 去背，平行處理中...`);

    // Step 2 & 3：物件提取（Promise.all 平行）+ 背景補全（同步開跑，互不等待）
    const labelsList = objects.map(o => `"${o.labelEn}" (${o.label})`).join(', ');
    const objectLocations = objects.map(o =>
        `${o.labelEn}: x=${Math.round(o.bbox.x * 100)}%, y=${Math.round(o.bbox.y * 100)}%, width=${Math.round(o.bbox.w * 100)}%, height=${Math.round(o.bbox.h * 100)}%`
    ).join('; ');

    // ⚡ 預處理：壓縮圖片 + 偵測比例 + 背景環境分析（三項並行，只做一次）
    onProgress?.('⚡ 預壓縮圖片、偵測比例、分析背景環境...');
    const [compressedImage, detectedRatio, bgDescription] = await Promise.all([
        compressForAtlas(imageBase64),
        // 必須帶 model：各模型支援的比例表不同（SEEDREAM_PRO_SIZES vs ATLAS_SIZES），
        // 不帶會用通用表算出該模型不支援的比例，API 只好自行改寫輸出尺寸。
        detectClosestRatio(imageBase64, atlasModel),
        analyzeBackground(imageBase64, geminiApiKey),
    ]);
    // 原圖長寬比：隔離輸出會被生成模型擠進它支援的比例，靠這個還原回來
    const origDimsForAR = await getDims(imageBase64);
    const originalAR = origDimsForAR ? origDimsForAR.w / origDimsForAR.h : undefined;

    // 背景補全：GPT Inpaint 優先（品質佳）；無 Atlas Key 或失敗才降級 Gemini
    onProgress?.('🗺️ 背景分析，準備補全...');
    const runBackground = async (): Promise<string | null> => {
        // 路線 0：SAM2 輪廓遮罩 + 本機 LaMa（免費、零框線、洞外像素不動、全解析度）
        try {
            const lamaResult = await lamaBackgroundFill(imageBase64, objects, falKey, onProgress);
            if (lamaResult) return lamaResult;
        } catch (e) {
            console.warn('[magicLayer] LaMa 補背景失敗，改走 GPT/Gemini', e);
        }
        if (atlasKey) {
            // 路線 1：全圖 + 指令移除（不挖洞）。
            // 挖洞 inpaint 會把場景切碎成瑞士起司，模型只能局部猜 → 補圖不連貫、沿洞緣畫框線；
            // 改給完整原圖讓模型理解整個場景，整張輸出「只剩背景」的版本，語意連貫性最好。
            // 底圖墊在所有物件圖層下方，全圖重繪的微漂移可接受。
            try {
                const removalPrompt = [
                    `Remove ALL of these foreground elements from this image: ${labelsList}.`,
                    `Their exact normalized bounding boxes are: ${objectLocations}. Remove only these regions and keep all other pixels unchanged.`,
                    'Output the SAME image with ONLY the background scene remaining.',
                    'Reconstruct the areas that were hidden behind the removed elements so the background continues naturally and seamlessly.',
                    'Keep the background composition, colors, lighting, textures and every detail EXACTLY as the original.',
                    'Do NOT add any new objects, people, text, watermarks, borders or frames.',
                    bgDescription ? `Background reference: ${bgDescription}` : '',
                ].filter(Boolean).join(' ');
                const result = await callAtlasImg2Img(
                    removalPrompt, atlasModel, atlasKey, compressedImage, 1, { ratio: detectedRatio },
                );
                if (result[0]) return result[0];
            } catch (e) {
                console.warn('[magicLayer] GPT 背景移除失敗，falling back to Gemini', e);
            }
        }
        return geminiInpaintBackground(compressedImage, objects, bgDescription, geminiApiKey, geminiImageModel)
            .catch(e => { console.warn('[magicLayer] Background failed:', e); return null; });
    };

    const TASK_TIMEOUT_MS = 15 * 60 * 1000;
    const withTimeout = async <T>(task: Promise<T>, label: string): Promise<T> => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
            return await Promise.race([
                task,
                new Promise<T>((_, reject) => {
                    timer = setTimeout(() => reject(new Error(`${label}超過 15 分鐘`)), TASK_TIMEOUT_MS);
                }),
            ]);
        } finally {
            if (timer) clearTimeout(timer);
        }
    };
    const runWithRetry = async <T>(factory: () => Promise<T>, label: string): Promise<T> => {
        let lastError: unknown;
        for (let attempt = 1; attempt <= 2; attempt++) {
            try {
                return await withTimeout(factory(), label);
            } catch (error) {
                lastError = error;
                if (attempt < 2) onProgress?.(`↻「${label}」失敗，單層重試中...`);
            }
        }
        throw lastError;
    };
    const mapWithConcurrency = async <T, R>(items: T[], limit: number, worker: (item: T, index: number) => Promise<R>): Promise<R[]> => {
        const results = new Array<R>(items.length);
        let cursor = 0;
        const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
            while (cursor < items.length) {
                const index = cursor++;
                results[index] = await worker(items[index], index);
            }
        });
        await Promise.all(runners);
        return results;
    };
    const bgPromise = (options.includeBackground === false
        ? Promise.resolve<string | null>(null)
        : runWithRetry(runBackground, '背景補全'))
        .catch(error => {
            callbacks.onLayerFailed?.('background', error instanceof Error ? error.message : '背景補全失敗');
            return null;
        });
    const backgroundLayerPromise = bgPromise.then(async bgResult => {
        if (!bgResult || options.includeBackground === false) return null;
        let bgSrc = bgResult;
        const origDims = await getDims(imageBase64);
        if (origDims) bgSrc = await coverCropToAspect(bgSrc, origDims.w / origDims.h);
        const backgroundLayer: LayerResult = {
            base64: bgSrc,
            cropRatioX: 0,
            cropRatioY: 0,
            cropRatioW: 1,
            cropRatioH: 1,
            name: '補全背景',
            category: 'SUBJECT',
            isBackground: true,
        };
        callbacks.onLayerComplete?.('background', backgroundLayer);
        return backgroundLayer;
    });

    // 前景任務最多同時執行三張；每張獨立 timeout、retry、完成通知。
    const extractTargets = options.backgroundOnly ? [] : objects;
    const objectResults = await mapWithConcurrency(extractTargets, 3, async (obj, i) => {
        try {
            onProgress?.(`🎨 提取第 ${i + 1}/${extractTargets.length} 層：${obj.label}`);
            const separateLayersHint = buildSeparateLayersHint(obj, objects);
            // B：附原圖 bbox 特寫當參考圖（視角、比例與字形錨點，本機裁切零成本）。
            // 原本只給 PRODUCT/TEXT；眼鏡這類 OBJECTS 同樣會被「轉正」，所以一律附上。
            let referenceCrop: string | undefined;
            if (atlasKey) {
                try {
                    const rawCrop = await cropBBoxWithPad(imageBase64, obj.bbox);
                    if (rawCrop) referenceCrop = await compressForAtlas(rawCrop, 768, 0.9, false);
                } catch { /* 參考圖失敗不影響主流程 */ }
            }
            let result = await runWithRetry(() => extractOneLayer(
                obj, compressedImage, detectedRatio, atlasKey, atlasModel, falKey,
                geminiApiKey, geminiImageModel, onProgress, referenceCrop,
                options.highPrecisionEdge,

                originalAR,
                separateLayersHint,
            ), obj.label);
            const isUsable = (r: LayerResult | null): r is LayerResult =>
                !!r &&
                r.base64.startsWith('data:image') &&
                r.cropRatioW * r.cropRatioH >= 0.0004 &&
                (r.pixelWidth ?? 16) >= 12 &&
                (r.pixelHeight ?? 16) >= 12;

            if (!isUsable(result)) {
                onProgress?.(`↻「${obj.label}」品質檢查未通過，單層重試中...`);
                result = await withTimeout(extractOneLayer(
                    obj, compressedImage, detectedRatio, atlasKey, atlasModel,
                    falKey, geminiApiKey, geminiImageModel, onProgress, referenceCrop,
                    options.highPrecisionEdge,

                    originalAR,
                    separateLayersHint,
                ), obj.label);
            }
            // 重試後仍不可用 → 必須明確回報失敗。舊版直接 return null，不丟例外也不
            // 呼叫 onLayerFailed，於是：畫布上那個「XXX處理中」的透明佔位元素永遠
            // 不會被移除（看起來就是憑空多一層），完成 toast 的失敗數也是 0。
            if (!isUsable(result)) {
                callbacks.onLayerFailed?.(obj.id, `「${obj.label}」重試後仍未通過品質檢查`);
                return null;
            }
            callbacks.onLayerComplete?.(obj.id, result);
            return result;
        } catch (error) {
            const message = error instanceof Error ? error.message : '圖層提取失敗';
            callbacks.onLayerFailed?.(obj.id, message);
            return null;
        }
    });

    // 等背景補全結果
    onProgress?.('🌄 等待背景補全完成...');
    const backgroundLayer = await backgroundLayerPromise;

    // 組合結果（背景放首位）
    const layers: LayerResult[] = [];

    if (backgroundLayer) layers.push(backgroundLayer);

    for (const r of objectResults) {
        if (r) layers.push(r);
    }

    if (layers.length === 0) throw new Error('所有圖層提取均失敗');
    return layers;
}
