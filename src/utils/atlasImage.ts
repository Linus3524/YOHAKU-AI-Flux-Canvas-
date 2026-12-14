
/**
 * Atlas Cloud Image Generation Utility
 * Async polling pattern: POST → prediction_id → poll until completed
 */

import { normalizeSvgDataUrl } from './imageFormat';
import { geminiModelAcceptsSeed, getActiveGeminiImageModel } from '../ai/geminiImageModels';

const ATLAS_BASE_URL = 'https://api.atlascloud.ai/api/v1';
const POLL_INTERVAL_MS = 2500;
const MAX_WAIT_MS = 600000; // 10 minutes（參考圖模式需要更長時間）

export type AtlasGenerationModel = 'gpt-image-2.5-sunburst' | 'gpt-image-2.5-flare' | 'gpt-image-2.6-sunburst' | 'gpt-image-2.6-flare' | 'gpt-image-2' | 'seedream-v4.5' | 'seedream-v5' | 'seedream-v5-pro' | 'seedream-v5.5' | 'qwen-image-2' | 'qwen-image-3-pro' | 'flux-2-pro';

export const GPT_IMAGE_QUALITIES = ['low', 'medium', 'high', 'xhigh', 'max'] as const;
export type GptImageQuality = typeof GPT_IMAGE_QUALITIES[number];

/** GPT Image 2.6 新增：複雜度（規劃程度）與 GIF 動圖輸出。 */
export type GptOutputFormat = 'png' | 'gif';
export type GptComplexity = 'auto' | 'low' | 'medium' | 'high';
export interface GptAdvancedOptions {
    outputFormat: GptOutputFormat;
    /** auto = 不送，由模型用預設（high） */
    complexity: GptComplexity;
    /** GIF 影格數 2~64 */
    gifFrameCount: number;
    /** GIF 每格毫秒 20~2000 */
    gifFrameDurationMs: number;
}
export const DEFAULT_GPT_ADVANCED: GptAdvancedOptions = { outputFormat: 'png', complexity: 'auto', gifFrameCount: 9, gifFrameDurationMs: 200 };

export function atlasModelSupportsGpt26Features(model: string): boolean {
    return model === 'gpt-image-2.6-sunburst' || model === 'gpt-image-2.6-flare';
}

/**
 * GIF 的 size 是「單格」尺寸；所有影格排在同一張 sheet 上且 sheet 要符合模型上限，
 * 單格太大會被拒。這裡只在 9 格以內用 Atlas 文件列出可行的量級，其餘交給 auto。
 */
const GIF_FRAME_SIZES: Record<string, string> = {
    '1:1': '512x512', '16:9': '960x544', '9:16': '544x960',
    '4:3': '768x576', '3:4': '576x768', '3:2': '768x512', '2:3': '512x768',
};

/** Atlas GPT 2.5 / 2.6 expose a native output alpha channel via background=transparent. */
export function atlasModelSupportsTransparency(model: string): boolean {
    return model === 'gpt-image-2.5-sunburst' || model === 'gpt-image-2.5-flare' || model === 'gpt-image-2.6-sunburst' || model === 'gpt-image-2.6-flare';
}

/** 模型能直接輸出透明 PNG（GPT 2.5／2.6、Seedream 5.5）。與 atlasModelSupportsTransparency 不同：
 *  後者還代表 GPT 專用流程（原生遮罩局部重繪、GPT 拆層），不能把 Seedream 混進去。 */
export function atlasModelNativeAlpha(model: string): boolean {
    return !!(MODEL_CONFIGS as Record<string, ModelConfig | undefined>)[model]?.supportsTransparentBackground;
}

const NATIVE_ALPHA_PROMPT = '\nOUTPUT BACKGROUND: Use a real transparent alpha channel. This overrides any solid white, black or chroma-key background instructions above. Do not paint a checkerboard or any background color. Preserve the subject, white outlines, interior whites and semi-transparent details.';

/** Seedream v4.5 / v5 — 8 種比例 × 2K/4K（使用 * 分隔符） */
export const ATLAS_SIZES: { ratio: string; label: string; w2k: string; w4k: string }[] = [
    { ratio: '1:1',  label: '1:1',  w2k: '2048*2048', w4k: '4096*4096' },
    { ratio: '4:3',  label: '4:3',  w2k: '2304*1728', w4k: '4704*3520' },
    { ratio: '3:4',  label: '3:4',  w2k: '1728*2304', w4k: '3520*4704' },
    // v4.5 沒有原生 4:5 enum，使用最接近的合法 3:4，避免 API 忽略 size 後回傳方形。
    { ratio: '4:5',  label: '4:5',  w2k: '1728*2304', w4k: '3520*4704' },
    { ratio: '16:9', label: '16:9', w2k: '2848*1600', w4k: '5504*3040' },
    { ratio: '9:16', label: '9:16', w2k: '1600*2848', w4k: '3040*5504' },
    { ratio: '3:2',  label: '3:2',  w2k: '2496*1664', w4k: '4992*3328' },
    { ratio: '2:3',  label: '2:3',  w2k: '1664*2496', w4k: '3328*4992' },
    { ratio: '21:9', label: '21:9', w2k: '3136*1344', w4k: '6240*2656' },
    { ratio: '2.6:1', label: '2.6:1', w2k: '3136*1344', w4k: '6240*2656' },
    { ratio: '3:1', label: '3:1', w2k: '3136*1344', w4k: '6240*2656' },
];

/** Seedream v5.0 Lite Edit — Atlas 提供 2K／3K 兩檔；w4k 欄位沿用既有「高畫質檔」語意。 */
export const SEEDREAM_LITE_SIZES: { ratio: string; label: string; w2k: string; w4k: string }[] = [
    { ratio: '1:1',  label: '1:1',  w2k: '2048*2048', w4k: '3072*3072' },
    { ratio: '4:3',  label: '4:3',  w2k: '2304*1728', w4k: '3456*2592' },
    { ratio: '3:4',  label: '3:4',  w2k: '1728*2304', w4k: '2592*3456' },
    { ratio: '4:5',  label: '4:5',  w2k: '1728*2304', w4k: '2592*3456' },
    { ratio: '16:9', label: '16:9', w2k: '2848*1600', w4k: '4096*2304' },
    { ratio: '9:16', label: '9:16', w2k: '1600*2848', w4k: '2304*4096' },
    { ratio: '3:2',  label: '3:2',  w2k: '2496*1664', w4k: '3744*2496' },
    { ratio: '2:3',  label: '2:3',  w2k: '1664*2496', w4k: '2496*3744' },
    { ratio: '21:9', label: '21:9', w2k: '3136*1344', w4k: '4704*2016' },
    { ratio: '2.6:1', label: '2.6:1', w2k: '3136*1344', w4k: '4704*2016' },
    { ratio: '3:1', label: '3:1', w2k: '3136*1344', w4k: '4704*2016' },
];

/** 通義千問 Qwen Image 2.0 — 單層尺寸（每邊最大 2048px，* 分隔） */
export const QWEN_SIZES: { ratio: string; label: string; w2k: string; w4k: string }[] = [
    { ratio: '1:1',  label: '1:1',  w2k: '1536*1536', w4k: '2048*2048' },
    { ratio: '4:3',  label: '4:3',  w2k: '1536*1152', w4k: '2048*1536' },
    { ratio: '3:4',  label: '3:4',  w2k: '1152*1536', w4k: '1536*2048' },
    { ratio: '4:5',  label: '4:5',  w2k: '1280*1600', w4k: '1638*2048' },
    { ratio: '16:9', label: '16:9', w2k: '1536*864',  w4k: '2048*1152' },
    { ratio: '9:16', label: '9:16', w2k: '864*1536',  w4k: '1152*2048' },
    { ratio: '3:2',  label: '3:2',  w2k: '1536*1024', w4k: '2048*1366' },
    { ratio: '2:3',  label: '2:3',  w2k: '1024*1536', w4k: '1366*2048' },
    { ratio: '21:9', label: '21:9', w2k: '1512*648',  w4k: '2048*878'  },
    { ratio: '2.6:1', label: '2.6:1', w2k: '1664*640', w4k: '1664*640' },
    { ratio: '3:1', label: '3:1', w2k: '1920*640', w4k: '1920*640' },
];

/**
 * Seedream v5.0 Pro — Atlas Edit 端點總畫素上限為 4,194,304，沒有 4K 檔。
 * UI 選到 4K 時仍必須收斂到 API enum 允許的最大 2K 尺寸，否則請求會直接失敗。
 * 4:5、21:9 沒有原生 enum，分別使用最接近的 3:4、16:9 完整輸出，不做裁切或拉伸。
 */
export const SEEDREAM_PRO_SIZES: { ratio: string; label: string; w2k: string; w4k: string }[] = [
    { ratio: '1:1',  label: '1:1',  w2k: '2048*2048', w4k: '2048*2048' },
    { ratio: '4:3',  label: '4:3',  w2k: '2304*1728', w4k: '2304*1728' },
    { ratio: '3:4',  label: '3:4',  w2k: '1728*2304', w4k: '1728*2304' },
    { ratio: '4:5',  label: '4:5',  w2k: '1728*2304', w4k: '1728*2304' },
    { ratio: '16:9', label: '16:9', w2k: '2720*1530', w4k: '2720*1530' },
    { ratio: '9:16', label: '9:16', w2k: '1530*2720', w4k: '1530*2720' },
    { ratio: '3:2',  label: '3:2',  w2k: '2496*1664', w4k: '2496*1664' },
    { ratio: '2:3',  label: '2:3',  w2k: '1664*2496', w4k: '1664*2496' },
    { ratio: '21:9', label: '21:9', w2k: '2720*1530', w4k: '2720*1530' },
    { ratio: '2.6:1', label: '2.6:1', w2k: '2720*1530', w4k: '2720*1530' },
    { ratio: '3:1', label: '3:1', w2k: '2720*1530', w4k: '2720*1530' },
];

/** Seedream 5.5（即夢同代）— 官方固定尺寸；不支援的比例取最接近的官方尺寸 */
export const SEEDREAM_55_SIZES: { ratio: string; label: string; w2k: string; w4k: string }[] = [
    { ratio: '1:1',  label: '1:1',  w2k: '2048*2048', w4k: '2880*2880' },
    { ratio: '4:3',  label: '4:3',  w2k: '2368*1776', w4k: '3264*2448' },
    { ratio: '3:4',  label: '3:4',  w2k: '1776*2368', w4k: '2448*3264' },
    { ratio: '4:5',  label: '4:5',  w2k: '1776*2368', w4k: '2448*3264' },
    { ratio: '16:9', label: '16:9', w2k: '2816*1584', w4k: '3840*2160' },
    { ratio: '9:16', label: '9:16', w2k: '1584*2816', w4k: '2160*3840' },
    { ratio: '3:2',  label: '3:2',  w2k: '2496*1664', w4k: '3504*2336' },
    { ratio: '2:3',  label: '2:3',  w2k: '1664*2496', w4k: '2336*3504' },
    { ratio: '21:9', label: '21:9', w2k: '3136*1344', w4k: '4368*1872' },
    { ratio: '2.6:1', label: '2.6:1', w2k: '3136*1344', w4k: '4368*1872' },
    { ratio: '3:1', label: '3:1', w2k: '3136*1344', w4k: '4368*1872' },
];

/**
 * GPT Image 2 Edit — Atlas 現已接受任意 WIDTHxHEIGHT（寬高須為 16 的倍數，比例 1:3～3:1）。
 * Medium／High 只由 quality 控制，兩檔使用相同的精確平台比例，避免切換畫質時構圖尺寸跟著改變。
 */
export const GPT_SIZES: { ratio: string; label: string; w2k: string; w4k: string }[] = [
    { ratio: '1:1',  label: '1:1',  w2k: '1024x1024', w4k: '1024x1024' },
    { ratio: '4:3',  label: '4:3',  w2k: '1536x1152', w4k: '1536x1152' },
    { ratio: '3:4',  label: '3:4',  w2k: '1152x1536', w4k: '1152x1536' },
    { ratio: '4:5',  label: '4:5',  w2k: '1280x1600', w4k: '1280x1600' },
    { ratio: '16:9', label: '16:9', w2k: '1536x864',  w4k: '1536x864' },
    { ratio: '9:16', label: '9:16', w2k: '864x1536',  w4k: '864x1536' },
    { ratio: '3:2',  label: '3:2',  w2k: '1536x1024', w4k: '1536x1024' },
    { ratio: '2:3',  label: '2:3',  w2k: '1024x1536', w4k: '1024x1536' },
    { ratio: '21:9', label: '21:9', w2k: '2016x864',  w4k: '2016x864' },
    { ratio: '2.6:1', label: '2.6:1', w2k: '2080x800', w4k: '2080x800' },
    { ratio: '3:1', label: '3:1', w2k: '2304x768', w4k: '2304x768' },
];

/** GPT 2.5 / 2.6: dimensions are independent of rendering quality; max 8,294,400 pixels. */
export const GPT_25_SIZES = [
    { ratio: '1:1', label: '1:1', w2k: '2048x2048', w4k: '2880x2880' },
    { ratio: '4:3', label: '4:3', w2k: '2048x1536', w4k: '3264x2448' },
    { ratio: '3:4', label: '3:4', w2k: '1536x2048', w4k: '2448x3264' },
    { ratio: '4:5', label: '4:5', w2k: '1600x2000', w4k: '2560x3200' },
    { ratio: '16:9', label: '16:9', w2k: '2048x1152', w4k: '3840x2160' },
    { ratio: '9:16', label: '9:16', w2k: '1152x2048', w4k: '2160x3840' },
    { ratio: '3:2', label: '3:2', w2k: '2016x1344', w4k: '3456x2304' },
    { ratio: '2:3', label: '2:3', w2k: '1344x2016', w4k: '2304x3456' },
    { ratio: '21:9', label: '21:9', w2k: '2016x864', w4k: '3696x1584' },
    { ratio: '2.6:1', label: '2.6:1', w2k: '2080x800', w4k: '3744x1440' },
    { ratio: '3:1', label: '3:1', w2k: '2016x672', w4k: '3840x1280' },
];

/** 依模型取對應的尺寸表（供 UI 使用） */
export function getModelSizes(model: AtlasGenerationModel) {
    if (atlasModelSupportsTransparency(model)) return GPT_25_SIZES;
    if (model === 'gpt-image-2') return GPT_SIZES;
    if (model === 'qwen-image-2' || model === 'qwen-image-3-pro' || model === 'flux-2-pro') return QWEN_SIZES;
    if (model === 'seedream-v5-pro') return SEEDREAM_PRO_SIZES;
    if (model === 'seedream-v5.5') return SEEDREAM_55_SIZES;
    if (model === 'seedream-v5') return SEEDREAM_LITE_SIZES;
    return ATLAS_SIZES;
}

interface ModelConfig {
    // 文生圖
    id: string;
    useInputWrapper: boolean;
    predictionPath?: 'prediction' | 'result';
    sizeParam?: string;           // API 尺寸欄位名稱（e.g. 'size', 'image_size'）
    useGpt25Sizes?: boolean;
    useGptSizes?: boolean;        // true = 使用 GPT_SIZES（x 分隔）；false/undefined = ATLAS_SIZES（* 分隔）
    useQwenSizes?: boolean;       // true = 使用 QWEN_SIZES（* 分隔，max 2048px）
    useSeedreamLiteSizes?: boolean; // true = 使用 Seedream v5 Lite 的 2K／3K 尺寸表
    useSeedreamProSizes?: boolean; // true = 使用 SEEDREAM_PRO_SIZES（* 分隔，總畫素 ≤2K）
    useSeedream55Sizes?: boolean;  // true = 使用 SEEDREAM_55_SIZES（官方固定尺寸，最高約 4K）
    supportsBase64Output?: boolean; // 支援 enable_base64_output
    supportsTransparentBackground?: boolean;
    supportsGpt26Features?: boolean; // complexity / GIF（GPT Image 2.6）
    supportsQualityParam?: boolean; // 支援 quality: low/medium/high（GPT Image 2）
    supportsSeed?: boolean;         // 支援 seed 種子碼（OpenAI gpt-image 系列不支援）
    extraParams?: Record<string, unknown>; // 固定附加參數
    // 圖生圖
    maxReferenceImages?: number;
    img2imgId?: string;
    img2imgUseInputWrapper?: boolean;
    img2imgImageParam?: string;
    img2imgImageIsArray?: boolean;
    img2imgMaxSide?: number;      // 圖生圖輸出尺寸上限（長邊），超過依比例縮小
}

const MODEL_CONFIGS: Record<AtlasGenerationModel, ModelConfig> = {
    'gpt-image-2.5-sunburst': {
        id: 'openai/gpt-image-2.5-sunburst/text-to-image',
        predictionPath: 'prediction',
        supportsTransparentBackground: true,
        useGpt25Sizes: true,
        useInputWrapper: false,
        sizeParam: 'size',
        useGptSizes: true,
        supportsQualityParam: true,
        extraParams: { output_format: 'png', n: 1 },
        img2imgId: 'openai/gpt-image-2.5-sunburst/edit',
        img2imgUseInputWrapper: false,
        img2imgImageParam: 'images',
        img2imgImageIsArray: true,
        maxReferenceImages: 16,
    },
    'gpt-image-2.5-flare': {
        id: 'openai/gpt-image-2.5-flare/text-to-image',
        predictionPath: 'prediction',
        supportsTransparentBackground: true,
        useGpt25Sizes: true,
        useInputWrapper: false,
        sizeParam: 'size',
        useGptSizes: true,
        supportsQualityParam: true,
        extraParams: { output_format: 'png', n: 1 },
        img2imgId: 'openai/gpt-image-2.5-flare/edit',
        img2imgUseInputWrapper: false,
        img2imgImageParam: 'images',
        img2imgImageIsArray: true,
        maxReferenceImages: 16,
    },
    'gpt-image-2.6-sunburst': {
        id: 'openai/gpt-image-2.6-sunburst/text-to-image',
        predictionPath: 'prediction',
        supportsGpt26Features: true,
        supportsTransparentBackground: true,
        useGpt25Sizes: true,
        useInputWrapper: false,
        sizeParam: 'size',
        useGptSizes: true,
        supportsQualityParam: true,
        extraParams: { output_format: 'png', n: 1 },
        img2imgId: 'openai/gpt-image-2.6-sunburst/edit',
        img2imgUseInputWrapper: false,
        img2imgImageParam: 'images',
        img2imgImageIsArray: true,
        maxReferenceImages: 16,
    },
    'gpt-image-2.6-flare': {
        id: 'openai/gpt-image-2.6-flare/text-to-image',
        predictionPath: 'prediction',
        supportsGpt26Features: true,
        supportsTransparentBackground: true,
        useGpt25Sizes: true,
        useInputWrapper: false,
        sizeParam: 'size',
        useGptSizes: true,
        supportsQualityParam: true,
        extraParams: { output_format: 'png', n: 1 },
        img2imgId: 'openai/gpt-image-2.6-flare/edit',
        img2imgUseInputWrapper: false,
        img2imgImageParam: 'images',
        img2imgImageIsArray: true,
        maxReferenceImages: 16,
    },

    'gpt-image-2': {
        id: 'openai/gpt-image-2/text-to-image',
        useInputWrapper: false,
        sizeParam: 'size',
        useGptSizes: true,
        supportsBase64Output: true,
        supportsQualityParam: true,
        extraParams: { output_format: 'png' },
        img2imgId: 'openai/gpt-image-2/edit',
        img2imgUseInputWrapper: false,
        img2imgImageParam: 'images',
        img2imgImageIsArray: true,
    },
    'seedream-v4.5': {
        supportsSeed: true,
        id: 'bytedance/seedream-v4.5',
        useInputWrapper: false,
        sizeParam: 'size',
        supportsBase64Output: true,
        img2imgId: 'bytedance/seedream-v4.5/edit',
        img2imgUseInputWrapper: false,
        img2imgImageParam: 'images',
        img2imgImageIsArray: true,
    },
    'seedream-v5': {
        supportsSeed: true,
        id: 'bytedance/seedream-v5.0-lite',
        useInputWrapper: false,
        sizeParam: 'size',
        useSeedreamLiteSizes: true,
        supportsBase64Output: true,
        img2imgId: 'bytedance/seedream-v5.0-lite/edit',
        img2imgUseInputWrapper: false,
        img2imgImageParam: 'images',
        img2imgImageIsArray: true,
    },
    'seedream-v5-pro': {
        supportsSeed: true,
        id: 'bytedance/seedream-v5.0-pro/text-to-image',
        useInputWrapper: false,
        sizeParam: 'size',
        useSeedreamProSizes: true,
        supportsBase64Output: true,
        img2imgId: 'bytedance/seedream-v5.0-pro/edit',
        img2imgUseInputWrapper: false,
        img2imgImageParam: 'images',
        img2imgImageIsArray: true,
    },
    // 即夢 Seedream 5.5：與即夢網頁版同代，中文排版強、單價最低；編輯最多 10 張參考圖
    'seedream-v5.5': {
        id: 'bytedance/seedream-v5.5/text-to-image',
        useInputWrapper: false,
        sizeParam: 'size',
        useSeedream55Sizes: true,
        supportsBase64Output: true,
        supportsTransparentBackground: true, // 官方 background: 'transparent'（PNG）
        img2imgId: 'bytedance/seedream-v5.5/edit',
        img2imgUseInputWrapper: false,
        img2imgImageParam: 'reference_images',
        img2imgImageIsArray: true,
        maxReferenceImages: 10,
    },
    'qwen-image-2': {
        supportsSeed: true,
        id: 'qwen/qwen-image-2.0/text-to-image',
        useInputWrapper: false,
        sizeParam: 'size',
        useQwenSizes: true,
        supportsBase64Output: true,
        img2imgId: 'qwen/qwen-image-2.0/edit',
        img2imgUseInputWrapper: false,
        img2imgImageParam: 'images',
        img2imgImageIsArray: true,
    },
    // 通義千問 Qwen Image 3.0 Pro：擅長海報／資訊圖的中英日文字排版；只回傳網址（不支援 base64 輸出）
    'qwen-image-3-pro': {
        supportsSeed: true,
        id: 'qwen-image-3.0-pro/text-to-image',
        useInputWrapper: false,
        sizeParam: 'size',
        useQwenSizes: true,
        img2imgId: 'qwen-image-3.0-pro/edit',
        img2imgUseInputWrapper: false,
        img2imgImageParam: 'reference_image_urls',
        img2imgImageIsArray: true,
        img2imgMaxSide: 1440,
        maxReferenceImages: 3,
    },
    'flux-2-pro': {
        supportsSeed: true,
        id: 'black-forest-labs/flux-2-pro/text-to-image',
        useInputWrapper: false,
        sizeParam: 'size',
        useQwenSizes: true,
        supportsBase64Output: true,
        img2imgId: 'black-forest-labs/flux-2-pro/edit',
        img2imgUseInputWrapper: false,
        img2imgImageParam: 'images',
        img2imgImageIsArray: true,
    },
};

/** ratio ('1:1' etc.) + quality ('2K'|'4K') + sizes table → size string */
function resolveSize(
    ratio: string,
    quality: '2K' | '4K',
    useGptSizes?: boolean,
    useQwenSizes?: boolean,
    useSeedreamLiteSizes?: boolean,
    useSeedreamProSizes?: boolean,
    useGpt25Sizes?: boolean,
    useSeedream55Sizes?: boolean,
): string | undefined {
    const table = useGpt25Sizes ? GPT_25_SIZES : useGptSizes ? GPT_SIZES
        : useQwenSizes ? QWEN_SIZES
        : useSeedreamLiteSizes ? SEEDREAM_LITE_SIZES
        : useSeedreamProSizes ? SEEDREAM_PRO_SIZES
        : useSeedream55Sizes ? SEEDREAM_55_SIZES
        : ATLAS_SIZES;
    const entry = table.find(s => s.ratio === ratio);
    if (!entry) return undefined;
    return quality === '4K' ? entry.w4k : entry.w2k;
}

interface AtlasPredictionData {
    id: string;
    status: string;
    output?: string | string[];
    outputs?: string | string[] | null;
    urls?: { get?: string };
    error?: string;
}

interface AtlasApiResponse {
    code?: number;
    message?: string;
    data?: AtlasPredictionData;
    id?: string;
    status?: string;
    output?: string | string[];
    error?: string;
}

async function blobToBase64(blob: Blob, fallback: string): Promise<string> {
    if (!blob.type.startsWith('image/')) {
        const bytes = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
        const mime = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
            ? 'image/png' : bytes[0] === 0xff && bytes[1] === 0xd8 ? 'image/jpeg'
            : String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP'
                ? 'image/webp'
                : String.fromCharCode(...bytes.slice(0, 4)) === 'GIF8' ? 'image/gif'
                : /^\s*<(\?xml|svg)/i.test(await blob.slice(0, 256).text()) ? 'image/svg+xml' : null;
        if (!mime) return fallback;
        blob = new Blob([blob], { type: mime });
    }
    return new Promise((resolve) => {
        const reader = new FileReader();
        // SVG 進來時補上寬高，之後顯示與所有走 Canvas 的工具才有足夠解析度
        reader.onloadend = () => resolve(normalizeSvgDataUrl((reader.result as string) || fallback));
        reader.onerror  = () => resolve(fallback);
        reader.readAsDataURL(blob);
    });
}

export async function downloadImageAsBase64(url: string, requireLocalData = false): Promise<string> {
    if (url.startsWith('data:')) return url;

    // 1️⃣ 直接 CORS fetch
    try {
        const res = await fetch(url, { mode: 'cors' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        const result = await blobToBase64(blob, url);
        if (!result.startsWith('data:image/')) throw new Error('圖片資料轉換失敗');
        return result;
    } catch { /* 繼續 */ }

    // Same-origin proxy is available in Vite and Vercel; no external CORS service needed.
    const proxyUrls = [`/api/image-proxy?url=${encodeURIComponent(url)}`];

    for (const proxyUrl of proxyUrls) {
        try {
            const res = await fetch(proxyUrl);
            if (!res.ok) throw new Error(`Proxy HTTP ${res.status}`);
            const blob = await res.blob();
            const result = await blobToBase64(blob, url);
            if (!result.startsWith('data:image/')) throw new Error('圖片資料轉換失敗');
            return result;
        } catch { /* 繼續 */ }
    }

    if (requireLocalData) throw new Error('圖片已生成，但下載至本機失敗；請稍後重試下載。');
    // 3️⃣ 最後手段：直接用 URL（重新整理後可能失效）
    return url;
}

async function pollPrediction(
    predictionId: string,
    atlasKey: string,
    signal?: AbortSignal,
    predictionPath: 'prediction' | 'result' = 'result',
): Promise<string[]> {
    const startTime = Date.now();
    const MAX_CONSECUTIVE_POLL_FAILURES = 5;
    let consecutiveFailures = 0;

    while (Date.now() - startTime < MAX_WAIT_MS) {
        // AbortSignal 已觸發 → 立即中止輪詢
        if (signal?.aborted) throw new Error('使用者取消操作');

        await new Promise(r => setTimeout(r, POLL_INTERVAL_MS));

        if (signal?.aborted) throw new Error('使用者取消操作');

        // 輪詢期間的單次抖動（暫時性 5xx、網路不穩）不應讓整張圖報廢——
        // 雲端那邊多半仍在正常生成。累計連續失敗達上限才判定失敗。
        let res: Response;
        try {
            res = await fetch(`${ATLAS_BASE_URL}/model/${predictionPath}/${predictionId}`, {
                headers: { Authorization: `Bearer ${atlasKey}` },
                signal,   // fetch 本身也帶 signal，abort 後 fetch 立即拋錯
            });
        } catch (e) {
            if (signal?.aborted) throw e;   // 使用者取消不算失敗重試
            consecutiveFailures++;
            if (consecutiveFailures >= MAX_CONSECUTIVE_POLL_FAILURES) {
                throw new Error(`Atlas 輪詢連續失敗 ${consecutiveFailures} 次：${e instanceof Error ? e.message : String(e)}`);
            }
            continue;
        }

        if (!res.ok) {
            consecutiveFailures++;
            // 401/403 等金鑰問題重試無用，直接中止
            if (!isRetryableStatus(res.status) || consecutiveFailures >= MAX_CONSECUTIVE_POLL_FAILURES) {
                throw new Error(`Atlas poll error: ${res.status}`);
            }
            continue;
        }

        consecutiveFailures = 0;   // 成功一次就重置

        const json: AtlasApiResponse = await res.json();
        const pred = json.data ?? (json as unknown as AtlasPredictionData);
        const status = pred.status;

        if (status === 'completed' || status === 'succeeded' || status === 'success') {
            const rawOutput =
                pred.outputs ??
                pred.output ??
                (json as any).outputs ??
                (json as any).output ??
                (json as any).images ??
                null;

            let urls: string[] = [];

            // 將各種格式統一成可用的圖片字串（URL 或 data URI）
            const normalizeOutput = (u: any): string | null => {
                if (typeof u !== 'string' || !u) return null;
                if (u.startsWith('http') || u.startsWith('data:')) return u;
                // 裸 base64（JPEG: /9j/、PNG: iVBOR、WebP: UklG 等）
                if (u.startsWith('/9j/') || u.startsWith('iVBOR') || u.startsWith('UklG') || u.length > 100) {
                    // 猜測 MIME：/9j/ = jpeg，其餘預設 png
                    const mime = u.startsWith('/9j/') ? 'image/jpeg' : 'image/png';
                    return `data:${mime};base64,${u}`;
                }
                return null;
            };

            if (Array.isArray(rawOutput)) {
                urls = rawOutput.map(normalizeOutput).filter(Boolean) as string[];
            } else if (typeof rawOutput === 'string') {
                const n = normalizeOutput(rawOutput);
                if (n) urls = [n];
            } else if (rawOutput && typeof rawOutput === 'object') {
                const inner = (rawOutput as any).images ?? (rawOutput as any).url ?? (rawOutput as any).urls;
                if (Array.isArray(inner)) urls = inner.map(normalizeOutput).filter(Boolean) as string[];
                else if (typeof inner === 'string') { const n = normalizeOutput(inner); if (n) urls = [n]; }
            }

            if (urls.length === 0) {
                throw new Error(`completed 但找不到圖片 URL：${JSON.stringify(json).slice(0, 300)}`);
            }
            return Promise.all(urls.map(url => downloadImageAsBase64(url, true)));
        }

        if (status === 'failed' || status === 'error') {
            throw new Error(`Atlas 生成失敗: ${pred.error || '未知錯誤'}`);
        }
    }

    throw new Error('Atlas 生成逾時（單張超過 10 分鐘），請稍後再試');
}

/** 429 限流與 5xx 屬雲端暫時性錯誤，值得重試；4xx（參數/金鑰錯誤）重試無意義。 */
const isRetryableStatus = (status: number) => status === 429 || status >= 500;

async function postGeneration(body: Record<string, unknown>, atlasKey: string): Promise<string> {
    const MAX_ATTEMPTS = 3;
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        let res: Response;
        try {
            res = await fetch(`${ATLAS_BASE_URL}/model/generateImage`, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${atlasKey}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(body),
            });
        } catch (e) {
            // 網路層失敗（斷線、DNS、CORS 前的連線錯誤）→ 可重試
            lastError = e instanceof Error ? e : new Error(String(e));
            if (attempt < MAX_ATTEMPTS) {
                await new Promise(r => setTimeout(r, 1000 * attempt)); // 線性退避 1s, 2s
                continue;
            }
            throw lastError;
        }

        if (res.ok) {
            const json: AtlasApiResponse = await res.json();
            const predId = json.data?.id ?? json.id;
            if (!predId) throw new Error(`Atlas 未回傳 prediction ID，回應：${JSON.stringify(json)}`);
            return predId;
        }

        const errText = await res.text();
        lastError = new Error(`Atlas 請求失敗 (${res.status}): ${errText}`);
        // 參數或金鑰問題重試也不會過，直接拋出讓使用者看到真正原因
        if (!isRetryableStatus(res.status) || attempt === MAX_ATTEMPTS) throw lastError;
        await new Promise(r => setTimeout(r, 1000 * attempt));
    }

    throw lastError ?? new Error('Atlas 請求失敗');
}

// ── 文生圖 ─────────────────────────────────────────────

interface AtlasCallOptions {
    ratio?: string;       // '1:1' | '4:3' | '3:4' | '16:9' | '9:16' | '3:2' | '2:3' | '21:9'
    quality?: '2K' | '4K';
    gptQuality?: GptImageQuality;
    transparentBackground?: boolean; // 原生透明輸出（僅支援的模型送出）
    keepAlpha?: boolean;     // 壓縮時使用 PNG 保留 alpha（預設 JPEG 會破壞透明）
    seed?: number;           // 鎖定隨機種子碼以利批次風格一致
    outputFormat?: 'jpeg' | 'png' | 'gif';
    /** GPT 2.6：模型渲染前的規劃程度；不給 = 模型預設（high） */
    complexity?: 'low' | 'medium' | 'high';
    gifFrameCount?: number;
    gifFrameDurationMs?: number;
}

/** 這次請求是否真的會輸出 GIF（模型不支援時視同一般圖片）。 */
const wantsGif = (config: ModelConfig, options?: AtlasCallOptions) =>
    !!config.supportsGpt26Features && options?.outputFormat === 'gif';

/** GPT 2.6 專屬參數；不支援的模型一律不送，避免多餘欄位。 */
function applyGpt26Options(config: ModelConfig, extra: Record<string, unknown>, options: AtlasCallOptions | undefined) {
    if (!config.supportsGpt26Features) {
        if (extra['output_format'] === 'gif') extra['output_format'] = 'png';
        return;
    }
    if (options?.complexity) extra['complexity'] = options.complexity;
    if (options?.outputFormat === 'gif') {
        const frames = Math.round(Math.max(2, Math.min(64, options.gifFrameCount ?? 9)));
        extra['output_format'] = 'gif';
        extra['frame_count'] = frames;
        extra['frame_duration_ms'] = Math.round(Math.max(20, Math.min(2000, options.gifFrameDurationMs ?? 200)) / 10) * 10;
        delete extra['background']; // GIF 不支援透明背景
        if (config.sizeParam) extra[config.sizeParam] = (frames <= 9 && GIF_FRAME_SIZES[options.ratio ?? '']) || 'auto';
    }
}

function qualityToGpt(q?: '2K' | '4K'): 'low' | 'medium' | 'high' {
    return q === '4K' ? 'high' : 'medium';
}

function buildT2IBody(config: ModelConfig, prompt: string, options?: AtlasCallOptions) {
    const extra: Record<string, unknown> = { ...(config.extraParams ?? {}) };
    if (config.supportsTransparentBackground && options?.transparentBackground && !wantsGif(config, options)) {
        extra.background = 'transparent';
        prompt += NATIVE_ALPHA_PROMPT;
    }
    if (config.sizeParam && options?.ratio && options.ratio !== 'Original') {
        const size = resolveSize(options.ratio, options.quality ?? '2K', config.useGptSizes, config.useQwenSizes, config.useSeedreamLiteSizes, config.useSeedreamProSizes, config.useGpt25Sizes, config.useSeedream55Sizes);
        if (size) extra[config.sizeParam] = size;
    }
    if (config.supportsQualityParam) {
        extra['quality'] = config.useGpt25Sizes ? (options?.gptQuality ?? 'medium') : qualityToGpt(options?.quality);
    }
    if (config.supportsBase64Output) {
        extra['enable_base64_output'] = true;
    }
    if (config.supportsTransparentBackground && options?.transparentBackground) {
        extra['output_format'] = 'png';
    } else if (options?.outputFormat) {
        extra['output_format'] = options.outputFormat;
    }
    applyGpt26Options(config, extra, options);
    // 僅支援 seed 的模型才送；OpenAI gpt-image 系列沒有此參數，送了是多餘欄位。
    if (options?.seed !== undefined && config.supportsSeed) {
        extra['seed'] = options.seed;
    }
    return config.useInputWrapper
        ? { model: config.id, input: { prompt, ...extra } }
        : { model: config.id, prompt, ...extra };
}

/** 文生圖：回傳 base64 陣列（count 張），單張失敗不影響其他 */
export async function callAtlasGenerate(
    prompt: string,
    model: AtlasGenerationModel,
    atlasKey: string,
    count: number = 2,
    options?: AtlasCallOptions
): Promise<string[]> {
    const config = MODEL_CONFIGS[model];
    const submitResults = await Promise.allSettled(
        Array.from({ length: count }, (_, idx) => {
            const finalOptions = options ? {
                ...options,
                seed: options.seed !== undefined ? options.seed + idx : undefined
            } : undefined;
            return postGeneration(buildT2IBody(config, prompt, finalOptions), atlasKey);
        })
    );
    const predIds = submitResults
        .filter((r): r is PromiseFulfilledResult<string> => r.status === 'fulfilled')
        .map(r => r.value);
    if (predIds.length === 0) {
        const rejected = submitResults.find((r): r is PromiseRejectedResult => r.status === 'rejected');
        if (rejected) throw rejected.reason;
        throw new Error('Atlas: 所有生成請求均失敗');
    }
    const results = await Promise.allSettled(predIds.map(id => pollPrediction(id, atlasKey, undefined, config.predictionPath)));
    const images = results
        .filter((r): r is PromiseFulfilledResult<string[]> => r.status === 'fulfilled')
        .flatMap(r => r.value)
        .filter(Boolean);
    if (images.length === 0) {
        const rejected = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
        if (rejected) throw rejected.reason;
    }
    return images;
}

// ── 圖生圖 ─────────────────────────────────────────────

/** 'W*H' / 'WxH' 依比例縮到長邊 ≤ maxSide（不支援大尺寸的圖生圖模型用） */
function clampSizeToMaxSide(size: string, maxSide?: number): string {
    const m = size.match(/^(\d+)([*x])(\d+)$/);
    if (!maxSide || !m) return size;
    const w = +m[1], h = +m[3];
    const k = maxSide / Math.max(w, h);
    if (k >= 1) return size;
    const even = (v: number) => Math.max(512, Math.floor(v * k / 16) * 16);
    return `${even(w)}${m[2]}${even(h)}`;
}

// images: 第一張為主參考圖，其餘為便利貼附加參考圖
function buildI2IBody(config: ModelConfig, prompt: string, images: string[], options?: AtlasCallOptions) {
    const imgParam = config.img2imgImageParam  ?? 'images';
    const isArray  = config.img2imgImageIsArray ?? true;
    const imgValue = isArray ? images : images[0];
    const extra: Record<string, unknown> = { ...(config.extraParams ?? {}) };
    if (config.supportsTransparentBackground && options?.transparentBackground && !wantsGif(config, options)) {
        extra.background = 'transparent';
        prompt += NATIVE_ALPHA_PROMPT;
    }
    if (config.sizeParam && options?.ratio && options.ratio !== 'Original') {
        const size = resolveSize(options.ratio, options.quality ?? '2K', config.useGptSizes, config.useQwenSizes, config.useSeedreamLiteSizes, config.useSeedreamProSizes, config.useGpt25Sizes, config.useSeedream55Sizes);
        if (size) extra[config.sizeParam] = clampSizeToMaxSide(size, config.img2imgMaxSide);
    }
    if (config.supportsQualityParam) {
        extra['quality'] = config.useGpt25Sizes ? (options?.gptQuality ?? 'medium') : qualityToGpt(options?.quality);
    }
    if (config.supportsBase64Output) {
        extra['enable_base64_output'] = true;
    }
    if (config.supportsTransparentBackground && options?.transparentBackground) {
        extra['output_format'] = 'png';
    } else if (options?.outputFormat) {
        extra['output_format'] = options.outputFormat;
    }
    applyGpt26Options(config, extra, options);
    // 僅支援 seed 的模型才送；OpenAI gpt-image 系列沒有此參數，送了是多餘欄位。
    if (options?.seed !== undefined && config.supportsSeed) {
        extra['seed'] = options.seed;
    }
    return config.img2imgUseInputWrapper
        ? { model: config.img2imgId, input: { prompt, [imgParam]: imgValue, ...extra } }
        : { model: config.img2imgId, prompt, [imgParam]: imgValue, ...extra };
}

/** 從 base64 圖片偵測實際尺寸，回傳該模型支援的最接近比例。 */
export async function detectClosestRatio(base64: string, model?: AtlasGenerationModel): Promise<string> {
    return new Promise(resolve => {
        const img = new Image();
        img.onload = () => {
            const targetRatio = img.naturalWidth / img.naturalHeight;
            const sizes = model ? getModelSizes(model) : ATLAS_SIZES;
            let closest = sizes[0].ratio;
            let minDiff = Infinity;
            for (const s of sizes) {
                const [rw, rh] = s.ratio.split(':').map(Number);
                const diff = Math.abs(rw / rh - targetRatio);
                if (diff < minDiff) { minDiff = diff; closest = s.ratio; }
            }
            resolve(closest);
        };
        img.onerror = () => resolve('1:1');
        img.src = base64;
    });
}

/**
 * 取得最接近某圖片比例的 GPT Image 2 尺寸字串（像素，如 '1024x1536'）。
 * gpt-image-2/edit 未指定 size 時預設輸出 1024x1024 方形；若原圖為直/橫式，
 * 輸出方形會導致 inpaint 結果與原圖比例不符、貼回時錯位。指定 size 修正此問題。
 */
export async function gptSizeForImage(base64: string): Promise<string> {
    const ratio = await detectClosestRatio(base64, 'gpt-image-2');
    const match = GPT_SIZES.find(s => s.ratio === ratio) ?? GPT_SIZES[0];
    return match.w2k;
}

/**
 * 送給 Atlas 前壓縮圖片：最長邊縮到 1024px，轉 JPEG 85%
 * 大幅減少傳輸量（原圖可能 3-5MB → 壓縮後約 200-400KB），加快 API 處理速度
 */
export async function compressForAtlas(
    base64: string,
    maxPx = 1024,
    quality = 0.85,
    keepAlpha = false,  // true → PNG（保留透明），false → JPEG（較小）
    forceReencode = false, // true → 即使尺寸已夠小也轉成指定格式
): Promise<string> {
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
            try {
                const { naturalWidth: w, naturalHeight: h } = img;
                const scale = Math.min(1, maxPx / Math.max(w, h));
                // 已經夠小且不需統一格式時，直接用原圖
                if (scale >= 1 && !forceReencode) { resolve(base64); return; }
                const canvas = document.createElement('canvas');
                canvas.width  = Math.max(1, Math.round(w * scale));
                canvas.height = Math.max(1, Math.round(h * scale));
                const ctx = canvas.getContext('2d')!;
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                resolve(keepAlpha
                    ? canvas.toDataURL('image/png')
                    : canvas.toDataURL('image/jpeg', quality));
            } catch {
                // 跨網域 URL 若污染 canvas，保留原 URL 交由 Atlas 直接抓取。
                resolve(base64);
            }
        };
        img.onerror = () => resolve(base64); // 壓縮失敗就用原圖
        img.src = base64;
    });
}

/** 某模型是否支援圖生圖 */
export function atlasModelSupportsImg2Img(model: AtlasGenerationModel): boolean {
    return !!MODEL_CONFIGS[model].img2imgId;
}

/**
 * 該模型是否支援 seed 種子碼。UI 應據此隱藏 Seed 選項，
 * 避免使用者設定了卻無效（OpenAI gpt-image 系列不支援）。
 * 非 Atlas 模型（如 'gemini'）走各自 SDK，一律視為支援。
 */
export function modelSupportsSeed(model: string): boolean {
    // Gemini 路徑：看目前選的 Gemini 生圖模型（Nano Banana 3 不收 seed，設了會被剔除）
    if (model === 'gemini') return geminiModelAcceptsSeed(getActiveGeminiImageModel());
    const config = MODEL_CONFIGS[model as AtlasGenerationModel];
    return config ? !!config.supportsSeed : true;
}

/** 圖生圖：主參考圖 + 可選的便利貼附加參考圖，回傳生成結果 base64 陣列 */
export async function callAtlasImg2Img(
    prompt: string,
    model: AtlasGenerationModel,
    atlasKey: string,
    referenceImageBase64: string,
    count: number = 2,
    options?: AtlasCallOptions,
    noteRefImages?: string[]   // 便利貼附加參考圖（base64），追加在主參考圖之後
): Promise<string[]> {
    const config = MODEL_CONFIGS[model];
    if (!config.img2imgId) throw new Error(`${model} 不支援圖生圖`);

    // 「原圖比例」→ 自動偵測參考圖實際比例，換算成最接近的 Atlas 比例字串
    let resolvedOptions = options;
    if (options?.ratio === 'Original') {
        const detectedRatio = await detectClosestRatio(referenceImageBase64, model);
        resolvedOptions = { ...options, ratio: detectedRatio };
    }

    // 送出前壓縮所有參考圖（最長邊 1024px），keepAlpha 時改用 PNG 保留透明
    const rawImages = [referenceImageBase64, ...(noteRefImages ?? [])].filter(Boolean).slice(0, config.maxReferenceImages ?? 8);
    const allImages = await Promise.all(rawImages.map(img => compressForAtlas(img, 1024, 0.85, options?.keepAlpha || (config.supportsTransparentBackground && options?.transparentBackground))));

    const submitResults = await Promise.allSettled(
        Array.from({ length: count }, (_, idx) => {
            const finalOptions = resolvedOptions ? {
                ...resolvedOptions,
                seed: resolvedOptions.seed !== undefined ? resolvedOptions.seed + idx : undefined
            } : undefined;
            return postGeneration(buildI2IBody(config, prompt, allImages, finalOptions), atlasKey);
        })
    );
    const predIds = submitResults
        .filter((r): r is PromiseFulfilledResult<string> => r.status === 'fulfilled')
        .map(r => r.value);
    if (predIds.length === 0) {
        const rejected = submitResults.find((r): r is PromiseRejectedResult => r.status === 'rejected');
        if (rejected) throw rejected.reason;
        throw new Error('Atlas img2img: 所有生成請求均失敗');
    }
    const results = await Promise.allSettled(predIds.map(id => pollPrediction(id, atlasKey, undefined, config.predictionPath)));
    const images = results
        .filter((r): r is PromiseFulfilledResult<string[]> => r.status === 'fulfilled')
        .flatMap(r => r.value)
        .filter(Boolean);
    if (images.length === 0) {
        const rejected = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
        if (rejected) throw rejected.reason;
    }
    return images;
}

/**
 * 將遮罩區域設為透明（alpha=0），回傳帶透明度的 PNG base64
 * GPT Image 2 Edit 原生支援透明遮罩：透明區域 = 要重新生成的區域
 */
async function createTransparentMaskedImage(imageBase64: string, maskBase64: string): Promise<string> {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
            const maskImg = new Image();
            maskImg.onload = () => {
                const canvas = document.createElement('canvas');
                canvas.width = img.naturalWidth;
                canvas.height = img.naturalHeight;
                const ctx = canvas.getContext('2d')!;
                ctx.drawImage(img, 0, 0);

                const maskCanvas = document.createElement('canvas');
                maskCanvas.width = maskImg.naturalWidth;
                maskCanvas.height = maskImg.naturalHeight;
                const maskCtx = maskCanvas.getContext('2d')!;
                maskCtx.drawImage(maskImg, 0, 0);
                const maskData = maskCtx.getImageData(0, 0, maskCanvas.width, maskCanvas.height);

                const W = canvas.width, H = canvas.height;
                // 1) 先算每個像素的「洞」強度（1=完全挖空）
                const hole = new Float32Array(W * H);
                for (let y = 0; y < H; y++) {
                    for (let x = 0; x < W; x++) {
                        const mx = Math.floor(x * maskCanvas.width / W);
                        const my = Math.floor(y * maskCanvas.height / H);
                        hole[y * W + x] = maskData.data[(my * maskCanvas.width + mx) * 4] > 128 ? 1 : 0;
                    }
                }
                // 2) 邊緣羽化（box blur ×2 ≈ 平滑漸層）：
                //    硬切的直角 alpha 邊界會被 GPT 當成畫面特徵，沿著洞緣畫出框線；
                //    漸層過渡讓模型自然融合，不會看到銳利邊
                const r = 4;
                const blurPass = (src: Float32Array, horizontal: boolean) => {
                    const dst = new Float32Array(W * H);
                    for (let y = 0; y < H; y++) {
                        for (let x = 0; x < W; x++) {
                            let sum = 0, cnt = 0;
                            for (let d = -r; d <= r; d++) {
                                const nx = horizontal ? x + d : x;
                                const ny = horizontal ? y : y + d;
                                if (nx >= 0 && nx < W && ny >= 0 && ny < H) { sum += src[ny * W + nx]; cnt++; }
                            }
                            dst[y * W + x] = sum / cnt;
                        }
                    }
                    return dst;
                };
                const blurred = blurPass(blurPass(hole, true), false);

                const imgData = ctx.getImageData(0, 0, W, H);
                for (let i = 0; i < W * H; i++) {
                    // 取 max(硬洞, 模糊洞)：洞內保持全透明，邊緣向外漸層（只擴張不內縮，殘影也被涵蓋）
                    const strength = Math.max(hole[i], blurred[i]);
                    if (strength > 0) {
                        imgData.data[i * 4 + 3] = Math.round(imgData.data[i * 4 + 3] * (1 - strength));
                    }
                }
                ctx.putImageData(imgData, 0, 0);
                resolve(canvas.toDataURL('image/png'));
            };
            maskImg.onerror = reject;
            maskImg.src = maskBase64;
        };
        img.onerror = reject;
        img.src = imageBase64;
    });
}

/**
 * 標記編輯（GPT Image 2.6）：不挖洞，改送一張透明的標記層（圈、箭頭、草圖）
 * 指出要改哪裡，改什麼由 prompt 說明。標記層必須與第一張圖同尺寸，且不能與 mask 併用。
 * 比起塗滿遮罩，使用者只要隨手圈一下；代價是實際修改範圍由模型判斷。
 */
export async function callAtlasMarkupEdit(
    prompt: string,
    imageBase64: string,
    markupBase64: string,   // 透明底 + 不透明筆畫，尺寸不拘（這裡會對齊主圖）
    atlasKey: string,
    referenceImages: string[] | undefined,
    size: string | undefined,
    model: 'gpt-image-2.6-sunburst' | 'gpt-image-2.6-flare',
    signal?: AbortSignal,
): Promise<string> {
    const config = MODEL_CONFIGS[model];
    const mainImage = await compressForAtlas(imageBase64, 1536, 1, true, true);
    // 標記層對齊「壓縮後」的主圖像素尺寸，否則 API 會因尺寸不符而拒絕
    const markup = await new Promise<string>((resolve, reject) => {
        const main = new Image();
        main.onload = () => {
            const layer = new Image();
            layer.onload = () => {
                const canvas = document.createElement('canvas');
                canvas.width = main.naturalWidth;
                canvas.height = main.naturalHeight;
                canvas.getContext('2d')!.drawImage(layer, 0, 0, canvas.width, canvas.height);
                resolve(canvas.toDataURL('image/png'));
            };
            layer.onerror = () => reject(new Error('標記圖層讀取失敗'));
            layer.src = markupBase64;
        };
        main.onerror = () => reject(new Error('圖片讀取失敗'));
        main.src = mainImage;
    });
    const references = await Promise.all((referenceImages ?? []).filter(Boolean).slice(0, 9).map(image =>
        image.startsWith('http') ? image : compressForAtlas(image, 1536, 0.9, false, true)));

    const body: Record<string, unknown> = {
        model: config.img2imgId,
        prompt: `${prompt} The markup layer contains hand-drawn red strokes (circles, arrows or scribbles) that only indicate WHERE to apply this change. ` +
            `Apply the edit at the marked location only and keep every other part of the image unchanged. ` +
            `The red strokes are instructions, not content — never render them in the output.`,
        images: [mainImage, ...references],
        markup,
        quality: 'medium',
        output_format: 'png',
        complexity: 'low',
        ...(size ? { size } : {}),
    };
    const predId = await postGeneration(body, atlasKey);
    const results = await pollPrediction(predId, atlasKey, signal, config.predictionPath);
    if (!results[0]) throw new Error('Atlas 標記編輯未回傳圖片');
    return results[0];
}

/**
 * Inpainting via GPT Image 2 Edit
 * 策略：遮罩區域設透明 → 送 GPT Image 2 Edit（原生支援透明遮罩 inpainting）
 * mask: B&W 圖（白=填充區域、黑=保留區域）
 */
export async function callAtlasInpaint(
    prompt: string,
    imageBase64: string,
    maskBase64: string,
    atlasKey: string,
    referenceImages?: string[],
    surroundingContext?: string,
    signal?: AbortSignal,    // ← 傳入後可中止輪詢
    size?: string,           // ← 指定輸出尺寸（外擴必填，e.g. '1024x1536'）；同尺寸 inpaint 可省略
    model: 'gpt-image-2' | 'gpt-image-2.5-sunburst' | 'gpt-image-2.5-flare' | 'gpt-image-2.6-sunburst' | 'gpt-image-2.6-flare' = 'gpt-image-2',
    complexity?: 'low' | 'medium' | 'high', // GPT 2.6：聚焦的局部編輯用 low 較快、也較不會動到洞外
): Promise<string> {
    const config = MODEL_CONFIGS[model];
    const nativeMask = atlasModelSupportsTransparency(model);
    // 透明遮罩圖：讓 GPT Edit 知道哪裡需要重新生成
    const transparentImage = await createTransparentMaskedImage(imageBase64, maskBase64);
    // GPT Image 2 Edit 官方輸入只支援 JPG / PNG。主圖保留 PNG 透明遮罩；
    // 額外參考圖統一轉 JPEG，並限制最長邊，避免多圖 JSON payload 過大。
    const preparedMainImage = await compressForAtlas(transparentImage, 1536, 1, true, true);

    const hasRefs = referenceImages && referenceImages.length > 0;
    const isRemove = !prompt.trim() && !hasRefs;
    const ctxHint = surroundingContext
        ? ` Surrounding environment: ${surroundingContext} — match this lighting, color temperature, materials and atmosphere exactly.`
        : '';

    const trimmedPrompt = prompt.trim();
    let editPrompt: string;
    if (trimmedPrompt) {
        // 呼叫端已組好精確指令（含「參考圖用途」等）→ 直接採用為主體，
        // 不再前置「自行判斷是物件還是風格」這類會製造歧義的通用描述。
        // 只補上「僅改透明區、其餘保留」與環境匹配提示。
        editPrompt = `${trimmedPrompt} Only regenerate the transparent area; keep every pixel outside it unchanged. Match the surrounding lighting, shadows, color temperature, and perspective so the fill blends seamlessly.${ctxHint}`;
    } else if (isRemove) {
        editPrompt = `Seamlessly reconstruct the transparent area to match the surrounding background. Extend the nearby textures, colors, and patterns naturally inward so the result looks like the object was never there.${ctxHint}`;
    } else if (hasRefs) {
        // 保底：有參考圖卻完全沒有任何指令（實務上呼叫端已避免此情況）
        editPrompt = `Use the reference image(s) to fill the transparent area. If the reference shows a specific object or subject, place it naturally into the scene; if it shows a style, texture, or aesthetic, apply that to the fill. Adapt the lighting, shadows, color temperature, and perspective to seamlessly match the surrounding image.${ctxHint}`;
    } else {
        editPrompt = `Seamlessly reconstruct the transparent area to match the surrounding background.${ctxHint}`;
    }

    // images[0] = masked base image; images[1..] = optional reference images。
    // 遠端 URL 不經 canvas 轉檔；Atlas 可直接下載，亦避免 CORS 污染 canvas。
    const preparedReferences = hasRefs
        ? await Promise.all(referenceImages!
            .filter(Boolean)
            .slice(0, 9)
            .map(async image => {
                if (image.startsWith('http')) return image;
                const prepared = await compressForAtlas(image, 1536, 0.9, false, true);
                if (!/^data:image\/(?:jpeg|png);base64,/.test(prepared)) {
                    throw new Error('GPT Image 2 參考圖轉檔失敗，請改用 JPG 或 PNG 圖片');
                }
                return prepared;
            }))
        : [];
    const originalImage = nativeMask ? await compressForAtlas(imageBase64, 1536, 1, true, true) : preparedMainImage;
    const images = [originalImage, ...preparedReferences];

    const body: Record<string, unknown> = {
        model: config.img2imgId,
        ...(nativeMask ? { mask: preparedMainImage } : { enable_base64_output: true }),
        prompt: editPrompt,
        images,
        quality: 'medium',
        output_format: 'png',
        ...(size ? { size } : {}),
        ...(config.supportsGpt26Features && complexity ? { complexity } : {}),
    };
    const predId = await postGeneration(body, atlasKey);
    const results = await pollPrediction(predId, atlasKey, signal, config.predictionPath);
    if (!results[0]) throw new Error('Atlas GPT Image 2 Inpaint 未回傳圖片');
    return results[0];
}

export function isValidAtlasKey(key: string): boolean {
    return key.startsWith('apikey-') && key.length > 10;
}

/** 除錯用：查詢已知 prediction ID */
export async function debugFetchPrediction(predictionId: string, atlasKey: string): Promise<string> {
    const res = await fetch(`${ATLAS_BASE_URL}/model/result/${predictionId}`, {
        headers: { Authorization: `Bearer ${atlasKey}` },
    });
    const json = await res.json();
    return JSON.stringify(json, null, 2);
}
