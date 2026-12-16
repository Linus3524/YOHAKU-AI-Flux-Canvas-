/**
 * @project     YOHAKU (Infinite Canvas Design Tool)
 * @author      LINUS Nice Day Japan (CHANG CHIN WEI)
 * @copyright   Copyright © 2026 LINUS Nice Day Japan (CHANG CHIN WEI). All Rights Reserved.
 *
 * @credits     Based on the open-source foundational framework "Nano Banana"
 * by @prompt_case, used under MIT License.
 *
 * This file contains proprietary enhancements and logic specific to YOHAKU.
 */

import { rasterizeToPng, specialImageFormat } from './utils/imageFormat';
import React, { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { InfiniteCanvas, CanvasApi } from './components/InfiniteCanvas';
import { ContextMenu } from './components/ContextMenu';
import { resizeNoteToContent } from './utils/noteSizing';
import { StylePasteModal } from './components/StylePasteModal';
import { DesignMasterPanel, type DesignMasterPersistState } from './components/DesignMasterPanel';
import { DrawingModal } from './components/DrawingModal';
import { ImageEditModal } from './components/ImageEditModal';
import { CrossPlatformModal } from './components/CrossPlatformModal';
import { BrandKitModal } from './components/BrandKitModal';
import { ProductMarketingModal } from './components/ProductMarketingModal';
import { MagicLayerModal } from './components/MagicLayerModal';
import { ImageDownloadModal } from './components/ImageDownloadModal';
import { ApiKeyModal } from './components/ApiKeyModal';
import { StyleLibraryPanel } from './components/StyleLibraryPanel';
import { GeneratedResultsModal, formatResultMeta, type ResultMeta } from './components/GeneratedResultsModal';
import { ClearStorageConfirmModal, GenerationIntentModal, ImageDropOverlay, SaveConfirmModal } from './components/AppModals';
import { AppTopStatusBar } from './components/AppTopStatusBar';
import { ImageResizeModal } from './components/ImageResizeModal';
import { DraggableToolbar } from './components/DraggableToolbar';
import { LayerPanel } from './components/LayerPanel';
import { TextPropertyPanel } from './components/TextPropertyPanel';
import { ShapePropertyPanel } from './components/ShapePropertyPanel'; 
import { ArrowPropertyPanel } from './components/ArrowPropertyPanel';
import { FloatingAssistant } from './components/FloatingAssistant'; 
import { VALID_GEMINI_IMAGE_MODELS, DEFAULT_GEMINI_IMAGE_MODEL, GEMINI_IMAGE_MODEL } from './ai/geminiImageModels';
import { LUMA_PLATE_ZH, LUMA_PLATE_EN, aspectForTypography, compileProposalJobs, compileRefineJobs, persistableTypography, type TypographyConfig, type TypographyJob } from './skills/typography/compiler';
import { classicStyles, compileClassicJobs, isClassicBoard } from './skills/typography/classic';
import { analyzeReferenceLettering } from './skills/typography/refAnalysis';
import { applyProposal, planProposal } from './skills/typography/proposal';
import { loadTypographyLibrary } from './skills/typography/library';
import { atlasModelNativeAlpha } from './utils/atlasImage';
import type { TypographyResultAction } from './components/TypographyResultPicker';
import { lumaKeyToTransparent } from './utils/lumaKey';
import { getActiveGeminiTextModel, geminiTextModelLabel, TEXT_MODEL_FALLBACK_EVENT, TEXT_MODEL_STORAGE_KEY } from './ai/geminiTextModels';
import { ArtboardPanel, downloadArtboard, downloadMultipleArtboards, exportArtboardsAsPDF, exportArtboardAsImage, dataUrlBytes } from './features/artboard';
import type { ArtboardExportSettings } from './features/artboard';
import { useCanvas } from './hooks/useCanvas';
import { useAI } from './hooks/useAI';
import { useEditorTargets } from './hooks/useEditorTargets';
import { useFilePersistence } from './hooks/useFilePersistence';
import { useAppAiActions } from './hooks/useAppAiActions';
import { STYLE_PRESETS, COLORS, isCJK, wrapTextCanvas, loadImage, createShapeDataUrl, restoreOriginalAlpha, getClosestAspectRatio, measureTextVisualBounds, hasTransparency } from './utils/helpers';
import { atlasModelSupportsTransparency, downloadImageAsBase64, callAtlasImg2Img } from './utils/atlasImage';
import { cacheImage, getCachedImage, deleteCachedImage } from './utils/imageCache';
import { SVGExportModal } from './components/SVGExportModal';
import { SemanticEditorView } from './components/SemanticEditor';
import { NodeWorkflowOverlay } from './components/NodeWorkflow/NodeWorkflowOverlay';
import { useNodeGraphStore } from './store/nodeGraphStore';
import { detectBackgroundColor, repairStickerTransparency, flattenBackgroundToColor } from './utils/imageProcessing';
import type {
    DrawingElement, ImageElement, TextElement, ShapeElement, Point, ShapeType, ArrowElement, FrameElement, NoteElement, CanvasElement, ArtboardElement, NodeGroupElement, TextStyleSnapshot
} from './types';
import { TEXT_STYLE_KEYS } from './types';
import type { NodeGraphData } from './components/NodeWorkflow/types';
import { analyzeMagicLayerPlan, describeMagicLayerRegion, type MagicLayerModel, type MagicLayerOptions } from './utils/gptLayerSplit';
import { GoogleGenAI, Modality, GenerateContentResponse } from "@google/genai";

// 畫布物件複製時寫入系統剪貼簿的標記：
// 自訂型別供本站辨識，SENTINEL 是 text/plain 後備（部分瀏覽器不保留自訂型別）
const CANVAS_CLIPBOARD_TYPE = 'application/x-yohaku-canvas';
const CANVAS_CLIPBOARD_SENTINEL = '【YOHAKU 畫布物件】';

/** 生成結果視窗下載時的副檔名（GIF／SVG 保留原格式）。 */
const downloadExtForSrc = (src: string) => {
  const format = specialImageFormat(src);
  return format === 'gif' ? '.gif' : format === 'svg' ? '.svg' : '.png';
};

const App: React.FC = () => {
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  
  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  }, []);

  // --- Image Model Selection ---
  // localStorage 可能殘留改名前的舊模型 ID（如 *-image-preview），與 Lite/Flash/Pro 三顆按鈕
  // 的現行 ID 都對不上 → 造成「三顆都沒選中」。讀取時驗證，非法值一律落回 Flash 預設。
  const [imageModel, setImageModel] = useState<string>(() => {
    const saved = localStorage.getItem('yohaku_image_model');
    return saved && VALID_GEMINI_IMAGE_MODELS.includes(saved) ? saved : DEFAULT_GEMINI_IMAGE_MODEL;
  });
  const handleSetImageModel = (model: string) => {
    localStorage.setItem('yohaku_image_model', model);
    setImageModel(model);
  };

  // --- Text (understanding) Model Selection ---
  const [textModel, setTextModel] = useState<string>(() => getActiveGeminiTextModel());
  const handleSetTextModel = (model: string) => {
    localStorage.setItem(TEXT_MODEL_STORAGE_KEY, model);
    setTextModel(model);
  };
  // 選用的 Flash／Pro 不能用（Key 權限、付費層）時，geminiClient 已自動改用 Flash-Lite → 這裡提示一次
  useEffect(() => {
    let notified = false;
    const onFallback = (e: Event) => {
      if (notified) return;
      notified = true;
      const from = (e as CustomEvent).detail?.from as string | undefined;
      showToast(`${from ? geminiTextModelLabel(from) : '所選文字模型'} 目前無法使用（可能需要付費 Key），已改用 Flash-Lite 完成`);
      setTimeout(() => { notified = false; }, 60_000);
    };
    window.addEventListener(TEXT_MODEL_FALLBACK_EVENT, onFallback);
    return () => window.removeEventListener(TEXT_MODEL_FALLBACK_EVENT, onFallback);
  }, [showToast]);

  // --- Artboard Panel persistent tracking ---
  const [lastSelectedArtboardId, setLastSelectedArtboardId] = useState<string | null>(null);

  // --- Atlas Cloud Key ---
  const [atlasApiKey, setAtlasApiKey] = useState<string | null>(
    () => localStorage.getItem('yohaku_atlas_key')
  );
  const handleSaveAtlasKey = (key: string) => {
    localStorage.setItem('yohaku_atlas_key', key);
    setAtlasApiKey(key);
  };

  // --- fal.ai Key ---
  const [falApiKey, setFalApiKey] = useState<string | null>(
    () => localStorage.getItem('yohaku_fal_key')
  );
  const handleSaveFalKey = (key: string) => {
    localStorage.setItem('yohaku_fal_key', key);
    setFalApiKey(key);
  };

  // --- Generation Model (Gemini / GPT Image 2 / Seedream) ---
  const [generationModel, setGenerationModel] = useState<string>(
    () => localStorage.getItem('yohaku_gen_model') || 'gemini'
  );
  const handleSetGenerationModel = (model: string) => {
    localStorage.setItem('yohaku_gen_model', model);
    setGenerationModel(model);
  };

  // --- API Key Management ---
  const [userApiKey, setUserApiKey] = useState<string | null>(() => localStorage.getItem('yohaku_api_key'));
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showSVGExportModal, setShowSVGExportModal] = useState(false);
  const [showStoragePopover, setShowStoragePopover] = useState(false);

  // The 'effectiveApiKey' holds the string value (strictly local storage for BYOK).
  const effectiveApiKey = userApiKey;
  
  // 'isKeyValid' tracks the logic state. 
  const [isKeyValid, setIsKeyValid] = useState(!!effectiveApiKey);

  const handleSaveManualKey = (key: string) => {
      localStorage.setItem('yohaku_api_key', key);
      setUserApiKey(key);
      setIsKeyValid(true); 
      setShowKeyModal(false);
      showToast("API Key 已儲存！開始創作吧 🎨");
  };

  const handleAuthError = useCallback((isValid: boolean) => {
      if (!isValid) {
          // Explicitly mark key as invalid to turn the light RED
          setIsKeyValid(false);
          setShowKeyModal(true);
      }
  }, []);

  // Effect: If user manually changes key, re-evaluate validity to true tentatively
  useEffect(() => {
      if (effectiveApiKey) {
          setIsKeyValid(true);
      } else {
          setIsKeyValid(false);
      }
  }, [userApiKey]);

  // 啟動時自動清除換模型後遺留的孤兒 ONNX 快取（舊版相片/動漫模型）
  useEffect(() => {
      import('./utils/onnxModelCache').then(m => m.cleanOrphanModelCaches());
  }, []);

  const {
      elements,
      setElements,
      selectedElementIds,
      setSelectedElementIds,
      undo,
      redo,
      canUndo,
      canRedo,
      canvasApiRef,
      zIndexCounter,
      croppingElementId,
      setCroppingElementId,
      activeShapeTool,
      setActiveShapeTool,
      creatingShapeId,
      setCreatingShapeId,
      shapeStartPointRef,
      getCenterOfViewport,
      addNote,
      addText,
      // addArrow is overridden below
      addDrawing,
      addImagesToCanvas,
      addFrame,
      addElement,
      addArtboard,
      handleSelectElement,
      handleMarqueeSelect,
      updateElements: originalUpdateElements, // Rename to use wrapper
      updateMultipleElements,
      beginTransform,
      endTransform,
      handleMergeLayers: originalMergeLayers,
      handleStartCrop,
      handleCancelCrop,
      handleApplyCrop,
      handleToggleVisibility,
      handleToggleLock,
      handleToggleGroupVisibility,
      handleToggleGroupLock,
      handleRename,
      handleResizeElement,
      handleLayerDragDrop,
      handleGroupLayerDragDrop,
      handleDeleteLayer,
      handleGroup,
      handleUngroup,
      copySelection,
      pasteSelection,
      duplicateSelection,
      duplicateInPlace,
      bringToFront,
      bringForward,
      sendBackward,
      sendToBack,
      alignElements,
      handleRasterizeText: originalRasterizeText,
      handleRasterizeShape,
      handleRasterizeArrow,
      handleExportCanvas: originalExportCanvas,
      handleImportCanvas: originalImportCanvas,
      handleSaveFile,
      handleSaveAsFile,
      handleOpenFile,
      handleNewCanvas,
      currentFileName,
      isFileSystemSupported,
      storageStatus,
      pauseAutoSave,
      resumeAutoSave,
      clearStorage,
      showImageSizes,
      toggleShowImageSizes,
      snapToObjects,
      toggleSnapToObjects,
      activeGuidelines,
  } = useCanvas(showToast);

  const {
    semanticEditorTarget,
    resizeImageTargetId,
    setResizeImageTargetId,
    savedSemanticStates,
    setSavedSemanticStates,
    semanticStateKey,
    syncSemanticStateToElement,
    handleOpenSemanticEditor,
    handleCloseSemanticEditor,
    designMasterTargetId,
    setDesignMasterTargetId,
    designMasterStates,
    setDesignMasterStates,
    handleOpenDesignMaster,
    crossPlatformTarget,
    setCrossPlatformTarget,
    handleOpenCrossPlatform,
    brandKitTarget,
    setBrandKitTarget,
    handleOpenBrandKit,
    productMarketingTarget,
    setProductMarketingTarget,
    handleOpenProductMarketing,
  } = useEditorTargets({
      elements,
      setElements,
  });

  const {
    saveConfirmOpen,
    setSaveConfirmOpen,
    handleSaveFileWithConfirm,
    handleSaveConfirmProceed,
    handleSaveConfirmDiscard,
  } = useFilePersistence({
      currentFileName,
      handleSaveFile,
      handleNewCanvas,
      showToast,
  });

  // Wrap handleDeleteLayer to also clean up IndexedDB cache
  const handleDeleteLayerWithCache = useCallback((id: string) => {
    const el = elements.find(e => e.id === id);
    if (el && el.type === 'image') deleteCachedImage(id);
    handleDeleteLayer(id);
  }, [elements, handleDeleteLayer]);

  const [generatingLabels, setGeneratingLabels] = useState<Record<string, string>>({});
  const [isDraggingOnCanvas, setIsDraggingOnCanvas] = useState(false);
  // --- AI State Hooks ---
  const {
      isGenerating,
      setIsGenerating,
      generatingElementIds,
      setGeneratingElementIds,
      genProgress,
      genOpType,
      generatedImages,
      setGeneratedImages,
      generatedImagesMetadata,
      pendingAutoDebg,
      setPendingAutoDebg,
      pendingStickerBorder,
      restoreTransparencyFn,
      outpaintingState,
      setOutpaintingState,
      copiedStyle,
      imageStyle,
      setImageStyle,
      imageAspectRatio,
      setImageAspectRatio,
      imageSize,
      setImageSize,
      gptQuality,
      setGptQuality,
      gptAdvanced,
      setGptAdvanced,
      preserveTransparency,
      setPreserveTransparency,
      useCustomSeed,
      setUseCustomSeed,
      customSeedValue,
      setCustomSeedValue,
      showStyleLibrary,
      setShowStyleLibrary,
      handleCopyStyle,
      handleApplyStyle,
      handlePasteStyle,
      handleCameraAngle,
      handleRemoveBackground,
      handleHarmonize,
      handleStartOutpainting,
      handleOutpaintingGenerate,
      handleAutoPromptGenerate,
      handleAIUpscale,
      handleLocalUpscale,
      handleLocalRemoveBackground,
      handleGenerate,
      generateImageJobs,
      handleCrossPlatformAdapt,
      handleLogoBrandKit,
      handleExtendBrandKit,
      handleProductMarketingSet,
      handleAskAI
  } = useAI({
      elements,
      setElements,
      selectedElementIds,
      showToast,
      setHasApiKey: handleAuthError,
      apiKey: effectiveApiKey,
      imageModel,
      atlasApiKey,
      generationModel,
      falApiKey,
      setGeneratingLabels,
      pauseAutoSave,
      resumeAutoSave,
  });

  const {
    handleBiRefNetRemoveBackground,
    handleMagicLayer,
    handleRedoMagicLayer,
    handleOCRConvert,
    handleSplitSticker,
    handleExtractPrompt,
    handleRasterizeTextOverride,
    handleMergeLayersOverride,
  } = useAppAiActions({
      elements,
      selectedElementIds,
      setElements,
      showToast,
      setShowKeyModal,
      setIsGenerating,
      setGeneratingElementIds,
      setGeneratingLabels,
      pauseAutoSave,
      resumeAutoSave,
      effectiveApiKey,
      atlasApiKey,
      falApiKey,
      imageModel,
      generationModel,
      zIndexCounter,
      originalMergeLayers,
  });

  // --- WRAPPED updateElements to Sync Outpainting Frame ---
  const updateElements = useCallback((updatedElement: CanvasElement, dragDelta?: Point) => {
      originalUpdateElements(updatedElement, dragDelta);

      // Sync outpainting frame position if the element being moved is the one being outpainted.
      // 用「新位置 − 上次同步位置」自算真正增量，避免依賴可能累計/失準的 dragDelta，
      // 否則拖曳時框會越跑越遠（圖片用絕對座標、框用 delta → 不同步）。
      if (outpaintingState && outpaintingState.element.id === updatedElement.id && dragDelta) {
          setOutpaintingState(prev => {
              if (!prev) return null;
              const realDelta = {
                  x: updatedElement.position.x - prev.element.position.x,
                  y: updatedElement.position.y - prev.element.position.y,
              };
              return {
                  ...prev,
                  element: updatedElement as ImageElement,
                  frame: {
                      ...prev.frame,
                      position: {
                          x: prev.frame.position.x + realDelta.x,
                          y: prev.frame.position.y + realDelta.y
                      }
                  }
              };
          });
      }
  }, [originalUpdateElements, outpaintingState, setOutpaintingState]);

  // --- 文字樣式（格式）複製／貼上 ---
  // 只搬外觀（字體/字級/粗細/顏色/描邊/陰影/發光/直書/彎曲…），不動文字內容與位置尺寸；
  // 貼上後由 TransformableElement 既有的自動重排 effect 依新樣式重新量測文字框。
  const [copiedTextStyle, setCopiedTextStyle] = useState<TextStyleSnapshot | null>(null);

  const handleCopyTextStyle = useCallback((elementId: string) => {
      const el = elements.find(e => e.id === elementId);
      if (!el || el.type !== 'text') return;
      const snapshot: TextStyleSnapshot = {};
      for (const key of TEXT_STYLE_KEYS) {
          const value = (el as TextElement)[key];
          if (value !== undefined) (snapshot as Record<string, unknown>)[key] = value;
      }
      setCopiedTextStyle(snapshot);
      showToast('已複製文字樣式 🎨');
  }, [elements, showToast]);

  const handlePasteTextStyle = useCallback((elementIds: string[]) => {
      if (!copiedTextStyle) return;
      const targets = elements.filter(e => elementIds.includes(e.id) && e.type === 'text' && !e.isLocked);
      if (targets.length === 0) {
          showToast('請選擇文字物件再貼上樣式');
          return;
      }
      // 貼上樣式會改變文字尺寸 → 解除寬高鎖定，讓文字框依新樣式自動重排
      updateMultipleElements(targets.map(el => ({
          ...el,
          ...copiedTextStyle,
          isWidthLocked: false,
          isHeightLocked: false,
      }) as CanvasElement));
      showToast(targets.length > 1 ? `已套用文字樣式到 ${targets.length} 個物件 ✨` : '已貼上文字樣式 ✨');
  }, [copiedTextStyle, elements, updateMultipleElements, showToast]);


  // --- OVERRIDE addArrow TO SUPPORT BOTH POINT AND CONFIG ---
  const addArrow = useCallback((arg?: Point | Partial<ArrowElement>) => {
      let position: Point | undefined;
      let config: Partial<ArrowElement> = {};

      if (arg && typeof (arg as any).x === 'number' && typeof (arg as any).y === 'number') {
          position = arg as Point;
      } else if (arg) {
          config = arg as Partial<ArrowElement>;
      }

      const start = position || getCenterOfViewport();
      const width = 150;
      const end = { x: start.x + width, y: start.y };
      const rotation = 0;
      const centerPosition = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };

      addElement({
          type: 'arrow',
          start,
          end,
          position: centerPosition,
          width,
          height: 30,
          rotation,
          color: '#1D1D1F',
          strokeWidth: 4,
          strokeStyle: 'solid',
          startArrowhead: 'none',
          endArrowhead: 'triangle',
          ...config 
      });
  }, [addElement, getCenterOfViewport]);

  // --- Callback for Floating Assistant Sticky Note Creation ---
  const handleAiCreateSticky = useCallback((text: string) => {
      const center = getCenterOfViewport();
      // Offset slightly so it doesn't appear exactly in center if there are other things
      const pos = { x: center.x + 60, y: center.y - 60 };
      
      addElement({
          type: 'note',
          position: pos,
          width: 300,
          height: 350,
          rotation: 0,
          content: text,
          color: 'bg-[#FFF3E0]', // Light orange/cream for AI suggestions
          textAlign: 'left'
      });
      showToast("已將 AI 建議建立為便利貼！📝");
  }, [addElement, getCenterOfViewport, showToast]);


  // --- 便利貼右鍵：AI 提示詞優化（取文字 → AI 擴寫 → 寫回） ---
  const handleOptimizeNotePrompt = useCallback(async (elementId: string) => {
      const element = elements.find(el => el.id === elementId);
      if (!element || (element.type !== 'note' && element.type !== 'text')) return;
      const current = element.type === 'note' ? (element as NoteElement).content : (element as TextElement).text;
      if (!current || !current.trim()) { showToast("便利貼是空的，請先輸入內容 ✏️"); return; }
      if (!effectiveApiKey) { setShowKeyModal(true); showToast("請先設定 API Key"); return; }

      setIsGenerating(true);
      setGeneratingElementIds([elementId]);
      showToast("✨ AI 提示詞優化中...");
      try {
          const optimized = await handleAskAI(current);
          if (optimized && optimized.trim()) {
              setElements(prev => prev.map(e => {
                  if (e.id !== elementId) return e;
                  if (e.type === 'note') return { ...e, content: optimized } as NoteElement;
                  if (e.type === 'text') return { ...e, text: optimized } as TextElement;
                  return e;
              }));
              showToast("✅ 提示詞已優化！");
          }
      } finally {
          setIsGenerating(false);
          setGeneratingElementIds([]);
      }
  }, [elements, effectiveApiKey, handleAskAI, setElements, showToast, setIsGenerating, setGeneratingElementIds]);


  const [resetView, setResetView] = useState<() => void>(() => () => {});
  const [contextMenu, setContextMenu] = useState<{ x: number, y: number, worldPoint: Point, elementId: string | null } | null>(null);
  const [magicLayerTargetId, setMagicLayerTargetId] = useState<string | null>(null);
  const attemptedImageCacheRestores = useRef(new Set<string>());
  const [stylePasteModal, setStylePasteModal] = useState<{ targetIds: string[] } | null>(null);
  const [editingDrawing, setEditingDrawing] = useState<DrawingElement | null>(null);
  const [editingImage, setEditingImage] = useState<ImageElement | null>(null);
  const [activeNodeGroupId, setActiveNodeGroupId] = useState<string | null>(null);
  const [interactionMode, setInteractionMode] = useState<'select' | 'hand'>('select');
  // 便利貼「點擊放置」模式：true = 等待使用者在畫布點一下決定位置
  // 點擊放置模式：按工具列「便利貼／文字」後，下一次點畫布就在該處建立
  const [placingKind, setPlacingKind] = useState<'note' | 'text' | null>(null);
  // 線條工具（直線／箭頭／雙向）：選取後在畫布上拖曳畫出，存的是箭頭樣式設定
  const [activeLineTool, setActiveLineTool] = useState<Partial<ArrowElement> | null>(null);
  // 右鍵「匯出工作區域…」→ 遞增，通知 ArtboardPanel 展開並捲到匯出設定
  const [artboardExportSignal, setArtboardExportSignal] = useState(0);
  // 最近一次滑鼠螢幕座標 —— 供「在游標位置貼上」使用
  const lastPointerScreenRef = useRef<Point | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);
  const lastImagePosition = useRef<Point | null>(null);
  const dragCounter = useRef(0);

  // ── 風格庫面板拖曳 ──────────────────────────────────────────────
  const [styleLibPos, setStyleLibPos] = useState({ x: 0, y: 0 });
  const [styleLibDragging, setStyleLibDragging] = useState(false);
  const styleLibDragOffRef = useRef({ x: 0, y: 0 });
  const styleLibInitRef = useRef(false);

  useEffect(() => {
    if (showStyleLibrary && !styleLibInitRef.current) {
      setStyleLibPos({ x: Math.max(0, window.innerWidth / 2 - 220), y: Math.max(0, window.innerHeight / 2 - 280) });
      styleLibInitRef.current = true;
    }
    if (!showStyleLibrary) styleLibInitRef.current = false;
  }, [showStyleLibrary]);

  useEffect(() => {
    if (!styleLibDragging) return;
    const onMove = (e: MouseEvent) => {
      setStyleLibPos({
        x: Math.min(Math.max(0, e.clientX - styleLibDragOffRef.current.x), window.innerWidth - 440),
        y: Math.min(Math.max(0, e.clientY - styleLibDragOffRef.current.y), window.innerHeight - 60),
      });
    };
    const onUp = () => setStyleLibDragging(false);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
  }, [styleLibDragging]);

  // ── 生成意圖 Modal ────────────────────────────────────────────
  const [intentModal, setIntentModal] = useState<{ elements: CanvasElement[]; count: 1|2|3|4 } | null>(null);
  const [intentText, setIntentText] = useState('');

  const handleGenerateWithIntent = useCallback((selectedElements: CanvasElement[], count: 1|2|3|4 = 2, preserveTransparencyOverride = false) => {
    const hasNotes = selectedElements.some(el => el.type === 'note' || el.type === 'text');
    const hasImages = selectedElements.some(el => el.type === 'image' || el.type === 'drawing' || el.type === 'shape');
    const hasStyle = imageStyle && imageStyle !== 'Default';
    const seedParam = useCustomSeed && customSeedValue !== '' ? Number(customSeedValue) : undefined;
    // 只有圖片、沒有便利貼、沒有風格 → 詢問意圖
    if (hasImages && !hasNotes && !hasStyle) {
      setIntentText('');
      setIntentModal({ elements: selectedElements, count });
      return;
    }
    handleGenerate(selectedElements, count, undefined, undefined, false, undefined, undefined, undefined, undefined, undefined, seedParam, preserveTransparencyOverride);
  }, [handleGenerate, imageStyle, useCustomSeed, customSeedValue]);

  // 新畫布時（只有歡迎便利貼）自動 fit to screen 對齊畫面
  useEffect(() => {
    if (elements.length === 1 && elements[0].id === 'welcome-note') {
      const timer = setTimeout(() => {
        canvasApiRef.current?.fitToScreen();
      }, 50);
      return () => clearTimeout(timer);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // 只在 mount 時執行一次

  // 還原 IndexedDB 中的圖片：畫布資料可能在 mount 後才載入，不能只跑一次。
  useEffect(() => {
    const restoreFromCache = async () => {
      const imageElements = elements.filter(
        // 拆分持久化的 payload 遺失時 src 會是空字串；仍須用元素 ID 查 IndexedDB 快取救回。
        el => el.type === 'image' && !String((el as any).src ?? '').startsWith('data:')
      ).filter(el => {
        const src = String((el as any).src ?? '');
        const key = `${el.id}:${src}`;
        if (attemptedImageCacheRestores.current.has(key)) return false;
        attemptedImageCacheRestores.current.add(key);
        return true;
      });
      if (imageElements.length === 0) return;

      // 全部快取先平行讀完，再只更新一次，避免大量圖片逐張 setState 觸發連鎖自動存檔。
      const cachedById = new Map(
        (await Promise.all(imageElements.map(async el => [el.id, await getCachedImage(el.id)] as const)))
          .filter((entry): entry is readonly [string, string] => typeof entry[1] === 'string')
      );
      if (cachedById.size > 0) {
        setElements(prev => prev.map(el => {
          const cached = cachedById.get(el.id);
          return cached && el.type === 'image' ? { ...el, src: cached } : el;
        }));
      }
    };
    restoreFromCache();
  }, [elements, setElements]);

  const isFocusMode = !!editingImage || !!editingDrawing || !!activeNodeGroupId;
  const activeNodeGroup = activeNodeGroupId
    ? elements.find((el): el is NodeGroupElement => el.id === activeNodeGroupId && el.type === 'node_group') ?? null
    : null;

  const handleCloseNodeWorkflow = useCallback((graph: NodeGraphData) => {
    if (activeNodeGroupId) {
      const store = useNodeGraphStore.getState();
      setElements(prev => prev.map(el => {
        if (el.id === activeNodeGroupId && el.type === 'node_group') {
          const nodeGroup = el as any;
          const isNote = nodeGroup.sourceType === 'note';
          const inputNode = graph.nodes.find(n => n.kind === 'input');
          const updatedContent = isNote && inputNode && typeof inputNode.data.src === 'string' ? inputNode.data.src : nodeGroup.content;
          return {
            ...el,
            graph,
            content: updatedContent,
            nodeResults: store.nodeResults,
            nodeBatchResults: store.nodeBatchResults,
            nodeStatus: store.nodeStatus,
          };
        }
        return el;
      }));
    }
    setActiveNodeGroupId(null);
  }, [activeNodeGroupId, setElements]);

  // 執行引擎輸出：把節點鏈最終圖寫回大畫布方框，並動態自適應重設元素高度（防止上下透明留白）
  const handleNodeWorkflowOutput = useCallback((src: string) => {
    if (!activeNodeGroupId) return;
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || 300;
      const h = img.naturalHeight || 300;
      const ratio = w / h;
      setElements(prev => prev.map(el => {
        if (el.id === activeNodeGroupId && el.type === 'node_group') {
          const nextHeight = Math.round(el.width / ratio);
          return {
            ...el,
            outputSrc: src,
            height: nextHeight,
          };
        }
        return el;
      }));
    };
    img.src = src;
  }, [activeNodeGroupId, setElements]);

  const handleInvalidateNodeWorkflowOutput = useCallback(() => {
    if (!activeNodeGroupId) return;
    setElements(prev => prev.map(el => (
      el.id === activeNodeGroupId && el.type === 'node_group'
        ? { ...el, outputSrc: undefined }
        : el
    )));
  }, [activeNodeGroupId, setElements]);

  const handleImportNodeWorkflowOutput = useCallback(() => {
    const group = activeNodeGroup;
    const outputSrc = group?.outputSrc;
    if (!group || !outputSrc) {
      showToast('這個節點工作流目前還沒有輸出圖片');
      return;
    }

    const position = { x: group.position.x + group.width + 56, y: group.position.y };
    const img = new Image();
    img.onload = () => {
      const maxSide = 420;
      const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || maxSide, img.naturalHeight || maxSide));
      const width = Math.round((img.naturalWidth || maxSide) * scale) || maxSide;
      const height = Math.round((img.naturalHeight || maxSide) * scale) || maxSide;
      const id = addElement({ type: 'image', position, width, height, rotation: 0, src: outputSrc });
      setSelectedElementIds([id]);
    };
    img.onerror = () => {
      const id = addElement({ type: 'image', position, width: 320, height: 320, rotation: 0, src: outputSrc });
      setSelectedElementIds([id]);
    };
    img.src = outputSrc;
    setActiveNodeGroupId(null);
    showToast('已將節點輸出匯入畫布');
  }, [activeNodeGroup, addElement, setSelectedElementIds, showToast]);

  // 將子空間裡帶圖的節點結果匯入為主畫布獨立圖片（落點簡化為畫布中央）
  const handleDetachNodeImage = useCallback((src: string, _name?: string) => {
    if (!src) return;
    const center = getCenterOfViewport();
    // 先同步建立元素，不讓匯入成功與否依賴第二次 Image.onload。
    // Atlas 遠端 URL／已快取圖片偶爾不再觸發 load，舊流程會只顯示 toast 卻沒有加入元素。
    const id = addElement({ type: 'image', position: center, width: 320, height: 320, rotation: 0, src });
    setSelectedElementIds([id]);

    const img = new Image();
    img.onload = () => {
      const maxSide = 360;
      const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || maxSide, img.naturalHeight || maxSide));
      const w = Math.round((img.naturalWidth || maxSide) * scale) || maxSide;
      const h = Math.round((img.naturalHeight || maxSide) * scale) || maxSide;
      setElements(prev => prev.map(element => (
        element.id === id && element.type === 'image'
          ? { ...element, width: w, height: h }
          : element
      )));
    };
    img.src = src;
    showToast('已將圖片匯入主畫布');
  }, [addElement, getCenterOfViewport, setElements, setSelectedElementIds, showToast]);

  const handleInteractionEnd = useCallback(() => {
    // 歷史已在手勢首幀新增（保住手勢前狀態），這裡只需清除首幀標記，不再 commit 重複
    endTransform();
  }, [endTransform]);

  const getResetViewCallback = useCallback((callback: () => void) => {
    setResetView(() => callback);
  }, []);

  const handleContextMenu = useCallback((e: React.MouseEvent, worldPoint: Point, elementId: string | null) => {
      e.preventDefault();
      if (elementId && !selectedElementIds.includes(elementId)) handleSelectElement(elementId, false);
      setContextMenu({ x: e.clientX, y: e.clientY, worldPoint, elementId });
  }, [selectedElementIds, handleSelectElement]);

  const handleCreateNodeWorkflow = useCallback((elementId: string) => {
    const source = elements.find(el => el.id === elementId);
    if (!source || (source.type !== 'image' && source.type !== 'note')) {
      showToast('目前只支援從圖片或便利貼建立節點工作流');
      return;
    }

    const sourceValue = source.type === 'image' ? source.src : source.content;
    const now = Date.now();
    const graph: NodeGraphData = {
      nodes: [
        {
          id: `input-${now}`,
          kind: 'input',
          position: { x: 120, y: 160 },
          data: {
            label: source.type === 'image' ? 'Input Image' : 'Input Note',
            src: sourceValue,
            params: { seedElementId: source.id, sourceType: source.type },
          },
        },
      ],
      edges: [],
    };

    setElements(prev => prev.map(el => {
      if (el.id === elementId) {
        return {
          ...el,
          type: 'node_group',
          graph,
          seedElementId: el.id,
          sourceType: source.type,
          src: source.type === 'image' ? (source as any).src : undefined,
          content: source.type === 'note' ? (source as any).content : undefined,
          color: source.type === 'note' ? (source as any).color : undefined,
        } as any;
      }
      return el;
    }));

    showToast('已將元素轉換為節點工作流，點擊兩下進入子空間');
  }, [elements, setElements, showToast]);

  const handleEditDrawing = useCallback((elementId: string) => {
    const el = elements.find(e => e.id === elementId);
    if (el && el.type === 'drawing') {
      setEditingDrawing(el as DrawingElement);
    }
  }, [elements]);

  const handleUpdateOutpaintingFrame = useCallback((newFrame: { position: Point; width: number; height: number; }) => {
    setOutpaintingState(prev => prev ? { ...prev, frame: newFrame } : null);
  }, [setOutpaintingState]);

  const handleCancelOutpainting = useCallback(() => {
    setOutpaintingState(null);
  }, [setOutpaintingState]);

  const triggerImageUpload = (position?: Point) => {
    lastImagePosition.current = position || null;
    imageInputRef.current?.click();
  };

  const handleSelectShapeTool = useCallback((shapeType: ShapeType) => {
      setActiveShapeTool(shapeType);
      setActiveLineTool(null);
      setInteractionMode('select');
      setSelectedElementIds([]);
      setPlacingKind(null);
  }, [setActiveShapeTool, setSelectedElementIds]);

  const handleSelectLineTool = useCallback((config: Partial<ArrowElement>) => {
      setActiveLineTool(config);
      setActiveShapeTool(null);
      setInteractionMode('select');
      setSelectedElementIds([]);
      setPlacingKind(null);
  }, [setActiveShapeTool, setSelectedElementIds]);

  // 進入/退出點擊放置模式（再按一次同一個按鈕取消）
  const handleStartPlacing = useCallback((kind: 'note' | 'text') => {
      setPlacingKind(prev => prev === kind ? null : kind);
      setActiveShapeTool(null);
      setActiveLineTool(null);
      setInteractionMode('select');
      setSelectedElementIds([]);
  }, [setActiveShapeTool, setSelectedElementIds]);

  const selectedElements = elements.filter(el => selectedElementIds.includes(el.id));
  const selectedTextElement = selectedElements.length === 1 && selectedElements[0].type === 'text' ? (selectedElements[0] as TextElement) : null;
  const selectedShapeElement = selectedElements.length === 1 && selectedElements[0].type === 'shape' ? (selectedElements[0] as ShapeElement) : null;
  const selectedArrowElement = selectedElements.length === 1 && selectedElements[0].type === 'arrow' ? (selectedElements[0] as ArrowElement) : null;
  const selectedArtboard = selectedElements.length === 1 && selectedElements[0].type === 'artboard' ? (selectedElements[0] as ArtboardElement) : null;

  // 記住最後選取的工作區域，讓面板在取消選取後仍保持可見
  useEffect(() => {
    if (selectedArtboard) setLastSelectedArtboardId(selectedArtboard.id);
  }, [selectedArtboard]);

  const artboardForPanel = selectedArtboard
    ?? (elements.find(el => el.type === 'artboard' && el.id === lastSelectedArtboardId) as ArtboardElement | undefined)
    ?? (elements.find(el => el.type === 'artboard') as ArtboardElement | undefined)
    ?? null;

  // 匯出檔案大小預估：實際跑一次匯出才準（內容差異極大）
  const estimateArtboardExportSize = useCallback(async (settings: ArtboardExportSettings) => {
      if (!artboardForPanel) return 0;
      const dataUrl = await exportArtboardAsImage(artboardForPanel, elements, settings.scale, {
          format: settings.format,
          quality: settings.quality,
      });
      return dataUrlBytes(dataUrl);
  }, [artboardForPanel, elements]);

  const handleUpdateTextElement = (updates: Partial<TextElement>, options?: { addToHistory?: boolean }) => {
      if (!selectedTextElement) return;
      setElements(
          prev => prev.map(el => (el.id === selectedTextElement.id && el.type === 'text') ? { ...el, ...updates } : el),
          { addToHistory: options?.addToHistory ?? true }
      );
  };

  const handleSnapshotTextElement = useCallback(() => {
      setElements(prev => prev, { addToHistory: true });
  }, [setElements]);

  const handleUpdateShapeElement = (updates: Partial<ShapeElement>) => {
      if (!selectedShapeElement) return;
      setElements(prev => prev.map(el => (el.id === selectedShapeElement.id && el.type === 'shape') ? { ...el, ...updates } : el));
  };

  const handleUpdateArrowElement = (updates: Partial<ArrowElement>) => {
      if (!selectedArrowElement) return;
      setElements(prev => prev.map(el => (el.id === selectedArrowElement.id && el.type === 'arrow') ? { ...el, ...updates } : el));
  };

  // 設計大師 Logo：結果在顯示前先處理背景
  // （白→平整純白、黑→平整純黑、透明→自動去背），
  // 加入畫布時不再二次處理。
  const logoBgProcessedRef = useRef<string[] | null>(null);
  useEffect(() => {
    if (!generatedImages || generatedImages.length === 0) return;
    if (logoBgProcessedRef.current === generatedImages) return; // 已是處理後的結果
    const prompt = generatedImagesMetadata?.[0]?.prompt || '';
    // 純白／純黑背景：Logo、貼圖、圖示共用（提示詞帶有 BACKGROUND: white／black 標記）。
    // 模型幾乎不會給出真正的純色底（偏色、陰影、紙紋、雜點），所以一律在這裡純化。
    const isLogo = prompt.includes('Design a professional logo for the brand');
    const wantWhite = prompt.includes('BACKGROUND: white');
    const wantBlack = prompt.includes('BACKGROUND: black');
    const wantTransparent = isLogo && prompt.includes('BACKGROUND: transparent');
    if (wantTransparent && atlasModelSupportsTransparency(generatedImagesMetadata?.[0]?.model || '')) return;
    if (!wantWhite && !wantBlack && !wantTransparent) return;

    const sourceImages = generatedImages;
    (async () => {
      showToast(wantTransparent ? '🪄 Logo 自動去背中…' : '🪄 背景純化中…');
      const processed = await Promise.all(sourceImages.map(async (url) => {
        try {
          const src = url.startsWith('data:') ? url : await downloadImageAsBase64(url);
          if (wantWhite || wantBlack) {
            // 白/黑背景：原地把「邊緣連通的背景區(含髒污/紙紋)」重塗成純色，主體不動
            // Logo 維持原本的做法；貼圖／圖示主體常有淡色，改用「只吃無彩度像素」並清掉雜點
            return isLogo
              ? await flattenBackgroundToColor(src, wantWhite ? '#ffffff' : '#000000')
              : await flattenBackgroundToColor(src, wantWhite ? '#ffffff' : '#000000', 110, { neutralOnly: true, despeckle: true });
          }
          // 透明背景：量測邊緣底色後走語意去背流程
          const detectedBg = await detectBackgroundColor(src);
          return await restoreTransparencyFn(src, detectedBg);
        } catch {
          return url; // 單張失敗保留原圖
        }
      }));
      logoBgProcessedRef.current = processed;
      setGeneratedImages(prev => (prev === sourceImages ? processed : prev));
      // 已在結果階段處理完，加入畫布時不要再跑一次去背
      setPendingAutoDebg(false);
      showToast('✅ 背景處理完成！');
    })();
  }, [generatedImages, generatedImagesMetadata, restoreTransparencyFn, setGeneratedImages, setPendingAutoDebg, showToast]);

  // LayerPanel 效能：props 全走穩定參考，讓 React.memo 生效（拖曳/縮放時面板不重渲染）
  const elementsRef = useRef(elements);
  useEffect(() => { elementsRef.current = elements; });
  const handleLayerPanelSelect = useCallback((id: string, shiftKey: boolean) => {
    // 圖層面板直接選取單一物件，不走群組展開邏輯
    // 這樣才能在圖層面板點選群組成員來單獨選取並解散群組
    setSelectedElementIds(prev => {
      if (shiftKey) {
        return prev.includes(id) ? prev.filter(sid => sid !== id) : [...prev, id];
      }
      if (prev.length === 1 && prev[0] === id) return prev;
      return [id];
    });
  }, [setSelectedElementIds]);
  const handleLayerPanelExport = useCallback((ids: string[]) => {
    const els = elementsRef.current;
    const artboardsToExport = ids
      .map(id => els.find(el => el.id === id))
      .filter((el): el is ArtboardElement => el?.type === 'artboard')
      .sort((a, b) => b.zIndex - a.zIndex);
    downloadMultipleArtboards(artboardsToExport, els);
  }, []);

  const addGeneratedImageToCanvas = useCallback(async (imageUrl: string) => {
    if (!imageUrl) return;
    const imgIndex = generatedImages?.indexOf(imageUrl) ?? -1;
    const meta = imgIndex > -1 ? generatedImagesMetadata?.[imgIndex] : undefined;

    // 確保存入畫布的一定是 base64（避免 Atlas CDN URL 過期後無法給 Gemini 使用）
    let originalSrc: string;
    try {
      originalSrc = imageUrl.startsWith('data:') ? imageUrl : await downloadImageAsBase64(imageUrl, true);
    } catch {
      showToast('圖片下載失敗，尚未加入畫布；請稍後再試。');
      return;
    }
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      const MAX_DIMENSION = 400;
      let { width, height } = img;
      if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
        if (width > height) { height = (height / width) * MAX_DIMENSION; width = MAX_DIMENSION; }
        else { width = (width / height) * MAX_DIMENSION; height = MAX_DIMENSION; }
      }
      const elementId = addElement({ 
        type: 'image', 
        position: getCenterOfViewport(), 
        src: originalSrc, 
        width, 
        height, 
        rotation: 0,
        metadata: meta ? { seed: meta.seed, model: meta.model, prompt: meta.prompt } : undefined
      });
      if (!elementId) return;

      // Cache the base64 image in IndexedDB so it survives page reload even if Atlas CDN URL expires
      if (originalSrc.startsWith('data:')) {
        cacheImage(elementId, originalSrc);
      }

      // 設計大師「透明背景」：放入畫布後自動非同步去背
      // 原生透明模型（Nano Banana 3）已直接回傳透明 PNG → 跳過；沒拿到透明才走去背當備援
      if (pendingAutoDebg) {
        setGeneratingElementIds(prev => [...prev, elementId]);
        setGeneratingLabels(prev => ({ ...prev, [elementId]: '🪄 去背中' }));

        (async () => {
          try {
            // 標準字設計：不支援原生透明的模型畫在純黑／純白底 → 先清底，再做亮度反混合轉成真透明
            const lumaPlate = !meta?.prompt ? null
              : (meta.prompt.includes(LUMA_PLATE_ZH.black) || meta.prompt.includes(LUMA_PLATE_EN.black)) ? 'black'
              : (meta.prompt.includes(LUMA_PLATE_ZH.white) || meta.prompt.includes(LUMA_PLATE_EN.white)) ? 'white' : null;
            if (lumaPlate) {
              if (await hasTransparency(originalSrc).catch(() => false)) return;
              const cleaned = await flattenBackgroundToColor(originalSrc, lumaPlate === 'black' ? '#000000' : '#ffffff');
              const keyed = await lumaKeyToTransparent(cleaned, lumaPlate);
              setElements(prev => prev.map(el => el.id === elementId && el.type === 'image' ? { ...el, src: keyed } : el));
              cacheImage(elementId, keyed);
              showToast('✅ 已轉成透明背景');
              return;
            }
            const wantsPlate = !!meta?.prompt && /BACKGROUND: (white|black)|100% pure (white|black) background/.test(meta.prompt);
            if (!wantsPlate && await hasTransparency(originalSrc).catch(() => false)) return; // finally 會清掉標籤
            const wantWhiteBg = !!meta?.prompt && (meta.prompt.includes('BACKGROUND: white') || meta.prompt.includes('Background: Strictly isolated on a solid, uniform, 100% pure white background'));
            const wantBlackBg = !!meta?.prompt && (meta.prompt.includes('BACKGROUND: black') || meta.prompt.includes('Background: Strictly isolated on a solid, uniform, 100% pure black background'));

            let finalSrc: string;
            if (wantWhiteBg || wantBlackBg) {
              // 不透明白/黑背景：原地把「邊緣連通的背景區(含髒污/紙紋)」重塗成純色，主體不動。
              // 不走「去背→補色」，避免分割式去背把模型亂加的淺色紋理誤當主體留下。
              finalSrc = await flattenBackgroundToColor(originalSrc, wantWhiteBg ? '#ffffff' : '#000000');
            } else {
            let debgSrc: string;
            if (pendingStickerBorder !== null) {
              // LINE 貼圖：背景已控制成純黑(有白邊)/純白(無白邊) → 泛洪 chroma 為主路。
              // 邊角泛洪只扣與邊緣相連的背景，不會挖洞、且有白邊時只扣黑→保住白色 die-cut 邊；
              // 內建 2-pass 去光暈。萬一泛洪失敗才退回語意去背。
              const hasBorder = pendingStickerBorder;
              try {
                debgSrc = await repairStickerTransparency(originalSrc, {
                  backgroundColor: hasBorder ? '#000000' : '#FFFFFF',
                  hasStickerBorder: hasBorder,
                  tolerance: hasBorder ? 50 : 44,
                  haloPasses: 3,   // 加強去背景色殘邊
                  erodePx: 1,      // 再幾何收縮 1px 保底（清抗鋸齒殘邊）
                  featherRadius: 2, // 羽化 2px 搭配對比度拉伸，消除階梯鋸齒以產生平滑邊緣
                });
              } catch {
                const detectedBg = await detectBackgroundColor(originalSrc);
                debgSrc = await restoreTransparencyFn(originalSrc, detectedBg);
              }
            } else {
              // 其他模式（icon chroma 底 / 一般）：底色由 AI 自選，先量邊緣色再交給語意去背流程。
              const detectedBg = await detectBackgroundColor(originalSrc);
              debgSrc = await restoreTransparencyFn(originalSrc, detectedBg);
            }
            finalSrc = debgSrc;
            }

            setElements(prev => prev.map(el => el.id === elementId && el.type === 'image' ? { ...el, src: finalSrc } : el));
            if (finalSrc.startsWith('data:')) {
              cacheImage(elementId, finalSrc);
            }
            showToast('✅ 自動去背與背景優化完成！');
          } catch (e) {
            showToast('去背失敗，已保留原圖');
          } finally {
            setGeneratingElementIds(prev => prev.filter(id => id !== elementId));
            setGeneratingLabels(prev => {
              const next = { ...prev };
              delete next[elementId];
              return next;
            });
          }
        })();
      }
    };
    img.src = originalSrc;
  }, [addElement, getCenterOfViewport, pendingAutoDebg, pendingStickerBorder, restoreTransparencyFn, showToast, setGeneratingElementIds, setGeneratingLabels, setElements, generatedImages, generatedImagesMetadata]);

  const downloadGeneratedImage = (imageUrl: string, meta?: ResultMeta) => {
      if (!imageUrl) return;
      const base = `generated-canvas-image-${Date.now()}`;
      const save = (href: string, name: string) => {
        const link = document.createElement('a');
        link.href = href;
        link.download = name;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      };
      save(imageUrl, `${base}${downloadExtForSrc(imageUrl)}`);
      // 同名 .txt 記下提示詞、Seed、模型，之後才查得回怎麼做出來的
      if (meta?.prompt) {
        const url = URL.createObjectURL(new Blob([formatResultMeta(meta)], { type: 'text/plain;charset=utf-8' }));
        setTimeout(() => { save(url, `${base}.txt`); setTimeout(() => URL.revokeObjectURL(url), 2000); }, 300);
      }
  };

  const handleSaveDrawing = useCallback((elementId: string, dataUrl: string) => {
    setElements(prev => prev.map(el => el.id === elementId ? { ...el, src: dataUrl } : el));
    setEditingDrawing(null);
  }, [setElements]);

  const handleSaveImageEdit = useCallback((elementId: string, dataUrl: string, originalElement?: ImageElement, metadata?: any) => {
    if (elementId === '') {
      // Create a new element
      const img = new Image();
      img.onload = () => {
        // Calculate position: slightly offset from original if provided, else center
        let position = getCenterOfViewport();
        // 預設用結果自身像素尺寸；但生成結果常是 1024/1536px，直接當畫布寬高會「特別大」。
        let width = img.width;
        let height = img.height;
        if (originalElement) {
          position = {
            x: originalElement.position.x + 20,
            y: originalElement.position.y + 20
          };
          // 跟來源在畫布上的顯示比例一致：寬度對齊原圖，高度依「結果自身長寬比」換算，
          // 既不會放大成原始像素尺寸，也保留重繪結果真正的長寬比。
          if (originalElement.width > 0 && img.width > 0) {
            width = originalElement.width;
            height = Math.round(originalElement.width * (img.height / img.width));
          }
        }

        addElement({
          type: 'image',
          position,
          src: dataUrl,
          width,
          height,
          rotation: 0,
          metadata: metadata || originalElement?.metadata,
        });
      };
      img.src = dataUrl;
    } else {
      // Update existing element
      setElements(prev => prev.map(el => el.id === elementId ? { ...el, src: dataUrl, metadata: metadata || el.metadata } : el));
    }
    setEditingImage(null);
  }, [setElements, addElement, getCenterOfViewport]);

  const handleStartImageEdit = useCallback((elementId: string) => {
    const el = elements.find(e => e.id === elementId);
    if (el && el.type === 'image') {
      setEditingImage(el as ImageElement);
    }
  }, [elements]);

  const deleteElement = useCallback(() => {
    if (selectedElementIds.length === 0) return;
    const selectedSet = new Set(selectedElementIds);
    // Clean up IndexedDB cache for deleted image elements
    elements.forEach(el => {
      if (selectedSet.has(el.id) && !el.isLocked && el.type === 'image') {
        deleteCachedImage(el.id);
      }
    });
    setElements(prev => prev.filter(el => !selectedSet.has(el.id) || el.isLocked));
    setSelectedElementIds([]);
  }, [selectedElementIds, elements, setElements, setSelectedElementIds]);

  const canChangeColor = selectedElements.some(el => el.type === 'note' || el.type === 'arrow');
  const handleColorChange = (colorBg: string) => {
      if (!canChangeColor) return;
      const colorObj = COLORS.find(c => c.bg === colorBg);
      const arrowColor = colorObj ? colorObj.text : colorBg.replace('bg-', 'text-');
      
      const selectedSet = new Set(selectedElementIds);
      setElements(prev => prev.map(el => {
          if (selectedSet.has(el.id)) {
              if (el.type === 'note') return { ...el, color: colorBg };
              if (el.type === 'arrow') {
                  let newColor = arrowColor;
                  if (colorBg.startsWith('#')) newColor = colorBg;
                  else if (colorBg.startsWith('bg-[')) newColor = colorBg.replace('bg-', 'text-');
                  return { ...el, color: newColor };
              }
          }
          return el;
      }));
  };

  // 右鍵「下載圖片」：開啟下載設定（格式、尺寸、品質）。預設為原始檔案＋原始尺寸，與舊行為相同。
  const [downloadTargetIds, setDownloadTargetIds] = useState<string[] | null>(null);
  const downloadTargets = useMemo(() => (downloadTargetIds ?? [])
      .map(id => elements.find(el => el.id === id))
      .filter((el): el is ImageElement => !!el && (el.type === 'image' || el.type === 'drawing') && !!(el as ImageElement).src),
  [downloadTargetIds, elements]);

  // GIF／SVG → 靜態 PNG（就地取代，可復原）。之後所有點陣工具都能正常處理。
  const rasterizeImage = useCallback(async (elementId: string) => {
    const element = elements.find(el => el.id === elementId);
    if (!element || element.type !== 'image') return;
    const format = specialImageFormat(element.src);
    if (!format) return;
    try {
      const png = await rasterizeToPng(element.src);
      setElements(prev => prev.map(el => el.id === elementId && el.type === 'image' ? { ...el, src: png } : el));
      showToast(format === 'gif' ? '已轉成靜態圖片（保留目前這一格），可按復原還原成動圖' : '已轉成靜態圖片（2048px），可按復原還原成向量');
    } catch {
      showToast('⚠️ 轉換失敗，請稍後再試');
    }
  }, [elements, setElements, showToast]);

  const handleExportCanvas = originalExportCanvas;

  const triggerImportCanvas = async () => {
      // Use File System Access API if available, otherwise fallback to legacy input
      if (isFileSystemSupported) {
          await handleOpenFile();
      } else if (importInputRef.current) {
          importInputRef.current.value = '';
          importInputRef.current.click();
      }
  };

  const handleImportCanvasFile = (event: React.ChangeEvent<HTMLInputElement>) => {
      originalImportCanvas(event);
  };

  const handleImageUpload = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;
    const position = lastImagePosition.current || getCenterOfViewport();
    addImagesToCanvas(Array.from(files), position);
    if (imageInputRef.current) {
        imageInputRef.current.value = "";
    }
  }, [addImagesToCanvas, getCenterOfViewport]);

  const handleCanvasMouseDown = useCallback((e: React.MouseEvent) => {
      if (placingKind && canvasApiRef.current) {
          if ((e.target as HTMLElement).closest('button') || (e.target as HTMLElement).closest('.floating-menu') || (e.target as HTMLElement).closest('.fixed')) return;
          e.stopPropagation();
          const worldPoint = canvasApiRef.current.screenToWorld({ x: e.clientX, y: e.clientY });
          if (placingKind === 'note') {
              const id = addNote(worldPoint);
              if (id) setSelectedElementIds([id]);
          } else {
              // 點擊處＝文字左緣（像在設計軟體放置文字游標），建立後直接進入編輯
              addText(worldPoint, undefined, 'left');
          }
          setPlacingKind(null);
          return;
      }
      if (activeShapeTool && canvasApiRef.current) {
          if ((e.target as HTMLElement).closest('button') || (e.target as HTMLElement).closest('.floating-menu') || (e.target as HTMLElement).closest('.fixed')) return;
          e.stopPropagation(); 
          const worldPoint = canvasApiRef.current.screenToWorld({ x: e.clientX, y: e.clientY });
          shapeStartPointRef.current = worldPoint;
          const id = addElement({
              type: 'shape',
              shapeType: activeShapeTool,
              position: worldPoint,
              width: 1, 
              height: 1,
              rotation: 0,
              fillColor: '#D1D1D6', 
              strokeColor: '#1D1D1F',
              strokeWidth: 2,
              strokeStyle: 'solid',
          });
          if (id) { setCreatingShapeId(id); setSelectedElementIds([id]); }
          return;
      }
      if (activeLineTool && canvasApiRef.current && e.button === 0) {
          if ((e.target as HTMLElement).closest('button') || (e.target as HTMLElement).closest('.floating-menu') || (e.target as HTMLElement).closest('.fixed')) return;
          e.stopPropagation();
          const worldPoint = canvasApiRef.current.screenToWorld({ x: e.clientX, y: e.clientY });
          shapeStartPointRef.current = worldPoint;
          // 起訖點先重合，拖曳時再拉出終點（mousemove 更新）
          const id = addElement({
              type: 'arrow',
              start: worldPoint,
              end: worldPoint,
              position: worldPoint,
              width: 1,
              height: 30,
              rotation: 0,
              color: '#1D1D1F',
              strokeWidth: 4,
              strokeStyle: 'solid',
              startArrowhead: 'none',
              endArrowhead: 'triangle',
              ...activeLineTool,
          });
          if (id) { setCreatingShapeId(id); setSelectedElementIds([id]); }
      }
  }, [placingKind, addNote, addText, activeShapeTool, activeLineTool, addElement, setCreatingShapeId, setSelectedElementIds, shapeStartPointRef]);

  const handleCanvasMouseMove = useCallback((e: React.MouseEvent) => {
      if (creatingShapeId && canvasApiRef.current && shapeStartPointRef.current && activeLineTool) {
          e.preventDefault();
          const start = shapeStartPointRef.current;
          const cur = canvasApiRef.current.screenToWorld({ x: e.clientX, y: e.clientY });
          let dx = cur.x - start.x;
          let dy = cur.y - start.y;
          if (e.shiftKey) {
              // Shift：角度鎖定 45° 倍數
              const len = Math.hypot(dx, dy);
              const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
              dx = Math.cos(ang) * len;
              dy = Math.sin(ang) * len;
          }
          const end = { x: start.x + dx, y: start.y + dy };
          setElements(prev => prev.map(el => el.id === creatingShapeId ? {
              ...el,
              start,
              end,
              position: { x: start.x + dx / 2, y: start.y + dy / 2 },
              width: Math.max(1, Math.hypot(dx, dy)),
              rotation: Math.atan2(dy, dx) * (180 / Math.PI),
          } as CanvasElement : el), { addToHistory: false });
          return;
      }
      if (creatingShapeId && canvasApiRef.current && shapeStartPointRef.current) {
          e.preventDefault();
          const currentWorldPoint = canvasApiRef.current.screenToWorld({ x: e.clientX, y: e.clientY });
          const startPoint = shapeStartPointRef.current;
          let width = Math.abs(currentWorldPoint.x - startPoint.x);
          let height = Math.abs(currentWorldPoint.y - startPoint.y);
          if (e.shiftKey) { const maxDim = Math.max(width, height); width = maxDim; height = maxDim; }
          let endX = currentWorldPoint.x;
          let endY = currentWorldPoint.y;
          if (e.shiftKey) {
              const dirX = currentWorldPoint.x >= startPoint.x ? 1 : -1;
              const dirY = currentWorldPoint.y >= startPoint.y ? 1 : -1;
              endX = startPoint.x + width * dirX;
              endY = startPoint.y + height * dirY;
          }
          const centerX = (startPoint.x + endX) / 2;
          const centerY = (startPoint.y + endY) / 2;
          
          setElements(prev => prev.map(el => el.id === creatingShapeId ? {
              ...el,
              width: Math.max(1, width), 
              height: Math.max(1, height),
              position: { x: centerX, y: centerY }
          } : el), { addToHistory: false }); 
      }
  }, [creatingShapeId, activeLineTool, setElements, shapeStartPointRef]);

  const handleCanvasMouseUp = useCallback(() => {
      if (creatingShapeId && activeLineTool) {
          const element = elements.find(el => el.id === creatingShapeId);
          if (element && element.type === 'arrow' && element.width < 5) {
              // 只點一下沒拖：從點擊處往右放一條預設長度的線
              const start = element.start;
              const end = { x: start.x + 150, y: start.y };
              setElements(prev => prev.map(el => el.id === creatingShapeId ? {
                  ...el, start, end, width: 150, rotation: 0,
                  position: { x: start.x + 75, y: start.y },
              } as CanvasElement : el), { addToHistory: false });
          }
          setElements(prev => prev, { addToHistory: true });
          setCreatingShapeId(null);
          shapeStartPointRef.current = null;
          setActiveLineTool(null);
          return;
      }
      if (creatingShapeId) {
          const element = elements.find(el => el.id === creatingShapeId);
          if (element && (element.width < 5 || element.height < 5)) {
              // 覆寫建立時那筆歷史（不另開一筆），一次復原就能移除整個形狀
              setElements(prev => prev.map(el => el.id === creatingShapeId ? { ...el, width: 100, height: 100, } : el), { addToHistory: false });
          }
          setElements(prev => prev, { addToHistory: true });
          setCreatingShapeId(null);
          shapeStartPointRef.current = null;
          setActiveShapeTool(null);
          setInteractionMode('select');
      }
  }, [creatingShapeId, activeLineTool, elements, setElements, setCreatingShapeId, setActiveShapeTool, shapeStartPointRef]);

  const contextMenuElement = contextMenu?.elementId ? elements.find(el => el.id === contextMenu.elementId) : null;
  const isGrouped = selectedElements.length > 0 && selectedElements.every(el => el.groupId && el.groupId === selectedElements[0].groupId);
  const isLocked = contextMenuElement?.isLocked || false;
  const isVisible = contextMenuElement?.isVisible ?? true;

  const handleFlipHorizontal = useCallback((elementId: string) => {
    setElements(prev => prev.map(el =>
      el.id === elementId && el.type === 'image'
        ? { ...el, flipX: !el.flipX }
        : el
    ));
  }, [setElements]);

  const handleFlipVertical = useCallback((elementId: string) => {
    setElements(prev => prev.map(el =>
      el.id === elementId && el.type === 'image'
        ? { ...el, flipY: !el.flipY }
        : el
    ));
  }, [setElements]);

  const handleUnlockAll = useCallback(() => {
    setElements(prev => prev.map(el => ({ ...el, isLocked: false })));
  }, [setElements]);

  const handleShowAll = useCallback(() => {
    setElements(prev => prev.map(el => ({ ...el, isVisible: true })));
  }, [setElements]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.type === 'keyup') return; // Only trigger on keydown
      if (editingDrawing || editingImage || activeNodeGroupId) return;
      if (intentModal) {
        if (e.key === 'Escape') setIntentModal(null);
        return;
      }
      if (outpaintingState) {
          if (e.key === 'Escape') handleCancelOutpainting();
          return;
      }
      if (activeShapeTool && e.key === 'Escape') {
          setActiveShapeTool(null);
          setCreatingShapeId(null);
          if (creatingShapeId) setElements(prev => prev.filter(el => el.id !== creatingShapeId));
      }
      if (placingKind && e.key === 'Escape') setPlacingKind(null);
      if (activeLineTool && e.key === 'Escape') {
          setActiveLineTool(null);
          setCreatingShapeId(null);
          if (creatingShapeId) setElements(prev => prev.filter(el => el.id !== creatingShapeId));
      }
      const target = e.target as HTMLElement;
      const isEditingText = ((target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') && !(target as HTMLInputElement | HTMLTextAreaElement).readOnly) || target.isContentEditable;
      if ((e.key === 'Delete' || e.key === 'Backspace') && !isEditingText) { e.preventDefault(); deleteElement(); return; }
      const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
      const isCtrlOrCmd = isMac ? e.metaKey : e.ctrlKey;
      if (isCtrlOrCmd) {
        if (e.key.toLowerCase() === 's') {
          e.preventDefault();
          if (e.shiftKey) handleSaveAsFile(); else handleSaveFileWithConfirm();
          return;
        }
      }
      if (isCtrlOrCmd && !isEditingText) {
        if (e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
        else if (e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
        // 'c' / 'v' 由 copy / paste 事件統一處理
        // （在此 preventDefault 會讓原生 copy/paste 事件不觸發，系統剪貼簿就永遠搶不回來）
        else if (e.key.toLowerCase() === 'd') { e.preventDefault(); duplicateSelection(); }
        else if (e.key.toLowerCase() === 'g') { e.preventDefault(); if (e.shiftKey) handleUngroup(); else handleGroup(); }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [deleteElement, undo, redo, editingDrawing, editingImage, activeNodeGroupId, outpaintingState, duplicateSelection, handleGroup, handleUngroup, activeShapeTool, activeLineTool, creatingShapeId, placingKind, setElements, handleCancelOutpainting, handleSaveFileWithConfirm, handleSaveAsFile]);
  
  useEffect(() => {
    const clearDragState = () => {
      dragCounter.current = 0;
      setIsDraggingOver(false);
    };

    // 節點工作流有自己的圖片拖放區。開啟時停用主畫布的 window 級監聽，
    // 並清除可能已累加的 dragenter 計數，避免主畫布遮罩卡住。
    clearDragState();
    if (activeNodeGroupId) return;

    const preventDefaults = (e: DragEvent) => { e.preventDefault(); e.stopPropagation(); };
    const handleDragEnter = (e: DragEvent) => { preventDefaults(e); dragCounter.current++; if (e.dataTransfer?.items && e.dataTransfer.items.length > 0) { if (Array.from(e.dataTransfer.items).some(item => item.kind === 'file' && item.type.startsWith('image/'))) setIsDraggingOver(true); } };
    const handleDragLeave = (e: DragEvent) => {
      preventDefaults(e);
      dragCounter.current = Math.max(0, dragCounter.current - 1);
      // relatedTarget 為 null 代表已離開瀏覽器視窗，不再等待其他子元素的 leave。
      if (!e.relatedTarget || dragCounter.current === 0) clearDragState();
    };
    const handleDrop = (e: DragEvent) => {
        preventDefaults(e); clearDragState();
        const files = e.dataTransfer?.files;
        if (files && files.length > 0 && canvasApiRef.current) {
            const imageFiles = Array.from(files).filter(file => file.type.startsWith('image/'));
            if (imageFiles.length > 0) {
                const dropPoint = { x: e.clientX, y: e.clientY };
                const worldPoint = canvasApiRef.current.screenToWorld(dropPoint);
                addImagesToCanvas(imageFiles, worldPoint);
            }
        }
    };
    window.addEventListener('dragenter', handleDragEnter);
    window.addEventListener('dragover', preventDefaults);
    window.addEventListener('dragleave', handleDragLeave);
    window.addEventListener('drop', handleDrop);
    window.addEventListener('dragend', clearDragState);
    window.addEventListener('blur', clearDragState);
    return () => {
        window.removeEventListener('dragenter', handleDragEnter);
        window.removeEventListener('dragover', preventDefaults);
        window.removeEventListener('dragleave', handleDragLeave);
        window.removeEventListener('drop', handleDrop);
        window.removeEventListener('dragend', clearDragState);
        window.removeEventListener('blur', clearDragState);
        clearDragState();
    };
  }, [activeNodeGroupId, addImagesToCanvas]);

  // 追蹤滑鼠螢幕座標（供貼上定位）
  useEffect(() => {
    const onMove = (e: MouseEvent) => { lastPointerScreenRef.current = { x: e.clientX, y: e.clientY }; };
    window.addEventListener('mousemove', onMove);
    return () => window.removeEventListener('mousemove', onMove);
  }, []);

  // 剪貼簿複製 / 貼上
  //
  // 系統剪貼簿是唯一的真相來源：複製畫布物件時一併把標記寫進系統剪貼簿，
  // 才不會被先前反白複製的外部文字卡住（外部文字會永遠命中純文字分支）。
  useEffect(() => {
    // 游標所在的世界座標（無紀錄時退回畫面中心）
    const getPasteWorldPoint = (): Point =>
      (lastPointerScreenRef.current && canvasApiRef.current)
        ? canvasApiRef.current.screenToWorld(lastPointerScreenRef.current)
        : getCenterOfViewport();

    const isEditingTarget = (target: HTMLElement | null) =>
      !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

    const handleCopy = (e: ClipboardEvent) => {
        if (activeNodeGroupId) return;
        if (isEditingTarget(e.target as HTMLElement)) return;
        // 畫面上有反白文字 → 使用者要的是那段文字，不攔截
        if (!window.getSelection()?.isCollapsed) return;
        if (selectedElementIds.length === 0) return;

        e.preventDefault();
        // 自訂型別供本站辨識；text/plain 同步寫入，避免貼到外部軟體時是空的
        e.clipboardData?.setData(CANVAS_CLIPBOARD_TYPE, '1');
        e.clipboardData?.setData('text/plain', CANVAS_CLIPBOARD_SENTINEL);
        copySelection();
    };

    const handlePaste = (e: ClipboardEvent) => {
        // 節點工作流開啟時由其自己處理剪貼簿，主畫布不參與。
        if (activeNodeGroupId) return;
        const target = e.target as HTMLElement;
        // 正在編輯文字輸入框 → 讓瀏覽器正常處理
        const isEditingText =
            target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.isContentEditable;
        if (isEditingText) return;

        const items = e.clipboardData?.items;

        // 優先：圖片（從瀏覽器、截圖工具、設計軟體複製）
        if (items) {
            for (const item of Array.from(items)) {
                if (item.type.startsWith('image/')) {
                    const file = item.getAsFile();
                    if (file) {
                        e.preventDefault();
                        addImagesToCanvas([file], getPasteWorldPoint());
                        return;
                    }
                }
            }
        }

        const raw = e.clipboardData?.getData('text/plain') ?? '';

        // 其次：本站複製的畫布物件（標記命中就走內部剪貼簿）
        if (e.clipboardData?.getData(CANVAS_CLIPBOARD_TYPE) || raw === CANVAS_CLIPBOARD_SENTINEL) {
            e.preventDefault();
            pasteSelection();
            return;
        }

        // 再次：外部純文字 → 建立文字元素
        const text = raw.trim();
        if (text) {
            e.preventDefault();
            addText(getPasteWorldPoint(), text);
            return;
        }

        // Fallback：剪貼簿沒有可用內容時，仍嘗試貼上內部複製的物件
        e.preventDefault();
        pasteSelection();
    };

    window.addEventListener('copy', handleCopy);
    window.addEventListener('paste', handlePaste);
    return () => {
      window.removeEventListener('copy', handleCopy);
      window.removeEventListener('paste', handlePaste);
    };
  }, [activeNodeGroupId, addImagesToCanvas, addText, getCenterOfViewport, pasteSelection, copySelection, selectedElementIds]);


  // ── 標準字設計：一次 4 款＋在結果視窗拿選中的那張延伸 ──
  const [typoSession, setTypoSession] = useState<{ noteId: string; cfg: TypographyConfig; model: string; jobs: TypographyJob[]; board?: boolean } | null>(null);
  const [typoPlanning, setTypoPlanning] = useState(false);
  const runTypographyJobs = async (noteId: string, cfg: TypographyConfig, model: string, jobs: TypographyJob[], pickImage?: string, board = false) => {
    const el = elements.find(e => e.id === noteId);
    if (!el) { showToast('⚠️ 找不到原本的便利貼，請從設計大師重新開始'); return; }
    setTypoSession({ noteId, cfg, model, jobs, board });
    // 設定同步回便利貼（參考圖不存；「幫我想」的方向不覆蓋自己挑的風格）
    const dmPrev = (designMasterStates[noteId] ?? (el as NoteElement | TextElement).designMaster) as DesignMasterPersistState | undefined;
    const prevStyleIds: string[] = dmPrev?.configs?.typography?.styleIds ?? [];
    const saved = persistableTypography(cfg.entry === 'manual' ? cfg : { ...cfg, styleIds: prevStyleIds });
    setDesignMasterStates(prev => prev[noteId] ? { ...prev, [noteId]: { ...prev[noteId], configs: { ...prev[noteId].configs, typography: saved } } } : prev);
    const dm = (el as NoteElement | TextElement).designMaster;
    if (dm && (el.type === 'note' || el.type === 'text')) updateElements({ ...el, designMaster: { ...dm, configs: { ...dm.configs, typography: saved } } } as NoteElement | TextElement);
    const isNb3 = model === 'nano-banana-3';
    await generateImageJobs(
      jobs.map(j => ({ prompt: j.prompt, refImage: j.ref === 'user' ? cfg.refImage : j.ref === 'pick' ? pickImage : j.styleRefUrl })),
      {
        model: isNb3 ? 'gemini' : model,
        geminiModel: isNb3 ? GEMINI_IMAGE_MODEL.nb3 : undefined,
        aspectRatio: aspectForTypography({ ...cfg, mode: board ? 'board2x2' : 'single' }),
        imageSize: '2K',
        transparent: cfg.background === 'transparent',
        autoDebg: cfg.background === 'transparent' || !atlasModelNativeAlpha(model),
      },
    );
  };
  const refRulesCache = useRef(new Map<string, { zh: string[]; en: string[] }>());
  /** 設計大師按「生成 4 款」 */
  const startTypography = async (noteId: string, cfg: TypographyConfig, model: string) => {
    if ([...cfg.styleIds, ...(cfg.classicStyleIds ?? [])].some(id => id.startsWith('lib:'))) await loadTypographyLibrary().catch(() => {});
    const nativeAlpha = model === 'nano-banana-3' || atlasModelNativeAlpha(model);
    if (cfg.entry === 'single') {
      // 照參考圖做：先讓文字模型寫出參考圖的造字規則（同一張圖只分析一次）
      if (cfg.refImage && !isClassicBoard(cfg)) {
        // 面板已分析過（使用者可能刪掉了幾條）就照面板的
        let rules = cfg.refRules ?? refRulesCache.current.get(cfg.refImage);
        if (!rules) {
          showToast('先分析參考圖的造字手法…');
          rules = (await analyzeReferenceLettering(cfg.refImage, effectiveApiKey || '')) ?? undefined;
          if (rules) refRulesCache.current.set(cfg.refImage, rules);
        }
        cfg = { ...cfg, refRules: rules };
      }
      await runTypographyJobs(noteId, cfg, model, compileClassicJobs(cfg, model, nativeAlpha), undefined, isClassicBoard(cfg));
      return;
    }
    await runTypographyJobs(noteId, cfg, model, compileProposalJobs(cfg, model, nativeAlpha));
  };
  const handleTypographyAction = async (a: TypographyResultAction) => {
    if (!typoSession || isGenerating || typoPlanning) return;
    const { noteId, model } = typoSession;
    let cfg: TypographyConfig = { ...typoSession.cfg, ...(a.kind === 'tweak' ? a.patch : {}) };
    const nativeAlpha = model === 'nano-banana-3' || atlasModelNativeAlpha(model);
    const pick = a.kind === 'another' ? undefined : generatedImages?.[a.index];
    // 選中的那張先放進畫布，免得被下一次結果蓋掉
    if (pick) await addGeneratedImageToCanvas(pick);
    setGeneratedImages(null);
    if (a.kind === 'another' && cfg.entry === 'single') {
      await runTypographyJobs(noteId, cfg, model, compileClassicJobs(cfg, model, nativeAlpha), undefined, isClassicBoard(cfg));
      return;
    }
    if (a.kind === 'another') {
      setTypoPlanning(true);
      showToast('AI 正在想新的 4 個方向…');
      try {
        const plan = await planProposal(cfg, effectiveApiKey || '', cfg.proposal);
        cfg = applyProposal(cfg, plan);
      } finally {
        setTypoPlanning(false);
      }
      await runTypographyJobs(noteId, cfg, model, compileProposalJobs(cfg, model, nativeAlpha));
      return;
    }
    const cell = typoSession.board ? (a.cell ?? 0) : undefined;
    const styleId = cell !== undefined
      ? classicStyles(cfg)[cell]?.id ?? cfg.styleIds[0]
      : typoSession.jobs.find(j => j.prompt === generatedImagesMetadata?.[a.index]?.prompt)?.styleId ?? cfg.styleIds[0];
    const jobs = compileRefineJobs(cfg, model, nativeAlpha, a.kind, styleId, a.kind === 'tweak' ? a.changes : [], cell, a.kind === 'finish' ? a.finish : undefined);
    await runTypographyJobs(noteId, cfg, model, jobs, pick);
  };
  // 結果視窗裡的圖都是這次標準字生成的才顯示延伸列
  const showTypographyPicker = !!typoSession && (generatedImages?.length ?? 0) > 0
    && (generatedImagesMetadata ?? []).every(m => typoSession.jobs.some(j => j.prompt === m.prompt));

  return (
    <>
    <main
        className={`relative w-screen h-screen bg-[#F5F5F7] font-sans text-[#1D1D1F] ${activeShapeTool || placingKind || activeLineTool ? 'cursor-crosshair' : ''}`}
        onClick={() => { setContextMenu(null); setShowStyleLibrary(false); }}
        onMouseDown={handleCanvasMouseDown}
        onMouseMove={handleCanvasMouseMove}
        onMouseUp={handleCanvasMouseUp}
    >
      <input type="file" accept="image/*" ref={imageInputRef} className="hidden" onChange={handleImageUpload} multiple />
      <input 
          type="file" 
          accept=".json" 
          ref={importInputRef} 
          className="hidden" 
          onChange={handleImportCanvasFile} 
      />

      {toastMessage && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-[9999]">
          <div className="px-6 py-3 bg-black/80 backdrop-blur-md text-white text-sm font-medium rounded-full shadow-lg animate-fade-in-down">
            {toastMessage}
          </div>
        </div>
      )}

      {/* 語意編輯器或設計大師開啟時隱藏功能助手 */}
      {!semanticEditorTarget && (
        <FloatingAssistant onCreateSticky={handleAiCreateSticky} onAskAI={handleAskAI} isHidden={isFocusMode || !!designMasterTargetId} />
      )}

      {showKeyModal && (
          <ApiKeyModal
              geminiKey={effectiveApiKey || ''}
              onSubmit={handleSaveManualKey}
              onClose={() => setShowKeyModal(false)}
              atlasKey={atlasApiKey || ''}
              onSubmitAtlas={handleSaveAtlasKey}
              falKey={falApiKey || ''}
              onSubmitFal={handleSaveFalKey}
          />
      )}

      {showSVGExportModal && (
          <SVGExportModal
              artboards={elements.filter(el => el.type === 'artboard') as any[]}
              allElements={elements}
              onClose={() => setShowSVGExportModal(false)}
          />
      )}

      {showClearConfirm && (
          <ClearStorageConfirmModal
              onExportBackup={() => { originalExportCanvas(); }}
              onClear={() => { clearStorage(); setShowClearConfirm(false); }}
              onClose={() => setShowClearConfirm(false)}
          />
      )}

      {!semanticEditorTarget && (
        <AppTopStatusBar
          isKeyValid={isKeyValid}
          generationModel={generationModel}
          imageModel={imageModel}
          textModel={textModel}
          storageStatus={storageStatus}
          onOpenKeyModal={() => setShowKeyModal(true)}
        />
      )}

      {/* ── 生成意圖 Modal ── */}
      {intentModal && (
        <GenerationIntentModal
          intentModal={intentModal}
          intentText={intentText}
          onChangeIntentText={setIntentText}
          onClose={() => setIntentModal(null)}
          onSkip={() => {
            const { elements: els, count } = intentModal;
            setIntentModal(null);
            const seedParam = useCustomSeed && customSeedValue !== '' ? Number(customSeedValue) : undefined;
            handleGenerate(els, count, undefined, undefined, false, undefined, undefined, undefined, undefined, undefined, seedParam);
          }}
          onConfirm={() => {
            const { elements: els, count } = intentModal;
            setIntentModal(null);
            const seedParam = useCustomSeed && customSeedValue !== '' ? Number(customSeedValue) : undefined;
            handleGenerate(els, count, intentText.trim() || undefined, undefined, false, undefined, undefined, undefined, undefined, undefined, seedParam);
          }}
        />
      )}

      {/* ── 存檔確認 Modal ── */}
      {saveConfirmOpen && (
        <SaveConfirmModal
          currentFileName={currentFileName}
          onClose={() => setSaveConfirmOpen(false)}
          onDiscard={handleSaveConfirmDiscard}
          onProceed={handleSaveConfirmProceed}
        />
      )}

      {showStyleLibrary && (
        <StyleLibraryPanel
          stylePresets={STYLE_PRESETS}
          position={styleLibPos}
          isDragging={styleLibDragging}
          selectedElementIds={selectedElementIds}
          onStartDrag={(e) => {
            e.preventDefault();
            styleLibDragOffRef.current = { x: e.clientX - styleLibPos.x, y: e.clientY - styleLibPos.y };
            setStyleLibDragging(true);
          }}
          onClose={() => setShowStyleLibrary(false)}
          onApplyStyle={handlePasteStyle}
        />
      )}

      <InfiniteCanvas 
        ref={canvasApiRef}
        elements={elements} 
        selectedElementIds={isFocusMode ? [] : selectedElementIds}
        onSelectElement={handleSelectElement}
        onMarqueeSelect={handleMarqueeSelect}
        onUpdateElement={updateElements}
        onInteractionStart={beginTransform}
        onInteractionEnd={handleInteractionEnd}
        setResetViewCallback={getResetViewCallback} 
        onGenerate={handleGenerateWithIntent}
        onContextMenu={handleContextMenu}
        onEditDrawing={handleEditDrawing}
        onOpenNodeWorkflow={setActiveNodeGroupId}
        onCopySelection={copySelection}
        onPasteSelection={pasteSelection}
        onDuplicateSelection={duplicateSelection}
        onDuplicateInPlace={duplicateInPlace}
        imageStyle={imageStyle}
        onSetImageStyle={setImageStyle}
        imageAspectRatio={imageAspectRatio}
        onSetImageAspectRatio={setImageAspectRatio}
        imageSize={imageSize}
        onSetImageSize={setImageSize}
        gptQuality={gptQuality}
        onSetGptQuality={setGptQuality}
        gptAdvanced={gptAdvanced}
        onSetGptAdvanced={setGptAdvanced}
        preserveTransparency={preserveTransparency}
        onSetPreserveTransparency={setPreserveTransparency}
        useCustomSeed={useCustomSeed}
        onSetUseCustomSeed={setUseCustomSeed}
        customSeedValue={customSeedValue}
        onSetCustomSeedValue={setCustomSeedValue}
        generationModel={generationModel}
        onSetGenerationModel={handleSetGenerationModel}
        imageModel={imageModel}
        onSetImageModel={handleSetImageModel}
        textModel={textModel}
        onSetTextModel={handleSetTextModel}
        hasAtlasKey={!!atlasApiKey}
        hasFalKey={!!falApiKey}
        onBiRefNetRemoveBackground={handleBiRefNetRemoveBackground}
        onAtlasRemoveBackground={undefined}
        outpaintingState={outpaintingState}
        onUpdateOutpaintingFrame={handleUpdateOutpaintingFrame}
        onCancelOutpainting={handleCancelOutpainting}
        onOutpaintingGenerate={handleOutpaintingGenerate}
        onAutoPromptGenerate={handleAutoPromptGenerate}
        stylePresets={STYLE_PRESETS}
        onCameraAngle={handleCameraAngle}
        onRemoveBackground={handleRemoveBackground}

        onUpdateMultipleElements={updateMultipleElements}
        onAlign={alignElements}
        onHarmonize={handleHarmonize}
        isGenerating={isGenerating}
        generatingElementIds={generatingElementIds}
        generatingLabels={generatingLabels}
        generatingProgress={genProgress}
        generatingOpType={genOpType}
        croppingElementId={croppingElementId}
        onCancelCrop={handleCancelCrop}
        onApplyCrop={handleApplyCrop}
        interactionMode={interactionMode}
        activeShapeTool={activeShapeTool}
        placingElement={!!placingKind || !!activeLineTool}
        onUpscale={handleAIUpscale}
        onLocalUpscale={handleLocalUpscale}
        onLocalRemoveBackground={handleLocalRemoveBackground}
        onDragStart={() => setIsDraggingOnCanvas(true)}
        onDragEnd={() => setIsDraggingOnCanvas(false)}
        activeGuidelines={activeGuidelines}
        showImageSizes={showImageSizes}
        snapToObjects={snapToObjects}
      />

      {!isFocusMode && !semanticEditorTarget && (
        <DraggableToolbar
            selectedElement={elements.find(e => e.id === selectedElementIds[0])}
            onAddNote={() => handleStartPlacing('note')}
            notePlacing={placingKind === 'note'}
            textPlacing={placingKind === 'text'}
            onAddText={() => handleStartPlacing('text')}
            onAddArrow={(config) => handleSelectLineTool(config ?? {})}
            onAddDrawing={() => addDrawing()}
            onAddImage={() => triggerImageUpload()}
            onAddFrame={(ratioLabel, ratioValue) => addFrame(ratioLabel, ratioValue)}
            onUndo={undo}
            onRedo={redo}
            canUndo={canUndo}
            canRedo={canRedo}
            onDuplicate={duplicateSelection}
            onOpenStyleLibrary={() => setShowStyleLibrary(!showStyleLibrary)}
            hasSelection={selectedElementIds.length > 0}
            isProcessing={selectedElementIds.some(id => generatingElementIds.includes(id))}
            onCrop={handleStartCrop}
            canCrop={selectedElementIds.length === 1 && elements.find(e => e.id === selectedElementIds[0])?.type === 'image'}
            interactionMode={interactionMode}
            onSetInteractionMode={setInteractionMode}
            onSelectShapeTool={handleSelectShapeTool}
            onExportCanvas={handleExportCanvas}
            onImportCanvas={triggerImportCanvas}
            onSaveFile={handleSaveFileWithConfirm}
            onSaveAsFile={handleSaveAsFile}
            onOpenFile={triggerImportCanvas}
            currentFileName={currentFileName}
            isFileSystemSupported={isFileSystemSupported}
            onAddArtboard={(preset) => addArtboard(preset, getCenterOfViewport())}
            generationModel={generationModel}
            onSetGenerationModel={handleSetGenerationModel}
            hasAtlasKey={!!atlasApiKey}
        />
      )}
      
      {!isFocusMode && !semanticEditorTarget && (
        <LayerPanel
            elements={elements}
            selectedElementIds={selectedElementIds}
            onSelect={handleLayerPanelSelect}
            onToggleVisibility={handleToggleVisibility}
            onToggleLock={handleToggleLock}
            onToggleGroupVisibility={handleToggleGroupVisibility}
            onToggleGroupLock={handleToggleGroupLock}
            onReorder={handleLayerDragDrop}
            onReorderGroup={handleGroupLayerDragDrop}
            onRename={handleRename}
            onGroup={handleGroup}
            onUngroup={handleUngroup}
            onDelete={handleDeleteLayerWithCache}
            onMerge={handleMergeLayersOverride}
            onExportMultiple={handleLayerPanelExport}
            isDraggingOnCanvas={isDraggingOnCanvas}
        />
      )}

      {!isFocusMode && selectedTextElement && (
          <TextPropertyPanel
             element={selectedTextElement}
             onUpdate={handleUpdateTextElement}
             onSnapshot={handleSnapshotTextElement}
             onClose={() => setSelectedElementIds([])}
          />
      )}

      {!isFocusMode && selectedShapeElement && (
          <ShapePropertyPanel
             element={selectedShapeElement}
             onUpdate={handleUpdateShapeElement}
             onClose={() => setSelectedElementIds([])}
          />
      )}

      {!isFocusMode && selectedArrowElement && (
          <ArrowPropertyPanel
             element={selectedArrowElement}
             onUpdate={handleUpdateArrowElement}
             onClose={() => setSelectedElementIds([])}
          />
      )}

      {!isFocusMode && !semanticEditorTarget && artboardForPanel && (
          <ArtboardPanel
              element={artboardForPanel}
              onUpdate={(updates) => setElements(prev => prev.map(el =>
                  el.id === artboardForPanel.id ? { ...el, ...updates } : el
              ))}
              onExport={(settings) => downloadArtboard(artboardForPanel, elements, settings)}
              onEstimateSize={estimateArtboardExportSize}
              exportFocusSignal={artboardExportSignal}
              onExportPDF={(textMode) => {
                  const selectedArtboards = selectedElements
                      .filter((el): el is ArtboardElement => el.type === 'artboard')
                      .sort((a, b) => b.zIndex - a.zIndex);
                  const artboardsToExport = selectedArtboards.length > 0
                      ? selectedArtboards
                      : [artboardForPanel];
                  const filename = artboardsToExport.length === 1
                      ? (artboardsToExport[0].artboardName || 'YOHAKU-export')
                      : 'YOHAKU-artboards';
                  void exportArtboardsAsPDF(artboardsToExport, elements, filename, textMode)
                      .then(() => showToast(textMode === 'outlines'
                          ? '已匯出文字外框 PDF'
                          : '已匯出可編輯文字 PDF'))
                      .catch(error => {
                          console.error('PDF export failed:', error);
                          showToast('PDF 匯出失敗，請稍後再試');
                      });
              }}
              onExportSVG={() => setShowSVGExportModal(true)}
              onClose={() => setSelectedElementIds([])}
              selectedArtboardCount={selectedElements.filter(el => el.type === 'artboard').length}
              onBatchExport={(settings) => {
                  const artboardsToExport = selectedElements
                      .filter((el): el is ArtboardElement => el.type === 'artboard')
                      .sort((a, b) => b.zIndex - a.zIndex);
                  downloadMultipleArtboards(artboardsToExport, elements, settings);
              }}
          />
      )}

      {isGenerating && generatingElementIds.length === 0 && (
        <div className="fixed top-0 left-0 right-0 z-[6000] pointer-events-none">
          <div className="h-[3px] w-full animate-progress-bar" />
          <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-black/75 text-white text-xs font-medium px-3 py-1 rounded-full backdrop-blur-sm whitespace-nowrap shadow-lg">
            AI 正在生圖...
          </div>
        </div>
      )}

      {generatedImages && generatedImages.length > 0 && (
        <GeneratedResultsModal
          generatedImages={generatedImages}
          generatedImagesMetadata={generatedImagesMetadata}
          logoBgProcessedRef={logoBgProcessedRef}
          onClose={() => setGeneratedImages(null)}
          onAddToCanvas={addGeneratedImageToCanvas}
          onDownload={downloadGeneratedImage}
          typography={showTypographyPicker && typoSession ? { cfg: typoSession.cfg, busy: isGenerating || typoPlanning, classic: typoSession.cfg.entry === 'single', board: typoSession.board, cellNames: typoSession.board ? classicStyles(typoSession.cfg).map(st => st.name) : undefined, onAction: a => { void handleTypographyAction(a); } } : null}
        />
      )}
      
      {editingDrawing && (
        <DrawingModal 
          element={editingDrawing}
          onSave={handleSaveDrawing}
          onClose={() => setEditingDrawing(null)}
        />
      )}

      {editingImage && (
        <ImageEditModal
          element={editingImage}
          onSave={handleSaveImageEdit}
          onClose={() => setEditingImage(null)}
          apiKey={effectiveApiKey}
          imageModel={imageModel}
          atlasKey={atlasApiKey}
          canvasImages={elements
            .filter(el => el.type === 'image' && el.id !== editingImage.id && (el as any).src?.startsWith('data:'))
            .map(el => ({ id: el.id, src: (el as any).src, name: el.name }))}
        />
      )}

      {activeNodeGroup && (
        <NodeWorkflowOverlay
          element={activeNodeGroup}
          onClose={handleCloseNodeWorkflow}
          onImportOutput={handleImportNodeWorkflowOutput}
          onDetachImage={handleDetachNodeImage}
          engine={{ geminiApiKey: effectiveApiKey, atlasApiKey, falApiKey, geminiImageModel: imageModel, generationModel, imageSize, imageAspectRatio, preserveTransparency }}
          onOutputChange={handleNodeWorkflowOutput}
          onInvalidateOutput={handleInvalidateNodeWorkflowOutput}
          onRunError={(msg) => showToast(`❌ ${msg}`)}
        />
      )}

      {crossPlatformTarget && (
        <CrossPlatformModal
          imageName={crossPlatformTarget.name}
          defaultModel={generationModel}
          hasAtlas={!!atlasApiKey}
          onGenerate={(platformIds, opts) => {
            const id = crossPlatformTarget.elementId;
            handleCrossPlatformAdapt(id, platformIds, opts).catch((e: any) =>
              showToast(`❌ 跨平台適配失敗：${e?.message?.slice(0, 60) || '未知錯誤'}`)
            );
          }}
          onClose={() => setCrossPlatformTarget(null)}
        />
      )}

      {brandKitTarget && (
        <BrandKitModal
          imageName={brandKitTarget.name}
          hasAtlas={!!atlasApiKey}
          onGenerate={(brief, model, resolution, selectedAssetIds, customSeed) => {
            const id = brandKitTarget.elementId;
            handleExtendBrandKit(id, brief, model, resolution, selectedAssetIds, customSeed).catch((e: any) =>
              showToast(`❌ 品牌視覺延伸失敗：${e?.message?.slice(0, 60) || '未知錯誤'}`)
            );
          }}
          onClose={() => setBrandKitTarget(null)}
        />
      )}

      {productMarketingTarget && (
        <ProductMarketingModal
          imageName={productMarketingTarget.name}
          hasAtlas={!!atlasApiKey}
          onGenerate={(brief, model, resolution, selectedRecipeIds, platformId, customSeed) => {
            const id = productMarketingTarget.elementId;
            handleProductMarketingSet(id, brief, model, resolution, selectedRecipeIds, platformId, customSeed).catch((e: any) =>
              showToast(`❌ 產品行銷組圖生成失敗：${e?.message?.slice(0, 60) || '未知錯誤'}`)
            );
          }}
          onClose={() => setProductMarketingTarget(null)}
        />
      )}

      {downloadTargetIds && downloadTargets.length > 0 && (
        <ImageDownloadModal elements={downloadTargets} onClose={() => setDownloadTargetIds(null)} showToast={showToast} />
      )}

      {magicLayerTargetId && (
        <MagicLayerModal
          defaultModel={(() => {
            // 沿用上次在魔法分層選的模型；需要 Atlas 的模型在沒有 Atlas Key 時不沿用
            const saved = localStorage.getItem('yohaku_magic_layer_model') as MagicLayerModel | null;
            const known = ['gemini', 'nano-banana-3', 'gpt-image-2', 'seedream-v5-pro', 'gpt-image-2.5-sunburst', 'gpt-image-2.5-flare', 'gpt-image-2.6-sunburst', 'gpt-image-2.6-flare'];
            if (saved && known.includes(saved) && (saved === 'gemini' || saved === 'nano-banana-3' || atlasApiKey)) return saved;
            return (generationModel === 'seedream-v5-pro' || generationModel === 'gpt-image-2' || atlasModelSupportsTransparency(generationModel))
              ? generationModel as MagicLayerModel
              : atlasApiKey ? 'gpt-image-2' : 'gemini';
          })()}
          hasAtlasKey={!!atlasApiKey}
          imageSrc={(elements.find(element => element.id === magicLayerTargetId && element.type === 'image') as ImageElement | undefined)?.src ?? ''}
          onAddLayer={async request => {
            const target = elements.find(element => element.id === magicLayerTargetId && element.type === 'image') as ImageElement | undefined;
            if (!target) throw new Error('找不到要分層的圖片');
            if (!effectiveApiKey) {
              setShowKeyModal(true);
              throw new Error('需要 Gemini API Key 才能追加圖層');
            }
            return describeMagicLayerRegion(target.src, effectiveApiKey, request);
          }}
          onClose={() => setMagicLayerTargetId(null)}
          onAnalyze={async (options: MagicLayerOptions) => {
            const target = elements.find(element => element.id === magicLayerTargetId && element.type === 'image') as ImageElement | undefined;
            if (!target) throw new Error('找不到要分層的圖片');
            if (!effectiveApiKey) {
              setShowKeyModal(true);
              throw new Error('需要 Gemini API Key 才能分析圖層');
            }
            return analyzeMagicLayerPlan(target.src, effectiveApiKey, options);
          }}
          onStart={(options: MagicLayerOptions) => {
            const targetId = magicLayerTargetId;
            setMagicLayerTargetId(null);
            handleMagicLayer(targetId, options);
          }}
        />
      )}

      {contextMenu && (
        <ContextMenu
          menuData={contextMenu}
          onClose={() => setContextMenu(null)}
          actions={{
            addNote,
            addText,
            addArrow: (pos) => {
                addArrow({ x: pos.x, y: pos.y });
            },
            addDrawing,
            editDrawing: handleEditDrawing,
            startImageEdit: handleStartImageEdit,
            startOutpainting: handleStartOutpainting,
            createNodeWorkflow: handleCreateNodeWorkflow,
            addImage: triggerImageUpload,
            addFrame,
            deleteElement,
            bringToFront,
            bringForward,
            sendBackward,
            sendToBack,
            flipHorizontal: handleFlipHorizontal,
            flipVertical: handleFlipVertical,
            changeColor: handleColorChange,
            downloadImage: (elementId: string) => setDownloadTargetIds([elementId]),
            rasterizeImage,
            downloadImages: (elementIds: string[]) => setDownloadTargetIds(elementIds),
            copyStyle: handleCopyStyle,
            pasteStyle: (elementIds: string[]) => setStylePasteModal({ targetIds: elementIds }),
            copyTextStyle: handleCopyTextStyle,
            pasteTextStyle: handlePasteTextStyle,
            exportCanvas: handleExportCanvas,
            exportArtboard: (elementId: string) => {
                // 不直接下載：選取該工作區域並打開面板的匯出設定，讓使用者選格式／尺寸
                setSelectedElementIds([elementId]);
                setArtboardExportSignal(n => n + 1);
            },
            importCanvas: triggerImportCanvas,
            saveFile: handleSaveFileWithConfirm,
            saveAsFile: handleSaveAsFile,
            openFile: triggerImportCanvas,
            isFileSystemSupported,
            currentFileName,
            group: handleGroup,
            ungroup: handleUngroup,
            toggleLock: handleToggleLock,
            toggleVisibility: handleToggleVisibility,
            unlockAll: handleUnlockAll,
            showAll: handleShowAll,
            rasterizeText: handleRasterizeTextOverride,
            rasterizeShape: handleRasterizeShape,
            rasterizeArrow: handleRasterizeArrow,
            mergeLayers: handleMergeLayersOverride,
            extractPrompt: handleExtractPrompt,
            optimizeNotePrompt: handleOptimizeNotePrompt,
            designMaster: handleOpenDesignMaster,
            magicLayer: (elementId: string) => setMagicLayerTargetId(elementId),
            redoMagicLayer: handleRedoMagicLayer,
            semanticEditor: handleOpenSemanticEditor,
            ocrConvert: handleOCRConvert,
            splitSticker: handleSplitSticker,
            crossPlatformAdapt: handleOpenCrossPlatform,
            extendBrandKit: handleOpenBrandKit,
            productMarketingSet: handleOpenProductMarketing,
            clearStorage: () => setShowClearConfirm(true),
            toggleSnapToObjects,
            toggleShowImageSizes,
            resizeImage: (elementId: string) => setResizeImageTargetId(elementId),
            setNoteSizeMode: (elementId, mode) => {
              setElements(prev => prev.map(item => {
                if (item.id !== elementId || item.type !== 'note') return item;
                const note = { ...item, sizeMode: mode } as NoteElement;
                return mode === 'auto-height' ? resizeNoteToContent(note) : note;
              }));
            },
          }}
          canChangeColor={canChangeColor}
          elementType={contextMenuElement?.type || null}
          hasCopiedStyle={!!copiedStyle}
          hasCopiedTextStyle={!!copiedTextStyle}
          selectionCount={selectedElementIds.length}
          selectedElementIds={selectedElementIds}
          isGrouped={!!isGrouped}
          isLocked={isLocked}
          isVisible={isVisible}
          hasLockedElements={elements.some(el => el.isLocked)}
          hasHiddenElements={elements.some(el => !el.isVisible)}
          snapToObjects={snapToObjects}
          showImageSizes={showImageSizes}
          selectedElement={contextMenuElement || undefined}
        />
      )}

      {resizeImageTargetId && (() => {
        const el = elements.find(e => e.id === resizeImageTargetId);
        if (!el) return null;
        return (
          <ImageResizeModal
            element={el}
            onResize={handleResizeElement}
            onClose={() => setResizeImageTargetId(null)}
          />
        );
      })()}

      {stylePasteModal && copiedStyle && (
        <StylePasteModal
          analysis={copiedStyle.analysis}
          onApply={(selectedKeys) => {
            handleApplyStyle(stylePasteModal.targetIds, selectedKeys);
            setStylePasteModal(null);
          }}
          onClose={() => setStylePasteModal(null)}
        />
      )}

      {designMasterTargetId && (() => {
        const el = elements.find(e => e.id === designMasterTargetId);
        if (!el || (el.type !== 'note' && el.type !== 'text')) return null;
        const content = el.type === 'note' ? (el as NoteElement).content : (el as TextElement).text;
        return (
          <DesignMasterPanel
            noteContent={content || ''}
            isGenerating={isGenerating}
            generationModel={generationModel}
            hasAtlasKey={!!atlasApiKey}
            apiKey={effectiveApiKey}
            showToast={showToast}
            onClose={() => setDesignMasterTargetId(null)}
            onTypographyGenerate={(cfg, m) => { setDesignMasterTargetId(null); void startTypography(el.id, cfg, m); }}
            onGenerate={(prompt, count, model, autoRemoveBg, aspect, imageSizeOverride, refStyleIndex, refStyleScope, stickerDebgBorder, customSeed) => {
              setDesignMasterTargetId(null);
              // 設計大師的「Nano Banana 3」＝ Gemini 路徑＋指定生圖模型（不改全域設定）
              const isNb3 = model === 'nano-banana-3';
              handleGenerate([el], count, prompt, isNb3 ? 'gemini' : model, autoRemoveBg, aspect, imageSizeOverride, refStyleIndex, refStyleScope, stickerDebgBorder, customSeed, false, isNb3 ? GEMINI_IMAGE_MODEL.nb3 : undefined);
            }}
            onGenerateBrandKit={(brief, model, resolution) => {
              setDesignMasterTargetId(null);
              handleLogoBrandKit(el.id, brief, model === 'nano-banana-3' ? 'gemini' : model, resolution).catch(e =>
                showToast(`❌ 品牌套件生成失敗：${e?.message?.slice(0, 60) || '未知錯誤'}`)
              );
            }}
            referenceImages={el.type === 'note' ? (el as NoteElement).referenceImages : undefined}
            referenceMode={el.type === 'note' ? (el as NoteElement).referenceMode : undefined}
            referenceRoles={el.type === 'note' ? (el as NoteElement).referenceRoles : undefined}
            referencePrimaryIndex={el.type === 'note' ? (el as NoteElement).referencePrimaryIndex : undefined}
            onUpdateReferenceImages={el.type === 'note' ? (refs) => {
              setElements(prev => prev.map(item =>
                item.id === el.id && item.type === 'note'
                  ? ((item.sizeMode ?? 'auto-height') === 'auto-height'
                    ? resizeNoteToContent({ ...item, referenceImages: refs } as NoteElement)
                    : { ...item, referenceImages: refs })
                  : item
              ));
            } : undefined}
            onUpdateReferenceSettings={el.type === 'note' ? (settings) => {
              setElements(prev => prev.map(item =>
                item.id === el.id && item.type === 'note'
                  ? { ...item, ...settings }
                  : item
              ));
            } : undefined}
            initialState={designMasterStates[el.id] ?? (el as NoteElement | TextElement).designMaster as DesignMasterPersistState | undefined}
            onPersistState={(s) => {
              // 記住這張便利貼的設定（下次重複進入還原）
              setDesignMasterStates(prev => ({ ...prev, [el.id]: s }));
              // 同步：把便利貼提示詞改成設計大師內編輯後的內容（避免回畫布後提示詞消失）
              // 設定也寫進元素本身，重新整理後還在
              if (el.type === 'note') updateElements({ ...(el as NoteElement), content: s.content, designMaster: s });
              else updateElements({ ...(el as TextElement), text: s.content, designMaster: s });
            }}
          />
        );
      })()}

      {isDraggingOver && (
        <ImageDropOverlay />
      )}
    </main>

    {/* ── Semantic Editor（全螢幕 overlay）── */}
    {semanticEditorTarget && (
      <SemanticEditorView
        originalBase64={semanticEditorTarget.src}
        imageName={semanticEditorTarget.name}
        onClose={handleCloseSemanticEditor}
        initialState={savedSemanticStates[semanticStateKey(semanticEditorTarget)]}
        onImportToCanvas={(compositeBase64, currentState) => {
          // 新增到畫布（原圖右側）
          const origEl = elements.find(
            e => e.type === 'image' && (e as ImageElement).src === semanticEditorTarget!.src
          ) as ImageElement | undefined;

          const newId = `semantic_result_${Date.now()}`;
          const newEl: ImageElement = {
            id:       newId,
            type:     'image',
            src:      compositeBase64,
            name:     `${semanticEditorTarget!.name} (編輯版)`,
            position: origEl
              ? { x: origEl.position.x + (origEl.width ?? 400) + 40, y: origEl.position.y }
              : { x: 200, y: 200 },
            width:    origEl?.width  ?? 400,
            height:   origEl?.height ?? 400,
            rotation: 0,
            // 用實際最大 zIndex+1（length+1 在 zIndex 有跳號時會偏低 → 新元素沉底）
            zIndex:   (elements.length ? Math.max(...elements.map(e => e.zIndex || 0)) : 0) + 1,
            isVisible: true,
            isLocked:  false,
            groupId:   null,
            opacity:   1,
          };
          setElements(prev => [...prev, newEl]);
          cacheImage(newId, compositeBase64);

          // 儲存當前編輯狀態（記憶體 + ImageElement 持久化）
          if (currentState && semanticEditorTarget) {
            const key = semanticStateKey(semanticEditorTarget);
            setSavedSemanticStates(prev => ({ ...prev, [key]: currentState }));
            syncSemanticStateToElement(semanticEditorTarget.elementId, currentState);
          }

          // 只顯示 toast，不關閉編輯器
          showToast('✅ 已匯入畫布！可繼續在此編輯');
        }}
        onImportLayersToCanvas={(smartLayers) => {
          // 找到原圖在畫布上的 ImageElement（用來計算原位座標）
          const origEl = elements.find(
            e => e.type === 'image' && (e as ImageElement).src === semanticEditorTarget!.src
          ) as ImageElement | undefined;
          if (!origEl) return;

          const origLeft = origEl.position.x - origEl.width  / 2;
          const origTop  = origEl.position.y - origEl.height / 2;

          const baseZ = Math.max(
            0,
            ...elements.filter(element => element.type !== 'artboard').map(element => element.zIndex),
          ) + 1;
          const newEls: ImageElement[] = smartLayers.map((layer, i) => {
            // cropRatio 是 0–1，相對原圖尺寸
            const layerW = Math.round(layer.cropRatio.w * origEl.width);
            const layerH = (layer.pixelWidth && layer.pixelHeight && layerW > 0)
              ? Math.round(layerW * layer.pixelHeight / layer.pixelWidth)
              : Math.round(layer.cropRatio.h * origEl.height);
            // 在畫布上的中心點
            const cx = origLeft + layer.cropRatio.x * origEl.width + layerW / 2;
            const cy = origTop  + layer.cropRatio.y * origEl.height + layerH / 2;
            const id  = `sem_layer_${Date.now()}_${i}`;
            return {
              id,
              type: 'image',
              src:  layer.base64,
              name: layer.name,
              position: { x: cx, y: cy },
              width:    layerW,
              height:   layerH,
              rotation: 0,
              zIndex:   baseZ + i,
              isVisible: true,
              isLocked:  false,
              groupId:   null,
              opacity:   1,
            } as ImageElement;
          });

          setElements(prev => [...prev, ...newEls]);
          newEls.forEach(el => { if (el.src.startsWith('data:')) cacheImage(el.id, el.src); });
        }}
        geminiApiKey={effectiveApiKey || undefined}
        atlasApiKey={atlasApiKey || undefined}
        falApiKey={falApiKey || undefined}
        imageModel={imageModel}
      />
    )}
    </>
  );
};

export default App;
