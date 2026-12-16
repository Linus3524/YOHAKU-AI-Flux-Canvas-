import { useCallback, useEffect, type MutableRefObject } from 'react';
import { TRANSPARENT_PLACEHOLDER_SRC } from '../utils/imageFormat';
import { analyzeImagePrompt } from '../utils/ImageAnalysisService';
import { downloadImageAsBase64 } from '../utils/atlasImage';
import { cacheImage } from '../utils/imageCache';
import { birefnetRemoveBg } from '../utils/geminiLayer';
import { DEFAULT_MAGIC_LAYER_OPTIONS, gptLayerSegment, magicLayerNeedsBackground, type MagicLayerModel, type MagicLayerOptions, type MagicLayerPlanItem } from '../utils/gptLayerSplit';
import type { LayerResult } from '../utils/falImage';
import { nb3SplitToLayerResults, nb3RequestCount, NB3_MIN_FOREGROUND, NB3_MAX_FOREGROUND } from '../ai/pipelines/nanoBanana3';
import { GEMINI_IMAGE_MODEL } from '../ai/geminiImageModels';
import { detectTextBlocks } from '../utils/ocrService';
import { splitStickerCollectionDetailed } from '../utils/imageProcessing';
import { rasterizeTextElement } from '../utils/textRasterize';
import type { CanvasElement, ImageElement, NoteElement, TextElement } from '../types';

type ElementSetter = (
  updater: CanvasElement[] | ((prev: CanvasElement[]) => CanvasElement[]),
  options?: { addToHistory?: boolean }
) => void;

/**
 * 交給 Nano Banana 3 拆層的每層描述：名稱＋成員（＋沒有編號框時才附文字位置）。
 * 只給名稱的話 NB3 不知道每層該包含什麼，容易多回一張「整組合併」的層。
 * 位置改由第二張輸入圖上的編號框表達（nb3SplitToLayerResults 的 boxes）；
 * 補邊後文字百分比會跟模型看到的畫面對不上，所以有框時就不再寫位置。
 */
const nb3LayerLabel = (item: MagicLayerPlanItem, withBox = true): string => {
  const name = item.labelEn || item.label;
  // 成員要完整列出（含與層名同名的那個），否則「人物（只包含：咖啡杯）」會讓模型只拆杯子
  const members = (item.members?.map(m => m.labelEn || m.label) ?? item.memberLabels ?? []).filter(Boolean);
  const pct = (v: number) => Math.round(v * 100);
  const b = item.bbox;
  const region = b && !withBox ? `, located around x ${pct(b.x)}–${pct(b.x + b.w)}%, y ${pct(b.y)}–${pct(b.y + b.h)}%` : '';
  return `"${name}"${members.length > 1 ? ` (contains only: ${members.join(', ')})` : ''}${region}`;
};

/** 魔法分層圖層在畫布上的尺寸與落點（相對原圖）。首次放置與單層重做共用，確保兩邊算法一致。 */
const computeMagicLayerBox = (layer: LayerResult, srcW: number, srcH: number, preservePosition: boolean) => {
  const bboxX = layer.bbox?.x ?? layer.cropRatioX;
  const bboxY = layer.bbox?.y ?? layer.cropRatioY;
  const bboxRatioW = layer.bboxW ?? layer.cropRatioW;
  const bboxRatioH = layer.bboxH ?? layer.cropRatioH;
  const unionLeft = Math.max(0, Math.min(bboxX, layer.cropRatioX));
  const unionTop = Math.max(0, Math.min(bboxY, layer.cropRatioY));
  const unionRight = Math.min(1, Math.max(bboxX + bboxRatioW, layer.cropRatioX + layer.cropRatioW));
  const unionBottom = Math.min(1, Math.max(bboxY + bboxRatioH, layer.cropRatioY + layer.cropRatioH));
  const naturalRatio = layer.pixelWidth && layer.pixelHeight ? layer.pixelWidth / layer.pixelHeight : layer.cropRatioH > 0 ? layer.cropRatioW / layer.cropRatioH : 1;
  const bboxW = Math.max(1, (unionRight - unionLeft) * srcW);
  const bboxH = Math.max(1, (unionBottom - unionTop) * srcH);
  let width = Math.round(layer.cropRatioW * srcW);
  let height = Math.round(width / naturalRatio);
  if (preservePosition) {
      width = bboxW;
      height = width / naturalRatio;
      if (height > bboxH) { height = bboxH; width = height * naturalRatio; }
  }
  return {
      width, height, unionLeft, unionTop, bboxW, bboxH,
      centerRX: (unionLeft + unionRight) / 2,
      centerRY: (unionTop + unionBottom) / 2,
  };
};

/**
 * 用 Nano Banana 3 重做單一圖層。NB3 一次至少要拆前景 2 層：
 *  - 前景層：拆成「目標物件」＋「其他所有前景」，只取目標
 *  - 背景層：照原規劃再拆一次（數量不在 2–5 時改成兩大組），只取補好的背景
 */
async function redoLayerWithNb3(
  src: string,
  apiKey: string,
  items: MagicLayerPlanItem[],
  isBackground: boolean,
): Promise<LayerResult> {
  const engine = { apiKey, model: GEMINI_IMAGE_MODEL.nb3 };
  if (isBackground) {
    const labels = items.length >= NB3_MIN_FOREGROUND && items.length <= NB3_MAX_FOREGROUND
      ? items.map(item => nb3LayerLabel(item))
      : ['"the main foreground subjects"', '"all other foreground elements and text"'];
    const boxes = labels.length === items.length ? items.map(item => item.bbox) : undefined;
    const res = await nb3SplitToLayerResults(src, engine, { labels, includeBackground: true, boxes });
    const bg = res.find(l => l.isBackground);
    if (!bg) throw new Error('Nano Banana 3 未回傳背景');
    return bg;
  }
  const target = items[0];
  const res = await nb3SplitToLayerResults(src, engine, {
    labels: [nb3LayerLabel(target), '"every other foreground element in the image (people, objects, text, decorations) except the first layer"'],
    includeBackground: false,
    boxes: [target.bbox, undefined],
  });
  const hit = res.find(l => l.planIndex === 0);
  if (!hit) throw new Error(`Nano Banana 3 未拆出「${target.label}」`);
  return hit;
}

export const useAppAiActions = ({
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
}: {
  elements: CanvasElement[];
  selectedElementIds: string[];
  setElements: ElementSetter;
  showToast: (msg: string) => void;
  setShowKeyModal: (open: boolean) => void;
  setIsGenerating: (value: boolean) => void;
  setGeneratingElementIds: (ids: string[]) => void;
  setGeneratingLabels: (labels: Record<string, string>) => void;
  pauseAutoSave: () => void;
  resumeAutoSave: () => void;
  effectiveApiKey: string | null;
  atlasApiKey: string | null;
  falApiKey: string | null;
  imageModel: string;
  generationModel: string;
  zIndexCounter: MutableRefObject<number>;
  originalMergeLayers: () => void | Promise<void>;
}) => {
  // 與主畫布目前最大層級持續同步；長任務完成時不使用過期計數器。
  useEffect(() => {
      const nextTop = Math.max(0, ...elements.filter(element => element.type !== 'artboard').map(element => element.zIndex)) + 1;
      if (zIndexCounter.current < nextTop) zIndexCounter.current = nextTop;
  }, [elements, zIndexCounter]);

  // --- BiRefNet v2 去背 ---
  const handleBiRefNetRemoveBackground = useCallback(async (model: string = 'Matting') => {
      if (!falApiKey) { showToast('需要 fal.ai API Key，請在設定中輸入'); setShowKeyModal(true); return; }
      const targets = elements.filter(el => selectedElementIds.includes(el.id) && el.type === 'image') as ImageElement[];
      if (targets.length === 0) return;
      setIsGenerating(true);
      setGeneratingElementIds(targets.map(el => el.id));
      showToast(`🔍 BiRefNet v2 去背中（${model}）...`);
      try {
          for (const el of targets) {
              const result = await birefnetRemoveBg(el.src, falApiKey, model as any);
              setElements(prev => prev.map(e => e.id === el.id ? { ...e, src: result } : e));
              if (result.startsWith('data:')) cacheImage(el.id, result);
          }
          showToast('✅ BiRefNet 去背完成！');
      } catch (e: any) {
          showToast(`❌ BiRefNet 去背失敗：${e.message?.slice(0, 60) || '未知錯誤'}`);
      } finally {
          setIsGenerating(false);
          setGeneratingElementIds([]);
      }
  }, [falApiKey, elements, selectedElementIds, setElements, showToast, setShowKeyModal, setIsGenerating, setGeneratingElementIds]);


  // --- 魔法分層：語意提取 + 背景補圖（GPT Image 2 優先；無 Atlas Key 降級 Gemini）---
  const handleMagicLayer = useCallback(async (elementId: string, requestedOptions: MagicLayerOptions) => {
      let options = requestedOptions;
      const el = elements.find(e => e.id === elementId && e.type === 'image') as ImageElement | undefined;
      if (!el) return;

      let selectedModel: MagicLayerModel = options.model || (generationModel === 'seedream-v5-pro' ? 'seedream-v5-pro' : atlasApiKey ? 'gpt-image-2' : 'gemini');
      if (selectedModel !== 'gemini' && selectedModel !== 'nano-banana-3' && !atlasApiKey) {
          showToast('⚠️ 此分層模型需要 Atlas Cloud Key');
          setShowKeyModal(true);
          return;
      }
      if (!effectiveApiKey) {
          showToast('⚠️ 此分層模型需要 Gemini API Key 進行物件分析');
          setShowKeyModal(true);
          return;
      }
      const plan = options.plan;
      if (!plan) {
          showToast('⚠️ 找不到已確認的分層規劃，請重新分析');
          return;
      }
      // Nano Banana 3 一次只能拆前景 2–5 層；超出時 nb3SplitToLayerResults 會自動分批送出
      if (selectedModel === 'nano-banana-3') {
          const requests = nb3RequestCount(plan.layers.length);
          if (requests > 1) showToast(`ℹ️ ${plan.layers.length} 個物件超過 Nano Banana 3 單次上限，將分 ${requests} 次請求同時處理`);
      }
      // 透明底的原圖沒有背景可補：直接略過背景層，不佔一次生成、也不會多出一張白底。
      if (options.includeBackground && !(await magicLayerNeedsBackground(el.src, plan.layers))) {
          options = { ...options, includeBackground: false };
          if (plan.layers.length === 0) { showToast('⚠️ 原圖為透明背景且沒有前景圖層，沒有可拆的內容'); return; }
          showToast('ℹ️ 原圖為透明背景，已略過背景圖層');
      }
      setIsGenerating(true);
      const modeLabel = selectedModel === 'nano-banana-3' ? 'Nano Banana 3 原生拆層' : selectedModel === 'gpt-image-2.6-sunburst' ? 'GPT Image 2.6 Sunburst' : selectedModel === 'gpt-image-2.6-flare' ? 'GPT Image 2.6 Flare' : selectedModel === 'gpt-image-2.5-sunburst' ? 'GPT Image 2.5 Sunburst' : selectedModel === 'gpt-image-2.5-flare' ? 'GPT Image 2.5 Flare' : selectedModel === 'seedream-v5-pro' ? 'Seedream 5.0 Pro' : selectedModel === 'gpt-image-2' ? 'GPT Image 2' : 'Gemini';
      showToast(`✨ 魔法分層啟動中（${modeLabel}）...`);

      const taskIds = [...(options.includeBackground ? ['background'] : []), ...plan.layers.map(layer => layer.id)];
      const batchId = Date.now();
      const placeholderIds = new Map(taskIds.map((taskId, index) => [taskId, `${el.id}_magic_${batchId}_${index}`]));
      const taskIndex = new Map(taskIds.map((taskId, index) => [taskId, index]));
      const batchBaseZ = Math.max(
          zIndexCounter.current,
          Math.max(0, ...elements.filter(element => element.type !== 'artboard').map(element => element.zIndex)) + 1,
      );
      zIndexCounter.current = batchBaseZ + taskIds.length;
      const layerAreaLeft = options.autoArrange ? el.position.x + el.width / 2 + 30 : el.position.x - el.width / 2;
      const layerAreaTop = el.position.y - el.height / 2;
      const transparentPixel = TRANSPARENT_PLACEHOLDER_SRC;
      const placeholders: ImageElement[] = taskIds.map((taskId, index) => ({
          ...el,
          id: placeholderIds.get(taskId)!,
          src: transparentPixel,
          position: {
              x: layerAreaLeft + (index % 3) * Math.max(120, el.width * 0.34) + Math.max(100, el.width * 0.3) / 2,
              y: layerAreaTop + Math.floor(index / 3) * Math.max(100, el.height * 0.34) + Math.max(80, el.height * 0.3) / 2,
          },
          width: Math.max(100, el.width * 0.3),
          height: Math.max(80, el.height * 0.3),
          zIndex: batchBaseZ + index,
          name: taskId === 'background' ? '背景處理中' : `${plan.layers.find(layer => layer.id === taskId)?.label || '圖層'}處理中`,
          isLocked: true,
          magicLayer: undefined,
      }));
      pauseAutoSave();
      setElements(prev => [...prev, ...placeholders]);
      setGeneratingElementIds([elementId, ...placeholderIds.values()]);
      setGeneratingLabels(Object.fromEntries(placeholders.map((placeholder, index) => [placeholder.id, `等待中 0/${taskIds.length} · ${index + 1}`])));

      let completed = 0;
      let failed = 0;
      const failedLabels: string[] = [];
      const createLayerElement = (taskId: string, layer: LayerResult): ImageElement => {
          const index = taskIndex.get(taskId) ?? 0;
          const isBackground = !!layer.isBackground;
          const box = computeMagicLayerBox(layer, el.width, el.height, options.preservePosition);
          const { unionLeft, unionTop, bboxW, bboxH } = box;
          const width = isBackground ? el.width : box.width;
          const height = isBackground ? el.height : box.height;
          const gridColumn = index % 3;
          const gridRow = Math.floor(index / 3);
          const x = isBackground ? layerAreaLeft + el.width / 2 : options.preservePosition ? layerAreaLeft + unionLeft * el.width + bboxW / 2 : layerAreaLeft + gridColumn * (el.width * 0.38) + width / 2;
          const y = isBackground ? (options.autoArrange ? el.position.y : layerAreaTop + el.height / 2) : options.preservePosition ? layerAreaTop + unionTop * el.height + bboxH / 2 : layerAreaTop + gridRow * (el.height * 0.38) + height / 2;
          return { ...el, id: placeholderIds.get(taskId)!, src: layer.base64, position: { x, y }, width, height, zIndex: batchBaseZ + index, name: layer.name ? (layer.category ? `[${layer.category}] ${layer.name}` : layer.name) : `圖層 ${index + 1}`, isLocked: false,
              magicLayer: {
                  sourceId: el.id,
                  model: selectedModel,
                  highPrecisionEdge: options.highPrecisionEdge,
                  preservePosition: options.preservePosition,
                  isBackground,
                  items: isBackground ? plan.layers : plan.layers.filter(item => item.id === taskId),
                  placedWidth: width,
                  centerRX: !isBackground && options.preservePosition ? box.centerRX : undefined,
                  centerRY: !isBackground && options.preservePosition ? box.centerRY : undefined,
              },
          };
      };

      try {
          const callbacks = {
                  onLayerComplete: (taskId: string, layer: LayerResult) => {
                      completed += 1;
                      const completedElement = createLayerElement(taskId, layer);
                      setElements(prev => prev.map(item => item.id === completedElement.id ? completedElement : item), { addToHistory: false });
                      if (completedElement.src.startsWith('data:')) cacheImage(completedElement.id, completedElement.src);
                      setGeneratingElementIds([elementId, ...[...placeholderIds.values()].filter(id => id !== completedElement.id)]);
                      setGeneratingLabels(Object.fromEntries([...placeholderIds.values()].filter(id => id !== completedElement.id).map(id => [id, `已完成 ${completed}/${taskIds.length}`])));
                  },
                  onLayerFailed: (taskId) => {
                      failed += 1;
                      failedLabels.push(
                          taskId === 'background'
                              ? '背景'
                              : plan.layers.find(layer => layer.id === taskId)?.label || '未命名圖層',
                      );
                      const placeholderId = placeholderIds.get(taskId);
                      if (placeholderId) setElements(prev => prev.filter(item => item.id !== placeholderId), { addToHistory: false });
                  },
          };
          let layers: LayerResult[];
          if (selectedModel === 'nano-banana-3') {
              // 一次拆好 → 依規劃順序逐層回報，放置／標記沿用原本流程
              const nb3 = await nb3SplitToLayerResults(el.src, { apiKey: effectiveApiKey, model: GEMINI_IMAGE_MODEL.nb3 }, {
                  // 只給名稱的話 NB3 不知道每層該包含什麼，容易多回一張「整組合併」的層 →
                  // 一併告知成員與所在範圍（規劃的 bbox 是 0–1 比例）
                  labels: plan.layers.map(item => nb3LayerLabel(item)),
                  boxes: plan.layers.map(item => item.bbox),
                  includeBackground: options.includeBackground,
                  extraHint: options.customInstruction?.trim() || undefined,
              });
              const done = new Set<string>();
              for (const layer of nb3) {
                  const item = layer.isBackground ? undefined : plan.layers[layer.planIndex ?? -1];
                  const taskId = layer.isBackground ? 'background' : item?.id;
                  if (!taskId) continue;
                  done.add(taskId);
                  callbacks.onLayerComplete(taskId, { ...layer, name: item?.label ?? layer.name, category: item?.category });
              }
              for (const taskId of taskIds) if (!done.has(taskId)) callbacks.onLayerFailed(taskId);
              layers = nb3;
          } else {
              layers = await gptLayerSegment(
                  el.src,
                  effectiveApiKey,
                  selectedModel === 'gemini' ? undefined : atlasApiKey || undefined,
                  falApiKey || undefined,
                  (msg) => showToast(msg),
                  GEMINI_IMAGE_MODEL.flash, // 魔法分層的 Gemini 隔離／補背景固定用 Nano Banana 2.1，不跟生成選單連動
                  selectedModel === 'gemini' ? 'gpt-image-2' : selectedModel,
                  options,
                  callbacks,
              );
          }
          if (layers.length === 0) throw new Error('未收到任何圖層');
          const objectCount = layers.filter(l => !l.isBackground).length;
          const hasBg = layers.some(l => l.isBackground);
          // 失敗要指名道姓 —— 只報數字的話，「少一層」和「本來就只有那麼多」分不出來
          const failedNote = failed
              ? `；${failed} 層失敗（${failedLabels.slice(0, 3).join('、')}${failedLabels.length > 3 ? ` 等 ${failedLabels.length} 項` : ''}）`
              : '';
          showToast(`✅ 魔法分層完成！共 ${layers.length} 層：${objectCount} 個物件${hasBg ? ' + 補全背景' : ''}${failedNote}`);
      } catch (e: any) {
          setElements(prev => prev.filter(item => ![...placeholderIds.values()].includes(item.id) || item.type !== 'image' || item.src !== transparentPixel), { addToHistory: false });
          showToast(`❌ 魔法分層失敗：${e.message?.slice(0, 60) || '未知錯誤'}`);
      } finally {
          resumeAutoSave();
          setIsGenerating(false);
          setGeneratingElementIds([]);
          setGeneratingLabels({});
      }
  }, [atlasApiKey, effectiveApiKey, falApiKey, imageModel, generationModel, elements, setElements, showToast, setShowKeyModal, setIsGenerating, setGeneratingElementIds, setGeneratingLabels, pauseAutoSave, resumeAutoSave]);

  // --- 魔法分層：只重做其中一層（其他層與使用者之後的搬移、縮放都不動）---
  const handleRedoMagicLayer = useCallback(async (elementId: string) => {
      const layerEl = elements.find(e => e.id === elementId && e.type === 'image') as ImageElement | undefined;
      const info = layerEl?.magicLayer;
      if (!layerEl || !info || info.items.length === 0) return;
      const source = elements.find(e => e.id === info.sourceId && e.type === 'image') as ImageElement | undefined;
      if (!source) { showToast('⚠️ 找不到分層前的原圖（可能已刪除），無法重做此圖層'); return; }
      // Nano Banana 3 拆的層重做時也用 NB3（邊緣與質感跟同批一致）；失敗才退回 Gemini 逐物件分離（結果同樣對位）
      const isNb3 = info.model === 'nano-banana-3';
      const model = (isNb3 ? 'gemini' : info.model) as Exclude<MagicLayerModel, 'nano-banana-3'>;
      if (model !== 'gemini' && !atlasApiKey) { showToast('⚠️ 此分層模型需要 Atlas Cloud Key'); setShowKeyModal(true); return; }
      if (!effectiveApiKey) { showToast('⚠️ 重做圖層需要 Gemini API Key'); setShowKeyModal(true); return; }

      const label = info.isBackground ? '背景' : info.items[0].label;
      setIsGenerating(true);
      setGeneratingElementIds([elementId]);
      setGeneratingLabels({ [elementId]: '重做中' });
      showToast(`↻ 重做圖層「${label}」...`);
      pauseAutoSave();
      try {
          let nb3Result: LayerResult | undefined;
          if (isNb3) {
              try {
                  nb3Result = await redoLayerWithNb3(source.src, effectiveApiKey, info.items, !!info.isBackground);
              } catch (err) {
                  console.warn('[魔法分層] NB3 單層重做失敗，改用 Nano Banana 2.1', err);
                  showToast('⚠️ Nano Banana 3 重做失敗，改用 Nano Banana 2.1 重做此圖層');
              }
          }
          const layers = nb3Result ? [nb3Result] : await gptLayerSegment(
              source.src,
              effectiveApiKey,
              model === 'gemini' ? undefined : atlasApiKey || undefined,
              falApiKey || undefined,
              (msg) => showToast(msg),
              GEMINI_IMAGE_MODEL.flash, // 魔法分層的 Gemini 隔離／補背景固定用 Nano Banana 2.1，不跟生成選單連動
              model === 'gemini' ? 'gpt-image-2' : model,
              {
                  ...DEFAULT_MAGIC_LAYER_OPTIONS,
                  model,
                  highPrecisionEdge: !!info.highPrecisionEdge,
                  includeBackground: !!info.isBackground,
                  backgroundOnly: !!info.isBackground,
                  plan: { detectedObjectCount: info.items.length, targetForegroundCount: info.items.length, layers: info.items },
              },
          );
          const result = layers.find(layer => !!layer.isBackground === !!info.isBackground);
          if (!result) throw new Error('未收到圖層');
          setElements(prev => prev.map(item => {
              if (item.id !== elementId || item.type !== 'image') return item;
              if (info.isBackground) return { ...item, src: result.base64 };
              const preserve = info.preservePosition !== false;
              const box = computeMagicLayerBox(result, source.width, source.height, preserve);
              // 使用者在分層後可能縮放過這一層：沿用同樣的倍率，並依新舊裁切中心的差距微調位置。
              const userScale = info.placedWidth ? item.width / info.placedWidth : 1;
              const hasCenter = preserve && info.centerRX !== undefined && info.centerRY !== undefined;
              const position = hasCenter
                  ? {
                      x: item.position.x + (box.centerRX - info.centerRX!) * source.width * userScale,
                      y: item.position.y + (box.centerRY - info.centerRY!) * source.height * userScale,
                  }
                  : item.position;
              return {
                  ...item,
                  src: result.base64,
                  width: box.width * userScale,
                  height: box.height * userScale,
                  position,
                  magicLayer: {
                      ...info,
                      placedWidth: box.width,
                      centerRX: hasCenter ? box.centerRX : info.centerRX,
                      centerRY: hasCenter ? box.centerRY : info.centerRY,
                  },
              };
          }));
          if (result.base64.startsWith('data:')) cacheImage(elementId, result.base64);
          showToast(`✅ 圖層「${label}」已重做`);
      } catch (e: any) {
          showToast(`❌ 重做圖層失敗：${e.message?.slice(0, 60) || '未知錯誤'}`);
      } finally {
          resumeAutoSave();
          setIsGenerating(false);
          setGeneratingElementIds([]);
          setGeneratingLabels({});
      }
  }, [atlasApiKey, effectiveApiKey, falApiKey, imageModel, elements, setElements, showToast, setShowKeyModal, setIsGenerating, setGeneratingElementIds, setGeneratingLabels, pauseAutoSave, resumeAutoSave]);

  // --- OCR 文字辨識轉換 ---
  const handleOCRConvert = useCallback(async (elementId: string) => {
      const el = elements.find(e => e.id === elementId && e.type === 'image') as ImageElement | undefined;
      if (!el) return;

      setIsGenerating(true);
      setGeneratingElementIds([elementId]);
      showToast('🔍 正在辨識文字...');

      try {
          const blocks = await detectTextBlocks(el.src, effectiveApiKey || '');
          if (blocks.length === 0) { showToast('未偵測到文字'); return; }

          const baseZ = Math.max(
              zIndexCounter.current,
              Math.max(0, ...elements.filter(element => element.type !== 'artboard').map(element => element.zIndex)) + 1,
          );
          zIndexCounter.current = baseZ + blocks.length;
          const newTextElements: TextElement[] = blocks.map((block, i) => {
              // 以圖片在畫布的實際像素換算 TextElement 的 position / width / height / fontSize
              const imgLeft   = el.position.x - el.width  / 2;
              const imgTop    = el.position.y - el.height / 2;

              const blockW    = block.bbox.w * el.width;
              const blockH    = block.bbox.h * el.height;
              const blockX    = imgLeft + block.bbox.x * el.width  + blockW / 2;
              const blockY    = imgTop  + block.bbox.y * el.height + blockH / 2;

              // fontSize：區塊高度 / 行數 × 0.78（預留行距）
              const fontSize  = Math.round((blockH / block.lines) * 0.78);

              return {
                  id: `ocr_${Date.now()}_${i}`,
                  type: 'text' as const,
                  text: block.text,
                  position: { x: blockX, y: blockY },
                  width:  blockW,
                  height: blockH,
                  rotation: 0,
                  zIndex: baseZ + i,
                  isVisible: true,
                  isLocked: false,
                  name: `文字 ${i + 1}`,
                  groupId: null,
                  fontFamily: '"Noto Sans TC", sans-serif',
                  fontSize: Math.max(8, Math.min(fontSize, 200)),
                  color: block.colorHex,
                  align: block.align,
                  letterSpacing: 0,
                  lineHeight: 1.3,
                  isBold: block.isBold,
                  isItalic: block.isItalic,
                  isUnderline: false,
                  isWidthLocked: true,
              };
          });

          setElements(prev => [...prev, ...newTextElements]);
          showToast(`✅ 辨識完成！新增 ${blocks.length} 個文字物件`);
      } catch (e: any) {
          showToast(`❌ 文字辨識失敗：${e.message?.slice(0, 60) || '未知錯誤'}`);
      } finally {
          setIsGenerating(false);
          setGeneratingElementIds([]);
      }
  }, [effectiveApiKey, elements, setElements, showToast, setIsGenerating, setGeneratingElementIds]);

  // --- 貼紙套組一鍵切分 ---
  const handleSplitSticker = useCallback(async (elementId: string) => {
      const el = elements.find(e => e.id === elementId && e.type === 'image') as ImageElement | undefined;
      if (!el) return;

      const input = window.prompt(
          "請輸入此大圖中所含的貼圖或圖示數量（例如：3, 4, 5, 9 等），以進行精準長寬比與網格切分。\n\n若不確定請留空進行「自動偵測」：",
          ""
      );
      if (input === null) return; // 使用者按取消

      let expectedCount: number | undefined = undefined;
      if (input.trim()) {
          const parsed = parseInt(input.trim(), 10);
          if (!isNaN(parsed) && parsed > 0) {
              expectedCount = parsed;
          }
      }

      setIsGenerating(true);
      setGeneratingElementIds([elementId]);
      showToast('🪄 正在自動切分貼圖，請稍候...');

      try {
          // 下載圖片為 base64（若為 URL）
          let src = el.src;
          if (!src.startsWith('data:')) {
              src = await downloadImageAsBase64(src);
              if (!src.startsWith('data:')) {
                  showToast('⚠️ 無法讀取貼紙圖片');
                  return;
              }
          }

          // 呼叫 StickerCraft 演算法做一鍵切分
          const result = await splitStickerCollectionDetailed(src, { expectedCount });

          // 快速防呆二次確認：若透明像素比例低於 5%，通常代表此為複雜背景的一般相片，進行二次詢問
          if (result.transparentRatio !== undefined && result.transparentRatio < 0.05 && result.pieces.length > 0) {
              const confirm = window.confirm(
                  "⚠️ 偵測到此圖片可能是一般相片（無透明背景或單一純底背景）。\n\n一鍵拆分貼圖功能主要為貼紙套組設計，強行切分只會以均分網格（如四宮格/九宮格）方式裁切。\n\n您確定要繼續執行拆分嗎？"
              );
              if (!confirm) {
                  return;
              }
          }

          if (result.pieces.length === 0) {
              showToast('⚠️ 未偵測到任何獨立貼紙碎片');
              return;
          }

          const pieces = result.pieces;
          const maxZ = elements.length > 0 ? Math.max(...elements.map(e => e.zIndex)) : 0;

          // 規劃切分後的貼圖擺放位置（依 3 列網格排列於原圖右側）
          const cols = 3;
          const gap = 20;
          const startX = el.position.x + el.width / 2 + 50;
          const startY = el.position.y - el.height / 2;

          const newEls: ImageElement[] = pieces.map((piece, idx) => {
              const row = Math.floor(idx / cols);
              const col = idx % cols;
              const boxWidth = piece.box.maxX - piece.box.minX + 1;
              const boxHeight = piece.box.maxY - piece.box.minY + 1;
              const MAX_DIM = 180;
              
              let w = boxWidth;
              let h = boxHeight;
              if (w > MAX_DIM || h > MAX_DIM) {
                  if (w > h) { h = (h / w) * MAX_DIM; w = MAX_DIM; }
                  else { w = (w / h) * MAX_DIM; h = MAX_DIM; }
              }

              // 新貼圖中心點座標
              const x = startX + col * (MAX_DIM + gap) + w / 2;
              const y = startY + row * (MAX_DIM + gap) + h / 2;
              const newId = `split_piece_${Date.now()}_${idx}`;

              return {
                  id: newId,
                  type: 'image' as const,
                  src: piece.dataUrl,
                  name: `${el.name} (拆分 ${idx + 1})`,
                  position: { x, y },
                  width: w,
                  height: h,
                  rotation: 0,
                  zIndex: maxZ + 1 + idx,
                  isVisible: true,
                  isLocked: false,
                  groupId: null,
              };
          });

          // 置入畫布
          setElements(prev => [...prev, ...newEls]);
          // 緩存至 IndexedDB 確保存檔完整
          newEls.forEach(item => {
              if (item.src.startsWith('data:')) {
                  cacheImage(item.id, item.src);
              }
          });

          showToast(`✅ 拆分完成！成功新增 ${pieces.length} 張獨立去背貼圖`);
      } catch (e: any) {
          showToast(`❌ 拆分失敗：${e.message?.slice(0, 60) || '未知錯誤'}`);
      } finally {
          setIsGenerating(false);
          setGeneratingElementIds([]);
      }
  }, [elements, setElements, showToast, setIsGenerating, setGeneratingElementIds]);

  // --- NEW: Independent Handler for Image Analysis ---
  const handleExtractPrompt = useCallback(async (elementId: string) => {
      const element = elements.find(el => el.id === elementId) as ImageElement;
      if (!element || element.type !== 'image') return;

      if (!effectiveApiKey) {
          setShowKeyModal(true);
          showToast("請先設定 API Key");
          return;
      }

      setIsGenerating(true);
      setGeneratingElementIds([elementId]); // Show badge on the target image
      showToast("🔍 正在進行圖片逆向分析...");

      try {
          const result = await analyzeImagePrompt(element.src, effectiveApiKey);
          
          // Calculate positions
          // Right of the image for English note
          const enPos = { 
              x: element.position.x + element.width / 2 + 20 + 140, // 140 is half note width
              y: element.position.y - 60 
          };
          
          // Below English note for Chinese note
          const zhPos = {
              x: enPos.x,
              y: enPos.y + 370 // 350 height + 20 gap
          };

          const newNotes: CanvasElement[] = [];

          // Add Yellow Note (EN)
          zIndexCounter.current += 1;
          const enNote: NoteElement = {
              id: `${Date.now()}-note-en`,
              type: 'note',
              position: enPos,
              width: 300,
              height: 350,
              rotation: 0,
              content: result.en,
              color: 'bg-[#FFFDE7]', // Yellow-ish
              textAlign: 'left',
              zIndex: zIndexCounter.current,
              isVisible: true,
              isLocked: false,
              name: 'Prompt (EN)',
              groupId: null
          };
          newNotes.push(enNote);

          // Add Green Note (ZH)
          zIndexCounter.current += 1;
          const zhNote: NoteElement = {
              id: `${Date.now()}-note-zh`,
              type: 'note',
              position: zhPos,
              width: 300,
              height: 350,
              rotation: 0,
              content: result.zh,
              color: 'bg-[#E8F5E9]', // Green-ish
              textAlign: 'left',
              zIndex: zIndexCounter.current,
              isVisible: true,
              isLocked: false,
              name: 'Prompt (ZH)',
              groupId: null
          };
          newNotes.push(zhNote);

          // Batch update to ensure both are added
          setElements(prev => [...prev, ...newNotes]);

          showToast("提示詞提取完成！已建立中英對照便利貼 ✨");

      } catch (error) {
          console.error("Deep Extract Failed:", error);
          showToast("分析失敗，請檢查 API Key 權限或網絡連線");
      } finally {
          setIsGenerating(false);
          setGeneratingElementIds([]);
      }
  }, [elements, effectiveApiKey, setElements, showToast, zIndexCounter, setShowKeyModal, setGeneratingElementIds, setIsGenerating]);

  // --- RASTERIZE TEXT OVERRIDE (Fix: Uses Correct Dimensions with High DPI Scaling) ---
  const handleRasterizeTextOverride = useCallback(async (id: string) => {
      const element = elements.find(el => el.id === id) as TextElement;
      if (!element || element.type !== 'text') return;

      try {
          const scale = 3;
          const rasterized = await rasterizeTextElement(element, scale);

          const newImage: ImageElement = {
              id: element.id,
              type: 'image',
              src: rasterized.dataUrl,
              position: {
                  x: element.position.x,
                  y: element.position.y,
              },
              width:    rasterized.width,
              height:   rasterized.height,
              rotation: element.rotation,
              zIndex:   element.zIndex,
              isVisible: element.isVisible,
              isLocked:  element.isLocked,
              name:     `${element.name} (Image)`,
              groupId:  element.groupId
          };

          setElements(prev => prev.map(el => el.id === id ? newImage : el));
          showToast("文字已轉換為圖片，效果完整保留 ✨");

      } catch (e) {
          console.error("Rasterize failed", e);
          showToast("文字轉換圖片失敗");
      }
  }, [elements, setElements, showToast]);

  const handleMergeLayersOverride = useCallback(async () => {
      await originalMergeLayers();
  }, [originalMergeLayers]);

  return {
    handleBiRefNetRemoveBackground,
    handleMagicLayer,
    handleRedoMagicLayer,
    handleOCRConvert,
    handleSplitSticker,
    handleExtractPrompt,
    handleRasterizeTextOverride,
    handleMergeLayersOverride,
  };
};
