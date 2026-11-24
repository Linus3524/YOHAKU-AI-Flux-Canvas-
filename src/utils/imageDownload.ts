/**
 * 右鍵「下載圖片」的輸出：格式、尺寸、品質。
 *
 * 預設（原始檔案＋原始尺寸）與舊行為一致：不重新壓縮，直接存元素持有的原圖。
 * 只有在選了其他格式／尺寸，或圖片帶有陰影、淡出、翻轉時，才用 Canvas 重新合成。
 */
import { renderImageElementToDataUrl } from './helpers';
import { normalizeSvgDataUrl, specialImageFormat } from './imageFormat';
import type { ImageElement } from '../types';

export type DownloadFormat = 'original' | 'png' | 'jpeg' | 'webp';
export type DownloadSizeMode = 'original' | 'half' | 'quarter' | 'canvas' | 'custom';

export interface ImageDownloadSettings {
    format: DownloadFormat;
    sizeMode: DownloadSizeMode;
    /** sizeMode = custom 時的最長邊（px） */
    customLongEdge: number;
    /** JPG／WebP 品質 0.5～1 */
    quality: number;
    /** 圖片有陰影／淡出時是否一併輸出 */
    includeEffects: boolean;
}

export const DEFAULT_DOWNLOAD_SETTINGS: ImageDownloadSettings = {
    format: 'original',
    sizeMode: 'original',
    customLongEdge: 2048,
    quality: 0.9,
    includeEffects: true,
};

/** 單邊上限：超過時瀏覽器的 Canvas 可能直接失敗。 */
export const MAX_DOWNLOAD_EDGE = 8192;

const SETTINGS_KEY = 'yohaku_download_settings';

export function loadDownloadSettings(): ImageDownloadSettings {
    try {
        const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
        return saved ? { ...DEFAULT_DOWNLOAD_SETTINGS, ...saved } : DEFAULT_DOWNLOAD_SETTINGS;
    } catch {
        return DEFAULT_DOWNLOAD_SETTINGS;
    }
}

export function saveDownloadSettings(settings: ImageDownloadSettings) {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* 無痕模式等情況，忽略 */ }
}

type DownloadableElement = Pick<ImageElement, 'src' | 'width' | 'height' | 'name' | 'flipX' | 'flipY' | 'fade' | 'shadowEnabled' | 'shadowColor' | 'shadowBlur' | 'shadowOffsetX' | 'shadowOffsetY'>;

export const elementHasEffects = (el: DownloadableElement) =>
    !!el.shadowEnabled || (!!el.fade && el.fade.direction !== 'none');

/** 這張圖用目前設定是否必須重新合成（不能直接存原檔）。 */
export const needsRender = (el: DownloadableElement, settings: ImageDownloadSettings) =>
    (settings.includeEffects && elementHasEffects(el) && !specialImageFormat(el.src)) || !!el.flipX || !!el.flipY;

/** 實際採用的格式：要求原檔但必須重新合成時，改用 PNG（保留透明）。 */
export const effectiveFormat = (el: DownloadableElement, settings: ImageDownloadSettings): DownloadFormat =>
    settings.format === 'original' && needsRender(el, settings) ? 'png' : settings.format;

const MIME: Record<Exclude<DownloadFormat, 'original'>, string> = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' };
const EXT_BY_MIME: Record<string, string> = {
    'image/png': '.png', 'image/jpeg': '.jpg', 'image/jpg': '.jpg', 'image/webp': '.webp',
    'image/gif': '.gif', 'image/svg+xml': '.svg', 'image/avif': '.avif',
};

const mimeOfDataUrl = (src: string) => src.match(/^data:([^;,]+)/)?.[1]?.toLowerCase() ?? 'image/png';

/** 原檔的實際副檔名（舊版一律寫 .png，JPEG／WebP 原圖會被存成錯的副檔名）。 */
export const originalExt = (src: string) => EXT_BY_MIME[mimeOfDataUrl(src)] ?? '.png';

export function loadImageElement(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('圖片讀取失敗'));
        img.src = specialImageFormat(src) === 'svg' ? normalizeSvgDataUrl(src) : src;
    });
}

/** 依尺寸模式算出輸出像素（以原圖解析度為基準）。 */
export function targetSize(
    natural: { w: number; h: number },
    el: Pick<ImageElement, 'width' | 'height'>,
    settings: ImageDownloadSettings,
): { w: number; h: number; scale: number } {
    const { w, h } = natural;
    const longEdge = Math.max(w, h) || 1;
    let scale = 1;
    if (settings.format !== 'original') {
        switch (settings.sizeMode) {
            case 'half': scale = 0.5; break;
            case 'quarter': scale = 0.25; break;
            case 'canvas': scale = (el.width || w) / (w || 1); break;
            case 'custom': scale = Math.max(1, settings.customLongEdge || 1) / longEdge; break;
        }
    }
    scale = Math.min(scale, MAX_DOWNLOAD_EDGE / longEdge);
    return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)), scale };
}

/** 大幅縮小時分段減半，避免一次縮太多產生鋸齒與摩爾紋。 */
function drawScaled(source: CanvasImageSource, sw: number, sh: number, tw: number, th: number): HTMLCanvasElement {
    let current: CanvasImageSource = source;
    let cw = sw, ch = sh;
    while (cw / 2 >= tw && ch / 2 >= th) {
        const step = document.createElement('canvas');
        step.width = Math.max(1, Math.round(cw / 2));
        step.height = Math.max(1, Math.round(ch / 2));
        const sctx = step.getContext('2d')!;
        sctx.imageSmoothingEnabled = true;
        sctx.imageSmoothingQuality = 'high';
        sctx.drawImage(current, 0, 0, cw, ch, 0, 0, step.width, step.height);
        current = step; cw = step.width; ch = step.height;
    }
    const out = document.createElement('canvas');
    out.width = tw; out.height = th;
    const ctx = out.getContext('2d')!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(current, 0, 0, cw, ch, 0, 0, tw, th);
    return out;
}

export interface RenderedDownload {
    blob: Blob;
    ext: string;
    width: number;
    height: number;
}

const dataUrlToBlob = async (src: string) => (await fetch(src)).blob();

/** 依設定產生要下載的檔案。 */
export async function renderImageForDownload(el: DownloadableElement, settings: ImageDownloadSettings): Promise<RenderedDownload> {
    const format = effectiveFormat(el, settings);
    const img = await loadImageElement(el.src);
    const natural = { w: img.naturalWidth || el.width, h: img.naturalHeight || el.height };

    // 原始檔案：完全不動
    if (format === 'original') {
        return { blob: await dataUrlToBlob(el.src), ext: originalExt(el.src), width: natural.w, height: natural.h };
    }

    // 先合成陰影／淡出（以原圖解析度，含陰影外擴的留白）
    let source: CanvasImageSource = img;
    let sw = natural.w, sh = natural.h;
    if (settings.includeEffects && elementHasEffects(el) && !specialImageFormat(el.src)) {
        const composed = await loadImageElement(await renderImageElementToDataUrl({
            src: el.src, width: el.width, height: el.height,
            shadowEnabled: el.shadowEnabled, shadowColor: el.shadowColor, shadowBlur: el.shadowBlur,
            shadowOffsetX: el.shadowOffsetX, shadowOffsetY: el.shadowOffsetY, fade: el.fade,
        }));
        source = composed; sw = composed.naturalWidth; sh = composed.naturalHeight;
    }

    // 尺寸以原圖為基準計算倍率，再套到合成後的畫面（陰影留白跟著等比縮放）
    const { scale } = targetSize(natural, el, settings);
    const tw = Math.max(1, Math.round(sw * scale));
    const th = Math.max(1, Math.round(sh * scale));
    const scaled = drawScaled(source, sw, sh, tw, th);

    const out = document.createElement('canvas');
    out.width = tw; out.height = th;
    const ctx = out.getContext('2d')!;
    if (format === 'jpeg') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, tw, th); }
    ctx.save();
    ctx.translate(el.flipX ? tw : 0, el.flipY ? th : 0);
    ctx.scale(el.flipX ? -1 : 1, el.flipY ? -1 : 1);
    ctx.drawImage(scaled, 0, 0);
    ctx.restore();

    const blob = await new Promise<Blob | null>(resolve => out.toBlob(resolve, MIME[format], format === 'png' ? undefined : settings.quality));
    if (!blob) throw new Error('輸出失敗，圖片可能太大，請改用較小的尺寸');
    return { blob, ext: format === 'jpeg' ? '.jpg' : `.${format}`, width: tw, height: th };
}

export function downloadFileName(el: { name?: string }, ext: string, fallbackIndex?: number) {
    const base = (el.name || '').trim().replace(/[\\/:*?"<>|]+/g, '_').replace(/\.(png|jpe?g|webp|gif|svg|avif)$/i, '')
        || `canvas-image-${fallbackIndex ?? Date.now()}`;
    return `${base}${ext}`;
}

export function triggerBlobDownload(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
