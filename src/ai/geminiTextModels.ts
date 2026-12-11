/**
 * Gemini 文字理解模型（純 TypeScript，無 React 依賴）
 *
 * 看圖分析、提示詞優化、OCR、拆圖層的物件辨識、語意編輯等「理解」類呼叫，
 * 全部透過 getActiveGeminiTextModel() 取得目前選的模型，不要再寫死模型名稱。
 * 選擇由生成選單寫入 localStorage（yohaku_text_model）。
 */

export const GEMINI_TEXT_MODEL = {
    lite: 'gemini-3.1-flash-lite',   // 省錢快速（預設）
    flash: 'gemini-3.8-flash',       // 平衡
    pro: 'gemini-3.1-pro-preview',   // 最強
} as const;

export const DEFAULT_GEMINI_TEXT_MODEL: string = GEMINI_TEXT_MODEL.lite;

export const TEXT_MODEL_STORAGE_KEY = 'yohaku_text_model';

/** 選單用（顯示順序即選單順序） */
export const GEMINI_TEXT_MODEL_OPTIONS: Array<{ model: string; label: string; short: string; badge: string; hint: string }> = [
    { model: GEMINI_TEXT_MODEL.lite, label: 'Gemini 3.1 Flash-Lite', short: 'Flash-Lite', badge: '省錢快速', hint: '最便宜、最快；看圖、OCR、簡單判斷都夠用（預設）' },
    { model: GEMINI_TEXT_MODEL.flash, label: 'Gemini 3.8 Flash', short: 'Flash', badge: '平衡', hint: '理解力明顯較好，速度仍快；提示詞優化、拆圖層更準，費用約 3 倍' },
    { model: GEMINI_TEXT_MODEL.pro, label: 'Gemini 3.1 Pro', short: 'Pro', badge: '最強', hint: '最聰明但較慢，費用約 8 倍；需付費 Key' },
];

export const VALID_GEMINI_TEXT_MODELS: string[] = Object.values(GEMINI_TEXT_MODEL);

export function isGeminiTextModel(model?: string | null): boolean {
    return !!model && VALID_GEMINI_TEXT_MODELS.includes(model);
}

export function geminiTextModelLabel(model: string, short = false): string {
    const o = GEMINI_TEXT_MODEL_OPTIONS.find(x => x.model === model);
    return o ? (short ? o.short : o.label) : model;
}

/** 目前選的文字理解模型（讀不到或值無效時回傳預設） */
export function getActiveGeminiTextModel(): string {
    try {
        const saved = localStorage.getItem(TEXT_MODEL_STORAGE_KEY);
        if (saved && VALID_GEMINI_TEXT_MODELS.includes(saved)) return saved;
    } catch { /* 隱私模式等讀不到 localStorage */ }
    return DEFAULT_GEMINI_TEXT_MODEL;
}

/** 選用的文字模型因權限／額度／模型不存在失敗、已自動退回預設時發出的事件（App 收到後跳提示） */
export const TEXT_MODEL_FALLBACK_EVENT = 'yohaku:text-model-fallback';

/** 這類錯誤換回預設模型有機會成功（權限、付費層、模型不存在）；過載／網路錯誤則不換 */
export function shouldFallbackTextModel(error: any): boolean {
    const msg = String(error?.message || '').toLowerCase();
    const status = Number(error?.status || error?.code || 0);
    if (status === 403 || status === 404) return true;
    if (status === 429 && /free.?tier|limit: 0|billing|paid/.test(msg)) return true;
    return /permission_denied|not found|not_found|billing|paid tier|free tier|is not supported|unsupported model/.test(msg);
}
