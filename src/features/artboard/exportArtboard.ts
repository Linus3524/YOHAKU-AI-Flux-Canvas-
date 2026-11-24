import type { CanvasElement, ArtboardElement, ImageElement, TextElement, ShapeElement } from '../../types';
import { loadImage, createShapeDataUrl, getTextBoxPadding } from '../../utils/helpers';
import { getTextEffectPadding } from '../../utils/textEffects';
import { rasterizeTextElement } from '../../utils/textRasterize';
import { addEditableTextElementToPdf, type PdfTextMode } from '../../utils/pdfText';
import { removeEmbeddedFontPrograms } from '../../utils/pdfPostprocess';
import { isGradient } from '../../utils/gradientUtils';
import { isElementInArtboard } from './artboardUtils';

export { isElementInArtboard };
import { jsPDF } from 'jspdf';


export type ArtboardImageFormat = 'png' | 'jpeg' | 'webp';

export interface ArtboardImageOptions {
    transparentBackground?: boolean;
    includeElementIds?: ReadonlySet<string>;
    drawBorder?: boolean;
    /** 預設 png。png 無損（保留透明）；jpeg / webp 為有損，檔案小很多 */
    format?: ArtboardImageFormat;
    /** 有損格式的品質 0–1，預設 0.92 */
    quality?: number;
}

const MIME: Record<ArtboardImageFormat, string> = {
    png: 'image/png',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
};

// 匯出單個工作區域為圖片（回傳 base64 data URL）
export const exportArtboardAsImage = async (
    artboard: ArtboardElement,
    allElements: CanvasElement[],
    scale: number = 2,
    options: ArtboardImageOptions = {},
): Promise<string> => {
    // Wait for fonts to load so measureText uses the same metrics as SVG display
    await document.fonts.ready;

    const format = options.format ?? 'png';
    const canvas = document.createElement('canvas');
    canvas.width  = artboard.width  * scale;
    canvas.height = artboard.height * scale;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(scale, scale);

    // 1. 背景（分層 PDF 可要求透明，只輸出指定的非文字區段）
    //    JPEG 沒有 alpha 通道，透明區域會變成黑色 → 一律先鋪白底
    if (!options.transparentBackground) {
        const bg = artboard.backgroundColor || '#ffffff';
        ctx.fillStyle = (format === 'jpeg' && (!bg || bg === 'transparent')) ? '#ffffff' : bg;
        ctx.fillRect(0, 0, artboard.width, artboard.height);
    } else if (format === 'jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, artboard.width, artboard.height);
    }

    // 2. 裁切遮罩 (移除，因為我們需要繪製超出範圍的物件)
    // ctx.save();
    // ctx.beginPath();
    // ctx.rect(0, 0, artboard.width, artboard.height);
    // ctx.clip();

    // 3. 找出範圍內的物件，按 zIndex 排序
    const targets = allElements
        .filter(el =>
            isElementInArtboard(el, artboard) &&
            el.type !== 'note' &&
            (!options.includeElementIds || options.includeElementIds.has(el.id))
        )
        .sort((a, b) => a.zIndex - b.zIndex);

    // 4. 依序繪製
    const ox = artboard.position.x - artboard.width  / 2;
    const oy = artboard.position.y - artboard.height / 2;

    for (const el of targets) {
        ctx.save();
        // 修正座標：相對於 Artboard 左上角
        const lx = el.position.x - ox;
        const ly = el.position.y - oy;
        ctx.translate(lx, ly);
        ctx.rotate((el.rotation * Math.PI) / 180);

        // 建立離屏畫布以隔離效果 (解決淡出遮罩與混合模式衝突)
        const offCanvas = document.createElement('canvas');
        const padding = el.type === 'text'
            ? Math.max(100, getTextEffectPadding(el as TextElement))
            : 100;
        const offScale = el.type === 'text' ? Math.max(1, scale) : 1;
        const offWidth = el.width + padding * 2;
        const offHeight = el.height + padding * 2;
        offCanvas.width = Math.ceil(offWidth * offScale);
        offCanvas.height = Math.ceil(offHeight * offScale);
        const offCtx = offCanvas.getContext('2d');
        if (!offCtx) { ctx.restore(); continue; }
        offCtx.scale(offScale, offScale);
        offCtx.translate(offWidth / 2, offHeight / 2);

        try {
            if (el.type === 'image' || el.type === 'drawing') {
                const img = await loadImage((el as any).src);

                // 套用陰影（canvas shadow 在 drawImage 前設定）
                if ((el as any).shadowEnabled) {
                    offCtx.shadowColor = (el as any).shadowColor ?? 'rgba(0,0,0,0.4)';
                    offCtx.shadowBlur = (el as any).shadowBlur ?? 10;
                    offCtx.shadowOffsetX = (el as any).shadowOffsetX ?? 4;
                    offCtx.shadowOffsetY = (el as any).shadowOffsetY ?? 4;
                }
                offCtx.drawImage(img, -el.width / 2, -el.height / 2, el.width, el.height);
                // 重置陰影，避免影響後續效果
                offCtx.shadowColor = 'transparent';
                offCtx.shadowBlur = 0;
                offCtx.shadowOffsetX = 0;
                offCtx.shadowOffsetY = 0;

                // 處理 fade 效果（作為遮罩應用）
                const fade = (el as ImageElement).fade;
                if (fade && fade.direction !== 'none') {
                    offCtx.save();
                    let gradient;
                    const { direction, intensity } = fade;
                    const w = el.width;
                    const h = el.height;
                    const x = -w / 2;
                    const y = -h / 2;

                    // 修正方向座標：0 為不透明，1 為透明
                    if (direction === 'radial') {
                        // ✅ 修改 radial
                        const cx = x + w / 2;
                        const cy = y + h / 2;
                        
                        // ✅ 修復邏輯相反：intensity 越大，淡出範圍越大，起點越靠近中心
                        const fadeStart = 1 - (intensity / 100);
                        
                        offCtx.save();
                        
                        // ✅ 修復形狀：用 scale 把正圓拉伸成橢圓，模擬 CSS closest-side
                        // 移動原點到圖片中心，依長寬比縮放
                        offCtx.translate(cx, cy);
                        offCtx.scale(w / 2, h / 2);  // 將座標系縮放，讓半徑 1 的圓 = 圖片邊緣
                        
                        // 在縮放後的座標系中，圓心(0,0)，半徑 1
                        gradient = offCtx.createRadialGradient(0, 0, 0, 0, 0, 1);
                        
                        // ✅ 對齊 CSS 邏輯：中心實心，往外漸變到透明
                        // CSS: black (100-intensity)%, ... transparent 100%
                        gradient.addColorStop(0, 'black');
                        if (fadeStart > 0) gradient.addColorStop(fadeStart, 'black');
                        gradient.addColorStop(
                            Math.min(fadeStart + (1 - fadeStart) * 0.25, 1), 'rgba(0,0,0,0.5)'
                        );
                        gradient.addColorStop(
                            Math.min(fadeStart + (1 - fadeStart) * 0.5, 1), 'rgba(0,0,0,0.2)'
                        );
                        gradient.addColorStop(
                            Math.min(fadeStart + (1 - fadeStart) * 0.75, 1), 'rgba(0,0,0,0.05)'
                        );
                        gradient.addColorStop(1, 'transparent');
                        
                        // 在縮放後的座標系中填滿單位圓覆蓋範圍
                        // 需要用逆縮放後的矩形座標填色
                        offCtx.fillStyle = gradient;
                        offCtx.globalCompositeOperation = 'destination-in';
                        offCtx.fillRect(-1, -1, 2, 2);  // 縮放後 -1~1 = 圖片完整範圍
                        
                        offCtx.restore();
                        gradient = undefined; // 避免觸發下方的 linear fillRect
                    } else {
                        // ✅ 修改 linear
                        const fadeEnd = intensity / 100;
                        if (direction === 'top') gradient = offCtx.createLinearGradient(0, y, 0, y + h);
                        else if (direction === 'bottom') gradient = offCtx.createLinearGradient(0, y + h, 0, y);
                        else if (direction === 'left') gradient = offCtx.createLinearGradient(x, 0, x + w, 0);
                        else if (direction === 'right') gradient = offCtx.createLinearGradient(x + w, 0, x, 0);
                        
                        if (gradient) {
                            gradient.addColorStop(0, 'transparent');
                            gradient.addColorStop(fadeEnd * 0.25, 'rgba(0,0,0,0.05)');
                            gradient.addColorStop(fadeEnd * 0.5,  'rgba(0,0,0,0.2)');
                            gradient.addColorStop(fadeEnd * 0.75, 'rgba(0,0,0,0.5)');
                            gradient.addColorStop(fadeEnd, 'black');
                            if (fadeEnd < 1) gradient.addColorStop(1, 'black');
                        }
                    }

                    if (gradient) {
                        offCtx.fillStyle = gradient;
                        offCtx.globalCompositeOperation = 'destination-in';
                        offCtx.fillRect(x, y, w, h);
                    }
                    offCtx.restore();
                }

            } else if (el.type === 'shape') {
                const shapeEl = el as ShapeElement;
                // padding 必須與 createShapeDataUrl 內部一致（sw/2 + 1），否則形狀被等比放大（與合併圖層同一個修正）
                const shapePadding = (shapeEl.strokeWidth || 0) / 2 + 1;
                const dataUrl = await createShapeDataUrl(shapeEl);
                const img = await loadImage(dataUrl);
                const drawW = shapeEl.width + shapePadding * 2;
                const drawH = shapeEl.height + shapePadding * 2;
                offCtx.drawImage(img, -(drawW / 2), -(drawH / 2), drawW, drawH);

            } else if (el.type === 'arrow') {
                const arrowEl = el as any;
                // 箭頭座標需要相對於元素中心點
                const sx = arrowEl.start.x - el.position.x;
                const sy = arrowEl.start.y - el.position.y;
                const ex = arrowEl.end.x - el.position.x;
                const ey = arrowEl.end.y - el.position.y;

                let color = arrowEl.color || '#1D1D1F';
                if (color.startsWith('text-[')) color = color.match(/text-\[(.*?)\]/)?.[1] || '#1D1D1F';
                else if (color.startsWith('text-')) color = '#1D1D1F';

                const strokeWidth = arrowEl.strokeWidth || 2;
                offCtx.strokeStyle = color;
                offCtx.fillStyle = color;
                offCtx.lineWidth = strokeWidth;
                offCtx.lineCap = 'round';
                offCtx.lineJoin = 'round';

                if (arrowEl.strokeStyle === 'dashed') offCtx.setLineDash([strokeWidth * 3, strokeWidth * 2]);
                else if (arrowEl.strokeStyle === 'dotted') offCtx.setLineDash([0, strokeWidth * 2]);
                else offCtx.setLineDash([]);

                const angleEnd   = Math.atan2(ey - sy, ex - sx) * 180 / Math.PI;
                const angleStart = Math.atan2(sy - ey, sx - ex) * 180 / Math.PI;
                const headSize   = strokeWidth * 3;

                offCtx.beginPath();
                offCtx.moveTo(sx, sy);
                offCtx.lineTo(ex, ey);
                offCtx.stroke();
                offCtx.setLineDash([]);

                const drawArrowHead = (x: number, y: number, angleDeg: number, type: string) => {
                    if (type === 'none' || !type) return;
                    const rad = angleDeg * (Math.PI / 180);
                    const rotate = (px: number, py: number) => ({
                        x: x + px * Math.cos(rad) - py * Math.sin(rad),
                        y: y + px * Math.sin(rad) + py * Math.cos(rad),
                    });

                    offCtx.beginPath();
                    if (type === 'triangle') {
                        const p1 = rotate(0, 0);
                        const p2 = rotate(-headSize * 2, -headSize);
                        const p3 = rotate(-headSize * 2, headSize);
                        offCtx.moveTo(p1.x, p1.y);
                        offCtx.lineTo(p2.x, p2.y);
                        offCtx.lineTo(p3.x, p3.y);
                        offCtx.closePath();
                        offCtx.fill();
                    } else if (type === 'arrow') {
                        const p1 = rotate(0, 0);
                        const p2 = rotate(-headSize * 2, -headSize * 1.2);
                        const p3 = rotate(-headSize * 2, headSize * 1.2);
                        offCtx.moveTo(p2.x, p2.y);
                        offCtx.lineTo(p1.x, p1.y);
                        offCtx.lineTo(p3.x, p3.y);
                        offCtx.stroke();
                    } else if (type === 'circle') {
                        const center = rotate(-headSize, 0);
                        offCtx.arc(center.x, center.y, headSize, 0, Math.PI * 2);
                        offCtx.fill();
                    }
                };

                if (arrowEl.endArrowhead && arrowEl.endArrowhead !== 'none') drawArrowHead(ex, ey, angleEnd, arrowEl.endArrowhead);
                if (arrowEl.startArrowhead && arrowEl.startArrowhead !== 'none') drawArrowHead(sx, sy, angleStart, arrowEl.startArrowhead);

            } else if (el.type === 'text') {
                const textEl = el as TextElement;
                const rasterized = await rasterizeTextElement(textEl, offScale);
                const image = await loadImage(rasterized.dataUrl);
                offCtx.drawImage(
                    image,
                    -rasterized.width / 2,
                    -rasterized.height / 2,
                    rasterized.width,
                    rasterized.height,
                );

            } else if (el.type === 'note') {
                const noteEl = el as any;
                if (noteEl.color !== 'bg-transparent') {
                    const bgColor = noteEl.color?.match(/bg-\[(.*?)\]/)?.[1] || '#FFFDE7';
                    offCtx.fillStyle = bgColor;
                    offCtx.beginPath();
                    offCtx.roundRect(-el.width / 2, -el.height / 2, el.width, el.height, 8);
                    offCtx.fill();
                }
                offCtx.fillStyle = '#1D1D1F';
                offCtx.font = '14px -apple-system, sans-serif';
                offCtx.textBaseline = 'top';
                offCtx.textAlign = 'left';
                const noteLines = noteEl.content?.split('\n') || [];
                noteLines.forEach((line: string, i: number) => {
                    offCtx.fillText(line, -el.width / 2 + 12, -el.height / 2 + 12 + i * 20);
                });
            }

            // 將離屏畫布繪製回主畫布，並應用透明度與混合模式
            ctx.globalAlpha = el.opacity ?? 1;
            const blendMode = el.blendMode === 'normal' ? 'source-over' : (el.blendMode ?? 'source-over');
            ctx.globalCompositeOperation = blendMode as GlobalCompositeOperation;
            
            ctx.drawImage(offCanvas, -offWidth / 2, -offHeight / 2, offWidth, offHeight);

        } catch(e) {
            console.error('Failed to draw element:', el.id, el.type, e);
        }

        ctx.restore();
    }

    // 5. 繪製工作區域邊框
    if ((options.drawBorder ?? true) && artboard.showBorder) {
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 2;
        ctx.strokeRect(0, 0, artboard.width, artboard.height);
    }

    ctx.restore();
    return format === 'png'
        ? canvas.toDataURL(MIME.png)
        : canvas.toDataURL(MIME[format], options.quality ?? 0.92);
};

/** 匯出設定：尺寸倍率 + 檔案格式 */
export interface ArtboardExportSettings {
    scale: number;
    format: ArtboardImageFormat;
    quality?: number;
}

const EXT: Record<ArtboardImageFormat, string> = { png: 'png', jpeg: 'jpg', webp: 'webp' };

export const DEFAULT_EXPORT_SETTINGS: ArtboardExportSettings = { scale: 2, format: 'png', quality: 0.92 };

/** 估算 data URL 的實際位元組數（base64 約為原始大小的 4/3） */
export const dataUrlBytes = (dataUrl: string): number => {
    const i = dataUrl.indexOf(',');
    const b64 = i < 0 ? dataUrl : dataUrl.slice(i + 1);
    const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
    return Math.floor((b64.length * 3) / 4) - padding;
};

/** 檔名直接用工作區域名稱；只去掉系統不允許的字元，不加時間戳記。 */
const artboardFileBase = (artboard: ArtboardElement) =>
    (artboard.artboardName || '').trim().replace(/[\\/:*?"<>|]+/g, '_') || 'artboard';

const triggerDownload = (dataUrl: string, filename: string) => {
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
};

// 下載工作區域為圖片檔
export const downloadArtboard = async (
    artboard: ArtboardElement,
    allElements: CanvasElement[],
    settings: ArtboardExportSettings = DEFAULT_EXPORT_SETTINGS,
): Promise<number> => {
    const dataUrl = await exportArtboardAsImage(artboard, allElements, settings.scale, {
        format: settings.format,
        quality: settings.quality,
    });
    triggerDownload(dataUrl, `${artboardFileBase(artboard)}.${EXT[settings.format]}`);
    return dataUrlBytes(dataUrl);
};

export const downloadMultipleArtboards = async (
    artboards: ArtboardElement[],
    allElements: CanvasElement[],
    settings: ArtboardExportSettings = DEFAULT_EXPORT_SETTINGS,
): Promise<void> => {
    // 同名的工作區域才加序號（第二個起 -2、-3…），其餘維持原名
    const seen = new Map<string, number>();
    for (let i = 0; i < artboards.length; i++) {
        const artboard = artboards[i];
        const base = artboardFileBase(artboard);
        const count = (seen.get(base) ?? 0) + 1;
        seen.set(base, count);
        const dataUrl = await exportArtboardAsImage(artboard, allElements, settings.scale, {
            format: settings.format,
            quality: settings.quality,
        });
        triggerDownload(dataUrl, `${count > 1 ? `${base}-${count}` : base}.${EXT[settings.format]}`);
        if (i < artboards.length - 1) {
            await new Promise(resolve => setTimeout(resolve, 400));
        }
    }
};

/**
 * 將所有工作區域匯出為一份 Illustrator 友善 PDF（每個 Artboard 一頁）。
 * - editable-text：保留文字物件，輸出前移除嵌入字型，交由 Illustrator 替換
 * - outlines：所有文字轉為向量外框，不在 PDF 內放入字型
 * - 陰影／光暈：只有效果像素局部點陣化
 * - 其他元素：依 z-index 分段點陣化，確保文字前後的圖層順序不改變
 */
export const createArtboardsPDF = async (
    artboards: ArtboardElement[],
    allElements: CanvasElement[],
    filename = 'YOHAKU-export',
    textMode: PdfTextMode = 'editable-text',
): Promise<jsPDF | null> => {
    if (artboards.length === 0) return null;

    const PX_TO_PT = 0.75;
    let pdf: jsPDF | null = null;

    for (let i = 0; i < artboards.length; i++) {
        const ab = artboards[i];
        const wPt = ab.width  * PX_TO_PT;
        const hPt = ab.height * PX_TO_PT;
        const orientation = wPt >= hPt ? 'landscape' : 'portrait';

        if (i === 0) {
            pdf = new jsPDF({
                orientation,
                unit: 'pt',
                format: [wPt, hPt],
                compress: true,
                putOnlyUsedFonts: true,
            });
            pdf.setProperties({
                title: filename,
                subject: 'YOHAKU editable vector PDF',
                creator: 'YOHAKU AI Flux Canvas',
            });
        } else {
            pdf!.addPage([wPt, hPt], orientation);
        }

        pdf!.setFillColor(ab.backgroundColor || '#ffffff');
        pdf!.rect(0, 0, wPt, hPt, 'F');

        const targets = allElements
            .filter(el => isElementInArtboard(el, ab) && el.type !== 'note')
            .sort((a, b) => a.zIndex - b.zIndex);

        let rasterSegment: CanvasElement[] = [];
        const flushRasterSegment = async () => {
            if (rasterSegment.length === 0) return;
            const ids = new Set(rasterSegment.map(element => element.id));
            const layer = await exportArtboardAsImage(ab, rasterSegment, 2, {
                transparentBackground: true,
                includeElementIds: ids,
                drawBorder: false,
            });
            pdf!.addImage(layer, 'PNG', 0, 0, wPt, hPt, undefined, 'FAST');
            rasterSegment = [];
        };

        for (const element of targets) {
            if (element.type !== 'text') {
                rasterSegment.push(element);
                continue;
            }

            await flushRasterSegment();
            await addEditableTextElementToPdf(pdf!, element as TextElement, ab, textMode);
        }
        await flushRasterSegment();

        if (ab.showBorder) {
            pdf!.setDrawColor('#000000');
            pdf!.setLineWidth(1.5);
            pdf!.rect(0, 0, wPt, hPt, 'S');
        }
    }

    return pdf;
};

export const exportArtboardsAsPDF = async (
    artboards: ArtboardElement[],
    allElements: CanvasElement[],
    filename = 'YOHAKU-export',
    textMode: PdfTextMode = 'editable-text',
): Promise<void> => {
    const bytes = await createArtboardsPDFBytes(artboards, allElements, filename, textMode);
    if (!bytes) return;

    const blob = new Blob([bytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${filename}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/**
 * 建立最終 PDF 位元組。獨立於下載動作，方便桌面端與自動化驗證：
 * - editable-text 會移除字型程式，但保留文字物件與 Unicode 對照。
 * - outlines 不含文字物件，只有向量路徑。
 */
export const createArtboardsPDFBytes = async (
    artboards: ArtboardElement[],
    allElements: CanvasElement[],
    filename = 'YOHAKU-export',
    textMode: PdfTextMode = 'editable-text',
): Promise<Uint8Array | null> => {
    const pdf = await createArtboardsPDF(artboards, allElements, filename, textMode);
    if (!pdf) return null;

    const output = pdf.output('arraybuffer');
    return textMode === 'editable-text'
        ? removeEmbeddedFontPrograms(output)
        : new Uint8Array(output);
};

// ─── SVG 匯出 ───────────────────────────────────────────────────────────────

function escapeXml(str: string): string {
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

/**
 * 單一 Artboard → SVG 字串
 * 圖片為獨立 <image>，文字為 <text>，形狀為向量
 */
export const exportArtboardAsSVG = async (
    artboard: ArtboardElement,
    allElements: CanvasElement[],
): Promise<string> => {
    const targets = allElements
        .filter(el => isElementInArtboard(el, artboard) && el.type !== 'note')
        .sort((a, b) => a.zIndex - b.zIndex);

    const ox = artboard.position.x - artboard.width  / 2;
    const oy = artboard.position.y - artboard.height / 2;

    const parts: string[] = [];

    for (const el of targets) {
        const cx  = el.position.x - ox;
        const cy  = el.position.y - oy;
        const x   = cx - el.width  / 2;
        const y   = cy - el.height / 2;
        const rot = el.rotation ? `rotate(${el.rotation} ${cx} ${cy})` : '';
        const tr  = rot ? `transform="${rot}"` : '';
        const op  = (el.opacity ?? 1) < 1 ? `opacity="${el.opacity}"` : '';

        if (el.type === 'image' || el.type === 'drawing') {
            const src = (el as any).src as string;
            if (!src) continue;

            // xlink:href（SVG 1.1 / Illustrator）+ href（SVG 2.0）雙重相容
            parts.push(
                `<image ${tr} ${op} x="${x.toFixed(2)}" y="${y.toFixed(2)}" ` +
                `width="${el.width}" height="${el.height}" ` +
                `xlink:href="${src}" href="${src}" preserveAspectRatio="none"/>`
            );

        } else if (el.type === 'text') {
            const te = el as TextElement;
            const weight = te.isBold   ? 'bold'   : 'normal';
            const style  = te.isItalic ? 'italic' : 'normal';
            const deco   = te.isUnderline ? 'underline' : 'none';
            const anchor = te.align === 'center' ? 'middle' : te.align === 'right' ? 'end' : 'start';
            // 與畫布渲染對齊：padding 來自 getTextBoxPadding、行垂直置中、dominant-baseline central
            const pad = getTextBoxPadding(te);
            const anchorX = te.align === 'center' ? cx : te.align === 'right' ? x + el.width - pad : x + pad;
            const lineH   = te.fontSize * (te.lineHeight ?? 1.3);
            const lines   = te.text.split('\n');
            const totalH  = lines.length * lineH;
            const firstLineCenterY = y + (el.height - totalH) / 2 + lineH / 2;

            const tspans = lines.map((line, i) =>
                `<tspan x="${anchorX.toFixed(2)}" dy="${i === 0 ? 0 : lineH}">${escapeXml(line || ' ')}</tspan>`
            ).join('');

            parts.push(
                `<text ${tr} ${op} ` +
                `x="${anchorX.toFixed(2)}" y="${firstLineCenterY.toFixed(2)}" ` +
                `font-size="${te.fontSize}" font-family="${escapeXml(te.fontFamily)}" ` +
                `font-weight="${weight}" font-style="${style}" text-decoration="${deco}" ` +
                `fill="${te.color}" text-anchor="${anchor}" dominant-baseline="central">${tspans}</text>`
            );

        } else if (el.type === 'shape') {
            const se = el as ShapeElement;
            const hw = el.width  / 2;
            const hh = el.height / 2;
            let shapeTag = '';

            // 漸層（SVG 屬性吃不下 CSS linear-gradient）或非基本形狀 → 點陣化成 PNG 內嵌
            const isVectorizable = se.shapeType === 'rectangle' || se.shapeType === 'rounded_rect' || se.shapeType === 'circle';
            if (isGradient(se.fillColor) || isGradient(se.strokeColor) || !isVectorizable) {
                const dataUrl = await createShapeDataUrl(se);
                if (dataUrl) {
                    // createShapeDataUrl 會外擴 strokeWidth/2 + 1 的邊距，擺放時要補回去
                    const pad = (se.strokeWidth || 0) / 2 + 1;
                    parts.push(
                        `<image ${tr} ${op} x="${(x - pad).toFixed(2)}" y="${(y - pad).toFixed(2)}" ` +
                        `width="${el.width + pad * 2}" height="${el.height + pad * 2}" ` +
                        `xlink:href="${dataUrl}" href="${dataUrl}" preserveAspectRatio="none"/>`
                    );
                }
                continue;
            }

            if (se.shapeType === 'rectangle' || se.shapeType === 'rounded_rect') {
                const rx = se.shapeType === 'rounded_rect' ? Math.min(hw, hh) * 0.2 : 0;
                shapeTag = `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${el.width}" height="${el.height}" rx="${rx}" ry="${rx}"`;
            } else {
                shapeTag = `<ellipse cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" rx="${hw}" ry="${hh}"`;
            }

            const fillAttr   = `fill="${se.fillColor || 'transparent'}"`;
            const strokeAttr = se.strokeWidth
                ? `stroke="${se.strokeColor || '#000'}" stroke-width="${se.strokeWidth}"`
                : 'stroke="none"';

            parts.push(`${shapeTag} ${tr} ${op} ${fillAttr} ${strokeAttr}/>`);

        } else if (el.type === 'arrow') {
            const ae = el as any;
            const sx = ae.start.x - ox;
            const sy = ae.start.y - oy;
            const ex2 = ae.end.x - ox;
            const ey2 = ae.end.y - oy;
            const sw   = ae.strokeWidth || 2;
            const color = ae.color || '#1D1D1F';

            parts.push(
                `<line ${op} x1="${sx.toFixed(2)}" y1="${sy.toFixed(2)}" ` +
                `x2="${ex2.toFixed(2)}" y2="${ey2.toFixed(2)}" ` +
                `stroke="${color}" stroke-width="${sw}" stroke-linecap="round"/>`
            );
        }
    }

    return [
        '<?xml version="1.0" encoding="UTF-8"?>',
        `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"`,
        `     width="${artboard.width}" height="${artboard.height}"`,
        `     viewBox="0 0 ${artboard.width} ${artboard.height}">`,
        `  <rect width="${artboard.width}" height="${artboard.height}" fill="${artboard.backgroundColor || '#ffffff'}"/>`,
        ...parts.map(p => '  ' + p),
        '</svg>',
    ].join('\n');
};

/** 下載單一 Artboard SVG 檔案 */
export const downloadArtboardAsSVG = async (
    artboard: ArtboardElement,
    allElements: CanvasElement[],
): Promise<void> => {
    const svgStr = await exportArtboardAsSVG(artboard, allElements);
    const blob   = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url    = URL.createObjectURL(blob);
    const link   = document.createElement('a');
    link.href     = url;
    link.download = `${artboardFileBase(artboard)}.svg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
};
