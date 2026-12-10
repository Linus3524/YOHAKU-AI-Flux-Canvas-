/**
 * Gemini 生圖模型能力表（純 TypeScript，無 React 依賴）
 *
 * 各功能先問這張表「這個模型能不能原生做」，能就走原生能力，不能就走既有流程，
 * 使用者操作不變。新增模型只要在這裡加一列。
 */

export const GEMINI_IMAGE_MODEL = {
    lite: 'gemini-3.1-flash-lite-image',   // Nano Banana 2 Lite
    flash: 'gemini-nano-banana-2.1',       // Nano Banana 2.1（預設）
    nb3: 'gemini-nano-banana-3',           // Nano Banana 3（2026/12/8 GA，僅付費層）
    pro: 'gemini-3-pro-image',             // Nano Banana Pro
} as const;

export const DEFAULT_GEMINI_IMAGE_MODEL = GEMINI_IMAGE_MODEL.flash;

/** 選單用的 Gemini 生圖型號（顯示順序即選單順序） */
export const GEMINI_IMAGE_MODEL_OPTIONS: Array<{ model: string; label: string; badge: string; hint: string }> = [
    { model: GEMINI_IMAGE_MODEL.flash, label: 'Nano Banana 2.1', badge: 'Gemini 預設', hint: '速度快、費用低，日常生圖首選' },
    { model: GEMINI_IMAGE_MODEL.nb3, label: 'Nano Banana 3', badge: 'Gemini 付費', hint: '原生透明背景、14 種比例；需付費 Gemini Key，不支援種子碼' },
    { model: GEMINI_IMAGE_MODEL.pro, label: 'Nano Banana Pro', badge: 'Gemini', hint: '細節與文字渲染最強，速度較慢' },
    { model: GEMINI_IMAGE_MODEL.lite, label: 'Nano Banana 2 Lite', badge: 'Gemini', hint: '最快、最便宜，適合草稿' },
];

export function geminiImageModelLabel(model: string): string {
    return GEMINI_IMAGE_MODEL_OPTIONS.find(o => o.model === model)?.label ?? model;
}

export const VALID_GEMINI_IMAGE_MODELS: string[] = Object.values(GEMINI_IMAGE_MODEL);

/** 生成選單選中的 Gemini 生圖型號（App 每次切換都寫入 localStorage，這裡是唯讀來源） */
export function getActiveGeminiImageModel(): string {
    try {
        const saved = localStorage.getItem('yohaku_image_model');
        if (saved && VALID_GEMINI_IMAGE_MODELS.includes(saved)) return saved;
    } catch { /* 隱私模式等讀不到 localStorage */ }
    return DEFAULT_GEMINI_IMAGE_MODEL;
}

/** 舊九種比例：Nano Banana 2.x / Pro 的 imageConfig.aspectRatio 只吃這些 */
const LEGACY_RATIOS = ['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9'];
/** Nano Banana 3 的 14 種預設比例 */
const NB3_RATIOS = [...LEGACY_RATIOS, '21:9', '1:4', '4:1', '1:8', '8:1'];

export interface GeminiImageCaps {
    /** 接受 seed（Nano Banana 3 帶 seed／temperature／topP／topK 會回 400） */
    seed: boolean;
    /** imageConfig.background = 'transparent' 直接產出 RGBA PNG */
    nativeTransparency: boolean;
    /** 一次呼叫拆成 3–6 張全畫布圖層（第 0 層為補好的背景） */
    layerDecomposition: boolean;
    /** 底圖＋黑白遮罩（imageMetadata.referenceType BASE_IMAGE／MASK）局部重繪 */
    maskEdit: boolean;
    /** imageConfig.task = 'UPSCALE' 原生放大（不需 prompt），最高 8K */
    nativeUpscale: boolean;
    /** imageConfig.aspectRatio 支援的比例 */
    aspectRatios: ReadonlySet<string>;
}

const BASE_CAPS: GeminiImageCaps = {
    seed: true,
    nativeTransparency: false,
    layerDecomposition: false,
    maskEdit: false,
    nativeUpscale: false,
    aspectRatios: new Set(LEGACY_RATIOS),
};

const NB3_CAPS: GeminiImageCaps = {
    seed: false,
    nativeTransparency: true,
    layerDecomposition: true,
    maskEdit: true,
    nativeUpscale: true,
    aspectRatios: new Set(NB3_RATIOS),
};

/** 未知模型（非 Gemini 生圖模型、文字模型等）回傳 null */
export function getGeminiImageCaps(model?: string | null): GeminiImageCaps | null {
    if (!model) return null;
    if (model === GEMINI_IMAGE_MODEL.nb3 || model.startsWith('gemini-nano-banana-3')) return NB3_CAPS;
    if (VALID_GEMINI_IMAGE_MODELS.includes(model) || /image/.test(model)) return BASE_CAPS;
    return null;
}

/** 此模型的 imageConfig.aspectRatio 是否能精準表達該比例 */
export function geminiSupportsAspectRatio(model: string | undefined | null, ratio: string): boolean {
    return (getGeminiImageCaps(model) ?? BASE_CAPS).aspectRatios.has(ratio);
}

/** 給 UI 的提示：此模型是否允許固定 seed */
export function geminiModelAcceptsSeed(model?: string | null): boolean {
    return getGeminiImageCaps(model)?.seed ?? true;
}

/**
 * 送出前的安全網（由 newGenAI 包在 generateContent 外，全部呼叫點自動套用）：
 * 依模型能力剔除會被拒絕的參數，避免 400。
 */
export function sanitizeGeminiImageRequest<T extends { model?: string; config?: any }>(params: T): T {
    const caps = getGeminiImageCaps(params.model);
    if (!caps || !params.config) return params;
    let config = params.config;
    if (!caps.seed) {
        const { seed: _s, temperature: _t, topP: _p, topK: _k, ...rest } = config;
        config = rest;
    }
    const ic = config.imageConfig;
    if (ic) {
        let next = ic;
        // 不支援的比例交給模型依 prompt 決定（呼叫端已把真實比例寫進文字）
        if (next.aspectRatio && !caps.aspectRatios.has(next.aspectRatio)) {
            const { aspectRatio: _a, ...r } = next;
            next = r;
        }
        // 非原生透明模型帶 background 不一定被拒，但不必送
        if (!caps.nativeTransparency && next.background !== undefined) {
            const { background: _b, ...r } = next;
            next = r;
        }
        if (next !== ic) config = { ...config, imageConfig: next };
    }
    return config === params.config ? params : { ...params, config };
}
