
import { DEFAULT_GEMINI_IMAGE_MODEL, GEMINI_IMAGE_MODEL_OPTIONS, GEMINI_IMAGE_MODEL } from '../ai/geminiImageModels';
import { GEMINI_TEXT_MODEL_OPTIONS, DEFAULT_GEMINI_TEXT_MODEL } from '../ai/geminiTextModels';
import React, { useState, useRef, useCallback, useEffect, useMemo, forwardRef, useImperativeHandle } from 'react';
import type { Point, CanvasElement, ImageElement, ShapeType, ShapeElement } from '../types';
import type { AlignMode } from '../hooks/useCanvas';
import type { OutpaintingState } from '../types';
import { AppearancePanel } from './AppearancePanel';
import { GPT_IMAGE_QUALITIES, type GptAdvancedOptions, type GptComplexity, type GptImageQuality, type GptOutputFormat, atlasModelSupportsGpt26Features, atlasModelSupportsTransparency, getModelSizes } from '../utils/atlasImage';
import { Icon } from './Icon';
import { OutpaintingFrame, DraggableOutpaintingPanel } from './OutpaintingFrame';
import { CropManager } from './CropManager';
import { ElementsLayer } from './CanvasElementsLayer';

interface InfiniteCanvasProps {
  elements: CanvasElement[];
  selectedElementIds: string[];
  onSelectElement: (id: string | null, shiftKey: boolean) => void;
  onMarqueeSelect: (ids: string[], shiftKey: boolean) => void;
  onUpdateElement: (element: CanvasElement, dragDelta?: Point) => void;
  onInteractionStart?: () => void;
  onInteractionEnd: () => void;
  setResetViewCallback: (callback: () => void) => void;
  onGenerate: (selectedElements: CanvasElement[], count?: 1 | 2 | 3 | 4, preserveTransparency?: boolean) => void;
  onContextMenu: (e: React.MouseEvent, worldPoint: Point, elementId: string | null) => void;
  onEditDrawing: (elementId: string) => void;
  onOpenNodeWorkflow: (elementId: string) => void;
  onCopySelection: () => void;
  onPasteSelection: () => void;
  onDuplicateSelection: () => void;
  onDuplicateInPlace: (activeId: string, isShift: boolean) => { [oldId: string]: CanvasElement };
  imageStyle: string;
  onSetImageStyle: (style: string) => void;
  imageAspectRatio: string;
  onSetImageAspectRatio: (ratio: string) => void;
  gptQuality: GptImageQuality;
  onSetGptQuality: (quality: GptImageQuality) => void;
  gptAdvanced: GptAdvancedOptions;
  onSetGptAdvanced: (options: GptAdvancedOptions) => void;
  imageSize: '1K' | '2K' | '4K';
  onSetImageSize: (size: '1K' | '2K' | '4K') => void;
  preserveTransparency: boolean;
  onSetPreserveTransparency: (preserve: boolean) => void;
  useCustomSeed?: boolean;
  onSetUseCustomSeed?: (val: boolean) => void;
  customSeedValue?: number | '';
  onSetCustomSeedValue?: (val: number | '') => void;
  outpaintingState: OutpaintingState | null;
  onUpdateOutpaintingFrame: (newFrame: { position: Point; width: number; height: number; }) => void;
  onCancelOutpainting: () => void;
  onOutpaintingGenerate: (prompt: string, model: 'gemini' | 'nano-banana-3' | 'gpt' | 'seedream-v5-pro' | 'gpt-image-2.5-sunburst' | 'gpt-image-2.5-flare' | 'gpt-image-2.6-sunburst' | 'gpt-image-2.6-flare') => void;
  onAutoPromptGenerate: (state: OutpaintingState) => Promise<string>;
  stylePresets: { id: string, name: string, label: string }[];
  onCameraAngle: (prompt: string) => void;
  onRemoveBackground: (mode: string) => void;
  onBiRefNetRemoveBackground?: (model: string) => void;
  onLocalRemoveBackground?: () => void;
  hasFalKey?: boolean;
  onHarmonize: () => void;
  isGenerating: boolean;
  generatingElementIds?: string[];
  generatingLabels?: Record<string, string>;
  generatingProgress?: number | null;
  generatingOpType?: 'upscale' | 'rmbg' | null;
  croppingElementId: string | null;
  onCancelCrop: () => void;
  onApplyCrop: (cropRect: { x: number, y: number, width: number, height: number }) => void;
  interactionMode: 'select' | 'hand';
  activeShapeTool: ShapeType | null;
  placingElement?: boolean;
  onUpscale: (factor: number, opts?: { native?: boolean }) => void;
  onLocalUpscale?: (modelKey: 'upscale_photo' | 'upscale_anime' | 'upscale_art') => void;
  onDragStart?: () => void;
  onDragEnd?: () => void;
  generationModel?: string;
  onSetGenerationModel?: (model: string) => void;
  /** 目前的 Gemini 生圖模型（與頂部狀態列同步） */
  imageModel?: string;
  onSetImageModel?: (model: string) => void;
  /** 文字理解模型（看圖分析、提示詞優化、OCR、拆圖層辨識） */
  textModel?: string;
  onSetTextModel?: (model: string) => void;
  hasAtlasKey?: boolean;
  onUpdateMultipleElements?: (elements: CanvasElement[]) => void;
  onAlign?: (mode: AlignMode) => void;
  activeGuidelines?: { type: 'h' | 'v'; x?: number; y?: number }[];
  showImageSizes?: boolean;
  /** 拖曳 live 路徑的物件吸附開關（與 useCanvas 的 snapToObjects 同源） */
  snapToObjects?: boolean;
}

// ... (MarqueeRect, CanvasApi, Constants, CameraIcons, SelectionMenuIcons, CAMERA_ANGLES, ASPECT_RATIOS) ...
interface MarqueeRect {
  start: Point;
  end: Point;
}

export interface CanvasApi {
  screenToWorld: (screenPoint: Point) => Point;
  fitToScreen: () => void;
}

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 5;

const CameraIcons = {
    TopLeft: () => <Icon name="north_west" size={16} />,
    Top:     () => <Icon name="north" size={16} />,
    TopRight:() => <Icon name="north_east" size={16} />,
    NW:      () => <Icon name="north_west" size={16} />,
    N:       () => <Icon name="north" size={16} />,
    NE:      () => <Icon name="north_east" size={16} />,
    W:       () => <Icon name="west" size={16} />,
    Center:  () => <Icon name="circle" size={16} filled />,
    E:       () => <Icon name="east" size={16} />,
    SW:      () => <Icon name="south_west" size={16} />,
    S:       () => <Icon name="south" size={16} />,
    SE:      () => <Icon name="south_east" size={16} />,
};

// 使用者上次選的生成張數；展開面板的分裂按鈕與折疊時的圓形按鈕共用，避免兩邊張數不一致
const readSavedGenCount = (): 1 | 2 | 3 | 4 => {
    const saved = Number(localStorage.getItem('yohaku_gen_count'));
    return ([1, 2, 3, 4].includes(saved) ? saved : 2) as 1 | 2 | 3 | 4;
};

// ── 生成分裂按鈕（左：生成、右：選張數）────────────────────────────────────
const GenerateSplitButton: React.FC<{ onGenerate: (count: 1 | 2 | 3 | 4) => void }> = ({ onGenerate }) => {
    const [count, setCount] = useState<1 | 2 | 3 | 4>(readSavedGenCount);
    const [open, setOpen] = useState(false);
    return (
        <div className="relative w-full">
            <div className="flex w-full rounded-xl bg-gradient-to-r from-[#AF52DE] to-[#5856D6] shadow-lg shadow-purple-500/20">
                {/* 左：生成按鈕，用目前選的張數 */}
                <button
                    // 點完立刻放掉鍵盤焦點：按鈕留著焦點時，之後按 Enter／空白鍵會再觸發一次生成，
                    // 中文輸入法用 Enter 確認選字時特別容易誤觸。
                    onClick={(e) => { e.currentTarget.blur(); if (e.detail === 0) return; onGenerate(count); }}
                    className="flex-1 flex items-center justify-center gap-2 text-white py-3 text-sm font-semibold hover:bg-white/10 transition-colors active:bg-white/20 rounded-l-xl"
                >
                    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ display: 'block' }}><path d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 0 0-2.456 2.456ZM16.894 20.567 16.5 21.75l-.394-1.183a2.25 2.25 0 0 0-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 0 0 1.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 0 0 1.423 1.423l1.183.394-1.183.394a2.25 2.25 0 0 0-1.423 1.423Z"/></svg>
                    一鍵生成圖片
                </button>
                <div className="w-[1.5px] bg-white/30 my-2.5"/>
                {/* 右：顯示目前張數 + 展開選單 */}
                <button
                    onClick={() => setOpen(v => !v)}
                    className="flex items-center gap-1 px-3 text-white/90 rounded-r-xl hover:bg-white/10 transition-colors active:bg-white/20"
                    aria-label="選擇生成張數"
                >
                    <span className="text-xs font-semibold tabular-nums">{count}</span>
                    <Icon name="expand_more" size={10} />
                </button>
            </div>

            {open && (
                <>
                    <div className="fixed inset-0 z-40" onClick={() => setOpen(false)}/>
                    <div className="absolute top-full mt-2 right-0 bg-white rounded-2xl shadow-[0_8px_24px_rgba(0,0,0,0.12)] border border-gray-100 overflow-hidden z-50 w-[68px]">
                        {([1, 2, 3, 4] as const).map(n => (
                            <button
                                key={n}
                                onClick={() => { setCount(n); localStorage.setItem('yohaku_gen_count', String(n)); setOpen(false); }}
                                className={`w-full px-3 py-2.5 text-center text-sm font-medium transition-colors ${
                                    count === n
                                        ? 'bg-[#F5F5F7] text-[#AF52DE] font-semibold'
                                        : 'text-[#1D1D1F] hover:bg-[#F5F5F7]'
                                }`}
                            >
                                {n} 張
                            </button>
                        ))}
                    </div>
                </>
            )}
        </div>
    );
};

const SelectionMenuIcons = {
    MagicFilled: () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ display: 'block' }}><path d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 0 0-2.456 2.456ZM16.894 20.567 16.5 21.75l-.394-1.183a2.25 2.25 0 0 0-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 0 0 1.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 0 0 1.423 1.423l1.183.394-1.183.394a2.25 2.25 0 0 0-1.423 1.423Z"/></svg>,
    Settings:    () => <Icon name="tune" size={20} />,
    Collapse:    () => <Icon name="expand_less" size={16} />,
    Upscale:     () => <Icon name="open_in_full" size={14} />,
};

const CAMERA_ANGLES = [
  { id: 'top-left', icon: <CameraIcons.NW />, label: '俯視左上', prompt: 'high angle shot from top-left corner, looking down' },
  { id: 'top', icon: <CameraIcons.N />, label: '正俯視', prompt: "bird's-eye view, directly overhead, extreme high angle" },
  { id: 'top-right', icon: <CameraIcons.NE />, label: '俯視右上', prompt: 'high angle shot from top-right corner, looking down' },
  { id: 'left', icon: <CameraIcons.W />, label: '左側視', prompt: 'camera is on the LEFT side of the subject, subject faces RIGHT, we see the subject\'s right profile' },
  { id: 'center', icon: <CameraIcons.Center />, label: '正視', prompt: 'straight-on front view, eye-level, facing camera directly' },
  { id: 'right', icon: <CameraIcons.E />, label: '右側視', prompt: 'camera is on the RIGHT side of the subject, subject faces LEFT, we see the subject\'s left profile' },
  { id: 'bottom-left', icon: <CameraIcons.SW />, label: '仰視左下', prompt: "worm's-eye view from bottom-left, looking up" },
  { id: 'bottom', icon: <CameraIcons.S />, label: '正仰視', prompt: "worm's-eye view, directly below, looking straight up" },
  { id: 'bottom-right', icon: <CameraIcons.SE />, label: '仰視右下', prompt: "worm's-eye view from bottom-right, looking up" },
];

const ASPECT_RATIOS = [
  { value: 'Original', label: '原圖比例 (Original)' },
  { value: '1:1', label: '1:1 正方形 (Instagram/Social)' },
  { value: '4:5', label: '4:5 直式貼文 (Instagram Portrait)' },
  { value: '3:4', label: '3:4 傳統比例 (Portrait)' },
  { value: '4:3', label: '4:3 傳統比例 (Landscape)' },
  { value: '9:16', label: '9:16 手機全螢幕 (Reels/Shorts)' },
  { value: '16:9', label: '16:9 寬螢幕 (YouTube)' },
  { value: '2:3', label: '2:3 經典相機 (DSLR)' },
  { value: '3:2', label: '3:2 經典相機 (DSLR)' },
  { value: '21:9', label: '21:9 電影感 (Cinematic)' },
];

// ── 畫布視野（zoom + pan）持久化：重新整理後記住上次的縮放/位置，而非每次重置 100% ──
const VIEWPORT_KEY = 'yohaku_viewport';
const loadSavedViewport = (): { pan: Point; zoom: number } | null => {
  try {
    const raw = localStorage.getItem(VIEWPORT_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw);
    if (v && typeof v.zoom === 'number' && v.pan &&
        typeof v.pan.x === 'number' && typeof v.pan.y === 'number') {
      return { pan: v.pan, zoom: v.zoom };
    }
  } catch {}
  return null;
};

// ─────────────────────────────────────────────────────────────────────────────
// ElementsLayer：畫布元素層（含拖曳 fast path 的 liveDrag state）。
// 把 liveDrag 下沉到這個小元件的目的：拖曳每幀只重渲染「元素層」，
// InfiniteCanvas 本體（選單、工具列、外框等大量 JSX 與 useMemo）完全不參與每幀更新。
// followers 規則與 useCanvas.updateElements 一致：同 groupId 或同選取、未鎖定；箭頭連動 start/end。
// ─────────────────────────────────────────────────────────────────────────────
export const InfiniteCanvas = forwardRef<CanvasApi, InfiniteCanvasProps>(({
  elements,
  selectedElementIds,
  onSelectElement,
  onMarqueeSelect, 
  onUpdateElement,
  onInteractionStart,
  onInteractionEnd,
  setResetViewCallback,
  onGenerate,
  onContextMenu,
  onEditDrawing,
  onOpenNodeWorkflow,
  onCopySelection,
  onPasteSelection,
  onDuplicateSelection,
  onDuplicateInPlace,
  imageStyle,
  onSetImageStyle,
  imageAspectRatio,
  onSetImageAspectRatio,
  imageSize,
  onSetImageSize,
  gptQuality,
  gptAdvanced,
  onSetGptAdvanced,
  onSetGptQuality,
  preserveTransparency,
  onSetPreserveTransparency,
  outpaintingState,
  onUpdateOutpaintingFrame,
  onCancelOutpainting,
  onOutpaintingGenerate,
  onAutoPromptGenerate,
  stylePresets,
  onCameraAngle,
  onRemoveBackground,
  onBiRefNetRemoveBackground,
  onLocalRemoveBackground,
  hasFalKey = false,
  onHarmonize,
  isGenerating,
  generatingElementIds = [],
  generatingLabels = {},
  generatingProgress = null,
  generatingOpType,
  croppingElementId,
  onCancelCrop,
  onApplyCrop,
  interactionMode,
  activeShapeTool,
  placingElement,
  onUpscale,
  onLocalUpscale,
  onDragStart,
  onDragEnd,
  generationModel = 'gemini',
  onSetGenerationModel,
  imageModel,
  onSetImageModel,
  textModel,
  onSetTextModel,
  hasAtlasKey = false,
  useCustomSeed = false,
  onSetUseCustomSeed,
  customSeedValue = '',
  onSetCustomSeedValue,
  onUpdateMultipleElements,
  onAlign,
  activeGuidelines = [],
  showImageSizes = false,
  snapToObjects = false,
}, ref) => {
  const [pan, setPan] = useState<Point>(() => loadSavedViewport()?.pan ?? { x: 0, y: 0 });
  const [zoom, setZoom] = useState(() => loadSavedViewport()?.zoom ?? 1);
  // 視口虛擬化用：容器像素尺寸（隨視窗/面板變動更新）
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1920,
    h: typeof window !== 'undefined' ? window.innerHeight : 1080,
  }));
  const [isPanning, setIsPanning] = useState(false);
  const [startPan, setStartPan] = useState<Point>({ x: 0, y: 0 });
  const [isSpacebarPressed, setIsSpacebarPressed] = useState(false);
  const [marqueeRect, setMarqueeRect] = useState<MarqueeRect | null>(null);
  const [outpaintingPrompt, setOutpaintingPrompt] = useState('');
  const [isAutoPrompting, setIsAutoPrompting] = useState(false);
  type OutpaintModel = 'gemini' | 'nano-banana-3' | 'gpt' | 'seedream-v5-pro' | 'gpt-image-2.5-sunburst' | 'gpt-image-2.5-flare' | 'gpt-image-2.6-sunburst' | 'gpt-image-2.6-flare';
  // 擴圖模型：記住上次的選擇（需要 Atlas 的模型在沒有 Atlas Key 時退回 Gemini）
  const [outpaintModel, setOutpaintModelState] = useState<OutpaintModel>(() => {
    const saved = localStorage.getItem('yohaku_outpaint_model') as OutpaintModel | null;
    const known = ['gemini', 'nano-banana-3', 'gpt', 'seedream-v5-pro', 'gpt-image-2.5-sunburst', 'gpt-image-2.5-flare', 'gpt-image-2.6-sunburst', 'gpt-image-2.6-flare'];
    if (saved && known.includes(saved) && (saved === 'gemini' || saved === 'nano-banana-3' || hasAtlasKey)) return saved;
    return hasAtlasKey ? 'gpt' : 'gemini';
  });
  const setOutpaintModel = (model: OutpaintModel) => {
    localStorage.setItem('yohaku_outpaint_model', model);
    setOutpaintModelState(model);
  };
  
  const [menuOffset, setMenuOffset] = useState<Point>({ x: 20, y: 0 }); 
  const [isDraggingMenu, setIsDraggingMenu] = useState(false);
  const [isMenuExpanded, setIsMenuExpanded] = useState(false); 
  // ✅ New state declaration
  const [showGen, setShowGen] = useState(true);
  const [showTools, setShowTools] = useState(true);
  const [imageToolsTab, setImageToolsTab] = useState<'removeBg' | 'upscale'>('removeBg');
  const [showCamera, setShowCamera] = useState(false);
  const [showAppearance, setShowAppearance] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(true);
  const menuDragStartRef = useRef<Point>({ x: 0, y: 0 });
  const [upscaleFactor, setUpscaleFactor] = useState<number>(2);
  const [birefnetModel, setBirefnetModel] = useState<string>('Matting');
  const [birefnetOpen, setBirefnetOpen] = useState(false);
  const [upscaleModel, setUpscaleModel] = useState<'upscale_photo' | 'upscale_anime' | 'upscale_art'>('upscale_photo');
  const [upscaleOpen, setUpscaleOpen] = useState(false);
  const [ratioOpen, setRatioOpen] = useState(false);
  const ratioRef = useRef<HTMLDivElement>(null);
  const [modelDropdownOpen, setModelDropdownOpen] = useState(false);
  const modelDropdownRef = useRef<HTMLDivElement>(null);

  // ── 群組等比縮放 ──────────────────────────────────────────────
  const groupResizeRef = useRef<{
    handle: 'nw'|'ne'|'sw'|'se'|'n'|'s'|'e'|'w';
    startBounds: { x: number; y: number; w: number; h: number };
    startElements: CanvasElement[];
    startWX: number; startWY: number;
  } | null>(null);

  // ── 群組旋轉 ──────────────────────────────────────────────────
  const groupRotateRef = useRef<{
    centerX: number; centerY: number;
    startAngle: number;
    startDeg: number;   // 本次拖曳開始時的已累積角度
    startElements: CanvasElement[];
    initBounds: { x: number; y: number; w: number; h: number };
    gid: string;
  } | null>(null);
  // 旋轉後保持群組框角度（gid 用來自動忽略舊群組的殘留值，不依賴 useEffect 清除）
  const [groupRotDisplay, setGroupRotDisplay] = useState<{
    gid: string;
    initBounds: { x: number; y: number; w: number; h: number };
    deg: number;
  } | null>(null);

  // 拖曳 fast path 進行中（liveDrag 已下沉到 ElementsLayer；此旗標只在手勢起迄各更新一次，
  // 用來隱藏拖曳期間位置不會跟動的 overlay：群組邊框、選取動作選單）
  const [isElementDragging, setIsElementDragging] = useState(false);

  // 多選（≥2）即顯示群組邊框，可一起縮放/旋轉：
  // 已建群組 → 用 groupId 當識別；臨時多選 → 用排序後的 id 組合當識別，
  // 選取內容一改變 gid 就變，旋轉累積角度自動重置。
  const groupBounds = useMemo(() => {
    if (selectedElementIds.length < 2) return null;
    const sel = elements.filter(el => selectedElementIds.includes(el.id));
    if (sel.length < 2) return null;
    const sharedGid = sel[0]?.groupId;
    const gid = (sharedGid && sel.every(el => el.groupId === sharedGid))
      ? sharedGid
      : `sel:${sel.map(el => el.id).sort().join(',')}`;
    // position 是中心點，左上角 = position - size/2
    const minX = Math.min(...sel.map(el => el.position.x - el.width  / 2));
    const minY = Math.min(...sel.map(el => el.position.y - el.height / 2));
    const maxX = Math.max(...sel.map(el => el.position.x + el.width  / 2));
    const maxY = Math.max(...sel.map(el => el.position.y + el.height / 2));
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY, gid };
  }, [elements, selectedElementIds]);

  const isArtboardSelected = useMemo(() => elements.some(el => selectedElementIds.includes(el.id) && el.type === 'artboard'), [elements, selectedElementIds]);
  const isOnlyArrowSelected = useMemo(() => {
      const selected = elements.filter(el => selectedElementIds.includes(el.id));
      return selected.length > 0 && selected.every(el => el.type === 'arrow');
  }, [elements, selectedElementIds]);

  const canvasRef = useRef<HTMLDivElement>(null);

  // 追蹤容器實際像素尺寸（視口虛擬化計算可視範圍用）
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const update = () => setViewportSize({ w: el.clientWidth, h: el.clientHeight });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const screenToWorld = useCallback((screenPoint: Point): Point => {
    return {
      x: (screenPoint.x - pan.x) / zoom,
      y: (screenPoint.y - pan.y) / zoom,
    };
  }, [pan, zoom]);
  
  const worldToScreen = useCallback((worldPoint: Point): Point => {
      return {
          x: worldPoint.x * zoom + pan.x,
          y: worldPoint.y * zoom + pan.y
      };
  }, [pan, zoom]);

  useEffect(() => {
    if (outpaintingState?.element.id) {
        setOutpaintingPrompt('');
    }
  }, [outpaintingState?.element.id]);

  useEffect(() => {
    const h = (e: MouseEvent) => {
        if (ratioRef.current && !ratioRef.current.contains(e.target as Node)) setRatioOpen(false);
        if (modelDropdownRef.current && !modelDropdownRef.current.contains(e.target as Node)) setModelDropdownOpen(false);
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);


  useEffect(() => {
      if (selectedElementIds.length === 0) {
          setMenuOffset({ x: 20, y: 0 });
      }
      setIsMenuExpanded(false);
  }, [selectedElementIds]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        const target = e.target as HTMLElement;
        if (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT' || target.isContentEditable) {
            return;
        }
        e.preventDefault();
        setIsSpacebarPressed(true);
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setIsSpacebarPressed(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  const handleMouseDown = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('.floating-menu')) return;
    if ((e.target as HTMLElement).closest('button')) return;
    
    if (croppingElementId) {
        if (!isSpacebarPressed && e.button !== 1) return;
    }

    if ((activeShapeTool || placingElement) && e.button === 0) {
        return;
    }

    if (isSpacebarPressed || e.button === 1 || interactionMode === 'hand') {
      e.preventDefault();
      setIsPanning(true);
      setStartPan({ x: e.clientX - pan.x, y: e.clientY - pan.y });
    } else if (e.button === 0) {
      if (!outpaintingState && !croppingElementId) { 
        // 框選是畫布手勢，避免同時啟動瀏覽器的原生文字拖選。
        // 編輯中的輸入框會自行攔截 mousedown，不會走到這裡。
        e.preventDefault();
        if (!e.shiftKey) {
            onSelectElement(null, false);
        }
        const point = screenToWorld({ x: e.clientX, y: e.clientY });
        setMarqueeRect({ start: point, end: point });
      }
    }
  }, [isSpacebarPressed, pan, outpaintingState, onSelectElement, screenToWorld, croppingElementId, interactionMode, activeShapeTool, placingElement]);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    // ── 群組旋轉攔截 ──
    if (groupRotateRef.current && onUpdateMultipleElements) {
      const { centerX, centerY, startAngle, startDeg, startElements, initBounds, gid } = groupRotateRef.current;
      const wp = screenToWorld({ x: e.clientX, y: e.clientY });
      const deltaRad = Math.atan2(wp.y - centerY, wp.x - centerX) - startAngle;
      const deltaDeg = deltaRad * (180 / Math.PI);
      const totalDeg = startDeg + deltaDeg;   // 累積角度
      const cos = Math.cos(deltaRad);
      const sin = Math.sin(deltaRad);
      // 用累積角度更新群組框（含 gid，避免 useEffect 競爭）
      setGroupRotDisplay({ gid, initBounds, deg: totalDeg });
      onUpdateMultipleElements(startElements.map(el => {
        const dx = el.position.x - centerX;
        const dy = el.position.y - centerY;
        return {
          ...el,
          position: { x: centerX + dx * cos - dy * sin, y: centerY + dx * sin + dy * cos },
          rotation: ((el.rotation + deltaDeg) % 360 + 360) % 360,
        };
      }));
      return;
    }

    // ── 群組縮放攔截 ──
    if (groupResizeRef.current && onUpdateMultipleElements) {
      const { handle, startBounds: sb, startElements, startWX, startWY } = groupResizeRef.current;
      const wp = screenToWorld({ x: e.clientX, y: e.clientY });
      const dx = wp.x - startWX;
      const dy = wp.y - startWY;
      const MIN = 20;

      let ox = sb.x, oy = sb.y, nw = sb.w, nh = sb.h;
      // Corner handles = 等比縮放 (width drives scale)
      // Edge handles = 單軸縮放
      switch (handle) {
        case 'se': nw = Math.max(MIN, sb.w + dx); nh = sb.h * (nw / sb.w); break;
        case 'sw': nw = Math.max(MIN, sb.w - dx); nh = sb.h * (nw / sb.w); ox = sb.x + sb.w - nw; break;
        case 'ne': nw = Math.max(MIN, sb.w + dx); nh = sb.h * (nw / sb.w); oy = sb.y + sb.h - nh; break;
        case 'nw': nw = Math.max(MIN, sb.w - dx); nh = sb.h * (nw / sb.w); ox = sb.x + sb.w - nw; oy = sb.y + sb.h - nh; break;
        case 'e':  nw = Math.max(MIN, sb.w + dx); break;
        case 'w':  nw = Math.max(MIN, sb.w - dx); ox = sb.x + sb.w - nw; break;
        case 's':  nh = Math.max(MIN, sb.h + dy); break;
        case 'n':  nh = Math.max(MIN, sb.h - dy); oy = sb.y + sb.h - nh; break;
      }
      const scaleX = nw / sb.w;
      const scaleY = nh / sb.h;

      onUpdateMultipleElements(startElements.map(el => {
        const base = {
          ...el,
          position: {
            x: ox + (el.position.x - sb.x) * scaleX,
            y: oy + (el.position.y - sb.y) * scaleY,
          },
          width:  Math.max(4, el.width  * scaleX),
          height: Math.max(4, el.height * scaleY),
        };
        // 箭頭：同步縮放 start / end 端點
        if (el.type === 'arrow') {
          const a = el as any;
          return { ...base,
            start: { x: ox + (a.start.x - sb.x) * scaleX, y: oy + (a.start.y - sb.y) * scaleY },
            end:   { x: ox + (a.end.x   - sb.x) * scaleX, y: oy + (a.end.y   - sb.y) * scaleY },
          };
        }
        // 文字：同步縮放 fontSize（取 scaleX/scaleY 平均，最小 8px）
        if (el.type === 'text') {
          const t = el as any;
          const avgScale = (scaleX + scaleY) / 2;
          return { ...base, fontSize: Math.max(8, Math.round(t.fontSize * avgScale)) };
        }
        return base;
      }));
      return;
    }

    if (isDraggingMenu) {
        e.preventDefault();
        const dx = e.clientX - menuDragStartRef.current.x;
        const dy = e.clientY - menuDragStartRef.current.y;
        setMenuOffset(prev => ({ x: prev.x + dx, y: prev.y + dy }));
        menuDragStartRef.current = { x: e.clientX, y: e.clientY };
        return;
    }

    if (isPanning) {
      setPan({
        x: e.clientX - startPan.x,
        y: e.clientY - startPan.y,
      });
    } else if (marqueeRect) {
        const point = screenToWorld({ x: e.clientX, y: e.clientY });
        setMarqueeRect(prev => prev ? { ...prev, end: point } : null);
    }
  }, [isPanning, startPan, marqueeRect, screenToWorld, isDraggingMenu, onUpdateMultipleElements]);

  const handleMouseUp = useCallback(() => {
    groupResizeRef.current = null;     // 結束群組縮放
    groupRotateRef.current = null;     // 結束群組旋轉（groupRotDisplay 保持，讓框維持旋轉角度）
    setIsPanning(false);
    setIsDraggingMenu(false);
    if (marqueeRect) {
        const x1 = Math.min(marqueeRect.start.x, marqueeRect.end.x);
        const y1 = Math.min(marqueeRect.start.y, marqueeRect.end.y);
        const x2 = Math.max(marqueeRect.start.x, marqueeRect.end.x);
        const y2 = Math.max(marqueeRect.start.y, marqueeRect.end.y);
        
        const selectedIds = elements.filter(el => {
            const elRight = el.position.x + el.width / 2;
            const elLeft = el.position.x - el.width / 2;
            const elBottom = el.position.y + el.height / 2;
            const elTop = el.position.y - el.height / 2;
            
            return !el.isLocked && (elLeft < x2 && elRight > x1 && elTop < y2 && elBottom > y1); // ✅ 修改
        }).map(el => el.id);
        
        if (selectedIds.length > 0) {
            onMarqueeSelect(selectedIds, true);
        }
        setMarqueeRect(null);
    }
  }, [marqueeRect, elements, onMarqueeSelect]);

  // Wheel 用「原生 non-passive」監聽：React 18 的合成 onWheel 掛在 root 且為 passive，
  // preventDefault 無效（console 曾出現 "Unable to preventDefault inside passive event
  // listener"）→ 觸控板 pinch 會同時觸發瀏覽器頁面縮放。原生掛載才能真正攔截。
  // handler 存 ref 每 render 更新，監聽器只掛一次（不因 zoom/pan 變動反覆解綁）。
  const wheelHandlerRef = useRef<(e: WheelEvent, root: HTMLElement) => void>(() => {});
  wheelHandlerRef.current = (e: WheelEvent, root: HTMLElement) => {
    // 縮放手勢（Ctrl/⌘ + 滾輪，觸控板 pinch 也帶 ctrlKey）永遠作用於畫布
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const zoomSensitivity = 0.001;
      const newZoom = Math.min(Math.max(MIN_ZOOM, zoom - e.deltaY * zoomSensitivity), MAX_ZOOM);

      const mouseX = e.clientX - pan.x;
      const mouseY = e.clientY - pan.y;

      const newPanX = e.clientX - (mouseX / zoom) * newZoom;
      const newPanY = e.clientY - (mouseY / zoom) * newZoom;

      setZoom(newZoom);
      setPan({ x: newPanX, y: newPanY });
      return;
    }

    // 平移前先讓位給內層可捲動元素（便利貼文字、選單捲軸等）：
    // 若滑鼠所在元素還能往該滾動方向捲，就交給它原生捲動、不平移畫布；
    // 捲到邊界後才換畫布接手。
    let node = e.target as HTMLElement | null;
    while (node && node !== root) {
      const oy = getComputedStyle(node).overflowY;
      if (oy === 'auto' || oy === 'scroll') {
        const canScrollDown = node.scrollHeight - node.clientHeight - node.scrollTop > 1;
        const canScrollUp = node.scrollTop > 1;
        if ((e.deltaY > 0 && canScrollDown) || (e.deltaY < 0 && canScrollUp)) return;
      }
      node = node.parentElement;
    }

    // 畫布接手平移：preventDefault 阻止 macOS 橫向 overscroll 觸發「上一頁」手勢與頁面彈跳
    e.preventDefault();
    setPan(prev => ({ x: prev.x - e.deltaX, y: prev.y - e.deltaY }));
  };

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => wheelHandlerRef.current(e, el);
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const handleMenuMouseDown = (e: React.MouseEvent) => {
      e.stopPropagation();
      if ((e.target as HTMLElement).tagName === 'BUTTON' || (e.target as HTMLElement).tagName === 'SELECT' || (e.target as HTMLElement).tagName === 'OPTION' || (e.target as HTMLElement).tagName === 'INPUT') return;
      
      setIsDraggingMenu(true);
      menuDragStartRef.current = { x: e.clientX, y: e.clientY };
  };

  useEffect(() => {
    setResetViewCallback(() => {
      setPan({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
      setZoom(1);
    });
  }, [setResetViewCallback]);
  
  useEffect(() => {
      // 有上次存的視野就還原（記住 zoom/位置）；沒有才置中、100%。
      const saved = loadSavedViewport();
      if (saved) {
          setPan(saved.pan);
          setZoom(saved.zoom);
      } else {
          setPan({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
          setZoom(1);
      }
  }, []);

  // pan/zoom 變動後存回 localStorage（debounce，避免拖曳時狂寫）
  useEffect(() => {
      const t = setTimeout(() => {
          try { localStorage.setItem(VIEWPORT_KEY, JSON.stringify({ pan, zoom })); } catch {}
      }, 300);
      return () => clearTimeout(t);
  }, [pan, zoom]);

  const handleContextMenu = (e: React.MouseEvent, elementId: string | null) => {
      e.preventDefault();
      const worldPoint = screenToWorld({ x: e.clientX, y: e.clientY });
      onContextMenu(e, worldPoint, elementId);
  };

  // 穩定參考：避免每次 render 都產生新 fn → 破壞 TransformableElement 的 memo
  const handleElementContextMenu = useCallback(
      (e: React.MouseEvent, screenPoint: Point, id: string | null) =>
          onContextMenu(e, screenToWorld(screenPoint), id),
      [onContextMenu, screenToWorld],
  );
  
  const handleAutoPrompt = async () => {
      if (!outpaintingState) return;
      setIsAutoPrompting(true);
      try {
          const prompt = await onAutoPromptGenerate(outpaintingState);
          setOutpaintingPrompt(prompt);
      } catch (e) {
          console.error(e);
          alert("自動生成提示詞失敗");
      } finally {
          setIsAutoPrompting(false);
      }
  };

  const handleZoomStep = (delta: number) => {
      setZoom(prev => {
          let newZoom = prev + delta;
          newZoom = Math.round(newZoom * 10) / 10;
          return Math.min(Math.max(MIN_ZOOM, newZoom), MAX_ZOOM);
      });
  };

  const handleFitToScreen = useCallback(() => {
      if (elements.length === 0) {
          setPan({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
          setZoom(1);
          return;
      }
      
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      elements.forEach(el => {
          minX = Math.min(minX, el.position.x - el.width / 2);
          maxX = Math.max(maxX, el.position.x + el.width / 2);
          minY = Math.min(minY, el.position.y - el.height / 2);
          maxY = Math.max(maxY, el.position.y + el.height / 2);
      });

      const padding = 100;
      const width = maxX - minX + padding * 2;
      const height = maxY - minY + padding * 2;
      const centerX = (minX + maxX) / 2;
      const centerY = (minY + maxY) / 2;

      const containerW = canvasRef.current?.clientWidth || window.innerWidth;
      const containerH = canvasRef.current?.clientHeight || window.innerHeight;

      const zoomFit = Math.min(
          (containerW) / width,
          (containerH) / height,
          1
      );
      
      const newZoom = Math.max(MIN_ZOOM, zoomFit);

      const newPanX = (containerW / 2) - (centerX * newZoom);
      const newPanY = (containerH / 2) - (centerY * newZoom);

      setZoom(newZoom);
      setPan({ x: newPanX, y: newPanY });

  }, [elements]);

  useImperativeHandle(ref, () => ({
    screenToWorld,
    fitToScreen: handleFitToScreen,
  }), [screenToWorld, handleFitToScreen]);

  const selectionBounds = useMemo(() => {
      if (selectedElementIds.length === 0) return null;
      const selectedEls = elements.filter(el => selectedElementIds.includes(el.id));
      if (selectedEls.length === 0) return null;

      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      selectedEls.forEach(el => {
          minX = Math.min(minX, el.position.x - el.width / 2);
          maxX = Math.max(maxX, el.position.x + el.width / 2);
          minY = Math.min(minY, el.position.y - el.height / 2);
          maxY = Math.max(maxY, el.position.y + el.height / 2);
      });
      return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
  }, [elements, selectedElementIds]);

  const menuPosition = useMemo(() => {
      if (!selectionBounds) return null;
      const anchorWorld = { x: selectionBounds.maxX, y: selectionBounds.minY };
      const anchorScreen = worldToScreen(anchorWorld);
      return {
          left: anchorScreen.x + menuOffset.x,
          top: anchorScreen.y + menuOffset.y
      };
  }, [selectionBounds, worldToScreen, menuOffset]);

  // 可對齊的元素數（排除鎖定與畫板）→ 決定對齊工具列是否顯示、分佈是否可用
  const alignableCount = useMemo(() =>
      elements.filter(el => selectedElementIds.includes(el.id) && !el.isLocked && el.type !== 'artboard').length
  , [elements, selectedElementIds]);

  // 對齊工具列定位：選取框頂部中央，浮在上方
  const alignMenuPosition = useMemo(() => {
      if (!selectionBounds) return null;
      const anchor = worldToScreen({ x: (selectionBounds.minX + selectionBounds.maxX) / 2, y: selectionBounds.minY });
      return { left: anchor.x, top: anchor.y };
  }, [selectionBounds, worldToScreen]);

  const hasTextSelected = useMemo(() => {
      return elements.some(el => selectedElementIds.includes(el.id) && el.type === 'text');
  }, [elements, selectedElementIds]);

  const selectedEls = useMemo(() => elements.filter(el => selectedElementIds.includes(el.id)), [elements, selectedElementIds]);
  const hasImageOrDrawingOrShape = useMemo(() => selectedEls.some(el => el.type === 'image' || el.type === 'drawing' || el.type === 'shape'), [selectedEls]);
  const hasNote = useMemo(() => selectedEls.some(el => el.type === 'note'), [selectedEls]);
  
  const showGenerativeSettings = hasImageOrDrawingOrShape || hasNote;
  
  // Update logic: Only show Harmonize if 2 or more images are selected
  const selectedImagesCount = useMemo(() => 
      elements.filter(el => selectedElementIds.includes(el.id) && el.type === 'image').length
  , [elements, selectedElementIds]);

  const croppingElement = useMemo(() => {
      if (!croppingElementId) return null;
      return elements.find(el => el.id === croppingElementId) as ImageElement | undefined;
  }, [croppingElementId, elements]);

  const shouldHideMenu = (hasTextSelected && !hasImageOrDrawingOrShape);

  // 多圖時效能優化：選取查找用 Set（O(1)），排序清單 memoize（避免每次拖曳都對全部元素重新排序）
  const selectedIdSet = useMemo(() => new Set(selectedElementIds), [selectedElementIds]);
  // 排序只跟 id/type/zIndex 的「順序」有關：先算 orderKey（O(n) 字串，便宜），
  // 只有順序真的變了才重排 O(n log n)。拖曳/縮放只動 position/size → 不重排，
  // 但仍需把排好的 id 映射回最新的元素物件（位置要吃到當幀更新）。
  const orderKey = useMemo(
      () => elements.map(e => `${e.id} ${e.type === 'artboard' ? 0 : 1} ${e.zIndex}`).join('|'),
      [elements]
  );
  const sortedIds = useMemo(() =>
      [...elements].sort((a, b) => {
          if (a.type === 'artboard' && b.type !== 'artboard') return -1;
          if (a.type !== 'artboard' && b.type === 'artboard') return 1;
          return a.zIndex - b.zIndex;
      }).map(e => e.id)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  , [orderKey]);
  const sortedElements = useMemo(() => {
      const byId = new Map(elements.map(e => [e.id, e]));
      return sortedIds.map(id => byId.get(id)!).filter(Boolean);
  }, [elements, sortedIds]);

  // ── 視口虛擬化：只渲染「可視範圍 + 緩衝」內的元素，畫面外的不掛 DOM ──
  // 可視世界矩形由 pan/zoom/容器尺寸反推；MARGIN 給足半螢幕以上，避免捲動邊緣白閃。
  const VIRT_MARGIN = 800;  // 世界座標緩衝
  const VIRT_QUANT = 256;   // 量化網格：可視矩形四邊吸附到此格（向外取整）
  // 原始可視矩形
  const rawMinX = -pan.x / zoom - VIRT_MARGIN;
  const rawMinY = -pan.y / zoom - VIRT_MARGIN;
  const rawMaxX = (viewportSize.w - pan.x) / zoom + VIRT_MARGIN;
  const rawMaxY = (viewportSize.h - pan.y) / zoom + VIRT_MARGIN;
  // 向外吸附到網格：min 往下取、max 往上取（確保永遠蓋過真實視口，不露白）。
  // 連續縮放/平移未跨格時四值不變 → 下方 useMemo 依賴這四個 primitive → 直接跳過重算，
  // 消除手勢中零星的 mount/unmount churn（縮放卡頓的來源）。
  const qMinX = Math.floor(rawMinX / VIRT_QUANT) * VIRT_QUANT;
  const qMinY = Math.floor(rawMinY / VIRT_QUANT) * VIRT_QUANT;
  const qMaxX = Math.ceil(rawMaxX / VIRT_QUANT) * VIRT_QUANT;
  const qMaxY = Math.ceil(rawMaxY / VIRT_QUANT) * VIRT_QUANT;

  return (
    <div 
      ref={canvasRef}
      className={`w-full h-full overflow-hidden relative 
        ${isSpacebarPressed || interactionMode === 'hand' ? (isPanning ? 'cursor-grabbing' : 'cursor-grab') : (activeShapeTool || placingElement ? 'cursor-crosshair' : 'cursor-default')}
      `}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onContextMenu={(e) => handleContextMenu(e, null)}
    >
      <div 
        className="absolute inset-0 pointer-events-none opacity-[0.03]"
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          backgroundImage: 'radial-gradient(#000 1px, transparent 1px)',
          backgroundSize: '20px 20px'
        }}
      />

      <div
        // 形狀／線條／放置工具啟用時，畫布上的物件（圖片、工作區域…）全部不接滑鼠，
        // 點擊穿透到畫布 → 可以直接在圖片上拖出形狀，而不是拖動圖片
        className={`absolute inset-0 origin-top-left ${activeShapeTool || placingElement ? 'canvas-creating' : ''}`}
        style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, willChange: 'transform' }}
      >
        <ElementsLayer
            sortedElements={sortedElements}
            elements={elements}
            selectedElementIds={selectedElementIds}
            selectedIdSet={selectedIdSet}
            qMinX={qMinX} qMinY={qMinY} qMaxX={qMaxX} qMaxY={qMaxY}
            groupActive={!!groupBounds}
            croppingElementId={croppingElementId}
            outpaintingState={outpaintingState}
            zoom={zoom}
            activeGuidelines={activeGuidelines}
            snapToObjects={snapToObjects}
            interactionMode={interactionMode}
            showImageSizes={showImageSizes}
            screenToWorld={screenToWorld}
            onSelectElement={onSelectElement}
            onUpdateElement={onUpdateElement}
            onUpdateMultipleElements={onUpdateMultipleElements}
            onInteractionStart={onInteractionStart}
            onInteractionEnd={onInteractionEnd}
            onContextMenu={handleElementContextMenu}
            onEditDrawing={onEditDrawing}
            onOpenNodeWorkflow={onOpenNodeWorkflow}
            onDuplicateInPlace={onDuplicateInPlace}
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
            onDragActiveChange={setIsElementDragging}
        />

        {/* ── 群組邊框（含旋轉鈕 + zoom 補償 handle）；live 拖曳中隱藏（位置不會跟動）── */}
        {groupBounds && !croppingElementId && !isElementDragging && (() => {
          const { x, y, w, h, gid } = groupBounds;
          const cx = x + w / 2;
          const cy = y + h / 2;
          const GRP_COLOR = '#5856D6';

          // zoom 補償（與 TransformableElement 一致）
          const hScale  = Math.min(1 / zoom, 5.5);
          const HS      = Math.round(7  * hScale);
          const HO      = -Math.ceil(HS / 2);
          const HBWcap  = zoom < 0.3 ? 10 : 3;
          const HBW     = `${Math.min(HBWcap, 1.5 * hScale).toFixed(1)}px`;
          const RS      = Math.round(14 * hScale);
          const RTop    = -Math.round(24 * hScale);
          const CTop    = -Math.round(12 * hScale);
          const CLen    = Math.round(12 * hScale);
          const RDot    = Math.round(4  * hScale);

          const cornerHandles: ['nw'|'ne'|'sw'|'se', React.CSSProperties, string][] = [
            ['nw', { top: HO, left:  HO }, 'cursor-nw-resize'],
            ['ne', { top: HO, right: HO }, 'cursor-ne-resize'],
            ['sw', { bottom: HO, left:  HO }, 'cursor-sw-resize'],
            ['se', { bottom: HO, right: HO }, 'cursor-se-resize'],
          ];
          const edgeHandles: ['n'|'s'|'e'|'w', React.CSSProperties, string][] = [
            ['n', { top: HO, left: '50%', transform: 'translateX(-50%)' }, 'cursor-n-resize'],
            ['s', { bottom: HO, left: '50%', transform: 'translateX(-50%)' }, 'cursor-s-resize'],
            ['w', { top: '50%', left: HO, transform: 'translateY(-50%)' }, 'cursor-w-resize'],
            ['e', { top: '50%', right: HO, transform: 'translateY(-50%)' }, 'cursor-e-resize'],
          ];

          const startResize = (e: React.MouseEvent, handle: 'nw'|'ne'|'sw'|'se'|'n'|'s'|'e'|'w') => {
            e.stopPropagation(); e.preventDefault();
            onInteractionStart?.();
            const wp = screenToWorld({ x: e.clientX, y: e.clientY });
            groupResizeRef.current = {
              handle,
              startBounds: { x, y, w, h },
              startElements: elements.filter(el => selectedElementIds.includes(el.id)).map(el => ({ ...el })),
              startWX: wp.x, startWY: wp.y,
            };
          };

          const startRotate = (e: React.MouseEvent) => {
            e.stopPropagation(); e.preventDefault();
            onInteractionStart?.();
            const wp = screenToWorld({ x: e.clientX, y: e.clientY });
            // 繼承同一群組的 initBounds 與累積角度（gid 相符才繼承，換群組自動重置）
            const sameGroup  = groupRotDisplay?.gid === gid;
            const prevInitBounds = sameGroup ? groupRotDisplay!.initBounds : { x, y, w, h };
            const prevDeg        = sameGroup ? groupRotDisplay!.deg : 0;
            groupRotateRef.current = {
              centerX: cx, centerY: cy,
              startAngle: Math.atan2(wp.y - cy, wp.x - cx),
              startDeg: prevDeg,
              startElements: elements.filter(el => selectedElementIds.includes(el.id)).map(el => ({ ...el })),
              initBounds: prevInitBounds,
              gid,
            };
            setGroupRotDisplay({ gid, initBounds: prevInitBounds, deg: prevDeg });
          };

          // 旋轉後維持群組框角度：gid 相符時用凍結初始框 + 累積旋轉，否則用 AABB
          const rotState   = (groupRotDisplay?.gid === gid) ? groupRotDisplay : null;
          const dispBounds = rotState ? rotState.initBounds : { x, y, w, h };
          const dispRot    = rotState ? rotState.deg : 0;

          return (
            <div
              className="absolute pointer-events-none"
              style={{ left: dispBounds.x, top: dispBounds.y,
                       width: dispBounds.w, height: dispBounds.h,
                       border: `1.5px solid ${GRP_COLOR}`, borderRadius: 3,
                       zIndex: 999999,
                       transform: dispRot !== 0 ? `rotate(${dispRot}deg)` : undefined,
                       transformOrigin: 'center center' }}
            >
              {/* 旋轉鈕 */}
              <div className="absolute left-1/2 -translate-x-1/2 flex items-center justify-center cursor-alias pointer-events-auto hover:scale-110 transition-transform"
                   style={{ top: RTop, width: RS, height: RS,
                            backgroundColor: 'white', border: `${HBW} solid ${GRP_COLOR}`, borderRadius: '50%' }}
                   onMouseDown={startRotate}>
                <div style={{ width: RDot, height: RDot, borderRadius: '50%', backgroundColor: GRP_COLOR }} />
              </div>
              {/* 連接線 */}
              <div className="absolute left-1/2 -translate-x-1/2 pointer-events-none"
                   style={{ top: CTop, height: CLen, width: 1,
                            backgroundColor: GRP_COLOR, opacity: 0.5 }} />

              {/* Corner handles */}
              {cornerHandles.map(([handle, pos, cursor]) => (
                <div key={handle}
                     className="absolute pointer-events-auto hover:scale-125 transition-transform"
                     style={{ ...pos, width: HS, height: HS,
                              background: 'white', border: `${HBW} solid ${GRP_COLOR}`,
                              borderRadius: 2, cursor }}
                     onMouseDown={(e) => startResize(e, handle)} />
              ))}
              {/* Edge handles */}
              {edgeHandles.map(([handle, pos, cursor]) => (
                <div key={handle}
                     className="absolute pointer-events-auto"
                     style={{ ...pos, width: HS, height: HS,
                              background: 'white', border: `${HBW} solid ${GRP_COLOR}`,
                              borderRadius: 1, cursor }}
                     onMouseDown={(e) => startResize(e, handle)} />
              ))}
            </div>
          );
        })()}

        {/* In-place loading shimmer overlays */}
        {(() => {
          const generatingEls = generatingElementIds
            .map(id => elements.find(e => e.id === id))
            .filter((el): el is NonNullable<typeof el> => !!el && el.type !== 'artboard');
          // 多張同時運算時，badge 只顯示在面積最大的元素上
          const badgeId = generatingEls.length <= 1
            ? generatingEls[0]?.id
            : generatingEls.reduce((max, el) =>
                el.width * el.height > max.width * max.height ? el : max
              ).id;
          return generatingEls.map(el => (
            <div
              key={`shimmer-${el.id}`}
              className="absolute pointer-events-none overflow-hidden"
              style={{
                left: el.position.x,
                top: el.position.y,
                width: el.width,
                height: el.height,
                transform: `translate(-50%, -50%) rotate(${el.rotation}deg)`,
                zIndex: el.zIndex + 9999,
                borderRadius: el.type === 'note' ? '12px' : undefined,
              }}
            >
              {/* Dark overlay */}
              <div className="absolute inset-0 bg-black/25" />
              {/* Shimmer sweep */}
              <div className="absolute inset-0 animate-shimmer" />
              {/* 有個別任務標籤的 placeholder 各自顯示 badge；一般多選運算仍只顯示最大元素。 */}
              {(generatingLabels[el.id] != null || el.id === badgeId) && (
                <div className="absolute inset-0 flex items-center justify-center">
                  {generatingProgress != null ? (
                    // 確定進度（本機去背/本機放大）：彩色進度條 + 百分比，不跳 toast
                    <div className="bg-white/95 backdrop-blur-md rounded-2xl px-3.5 py-2.5 flex flex-col items-center gap-1.5 shadow-lg" style={{ minWidth: 132 }}>
                      <div className="flex items-center gap-1.5">
                        <Icon 
                          name={generatingOpType === 'rmbg' ? 'content_cut' : 'open_in_full'} 
                          size={12} 
                          className="flex-shrink-0" 
                          style={{ color: generatingOpType === 'rmbg' ? '#8b5cf6' : '#6366f1' }} 
                        />
                        <span className="text-[11px] font-semibold text-gray-800 whitespace-nowrap">
                          {generatingOpType === 'rmbg' ? '本機去背中' : '高清放大中'} {generatingProgress}%
                        </span>
                      </div>
                      <div className="w-full bg-gray-200/80 rounded-full h-1.5 overflow-hidden">
                        <div 
                          className="h-1.5 rounded-full transition-all duration-200" 
                          style={{ 
                            width: `${generatingProgress}%`, 
                            background: generatingOpType === 'rmbg' 
                              ? 'linear-gradient(90deg,#8b5cf6,#ec4899)' 
                              : 'linear-gradient(90deg,#6366f1,#a855f7)' 
                          }} 
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="bg-white/90 backdrop-blur-md rounded-full px-2.5 py-1 flex items-center gap-1.5 shadow-lg">
                      <Icon name="progress_activity" size={12} className="animate-spin flex-shrink-0" style={{ color: '#1f2937', animationDuration: '0.8s' }} />
                      <span className="text-[11px] font-semibold text-gray-800 whitespace-nowrap">{generatingLabels[el.id] || "AI 運算中"}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          ));
        })()}

        {croppingElement && (
            <CropManager
                element={croppingElement}
                zoom={zoom}
                onCancel={onCancelCrop}
                onConfirm={onApplyCrop}
            />
        )}
        
        {marqueeRect && (
            <div 
                className="absolute border border-[#007AFF] bg-[#007AFF]/10 pointer-events-none"
                style={{
                    left: Math.min(marqueeRect.start.x, marqueeRect.end.x),
                    top: Math.min(marqueeRect.start.y, marqueeRect.end.y),
                    width: Math.abs(marqueeRect.end.x - marqueeRect.start.x),
                    height: Math.abs(marqueeRect.end.y - marqueeRect.start.y),
                }}
            />
        )}

        {outpaintingState && (
            <OutpaintingFrame 
                outpaintingState={outpaintingState} 
                zoom={zoom} 
                onUpdateFrame={onUpdateOutpaintingFrame} 
            />
        )}
        {/* 對齊輔助線改由 ElementsLayer 渲染（含 live 拖曳中的吸附線） */}
      </div>

      {outpaintingState && (
         <DraggableOutpaintingPanel
            outpaintingPrompt={outpaintingPrompt}
            setOutpaintingPrompt={setOutpaintingPrompt}
            isAutoPrompting={isAutoPrompting}
            handleAutoPrompt={handleAutoPrompt}
            onGenerate={() => onOutpaintingGenerate(outpaintingPrompt, outpaintModel)}
            onCancel={onCancelOutpainting}
            model={outpaintModel}
            setModel={setOutpaintModel}
            hasAtlasKey={hasAtlasKey}
            frameScreenRight={(() => {
              const r = canvasRef.current?.getBoundingClientRect();
              if (!r) return undefined;
              // frame right edge in screen coords
              const frameRight = r.left + (outpaintingState.frame.position.x + outpaintingState.frame.width) * zoom + pan.x;
              return frameRight;
            })()}
            frameScreenTop={(() => {
              const r = canvasRef.current?.getBoundingClientRect();
              if (!r) return undefined;
              return r.top + outpaintingState.frame.position.y * zoom + pan.y;
            })()}
         />
      )}
      
      <div className="absolute bottom-6 right-6 z-20 flex items-center gap-2">
          <div className="flex items-center bg-white/90 backdrop-blur-xl rounded-full shadow-[0_2px_10px_rgba(0,0,0,0.08)] border border-black/5 p-0.5 h-9">
              <button
                  onClick={() => handleZoomStep(-0.1)}
                  className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-black/5 text-[#1D1D1F] transition-colors"
                  aria-label="Zoom Out"
              >
                  <Icon name="remove" size={14} />
              </button>

              <span className="w-10 text-center text-[11px] font-mono font-medium text-[#1D1D1F] select-none">
                  {Math.round(zoom * 100)}%
              </span>

              <button
                  onClick={() => handleZoomStep(0.1)}
                  className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-black/5 text-[#1D1D1F] transition-colors"
                  aria-label="Zoom In"
              >
                  <Icon name="add" size={14} />
              </button>
          </div>

          <button
              onClick={handleFitToScreen}
              className="w-9 h-9 bg-white/90 backdrop-blur-xl rounded-full shadow-[0_2px_10px_rgba(0,0,0,0.08)] border border-black/5 flex items-center justify-center text-[#1D1D1F] hover:bg-white hover:scale-105 transition-all active:scale-95"
              title="適合畫面 (Fit to Screen)"
          >
              <Icon name="fit_screen" size={18} />
          </button>
      </div>

      {/* ── 多物件對齊工具列（選取 2+ 可對齊元素時浮現於選取框上方）── */}
      {!outpaintingState && !croppingElementId && alignableCount >= 2 && onAlign && alignMenuPosition && (() => {
          const canDistribute = alignableCount >= 3;
          const groups: { mode: AlignMode; icon: string; label: string; distribute?: boolean }[][] = [
              [
                  { mode: 'left',     icon: 'align_horizontal_left',   label: '靠左對齊' },
                  { mode: 'h-center', icon: 'align_horizontal_center', label: '水平置中' },
                  { mode: 'right',    icon: 'align_horizontal_right',  label: '靠右對齊' },
              ],
              [
                  { mode: 'top',      icon: 'align_vertical_top',      label: '靠上對齊' },
                  { mode: 'v-center', icon: 'align_vertical_center',   label: '垂直置中' },
                  { mode: 'bottom',   icon: 'align_vertical_bottom',   label: '靠下對齊' },
              ],
              [
                  { mode: 'distribute-h', icon: 'horizontal_distribute', label: '水平等距分佈', distribute: true },
                  { mode: 'distribute-v', icon: 'vertical_distribute',   label: '垂直等距分佈', distribute: true },
              ],
          ];
          return (
              <div style={{
                  position: 'absolute',
                  left: alignMenuPosition.left,
                  top: alignMenuPosition.top,
                  transform: `translate(-50%, calc(-100% - 12px)) scale(${Math.max(0.7, Math.min(1, zoom))})`,
                  transformOrigin: 'bottom center',
                  zIndex: 50,
              }}>
                  <div
                      className="flex items-center gap-0.5 px-1.5 py-1 animate-fade-in-up"
                      style={{
                          background: 'rgba(255,255,255,0.97)',
                          backdropFilter: 'blur(20px)',
                          border: '1px solid rgba(0,0,0,0.06)',
                          boxShadow: '0 8px 30px -8px rgba(0,0,0,0.18)',
                          borderRadius: '999px',
                      }}
                  >
                      {groups.map((group, gi) => (
                          <React.Fragment key={gi}>
                              {gi > 0 && <span className="w-px h-4 bg-gray-200 mx-1" />}
                              {group.map(btn => {
                                  const disabled = !!btn.distribute && !canDistribute;
                                  return (
                                      <button
                                          key={btn.mode}
                                          onClick={() => !disabled && onAlign(btn.mode)}
                                          disabled={disabled}
                                          title={disabled ? `${btn.label}（需 3 個以上）` : btn.label}
                                          className={`w-8 h-8 flex items-center justify-center rounded-full transition-colors ${disabled ? 'text-gray-300 cursor-not-allowed' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900 active:scale-95'}`}
                                      >
                                          <Icon name={btn.icon} size={19} />
                                      </button>
                                  );
                              })}
                          </React.Fragment>
                      ))}
                  </div>
              </div>
          );
      })()}

      {!outpaintingState && !croppingElementId && !isElementDragging && selectedElementIds.length > 0 && !isArtboardSelected && !isOnlyArrowSelected && !shouldHideMenu && menuPosition && (
          <div style={{
              position: 'absolute',
              left: menuPosition.left,
              top: menuPosition.top,
              transform: `scale(${Math.max(0.65, Math.min(1, zoom))})`,
              transformOrigin: 'top left',
              zIndex: 50,
          }}>
              {isMenuExpanded ? (
                <div
                    className="floating-menu flex flex-col w-[300px] min-w-0 animate-fade-in-up"
                    style={{
                        cursor: isDraggingMenu ? 'grabbing' : 'grab',
                        background: 'rgba(255,255,255,0.97)',
                        backdropFilter: 'blur(20px)',
                        border: '1px solid rgba(0,0,0,0.06)',
                        boxShadow: '0 10px 40px -10px rgba(0,0,0,0.1)',
                        borderRadius: '20px',
                    }}
                    onMouseDown={handleMenuMouseDown}
                >
                    {/* 頂部把手 */}
                    <div className="absolute top-2 left-1/2 -translate-x-1/2 w-8 h-1 bg-gray-200 rounded-full" />

                    {/* Header */}
                    <div className="px-5 pt-5 pb-3 flex items-center justify-between border-b border-[#f1f5f9]">
                        <span className="text-[13px] font-semibold text-gray-700 select-none">
                            {selectedElementIds.length} 個物件已選取
                        </span>
                        <button onClick={() => setIsMenuExpanded(false)} className="text-gray-400 hover:text-gray-600 transition-colors p-1 rounded-full hover:bg-black/5" title="收折選單">
                            <SelectionMenuIcons.Collapse />
                        </button>
                    </div>

                    {/* 按鈕區 */}
                    <div className="px-5 pt-4 pb-2 flex flex-col gap-2.5">
                    {selectedImagesCount >= 2 && (
                        <button
                            onClick={onHarmonize}
                            className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-yellow-400 to-orange-500 text-white py-3 rounded-xl text-sm font-semibold shadow-sm shadow-orange-500/20 hover:opacity-90 transition-all active:scale-95"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15.39 4.39a1 1 0 0 0 1.68-.474 2.5 2.5 0 1 1 3.014 3.015 1 1 0 0 0-.474 1.68l1.683 1.682a2.414 2.414 0 0 1 0 3.414L19.61 15.39a1 1 0 0 1-1.68-.474 2.5 2.5 0 1 0-3.014 3.015 1 1 0 0 1 .474 1.68l-1.683 1.682a2.414 2.414 0 0 1-3.414 0L8.61 19.61a1 1 0 0 0-1.68.474 2.5 2.5 0 1 1-3.014-3.015 1 1 0 0 0 .474-1.68l-1.683-1.682a2.414 2.414 0 0 1 0-3.414L4.39 8.61a1 1 0 0 1 1.68.474 2.5 2.5 0 1 0 3.014-3.015 1 1 0 0 1-.474-1.68l1.683-1.682a2.414 2.414 0 0 1 3.414 0z"/></svg>
                            一鍵調和
                        </button>
                    )}
                    {elements.filter(el => selectedElementIds.includes(el.id)).some(el => ['image', 'drawing', 'shape', 'text', 'note'].includes(el.type)) && (
                        <GenerateSplitButton
                            onGenerate={(count) => onGenerate(elements.filter(el => selectedElementIds.includes(el.id)), count, preserveTransparency)}
                        />
                    )}
                    </div>

                    {showGenerativeSettings && (
                        <div className="flex flex-col">
                            <div className="h-px bg-[#f1f5f9] mx-5" />

                            {/* 生成設定 */}
                            <div
                                className="flex justify-between items-center px-5 py-3 cursor-pointer hover:bg-gray-50/80"
                                onClick={() => setShowGen(!showGen)}
                            >
                                <span className="text-[12px] font-bold text-gray-900">生成設定</span>
                                <Icon name="expand_more" size={14} style={{ color: '#94a3b8', transform: showGen ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }} />
                            </div>
                            {showGen && (
                                <div className="px-5 pb-4 flex flex-col gap-3">
                                    {/* 生圖模型 */}
                                    {(() => {
                                        const MODEL_OPTIONS_DETAILS = [
                                            ...GEMINI_IMAGE_MODEL_OPTIONS.map(g => ({ id: `gemini:${g.model}`, label: g.label, badge: g.badge, needsAtlas: false, geminiModel: g.model as string | undefined, hint: g.hint })),
                                            { id: 'gpt-image-2', label: 'GPT Image 2', badge: 'Atlas Cloud', needsAtlas: true } as { id: string; label: string; badge: string; needsAtlas: boolean; geminiModel?: string; hint?: string },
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
                                        // Gemini 各型號都是 generationModel 'gemini'，型號本身存在 imageModel
                                        const effectiveId = (generationModel || 'gemini') === 'gemini'
                                            ? `gemini:${imageModel || DEFAULT_GEMINI_IMAGE_MODEL}`
                                            : generationModel;
                                        const selectModel = (opt: typeof MODEL_OPTIONS_DETAILS[number]) => {
                                            if (opt.geminiModel) {
                                                onSetGenerationModel?.('gemini');
                                                onSetImageModel?.(opt.geminiModel);
                                                return;
                                            }
                                            onSetGenerationModel?.(opt.id);
                                        };
                                        const selectedModelOpt = MODEL_OPTIONS_DETAILS.find(opt => opt.id === effectiveId) || MODEL_OPTIONS_DETAILS[0];
                                        return (
                                            <div className="flex flex-col gap-1.5">
                                                <label className="text-[11px] font-medium text-gray-500">生圖模型</label>
                                                <div className="relative" ref={modelDropdownRef}>
                                                    <button
                                                        type="button"
                                                        onClick={() => setModelDropdownOpen(v => !v)}
                                                        className={`w-full flex items-center justify-between px-3 py-2 bg-[#f8fafc] border ${modelDropdownOpen ? 'border-purple-300 ring-2 ring-purple-100' : 'border-gray-200'} rounded-lg text-[13px] text-gray-700 cursor-pointer hover:bg-[#f1f5f9] transition-all`}
                                                    >
                                                        <span className="font-medium text-gray-700 truncate text-left mr-2">{selectedModelOpt.label}</span>
                                                        <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                                                            <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${selectedModelOpt.needsAtlas ? 'bg-indigo-50 text-indigo-600' : 'bg-purple-50 text-purple-600'}`}>
                                                                {selectedModelOpt.badge}
                                                            </span>
                                                            <Icon name="expand_more" size={16} style={{ color: '#94a3b8', transition: 'transform 0.15s', transform: modelDropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)' }} />
                                                        </div>
                                                    </button>

                                                    {modelDropdownOpen && (
                                                        <div
                                                            className="absolute top-full left-0 right-0 mt-1 bg-white border border-black/10 rounded-xl shadow-lg py-1 z-[300] max-h-64 overflow-y-auto"
                                                            onWheel={e => e.stopPropagation()}
                                                        >
                                                            {MODEL_OPTIONS_DETAILS.map(opt => {
                                                                const isDisabled = opt.needsAtlas && !hasAtlasKey;
                                                                const isSelected = opt.id === effectiveId;
                                                                return (
                                                                    <button
                                                                        key={opt.id}
                                                                        type="button"
                                                                        disabled={isDisabled}
                                                                        aria-pressed={isSelected}
                                                                        title={opt.hint ? `${opt.label}：${opt.hint}` : opt.label}
                                                                        onClick={() => {
                                                                            selectModel(opt);
                                                                            setModelDropdownOpen(false);
                                                                        }}
                                                                        className={`w-full flex items-center justify-between pl-3 pr-2 py-2 text-left text-sm transition-colors ${isSelected ? 'bg-[#F5F5F7]' : 'hover:bg-[#F5F5F7]'} ${isDisabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'} gap-1.5`}
                                                                    >
                                                                        <span className={`min-w-0 flex-1 text-[13px] truncate ${isSelected ? 'text-[#5B5BF6] font-medium' : 'text-[#1D1D1F]'}`}>
                                                                            {opt.label}
                                                                        </span>
                                                                        <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                                                                            <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${opt.needsAtlas ? 'bg-indigo-50 text-indigo-600' : 'bg-purple-50 text-purple-600'}`}>
                                                                                {opt.badge}
                                                                            </span>
                                                                        </div>
                                                                    </button>
                                                                );
                                                            })}
                                                        </div>
                                                    )}
                                                </div>
                                                {!hasAtlasKey && (
                                                    <p className="text-[10px] text-gray-400">輸入 Atlas Cloud Key 後可使用 GPT Image 2 / 即夢模型</p>
                                                )}
                                            </div>
                                        );
                                    })()}

                                    {/* 文字理解模型：看圖分析、提示詞優化、OCR、拆圖層辨識等都用這個 */}
                                    {(() => {
                                        const current = textModel || DEFAULT_GEMINI_TEXT_MODEL;
                                        const currentOpt = GEMINI_TEXT_MODEL_OPTIONS.find(o => o.model === current) || GEMINI_TEXT_MODEL_OPTIONS[0];
                                        return (
                                            <div className="flex flex-col gap-1.5">
                                                <label className="text-[11px] font-medium text-gray-500" title="看圖分析、提示詞優化、OCR、魔法拆圖層的物件辨識、語意編輯等都用這個模型">文字理解模型</label>
                                                <div className="grid grid-cols-3 gap-1 p-0.5 bg-[#f1f5f9] rounded-lg">
                                                    {GEMINI_TEXT_MODEL_OPTIONS.map(opt => {
                                                        const isSelected = opt.model === current;
                                                        return (
                                                            <button
                                                                key={opt.model}
                                                                type="button"
                                                                aria-pressed={isSelected}
                                                                title={`${opt.label}：${opt.hint}`}
                                                                onClick={() => onSetTextModel?.(opt.model)}
                                                                className={`flex flex-col items-center py-1.5 rounded-md transition-all ${isSelected ? 'bg-white shadow-sm text-[#5B5BF6]' : 'text-gray-500 hover:text-gray-800'}`}
                                                            >
                                                                <span className="text-[11px] font-bold">{opt.badge}</span>
                                                                <span className="text-[9px] opacity-70">{opt.short}</span>
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                                <p className="text-[10px] text-gray-400 leading-snug">{currentOpt.hint}</p>
                                            </div>
                                        );
                                    })()}


                                    <div className="flex flex-col gap-1.5">
                                        <label className="text-[11px] font-medium text-gray-500">參考風格</label>
                                        <div className="relative">
                                            <select
                                                value={imageStyle}
                                                onChange={(e) => onSetImageStyle(e.target.value)}
                                                className="w-full bg-[#f8fafc] border border-gray-200 rounded-lg px-3 py-2 text-[13px] text-gray-700 cursor-pointer appearance-none hover:bg-[#f1f5f9] focus:outline-none focus:border-purple-300 focus:ring-2 focus:ring-purple-100 transition-colors"
                                            >
                                                <option value="Default">無</option>
                                                {(() => {
                                                  const CATS = [
                                                    { label: '繪畫與插畫',     ids: ['Minimalist','Watercolor','Oil Painting','Sketch','Impressionism','Chinese Ink Wash','Concept Watercolor','Transparent Wash','Fine Pencil Tech','Storybook Pencil','Industrial Marker'] },
                                                    { label: '動漫與漫畫',     ids: ['Comic Book','Japanese Anime','Manga Ink','Chibi','Webtoon','Mecha','Retro Cel Anime','Radiant Shinkai','Soft KyoAni','City Pop Graphic','Copic Manga'] },
                                                    { label: '攝影與底片',     ids: ['Noir','Sepia Old','Lomo','Cinematic HDR'] },
                                                    { label: '數位與現代藝術', ids: ['Cyberpunk','Pop Art','Neon','Pixel Art','Glassmorphism','Glitch Effect','Vaporwave','Flat Design'] },
                                                    { label: '特殊材質與色彩', ids: ['Matte Pastel','Gothic','Grunge','Japanese Ukiyo-e','Duotone','Paper Cutout','Vivid High','Muted Earth','Blueprint','Risograph'] },
                                                    { label: '次文化少女暗黑', ids: ['Coquette','Jelly Candy','Y2K McBling','Decora Pop','Vamp Romantic','Weirdcore','Analog Horror','Pastel Goth','Whimsigothic','Alien Core','Fairy Grunge','Glacier Blue','Naïve Art','Fractured Glass'] },
                                                    { label: '新世代潮流',     ids: ['Neubrutalism','Claymorphism','Acid Graphics','Xerox Lo-Fi','Frutiger Aero','Groovy Retro','Spatial UI','Fish-eye Lens','Woodcut Print','Thermal Heat','Neo-Bauhaus','Sticker Collage','Biophilic','Maximalism'] },
                                                    { label: '節慶限定',       ids: ['Lunar New Year','Japanese Matsuri','Sakura Ohanami','Mid-Autumn Moon','Cozy Christmas','Spooky Halloween','Valentine Romance','Japanese Shogatsu','Easter Pastel','Retro Ghost Fest'] },
                                                    { label: '歷史與宗教',     ids: ['Showa Retro','Byzantine Mosaic','Soviet Constructivism','Taisho Roman','Sacred Stained Glass','Imperial Propaganda'] },
                                                    { label: '稀有與新趨勢',   ids: ['Glass Block','Brute Force','Bronze Age','Obsidian Black','Prompt Playground','Cyber Hacker','Reality Warp','Trinket Curation','Aerochrome','Modern Kintsugi','Solarpunk','Lunarpunk','Cassette Futurism','Gorpcore Topo','Dark Academia','Rococo Opulence','Explorecore','Subspace Wireframe','Botanical Plate','Acid Fade'] },
                                                    { label: '經典數位相機與CCD', ids: ['Canon IXUS CCD','Canon A620 CCD','Nikon S200 CCD','Leica CCD','CCD Negative Film','DV Camcorder','Polaroid Instant Film','Fujifilm Superia','Kodak Portra 400','135mm Analog Film'] },
                                                    { label: '光學硬體與AI氛圍', ids: ['Fuji Direct Flash','Telephoto Compression','DSLR 50mm','Commercial Portrait','DJI Pocket Vlog','Golden Hour Backlight','Blue Hour Twilight','Japanese Airy High Key','Ocean Cool Tone','German Lens Muted Green','Ricoh GR Street','Ricoh Positive Film','Fujifilm X-T','Hasselblad Medium Format','Olympus Zuiko Blue','Fujifilm FinePix Retro','Canon High End Compact','Apple iPhone XS HDR','Polaroid Digital Print','Olympus XZ1 CCD','Fujifilm Panorama','Olympus Film SLR'] },
                                                  ];
                                                  const byId = Object.fromEntries(stylePresets.map(s => [s.id, s]));
                                                  return CATS.map(cat => (
                                                    <optgroup key={cat.label} label={cat.label}>
                                                      {cat.ids.map(id => {
                                                        const s = byId[id];
                                                        return s ? <option key={s.id} value={s.label}>{s.name}</option> : null;
                                                      })}
                                                    </optgroup>
                                                  ));
                                                })()}
                                            </select>
                                            <div className="absolute inset-y-0 right-0 flex items-center px-2 pointer-events-none text-gray-400">
                                                <Icon name="expand_more" size={16} />
                                            </div>
                                        </div>
                                    </div>

                                    {/* ── 輸出比例（統一自訂下拉，SVG icon，往下展開） ── */}
                                    {(() => {
                                        const isAtlas = generationModel && generationModel !== 'gemini';

                                        // SVG 矩形 icon：固定 20×14 viewport，比例縮放到框內
                                        const RatioSVG = ({ ratio, selected }: { ratio: string; selected: boolean }) => {
                                            const color = selected ? '#5B5BF6' : '#86868B';
                                            if (!ratio.includes(':')) {
                                                // 原圖比例：四角括號，裁切框風格
                                                return (
                                                    <svg width="20" height="14" viewBox="0 0 20 14" className="flex-shrink-0">
                                                        <path d="M3 5.5 L3 2.5 L6 2.5" fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                                        <path d="M14 2.5 L17 2.5 L17 5.5" fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                                        <path d="M3 8.5 L3 11.5 L6 11.5" fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                                        <path d="M14 11.5 L17 11.5 L17 8.5" fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                                    </svg>
                                                );
                                            }
                                            const [rw, rh] = ratio.split(':').map(Number);
                                            const maxW = 18, maxH = 12;
                                            let iw: number, ih: number;
                                            if (rw / rh > maxW / maxH) { iw = maxW; ih = Math.max(3, Math.round(maxW * rh / rw)); }
                                            else { ih = maxH; iw = Math.max(3, Math.round(maxH * rw / rh)); }
                                            const x = (20 - iw) / 2, y = (14 - ih) / 2;
                                            return (
                                                <svg width="20" height="14" viewBox="0 0 20 14" className="flex-shrink-0">
                                                    <rect x={x + 0.5} y={y + 0.5} width={iw - 1} height={ih - 1} fill="none" stroke={color} strokeWidth="1.5" rx="0.5"/>
                                                </svg>
                                            );
                                        };

                                        // 估算 Gemini 像素（較長邊 = base）
                                        const geminiDims = (ratio: string) => {
                                            if (ratio === 'Original') return '依原圖';
                                            const base = imageSize === '4K' ? 4096 : imageSize === '2K' ? 2048 : 1024;
                                            const [rw, rh] = ratio.split(':').map(Number);
                                            const w = rw >= rh ? base : Math.round(base * rw / rh);
                                            const h = rh > rw ? base : Math.round(base * rh / rw);
                                            return `${w}×${h}`;
                                        };

                                        // 目前選項的顯示文字
                                        let triggerRatio = imageAspectRatio;
                                        let triggerDims = '';
                                        if (isAtlas) {
                                            if (imageAspectRatio === 'Original') {
                                                triggerRatio = '原圖比例';
                                                triggerDims = '依原圖';
                                            } else {
                                                const sizes = getModelSizes(generationModel as any);
                                                const cur = sizes.find(s => s.ratio === imageAspectRatio) ?? sizes[0];
                                                const px = imageSize === '4K' ? cur.w4k : cur.w2k;
                                                const [pw, ph] = px.includes('x') ? px.split('x') : px.split('*');
                                                triggerRatio = cur.ratio;
                                                triggerDims = `${pw}×${ph}`;
                                            }
                                        } else {
                                            triggerDims = geminiDims(imageAspectRatio);
                                        }

                                        return (
                                            <div className="flex flex-col gap-1.5">
                                                <label className="text-[11px] font-medium text-gray-500">輸出比例</label>
                                                <div className="relative" ref={ratioRef}>
                                                    {/* 觸發按鈕 ── 跟其他 select 同樣樣式 */}
                                                    <button
                                                        onClick={() => setRatioOpen(v => !v)}
                                                        className={`w-full flex items-center gap-2 px-3 py-2 bg-[#f8fafc] border ${ratioOpen ? 'border-purple-300 ring-2 ring-purple-100' : 'border-gray-200'} rounded-lg text-[13px] text-gray-700 cursor-pointer hover:bg-[#f1f5f9] transition-all`}
                                                    >
                                                        <RatioSVG ratio={triggerRatio} selected={true} />
                                                        <span className="font-medium text-gray-700">{triggerRatio}</span>
                                                        <span className="text-[#86868B] text-[11px] font-medium">{triggerDims}</span>
                                                        <Icon name="expand_more" size={16} className="ml-auto flex-shrink-0" style={{ color: '#94a3b8', transition: 'transform 0.15s', transform: ratioOpen ? 'rotate(180deg)' : 'rotate(0deg)' }} />
                                                    </button>

                                                    {/* 下拉列表 — 往下展開，阻止滾輪冒泡到畫布 */}
                                                    {ratioOpen && (
                                                        <div
                                                            className="absolute top-full left-0 right-0 mt-1 bg-white border border-black/10 rounded-xl shadow-lg py-1 z-[300] max-h-64 overflow-y-auto"
                                                            onWheel={e => e.stopPropagation()}
                                                        >
                                                            {isAtlas ? (
                                                                <>
                                                                    {/* 原圖比例 */}
                                                                    {(() => {
                                                                        const isSel = imageAspectRatio === 'Original';
                                                                        return (
                                                                            <button
                                                                                onClick={() => { onSetImageAspectRatio('Original'); setRatioOpen(false); }}
                                                                                className={`w-full flex items-center gap-2.5 px-3 py-1.5 text-sm transition-colors ${isSel ? 'bg-[#F5F5F7]' : 'hover:bg-[#F5F5F7]'}`}>
                                                                                <RatioSVG ratio="Original" selected={isSel} />
                                                                                <span className={`${isSel ? 'text-[#5B5BF6] font-medium' : 'text-[#1D1D1F]'}`}>原圖比例</span>
                                                                                <span className="ml-auto text-[#86868B] text-xs">依原圖</span>
                                                                                {isSel && <Icon name="check" size={14} className="flex-shrink-0" style={{ color: '#5B5BF6' }} />}
                                                                            </button>
                                                                        );
                                                                    })()}
                                                                    {(['2K', '4K'] as const).map(tier => {
                                                                        const sizes = getModelSizes(generationModel as any);
                                                                        const displayTier = atlasModelSupportsTransparency(generationModel) ? (tier === '4K' ? '大尺寸（最高 3840px）' : '標準尺寸（約 2K）') : tier === '4K' && generationModel === 'seedream-v5-pro' ? '3K' : tier;
                                                                        return (
                                                                            <div key={tier}>
                                                                                <div className="px-3 pt-2 pb-0.5 text-[10px] font-bold text-[#86868B] tracking-widest uppercase">{displayTier}</div>
                                                                                {sizes.filter(s => tier === '2K' || s.w4k !== s.w2k).map(s => {
                                                                                    const px = tier === '4K' ? s.w4k : s.w2k;
                                                                                    const [pw, ph] = px.includes('x') ? px.split('x') : px.split('*');
                                                                                    const isSel = imageAspectRatio === s.ratio && (imageSize === '4K' ? '4K' : '2K') === tier;
                                                                                    return (
                                                                                        <button key={s.ratio + tier}
                                                                                            onClick={() => { onSetImageAspectRatio(s.ratio); onSetImageSize(tier); setRatioOpen(false); }}
                                                                                            className={`w-full flex items-center gap-2.5 px-3 py-1.5 text-sm transition-colors ${isSel ? 'bg-[#F5F5F7]' : 'hover:bg-[#F5F5F7]'}`}>
                                                                                            <RatioSVG ratio={s.ratio} selected={isSel} />
                                                                                            <span className={`font-medium w-9 ${isSel ? 'text-[#5B5BF6]' : 'text-[#1D1D1F]'}`}>{s.ratio}</span>
                                                                                            <span className="ml-auto text-[#86868B] text-xs tabular-nums">{pw}×{ph}</span>
                                                                                            {isSel && <Icon name="check" size={14} className="flex-shrink-0" style={{ color: '#5B5BF6' }} />}
                                                                                        </button>
                                                                                    );
                                                                                })}
                                                                            </div>
                                                                        );
                                                                    })}
                                                                </>
                                                            ) : (
                                                                ASPECT_RATIOS.map(r => {
                                                                    const isSel = imageAspectRatio === r.value;
                                                                    return (
                                                                        <button key={r.value}
                                                                            onClick={() => { onSetImageAspectRatio(r.value); setRatioOpen(false); }}
                                                                            className={`w-full flex items-center gap-2.5 px-3 py-1.5 text-sm transition-colors ${isSel ? 'bg-[#F5F5F7]' : 'hover:bg-[#F5F5F7]'}`}>
                                                                            <RatioSVG ratio={r.value} selected={isSel} />
                                                                            <span className={`${isSel ? 'text-[#5B5BF6] font-medium' : 'text-[#1D1D1F]'}`}>{r.label}</span>
                                                                            <span className="ml-auto text-[#86868B] text-xs tabular-nums">{geminiDims(r.value)}</span>
                                                                            {isSel && <Icon name="check" size={14} className="flex-shrink-0" style={{ color: '#5B5BF6' }} />}
                                                                        </button>
                                                                    );
                                                                })
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })()}

                                    {atlasModelSupportsTransparency(generationModel) && (
                                        <div className="flex flex-col gap-1.5">
                                            <label htmlFor="gpt-image-quality" className="text-[11px] font-medium text-gray-500">圖片品質</label>
                                            <select id="gpt-image-quality" value={gptQuality}
                                                onChange={e => onSetGptQuality(e.target.value as GptImageQuality)}
                                                className="w-full min-w-0 max-w-full rounded-lg border border-gray-200 bg-[#f8fafc] px-3 py-2 text-[13px] text-gray-700">
                                                {GPT_IMAGE_QUALITIES.map(q => <option key={q} value={q}>{({ low: 'Low · 快速草稿', medium: 'Medium · 標準', high: 'High · 精細', xhigh: 'XHigh · 更精細', max: 'Max · 最高品質' })[q]}</option>)}
                                            </select>
                                            <p className="text-[10px] text-gray-400">品質與像素尺寸分開設定；較高品質可能增加耗時與費用。尺寸請在「輸出比例」選擇。</p>
                                            {imageSize === '4K' && <p className="text-[10px] text-amber-600">超過 2560×1440 的解析度屬實驗性支援；實際像素依比例顯示。</p>}
                                        </div>
                                    )}

                                    {atlasModelSupportsGpt26Features(generationModel) && (
                                        <div className="flex flex-col gap-1.5">
                                            <label className="text-[11px] font-medium text-gray-500">輸出格式</label>
                                            <div className="flex bg-[#f1f5f9] p-1 rounded-lg gap-1">
                                                {([['png', '圖片'], ['gif', 'GIF 動圖']] as Array<[GptOutputFormat, string]>).map(([format, label]) => (
                                                    <button
                                                        key={format}
                                                        type="button"
                                                        onClick={() => onSetGptAdvanced({ ...gptAdvanced, outputFormat: format })}
                                                        className={`flex-1 rounded-md py-1.5 text-[12px] font-medium transition-colors ${gptAdvanced.outputFormat === format ? 'bg-white text-gray-800 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                                                    >
                                                        {label}
                                                    </button>
                                                ))}
                                            </div>
                                            {gptAdvanced.outputFormat === 'gif' && (
                                                <>
                                                    <div className="grid grid-cols-2 gap-2">
                                                        <label className="flex flex-col gap-1 text-[10px] text-gray-500">
                                                            影格數（2–64）
                                                            <input type="number" min={2} max={64} value={gptAdvanced.gifFrameCount}
                                                                onChange={e => onSetGptAdvanced({ ...gptAdvanced, gifFrameCount: Math.max(2, Math.min(64, Math.round(Number(e.target.value) || 9))) })}
                                                                className="w-full min-w-0 rounded-lg border border-gray-200 bg-[#f8fafc] px-2 py-1.5 text-[13px] text-gray-700" />
                                                        </label>
                                                        <label className="flex flex-col gap-1 text-[10px] text-gray-500">
                                                            每格毫秒（20–2000）
                                                            <input type="number" min={20} max={2000} step={10} value={gptAdvanced.gifFrameDurationMs}
                                                                onChange={e => onSetGptAdvanced({ ...gptAdvanced, gifFrameDurationMs: Math.max(20, Math.min(2000, Math.round(Number(e.target.value) || 200))) })}
                                                                className="w-full min-w-0 rounded-lg border border-gray-200 bg-[#f8fafc] px-2 py-1.5 text-[13px] text-gray-700" />
                                                        </label>
                                                    </div>
                                                    <p className="text-[10px] text-gray-400">在提示詞描述主體、動作與如何循環。選取圖片再生成＝把那張圖做成動圖。約 {((gptAdvanced.gifFrameCount * gptAdvanced.gifFrameDurationMs) / 1000).toFixed(1)} 秒一輪；GIF 不支援透明背景，單格尺寸較小（9 格以內約 512–960px，更多格由模型自動決定）。右鍵「下載圖片」可存成 .gif。</p>
                                                </>
                                            )}
                                            <label htmlFor="gpt-image-complexity" className="mt-1 text-[11px] font-medium text-gray-500">構圖規劃（Complexity）</label>
                                            <select id="gpt-image-complexity" value={gptAdvanced.complexity}
                                                onChange={e => onSetGptAdvanced({ ...gptAdvanced, complexity: e.target.value as GptComplexity })}
                                                className="w-full min-w-0 max-w-full rounded-lg border border-gray-200 bg-[#f8fafc] px-3 py-2 text-[13px] text-gray-700">
                                                <option value="auto">自動（模型預設＝高）</option>
                                                <option value="low">低 · 最快，適合小改動</option>
                                                <option value="medium">中 · 平衡</option>
                                                <option value="high">高 · 密集文字與複雜版面</option>
                                            </select>
                                            <p className="text-[10px] text-gray-400">模型下筆前「想多久」，與品質（細節精細度）是兩件事，不另外計費。換背景、換 Logo 這類單點修改用低；海報、多元素、文字多的版面用中或高。</p>
                                        </div>
                                    )}

                                    {/* 輸出解析度（Gemini 才顯示，Atlas 已整合進比例下拉） */}
                                    {(generationModel === 'gemini' || !generationModel) && <div className="flex flex-col gap-1.5">
                                        <label className="text-[11px] font-medium text-gray-500">輸出解析度</label>
                                        <div className="flex bg-[#f1f5f9] p-1 rounded-lg gap-1">
                                            {(['1K', '2K', '4K'] as const).map(size => (
                                                <button
                                                    key={size}
                                                    onClick={() => onSetImageSize(size)}
                                                    className={`flex-1 py-1.5 rounded-md text-[12px] font-medium transition-all ${
                                                        imageSize === size
                                                            ? 'bg-[#1e293b] text-white shadow-sm'
                                                            : 'text-gray-500 hover:text-gray-700'
                                                    }`}
                                                >
                                                    {size}
                                                </button>
                                            ))}
                                        </div>
                                        {imageSize !== '1K' && (
                                            <p className="text-[10px] text-gray-400">
                                                {imageSize === '2K' ? '較高畫質，費用約 1.7x' : '最高畫質，費用約 2.5x'}
                                            </p>
                                        )}
                                    </div>}

                                    {/* 便利貼專屬的進階生圖選項（生成後去背、自訂風格種子） */}
                                    {!hasImageOrDrawingOrShape && hasNote && (
                                        <div className="flex flex-col gap-2 border-t border-gray-100 pt-3">
                                            <div className="flex items-center justify-between">
                                                <div>
                                                    <div className="text-[11px] font-medium text-gray-600">透明背景</div>
                                                    <div className="mt-0.5 text-[10px] text-gray-400">{atlasModelSupportsTransparency(generationModel || '') ? '直接生成原生透明 PNG' : '生成完成後自動去背'}</div>
                                                </div>
                                                <button
                                                    type="button"
                                                    role="switch"
                                                    aria-checked={preserveTransparency}
                                                    className={`h-6 w-11 rounded-full p-1 transition-colors ${preserveTransparency ? 'bg-[#34C759]' : 'bg-[#E5E5EA]'}`}
                                                    onClick={() => onSetPreserveTransparency(!preserveTransparency)}
                                                >
                                                    <span className={`block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${preserveTransparency ? 'translate-x-5' : 'translate-x-0'}`} />
                                                </button>
                                            </div>

                                            <div className="flex flex-col gap-1.5">
                                                <div className="flex items-center justify-between">
                                                    <span className="text-[11px] font-medium text-gray-500">自訂風格種子 (Seed)</span>
                                                    <div
                                                        className={`w-11 h-6 rounded-full p-1 cursor-pointer transition-colors ${useCustomSeed ? 'bg-[#34C759]' : 'bg-[#E5E5EA]'}`}
                                                        onClick={() => onSetUseCustomSeed?.(!useCustomSeed)}
                                                    >
                                                        <div className={`w-4 h-4 bg-white rounded-full shadow-sm transition-transform ${useCustomSeed ? 'translate-x-5' : 'translate-x-0'}`} />
                                                    </div>
                                                </div>
                                                {useCustomSeed && (
                                                    <div className="bg-white border border-gray-200/80 rounded-xl p-2 flex items-center gap-2 mt-0.5 animate-fade-in-down">
                                                        <input
                                                            type="number"
                                                            placeholder="請輸入種子碼 (例如 123456)"
                                                            value={customSeedValue}
                                                            onChange={(e) => {
                                                                const v = e.target.value;
                                                                onSetCustomSeedValue?.(v === '' ? '' : Math.max(0, parseInt(v, 10)));
                                                            }}
                                                            className="flex-1 bg-white border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs font-medium text-gray-800 focus:outline-none focus:border-purple-400 font-mono"
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => onSetCustomSeedValue?.(Math.floor(Math.random() * 2147483647))}
                                                            className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-500 text-[11px] font-bold transition-all active:scale-95"
                                                            title="生成隨機 Seed"
                                                        >
                                                            🎲 隨機
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {selectedElementIds.length === 1 && elements.find(el => el.id === selectedElementIds[0])?.type === 'image' && (
                                <>
                                    <div className="h-px bg-[#f1f5f9] mx-5 my-1" />

                                    {/* 圖片工具 */}
                                    <div
                                        className="flex justify-between items-center px-5 py-3 cursor-pointer hover:bg-gray-50/80"
                                        onClick={() => setShowTools(!showTools)}
                                    >
                                        <span className="text-[12px] font-bold text-gray-900">圖片工具</span>
                                        <Icon name="expand_more" size={14} style={{ color: '#94a3b8', transform: showTools ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }} />
                                    </div>
                                    {showTools && (
                                        <div className="px-5 pb-4 flex flex-col gap-3">
                                            {/* 頁籤切換：去背 vs. 畫質放大 */}
                                            <div className="grid grid-cols-2 gap-1 p-1 bg-[#f1f5f9] rounded-xl">
                                                <button
                                                    onClick={() => setImageToolsTab('removeBg')}
                                                    className={`py-1.5 text-[12px] font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                                                        imageToolsTab === 'removeBg'
                                                            ? 'bg-white shadow-sm text-gray-900'
                                                            : 'text-gray-500 hover:text-gray-800'
                                                    }`}
                                                >
                                                    <Icon name="content_cut" size={14} />
                                                    去背
                                                </button>
                                                <button
                                                    onClick={() => setImageToolsTab('upscale')}
                                                    className={`py-1.5 text-[12px] font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                                                        imageToolsTab === 'upscale'
                                                            ? 'bg-white shadow-sm text-gray-900'
                                                            : 'text-gray-500 hover:text-gray-800'
                                                    }`}
                                                >
                                                    <Icon name="open_in_full" size={14} />
                                                    畫質放大
                                                </button>
                                            </div>

                                            {/* ── 分頁 1：去背功能 ── */}
                                            {imageToolsTab === 'removeBg' && (
                                                <div className="flex flex-col gap-2.5 animate-fade-in">
                                                    {/* 智慧去背（Gemini AI） */}
                                                    <button
                                                        onClick={() => onRemoveBackground('enhanced')}
                                                        className="w-full py-2.5 bg-[#1e293b] text-white rounded-xl text-[13px] font-medium hover:bg-[#0f172a] transition-all flex items-center justify-between px-3.5 shadow-sm active:scale-98"
                                                    >
                                                        <div className="flex items-center gap-2">
                                                            <Icon name="content_cut" size={17} />
                                                            <span>智慧去背</span>
                                                        </div>
                                                        <span className="text-[10px] bg-indigo-500/25 text-indigo-200 px-2 py-0.5 rounded-md font-normal">
                                                            Gemini AI
                                                        </span>
                                                    </button>

                                                    {/* BiRefNet 快速去背 (Fal.ai / SOTA) */}
                                                    {hasFalKey && onBiRefNetRemoveBackground && (() => {
                                                        const birefnetOptions = [
                                                            { key: 'General Use (Light)',    label: '輕量',    desc: 'Logo / 標準字 / 純色背景' },
                                                            { key: 'General Use (Heavy)',    label: '重量級',  desc: '產品 / 光滑物件 / 漸層背景' },
                                                            { key: 'Portrait',               label: '人像',    desc: '人物 / 臉部 / 髮型優化' },
                                                            { key: 'Matting',                label: '髮絲',    desc: '毛髮 / 婚紗 / 玻璃透明物' },
                                                            { key: 'General Use (Light 2K)', label: '輕量 2K', desc: '高解析度大圖（輕量版）' },
                                                            { key: 'General Use (Dynamic)',  label: '動態',    desc: '自動解析度 / 尺寸不固定' },
                                                        ] as { key: string; label: string; desc: string }[];
                                                        const currentOpt = birefnetOptions.find(o => o.key === birefnetModel) ?? birefnetOptions[0];
                                                        return (
                                                            <div className="relative w-full">
                                                                <div className="flex w-full rounded-xl overflow-hidden border border-gray-200 bg-[#f8fafc]">
                                                                    <button
                                                                        onClick={() => onBiRefNetRemoveBackground(birefnetModel)}
                                                                        className="flex-1 flex items-center justify-start px-3.5 gap-2 bg-white text-gray-800 py-2.5 text-[13px] font-medium hover:bg-gray-50 transition-colors"
                                                                    >
                                                                        <Icon name="content_cut" size={17} style={{ color: '#f97316' }} />
                                                                        <span>BiRefNet 快速去背</span>
                                                                    </button>
                                                                    <div className="w-px bg-gray-200 my-0"/>
                                                                    <button
                                                                        onClick={() => setBirefnetOpen(v => !v)}
                                                                        className="flex items-center gap-1 px-3 bg-[#f8fafc] text-gray-600 hover:bg-gray-100 transition-colors"
                                                                        aria-label="選擇去背模式"
                                                                    >
                                                                        <span className="text-[12px] font-medium whitespace-nowrap">{currentOpt.label}</span>
                                                                        <Icon name="expand_more" size={10} />
                                                                    </button>
                                                                </div>
                                                                {birefnetOpen && (
                                                                    <>
                                                                        <div className="fixed inset-0 z-40" onClick={() => setBirefnetOpen(false)}/>
                                                                        <div className="absolute top-full mt-2 right-0 bg-white rounded-2xl shadow-[0_8px_24px_rgba(0,0,0,0.12)] border border-gray-100 overflow-hidden z-50 min-w-[160px]">
                                                                            {birefnetOptions.map(opt => (
                                                                                <button
                                                                                    key={opt.key}
                                                                                    onClick={() => { setBirefnetModel(opt.key); setBirefnetOpen(false); }}
                                                                                    className={`w-full flex items-center justify-between px-4 py-2.5 text-left hover:bg-orange-50 transition-colors ${birefnetModel === opt.key ? 'bg-orange-50' : ''}`}
                                                                                >
                                                                                    <div>
                                                                                        <div className="text-xs font-semibold text-[#1D1D1F]">{opt.label}</div>
                                                                                        <div className="text-[10px] text-[#86868B]">{opt.desc}</div>
                                                                                    </div>
                                                                                    {birefnetModel === opt.key && (
                                                                                        <Icon name="check" size={12} style={{ color: '#F97316' }} />
                                                                                    )}
                                                                                </button>
                                                                            ))}
                                                                        </div>
                                                                    </>
                                                                )}
                                                            </div>
                                                        );
                                                    })()}

                                                    {/* 本機 AI 去背 (ISNet ONNX) */}
                                                    {onLocalRemoveBackground && (
                                                        <button
                                                            onClick={onLocalRemoveBackground}
                                                            className="w-full py-2.5 bg-white border border-gray-200 text-gray-800 rounded-xl text-[13px] font-medium hover:bg-gray-50 transition-all flex items-center justify-between px-3.5 shadow-2xs active:scale-98"
                                                        >
                                                            <div className="flex items-center gap-2">
                                                                <Icon name="content_cut" size={17} style={{ color: '#8b5cf6' }} />
                                                                <span>本機 AI 去背 (ISNet)</span>
                                                            </div>
                                                            <span className="text-[10px] bg-purple-50 text-purple-600 px-2 py-0.5 rounded-md border border-purple-100 font-normal">
                                                                ⚡ 免額度
                                                            </span>
                                                        </button>
                                                    )}
                                                </div>
                                            )}

                                            {/* ── 分頁 2：畫質放大功能 ── */}
                                            {imageToolsTab === 'upscale' && (
                                                <div className="flex flex-col gap-2.5 animate-fade-in">
                                                    {/* 統一倍率選擇列 */}
                                                    <div className="flex items-center justify-between bg-gray-50/80 border border-gray-200/80 rounded-xl px-3 py-1.5">
                                                        <span className="text-[12px] font-semibold text-gray-700">放大倍率</span>
                                                        <div className="flex bg-white p-0.5 rounded-lg border border-gray-200/80 shadow-2xs w-24">
                                                            <button
                                                                onClick={() => setUpscaleFactor(2)}
                                                                className={`flex-1 py-1 text-[11px] font-bold rounded-md transition-all ${upscaleFactor === 2 ? 'bg-[#1e293b] text-white shadow-xs' : 'text-gray-500 hover:text-gray-800'}`}
                                                            >2x</button>
                                                            <button
                                                                onClick={() => setUpscaleFactor(4)}
                                                                className={`flex-1 py-1 text-[11px] font-bold rounded-md transition-all ${upscaleFactor === 4 ? 'bg-[#1e293b] text-white shadow-xs' : 'text-gray-500 hover:text-gray-800'}`}
                                                            >4x</button>
                                                        </div>
                                                    </div>

                                                    {/* 雲端 AI 智能放大 */}
                                                    <button
                                                        onClick={() => onUpscale(upscaleFactor)}
                                                        className="w-full py-2.5 bg-white border border-gray-200 hover:bg-gray-50 text-gray-800 text-[13px] font-medium rounded-xl transition-all flex items-center justify-between px-3.5 shadow-2xs active:scale-98"
                                                    >
                                                        <div className="flex items-center gap-2">
                                                            <Icon name="open_in_full" size={17} style={{ color: '#3b82f6' }} />
                                                            <span>雲端智能放大 ({upscaleFactor}x)</span>
                                                        </div>
                                                        <span className="text-[10px] bg-blue-50 text-blue-600 px-2 py-0.5 rounded-md font-normal">
                                                            AI 重繪增強
                                                        </span>
                                                    </button>

                                                    {/* Nano Banana 3 原生放大：不重畫內容，只補細節 */}
                                                    <button
                                                        onClick={() => onUpscale(upscaleFactor, { native: true })}
                                                        title="Nano Banana 3 原生放大：保留原圖內容與構圖，只提升解析度與細節；原圖約 2K 以上可輸出 8K（需付費 Gemini Key）"
                                                        className="w-full py-2.5 bg-white border border-gray-200 hover:bg-gray-50 text-gray-800 text-[13px] font-medium rounded-xl transition-all flex items-center justify-between px-3.5 shadow-2xs active:scale-98"
                                                    >
                                                        <div className="flex items-center gap-2">
                                                            <Icon name="hd" size={17} style={{ color: '#7c3aed' }} />
                                                            <span>Nano Banana 3 原生放大 ({upscaleFactor}x)</span>
                                                        </div>
                                                        <span className="text-[10px] bg-violet-50 text-violet-600 px-2 py-0.5 rounded-md font-normal">
                                                            不重畫・最高 8K
                                                        </span>
                                                    </button>

                                                    {/* 本機高清放大（ONNX Real-ESRGAN） */}
                                                    {onLocalUpscale && (() => {
                                                        const upscaleOptions = [
                                                            { key: 'upscale_photo', label: '相片/插畫', desc: '真實照片 / 人像 / 插畫 / 平面風' },
                                                            { key: 'upscale_anime', label: '動漫',     desc: '動漫 / 賽璐璐 / 線稿' },
                                                        ] as { key: 'upscale_photo' | 'upscale_anime' | 'upscale_art'; label: string; desc: string }[];
                                                        const currentUp = upscaleOptions.find(o => o.key === upscaleModel) ?? upscaleOptions[0];
                                                        return (
                                                            <div className="relative w-full flex flex-col gap-1">
                                                                <div className="flex w-full rounded-xl overflow-hidden border border-gray-200 bg-[#f8fafc]">
                                                                    <button
                                                                        onClick={() => onLocalUpscale(upscaleModel, upscaleFactor)}
                                                                        className="flex-1 flex items-center justify-start px-3.5 gap-2 bg-white text-gray-800 py-2.5 text-[13px] font-medium hover:bg-gray-50 transition-colors"
                                                                    >
                                                                        <Icon name="open_in_full" size={17} style={{ color: '#8b5cf6' }} />
                                                                        <span>本機高清放大 ({upscaleFactor}x)</span>
                                                                    </button>
                                                                    <div className="w-px bg-gray-200 my-0"/>
                                                                    <button
                                                                        onClick={() => setUpscaleOpen(v => !v)}
                                                                        className="flex items-center gap-1 px-3 bg-[#f8fafc] text-gray-600 hover:bg-gray-100 transition-colors"
                                                                        aria-label="選擇放大模型"
                                                                    >
                                                                        <span className="text-[12px] font-medium whitespace-nowrap">{currentUp.label}</span>
                                                                        <Icon name="expand_more" size={10} />
                                                                    </button>
                                                                </div>
                                                                {upscaleOpen && (
                                                                    <>
                                                                        <div className="fixed inset-0 z-40" onClick={() => setUpscaleOpen(false)}/>
                                                                        <div className="absolute top-full mt-2 right-0 bg-white rounded-2xl shadow-[0_8px_24px_rgba(0,0,0,0.12)] border border-gray-100 overflow-hidden z-50 min-w-[160px]">
                                                                            {upscaleOptions.map(opt => (
                                                                                <button
                                                                                    key={opt.key}
                                                                                    onClick={() => { setUpscaleModel(opt.key); setUpscaleOpen(false); }}
                                                                                    className={`w-full flex items-center justify-between px-4 py-2.5 text-left hover:bg-indigo-50 transition-colors ${upscaleModel === opt.key ? 'bg-indigo-50' : ''}`}
                                                                                >
                                                                                    <div>
                                                                                        <div className="text-xs font-semibold text-[#1D1D1F]">{opt.label}</div>
                                                                                        <div className="text-[10px] text-[#86868B]">{opt.desc}</div>
                                                                                    </div>
                                                                                    {upscaleModel === opt.key && (
                                                                                        <Icon name="check" size={12} style={{ color: '#6366f1' }} />
                                                                                    )}
                                                                                </button>
                                                                            ))}
                                                                        </div>
                                                                    </>
                                                                )}
                                                                <p className="mt-1 text-[10px] text-gray-400 leading-snug px-0.5">
                                                                    純像素放大・結構不變・免 API 額度。首次需於功能助手下載模型。
                                                                </p>
                                                            </div>
                                                        );
                                                    })()}
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* 進階設定 */}
                                    <div className="border-t border-gray-100">
                                      <div
                                        className="flex justify-between items-center px-5 py-3 cursor-pointer hover:bg-gray-50/80"
                                        onClick={() => setShowAdvanced(!showAdvanced)}
                                      >
                                        <span className="text-[12px] font-bold text-gray-900">進階設定</span>
                                        <Icon name="expand_more" size={14} style={{ color: '#94a3b8', transform: showAdvanced ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }} />
                                      </div>
                                      {showAdvanced && (
                                        <div className="px-5 pb-4 flex flex-col gap-3">
                                          {/* 保留透明背景 */}
                                          {(hasImageOrDrawingOrShape || hasNote) && (
                                              <div className="flex items-center justify-between">
                                                  <span className="text-[11px] font-medium text-gray-500">{atlasModelSupportsTransparency(generationModel || '') ? '保留透明背景（原生透明 PNG）' : '透明背景（生成後自動去背）'}</span>
                                                  <div
                                                      className={`w-11 h-6 rounded-full p-1 cursor-pointer transition-colors ${preserveTransparency ? 'bg-[#34C759]' : 'bg-[#E5E5EA]'}`}
                                                      onClick={() => onSetPreserveTransparency(!preserveTransparency)}
                                                  >
                                                      <div className={`w-4 h-4 bg-white rounded-full shadow-sm transition-transform ${preserveTransparency ? 'translate-x-5' : 'translate-x-0'}`} />
                                                  </div>
                                              </div>
                                          )}

                                          {/* 自訂風格種子 (Seed) - 如果是單純便利貼，已移至生成設定，這裡隱藏 */}
                                          {(!hasNote || hasImageOrDrawingOrShape) && (
                                              <div className="flex flex-col gap-1.5">
                                                  <div className="flex items-center justify-between">
                                                      <span className="text-[11px] font-medium text-gray-500">自訂風格種子 (Seed)</span>
                                                      <div
                                                          className={`w-11 h-6 rounded-full p-1 cursor-pointer transition-colors ${useCustomSeed ? 'bg-[#34C759]' : 'bg-[#E5E5EA]'}`}
                                                          onClick={() => onSetUseCustomSeed?.(!useCustomSeed)}
                                                      >
                                                          <div className={`w-4 h-4 bg-white rounded-full shadow-sm transition-transform ${useCustomSeed ? 'translate-x-5' : 'translate-x-0'}`} />
                                                      </div>
                                                  </div>
                                                  {useCustomSeed && (
                                                      <div className="bg-white border border-gray-200/80 rounded-xl p-2 flex items-center gap-2 mt-0.5 animate-fade-in-down">
                                                          <input
                                                              type="number"
                                                              placeholder="請輸入種子碼 (例如 123456)"
                                                              value={customSeedValue}
                                                              onChange={(e) => {
                                                                  const v = e.target.value;
                                                                  onSetCustomSeedValue?.(v === '' ? '' : Math.max(0, parseInt(v, 10)));
                                                              }}
                                                              className="flex-1 bg-white border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs font-medium text-gray-800 focus:outline-none focus:border-purple-400 font-mono"
                                                          />
                                                          <button
                                                              type="button"
                                                              onClick={() => onSetCustomSeedValue?.(Math.floor(Math.random() * 2147483647))}
                                                              className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-500 text-[11px] font-bold transition-all active:scale-95"
                                                              title="生成隨機 Seed"
                                                          >
                                                              🎲 隨機
                                                          </button>
                                                      </div>
                                                  )}
                                              </div>
                                          )}
                                        </div>
                                      )}
                                    </div>

                                    {/* 外觀區塊 - 灰底背景區隔 */}
                                    <div className="border-t border-gray-100">
                                      <div
                                        className="flex justify-between items-center px-5 py-3 cursor-pointer hover:bg-gray-50/80"
                                        onClick={() => setShowAppearance(!showAppearance)}
                                      >
                                        <span className="text-[12px] font-bold text-gray-900">外觀</span>
                                        <Icon name="expand_more" size={14} style={{ color: '#94a3b8', transform: showAppearance ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }} />
                                      </div>
                                      {showAppearance && (
                                        <div className="px-5 pb-4">
                                          <AppearancePanel
                                              element={elements.find(el => el.id === selectedElementIds[0])!}
                                              onUpdate={(updates) => {
                                                  const el = elements.find(e => e.id === selectedElementIds[0]);
                                                  if (el) onUpdateElement({ ...el, ...updates });
                                              }}
                                          />
                                        </div>
                                      )}
                                    </div>

                                    {/* 視角控制器 */}
                                    <div className="border-t border-gray-100">
                                    <div
                                        className="flex justify-between items-center px-5 py-3 cursor-pointer hover:bg-gray-50/80"
                                        onClick={() => setShowCamera(!showCamera)}
                                    >
                                        <span className="text-[12px] font-bold text-gray-900">視角控制器</span>
                                        <Icon name="expand_more" size={14} style={{ color: '#94a3b8', transform: showCamera ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }} />
                                    </div>
                                    {showCamera && (
                                        <div className="px-5 pb-5 flex flex-col gap-3">
                                            <div className="grid grid-cols-3 gap-[6px]">
                                                {CAMERA_ANGLES.map(angle => (
                                                <button
                                                    key={angle.id}
                                                    onClick={() => onCameraAngle(angle.prompt)}
                                                    title={angle.label}
                                                    className="h-9 flex items-center justify-center rounded-lg border border-[#e2e8f0] text-[#64748b] transition-all hover:bg-[#e2e8f0] hover:text-[#334155] active:bg-[#f1f5f9]"
                                                    style={{ background: '#f8fafc' }}
                                                >
                                                    {angle.icon}
                                                </button>
                                                ))}
                                            </div>
                                            <p className="text-center text-[10px] text-gray-400">點擊調整 AI 生成視角</p>
                                        </div>
                                    )}
                                    </div>{/* border-t wrapper close */}
                                </>
                            )}
                        </div>
                    )}
                </div>
              ) : (
                <div 
                    className="floating-menu bg-white/90 backdrop-blur-xl rounded-full shadow-[0_8px_24px_rgba(0,0,0,0.12)] border border-white/50 p-1.5 flex items-center gap-1 min-w-0 animate-fade-in-up"
                    style={{
                        cursor: isDraggingMenu ? 'grabbing' : 'grab'
                    }}
                    onMouseDown={handleMenuMouseDown}
                >
                     {elements.filter(el => selectedElementIds.includes(el.id)).some(el => ['image', 'drawing', 'shape', 'text', 'note'].includes(el.type)) && (
                         <button 
                            // 生成只接受滑鼠／觸控的點擊：按鈕點過後會留著鍵盤焦點，之後每按一次 Enter 或空白鍵
                            // 瀏覽器都會再「點」它一次（e.detail === 0）。中文輸入法用 Enter 確認選字時會連續誤觸生成。
                            onClick={(e) => { e.currentTarget.blur(); if (e.detail === 0) return; onGenerate(elements.filter(el => selectedElementIds.includes(el.id)), readSavedGenCount(), preserveTransparency); }}
                            className="w-10 h-10 flex items-center justify-center rounded-full bg-gradient-to-tr from-[#AF52DE] to-[#5856D6] text-white shadow-md hover:scale-105 active:scale-95 transition-all"
                            title={`一鍵生成圖片（${readSavedGenCount()} 張）`}
                         >
                             <SelectionMenuIcons.MagicFilled />
                         </button>
                     )}
                     
                     <div className="w-px h-5 bg-black/10 mx-1" />

                     <button 
                        onClick={() => setIsMenuExpanded(true)}
                        className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-black/5 text-[#1D1D1F] transition-all active:scale-95"
                        title="更多設定"
                     >
                         <SelectionMenuIcons.Settings />
                     </button>
                </div>
              )}
          </div>
      )}
    </div>
  );
});
