/**
 * Nano Banana 3 原生能力（純 TypeScript，無 React 依賴）
 *
 * 原生放大／遮罩重繪／拆圖層。官方（AI Studio，API Key 用戶）的範例全部走
 * Interactions API（ai.interactions.create），故這裡照官方範例格式組請求：
 *  - 圖片輸入：{ type:'image', data, mime_type, annotations:[{ type:'image_metadata', reference_type }] }
 *  - 輸出：steps 中 type==='model_output' 的 image 區塊，依序（拆層為由下到上）
 * 這些任務耗時較長（官方建議 ≥300 秒），統一用長逾時。
 *
 * 呼叫端先用 getGeminiImageCaps() 確認模型支援，失敗時由呼叫端退回既有流程。
 */
import { newGenAI } from '../geminiClient';
import { GEMINI_IMAGE_MODEL, getGeminiImageCaps } from '../geminiImageModels';
import { callGeminiWithRetry, hasTransparency, loadImage } from '../../utils/helpers';

const LONG_TIMEOUT_MS = 300_000;

type RefType = 'base_image' | 'mask';

function splitDataUrl(dataUrl: string): { data: string; mime: string } {
    const [header, data] = dataUrl.split(',');
    return { data, mime: header.match(/data:(.*?);base64/)?.[1] || 'image/png' };
}

function imageInput(dataUrl: string, ref?: RefType) {
    const { data, mime } = splitDataUrl(dataUrl);
    return {
        type: 'image' as const,
        data,
        mime_type: mime,
        ...(ref ? { annotations: [{ type: 'image_metadata' as const, reference_type: ref }] } : {}),
    };
}

/** 送出一次 Nano Banana 3 Interaction，回傳所有輸出圖（data URL，依回傳順序） */
async function runImageInteraction(apiKey: string, params: {
    model?: string;
    input: any[];
    responseFormat: Record<string, unknown>;
    generationConfig?: Record<string, unknown>;
}): Promise<string[]> {
    const ai = newGenAI(apiKey);
    const res: any = await callGeminiWithRetry(() => ai.interactions.create({
        model: params.model || GEMINI_IMAGE_MODEL.nb3,
        input: params.input,
        response_format: { type: 'image', ...params.responseFormat },
        ...(params.generationConfig ? { generation_config: params.generationConfig } : {}),
        // 不在 Google 端留存（預設會存 7 天）；這些都是單次任務，不需要接續對話
        store: false,
    } as any, { timeout_ms: LONG_TIMEOUT_MS }));

    const out: string[] = [];
    for (const step of res?.steps ?? []) {
        if (step?.type !== 'model_output') continue;
        for (const c of step.content ?? []) {
            if (c?.type === 'image' && c.data) out.push(`data:${c.mime_type || 'image/png'};base64,${c.data}`);
        }
    }
    if (out.length === 0 && res?.output_image?.data) {
        out.push(`data:${res.output_image.mime_type || 'image/png'};base64,${res.output_image.data}`);
    }
    return out;
}

function canvasOf(w: number, h: number) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return { canvas: c, ctx: c.getContext('2d')! };
}

// ─────────────────────────── 原生放大 ───────────────────────────

const SIZE_PX: Record<'2K' | '4K' | '8K', number> = { '2K': 2048, '4K': 4096, '8K': 8192 };

/** 依目標長邊挑原生放大檔位；8K 需要 2K 等級輸入，否則退到 4K */
export function pickUpscaleSize(sourceLongSide: number, factor: number): '2K' | '4K' | '8K' {
    const need = sourceLongSide * factor;
    let size: '2K' | '4K' | '8K' = need <= SIZE_PX['2K'] ? '2K' : need <= SIZE_PX['4K'] ? '4K' : '8K';
    if (size === '8K' && sourceLongSide < 1536) size = '4K';
    return size;
}

/**
 * 原生放大：不需 prompt、不改內容，輸出長邊到 2K／4K／8K。
 * 來源有透明時要求透明輸出（PNG）。
 */
export async function nb3NativeUpscale(
    src: string,
    factor: number,
    engine: { apiKey: string; model?: string },
): Promise<{ src: string; size: '2K' | '4K' | '8K' }> {
    const img = await loadImage(src);
    const size = pickUpscaleSize(Math.max(img.naturalWidth, img.naturalHeight), factor);
    const transparent = await hasTransparency(src).catch(() => false);
    const [result] = await runImageInteraction(engine.apiKey, {
        model: engine.model,
        input: [imageInput(src)], // 官方規定：放大不可帶文字
        responseFormat: { image_size: size, mime_type: 'image/png', ...(transparent ? { background: 'transparent' } : {}) },
        generationConfig: { image_config: { task: 'upscale' } },
    });
    if (!result) throw new Error('Nano Banana 3 未回傳放大結果');
    return { src: result, size };
}

// ─────────────────────────── 遮罩重繪 ───────────────────────────

/**
 * 底圖＋黑白遮罩局部重繪（白＝重畫、黑＝保留）。
 *
 * 官方限制：底圖需不透明、長邊在 2K 預算內、遮罩為同尺寸無損 PNG 且至少一個白點。
 * 為了不動到遮罩外的像素，結果只取遮罩範圍（羽化）貼回原始解析度的原圖。
 *
 * @param maskSrc 白色＝要改的區域（任意尺寸，會縮放對齊底圖）
 */
export async function nb3MaskEdit(
    baseSrc: string,
    maskSrc: string,
    prompt: string,
    engine: { apiKey: string; model?: string },
    opts: {
        featherPx?: number;
        /**
         * 實驗性：參考圖以「一般圖片」（不加 base_image／mask 標記）接在遮罩後一起送。
         * 官方範例沒有這種組合，效果需實測；失敗時由呼叫端退回 nb3GenericMaskEdit。
         */
        references?: string[];
    } = {},
): Promise<string> {
    const base = await loadImage(baseSrc);
    const mask = await loadImage(maskSrc);
    const W = base.naturalWidth, H = base.naturalHeight;
    const scale = Math.min(1, 2048 / Math.max(W, H));
    const w = Math.max(1, Math.round(W * scale)), h = Math.max(1, Math.round(H * scale));

    // 底圖：壓成不透明（透明處鋪白）並縮到 2K 預算內
    const b = canvasOf(w, h);
    b.ctx.fillStyle = '#ffffff';
    b.ctx.fillRect(0, 0, w, h);
    b.ctx.drawImage(base, 0, 0, w, h);

    // 遮罩：同尺寸、二值化（> 127 視為白）
    const m = canvasOf(w, h);
    m.ctx.drawImage(mask, 0, 0, w, h);
    const md = m.ctx.getImageData(0, 0, w, h);
    let white = 0;
    for (let i = 0; i < md.data.length; i += 4) {
        const lum = (md.data[i] + md.data[i + 1] + md.data[i + 2]) / 3;
        const on = lum > 127 && md.data[i + 3] > 127;
        if (on) white++;
        const v = on ? 255 : 0;
        md.data[i] = md.data[i + 1] = md.data[i + 2] = v;
        md.data[i + 3] = 255;
    }
    if (white === 0) throw new Error('遮罩是空的：請先塗出要重繪的區域');
    m.ctx.putImageData(md, 0, 0);
    const refs = (opts.references ?? []).slice(0, 6);

    const [edited] = await runImageInteraction(engine.apiKey, {
        model: engine.model,
        input: [
            imageInput(b.canvas.toDataURL('image/png'), 'base_image'),
            imageInput(m.canvas.toDataURL('image/png'), 'mask'),
            ...refs.map(r => imageInput(r)),
            { type: 'text', text: (prompt || 'Fill the masked area so it blends seamlessly with the surrounding image.') + (refs.length > 0 ? `\n\n${NB3_REF_HINT}` : '') },
        ],
        responseFormat: { mime_type: 'image/png' },
    });
    if (!edited) throw new Error('Nano Banana 3 未回傳重繪結果');

    // 只把遮罩範圍貼回原圖（原解析度），遮罩外完全不動
    const editedImg = await loadImage(edited);
    const out = canvasOf(W, H);
    out.ctx.drawImage(base, 0, 0, W, H);
    const feather = opts.featherPx ?? Math.max(2, Math.round(Math.max(W, H) / 400));
    // 遮罩是黑白（不透明），destination-in 需要 alpha → 先轉成羽化的 alpha 遮罩
    const alphaMask = canvasOf(W, H);
    alphaMask.ctx.filter = `blur(${feather}px)`;
    alphaMask.ctx.drawImage(m.canvas, 0, 0, W, H);
    const ad = alphaMask.ctx.getImageData(0, 0, W, H);
    for (let i = 0; i < ad.data.length; i += 4) { ad.data[i + 3] = ad.data[i]; }
    alphaMask.ctx.putImageData(ad, 0, 0);
    const patch2 = canvasOf(W, H);
    patch2.ctx.drawImage(editedImg, 0, 0, W, H);
    patch2.ctx.globalCompositeOperation = 'destination-in';
    patch2.ctx.drawImage(alphaMask.canvas, 0, 0);
    out.ctx.drawImage(patch2.canvas, 0, 0);
    // 原圖本來有透明 → 保留原 alpha（重繪區也跟著原輪廓）
    if (await hasTransparency(baseSrc).catch(() => false)) {
        out.ctx.globalCompositeOperation = 'destination-in';
        out.ctx.drawImage(base, 0, 0, W, H);
    }
    return out.canvas.toDataURL('image/png');
}

const NB3_REF_HINT = 'The additional images after the mask are visual references only. Use them to guide what is drawn inside the masked area (subject, style, materials, colors). Do not copy their backgrounds, framing or text, and do not make a collage.';

/** 實驗開關：參考圖也走 NB3 原生遮罩（預設關；在局部重繪視窗／節點勾選） */
export const NB3_MASK_REFS_STORAGE_KEY = 'yohaku_nb3_mask_refs';
export function getNb3MaskRefsExperimental(): boolean {
    try { return localStorage.getItem(NB3_MASK_REFS_STORAGE_KEY) === '1'; } catch { return false; }
}
export function setNb3MaskRefsExperimental(on: boolean) {
    try { localStorage.setItem(NB3_MASK_REFS_STORAGE_KEY, on ? '1' : '0'); } catch { /* ignore */ }
}

/**
 * 通用路線：原圖＋遮罩＋參考圖一起用 generateContent 送給 Nano Banana 3（或其他 Gemini 生圖模型）。
 * 參考圖支援度最好；代價是模型會整張重畫，遮罩外可能有輕微變動。
 */
export async function nb3GenericMaskEdit(
    baseSrc: string,
    maskSrc: string,
    prompt: string,
    references: string[],
    engine: { apiKey: string; model?: string },
): Promise<string> {
    const part = (src: string) => { const { data, mime } = splitDataUrl(src); return { inlineData: { data, mimeType: mime } }; };
    const edit = prompt.trim() || (references.length > 0
        ? 'Reconstruct the WHITE region using the reference images as guidance.'
        : 'Reconstruct the WHITE region so it blends seamlessly with the surrounding image.');
    const text = `You are provided with an original photo (IMAGE 1) and a black-and-white mask (IMAGE 2). WHITE = the region to change. BLACK = keep the scene essentially the same — only very subtle adjustments for consistency are allowed there.

Within the WHITE region, apply this change: ${edit}
Match the surrounding lighting, color temperature, perspective and texture so the edit feels native. Render the full image.${references.length > 0 ? `\n\nThe images after IMAGE 2 are visual references only. ${NB3_REF_HINT.replace('The additional images after the mask are visual references only. ', '')}` : ''}`;
    const ai = newGenAI(engine.apiKey);
    const res: any = await callGeminiWithRetry(() => ai.models.generateContent({
        model: engine.model || GEMINI_IMAGE_MODEL.nb3,
        contents: { parts: [part(baseSrc), part(maskSrc), ...references.slice(0, 6).map(part), { text }] },
    }));
    for (const p of res?.candidates?.[0]?.content?.parts ?? []) {
        if (p?.inlineData?.data) return `data:${p.inlineData.mimeType || 'image/png'};base64,${p.inlineData.data}`;
    }
    throw new Error('Nano Banana 3 未回傳重繪結果');
}

// ─────────────────────────── 拆圖層 ───────────────────────────

/** NB3 支援的比例中，與來源最接近的一個（拆層要求全畫布對位，比例要盡量貼近） */
function closestNb3Ratio(w: number, h: number): string {
    const caps = getGeminiImageCaps(GEMINI_IMAGE_MODEL.nb3)!;
    const target = Math.log(w / h);
    let best = '1:1', bestD = Infinity;
    for (const r of caps.aspectRatios) {
        const [a, b] = r.split(':').map(Number);
        const d = Math.abs(Math.log(a / b) - target);
        if (d < bestD) { bestD = d; best = r; }
    }
    return best;
}

export interface Nb3LayerResult {
    /** 由下到上；第 0 層為補好的背景（不透明），其餘為透明主體層 */
    layers: string[];
    width: number;
    height: number;
}

/**
 * 一次呼叫拆成全畫布對位圖層（官方：3–6 層，第 0 層為補好的背景）。
 * 回傳層會縮放回來源像素尺寸，直接疊回畫布即可對齊。
 */
export async function nb3DecomposeLayers(
    src: string,
    engine: { apiKey: string; model?: string },
    opts: { layerCount?: number; hint?: string; includeBackground?: boolean } = {},
): Promise<Nb3LayerResult> {
    const raw = await decomposeRaw(src, engine, opts);
    const fg = raw.dedupedFg.filter((l): l is string => l !== null);
    const result = opts.includeBackground === false ? fg : [raw.background, ...fg];
    return { layers: result, width: raw.width, height: raw.height };
}

/** 拆層原始結果：背景＋去重後的前景（被移除的層以 null 佔位，保留與模型輸出的位置對應） */
async function decomposeRaw(
    src: string,
    engine: { apiKey: string; model?: string },
    opts: { layerCount?: number; hint?: string },
): Promise<{ background: string; dedupedFg: Array<string | null>; compositeIdx: Set<number>; width: number; height: number }> {
    const img = await loadImage(src);
    const W = img.naturalWidth, H = img.naturalHeight;
    const n = Math.min(6, Math.max(3, Math.round(opts.layerCount ?? 4)));
    const prompt = [
        `Decompose this image into ${n} separate full-canvas registered layers, keeping every element at its EXACT original pixel coordinates, scale and rotation.`,
        'Layer 0 is the background with the removed subjects naturally inpainted; layers 1+ are the main subjects/elements on fully transparent backgrounds (RGBA), ordered back to front.',
        'Do not redraw, restyle, recolor or move anything; the layers stacked together must reproduce the original image.',
        // NB3 會重新畫每一層，常把淡彩／低彩度的原圖畫成高對比（頭髮變黑、食物變深）→ 明確要求色調照抄
        'COLOR FIDELITY IS CRITICAL: copy every pixel\'s color exactly as it appears in the source — same hue, saturation, brightness and contrast.',
        'Keep the original\'s overall tonal look (e.g. soft, faded, pastel, low-saturation or washed-out colors stay exactly that way). Do not enhance, darken, deepen shadows, add contrast, vivify or "correct" colors, and do not replace light tones with darker realistic ones (hair, skin, food, fabric, sky).',
        'Preserve the original art style, line work, texture and medium; each layer must look like a cut-out from the source, not a re-rendering.',
        'Edge pixels of each foreground layer must keep the element\'s own colors (no colored matte, halo or fringe).',
        'Each element must appear in exactly ONE layer. Never output a combined, merged or group layer that repeats elements already given their own layer.',
        opts.hint ? `Separation guidance: ${opts.hint}` : '',
    ].filter(Boolean).join(' ');

    const layers = await runImageInteraction(engine.apiKey, {
        model: engine.model,
        input: [imageInput(src), { type: 'text', text: prompt }],
        // 官方：拆層不可設 background=transparent（會讓背景層也變透明）
        responseFormat: { mime_type: 'image/png', image_size: '2K', aspect_ratio: closestNb3Ratio(W, H) },
        generationConfig: { thinking_level: 'high' },
    });
    if (layers.length < 2) throw new Error('Nano Banana 3 未回傳圖層');

    // 對齊回來源尺寸（模型輸出是 2K 檔位）
    const resized = await Promise.all(layers.map(async (l) => {
        const li = await loadImage(l);
        if (li.naturalWidth === W && li.naturalHeight === H) return l;
        const c = canvasOf(W, H);
        c.ctx.drawImage(li, 0, 0, W, H);
        return c.canvas.toDataURL('image/png');
    }));
    // 除錯：在主控台設 window.__nb3Debug = [] 可保留模型原始輸出（去色邊／去重之前）
    const dbg = (globalThis as any).__nb3Debug;
    if (Array.isArray(dbg)) dbg.push({ hint: opts.hint, layers: resized });
    // 前景層邊緣常帶模型想像底色的溢色（實測為藍色）→ 反推底色並扣除
    const cleanFg = await Promise.all(resized.slice(1).map((l, i) => defringeLayer(l, `第 ${i + 1} 層`)));
    // 模型偶爾多回一張「整組前景合併」的圖層（例：人物＋桌子＋招牌一起），與單獨的層重複 → 去重
    const { layers: dedupedFg, compositeIdx } = await dedupeForegroundLayers(cleanFg, W, H);
    return { background: resized[0], dedupedFg, compositeIdx, width: W, height: H };
}

// ─────────────────── 前景層邊緣淨化（去溢色） ───────────────────
//
// 推測模型是把物件「想像」在某個純色底（實測多為藍色）上再算透明度：
//   看到的顏色 C = α·F（物件真正的顏色）+ (1−α)·K（底色）
// 先從這層自己的邊緣反推出 K，再用 F = (C − (1−α)·K) / α 把底色扣掉。
// 只扣掉混進來的底色，玻璃、煙霧、髮絲等本來就半透明的東西會保留原本的顏色。
// 找不到一致的底色（＝沒有溢色）就整層不動。

const ALPHA_EMPTY = 16;    // 官方建議：alpha < 16 視為空
const ALPHA_SOLID = 250;
const KEY_MIN_SAMPLES = 40;
const KEY_MAX_SPREAD = 45;  // 各樣本反推的底色與中位數的平均差距上限（0–255）
const KEY_MIN_EFFECT = 25;  // 底色與物件顏色差距太小 → 扣不扣都一樣，跳過
const RING_KEY_DIST = 70;   // 外圈不透明像素與底色夠接近才視為溢色線

const colorDist = (a: ArrayLike<number>, b: ArrayLike<number>) =>
    (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2])) / 3;

const median = (arr: number[]) => {
    if (arr.length === 0) return 0;
    const s = [...arr].sort((x, y) => x - y);
    return s[s.length >> 1];
};

export interface DefringeStats {
    /** 反推出的底色；null＝沒有偵測到一致的溢色 */
    key: [number, number, number] | null;
    unmixed: number;
    ringFixed: number;
}

/** 對 ImageData 就地去溢色（純函式，方便測試） */
export function defringeImageData(d: Uint8ClampedArray, W: number, H: number): DefringeStats {
    const N = W * H;
    const stats: DefringeStats = { key: null, unmixed: 0, ringFixed: 0 };
    let hasAlpha = false;
    for (let i = 0; i < N; i++) {
        const a = d[i * 4 + 3];
        if (a < 255) hasAlpha = true;
        if (a < ALPHA_EMPTY) d[i * 4 + 3] = 0;
    }
    if (!hasAlpha) return stats; // 不透明圖不處理

    // 邊界旗標：0＝一般、1＝半透明、2＝2px 內碰到非實心像素的不透明外圈
    const edge = new Uint8Array(N);
    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            const i = y * W + x;
            const a = d[i * 4 + 3];
            if (a === 0) continue;
            if (a < ALPHA_SOLID) { edge[i] = 1; continue; }
            for (let k = 1; k <= 2 && !edge[i]; k++) {
                if ((x - k >= 0 && d[(i - k) * 4 + 3] < ALPHA_SOLID) || (x + k < W && d[(i + k) * 4 + 3] < ALPHA_SOLID)
                    || (y - k >= 0 && d[(i - k * W) * 4 + 3] < ALPHA_SOLID) || (y + k < H && d[(i + k * W) * 4 + 3] < ALPHA_SOLID)) edge[i] = 2;
            }
        }
    }

    /** 附近「物件內部」實心像素的加權平均色（估物件真正的顏色） */
    const interior = (x: number, y: number, R: number): [number, number, number] | null => {
        let sr = 0, sg = 0, sb = 0, sw = 0;
        for (let dy = -R; dy <= R; dy++) {
            const yy = y + dy; if (yy < 0 || yy >= H) continue;
            for (let dx = -R; dx <= R; dx++) {
                const xx = x + dx; if (xx < 0 || xx >= W) continue;
                const j = yy * W + xx;
                if (edge[j] !== 0 || d[j * 4 + 3] < ALPHA_SOLID) continue;
                const w = 1 / (dx * dx + dy * dy || 1);
                sr += d[j * 4] * w; sg += d[j * 4 + 1] * w; sb += d[j * 4 + 2] * w; sw += w;
            }
        }
        return sw > 0 ? [sr / sw, sg / sw, sb / sw] : null;
    };

    // 1. 反推底色 K：取「貼著實心區」的半透明像素，K_i = (C − α·F̂) / (1 − α)
    const semi: number[] = [];
    for (let i = 0; i < N; i++) if (edge[i] === 1) semi.push(i);
    const stride = Math.max(1, Math.floor(semi.length / 6000));
    const kr: number[] = [], kg: number[] = [], kb: number[] = [];
    const effects: number[] = [];
    for (let s = 0; s < semi.length; s += stride) {
        const i = semi[s];
        const a = d[i * 4 + 3] / 255;
        if (a > 0.85) continue; // 太不透明：底色占比小，反推誤差大
        const F = interior(i % W, (i / W) | 0, 4);
        if (!F) continue;
        const k = 1 - a;
        const K = [0, 1, 2].map(c => Math.max(0, Math.min(255, (d[i * 4 + c] - a * F[c]) / k)));
        kr.push(K[0]); kg.push(K[1]); kb.push(K[2]);
        effects.push(colorDist(K, F));
    }
    if (kr.length < KEY_MIN_SAMPLES) return stats;
    const key: [number, number, number] = [median(kr), median(kg), median(kb)];
    const spread = median(kr.map((_, n) => colorDist([kr[n], kg[n], kb[n]], key)));
    if (spread > KEY_MAX_SPREAD || median(effects) < KEY_MIN_EFFECT) return stats; // 沒有一致的溢色
    stats.key = key;

    // 2. 半透明像素：扣掉底色 F = (C − (1−α)·K) / α
    for (let i = 0; i < N; i++) {
        if (edge[i] !== 1) continue;
        const p = i * 4;
        const a = d[p + 3] / 255;
        const k = 1 - a;
        const F = [0, 1, 2].map(c => (d[p + c] - k * key[c]) / a);
        // α 很低時公式會放大雜訊：超出範圍太多代表估計不可靠 → 改用附近物件顏色
        const overshoot = Math.max(...F.map(v => Math.max(0, v - 255, -v)));
        const fallback = overshoot > 60 ? interior(i % W, (i / W) | 0, 6) : null;
        const out = fallback ?? F;
        d[p] = Math.max(0, Math.min(255, out[0]));
        d[p + 1] = Math.max(0, Math.min(255, out[1]));
        d[p + 2] = Math.max(0, Math.min(255, out[2]));
        stats.unmixed++;
    }

    // 3. 外圈不透明溢色線：顏色接近底色、而內部不像底色 → 換成內部顏色
    for (let i = 0; i < N; i++) {
        if (edge[i] !== 2) continue;
        const p = i * 4;
        if (colorDist([d[p], d[p + 1], d[p + 2]], key) > RING_KEY_DIST) continue;
        const F = interior(i % W, (i / W) | 0, 4) ?? interior(i % W, (i / W) | 0, 8);
        if (!F || colorDist(F, key) <= RING_KEY_DIST) continue; // 物件本身就是這個顏色 → 不動
        d[p] = F[0]; d[p + 1] = F[1]; d[p + 2] = F[2];
        stats.ringFixed++;
    }
    return stats;
}

/** 對一張前景層去溢色（見 defringeImageData） */
export async function defringeLayer(src: string, tag = ''): Promise<string> {
    const img = await loadImage(src);
    const W = img.naturalWidth, H = img.naturalHeight;
    const { canvas, ctx } = canvasOf(W, H);
    ctx.drawImage(img, 0, 0);
    const id = ctx.getImageData(0, 0, W, H);
    const st = defringeImageData(id.data, W, H);
    if (st.key) console.info(`[NB3 拆層] ${tag}偵測到邊緣溢色 rgb(${st.key.map(Math.round).join(',')})，已修正 ${st.unmixed} 個半透明像素、${st.ringFixed} 個外圈像素`);
    ctx.putImageData(id, 0, 0);
    return canvas.toDataURL('image/png');
}

// ─────────────────── 前景層去重（合併層／重複層） ───────────────────

const DEDUPE_GRID = 256;
const COVER_RATIO = 0.8;      // A 蓋住 B 的 80% 以上視為「包含」
const DUP_IOU = 0.85;         // 兩層幾乎一樣
const MIN_REMAIN_RATIO = 0.12; // 合併層扣掉重複後剩不到 12% → 整層丟掉

/** 低解析 alpha 遮罩（判斷重疊用） */
async function lowResAlpha(src: string, W: number, H: number) {
    const s = Math.min(1, DEDUPE_GRID / Math.max(W, H));
    const w = Math.max(1, Math.round(W * s)), h = Math.max(1, Math.round(H * s));
    const { ctx } = canvasOf(w, h);
    ctx.drawImage(await loadImage(src), 0, 0, w, h);
    const d = ctx.getImageData(0, 0, w, h).data;
    const m = new Uint8Array(w * h);
    let area = 0;
    for (let i = 0; i < m.length; i++) if (d[i * 4 + 3] > 32) { m[i] = 1; area++; }
    return { m, area };
}

/**
 * 去掉重複的前景層：
 *  - 幾乎一樣的兩層（IoU ≥ 85%）只留前面那層
 *  - 一層同時「包含」兩層以上其他層 → 視為合併層：扣掉其他層已有的像素，只留它獨有的部分；
 *    剩太少就整層丟掉
 * 被移除的層回傳 null（保留位置），由呼叫端決定如何對應規劃標籤。
 */
export async function dedupeForegroundLayers(
    layers: string[], W: number, H: number,
): Promise<{ layers: Array<string | null>; compositeIdx: Set<number> }> {
    if (layers.length < 2) return { layers, compositeIdx: new Set() };
    const masks = await Promise.all(layers.map(l => lowResAlpha(l, W, H)));
    const inter = (a: Uint8Array, b: Uint8Array) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] && b[i]) n++; return n; };

    const drop = new Set<number>();
    const composites = new Map<number, number[]>(); // 合併層 → 被它包含的層
    for (let i = 0; i < layers.length; i++) {
        const A = masks[i];
        if (A.area === 0) continue;
        const covered: number[] = [];
        for (let j = 0; j < layers.length; j++) {
            if (j === i || drop.has(j)) continue;
            const B = masks[j];
            if (B.area === 0) continue;
            const ab = inter(A.m, B.m);
            const iou = ab / (A.area + B.area - ab);
            if (iou >= DUP_IOU) { if (j < i) { drop.add(i); break; } continue; }
            if (ab / B.area >= COVER_RATIO && A.area > B.area * 1.2) covered.push(j);
        }
        if (!drop.has(i) && covered.length >= 2) composites.set(i, covered);
    }

    const out = [...layers];
    for (const [i, covered] of composites) {
        const others = covered.filter(j => !drop.has(j) && !composites.has(j));
        if (others.length < 2) continue;
        // 全解析度扣除：其他層的 alpha 稍微外擴後挖掉，避免留下描邊殘影
        const cut = canvasOf(W, H);
        cut.ctx.filter = 'blur(2px)';
        for (const j of others) cut.ctx.drawImage(await loadImage(layers[j]), 0, 0, W, H);
        cut.ctx.filter = 'none';
        const cd = cut.ctx.getImageData(0, 0, W, H);
        for (let k = 3; k < cd.data.length; k += 4) cd.data[k] = cd.data[k] > 10 ? 255 : 0;
        cut.ctx.putImageData(cd, 0, 0);

        const res = canvasOf(W, H);
        res.ctx.drawImage(await loadImage(layers[i]), 0, 0, W, H);
        res.ctx.globalCompositeOperation = 'destination-out';
        res.ctx.drawImage(cut.canvas, 0, 0);
        const remainSrc = res.canvas.toDataURL('image/png');
        const remain = await lowResAlpha(remainSrc, W, H);
        if (remain.area < masks[i].area * MIN_REMAIN_RATIO) drop.add(i);
        else out[i] = remainSrc;
        console.info(`[NB3 拆層] 第 ${i + 1} 層是合併層（包含 ${others.length} 個其他層），${drop.has(i) ? '已移除' : '只保留獨有部分'}`);
    }
    const compositeIdx = new Set([...composites.keys()].filter(i => !drop.has(i)));
    return { layers: out.map((l, i) => (drop.has(i) ? null : l)), compositeIdx };
}

// ─────────────────── 轉成魔法分層的圖層格式 ───────────────────

/** 一次拆層能要求的前景層數（官方：總共 3–6 層，含背景） */
export const NB3_MIN_FOREGROUND = 2;
export const NB3_MAX_FOREGROUND = 5;

/** 把全畫布透明圖層裁到內容外框；全透明（空層）回傳 null */
async function trimToContent(src: string, W: number, H: number) {
    const img = await loadImage(src);
    const { canvas, ctx } = canvasOf(W, H);
    ctx.drawImage(img, 0, 0, W, H);
    const d = ctx.getImageData(0, 0, W, H).data;
    let minX = W, minY = H, maxX = -1, maxY = -1;
    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            if (d[(y * W + x) * 4 + 3] > 8) {
                if (x < minX) minX = x; if (x > maxX) maxX = x;
                if (y < minY) minY = y; if (y > maxY) maxY = y;
            }
        }
    }
    if (maxX < 0) return null;
    const w = maxX - minX + 1, h = maxY - minY + 1;
    const out = canvasOf(w, h);
    out.ctx.drawImage(canvas, minX, minY, w, h, 0, 0, w, h);
    return { src: out.canvas.toDataURL('image/png'), x: minX, y: minY, w, h };
}

// ─────────────────── 對位：把重新生成的圖層對回原圖 ───────────────────

const REG_RES = 256;          // 比對用的低解析度長邊
const REG_SAMPLES = 500;
const REG_SCALE_MIN = 0.6, REG_SCALE_MAX = 1.4;
const REG_MAX_SHIFT = 0.25;   // 中心最多偏移畫面的 25%
const REG_MIN_GAIN_RATIO = 0.25; // 吻合度至少改善 25%
const REG_SINGLE_OBJECT = 0.9;   // 最大連通塊占全部不透明像素的比例

/** 低解析 alpha 的最大連通塊比例（8 連通，alpha > 32） */
function largestComponentRatio(d: Uint8ClampedArray, w: number, h: number): number {
    const on = new Uint8Array(w * h);
    let total = 0;
    for (let i = 0; i < w * h; i++) if (d[i * 4 + 3] > 32) { on[i] = 1; total++; }
    if (total === 0) return 0;
    const seen = new Uint8Array(w * h);
    let largest = 0;
    const stack: number[] = [];
    for (let i = 0; i < w * h; i++) {
        if (!on[i] || seen[i]) continue;
        let size = 0;
        seen[i] = 1; stack.push(i);
        while (stack.length) {
            const p = stack.pop()!;
            size++;
            const x = p % w, y = (p / w) | 0;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                const xx = x + dx, yy = y + dy;
                if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
                const q = yy * w + xx;
                if (on[q] && !seen[q]) { seen[q] = 1; stack.push(q); }
            }
        }
        if (size > largest) largest = size;
    }
    return largest / total;
}
const REG_MIN_GAIN = 3;       // 至少要比原位置吻合這麼多（0–60 的平均色差）才套用（另有比例門檻）
const REG_MAX_SCORE = 30;     // 最佳結果本身也要夠吻合，避免對到不相干的地方

type Trimmed = { src: string; x: number; y: number; w: number; h: number };

/**
 * 在縮放 0.6–1.4 倍、中心位移 ≤ 25% 的範圍內，找出這層跟原圖最吻合的位置（色差截斷在 60，
 * 被遮住、由模型補畫的部分對不上也不會主導結果）。明顯更好才套用，否則維持原位。
 */
export async function registerLayerToSource(t: Trimmed, srcImg: HTMLImageElement, W: number, H: number): Promise<Trimmed> {
    const f = REG_RES / Math.max(W, H);
    const sw = Math.max(1, Math.round(W * f)), sh = Math.max(1, Math.round(H * f));
    const sc = canvasOf(sw, sh);
    sc.ctx.drawImage(srcImg, 0, 0, sw, sh);
    const sd = sc.ctx.getImageData(0, 0, sw, sh).data;

    const layerImg = await loadImage(t.src);
    const lw = Math.max(1, Math.round(t.w * f)), lh = Math.max(1, Math.round(t.h * f));
    const lc = canvasOf(lw, lh);
    lc.ctx.drawImage(layerImg, 0, 0, lw, lh);
    const ld = lc.ctx.getImageData(0, 0, lw, lh).data;
    const pts: number[][] = [];
    for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
        const i = (y * lw + x) * 4;
        if (ld[i + 3] > 230) pts.push([x, y, ld[i], ld[i + 1], ld[i + 2]]);
    }
    if (pts.length < 30) return t; // 太細（例如只有細線文字）→ 不對位
    // 多個分開的物件在同一層（文字、徽章＋圖示列…）時，整層一起縮放位移對不準，反而會被拉到錯的地方
    // → 只對「基本上是單一物件」的層對位（最大連通塊占九成以上）
    if (largestComponentRatio(ld, lw, lh) < REG_SINGLE_OBJECT) return t;
    const step = Math.max(1, Math.floor(pts.length / REG_SAMPLES));
    const S = pts.filter((_, k) => k % step === 0);

    const score = (X: number, Y: number, s: number) => {
        let sum = 0;
        for (const p of S) {
            const u = Math.round(X + s * p[0]), v = Math.round(Y + s * p[1]);
            if (u < 0 || v < 0 || u >= sw || v >= sh) { sum += 60; continue; }
            const j = (v * sw + u) * 4;
            sum += Math.min(60, (Math.abs(sd[j] - p[2]) + Math.abs(sd[j + 1] - p[3]) + Math.abs(sd[j + 2] - p[4])) / 3);
        }
        return sum / S.length;
    };

    const identity = score(t.x * f, t.y * f, 1);
    let best = { X: t.x * f, Y: t.y * f, s: 1, v: identity };
    // 只在模型原本位置附近找（中心位移 ≤ 畫面 25%），避免多物件層對到遠處相似的東西
    const cx0 = t.x * f + lw / 2, cy0 = t.y * f + lh / 2;
    const rx = sw * REG_MAX_SHIFT, ry = sh * REG_MAX_SHIFT;
    for (let s = REG_SCALE_MIN; s <= REG_SCALE_MAX + 1e-9; s += 0.025) {
        for (let dy = -ry; dy <= ry; dy += 2) {
            for (let dx = -rx; dx <= rx; dx += 2) {
                const X = cx0 + dx - (lw * s) / 2, Y = cy0 + dy - (lh * s) / 2;
                const v = score(X, Y, s);
                if (v < best.v) best = { X, Y, s, v };
            }
        }
    }
    const c0 = { ...best };
    for (let s = c0.s - 0.03; s <= c0.s + 0.03 + 1e-9; s += 0.005) {
        for (let Y = c0.Y - 3; Y <= c0.Y + 3; Y += 0.5) {
            for (let X = c0.X - 3; X <= c0.X + 3; X += 0.5) {
                const v = score(X, Y, s);
                if (v < best.v) best = { X, Y, s, v };
            }
        }
    }
    if (best.v > REG_MAX_SCORE || identity - best.v < Math.max(REG_MIN_GAIN, identity * REG_MIN_GAIN_RATIO)) return t;

    // 以全解析度重畫到原圖座標（超出畫面的部分自動裁掉），再裁到內容外框
    const full = canvasOf(W, H);
    full.ctx.imageSmoothingQuality = 'high';
    full.ctx.drawImage(layerImg, best.X / f, best.Y / f, t.w * best.s, t.h * best.s);
    const placed = await trimToContent(full.canvas.toDataURL('image/png'), W, H);
    console.info(`[NB3 拆層] 圖層重新對位：縮放 ${best.s.toFixed(3)}，位移 (${Math.round(best.X / f - t.x)}, ${Math.round(best.Y / f - t.y)})px，吻合度 ${identity.toFixed(1)} → ${best.v.toFixed(1)}`);
    return placed ?? t;
}

/**
 * 分批時每批的「其他規劃物件」層：只包含「其他批次」要拆的物件，讓每批的背景都把全部規劃物件拿掉，
 * 本身最後丟掉。不能寫成「其他所有前景」，否則沒規劃成圖層的東西（例如桌子）也會被從背景移除。
 */
const nb3OthersLabel = (others: string[]) =>
    `"other planned elements (throwaway layer): ${others.join('; ')}" — contains ONLY these listed elements; everything else not listed anywhere stays in the background`;
/** 分批時每批最多列出幾個物件（再加一層「其他所有前景」＝ 5 層前景上限） */
const NB3_BATCH_ITEMS = NB3_MAX_FOREGROUND - 1;

/** 規劃 n 個物件需要送幾次 NB3 請求（≤ 5 一次；超過則每批 4 個＋其他） */
export function nb3RequestCount(n: number): number {
    if (n <= 0) return 0;
    if (n >= NB3_MIN_FOREGROUND && n <= NB3_MAX_FOREGROUND) return 1;
    return Math.max(1, Math.ceil(n / NB3_BATCH_ITEMS));
}

type Nb3Layer = import('../../utils/falImage').LayerResult & { planIndex?: number };

/** 單次 NB3 請求：回傳背景與「依標籤順序」的前景（被去重移除者為 null） */
async function splitOnce(
    src: string,
    engine: { apiKey: string; model?: string },
    labels: string[],
    extraHint?: string,
): Promise<{ background: string; fg: Array<string | null>; W: number; H: number }> {
    const n = labels.length;
    const hint = [
        `Return exactly ${n} foreground layers after the background layer, one per element, in exactly this order:`,
        labels.map((l, i) => `(${i + 1}) ${l}`).join('; ') + '.',
        'Anything not listed belongs to the background layer. Do not add extra layers.',
        extraHint || '',
    ].filter(Boolean).join(' ');
    const raw = await decomposeRaw(src, engine, { layerCount: n + 1, hint });
    // 對應標籤：移除重複層後剩下的數量 ≥ 標籤數 → 多出來的是合併層，依剩下的順序對應；
    // 否則保留原位置（被移除的位置當成該物件失敗），避免後面的層全部錯位
    let keptIdx = raw.dedupedFg.map((l, i) => (l ? i : -1)).filter(i => i >= 0);
    // 層數比標籤多：多出來的通常是合併層 → 先丟掉扣除後保留的合併層
    for (const ci of raw.compositeIdx) if (keptIdx.length > n) keptIdx = keptIdx.filter(i => i !== ci);
    const kept = keptIdx.map(i => raw.dedupedFg[i] as string);
    const fg: Array<string | null> = (kept.length >= n ? kept : raw.dedupedFg).slice(0, n);
    return { background: raw.background, fg, W: raw.width, H: raw.height };
}

/**
 * 魔法分層用：NB3 拆層，結果轉成既有 LayerResult（背景鋪滿、物件裁到內容並記錄原位），
 * 放置／重做沿用原本的畫布邏輯。
 *
 * NB3 一次只能拆前景 2–5 層：
 *  - 2–5 個物件：一次請求
 *  - 其他數量：分批，每批最多 4 個物件＋一層「其他批次的物件」（讓每批的背景都是乾淨的），
 *    各批同時送出，背景取第一批
 *
 * @param labels 規劃階段確認的物件描述，依序要求模型輸出；回傳的前景層以 planIndex 對應
 * @returns [背景?, ...前景]
 */
export async function nb3SplitToLayerResults(
    src: string,
    engine: { apiKey: string; model?: string },
    opts: { labels: string[]; includeBackground: boolean; extraHint?: string },
): Promise<Nb3Layer[]> {
    const total = opts.labels.length;
    const batches: Array<{ start: number; labels: string[]; catchAll: boolean }> = [];
    if (total === 1) {
        // NB3 至少要 2 層前景：補一層可以是空的「剩餘小細節」層（最後丟掉）
        batches.push({ start: 0, labels: opts.labels, catchAll: true });
    } else if (nb3RequestCount(total) === 1) {
        batches.push({ start: 0, labels: opts.labels, catchAll: false });
    } else {
        for (let start = 0; start < total; start += NB3_BATCH_ITEMS) {
            batches.push({ start, labels: opts.labels.slice(start, start + NB3_BATCH_ITEMS), catchAll: true });
        }
    }
    if (batches.length > 1) console.info(`[NB3 拆層] ${total} 個物件分 ${batches.length} 次請求`);

    const outs = await Promise.all(batches.map(b => {
        const others = opts.labels.filter((_, i) => i < b.start || i >= b.start + b.labels.length);
        const filler = others.length ? nb3OthersLabel(others) : '"any tiny leftover detail (throwaway layer, may be empty); do not move anything else out of the background"';
        return splitOnce(src, engine, b.catchAll ? [...b.labels, filler] : b.labels, opts.extraHint);
    }));
    const { W, H } = outs[0];
    const srcImg = await loadImage(src);

    const results: Nb3Layer[] = [];
    if (opts.includeBackground && outs[0].background) {
        results.push({
            base64: outs[0].background, isBackground: true,
            cropRatioX: 0, cropRatioY: 0, cropRatioW: 1, cropRatioH: 1,
            pixelWidth: W, pixelHeight: H, name: '背景',
        });
    }
    for (let bi = 0; bi < batches.length; bi++) {
        const b = batches[bi];
        const fg = outs[bi].fg;
        for (let i = 0; i < b.labels.length; i++) { // 「其他批次的物件」在最後，不會被取到
            const layer = fg[i];
            if (!layer) continue; // 重複層已移除：交由呼叫端標成失敗
            const trimmed = await trimToContent(layer, W, H);
            if (!trimmed) continue; // 空層：交由呼叫端標成失敗
            // NB3 是重新生成每一層，常把物件畫大／畫偏 → 跟原圖比對後重新對位
            const t = await registerLayerToSource(trimmed, srcImg, W, H);
            const bbox = { x: t.x / W, y: t.y / H, w: t.w / W, h: t.h / H };
            results.push({
                base64: t.src,
                cropRatioX: bbox.x, cropRatioY: bbox.y, cropRatioW: bbox.w, cropRatioH: bbox.h,
                pixelWidth: t.w, pixelHeight: t.h,
                bbox, bboxW: bbox.w, bboxH: bbox.h,
                planIndex: b.start + i,
            });
        }
    }
    return results;
}
