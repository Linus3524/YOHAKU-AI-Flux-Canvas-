
export interface Point {
  x: number;
  y: number;
}

import type { NodeGraphData } from './components/NodeWorkflow/types';

export type ElementType = 'note' | 'image' | 'arrow' | 'drawing' | 'frame' | 'text' | 'shape' | 'artboard' | 'node_group';

interface BaseElement {
  id: string;
  position: Point;
  width: number;
  height: number;
  rotation: number; // in degrees
  zIndex: number;
  isVisible: boolean;
  isLocked: boolean;
  name: string;
  groupId: string | null;
  opacity?: number;
  blendMode?: BlendMode; // ✅ 新增
}

export interface NoteElement extends BaseElement {
  type: 'note';
  content: string;
  /** 設計大師在這張便利貼上的設定（分頁、模型、各技能選項、上次提案），跟畫布一起保存 */
  designMaster?: Record<string, any>;
  color: string;
  textAlign?: 'left' | 'center' | 'right';
  /**
   * auto-height：輸入時依內容增高、結束編輯時收合。
   * fixed：維持使用者手動設定的尺寸。舊便利貼缺少此欄位時視為 auto-height。
   */
  sizeMode?: 'auto-height' | 'fixed';
  referenceImages?: (string | null)[];  // 最多 8 張參考圖，null = 空槽
  /** 舊便利貼沒有此欄位時視為自由融合，確保舊檔相容。 */
  referenceMode?: NoteReferenceMode;
  /** 每個參考圖插槽可指定 1～2 個用途；自由融合模式下保留但不套用。 */
  referenceRoles?: (NoteReferenceRole[] | null)[];
  /** 指定用途模式的主要參考圖插槽索引。 */
  referencePrimaryIndex?: number;
}

export type NoteReferenceMode = 'blend' | 'directed';
export type NoteReferenceRole = 'subject' | 'outfit' | 'pose' | 'style' | 'background' | 'lighting';

export interface ImageElement extends BaseElement {
  type: 'image';
  src: string;
  fade?: SimpleFadeOptions;
  shadowEnabled?: boolean;
  shadowColor?: string;
  shadowBlur?: number;
  shadowOffsetX?: number;
  shadowOffsetY?: number;
  flipX?: boolean;
  flipY?: boolean;
  metadata?: {
    seed?: number;
    model?: string;
    prompt?: string;
  };
  /** 魔法分層產出的圖層：記下來源與規劃，之後可以只重做這一層。 */
  magicLayer?: {
    sourceId: string;
    model: string;
    highPrecisionEdge?: boolean;
    preservePosition?: boolean;
    isBackground?: boolean;
    /** 前景層：本層的規劃（一筆）；背景層：所有前景規劃（補背景要知道移除哪些物件）。 */
    items: import('./utils/gptLayerSplit').MagicLayerPlanItem[];
    /** 放上畫布當下的寬度與中心（相對原圖 0~1），重做時用來維持使用者之後的縮放與位移。 */
    placedWidth?: number;
    centerRX?: number;
    centerRY?: number;
  };
  /** 語意編輯器的編輯紀錄（隨圖片一起存入 JSON/檔案，換電腦也能繼續編輯） */
  semanticState?: {
    compositeBase64: string;
    backgroundBase64: string;
    layers: import('./types').SmartLayer[];
    originalLayers: import('./types').SmartLayer[];
    versions: import('./types').EditorVersion[];
  };
}

export type ArrowHeadType = 'none' | 'triangle' | 'arrow' | 'circle';

export interface ArrowElement extends BaseElement {
  type: 'arrow';
  start: Point;
  end: Point;
  color: string;
  strokeWidth: number;
  strokeStyle: 'solid' | 'dashed' | 'dotted';
  startArrowhead: ArrowHeadType;
  endArrowhead: ArrowHeadType;
}

export interface DrawingElement extends BaseElement {
  type: 'drawing';
  src: string; // base64 data URL
}

export interface FrameElement extends BaseElement {
  type: 'frame';
  aspectRatioLabel: string; // e.g., "16:9"
  aspectRatioValue: number; // e.g., 1.777
}

export interface TextElement extends BaseElement {
  type: 'text';
  text: string;
  /** 設計大師設定（同 NoteElement.designMaster） */
  designMaster?: Record<string, any>;
  fontFamily: string;
  fontSize: number;
  color: string;
  align: 'left' | 'center' | 'right';
  letterSpacing: number; // in em
  lineHeight: number;
  isBold: boolean;
  isItalic: boolean;
  isUnderline: boolean;
  
  // New Styling Properties
  strokeColor?: string;
  strokeWidth?: number; // 0-100
  backgroundColor?: string;
  shadowColor?: string;
  shadowBlur?: number;
  shadowAngle?: number;
  shadowDistance?: number;
  shadowOpacity?: number;
  glowColor?: string;
  glowBlur?: number;
  glowOpacity?: number;
  
  // Vertical Text Support
  writingMode?: 'horizontal' | 'vertical';
  
  // Curved Text Support
  curveStrength?: number; // -100 to 100
  isWidthLocked?: boolean;
  isHeightLocked?: boolean;
}

/**
 * 文字樣式（格式）快照的欄位清單 —— 複製／貼上樣式的單一真實來源。
 * 只含「外觀」，不含文字內容與版面狀態（位置、尺寸、isWidthLocked 等），
 * 這樣貼上樣式時文字框會由既有的自動重排 effect 依新字體/字級重新量測。
 */
export const TEXT_STYLE_KEYS = [
  'fontFamily', 'fontSize', 'color', 'align', 'letterSpacing', 'lineHeight',
  'isBold', 'isItalic', 'isUnderline',
  'strokeColor', 'strokeWidth', 'backgroundColor',
  'shadowColor', 'shadowBlur', 'shadowAngle', 'shadowDistance', 'shadowOpacity',
  'glowColor', 'glowBlur', 'glowOpacity',
  'writingMode', 'curveStrength',
] as const satisfies readonly (keyof TextElement)[];

/** 可複製／貼上的文字樣式快照。 */
export type TextStyleSnapshot = Partial<Pick<TextElement, typeof TEXT_STYLE_KEYS[number]>>;

export type ShapeType = 'rectangle' | 'circle' | 'triangle' | 'pentagon' | 'hexagon' | 'star' | 'heart' | 'rounded_rect'
    | 'diamond' | 'octagon' | 'cloud' | 'cross' | 'trapezoid' | 'parallelogram'
    | 'arrow_right' | 'arrow_left' | 'arrow_up' | 'arrow_down';

export interface ShapeElement extends BaseElement {
  type: 'shape';
  shapeType: ShapeType;
  fillColor: string; // hex or 'transparent'
  strokeColor: string; // hex
  strokeWidth: number;
  strokeStyle: 'solid' | 'dashed' | 'dotted';
}

// ── 工作區域元素（獨立型別，不影響現有 FrameElement）──
export interface ArtboardElement extends BaseElement {
  type: 'artboard';
  artboardName: string;        // 顯示在左上角的名稱，例如「IG 貼文 1」
  backgroundColor: string;     // 預設 '#ffffff'
  showBorder: boolean;         // 是否顯示外框線，預設 true
  presetName?: string;         // 記錄使用的預設尺寸名稱，例如 'IG Post'
}

export interface NodeGroupElement extends BaseElement {
  type: 'node_group';
  graph: NodeGraphData;
  outputSrc?: string;
  seedElementId?: string;
  sourceType: 'image' | 'note';
  src?: string;       // 原始圖片的 base64 / URL
  content?: string;   // 原始便利貼的文字
  color?: string;     // 原始便利貼的顏色
  nodeResults?: Record<string, string>;
  nodeBatchResults?: Record<string, string[]>;
  nodeStatus?: Record<string, string>;
}

export type CanvasElement = NoteElement | ImageElement | ArrowElement | DrawingElement | FrameElement | TextElement | ShapeElement | ArtboardElement | NodeGroupElement;

export interface ContextMenuData {
    x: number;
    y: number;
    worldPoint: Point;
    elementId: string | null;
}

export interface OutpaintingState {
  element: ImageElement;
  frame: {
    position: Point;
    width: number;
    height: number;
  };
}

export type FadeDirection = 'top' | 'bottom' | 'left' | 'right' | 'radial' | 'none';

export interface SimpleFadeOptions {
  direction: FadeDirection;
  intensity: number; // 0-100，控制漸層範圍
}

// ✅ 新增
export type BlendMode =
  | 'normal' | 'multiply' | 'color-burn'
  | 'screen' | 'color-dodge'
  | 'overlay' | 'soft-light' | 'hard-light'
  | 'difference' | 'hue' | 'luminosity';

// ── Semantic Editor（語意分層編輯器）──────────────────────────────────────────

export type SmartLayerCategory = 'SUBJECT' | 'PRODUCT' | 'TEXT' | 'OBJECTS' | 'DECOR' | 'BACKGROUND';

export interface SmartLayerBBox {
  /** 0–1，相對於原圖寬高 */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SmartLayerVersion {
  id: string;
  timestamp: number;
  prompt: string;
  base64: string;
}

export interface SmartLayer {
  id: string;
  name: string;
  category: SmartLayerCategory;
  /** 目前顯示的透明 PNG base64（trimTransparentPixels 後，已去透明邊） */
  base64: string;
  /** 第一次提取的原始版本（復原用） */
  originalBase64: string;
  /** 使用者可編輯的描述（Gemini 自動產生，也可手動改） */
  prompt: string;
  /** 上次 Apply 後的 prompt（用來判斷是否有未套用的修改） */
  appliedPrompt: string;

  /**
   * Gemini 偵測框（0–1，相對原圖）—— UI 用途：BBox 選取框、hover 區域、Prompt 框定位
   * 注意：這是 AI 估計值，邊界偏大，不能用於合成定位
   */
  bbox: SmartLayerBBox;

  /**
   * trimTransparentPixels 後的精確像素位置（0–1，相對原圖）—— 合成定位唯一依據
   * 對應 LayerResult.cropRatioX/Y/W/H
   * background 層：{ x:0, y:0, w:1, h:1 }
   */
  cropRatio: SmartLayerBBox;

  /** trimmed PNG 的真實像素尺寸（用於計算正確縮放比例，避免變形） */
  pixelWidth?: number;
  pixelHeight?: number;

  /** OCR 出的原始文字內容（僅 TEXT 類圖層有值；文字編輯模式用） */
  text?: string;
  /** 由「文字編輯」模式的逐塊文字偵測產生（與物件分析的 TEXT 層區分） */
  fromTextScan?: boolean;

  /** 使用者上傳的參考圖（壓縮後 base64，傳給 Atlas inpaint） */
  referenceImage?: string;
  /** 歷次重生成的快照（最新在最後） */
  history: SmartLayerVersion[];
  isVisible: boolean;
  isLocked: boolean;
  /** 圖層排序（數字越大越上層） */
  zIndex: number;
}

export type SemanticEditorStatus =
  | 'idle'
  | 'analyzing'    // Gemini 分析中
  | 'segmenting'   // SAM2 去背中
  | 'regenerating' // 單層重繪中
  | 'compositing'  // 重新合成中
  | 'exporting';

/** 一個編輯版本（每次 Apply 產生新版本） */
export interface EditorVersion {
  id: string;
  timestamp: number;
  /** 這個版本修改了哪個圖層（顯示用） */
  changedLayerName: string;
  /** 使用的 prompt */
  prompt: string;
  /** 這個版本的完整合成圖 */
  compositeBase64: string;
  /** 這個版本的底圖（去掉物件後的背景，用於圖層疊加） */
  backgroundBase64: string;
  /** 這個版本的所有圖層 */
  layers: SmartLayer[];
}

export interface SemanticEditorState {
  /** 最原始上傳的圖片（不可修改，用於 baseline） */
  originalBase64: string;
  /** 目前顯示的合成圖 */
  compositeBase64: string;
  /** 目前版本的底圖（圖層疊加用的背景） */
  backgroundBase64: string;
  /** LaMa 生成的純背景（移除所有前景物件後），undefined = LaMa 尚未執行 */
  lamaBackgroundBase64?: string;
  layers: SmartLayer[];
  /** 「原始版本」的圖層快照 — 切回原始分頁時還原用（含手動新增的圖層） */
  originalLayers: SmartLayer[];
  selectedLayerId: string | null;
  status: SemanticEditorStatus;
  statusMessage: string;
  /** 版本歷史（v0 = 原始，最後一個 = 最新） */
  versions: EditorVersion[];
  /** 目前顯示的版本 index（-1 = 原始） */
  activeVersionIndex: number;
}
