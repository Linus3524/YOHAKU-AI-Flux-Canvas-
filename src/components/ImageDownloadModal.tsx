import React, { useEffect, useMemo, useState } from 'react';
import { Icon } from './Icon';
import type { ImageElement } from '../types';
import { specialImageFormat } from '../utils/imageFormat';
import {
    MAX_DOWNLOAD_EDGE,
    downloadFileName,
    effectiveFormat,
    elementHasEffects,
    loadDownloadSettings,
    loadImageElement,
    needsRender,
    originalExt,
    renderImageForDownload,
    saveDownloadSettings,
    targetSize,
    triggerBlobDownload,
    type DownloadFormat,
    type DownloadSizeMode,
    type ImageDownloadSettings,
} from '../utils/imageDownload';

interface ImageDownloadModalProps {
    elements: ImageElement[];
    onClose: () => void;
    showToast: (msg: string) => void;
}

const FORMATS: { key: DownloadFormat; label: string; hint: string }[] = [
    { key: 'original', label: '原始檔案', hint: '不重新壓縮，畫質與原圖完全相同；GIF 動圖與 SVG 會保留原格式' },
    { key: 'png', label: 'PNG', hint: '無損、支援透明背景；照片類內容檔案最大' },
    { key: 'jpeg', label: 'JPG', hint: '照片類檔案最小，不支援透明背景（自動鋪白底）' },
    { key: 'webp', label: 'WebP', hint: '體積小且支援透明，但部分舊軟體不支援' },
];

const SIZES: { key: DownloadSizeMode; label: string }[] = [
    { key: 'original', label: '原始' },
    { key: 'half', label: '50%' },
    { key: 'quarter', label: '25%' },
    { key: 'canvas', label: '畫布大小' },
    { key: 'custom', label: '自訂' },
];

const formatBytes = (b: number) =>
    b >= 1024 * 1024 ? (b / 1024 / 1024).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';

const Segmented = <K extends string>({ options, value, onChange, disabled }: {
    options: { key: K; label: string; hint?: string; disabled?: boolean }[];
    value: K;
    onChange: (key: K) => void;
    disabled?: boolean;
}) => (
    <div className={`flex flex-1 bg-[#F5F5F7] rounded-lg p-0.5 ${disabled ? 'opacity-40 pointer-events-none' : ''}`}>
        {options.map(option => (
            <button
                key={option.key}
                type="button"
                disabled={option.disabled}
                onClick={() => onChange(option.key)}
                title={option.hint}
                className={`flex-1 py-1.5 rounded-md text-[11px] font-bold transition-all whitespace-nowrap px-1 disabled:opacity-35 disabled:cursor-not-allowed ${value === option.key ? 'bg-white shadow-sm text-[#1D1D1F]' : 'text-[#86868B] hover:text-[#1D1D1F]'}`}
            >
                {option.label}
            </button>
        ))}
    </div>
);

export function ImageDownloadModal({ elements, onClose, showToast }: ImageDownloadModalProps) {
    const [settings, setSettings] = useState<ImageDownloadSettings>(loadDownloadSettings);
    const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
    const [estimate, setEstimate] = useState<{ bytes: number; w: number; h: number } | null>(null);
    const [estimating, setEstimating] = useState(false);
    const [isDownloading, setIsDownloading] = useState(false);

    const isBatch = elements.length > 1;
    const first = elements[0];
    const special = !isBatch && first ? specialImageFormat(first.src) : null;
    const anyEffects = elements.some(el => elementHasEffects(el) && !specialImageFormat(el.src));
    // 單張且必須重新合成（陰影／淡出／翻轉）時，原始檔案不可選
    const originalBlocked = !isBatch && !!first && needsRender(first, settings);
    const shownFormat: DownloadFormat = !isBatch && first ? effectiveFormat(first, settings) : settings.format;
    const reencoding = shownFormat !== 'original';

    const update = (patch: Partial<ImageDownloadSettings>) => setSettings(prev => ({ ...prev, ...patch }));

    // 單張：讀原圖尺寸
    useEffect(() => {
        if (isBatch || !first) return;
        let alive = true;
        loadImageElement(first.src)
            .then(img => { if (alive) setNatural({ w: img.naturalWidth, h: img.naturalHeight }); })
            .catch(() => { if (alive) setNatural(null); });
        return () => { alive = false; };
    }, [first, isBatch]);

    // 單張：實際跑一次輸出來預估檔案大小（內容差異極大，用公式算不準）
    useEffect(() => {
        if (isBatch || !first) return;
        let alive = true;
        setEstimating(true);
        const timer = setTimeout(() => {
            renderImageForDownload(first, settings)
                .then(result => { if (alive) setEstimate({ bytes: result.blob.size, w: result.width, h: result.height }); })
                .catch(() => { if (alive) setEstimate(null); })
                .finally(() => { if (alive) setEstimating(false); });
        }, 250);
        return () => { alive = false; clearTimeout(timer); };
    }, [first, isBatch, settings]);

    const outputSize = useMemo(() => {
        if (isBatch || !first || !natural) return null;
        return targetSize(natural, first, { ...settings, format: shownFormat });
    }, [first, isBatch, natural, settings, shownFormat]);

    const upscaled = !!outputSize && reencoding && outputSize.scale > 1.001;
    const transparentToJpg = shownFormat === 'jpeg';
    const staticFromSpecial = reencoding && (special || (isBatch && elements.some(el => specialImageFormat(el.src))));

    const handleDownload = async () => {
        if (isDownloading) return;
        setIsDownloading(true);
        saveDownloadSettings(settings);
        let failed = 0;
        try {
            for (let i = 0; i < elements.length; i++) {
                try {
                    const result = await renderImageForDownload(elements[i], settings);
                    triggerBlobDownload(result.blob, downloadFileName(elements[i], result.ext, i + 1));
                } catch {
                    failed += 1;
                }
                // 瀏覽器會擋住短時間內連續觸發的下載，批次時間隔一下
                if (i < elements.length - 1) await new Promise(r => setTimeout(r, 300));
            }
            if (failed > 0) showToast(`⚠️ ${failed} 張圖片下載失敗，請改用較小的尺寸再試`);
            onClose();
        } finally {
            setIsDownloading(false);
        }
    };

    if (!first) return null;

    return (
        <div
            className="fixed inset-0 z-[7000] flex items-center justify-center bg-black/25 p-4"
            onMouseDown={onClose}
            onKeyDown={event => {
                // 不讓按鍵傳到畫布（否則焦點在按鈕上時按 Delete 會刪掉選取的圖片）
                event.stopPropagation();
                if (event.key === 'Escape') onClose();
            }}
        >
            <section
                className="w-full max-w-[400px] rounded-2xl bg-white shadow-[0_20px_60px_rgba(0,0,0,0.18)] border border-black/5"
                onMouseDown={event => event.stopPropagation()}
            >
                <header className="flex items-start justify-between px-5 pt-4 pb-3">
                    <div className="min-w-0">
                        <h2 className="text-[15px] font-bold text-[#1D1D1F]">{isBatch ? `下載 ${elements.length} 張圖片` : '下載圖片'}</h2>
                        <p className="mt-0.5 truncate text-[11px] text-[#86868B]">
                            {isBatch ? '設定套用到每一張，尺寸依各自原圖比例計算' : (first.name || '未命名圖片')}
                            {!isBatch && natural ? ` · 原圖 ${natural.w} × ${natural.h} px` : ''}
                        </p>
                    </div>
                    <button type="button" onClick={onClose} className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-[#86868B] hover:bg-[#F5F5F7]" title="關閉">
                        <Icon name="close" size={16} />
                    </button>
                </header>

                <div className="space-y-3 px-5 pb-4">
                    <div className="space-y-1.5">
                        <span className="text-[10px] font-bold text-[#86868B] uppercase tracking-wider">格式</span>
                        <div className="flex">
                            <Segmented
                                options={FORMATS.map(f => ({
                                    ...f,
                                    label: f.key === 'original' && special ? `原始（${special.toUpperCase()}）` : f.label,
                                    disabled: f.key === 'original' && originalBlocked,
                                    hint: f.key === 'original' && originalBlocked ? '圖片套用了陰影、淡出或翻轉，需要重新合成，會以 PNG 輸出' : f.hint,
                                }))}
                                value={shownFormat}
                                onChange={format => update({ format })}
                            />
                        </div>
                        <p className="text-[10px] leading-snug text-[#86868B]">
                            {originalBlocked && settings.format === 'original'
                                ? '圖片套用了陰影、淡出或翻轉，需要重新合成，會以 PNG 輸出。'
                                : FORMATS.find(f => f.key === shownFormat)?.hint}
                        </p>
                    </div>

                    <div className="space-y-1.5">
                        <span className="text-[10px] font-bold text-[#86868B] uppercase tracking-wider">尺寸</span>
                        <div className="flex">
                            <Segmented options={SIZES} value={reencoding ? settings.sizeMode : 'original'} onChange={sizeMode => update({ sizeMode })} disabled={!reencoding} />
                        </div>
                        {!reencoding && <p className="text-[10px] text-[#86868B]">原始檔案不重新取樣，維持原圖尺寸。</p>}
                        {reencoding && settings.sizeMode === 'custom' && (
                            <label className="flex items-center gap-2 text-[11px] text-[#1D1D1F]">
                                最長邊
                                <input
                                    type="number"
                                    min={16}
                                    max={MAX_DOWNLOAD_EDGE}
                                    step={1}
                                    value={settings.customLongEdge}
                                    onChange={event => update({ customLongEdge: Math.max(16, Math.min(MAX_DOWNLOAD_EDGE, Math.round(Number(event.target.value) || 16))) })}
                                    className="w-24 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 font-mono text-[12px] outline-none focus:border-[#007AFF]"
                                />
                                px
                            </label>
                        )}
                        {reencoding && settings.sizeMode === 'canvas' && (
                            <p className="text-[10px] text-[#86868B]">以圖片在畫布上的顯示大小輸出（100% 縮放時看到的像素）。</p>
                        )}
                    </div>

                    {(shownFormat === 'jpeg' || shownFormat === 'webp') && (
                        <div className="space-y-1">
                            <div className="flex items-center justify-between">
                                <span className="text-[10px] font-bold text-[#86868B] uppercase tracking-wider">品質</span>
                                <span className="font-mono text-[11px] text-[#1D1D1F]">{Math.round(settings.quality * 100)}</span>
                            </div>
                            <input
                                type="range"
                                min={50}
                                max={100}
                                value={Math.round(settings.quality * 100)}
                                onChange={event => update({ quality: Number(event.target.value) / 100 })}
                                className="w-full accent-[#007AFF]"
                                aria-label="輸出品質"
                            />
                        </div>
                    )}

                    {anyEffects && (
                        <label className="flex cursor-pointer items-center gap-2 text-[11px] text-[#1D1D1F]">
                            <input type="checkbox" checked={settings.includeEffects} onChange={event => update({ includeEffects: event.target.checked })} className="h-3.5 w-3.5 accent-[#007AFF]" />
                            包含陰影與淡出效果
                        </label>
                    )}

                    <div className="flex items-baseline justify-between rounded-lg bg-[#F5F5F7] px-3 py-2">
                        <span className="font-mono text-[11px] text-[#1D1D1F]">
                            {isBatch
                                ? `${elements.length} 張 · ${FORMATS.find(f => f.key === settings.format)?.label}`
                                : estimate ? `${estimate.w} × ${estimate.h} px` : outputSize ? `${outputSize.w} × ${outputSize.h} px` : '—'}
                        </span>
                        {!isBatch && (
                            <span className="font-mono text-[11px] text-[#86868B]">{estimating ? '計算中…' : estimate ? `約 ${formatBytes(estimate.bytes)}` : ''}</span>
                        )}
                    </div>

                    {(transparentToJpg || upscaled || staticFromSpecial) && (
                        <div className="space-y-0.5 text-[10px] leading-snug text-[#FF9500]">
                            {transparentToJpg && <p>JPG 不支援透明背景，透明處會鋪上白底。</p>}
                            {upscaled && <p>超過原圖解析度只是把像素放大，不會更清晰；需要更清晰請用右鍵「智能放大」。</p>}
                            {staticFromSpecial && <p>GIF 動圖與 SVG 轉成這個格式後會變成靜態圖片。</p>}
                        </div>
                    )}
                </div>

                <footer className="flex justify-end gap-2 border-t border-black/5 px-5 py-3">
                    <button type="button" onClick={onClose} className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-bold text-[#86868B] hover:bg-[#F5F5F7]">取消</button>
                    <button
                        type="button"
                        onClick={() => void handleDownload()}
                        disabled={isDownloading}
                        className="flex items-center gap-1.5 rounded-xl bg-[#007AFF] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#0066CC] disabled:opacity-60"
                    >
                        <Icon name="download" size={14} />
                        {isDownloading ? '處理中…' : isBatch ? `下載 ${elements.length} 張` : '下載'}
                    </button>
                </footer>
            </section>
        </div>
    );
}
