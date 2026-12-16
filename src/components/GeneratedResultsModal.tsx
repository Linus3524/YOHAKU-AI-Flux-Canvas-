import { useEffect, useState, type MutableRefObject } from 'react';
import { TypographyResultPicker, resultLabel, type TypographyResultAction } from './TypographyResultPicker';
import type { TypographyConfig } from '../skills/typography/compiler';

export type ResultMeta = { prompt?: string; seed?: number; model?: string };

/** 提示詞紀錄的純文字格式（複製與下載 .txt 共用） */
export const formatResultMeta = (m?: ResultMeta) => [
  m?.model ? `模型：${m.model}` : '',
  m?.seed != null ? `Seed：${m.seed}` : '',
  '',
  '提示詞：',
  m?.prompt || '（沒有記錄）',
].filter((l, i) => l || i > 1).join('\n');

export const GeneratedResultsModal = ({
  generatedImages,
  generatedImagesMetadata,
  logoBgProcessedRef,
  onClose,
  onAddToCanvas,
  onDownload,
  typography,
}: {
  generatedImages: string[];
  generatedImagesMetadata?: ResultMeta[] | null;
  logoBgProcessedRef: MutableRefObject<string[] | null>;
  onClose: () => void;
  onAddToCanvas: (imageUrl: string) => void;
  onDownload: (imageUrl: string, meta?: ResultMeta) => void;
  /** 標準字：選一張直接延伸 */
  typography?: { cfg: TypographyConfig; busy: boolean; classic?: boolean; board?: boolean; cellNames?: string[]; onAction: (a: TypographyResultAction) => void } | null;
}) => {
  const [picked, setPicked] = useState(0);
  const [infoIdx, setInfoIdx] = useState<number | null>(null);
  // 標準字結果：按鈕放在每張圖下方，不用會遮住圖的懸停層
  const compactCards = !!typography;
  const [copied, setCopied] = useState(false);
  useEffect(() => { setPicked(0); setInfoIdx(null); }, [generatedImages]);
  const info = infoIdx != null ? generatedImagesMetadata?.[infoIdx] : undefined;
  const copyInfo = async () => {
    try { await navigator.clipboard.writeText(formatResultMeta(info)); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* 剪貼簿被擋就略過 */ }
  };
  return (
  <div
    // 要蓋過工作區域設定（z-5000）等浮動面板
    className="fixed inset-0 z-[5500] flex items-center justify-center p-6"
    style={{ background: 'rgba(240,240,245,0.82)', backdropFilter: 'blur(12px)' }}
  >
    <div
      className={`relative flex flex-col ${typography ? 'overflow-y-auto' : ''}`}
      style={{
        background: '#ffffff',
        border: '1px solid rgba(0,0,0,0.08)',
        boxShadow: '0 32px 64px -16px rgba(0,0,0,0.18), 0 8px 24px rgba(0,0,0,0.08)',
        borderRadius: '24px',
        padding: '2rem',
        width: '100%',
        maxWidth: generatedImages.length === 1 ? 'min(80vw, 640px)' : typography && generatedImages.length === 4 ? '980px' : '820px',
        maxHeight: '90vh',
        animation: 'resultModalPop 0.35s cubic-bezier(0.16,1,0.3,1) forwards',
      }}
      onClick={e => e.stopPropagation()}
    >
      <style>{`
        @keyframes resultModalPop {
          from { opacity: 0; transform: scale(0.95) translateY(12px); }
          to   { opacity: 1; transform: scale(1)    translateY(0);    }
        }
        .result-img-card .card-action-overlay { opacity: 0; }
        .result-img-card:hover .card-action-overlay { opacity: 1; }
        .result-img-card .card-action-btns { opacity: 0; transform: translateY(12px); transition: opacity 0.25s ease, transform 0.25s ease; }
        .result-img-card:hover .card-action-btns { opacity: 1; transform: translateY(0); }
        .result-close-btn { transition: background 0.2s ease, transform 0.25s ease; }
        .result-close-btn:hover { transform: rotate(90deg); background: #e5e5ea !important; }
      `}</style>

      {/* 標題列 */}
      <div className="flex items-start justify-between mb-5 pr-10">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-semibold text-[#1D1D1F] tracking-tight">生成結果</h2>
            <span className="text-[10px] font-normal text-[#86868B] border border-black/10 px-1.5 py-px rounded">{generatedImages.length} 張</span>
          </div>
          <p className="text-[11px] text-[#86868B] mt-0.5">{typography && generatedImages.length > 1 ? '點一張選取；滑到圖上可加入畫布或下載' : typography ? '滑到圖上可加入畫布或下載' : '選擇要加入畫布或下載的圖片'}</p>
        </div>
      </div>

      {/* 關閉按鈕 */}
      <button
        onClick={onClose}
        className="result-close-btn absolute top-5 right-5 w-9 h-9 rounded-full flex items-center justify-center text-[#86868B] hover:text-[#1D1D1F] border border-black/8"
        style={{ background: '#F5F5F7' }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
      </button>

      {/* 圖片區域 */}
      <div className={`${typography ? 'shrink-0' : 'overflow-y-auto min-h-0'} p-1 ${generatedImages.length > 1 ? `grid ${typography && generatedImages.length === 4 ? 'grid-cols-4 gap-3' : 'grid-cols-2 gap-4'} auto-rows-max items-start` : ''}`}>
        {generatedImages.map((imgSrc, index) => {
          // 透明背景 Logo 已去背 → 用棋盤格底呈現透明區域
          const isTransparentResult = logoBgProcessedRef.current === generatedImages
            && (generatedImagesMetadata?.[index]?.prompt || '').includes('BACKGROUND: transparent');
          return (
          <div
            key={index}
            className={`result-img-card relative overflow-hidden bg-[#F0F0F0] ${typography ? 'cursor-pointer' : ''}`}
            onClick={typography ? () => setPicked(index) : undefined}
            style={{
              boxShadow: typography && generatedImages.length > 1 && picked === index ? '0 0 0 3px #AF52DE, 0 4px 16px rgba(0,0,0,0.1)' : '0 4px 16px rgba(0,0,0,0.1)',
              borderRadius: '12px',
              ...(isTransparentResult ? {
                backgroundImage: 'linear-gradient(45deg, #e2e2e6 25%, transparent 25%), linear-gradient(-45deg, #e2e2e6 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e2e2e6 75%), linear-gradient(-45deg, transparent 75%, #e2e2e6 75%)',
                backgroundSize: '20px 20px',
                backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0',
                backgroundColor: '#ffffff',
              } : {}),
            }}
          >
            <img
              src={imgSrc}
              alt={`Generated ${index + 1}`}
              className="w-full block"
              style={{ height: 'auto', maxHeight: generatedImages.length === 1 ? (typography ? '46vh' : '62vh') : (typography ? '34vh' : '45vh'), objectFit: 'contain', display: 'block' }}
              referrerPolicy="no-referrer"
            />
            {typography && generatedImages.length > 1 && (
              <span className={`absolute top-2 left-2 px-2 py-0.5 rounded-full text-[11px] font-bold ${picked === index ? 'bg-[#AF52DE] text-white' : 'bg-white/90 text-[#475569]'}`}>
                {resultLabel(index, generatedImages.length)}
              </span>
            )}
            {compactCards && (
              // 標準字卡片橫長又矮：hover 時在圖片底部出現一排小按鈕（直疊三顆會超出卡片被切掉）
              <div className="card-action-overlay absolute inset-0 flex items-end p-2 pointer-events-none"
                style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.1) 60%, transparent 100%)', transition: 'opacity 0.25s ease' }}>
                <div className="card-action-btns flex w-full items-stretch gap-1.5 pointer-events-auto" onClick={e => e.stopPropagation()}>
                  <button onClick={() => onAddToCanvas(imgSrc)} aria-label="加入畫布"
                    className="flex-1 min-w-0 h-9 px-1.5 rounded-xl flex items-center justify-center gap-1.5 text-[12.5px] font-medium whitespace-nowrap overflow-hidden active:scale-[0.98] transition-all bg-white text-black hover:bg-gray-100">
                    <svg className="shrink-0" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>加入畫布
                  </button>
                  <button onClick={() => onDownload(imgSrc, generatedImagesMetadata?.[index])} aria-label="下載"
                    className="flex-1 min-w-0 h-9 px-1.5 rounded-xl flex items-center justify-center gap-1.5 text-[12.5px] font-medium whitespace-nowrap overflow-hidden active:scale-[0.98] transition-all text-white bg-white/20 border border-white/30 backdrop-blur-sm hover:bg-white/40 hover:border-white/60">
                    <svg className="shrink-0" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>下載
                  </button>
                  <button onClick={() => { setInfoIdx(infoIdx === index ? null : index); setCopied(false); }} aria-label="提示詞與 Seed"
                    className={`flex-1 min-w-0 h-9 px-1.5 rounded-xl flex items-center justify-center gap-1.5 text-[12.5px] font-medium whitespace-nowrap overflow-hidden active:scale-[0.98] transition-all ${infoIdx === index ? 'bg-[#AF52DE] text-white' : 'text-white bg-white/20 border border-white/30 backdrop-blur-sm hover:bg-white/40 hover:border-white/60'}`}>
                    <svg className="shrink-0" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>提示詞
                  </button>
                </div>
              </div>
            )}
            {/* 懸停漸層遮罩 */}
            {!compactCards && <div
              className="card-action-overlay absolute inset-0 flex flex-col justify-end p-4"
              style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.72) 0%, rgba(0,0,0,0.15) 55%, transparent 100%)', transition: 'opacity 0.3s ease' }}
            >
              <div className="card-action-btns flex flex-col gap-2">
                <button
                  onClick={() => onAddToCanvas(imgSrc)}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium bg-white text-black hover:bg-gray-100 active:scale-[0.98] transition-all"
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                  新增至畫布
                </button>
                <button
                  onClick={() => onDownload(imgSrc, generatedImagesMetadata?.[index])}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium text-white active:scale-[0.98] transition-all"
                  style={{ background: 'rgba(255,255,255,0.15)', border: '1px solid rgba(255,255,255,0.25)', backdropFilter: 'blur(4px)' }}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                  下載
                </button>
                <button
                  onClick={e => { e.stopPropagation(); setInfoIdx(infoIdx === index ? null : index); setCopied(false); }}
                  className="w-full py-1.5 rounded-xl text-xs font-medium text-white/90 hover:text-white active:scale-[0.98] transition-all"
                >
                  {infoIdx === index ? '收起提示詞' : '查看提示詞與 Seed'}
                </button>
              </div>
            </div>}
          </div>
          );
        })}
      </div>

      {infoIdx != null && (
        <div className="mt-4 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
          <div className="flex items-center justify-between gap-3 mb-2">
            <div className="text-[13px] font-bold text-[#1E293B]">
              {generatedImages.length > 1 ? `第 ${infoIdx + 1} 張的提示詞` : '提示詞'}
              <span className="ml-2 font-normal text-[12px] text-[#64748B]">
                {[info?.model, info?.seed != null ? `Seed ${info.seed}` : ''].filter(Boolean).join('・')}
              </span>
            </div>
            <div className="flex gap-2 shrink-0">
              <button onClick={() => void copyInfo()} className="px-3 py-1 rounded-lg text-[12px] font-medium bg-[#1E293B] text-white hover:bg-black">{copied ? '已複製' : '複製'}</button>
              <button onClick={() => setInfoIdx(null)} className="px-3 py-1 rounded-lg text-[12px] font-medium text-[#475569] hover:bg-[#E2E8F0]">收起</button>
            </div>
          </div>
          <pre className="whitespace-pre-wrap break-words text-[12px] leading-relaxed text-[#334155] max-h-48 overflow-y-auto font-sans">{info?.prompt || '這張沒有提示詞紀錄。'}</pre>
        </div>
      )}

      {typography && (
        <TypographyResultPicker cfg={typography.cfg} picked={picked} total={generatedImages.length} busy={typography.busy} classic={typography.classic} board={typography.board} cellNames={typography.cellNames} onAction={typography.onAction} />
      )}

      {/* 底部提示：背景點擊已停用（避免尚未存圖就誤觸關閉），只能按右上角 × 關閉 */}
      <p className="text-center text-[11px] text-[#AEAEB2] mt-5">請先儲存需要的圖片，完成後按右上角 ✕ 關閉</p>
    </div>
  </div>
);
};
