import React, { useState } from 'react';
import { modelSupportsSeed } from '../utils/atlasImage';
import {
  LOGO_DEFAULT_CONFIG, LOGO_BRAND_OUTPUTS, type LogoSkillConfig,
} from '../skills/logo';

const MODEL_OPTIONS: { id: string; label: string; badge: string; needsAtlas: boolean }[] = [
  { id: 'gemini', label: 'Gemini 3 Flash / Pro', badge: 'Gemini Key', needsAtlas: false },
  { id: 'gpt-image-2', label: 'GPT Image 2', badge: 'Atlas Cloud', needsAtlas: true },
  { id: 'gpt-image-2.5-sunburst', label: 'GPT Image 2.5 Sunburst', badge: 'Atlas Cloud', needsAtlas: true },
  { id: 'gpt-image-2.5-flare', label: 'GPT Image 2.5 Flare', badge: 'Atlas Cloud', needsAtlas: true },
  { id: 'gpt-image-2.6-sunburst', label: 'GPT Image 2.6 Sunburst', badge: 'Atlas Cloud', needsAtlas: true },
  { id: 'gpt-image-2.6-flare', label: 'GPT Image 2.6 Flare', badge: 'Atlas Cloud', needsAtlas: true },
  { id: 'flux-2-pro', label: 'FLUX.2 Pro', badge: 'Atlas Cloud', needsAtlas: true },
  { id: 'seedream-v4.5', label: 'Seedream v4.5', badge: 'Atlas Cloud', needsAtlas: true },
  { id: 'seedream-v5', label: 'Seedream v5 Lite', badge: 'Atlas Cloud', needsAtlas: true },
  { id: 'seedream-v5.5', label: 'Seedream 5.5', badge: 'Atlas Cloud', needsAtlas: true },
  { id: 'seedream-v5-pro', label: 'Seedream v5 Pro', badge: 'Atlas Cloud', needsAtlas: true },
  { id: 'qwen-image-3-pro', label: 'Qwen Image 3.0 Pro', badge: 'Atlas Cloud', needsAtlas: true },
  { id: 'qwen-image-2', label: 'Qwen Image 2.0', badge: 'Atlas Cloud', needsAtlas: true },
];

const SIZE_OPTIONS: { id: '2K' | '4K'; label: string }[] = [
  { id: '2K', label: '2K（建議）' },
  { id: '4K', label: '4K（慢，較貴）' },
];

interface BrandKitModalProps {
  imageName?: string;
  hasAtlas?: boolean;
  onGenerate: (brief: LogoSkillConfig, model: string, resolution: '1K' | '2K' | '4K', selectedAssetIds: string[], customSeed?: number) => void;
  onClose: () => void;
}

const cleanName = (name: string): string => {
  if (!name) return '';
  return name
    .trim()
    .replace(/[\uff08(].*?[\uff09)]/g, '') // 清除全形與半形括弧及其內容 (如：主 Logo)
    .replace(/\.[a-zA-Z0-9]+$/, '') // 清除副檔名 (如：.png, .jpg)
    .trim();
};

export const BrandKitModal: React.FC<BrandKitModalProps> = ({ imageName, hasAtlas = false, onGenerate, onClose }) => {
  const [brandName, setBrandName] = useState('');
  const [slogan, setSlogan] = useState('');
  const [model, setModel] = useState('gemini');
  const [isModelDropdownOpen, setIsModelDropdownOpen] = useState(false);
  const [imageSize, setImageSize] = useState<'2K' | '4K'>('2K');
  const [useCustomSeed, setUseCustomSeed] = useState(false);
  const [customSeedValue, setCustomSeedValue] = useState<number | ''>('');
  const [selectedAssets, setSelectedAssets] = useState<string[]>([]); // 預設全部沒勾，使用者自己挑
  const [isMouseDownOnBackdrop, setIsMouseDownOnBackdrop] = useState(false);

  // 選填進階欄位
  const [industry, setIndustry] = useState('');
  const [targetAudience, setTargetAudience] = useState('');
  const [positioning, setPositioning] = useState('');
  const [personality, setPersonality] = useState('');
  const [logoStyle, setLogoStyle] = useState('');
  const [usageContexts, setUsageContexts] = useState('');
  
  // 動態自訂資產項目
  const [dynamicCustomAssets, setDynamicCustomAssets] = useState<{ id: string; title: string }[]>([]);
  const [newAssetInput, setNewAssetInput] = useState('');

  const handleBackdropMouseDown = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      setIsMouseDownOnBackdrop(true);
    } else {
      setIsMouseDownOnBackdrop(false);
    }
  };

  const handleBackdropMouseUp = (e: React.MouseEvent) => {
    if (isMouseDownOnBackdrop && e.target === e.currentTarget) {
      onClose();
    }
    setIsMouseDownOnBackdrop(false);
  };

  const toggleAsset = (id: string) => {
    setSelectedAssets(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const addCustomAsset = () => {
    const val = newAssetInput.trim();
    if (!val) return;
    const newId = `custom_${Date.now()}`;
    setDynamicCustomAssets(prev => [...prev, { id: newId, title: val }]);
    setSelectedAssets(prev => [...prev, newId]); // 新增後預設勾選
    setNewAssetInput('');
  };

  const removeCustomAsset = (id: string) => {
    setDynamicCustomAssets(prev => prev.filter(item => item.id !== id));
    setSelectedAssets(prev => prev.filter(x => x !== id));
  };

  const submit = () => {
    const activeCustom = dynamicCustomAssets
      .filter(item => selectedAssets.includes(item.id))
      .map(item => item.title);
    const activeBuiltIn = selectedAssets.filter(id => !id.startsWith('custom_'));

    if (!brandName.trim() || (activeBuiltIn.length === 0 && activeCustom.length === 0)) return;

    const brief: LogoSkillConfig = {
      ...LOGO_DEFAULT_CONFIG,
      brandName: brandName.trim(),
      slogan: slogan.trim(),
      industry: industry.trim() || LOGO_DEFAULT_CONFIG.industry,
      targetAudience: targetAudience.trim() || LOGO_DEFAULT_CONFIG.targetAudience,
      positioning: positioning.trim() || LOGO_DEFAULT_CONFIG.positioning,
      personality: personality.trim() || LOGO_DEFAULT_CONFIG.personality,
      usageContexts: usageContexts.trim() || LOGO_DEFAULT_CONFIG.usageContexts,
      logoStyle: logoStyle.trim() || LOGO_DEFAULT_CONFIG.logoStyle,
      isBrandKit: true,
      brandKitResolution: imageSize,
      customAssets: activeCustom,
    };
    const seedParam = useCustomSeed && customSeedValue !== '' ? Number(customSeedValue) : undefined;
    onGenerate(brief, model, imageSize, activeBuiltIn, seedParam);
    onClose();
  };

  const selectClass = "w-full appearance-none bg-white border border-[#E2E8F0] rounded-xl pl-3 pr-8 py-2 text-[12px] font-semibold text-[#1E293B] focus:outline-none focus:border-[#AF52DE] cursor-pointer";
  const inputClass = "w-full bg-white border border-[#E2E8F0] rounded-xl px-3 py-2 text-[12px] text-[#1E293B] placeholder:text-gray-300 focus:outline-none focus:border-[#AF52DE]";
  const labelClass = "text-[11px] font-bold text-[#86868B] uppercase tracking-wide mb-1.5 block";

  return (
    <div
      className="fixed inset-0 z-[7000] flex items-center justify-center bg-black/20 backdrop-blur-sm"
      onMouseDown={handleBackdropMouseDown}
      onMouseUp={handleBackdropMouseUp}
    >
      <div
        className="bg-white/95 backdrop-blur-xl rounded-2xl shadow-[0_20px_60px_rgba(0,0,0,0.15)] border border-white/50 w-[440px] max-h-[85vh] overflow-y-auto p-6"
        onClick={e => e.stopPropagation()}
        onMouseDown={e => e.stopPropagation()}
        onPointerDown={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="mb-4">
          <h3 className="font-bold text-[#1D1D1F] text-[15px] mb-1">🎨 延伸品牌套件</h3>
          <p className="text-[11px] text-[#86868B] leading-relaxed">
            AI 將自動分析您選取的這張 Logo 圖片，智慧擷取其色彩、風格與視覺意境，
            延伸生成一系列專業品牌視覺資產。
          </p>
        </div>

        {/* 品牌名稱（必填） */}
        <div className="text-[11px] font-bold text-[#86868B] uppercase tracking-wide mb-1.5">品牌名稱 *</div>
        <input
          value={brandName}
          onChange={e => setBrandName(e.target.value)}
          placeholder="例：YOHAKU、Café Lumière"
          className={`${inputClass} mb-4`}
          autoFocus
        />

        {/* 進階品牌自訂選項（選填） */}
        <details className="mb-4 group border border-gray-100 rounded-xl bg-purple-50/10 p-1">
          <summary className="text-[11px] font-bold text-[#AF52DE] cursor-pointer select-none py-1.5 px-2.5">
            進階品牌設定（選填，未填寫則由 AI 自動分析 Logo）
          </summary>
          <div className="space-y-3 mt-2 p-2.5 bg-white rounded-lg border border-gray-100/50">
            <div>
              <div className="text-[10px] font-bold text-[#86868B] uppercase tracking-wide mb-1">品牌標語</div>
              <input
                value={slogan}
                onChange={e => setSlogan(e.target.value)}
                placeholder="例：Design Your Imagination"
                className={inputClass}
              />
            </div>
            <div>
              <div className="text-[10px] font-bold text-[#86868B] uppercase tracking-wide mb-1">行業背景</div>
              <input
                value={industry}
                onChange={e => setIndustry(e.target.value)}
                placeholder="例：精品咖啡、智慧科技 SaaS"
                className={inputClass}
              />
            </div>
            <div>
              <div className="text-[10px] font-bold text-[#86868B] uppercase tracking-wide mb-1">目標受眾</div>
              <input
                value={targetAudience}
                onChange={e => setTargetAudience(e.target.value)}
                placeholder="例：注重質感的生活美學追求者"
                className={inputClass}
              />
            </div>
            <div>
              <div className="text-[10px] font-bold text-[#86868B] uppercase tracking-wide mb-1">品牌定位</div>
              <input
                value={positioning}
                onChange={e => setPositioning(e.target.value)}
                placeholder="例：高端、簡約、具獨特品牌記憶點"
                className={inputClass}
              />
            </div>
            <div>
              <div className="text-[10px] font-bold text-[#86868B] uppercase tracking-wide mb-1">品牌人格</div>
              <input
                value={personality}
                onChange={e => setPersonality(e.target.value)}
                placeholder="例：現代、優雅、精緻"
                className={inputClass}
              />
            </div>
            <div>
              <div className="text-[10px] font-bold text-[#86868B] uppercase tracking-wide mb-1">Logo 設計風格</div>
              <input
                value={logoStyle}
                onChange={e => setLogoStyle(e.target.value)}
                placeholder="例：極簡線條、莫蘭迪色扁平插畫"
                className={inputClass}
              />
            </div>
            <div>
              <div className="text-[10px] font-bold text-[#86868B] uppercase tracking-wide mb-1">使用情境</div>
              <input
                value={usageContexts}
                onChange={e => setUsageContexts(e.target.value)}
                placeholder="例：官網、名片、實體店面、產品包裝"
                className={inputClass}
              />
            </div>
          </div>
        </details>

        {/* 生成模型 */}
        <div className="text-[11px] font-bold text-[#86868B] uppercase tracking-wide mb-2">生成模型</div>
        <div className="relative w-full mb-4">
          {(() => {
            const selectedModelOpt = MODEL_OPTIONS.find(o => o.id === model) || MODEL_OPTIONS[0];
            return (
              <>
                <button
                  type="button"
                  onClick={() => setIsModelDropdownOpen(v => !v)}
                  className="w-full flex items-center justify-between px-3 py-2 bg-white border border-[#E2E8F0] rounded-xl text-[12px] font-semibold text-[#1E293B] cursor-pointer hover:bg-[#F8FAFC] transition-all"
                >
                  <span className="truncate text-left mr-2">{selectedModelOpt.label}</span>
                  <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                    <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${selectedModelOpt.needsAtlas ? 'bg-indigo-50 text-indigo-600' : 'bg-purple-50 text-purple-600'}`}>
                      {selectedModelOpt.badge}
                    </span>
                    <svg
                      className={`w-3.5 h-3.5 text-[#64748B] transition-transform duration-150 ${isModelDropdownOpen ? 'rotate-180' : 'rotate-0'}`}
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                      strokeWidth="2.5"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                    </svg>
                  </div>
                </button>

                {isModelDropdownOpen && (
                  <>
                    <div className="fixed inset-0 z-[290]" onClick={() => setIsModelDropdownOpen(false)} />
                    <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-black/10 rounded-xl shadow-lg py-1 z-[300] max-h-60 overflow-y-auto">
                      {MODEL_OPTIONS.map(opt => {
                        const isDisabled = opt.needsAtlas && !hasAtlas;
                        const isSelected = opt.id === model;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={isDisabled}
                            onClick={() => {
                              setModel(opt.id);
                              setIsModelDropdownOpen(false);
                            }}
                            className={`w-full flex items-center justify-between px-3 py-2 text-left text-xs transition-colors ${
                              isSelected ? 'bg-[#F5F5F7] text-[#AF52DE] font-semibold' : 'text-[#1D1D1F] hover:bg-[#F5F5F7]'
                            } ${isDisabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'} gap-3`}
                          >
                            <span className="truncate">{opt.label}</span>
                            <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                              <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${opt.needsAtlas ? 'bg-indigo-50 text-indigo-600' : 'bg-purple-50 text-purple-600'}`}>
                                {opt.badge}
                              </span>
                              <div className="w-3.5 h-3.5 flex items-center justify-center">
                                {isSelected && (
                                  <svg className="w-3 h-3 text-[#AF52DE]" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="3">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                  </svg>
                                )}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </>
            );
          })()}
        </div>

        {/* 輸出解析度 */}
        <div className="text-[11px] font-bold text-[#86868B] uppercase tracking-wide mb-2">輸出解析度</div>
        <div className="grid grid-cols-2 gap-1.5 bg-[#F1F5F9] p-0.5 rounded-xl mb-1">
          {SIZE_OPTIONS.map(o => (
            <button
              key={o.id}
              type="button"
              onClick={() => setImageSize(o.id)}
              className={`py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                imageSize === o.id
                  ? 'bg-white text-[#AF52DE] shadow-[0_2px_4px_rgba(0,0,0,0.05)]'
                  : 'text-[#64748B] hover:text-[#1E293B]'
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
        <p className="text-[10px] text-[#86868B] mb-4">僅影響生圖輸出的畫質等級。解析度越高生成時間越長。</p>

        {/* 選擇要延伸生成的品牌資產 */}
        <div className="text-[11px] font-bold text-[#86868B] uppercase tracking-wide mb-2">選擇要延伸生成的品牌資產</div>
        <div className="grid grid-cols-2 gap-1.5 max-h-[160px] overflow-y-auto mb-3 border border-[#E2E8F0] p-2.5 rounded-xl bg-gray-50/50">
          {/* 內建資產 */}
          {LOGO_BRAND_OUTPUTS.map(spec => {
            const on = selectedAssets.includes(spec.id);
            return (
              <button
                key={spec.id}
                type="button"
                onClick={() => toggleAsset(spec.id)}
                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold text-left transition-all cursor-pointer ${
                  on
                    ? 'border-[#AF52DE] bg-purple-50 text-[#AF52DE]'
                    : 'border-[#E2E8F0] bg-white text-[#64748B] hover:border-purple-200'
                }`}
              >
                <span
                  className={`w-3.5 h-3.5 rounded flex items-center justify-center text-[9px] text-white shrink-0 ${
                    on ? 'bg-[#AF52DE]' : 'bg-gray-200'
                  }`}
                >
                  {on ? '✓' : ''}
                </span>
                <span className="truncate">{spec.title}</span>
              </button>
            );
          })}

          {/* 動態自訂資產 */}
          {dynamicCustomAssets.map(item => {
            const on = selectedAssets.includes(item.id);
            return (
              <div
                key={item.id}
                className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-all group/item ${
                  on
                    ? 'border-[#AF52DE] bg-purple-50 text-[#AF52DE]'
                    : 'border-[#E2E8F0] bg-white text-[#64748B]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleAsset(item.id)}
                  className="flex items-center gap-2 text-left truncate flex-1 cursor-pointer"
                >
                  <span
                    className={`w-3.5 h-3.5 rounded flex items-center justify-center text-[9px] text-white shrink-0 ${
                      on ? 'bg-[#AF52DE]' : 'bg-gray-200'
                    }`}
                  >
                    {on ? '✓' : ''}
                  </span>
                  <span className="truncate">{item.title}</span>
                </button>
                <button
                  type="button"
                  onClick={() => removeCustomAsset(item.id)}
                  className="text-gray-400 hover:text-red-500 opacity-0 group-hover/item:opacity-100 transition-opacity ml-1 px-1 cursor-pointer"
                  title="刪除此項目"
                >
                  ✕
                </button>
              </div>
            );
          })}
        </div>

        {/* 新增自訂資產輸入列 */}
        <div className="flex gap-1.5 mb-5">
          <input
            value={newAssetInput}
            onChange={e => setNewAssetInput(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                e.preventDefault();
                addCustomAsset();
              }
            }}
            placeholder="自訂其他資產，例：飲料杯、店員圍裙"
            className="flex-1 bg-white border border-[#E2E8F0] rounded-xl px-3 py-1.5 text-[11px] text-[#1E293B] placeholder:text-gray-300 focus:outline-none focus:border-[#AF52DE]"
          />
          <button
            type="button"
            onClick={addCustomAsset}
            className="px-3.5 py-1.5 bg-[#AF52DE] text-white text-[11px] font-medium rounded-xl hover:bg-[#9a3fc7] transition-colors cursor-pointer shrink-0"
          >
            ＋新增
          </button>
        </div>

        {/* 進階風格控制 (Seed)：不支援 seed 的模型（GPT Image 2）不顯示，避免設了無效 */}
        {modelSupportsSeed(model) && (
        <div className="mb-4 pt-3 border-t border-gray-100">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-[#86868B] uppercase tracking-wide">進階風格控制 (Seed)</span>
            <label className="flex items-center gap-1.5 cursor-pointer select-none">
              <input type="checkbox" checked={useCustomSeed} onChange={e => setUseCustomSeed(e.target.checked)}
                className="rounded border-[#cbd5e1] text-[#AF52DE] focus:ring-[#AF52DE] w-3 h-3 cursor-pointer" />
              <span className="text-[11px] font-semibold text-gray-500">自訂 Seed</span>
            </label>
          </div>
          {useCustomSeed && (
            <div className="bg-[#f8fafc] border border-[#E2E8F0] rounded-xl p-2.5 flex items-center gap-2 animate-fade-in-down">
              <input
                type="number"
                placeholder="請輸入種子碼 (例如 123456)"
                value={customSeedValue}
                onChange={e => {
                  const v = e.target.value;
                  setCustomSeedValue(v === '' ? '' : Math.max(0, parseInt(v, 10)));
                }}
                className="flex-1 bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-gray-800 focus:outline-none focus:border-[#AF52DE] font-mono"
              />
              <button
                type="button"
                onClick={() => setCustomSeedValue(Math.floor(Math.random() * 2147483647))}
                className="px-2 py-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-gray-50 text-gray-500 text-[10px] font-bold transition-all active:scale-95"
              >
                🎲 隨機
              </button>
            </div>
          )}
        </div>
        )}

        {/* 按鈕 */}
        {(() => {
          const activeCustomCount = dynamicCustomAssets.filter(item => selectedAssets.includes(item.id)).length;
          const activeBuiltInCount = selectedAssets.filter(id => !id.startsWith('custom_')).length;
          const totalCount = activeCustomCount + activeBuiltInCount;
          return (
            <>
              <div className="flex gap-2">
                <button onClick={onClose}
                  className="flex-1 py-2.5 rounded-xl border border-gray-200 text-[13px] text-gray-500 hover:bg-gray-50 transition-colors">
                  取消
                </button>
                <button onClick={submit} disabled={!brandName.trim() || totalCount === 0}
                  className="flex-1 py-2.5 rounded-xl bg-[#AF52DE] text-white text-[13px] font-medium hover:bg-[#9a3fc7] transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
                  生成 {totalCount} 張延伸資產
                </button>
              </div>
              <p className="text-center text-[10px] text-[#86868B] mt-2">結果自動排在主 Logo 圖片右側</p>
            </>
          );
        })()}
      </div>
    </div>
  );
};
