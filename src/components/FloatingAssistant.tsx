
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Icon } from './Icon';
import {
    MODEL_CONFIGS, OnnxModelKey,
    ModelStatus, getAllModelStatuses, downloadModel, deleteModel,
} from '../utils/onnxModelCache';

// ─── Feature Guide Data ───────────────────────────────────────────────────────
const FEATURE_DOCS = [
  {
    category: "1. 核心畫布操作 (CORE CANVAS)",
    color: "text-yohaku-text-main",
    items: [
      { title: "無限畫布", desc: "提供無限的創作空間，不被畫布邊界限制。可自由拖曳 (Pan) 與縮放 (Zoom)。" },
      { title: "選取工具", desc: "點擊單一物件選取，或拖曳框選多個物件。支援 Shift 加選/減選。" },
      { title: "抓手工具", desc: "啟用後，拖曳滑鼠即可平移畫布，避免誤觸物件（快捷鍵：按住空白鍵）。" },
      { title: "縮放控制", desc: "透過右下角按鈕或滑鼠滾輪（Ctrl/Cmd + 滾輪）放大縮小，支援「適合畫面」。" }
    ]
  },
  {
    category: "2. 工作區域 (ARTBOARD)",
    color: "text-yohaku-text-main",
    items: [
      { title: "建立工作區域", desc: "在畫布上建立固定尺寸的設計框，適合製作海報、貼文等有明確邊界的作品。" },
      { title: "預設尺寸", desc: "社群媒體（IG/Threads/Facebook）、網頁（1920/1440/手機）、印刷（A4/A5/名片）及自訂。" },
      { title: "命名與管理", desc: "點擊工作區域可開啟設定面板，自訂名稱、調整尺寸，方便多個工作區域同時作業。" },
      { title: "批次匯出（PNG）", desc: "在圖層面板同時選取 2 個以上工作區域時，可一鍵批次匯出全部為獨立 PNG 檔。" },
      { title: "匯出 SVG（向量圖層）", desc: "選取工作區域後，點設定面板「匯出工作區域（SVG）」，可選擇要匯出的工作區域，每個各自輸出為獨立 .svg 檔案。SVG 內每張圖片、文字、形狀皆為獨立物件，在 Adobe Illustrator 開啟後可個別選取與編輯。" }
    ]
  },
  {
    category: "3. 創作工具 (CREATION TOOLS)",
    color: "text-yohaku-text-main",
    items: [
      { title: "便利貼", desc: "快速記錄想法，支援上傳最多 8 張參考圖；可使用自由融合，或逐張指定人物、服裝、姿勢、風格、背景與光線用途。" },
      { title: "文字工具", desc: "橫書/直書/曲線文字，進階效果：邊框、背景色、陰影、光暈。右鍵可轉換為 3x 高清圖片。" },
      { title: "手繪工具", desc: "自由繪製草圖，具有筆刷與橡皮擦功能，支援透明背景繪圖。" },
      { title: "線條/箭頭", desc: "支援直線、單向/雙向箭頭、圓點端點，可自訂虛線樣式與顏色。" },
      { title: "形狀工具", desc: "矩形、圓形、三角、五角、六角、星形、愛心、圓角矩形，支援鎖定長寬比。" },
      { title: "畫框工具", desc: "建立特定比例（如 16:9）的虛線框，搭配便利貼可直接生成圖片填入。" }
    ]
  },
  {
    category: "4. AI 生成 (GENERATIVE AI)",
    color: "text-yohaku-text-main",
    items: [
      { title: "設計大師", desc: "專為排版圖卡與插圖設計，內建 60+ 種精緻藝術風格與 50+ 套品牌設計規格書。涵蓋模切貼圖（支援單圖/三視圖/貼紙套組版面、一鍵表情包快捷 Chip 與自訂壓字效果）、精緻封面、標誌設計、資訊圖表、社群圖卡、文章插畫、知識漫畫、簡報投影片與網頁 UI 等 9 大專業技能，支援多種常用尺寸與裝置解析度預設，並提供「✨ AI 提示詞優化」按鈕重寫最佳提示詞。" },
      { title: "一鍵生成圖片", desc: "框選圖片、手繪或便利貼，AI 根據內容生成高品質圖片。生成期間畫布不鎖定，可繼續操作其他物件。" },
      { title: "圖片逆向分析", desc: "右鍵點擊圖片選「提取提示詞」，AI 生成中英對照的詠唱咒語。" },
      { title: "Magic Style 風格庫", desc: "內建 150+ 種藝術風格，涵蓋 12 大分類：繪畫插畫、動漫漫畫、攝影底片、數位藝術、特殊材質、次文化少女暗黑、新世代潮流、節慶限定、歷史宗教、稀有新趨勢、經典數位相機與CCD模擬、光學硬體與AI氛圍。一鍵套用至選取圖片，生成設定面板也可預設參考風格。" },
      { title: "風格複製", desc: "AI 解構色彩、光影、畫風等 10 個維度，提供紋理模式/藝術樣式/手動三種方式貼上。" },
      { title: "擴展圖片 (Outpainting)", desc: "拖曳外框定義擴展區域，AI 將自動進行邊界生成與漸降 Poisson 拼接融合，100% 保留原圖像素無縫接合（支援自動分析並生成最佳擴圖提示詞）。" },
      { title: "智慧去背", desc: "右鍵「智慧去背」，由 Gemini AI 分析並去除背景，不需額外 API Key。" },
      { title: "快速去背（BiRefNet）", desc: "右鍵「快速去背」，需 fal.ai Key，精度優於智慧去背。6 種模式：輕量（Logo / 純色）、重量級（產品 / 漸層）、人像（人物 / 髮型）、髮絲（毛髮 / 婚紗 / 玻璃）、輕量 2K（高解析大圖）、動態（尺寸不固定）。" },
      { title: "一鍵拆分貼圖", desc: "右鍵選單點擊「一鍵拆分貼圖」，可自動將貼圖套組中的個別子貼紙分割。支援彈出對話框手動輸入預估數量（進行高精度網格谷底均分），或留空使用優化後的自動偵測拆分，拆分後的貼圖將自動去背並個別存入本地快取。" },
      { title: "魔法分層", desc: "右鍵點擊圖片選「魔法分層」，AI 自動識別圖中人物、產品、文字、裝飾等語意元素，各自去背後以獨立圖層排列於原圖右側，並同步補全背景。最多拆出 20 個物件層。可使用 Atlas 的 GPT Image 2 或即夢 Seedream 5.0 Pro，搭配 fal.ai Key（BiRefNet 去背）以獲得最佳品質；未設定時自動降級為 Gemini 模式。" },
      { title: "保留透明背景", desc: "開啟後，透明背景圖片進行風格轉換時會先壓平為安全底色再生成，完成後自動透過 BiRefNet→Gemini→ChromaKey 依序還原透明通道，支援所有生成模型。" },
      { title: "原圖比例輸出", desc: "生成設定選「原圖比例」，AI 依據參考圖的寬高比輸出，結果更貼合原始構圖。" },
      { title: "影像調和", desc: "選取多張圖片，AI 調整光影與色調，融合為一張自然的圖片（支援 2K 高清）。" },
      { title: "視角轉換", desc: "右鍵點擊圖片選「視角轉換」，AI 根據指定角度（正面、側面、俯視等）重新渲染構圖，保留主體特徵。" },
      { title: "智能放大", desc: "右鍵點擊圖片選「智能放大」，提供 2x / 4x 超解析度放大，AI 補足細節而非單純插值，透明圖片自動保留透明通道。" },
      { title: "文字辨識轉換 (OCR)", desc: "右鍵點擊圖片選「文字辨識轉換」，Gemini AI 辨識圖中所有文字並輸出可複製文字，支援中、英、日等多語言混排。" },
      { title: "一鍵跨平台適配", desc: "選擇任意圖像或設計稿，點選「一鍵跨平台適配」，可自動將其重新剪裁、排版並縮放生成為多種常用的社群與廣告比例尺寸（例如 1:1、16:9、9:16），自動適配多平台格式。" },
      { title: "延伸品牌套件", desc: "選取主標誌（Logo）圖片，輸入品牌名稱與標語（Slogan），AI 可一鍵延伸生成信封、名片、提袋、馬克杯等多種真實質感的品牌樣機（Mockup）展示。" },
      { title: "產品行銷組圖", desc: "電商商品專屬功能。選擇一張商品去背照，可一鍵生成適用於 Amazon、Shopify、Meta/Google 廣告等平台的成套行銷與情境套圖。支援「保持整組風格與色調一致」功能，自動調用 Gemini 快速預分析商品配色與光影特徵，並鎖定批次隨機種子碼（Seed）達到完美的品牌一致性。" }
    ]
  },
  {
    category: "5. 圖片編輯 (IMAGE EDITING)",
    color: "text-yohaku-text-main",
    items: [
      { title: "筆刷局部重繪", desc: "支援雙模式切換。1) AI 重繪：塗抹遮罩並替換或移除物體，支援 LaMa/MI-GAN 本機推理與自動超分；2) 手繪編輯：本機直接像素塗改，支援軟硬筆刷、去背橡皮擦（擦除為透明 PNG）、吸管吸色與拉幾何色塊覆蓋，並具備獨立的 Undo/Redo 歷史堆疊。" },
      { title: "基礎/進階調整", desc: "亮度、對比、飽和度、色溫、亮部、陰影、銳化。" },
      { title: "圖片裁剪", desc: "非破壞性裁剪，可自由調整裁切範圍與旋轉角度。" },
      { title: "混合模式", desc: "支援正常、色彩增值、濾色、覆蓋、柔光等多種混合模式。" },
      { title: "淡出工具", desc: "為圖片套用方向性淡出（上/下/左/右/放射狀），可調整柔和度。" },
      { title: "圖片陰影", desc: "為圖片獨立設定投影（顏色/模糊/X·Y 偏移），跟隨圖片像素形狀。" },
      { title: "下載圖片", desc: "右鍵點擊圖片選「下載圖片」，存為 PNG，透明背景完整保留。多選圖片後右鍵可批次下載，自動逐一匯出所有選取圖片。" }
    ]
  },
  {
    category: "6. 圖層管理 (LAYER MGT)",
    color: "text-yohaku-text-main",
    items: [
      { title: "群組 / 解散群組", desc: "將多個物件綁定移動與操作（Ctrl+G / Ctrl+Shift+G）。" },
      { title: "合併圖層", desc: "將選取物件壓平為一張 PNG，使用 3x 高清渲染，保留陰影與淡出效果。" }
    ]
  },
  {
    category: "7. 系統功能 (SYSTEM)",
    color: "text-yohaku-text-main",
    items: [
      { title: "轉換為圖片", desc: "對文字、形狀、箭頭右鍵轉換，採用 3 倍超取樣確保清晰銳利。" },
      { title: "復原/重做", desc: "完整歷史記錄支援，Cmd+Z 復原、Cmd+Shift+Z 重做。" },
      { title: "檔案儲存系統", desc: "支援真實檔案存取：Cmd+S 儲存至同一個 .json 檔、Cmd+Shift+S 另存新檔、右鍵選單可開啟舊檔。畫布同時也會每秒自動存入瀏覽器本地（LocalStorage），不怕意外關閉。\n\n瀏覽器支援：Chrome ✓、Edge ✓、Brave ✓（需手動啟用，見下方說明）、Firefox / Safari 自動降級為匯出/匯入模式。\n\nBrave 啟用教學：在網址列輸入 brave://flags，搜尋「file system」，找到 File System Access API 相關選項設為 Enabled，重新啟動 Brave 即可使用完整存檔功能。" },
      { title: "清除存檔", desc: "右鍵點擊空白畫布，選底部紅色「清除存檔」，可清除所有本地儲存資料（LocalStorage），釋放空間或解決容量警告。操作不可復原，請謹慎使用。" }
    ]
  },
];

const SHORTCUTS = [
  { key: 'Space', label: '抓手工具' },
  { key: 'Ctrl+Z/Y', label: '復原/重做' },
  { key: 'Ctrl+S', label: '儲存檔案' },
  { key: 'Ctrl+Shift+S', label: '另存新檔' },
  { key: 'Ctrl + D', label: '複製' },
  { key: 'Ctrl + G', label: '群組/解散' },
  { key: 'Alt + 拖曳', label: '就地複製' },
  { key: 'Shift+拖曳', label: '等比縮放' },
  { key: 'Ctrl+滾輪', label: '縮放畫布' },
  { key: 'Delete', label: '刪除物件' },
];

// ─── Types ────────────────────────────────────────────────────────────────────
type Section = 'about' | 'features' | 'guide' | 'consultant' | 'security' | 'legal' | 'local_models';

interface ChatMessage {
  id: string;
  role: 'user' | 'ai';
  text: string;
}

interface FloatingAssistantProps {
  onAskAI?: (prompt: string) => Promise<string>;
  onCreateSticky?: (text: string) => void;
  isHidden?: boolean;
}

// ─── Nav Items ────────────────────────────────────────────────────────────────
const NAV_ITEMS: { id: Section; label: string; icon: React.ReactNode; purple?: boolean }[] = [
  {
    id: 'about',
    label: '關於 YOHAKU',
    icon: <Icon name="info" size={18} style={{ fontVariationSettings: "'opsz' 24, 'wght' 400, 'FILL' 0, 'GRAD' 0" }} />
  },
  {
    id: 'features',
    label: '核心特色',
    icon: <Icon name="star_shine" size={18} />
  },
  {
    id: 'guide',
    label: '功能指南',
    icon: <Icon name="menu_book" size={18} />
  },
  {
    id: 'consultant',
    label: '靈感顧問',
    purple: true,
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 6V2H8"/><path d="M15 11v2"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="M20 16a2 2 0 0 1-2 2H8.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 4 20.286V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2z"/><path d="M9 11v2"/></svg>
  },
  {
    id: 'security',
    label: '安全性與費用',
    icon: <Icon name="verified_user" size={19} />
  },
  {
    id: 'legal',
    label: '服務條款',
    icon: <Icon name="description" size={18} />
  },
  {
    id: 'local_models',
    label: '本機 AI 模型',
    icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" style={{ display: 'block' }}><path d="M12 13V7"/><path d="m15 10-3 3-3-3"/><rect width="20" height="14" x="2" y="3" rx="2"/><path d="M12 17v4"/><path d="M8 21h8"/></svg>
  },
];

// ─── Component ────────────────────────────────────────────────────────────────
export const FloatingAssistant: React.FC<FloatingAssistantProps> = ({ onAskAI, onCreateSticky, isHidden = false }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [logoIdx, setLogoIdx] = useState(0); // logo 自動輪播索引（0=英文、1=中文）
  const [activeSection, setActiveSection] = useState<Section>('about');
  const [position, setPosition] = useState({ x: 16, y: 16 });
  const [isDragging, setIsDragging] = useState(false);
  const hasMovedRef = useRef(false);
  const offsetRef = useRef({ x: 0, y: 0 });
  const contentRef = useRef<HTMLDivElement>(null);

  // logo 開啟面板時自動交疊淡入淡出切換（英文 ↔ 中文）：一張淡出同時另一張淡入，畫面不留白
  useEffect(() => {
    if (!isOpen) return;
    const id = setInterval(() => setLogoIdx(i => (i === 0 ? 1 : 0)), 7000);
    return () => clearInterval(id);
  }, [isOpen]);

  // 本機模型狀態
  const [modelStatuses, setModelStatuses] = useState<Record<OnnxModelKey, ModelStatus>>({
      lama: 'not_downloaded', sam2_encoder: 'not_downloaded', sam2_decoder: 'not_downloaded',
      upscale_photo: 'not_downloaded', upscale_anime: 'not_downloaded', upscale_art: 'not_downloaded',
      ocr_det: 'not_downloaded', ocr_rec: 'not_downloaded', ocr_dict: 'not_downloaded',
      bria_rmbg: 'not_downloaded', mi_gan: 'not_downloaded',
  });
  const [modelProgress, setModelProgress] = useState<Record<OnnxModelKey, number>>({
      lama: 0, sam2_encoder: 0, sam2_decoder: 0,
      upscale_photo: 0, upscale_anime: 0, upscale_art: 0,
      ocr_det: 0, ocr_rec: 0, ocr_dict: 0,
      bria_rmbg: 0, mi_gan: 0,
  });

  // 開啟本機模型分頁時初始化狀態
  useEffect(() => {
      if (activeSection === 'local_models') {
          getAllModelStatuses().then(setModelStatuses);
      }
  }, [activeSection]);

  const handleDownload = useCallback(async (key: OnnxModelKey) => {
      setModelStatuses(s => ({ ...s, [key]: 'downloading' }));
      setModelProgress(p => ({ ...p, [key]: 0 }));
      try {
          await downloadModel(key, (pct) => {
              setModelProgress(p => ({ ...p, [key]: pct }));
          });
          setModelStatuses(s => ({ ...s, [key]: 'ready' }));
      } catch (e) {
          setModelStatuses(s => ({ ...s, [key]: 'error' }));
      }
  }, []);

  const handleDelete = useCallback(async (key: OnnxModelKey) => {
      await deleteModel(key);
      setModelStatuses(s => ({ ...s, [key]: 'not_downloaded' }));
      setModelProgress(p => ({ ...p, [key]: 0 }));
  }, []);

  const handleDownloadSam2 = useCallback(async () => {
      setModelStatuses(s => ({ ...s, sam2_encoder: 'downloading', sam2_decoder: 'downloading' }));
      setModelProgress(p => ({ ...p, sam2_encoder: 0, sam2_decoder: 0 }));
      try {
          await downloadModel('sam2_encoder', (pct) => {
              setModelProgress(p => ({ ...p, sam2_encoder: pct }));
          });
          setModelStatuses(s => ({ ...s, sam2_encoder: 'ready' }));

          await downloadModel('sam2_decoder', (pct) => {
              setModelProgress(p => ({ ...p, sam2_decoder: pct }));
          });
          setModelStatuses(s => ({ ...s, sam2_decoder: 'ready' }));
      } catch (e) {
          console.error('SAM2 下載失敗', e);
          setModelStatuses(s => ({
              ...s,
              sam2_encoder: s.sam2_encoder === 'ready' ? 'ready' : 'error',
              sam2_decoder: s.sam2_decoder === 'ready' ? 'ready' : 'error',
          }));
      }
  }, []);

  const handleDeleteSam2 = useCallback(async () => {
      await deleteModel('sam2_encoder');
      await deleteModel('sam2_decoder');
      setModelStatuses(s => ({ ...s, sam2_encoder: 'not_downloaded', sam2_decoder: 'not_downloaded' }));
      setModelProgress(p => ({ ...p, sam2_encoder: 0, sam2_decoder: 0 }));
  }, []);

  const handleDownloadOcr = useCallback(async () => {
      setModelStatuses(s => ({ ...s, ocr_dict: 'downloading', ocr_det: 'downloading', ocr_rec: 'downloading' }));
      setModelProgress(p => ({ ...p, ocr_dict: 0, ocr_det: 0, ocr_rec: 0 }));
      try {
          await downloadModel('ocr_dict', (pct) => {
              setModelProgress(p => ({ ...p, ocr_dict: pct }));
          });
          setModelStatuses(s => ({ ...s, ocr_dict: 'ready' }));

          await downloadModel('ocr_det', (pct) => {
              setModelProgress(p => ({ ...p, ocr_det: pct }));
          });
          setModelStatuses(s => ({ ...s, ocr_det: 'ready' }));

          await downloadModel('ocr_rec', (pct) => {
              setModelProgress(p => ({ ...p, ocr_rec: pct }));
          });
          setModelStatuses(s => ({ ...s, ocr_rec: 'ready' }));
      } catch (e) {
          console.error('OCR 下載失敗', e);
          setModelStatuses(s => ({
              ...s,
              ocr_dict: s.ocr_dict === 'ready' ? 'ready' : 'error',
              ocr_det: s.ocr_det === 'ready' ? 'ready' : 'error',
              ocr_rec: s.ocr_rec === 'ready' ? 'ready' : 'error',
          }));
      }
  }, []);

  const handleDeleteOcr = useCallback(async () => {
      await deleteModel('ocr_dict');
      await deleteModel('ocr_det');
      await deleteModel('ocr_rec');
      setModelStatuses(s => ({
          ...s,
          ocr_dict: 'not_downloaded',
          ocr_det: 'not_downloaded',
          ocr_rec: 'not_downloaded',
      }));
      setModelProgress(p => ({
          ...p,
          ocr_dict: 0,
          ocr_det: 0,
          ocr_rec: 0,
      }));
  }, []);

  // Chat State
  const [inputValue, setInputValue] = useState('');
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([
    { id: 'welcome', role: 'ai', text: '我是您的創意顧問。請輸入模糊的想法，我會為您轉換成精確的 AI 繪圖提示詞。' }
  ]);
  const [isThinking, setIsThinking] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const lastEnterRef = useRef(0);

  // Scroll chat to bottom
  useEffect(() => {
    if (activeSection === 'consultant') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatHistory, isThinking, activeSection]);

  // Scroll content to top on section change
  useEffect(() => {
    if (contentRef.current) contentRef.current.scrollTop = 0;
  }, [activeSection]);

  // Drag
  const handleMouseDown = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setIsDragging(true);
    hasMovedRef.current = false;
    offsetRef.current = { x: e.clientX - position.x, y: e.clientY - position.y };
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging) return;
      e.preventDefault();
      const x = Math.min(Math.max(10, e.clientX - offsetRef.current.x), window.innerWidth - 60);
      const y = Math.min(Math.max(10, e.clientY - offsetRef.current.y), window.innerHeight - 60);
      setPosition({ x, y });
      if (Math.abs(x - position.x) > 3 || Math.abs(y - position.y) > 3) hasMovedRef.current = true;
    };
    const handleMouseUp = () => setIsDragging(false);
    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    return () => { window.removeEventListener('mousemove', handleMouseMove); window.removeEventListener('mouseup', handleMouseUp); };
  }, [isDragging, position]);

  const handleFabClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!hasMovedRef.current) setIsOpen(v => !v);
  };

  // Panel position
  const panelW = Math.min(900, window.innerWidth - 48);
  const panelH = Math.min(680, window.innerHeight - 80);
  const panelLeft = position.x > window.innerWidth / 2 ? Math.max(8, position.x - panelW - 12) : position.x + 70;
  const panelTop = position.y > window.innerHeight / 2 ? Math.max(8, position.y - panelH) : position.y;

  // AI Chat
  const handleSend = async () => {
    if (!inputValue.trim() || isThinking) return;
    const userMsg: ChatMessage = { id: Date.now().toString(), role: 'user', text: inputValue };
    setChatHistory(prev => [...prev, userMsg]);
    setInputValue('');
    setIsThinking(true);
    try {
      const result = onAskAI ? await onAskAI(userMsg.text) : '💡 請確認已連接 Gemini API 以獲得高品質提示詞。';
      setChatHistory(prev => [...prev, { id: (Date.now() + 1).toString(), role: 'ai', text: result }]);
    } catch {
      setChatHistory(prev => [...prev, { id: (Date.now() + 1).toString(), role: 'ai', text: '抱歉，我現在有點忙碌，請稍後再試。' }]);
    } finally {
      setIsThinking(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
      const now = Date.now();
      if (now - lastEnterRef.current < 500) { e.preventDefault(); handleSend(); lastEnterRef.current = 0; }
      else lastEnterRef.current = now;
    }
  };

  const handleCreateSticky = (text: string) => {
    if (onCreateSticky) { onCreateSticky(text); setIsOpen(false); }
  };

  const renderModelCard = (
      title: string,
      description: string,
      status: ModelStatus,
      progress: number,
      onDownload: () => void,
      onDelete: () => void,
      sizeMB: number,
      subItems?: { key: OnnxModelKey; name: string; sizeMB: number }[]
  ) => {
      let badge = null;
      let actionBtn = null;

      if (status === 'ready') {
          badge = <span className="text-[10px] bg-green-50 text-green-700 border border-green-200 px-2 py-0.5 rounded-full font-semibold">已安裝</span>;
          actionBtn = (
              <button onClick={onDelete} className="text-[11px] text-gray-400 hover:text-red-500 transition-colors font-medium">
                  刪除
              </button>
          );
      } else if (status === 'downloading') {
          badge = <span className="text-[10px] bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full font-semibold animate-pulse">下載中</span>;
          actionBtn = (
              <span className="text-[11px] text-blue-600 font-semibold">下載中...</span>
          );
      } else if (status === 'error') {
          badge = <span className="text-[10px] bg-red-50 text-red-700 border border-red-200 px-2 py-0.5 rounded-full font-semibold">下載失敗</span>;
          actionBtn = (
              <button onClick={onDownload} className="text-[11px] text-red-500 hover:text-red-700 font-semibold">
                  重試
              </button>
          );
      } else {
          badge = <span className="text-[10px] bg-gray-50 text-gray-500 border border-gray-200 px-2 py-0.5 rounded-full font-semibold">未安裝</span>;
          actionBtn = (
              <button onClick={onDownload} className="text-[11px] font-semibold px-3 py-1.5 bg-gray-800 text-white rounded-lg hover:bg-black transition-all shadow-sm active:scale-95">
                  下載
              </button>
          );
      }

      return (
          <div className="bg-white border border-gray-200/60 rounded-2xl p-4 shadow-[0_1px_3px_rgba(0,0,0,0.02)] space-y-3 hover:shadow-md transition-shadow duration-200 flex flex-col justify-between">
              <div className="space-y-2">
                  {/* Header */}
                  <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                          <div className="flex items-center flex-wrap gap-2">
                              <span className="text-[13px] font-bold text-gray-800">{title}</span>
                              {badge}
                          </div>
                          <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">{description}</p>
                      </div>
                      <div className="flex-shrink-0 flex items-center justify-end">
                          {actionBtn}
                      </div>
                  </div>

                  {/* Size info for single model */}
                  {!subItems && (
                      <div className="text-[10px] text-gray-400">
                          檔案大小：~{sizeMB}MB
                      </div>
                  )}

                  {/* Sub-items list (e.g. SAM 2, OCR) */}
                  {subItems && subItems.length > 0 && (
                      <div className="space-y-2 pt-2 border-t border-purple-50/50">
                          {subItems.map(item => {
                              const subStatus = modelStatuses[item.key];
                              const subProgress = modelProgress[item.key];
                              return (
                                  <div key={item.key} className="pl-1 space-y-1">
                                      <div className="flex items-center justify-between text-[10px] leading-none">
                                          <span className="text-gray-500 font-medium">{item.name}</span>
                                          <span className="text-gray-400 tabular-nums">
                                              {subStatus === 'ready' && '就緒'}
                                              {subStatus === 'downloading' && `${subProgress}%`}
                                              {subStatus === 'not_downloaded' && '未下載'}
                                              {subStatus === 'error' && '失敗'}
                                              {` (${item.sizeMB}MB)`}
                                          </span>
                                      </div>
                                      {subStatus === 'downloading' && (
                                          <div className="w-full bg-purple-50 rounded-full h-1 overflow-hidden">
                                              <div className="bg-purple-600 animate-progress-bar h-1 rounded-full transition-all duration-300" style={{ width: `${subProgress}%` }} />
                                          </div>
                                      )}
                                  </div>
                              );
                          })}
                      </div>
                  )}
              </div>

              {/* Single model progress bar */}
              {!subItems && status === 'downloading' && (
                  <div className="w-full bg-purple-50 rounded-full h-1 overflow-hidden mt-1.5">
                      <div className="bg-purple-600 animate-progress-bar h-1 rounded-full transition-all duration-300" style={{ width: `${progress}%` }} />
                  </div>
              )}
          </div>
      );
  };

  if (isHidden) return null;

  return (
    <>
      {/* ── FAB ─────────────────────────────────────────────────────────────── */}
      <div
        onMouseDown={handleMouseDown}
        onClick={handleFabClick}
        style={{ left: position.x, top: position.y }}
        className={`fixed z-[6003] w-11 h-11 rounded-full bg-white/70 backdrop-blur-xl flex items-center justify-center
          shadow-[0_8px_32px_rgba(0,0,0,0.08),inset_0_0_0_1px_rgba(255,255,255,0.6)]
          ${isDragging ? 'cursor-grabbing' : 'cursor-grab transition-all duration-500 hover:scale-110 hover:bg-white active:scale-95'}`}
        title="YOHAKU 功能助手"
      >
        {/* Lightning icon */}
        <svg className={`w-4 h-4 text-gray-700 absolute transition-all duration-500 ${isOpen ? 'opacity-0 scale-50 rotate-90' : 'opacity-100 scale-100'}`}
          xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
        </svg>
        {/* X icon */}
        <svg className={`w-4 h-4 text-gray-700 absolute transition-all duration-500 ${isOpen ? 'opacity-100 scale-100 rotate-0' : 'opacity-0 scale-50 -rotate-90'}`}
          xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </div>

      {/* ── Panel ───────────────────────────────────────────────────────────── */}
      {isOpen && (
        <>
        {/* Backdrop — click outside to close */}
        <div className="fixed inset-0 z-[6001]" onClick={() => setIsOpen(false)} />
        <div
          style={{ left: panelLeft, top: panelTop, width: panelW, height: panelH }}
          className="fixed z-[6002] flex bg-white/85 backdrop-blur-xl border border-white/30 shadow-[0_25px_50px_-12px_rgba(0,0,0,0.15)] rounded-2xl overflow-hidden animate-fade-in-up origin-bottom"
          onClick={e => e.stopPropagation()}
        >
          {/* ── Sidebar ─────────────────────────────────────────────────────── */}
          <div className="w-52 flex-shrink-0 border-r border-gray-200 bg-white/50 flex flex-col p-5">
            {/* Logo（英文 ↔ 中文自動淡入淡出切換）*/}
            <div className="relative mb-6 w-full">
              {/* 透明佔位圖：用較高者固定容器高度，避免切換時版面跳動 */}
              <img src="/yohaku-logo.png" alt="" aria-hidden className="w-full h-auto invisible" />
              <img
                src="/yohaku-logo.png"
                alt="YOHAKU AI Flux Canvas"
                className="absolute inset-0 w-full h-full object-contain transition-opacity duration-[1300ms]"
                style={{ opacity: logoIdx === 0 ? 0.9 : 0, transitionTimingFunction: 'cubic-bezier(0.45, 0, 0.55, 1)', transitionDelay: logoIdx === 0 ? '500ms' : '0ms' }}
              />
              <img
                src="/yohaku-logo-zh.png"
                alt="余白 AI Flux Canvas"
                className="absolute inset-0 w-full h-full object-contain transition-opacity duration-[1300ms]"
                style={{ opacity: logoIdx === 1 ? 0.9 : 0, transitionTimingFunction: 'cubic-bezier(0.45, 0, 0.55, 1)', transitionDelay: logoIdx === 1 ? '500ms' : '0ms' }}
              />
            </div>

            {/* Nav */}
            <nav className="flex-1 space-y-0.5 overflow-y-auto">
              {NAV_ITEMS.map((item, idx) => (
                <React.Fragment key={item.id}>
                  {item.id === 'security' && <div className="my-2 border-t border-yohaku-border-light" />}
                  <button
                    onClick={() => setActiveSection(item.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-lg text-[12px] font-medium transition-all flex items-center gap-2.5
                      ${activeSection === item.id
                        ? item.purple
                          ? 'bg-purple-50 text-purple-700 font-bold border-r-[3px] border-purple-500 rounded-r-none'
                          : 'bg-black/5 text-yohaku-text-main font-bold border-r-[3px] border-gray-800 rounded-r-none'
                        : item.purple
                          ? 'text-purple-600 hover:bg-purple-50'
                          : 'text-yohaku-text-muted hover:bg-gray-100 hover:text-yohaku-text-main'
                      }`}
                  >
                    <span className={`flex items-center justify-center w-5 h-5 flex-shrink-0 ${activeSection === item.id && item.purple ? 'text-purple-600' : 'text-yohaku-text-muted'}`}>{item.icon}</span>
                    {item.label}
                    {item.purple && <span className="ml-auto w-1.5 h-1.5 rounded-full bg-purple-500 animate-pulse" />}
                  </button>
                </React.Fragment>
              ))}
            </nav>

            {/* Social Links */}
            <div className="mt-4 flex items-center gap-3 px-1">
              <a href="https://www.instagram.com/linus3524/" target="_blank" rel="noopener noreferrer" className="text-gray-300 hover:text-pink-500 transition-all hover:scale-110" title="Instagram">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>
              </a>
              <a href="https://www.threads.com/@linus3524" target="_blank" rel="noopener noreferrer" className="text-gray-300 hover:text-black transition-all hover:scale-110" title="Threads">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-3.92 7.94"/></svg>
              </a>
              <a href="https://www.facebook.com/r352410/" target="_blank" rel="noopener noreferrer" className="text-gray-300 hover:text-blue-600 transition-all hover:scale-110" title="Facebook">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/></svg>
              </a>
              <a href="mailto:r352410@gmail.com" className="text-gray-300 hover:text-red-500 transition-all hover:scale-110" title="Email">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
              </a>
            </div>

            {/* Copyright */}
            <div className="pt-3 border-t border-yohaku-border-light text-[9px] text-yohaku-text-muted leading-relaxed mt-2">
              <p>© 2026 LINUS Nice Day Japan (CHANG CHIN WEI) @linus3524 All Rights Reserved.</p>
              <p className="mt-0.5">Based on Nano Banana Infinite Canvas by @prompt_case</p>
            </div>
          </div>

          {/* ── Content Area ─────────────────────────────────────────────────── */}
          <div ref={contentRef} className="flex-1 overflow-y-auto bg-white/30" style={{ scrollbarWidth: 'thin', scrollbarColor: '#d1d1d1 transparent' }}>

            {/* ABOUT */}
            {activeSection === 'about' && (
              <div className="p-8">
                <span className="inline-block px-3 py-1 bg-black text-white text-[9px] tracking-widest rounded mb-4 uppercase">Introduction</span>
                <h2 className="text-2xl font-bold text-yohaku-text-main mb-4 leading-snug" style={{ fontFamily: "'Noto Serif JP', serif" }}>
                  余白に、創造を。<br />餘白，是靈感的原野。
                </h2>
                <p className="text-gray-600 leading-loose tracking-wide mb-6 text-[13px]">
                  哈囉大家，我是 <span className="font-bold text-black border-b border-gray-400">Linus</span>。一位旅居日本的台灣平面設計師，同時也是一位不動產仲介。
                </p>
                <p className="italic text-gray-600 leading-loose tracking-wide mb-6 text-sm border-l-2 border-gray-200 pl-4">
                  「YOHAKU」取自日語中的「余白（よはく）」。無限畫布就像靈感的原野，無論你如何填滿、如何創作，這裡永遠為創意無限的人留白。
                </p>
                <p className="text-gray-600 leading-loose tracking-wide mb-4 text-[13px]">
                  這個軟體源自 @prompt_case 的 Nano Banana Infinite Canvas。我以其為基礎，運用 Gemini 最新模型進行了徹底的重製與功能擴充。希望 YOHAKU 能陪你從靈感到作品一氣呵成。
                </p>
                <p className="text-gray-600 leading-loose tracking-wide mb-8 text-[13px]">
                  YOHAKU 的定位並非取代主流軟體（如 Adobe、Figma 或 Canva），而是在原有工作流上為設計師「如虎添翼」，也讓行銷人員、社群編輯等非設計背景的使用者輕鬆上手。
                </p>
                <div className="pt-2 text-center">
                  <p className="text-[15px] tracking-wider text-yohaku-text-main font-bold">盡情享受這片餘白（YOHAKU），把你的想像力填進去吧！✨</p>
                </div>
              </div>
            )}

            {/* FEATURES */}
            {activeSection === 'features' && (
              <div className="p-8">
                <h2 className="text-2xl font-bold text-yohaku-text-main mb-6" style={{ fontFamily: "'Noto Serif JP', serif" }}>六大核心特色</h2>
                <div className="grid grid-cols-1 gap-4">
                  {[
                    { color: 'bg-indigo-50 text-indigo-600', emoji: '✨', title: 'Gemini AI 全程輔助', desc: '懸浮「靈感助手」隨時待命，從提示詞優化到 AI 生圖，所有過程都在畫布上直接完成。' },
                    { color: 'bg-purple-50 text-purple-600', emoji: '🎨', title: '設計大師 (Design Master)', desc: '整合 60+ 種 Markdown 設計系統規格書、50+ 套品牌規格書與 10 種創作技能，支援常用比例、裝置解析度選擇及客製化受眾，並提供 AI 提示詞優化以生成極具設計感的排版圖卡。' },
                    { color: 'bg-amber-50 text-amber-600', emoji: '📐', title: '專業工作區域系統', desc: '建立多個獨立設計版面，內建 IG、A4、名片等預設尺寸，一鍵同時匯出多個工作區域。' },
                    { color: 'bg-emerald-50 text-emerald-600', emoji: '📸', title: '設計師級影像處理', desc: '風格複製、圖片調和、AI 去背、高畫質放大、外擴繪圖、局部重繪、魔法分層，Moodboard 製作效率倍增。' },
                    { color: 'bg-rose-50 text-rose-600', emoji: '📝', title: '便利貼即是 AI 指令', desc: '便利貼不只是記事，更是生圖的起點。支援上傳最多 8 張參考圖，可自由融合或指定每張用途。' },
                    { color: 'bg-blue-50 text-blue-600', emoji: '🖋️', title: '完整排版工具', desc: '多字體、彎曲文字、精細行距字距、邊框陰影光暈，讓文字排版也能設計到底。' },
                  ].map((item, i) => (
                    <div key={i} className="flex gap-4 p-4 rounded-xl bg-white/60 border border-yohaku-border-light shadow-sm hover:shadow-md transition-shadow">
                      <div className={`w-10 h-10 flex-shrink-0 ${item.color} rounded-lg flex items-center justify-center text-xl`}>{item.emoji}</div>
                      <div>
                        <h3 className="font-bold text-yohaku-text-main mb-1 text-sm">{item.title}</h3>
                        <p className="text-xs text-gray-600 leading-relaxed">{item.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* GUIDE */}
            {activeSection === 'guide' && (
              <div className="p-8">
                <h2 className="text-2xl font-bold text-yohaku-text-main mb-1" style={{ fontFamily: "'Noto Serif JP', serif" }}>功能指南</h2>
                <p className="text-sm text-yohaku-text-muted mb-8">系統操作手冊與深度功能解析</p>
                <div className="space-y-6">

                  {/* 1. 核心畫布操作 */}
                  <div className="bg-white/80 rounded-xl p-6 border border-gray-100 shadow-sm">
                    <h3 className="text-[10px] font-bold text-gray-400 tracking-widest mb-4 uppercase border-b border-gray-100 pb-2">1. 核心畫布操作 (Core Canvas)</h3>
                    <div className="grid grid-cols-2 gap-x-6 gap-y-4">
                      {[
                        { t: '無限畫布', d: '不被邊界限制的創作空間，自由拖曳 (Pan) 與縮放 (Zoom)。' },
                        { t: '選取工具', d: '點擊單選，拖曳框選多物件，Shift 加選/減選。' },
                        { t: '抓手工具', d: '啟用後拖曳平移畫布，不誤觸物件（快捷鍵：按住空白鍵）。' },
                        { t: '縮放控制', d: '右下角按鈕或滑鼠滾輪縮放，支援「適合畫面」一鍵回正。' },
                        { t: '智慧對齊參考線', d: '右鍵空白畫布可開啟/關閉。拖曳物件時自動吸附鄰近物件的邊界與中心線，並顯示紅色輔助虛線。' },
                      ].map((item, i) => (
                        <div key={i}>
                          <h4 className="font-bold text-gray-800 text-[13px] mb-1">{item.t}</h4>
                          <p className="text-[11px] text-gray-500 leading-relaxed">{item.d}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 2. 工作區域 */}
                  <div className="bg-white/80 rounded-xl p-6 border border-gray-100 shadow-sm">
                    <h3 className="text-[10px] font-bold text-gray-400 tracking-widest mb-4 uppercase border-b border-gray-100 pb-2">2. 工作區域 (Artboard)</h3>
                    <div className="grid grid-cols-2 gap-x-6 gap-y-4 mb-4">
                      {[
                        { t: '建立工作區域', d: '建立固定尺寸設計框，適合海報、貼文等有明確邊界的作品。' },
                        { t: '預設尺寸', d: '內建社群媒體 (IG/FB)、網頁 (1920/手機)、印刷 (A4/名片) 及自訂。' },
                        { t: '命名與管理', d: '點擊工作區域開啟設定面板，自訂名稱、調整尺寸。拖曳名稱標籤可連同內容一起移動。' },
                        { t: '匯出格式與尺寸', d: '可選 PNG／JPG／WebP 與 1x–3x 尺寸，面板即時預估檔案大小。選取 2 個以上工作區域可一鍵批次匯出。' },
                      ].map((item, i) => (
                        <div key={i}>
                          <h4 className="font-bold text-gray-800 text-[13px] mb-1">{item.t}</h4>
                          <p className="text-[11px] text-gray-500 leading-relaxed">{item.d}</p>
                        </div>
                      ))}
                    </div>
                    <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
                      <h4 className="font-bold text-gray-800 text-[13px] mb-1">匯出 SVG／PDF（向量圖層）</h4>
                      <p className="text-[11px] text-gray-500 leading-relaxed">選取工作區域後點「匯出工作區域 (SVG)」，每個各自輸出為獨立 <code className="bg-white px-1 py-0.5 rounded border border-gray-200 text-gray-600 font-mono text-[10px]">.svg</code>。圖片、文字、形狀均為獨立物件，Adobe Illustrator 開啟後可個別編輯。另可匯出 PDF，文字可選擇保留可編輯或轉為外框。</p>
                    </div>
                  </div>

                  {/* 3. 創作工具 */}
                  <div className="bg-white/80 rounded-xl p-6 border border-gray-100 shadow-sm">
                    <h3 className="text-[10px] font-bold text-gray-400 tracking-widest mb-4 uppercase border-b border-gray-100 pb-2">3. 創作工具 (Creation Tools)</h3>
                    <div className="grid grid-cols-2 gap-x-6 gap-y-4">
                      {[
                        { t: '便利貼', d: '記錄想法或作為 AI 提示詞。可上傳最多 8 張參考圖，並選擇自由融合或逐張指定用途。' },
                        { t: '文字工具', d: '橫/直書、曲線文字、字距調整。進階效果含邊框、背景色、陰影、光暈、3x 高清轉換。右鍵可複製／貼上文字樣式。' },
                        { t: '手繪工具', d: '自由繪製草圖，筆刷與橡皮擦，支援透明背景繪圖。' },
                        { t: '線條 / 箭頭', d: '直線、雙向箭頭、圓點端點，可自訂虛線與顏色。' },
                        { t: '形狀工具', d: '矩形、圓形、多邊形等，支援漸層填色與漸層邊框、鎖定長寬比與 3x 高清轉換。' },
                        { t: '畫框工具', d: '建立特定比例虛線框 (如 16:9)，搭配便利貼直接生成圖片填入。' },
                      ].map((item, i) => (
                        <div key={i}>
                          <h4 className="font-bold text-gray-800 text-[13px] mb-1">{item.t}</h4>
                          <p className="text-[11px] text-gray-500 leading-relaxed">{item.d}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 4. AI 生成 */}
                  <div className="bg-white/80 rounded-xl p-6 border border-emerald-100 shadow-sm">
                    <h3 className="text-[10px] font-bold text-emerald-600 tracking-widest mb-4 uppercase border-b border-emerald-100 pb-2">4. AI 生成 (Generative AI)</h3>
                    <div className="grid grid-cols-2 gap-x-6 gap-y-4 mb-4">
                      {[
                        { t: '一鍵生成圖片', d: '框選圖片、手繪或便利貼，AI 生成高品質圖片。生成中畫布不鎖定。' },
                        { t: '多參考圖', d: '便利貼可直接上傳最多 8 張參考圖。「自由融合」讓 AI 綜合全部視覺線索；「指定用途」可標記人物、服裝、姿勢、風格、背景與光線。便利貼與畫布圖片混合生成時，送入模型的圖片總上限仍為 8 張。' },
                        { t: 'GPT Image 2.6／2.5 Sunburst／Flare', d: '使用 Atlas Cloud Key，支援文生圖與圖生圖，開啟透明背景時直接輸出含 alpha 通道的 PNG。Flare 速度優先、適合試稿與大量變體；Sunburst 精細度優先、適合產品圖與正式素材。' },
                        { t: 'GIF 動圖（GPT 2.6）', d: '生成設定的輸出格式選「GIF 動圖」，可設定影格數與每格時間。只選便利貼是文字生動圖，選取圖片則把該圖做成動圖。畫布上直接播放，右鍵可下載 .gif 或轉成靜態圖片。' },
                        { t: '構圖規劃（GPT 2.6）', d: '設定模型下筆前的思考程度，與品質分開、不另計費。換背景等小改動用低，文字多或版面複雜用中／高。' },
                        { t: '即夢 Seedream 5.0 Pro', d: '新一代旗艦模型，支援精細的文字生成與排版。需要透明背景時，軟體會在生成完成後自動去背並輸出 PNG。' },
                        { t: '隨機種子 (Seed)', d: '支援開啟自訂 Seed 隨機碼。便於鎖定特定光影特徵或構圖結構，進行連續性的一致畫面生成。' },
                        { t: '圖片逆向分析', d: '右鍵「提取提示詞」，AI 生成中英對照的詠唱咒語。' },
                        { t: '風格複製', d: 'AI 解構色彩、光影、畫風等 10 個維度，紋理/藝術樣式/手動三種貼上方式。' },
                        { t: '智慧去背', d: '右鍵「智慧去背」，依目前選擇的生圖模型（Gemini／GPT Image 2／即夢 Pro）隔離主體並去除背景，髮絲與半透明邊緣過渡更自然。' },
                        { t: '本機 AI 去背', d: '選取圖片後於編輯面板點擊「本機 AI 去背 (ISNet)」，推論完全在本機離線執行，免 API 額度（需下載本機 ISNet 模型）。' },
                        { t: '擴展圖片 (Outpainting)', d: '拖曳定義邊界，AI 自動進行擴圖與漸降 Poisson 拼接融合，100% 無縫保留原圖像素無痕接合（支援自動發想提示詞）。可選 Gemini、GPT Image 2／2.5／2.6 或即夢 Pro。' },
                        { t: '影像調和', d: '選取多張圖片，AI 調整光影色調融合為自然畫面（支援 2K 高清）。' },
                        { t: '原圖比例輸出', d: '生成設定選「原圖比例」，AI 依據參考圖的寬高比輸出，結果更貼合原始構圖。' },
                        { t: '視角轉換 & 智能放大', d: '改變拍攝角度。2x/4x 放大，智慧保持透明背景邊緣清晰。' },
                        { t: '文字辨識轉換 (OCR)', d: '右鍵點擊圖片選「文字辨識轉換」，Gemini AI 辨識圖中所有文字並輸出可複製文字，支援中、英、日等多語言混排。' },
                      ].map((item, i) => (
                        <div key={i}>
                          <h4 className="font-bold text-emerald-800 text-[13px] mb-1">{item.t}</h4>
                          <p className="text-[11px] text-gray-600 leading-relaxed">{item.d}</p>
                        </div>
                      ))}
                    </div>
                    {/* 設計大師 */}
                    <div className="bg-purple-50/20 border border-purple-100/80 rounded-xl p-4 mb-3">
                      <h4 className="font-bold text-purple-950 text-[13px] mb-1">✦ 設計大師 (Design Master)</h4>
                      <p className="text-[11px] text-gray-700 leading-relaxed mb-2">整合 60+ 種 Markdown 設計系統規格書與 50+ 品牌設計規格書，專為高排版性圖卡與插圖設計。支援 11 種專業創作技能，可自訂版面、裝置解析度、比例與受眾定位。</p>
                      <div className="grid grid-cols-2 gap-1.5 mb-2">
                        {[
                          { label: '模切貼圖', desc: '可切換「單圖、三視圖、貼貼套組」版面，支援一鍵表情與自訂壓字效果。選白色背景時會自動純化成純白。' },
                          { label: '圖示設計', desc: '一鍵生成單張或一整套 Icon 系列。支援 12 種對標風格與自訂背景底色設定，純白背景會自動純化。' },
                          { label: '精緻封面', desc: '適用於部落格、簡報或社群網站首圖封面' },
                          { label: '標誌設計', desc: '品牌標準字、徽章與商標 LOGO 設計' },
                          { label: '資訊圖表', desc: '便當網格、流程圖、對比圖等數據視覺化' },
                          { label: '社群圖卡', desc: 'IG、小紅書等社群貼文專用排版卡片' },
                          { label: '文章插畫', desc: '文章主要章節的風格一致概念插圖' },
                          { label: '知識漫畫', desc: '多格漫畫分鏡，生動講解故事或教學知識點' },
                          { label: '簡報投影片', desc: '排版完整、適合社群分享的單頁簡報底圖' },
                          { label: '網頁 UI', desc: '首頁、後台、App 等 UI 介面視覺排版' },
                          { label: '標準字設計', desc: '中／日／英原創標準字：輸入文案、選「我的審美 DNA」風格卡，自動加上字形鎖與反電腦字體規則。可出 2×2 提案，預設透明背景直接進畫布。' },
                        ].map((m, i) => (
                          <div key={i} className="bg-white/80 border border-purple-100/50 rounded-lg px-2.5 py-2">
                            <div className="font-bold text-purple-700 text-[11px] mb-0.5">{m.label}</div>
                            <div className="text-gray-500 text-[10px] leading-snug">{m.desc}</div>
                          </div>
                        ))}
                      </div>
                      <div className="text-[11px] text-purple-900 bg-white/80 px-3 py-2 rounded-lg">✔ 內建 60+ 種藝術風格與 50+ 品牌預設。支援 <code className="font-mono bg-purple-50 px-1 rounded">16:9 / 4:3 / 1:1 / 3:4 / 9:16</code> 等比例與多種手機/平板/桌面/瀏覽器解析度。各模式均支援「✨ AI 提示詞優化」重寫最佳指令。</div>
                    </div>

                    {/* 筆刷局部重繪 */}
                    <div className="bg-purple-50/20 border border-purple-100/80 rounded-xl p-4 mb-3">
                      <h4 className="font-bold text-purple-950 text-[13px] mb-1">✦ 筆刷局部重繪</h4>
                      <p className="text-[11px] text-gray-700 leading-relaxed mb-2">支援雙模式切換，整合 AI 智慧填充與經典數位繪圖工具：</p>
                      <div className="grid grid-cols-2 gap-1.5 mb-2">
                        {[
                          { label: 'AI 重繪', desc: '塗抹遮罩以替換或移除物件，支援本機 LaMa/MI-GAN WebGPU 極速推理與 4x 局部超分縫合。' },
                          { label: '手繪編輯', desc: '直接像素塗抹改色，提供軟硬筆刷、去背橡皮擦（直接擦除為透明格底）、吸管吸色、拉幾何色塊與獨立 Undo/Redo。' },
                          { label: '圈選標記', desc: '選用 GPT 2.6 時可切換：隨手圈出位置並用文字說明要改什麼，不必塗滿；實際範圍由 AI 判斷。' },
                          { label: '模型選擇', desc: '可選 GPT Image 2／2.5／2.6、即夢 Seedream 5.0 Pro 或 Gemini，並可上傳參考圖指定替換物件或風格。' },
                        ].map((m, i) => (
                          <div key={i} className="bg-white/80 border border-purple-100/50 rounded-lg px-2.5 py-2">
                            <div className="font-bold text-purple-700 text-[11px] mb-0.5">{m.label}</div>
                            <div className="text-gray-500 text-[10px] leading-snug">{m.desc}</div>
                          </div>
                        ))}
                      </div>
                      <div className="text-[11px] text-purple-900 bg-white/80 px-3 py-2 rounded-lg">✔ 本機 LaMa / MI-GAN WebGPU 推理完全在瀏覽器端執行，流暢且無耗能限制。</div>
                    </div>

                    {/* 魔法分層 */}
                    <div className="bg-purple-50/20 border border-purple-100/80 rounded-xl p-4 mb-3">
                      <h4 className="font-bold text-purple-950 text-[13px] mb-1">✦ 魔法分層 (Magic Layering)</h4>
                      <p className="text-[11px] text-gray-700 leading-relaxed mb-2">右鍵「魔法分層」，AI 自動識別人物、產品、文字、裝飾等語意元素進行分割並補全背景。分析後會在原圖上以編號框線標出每一層，生成前可改名、合併、拆開、刪除，也能拉框或輸入名稱追加漏掉的物件。已自成一層的東西（如眼鏡、手上的物品）會從其他層移除並補回被遮住的部分，各層維持原圖的角度與比例。完成後可對單一圖層右鍵「重做此圖層」。</p>
                      <div className="text-[11px] text-purple-900 bg-white/80 px-3 py-2 rounded-lg">✔ 可選 Gemini、GPT Image 2／2.5／2.6 或即夢 Pro。GPT 2.5／2.6 直接輸出透明圖層；其他模型可勾「高精度邊緣」。透明背景的原圖自動略過背景層。需 <code className="font-mono bg-purple-50 px-1 rounded">Atlas Key</code>；未設定時降級為 Gemini 模式。</div>
                    </div>

                    {/* 一鍵拆分貼圖 */}
                    <div className="bg-purple-50/20 border border-purple-100/80 rounded-xl p-4 mb-3">
                      <h4 className="font-bold text-purple-950 text-[13px] mb-1">✦ 一鍵拆分貼圖</h4>
                      <p className="text-[11px] text-gray-700 leading-relaxed">右鍵點擊圖片選「一鍵拆分貼圖」，可自動將套組中相鄰的多張貼圖獨立分割。支援彈出對話框手動輸入預估數量（進行高精度的網格谷底均分），或直接點擊確定進行智慧自動偵測。拆分後會自動為每張子貼圖去背並個別存入本地快取。</p>
                    </div>

                    {/* Magic Style */}
                    <div className="bg-purple-50/20 border border-purple-100/80 rounded-xl p-4 mb-3">
                      <h4 className="font-bold text-purple-950 text-[13px] mb-1">✦ Magic Style 風格庫</h4>
                      <p className="text-[11px] text-gray-600 leading-relaxed">內建 150+ 種藝術風格，涵蓋 12 大分類：繪畫插畫、動漫漫畫、攝影底片、數位藝術、特殊材質、次文化少女暗黑、新世代潮流、節慶限定、歷史宗教、稀有新趨勢、經典數位相機與CCD模擬、光學硬體與AI氛圍。一鍵套用至選取圖片，生成設定面板也可預設參考風格。</p>
                    </div>

                    {/* 品牌與行銷工具組 */}
                    <div className="bg-blue-50/20 border border-blue-100/80 rounded-xl p-4 mb-3">
                      <h4 className="font-bold text-blue-900 text-[13px] mb-1.5">✦ 品牌與行銷工具組 (Brand & Marketing)</h4>
                      <p className="text-[11px] text-gray-700 leading-relaxed mb-2">整合電商商品與品牌視覺的批次物料生成系統，快速輸出成套規格資產：</p>
                      <div className="grid grid-cols-1 gap-2 mb-2.5">
                        {[
                          { label: '產品行銷組圖', desc: '選擇去背產品圖，一鍵生成成套電商行銷物料與情境套圖（Amazon/Shopify/Meta 廣告等）。支援「保持整組風格與色調一致」功能，自動由 Gemini 提取商品配色與光影特測，並鎖定批次隨機 Seed，達到完美的品牌統一感。' },
                          { label: '延伸品牌套件', desc: '選取主標誌（Logo）圖片，輸入品牌名稱與標語（Slogan），一鍵延伸生成信封、名片、提袋、馬克杯等多種真實質感的品牌樣機（Mockup）展示。' },
                          { label: '一鍵跨平台適配', desc: '選取任意圖像或設計稿，一鍵重新剪裁與排版，自動生成為多種常用的社群與廣告比例尺寸（如 1:1、16:9、9:16），自動適配多平台格式。' },
                        ].map((m, i) => (
                          <div key={i} className="bg-white/80 border border-blue-50 rounded-xl p-3 shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
                            <div className="font-bold text-blue-700 text-[12px] mb-1">{m.label}</div>
                            <div className="text-gray-600 text-[11px] leading-relaxed font-normal">{m.desc}</div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* 物件感知編輯 */}
                    <div className="bg-cyan-50/20 border border-cyan-100 rounded-xl p-4 mb-3">
                      <h4 className="font-bold text-cyan-900 text-[13px] mb-1">✦ 物件感知編輯</h4>
                      <p className="text-[11px] text-gray-700 leading-relaxed mb-2">雙擊圖片進入編輯器，Gemini 自動識別圖中所有物件並用 SAM2 精準去背，每個物件成為獨立圖層，可分別修改提示詞重繪、切換版本、或單獨匯入畫布。</p>
                      <div className="grid grid-cols-2 gap-1.5 mb-2">
                        {[
                          { label: '語意分層', desc: 'Gemini 偵測 + SAM2 精準去背，自動分類主角／商品／文字／裝飾' },
                          { label: '智能點選', desc: '點一下圖中任意位置，SAM2 自動抓出點選處的完整物件邊緣' },
                          { label: '矩形框選', desc: '拖曳框住目標區域，SAM2 切出框內主體物件' },
                          { label: '筆塗選取', desc: '筆刷塗抹任意形狀區域，本機 SAM2 或 fal.ai 均支援' },
                          { label: '多點精確選取', desc: '左鍵放前景點、右鍵放背景排除點，多點組合精準控制分割範圍' },
                          { label: '文字編輯', desc: '切換至文字模式，點選並直接修改圖中文字內容，字數增減自動適配排版重繪' },
                          { label: 'OCR 雙引擎', desc: '支援 Gemini 雲端或本機 PaddleOCR-v4 離線偵測，精確掃描圖中所有設計字塊' },
                          { label: '物件重繪', desc: '選物件改提示詞，GPT Image 2／2.5／2.6、即夢 Pro 或 Gemini 重繪後自動切割回貼' },
                          { label: '版本管理', desc: '每次重繪產生新版本分頁，可切換比較或刪除' },
                          { label: 'LaMa 純背景', desc: '一鍵移除所有前景，生成乾淨純背景圖層' },
                        ].map((m, i) => (
                          <div key={i} className="bg-white/80 border border-cyan-100/50 rounded-lg px-2.5 py-2">
                            <div className="font-bold text-cyan-700 text-[11px] mb-0.5">{m.label}</div>
                            <div className="text-gray-500 text-[10px] leading-snug">{m.desc}</div>
                          </div>
                        ))}
                      </div>
                      <div className="text-[11px] text-cyan-800 bg-white/80 px-3 py-2 rounded-lg">✔ 語意分層需 <code className="font-mono bg-cyan-50 px-1 rounded">Gemini Key</code>；物件重繪最佳品質需 <code className="font-mono bg-cyan-50 px-1 rounded">Atlas Key</code>（GPT Image 2）或 <code className="font-mono bg-cyan-50 px-1 rounded">Gemini Key</code>；SAM2 分割需 <code className="font-mono bg-cyan-50 px-1 rounded">fal.ai Key</code> 或下載本機模型。</div>
                    </div>

                    {/* 快速去背 */}
                    <div className="bg-orange-50/40 border border-orange-100 rounded-xl p-4">
                      <h4 className="font-bold text-orange-900 text-[13px] mb-1">✦ 快速去背（BiRefNet）</h4>
                      <p className="text-[11px] text-gray-700 leading-relaxed mb-2">右鍵點擊圖片選「快速去背」，精度優於智慧去背。提供 6 種專用模式，依圖片類型選擇最佳結果。</p>
                      <div className="grid grid-cols-2 gap-1.5 mb-2">
                        {[
                          { label: '輕量', desc: 'Logo / 標準字 / 純色背景' },
                          { label: '重量級', desc: '產品 / 光滑物件 / 漸層背景' },
                          { label: '人像', desc: '人物 / 臉部 / 髮型優化' },
                          { label: '髮絲', desc: '毛髮 / 婚紗 / 玻璃透明物' },
                          { label: '輕量 2K', desc: '高解析度大圖（輕量版）' },
                          { label: '動態', desc: '自動解析度 / 尺寸不固定' },
                        ].map((m, i) => (
                          <div key={i} className="bg-white/80 border border-orange-100 rounded-lg px-2.5 py-1.5">
                            <span className="font-bold text-orange-700 text-[11px]">{m.label}</span>
                            <span className="text-gray-500 text-[10px] ml-1">{m.desc}</span>
                          </div>
                        ))}
                      </div>
                      <div className="text-[11px] text-orange-800 bg-white/80 px-3 py-2 rounded-lg">✔ 需 <code className="font-mono bg-orange-100 px-1 rounded">fal.ai Key</code>；未設定時右鍵選單不顯示此功能。</div>
                    </div>
                  </div>

                  {/* 5. 圖片編輯 */}
                  <div className="bg-white/80 rounded-xl p-6 border border-gray-100 shadow-sm">
                    <h3 className="text-[10px] font-bold text-gray-400 tracking-widest mb-4 uppercase border-b border-gray-100 pb-2">5. 圖片編輯 (Image Editing)</h3>
                    <div className="grid grid-cols-2 gap-x-6 gap-y-4">
                      {[
                        { t: '基礎與進階調整', d: '亮度、對比、飽和度、色溫、亮部、陰影、銳化等細節調整。' },
                        { t: '混合模式 & 淡出', d: '色彩增值、濾色等混合模式。方向性淡出 (上下左右/放射) 柔和邊緣。' },
                        { t: '邊距裁剪', d: '非破壞性裁剪。數值面板支援直觀的「上、下、左、右」邊距輸入，支援失焦或回車防呆約束，並動態呈現裁剪後的最終解析度。' },
                        { t: '陰影效果', d: '投影跟隨像素形狀，下載或合併均能完美保留去背圖層的陰影邊界。' },
                        { t: '精準尺寸調整', d: '右鍵點擊圖片選「調整圖片尺寸」，可直接輸入寬高數值，支援比例鎖定鈕 🔗（防止拉伸）或解鎖，並提供 50%/150%/200% 與「還原原圖大小」快捷鍵。' },
                        { t: '下載圖片', d: '右鍵點擊圖片選「下載圖片」，存為 PNG，透明背景完整保留；GIF 動圖會保留原檔。多選圖片後右鍵可批次下載，自動逐一匯出所有選取圖片。' },
                      ].map((item, i) => (
                        <div key={i}>
                          <h4 className="font-bold text-gray-800 text-[12px] mb-0.5">{item.t}</h4>
                          <p className="text-[11px] text-gray-500 leading-relaxed">{item.d}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 6. 圖層管理 */}
                  <div className="bg-white/80 rounded-xl p-6 border border-gray-100 shadow-sm">
                    <h3 className="text-[10px] font-bold text-gray-400 tracking-widest mb-4 uppercase border-b border-gray-100 pb-2">6. 圖層管理 (Layer Management)</h3>
                    <div className="grid grid-cols-2 gap-x-6 gap-y-4">
                      {[
                        { t: '圖層面板 / 群組', d: '拖曳排序、隱藏/鎖定。Ctrl+G 綁定多物件為群組。多選物件可一起縮放與旋轉。' },
                        { t: '對齊與分佈', d: '選取 2 個以上物件，選取框上方浮現對齊列：靠左/置中/靠右、靠上/置中/靠下。3 個以上可水平/垂直等距分佈。鎖定物件與工作區域不受影響，可復原。' },
                        { t: '合併圖層', d: '選取多物件壓平為 PNG，自動裁切透明邊界，3x 高清渲染，保留陰影淡出效果。' },
                        { t: '保留透明背景', d: 'GPT Image 2.6／2.5 Sunburst／Flare 可直接保留透明參考圖並生成原生透明 PNG，避免色底壓平與二次去背。其他模型沿用先壓平、生成後還原透明的流程。' },
                      ].map((item, i) => (
                        <div key={i}>
                          <h4 className="font-bold text-gray-800 text-[12px] mb-0.5">{item.t}</h4>
                          <p className="text-[11px] text-gray-500 leading-relaxed">{item.d}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 7. 系統功能 */}
                  <div className="bg-white/80 rounded-xl p-6 border border-blue-100 shadow-sm">
                    <h3 className="text-[10px] font-bold text-blue-500 tracking-widest mb-4 uppercase border-b border-blue-100 pb-2">7. 系統功能 (System)</h3>
                    <div className="grid grid-cols-2 gap-x-6 gap-y-4 mb-4">
                      <div>
                        <h4 className="font-bold text-gray-800 text-[13px] mb-1">轉換為圖片</h4>
                        <p className="text-[11px] text-gray-600 leading-relaxed">對文字、形狀、箭頭右鍵轉換，3 倍超取樣確保清晰銳利。</p>
                      </div>
                      <div>
                        <h4 className="font-bold text-gray-800 text-[13px] mb-1">復原 / 重做</h4>
                        <p className="text-[11px] text-gray-600 leading-relaxed">完整歷史記錄，<kbd className="px-1 py-0.5 bg-gray-100 border border-gray-200 rounded font-mono text-[10px]">Cmd+Z</kbd> 復原、<kbd className="px-1 py-0.5 bg-gray-100 border border-gray-200 rounded font-mono text-[10px]">Cmd+Shift+Z</kbd> 重做。</p>
                      </div>
                    </div>
                    {/* 檔案儲存系統 */}
                    <div className="bg-blue-50/40 border border-blue-100 rounded-xl p-4 mb-3">
                      <h4 className="font-bold text-blue-900 text-[13px] mb-2">💾 檔案儲存系統</h4>
                      <p className="text-[11px] text-gray-700 leading-relaxed mb-3">支援真實檔案存取，同時每秒自動存入瀏覽器本地 (LocalStorage)，不怕意外關閉。</p>
                      <div className="flex gap-2 mb-3">
                        <div className="bg-white px-2.5 py-1.5 rounded-lg border border-blue-100 text-[11px] text-gray-700 flex items-center gap-1.5">
                          <kbd className="font-mono font-bold text-blue-700 text-[10px]">Cmd+S</kbd> 儲存至同檔
                        </div>
                        <div className="bg-white px-2.5 py-1.5 rounded-lg border border-blue-100 text-[11px] text-gray-700 flex items-center gap-1.5">
                          <kbd className="font-mono font-bold text-blue-700 text-[10px]">Cmd+Shift+S</kbd> 另存新檔
                        </div>
                      </div>
                      <div className="bg-white/80 rounded-lg p-3 border border-blue-100/50 text-[11px]">
                        <div className="flex items-center gap-2 mb-2 flex-wrap">
                          <span className="font-bold text-gray-700">瀏覽器支援：</span>
                          <span className="bg-green-50 text-green-700 border border-green-200 px-1.5 py-0.5 rounded-full text-[10px]">Chrome / Brave ✓</span>
                          <span className="bg-green-50 text-green-700 border border-green-200 px-1.5 py-0.5 rounded-full text-[10px]">Edge ✓</span>
                          <span className="bg-gray-100 text-gray-500 border border-gray-200 px-1.5 py-0.5 rounded-full text-[10px]">Firefox / Safari △</span>
                        </div>
                        <p className="text-gray-600 leading-relaxed mb-2"><strong className="text-gray-700">Firefox / Safari 降級模式：</strong>不支援直接寫入檔案，Cmd+S 與右鍵選單改為顯示「匯出畫布」（強制下載新 .json 檔）與「匯入畫布」（選擇舊 .json 開啟）。LocalStorage 自動存檔仍正常運作。</p>
                        <p className="text-gray-600 leading-relaxed"><strong className="text-orange-600">Brave 手動開啟模式：</strong>網址列輸入 <code className="bg-orange-50 text-orange-700 px-1 rounded border border-orange-100 font-mono text-[10px]">brave://flags</code>，搜尋「file system」，找到 File System Access API 設為 Enabled，重啟即可使用存檔系統。</p>
                      </div>
                    </div>
                    {/* 清除存檔 */}
                    <div className="bg-red-50/40 border border-red-100 rounded-xl p-4">
                      <h4 className="font-bold text-red-700 text-[13px] mb-1">🗑 清除存檔</h4>
                      <p className="text-[11px] text-gray-700 leading-relaxed">右鍵空白畫布選底部紅色「清除存檔」，清除所有 LocalStorage 資料，釋放空間或解決容量警告。</p>
                      <p className="text-[11px] text-red-600 font-medium mt-1.5">⚠️ 操作不可復原，請謹慎使用。</p>
                    </div>
                  </div>

                  {/* 8. 節點工作流 */}
                  <div className="bg-white/80 rounded-xl p-6 border border-indigo-100 shadow-sm">
                    <h3 className="text-[10px] font-bold text-indigo-600 tracking-widest mb-4 uppercase border-b border-indigo-100 pb-2">8. 節點工作流 (Node Workflow)</h3>
                    <p className="text-[11px] text-gray-700 leading-relaxed mb-3">
                      右鍵點擊圖片或便利貼選擇<strong>「建立節點工作流」</strong>，可將其轉為工作流群組。<strong>雙擊群組</strong>即可進入無限畫布的子空間，進行視覺化的節點邏輯編排與多步驟批次處理。
                    </p>
                    <div className="grid grid-cols-2 gap-x-6 gap-y-4 mb-4">
                      {[
                        { t: '建立與進入', d: '右鍵選單建立後雙擊該元件即可進入工作流子畫布，可新增多個節點並連線。' },
                        { t: '輸入與輸出節點', d: '輸入節點傳遞原始圖片/文字，輸出節點回傳最終合成結果。工具列「插入圖片」支援工作流內圖片直接合成。' },
                        { t: '即夢圖層分離', d: '在工作流中可串接「圖層分離 (Layer Split)」節點，由 Gemini 分析物件、即夢逐層生成，再由軟體去背並整理成可編輯圖層。' },
                        { t: '多參考圖生圖', d: '生圖節點（Atlas 路徑）支援連接多張圖片作為風格與特徵參考圖，進行高品質多圖融合生成。' },
                        { t: '豐富的節點種類', d: '包含：生圖、去背、智慧放大、視角轉換、風格複製、產品行銷組圖、品牌套件、跨平台適配、LINE 貼圖、提示詞優化、擴圖等多達 20 餘種專業節點。' },
                        { t: '連線與執行', d: '滑鼠拖曳節點連接埠即可建立連線，點擊節點的「執行」或最外層一鍵批次執行，運算完成後可預覽各節點產出。' },
                      ].map((item, i) => (
                        <div key={i}>
                          <h4 className="font-bold text-indigo-800 text-[13px] mb-1">{item.t}</h4>
                          <p className="text-[11px] text-gray-500 leading-relaxed">{item.d}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 9. 常用快捷鍵 */}
                  <div className="bg-gray-50 border border-gray-100 rounded-xl p-6 shadow-sm">
                    <h3 className="text-[10px] font-bold text-yohaku-text-muted tracking-widest mb-4 uppercase">9. 常用快捷鍵 (SHORTCUTS)</h3>
                    <div className="grid grid-cols-4 gap-3 text-center">
                      {SHORTCUTS.map((s, i) => (
                        <div key={i}>
                          <div className="bg-white border border-gray-200 rounded py-1.5 font-mono text-[10px] text-yohaku-text-main mb-1">{s.key}</div>
                          <span className="text-[9px] text-yohaku-text-muted">{s.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                </div>
              </div>
            )}

            {/* CONSULTANT */}
            {activeSection === 'consultant' && (
              <div className="flex flex-col h-full p-8">
                <div className="mb-4">
                  <h2 className="text-2xl font-bold text-yohaku-text-main" style={{ fontFamily: "'Noto Serif JP', serif" }}>靈感顧問</h2>
                  <p className="text-xs text-purple-600 font-medium flex items-center gap-1 mt-1">
                    <span className="w-2 h-2 rounded-full bg-purple-500 animate-pulse inline-block" /> AI 隨時待命
                  </p>
                </div>
                <div className="flex-1 bg-white/60 rounded-2xl p-6 border border-white shadow-inner overflow-y-auto mb-4 flex flex-col gap-4 min-h-0">
                  {chatHistory.map(msg => (
                    <div key={msg.id} className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : ''}`}>
                      {msg.role === 'ai' && (
                        <div className="w-9 h-9 rounded-full bg-purple-600 flex-shrink-0 flex items-center justify-center text-white shadow-md"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/></svg></div>
                      )}
                      <div className={`space-y-2 max-w-[85%] ${msg.role === 'user' ? 'order-first' : ''}`}>
                        <div className={`p-4 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap shadow-sm
                          ${msg.role === 'user'
                            ? 'bg-gray-900 text-white rounded-tr-sm'
                            : 'bg-white border border-purple-100 text-yohaku-text-main rounded-tl-sm'}`}>
                          {msg.text}
                        </div>
                        {msg.role === 'ai' && onCreateSticky && msg.id !== 'welcome' && (
                          <button onClick={() => handleCreateSticky(msg.text)}
                            className="text-xs font-bold text-purple-600 bg-purple-50 px-3 py-1.5 rounded-lg hover:bg-purple-100 transition-colors flex items-center gap-1 ml-1">
                            📝 產生為便利貼
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                  {isThinking && (
                    <div className="flex gap-3">
                      <div className="w-9 h-9 rounded-full bg-purple-600 flex-shrink-0 flex items-center justify-center text-white shadow-md"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/></svg></div>
                      <div className="flex items-center gap-1.5 bg-white border border-purple-50 p-3 rounded-2xl rounded-tl-sm shadow-sm">
                        {[0, 0.2, 0.4].map((d, i) => <div key={i} className="w-1.5 h-1.5 bg-purple-500 rounded-full animate-bounce" style={{ animationDelay: `${d}s` }} />)}
                      </div>
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>
                <div className="relative bg-white rounded-2xl border border-gray-200 shadow-sm flex items-end focus-within:ring-2 focus-within:ring-purple-200 transition-all overflow-hidden">
                  <textarea
                    value={inputValue}
                    onChange={e => setInputValue(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="輸入想法（雙擊 Enter 送出，單擊換行）..."
                    className="w-full bg-transparent border-none py-3 pl-4 pr-12 text-sm text-gray-700 focus:outline-none resize-none min-h-[50px] max-h-[120px] leading-relaxed"
                    disabled={isThinking}
                    rows={2}
                  />
                  <button onClick={handleSend} disabled={isThinking || !inputValue.trim()}
                    className={`absolute bottom-2.5 right-2.5 w-8 h-8 rounded-xl flex items-center justify-center transition-all
                      ${inputValue.trim() ? 'bg-gray-900 text-white hover:bg-gray-700 shadow-md' : 'bg-gray-100 text-gray-600 cursor-not-allowed'}`}>
                    <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/></svg>
                  </button>
                </div>
                <p className="text-center text-[9px] text-yohaku-text-muted mt-2">連按兩次 Enter 可快速送出</p>
              </div>
            )}

            {/* SECURITY */}
            {activeSection === 'security' && (
              <div className="p-8">
                <h2 className="text-2xl font-bold text-yohaku-text-main mb-6" style={{ fontFamily: "'Noto Serif JP', serif" }}>安全性與費用</h2>
                <div className="space-y-5">
                  <div className="bg-blue-50/80 border border-blue-100 rounded-xl p-6">
                    <h3 className="text-blue-900 font-bold mb-3 flex items-center gap-2 text-sm">🔒 安全性說明</h3>
                    <ul className="text-sm text-blue-800 space-y-2 opacity-80 [&>li]:pl-[1.3em] [&>li]:[text-indent:-1.3em]">
                      <li>・ <span className="font-bold">在地化存儲：</span>API 金鑰僅儲存於個人瀏覽器 LocalStorage，不會傳送至開發者伺服器。</li>
                      <li>・ <span className="font-bold">持久化設定：</span>關閉頁面後設定仍保留（無痕模式除外）。</li>
                      <li>・ <span className="font-bold">用戶責任：</span>請妥善保管 API 金鑰，切勿洩漏給他人。</li>
                    </ul>
                  </div>
                  <div className="bg-white/80 border border-yohaku-border-light rounded-xl p-6 shadow-sm">
                    <h3 className="text-yohaku-text-main font-bold mb-4 text-sm">💰 關於 API 使用費用</h3>
                    <div className="space-y-4">
                      <div className="flex justify-between items-center pb-3 border-b border-yohaku-border-light">
                        <span className="text-sm font-medium">軟體授權</span>
                        <span className="text-sm text-emerald-600 font-bold">YOHAKU 完全免費</span>
                      </div>
                      <div className="pb-3 border-b border-yohaku-border-light">
                        <span className="text-sm font-medium block mb-1">第三方計費</span>
                        <ul className="text-xs text-gray-600 space-y-1 [&>li]:pl-[1.3em] [&>li]:[text-indent:-1.3em]">
                          <li>・ <span className="font-bold">Gemini API：</span>費用由您的 Google 帳號直接扣款，依 Google 官方政策計費。</li>
                          <li>・ <span className="font-bold">Atlas Cloud API：</span>費用由您的 Atlas Cloud 帳號扣款，依使用模型與次數計費。</li>
                          <li>・ <span className="font-bold">fal.ai API：</span>費用由您的 fal.ai 帳號扣款，依模型推理時間（compute seconds）計費。</li>
                        </ul>
                      </div>
                      {/* Gemini 模型 */}
                      <div className="pb-3 border-b border-yohaku-border-light">
                        <span className="text-sm font-bold text-yohaku-text-main block mb-2">🔵 Gemini 生圖模型（需 Gemini API Key）</span>
                        <ul className="text-xs text-gray-600 space-y-2 leading-relaxed mb-3 [&>li]:pl-[1.3em] [&>li]:[text-indent:-1.3em]">
                          <li>・ <span className="font-bold text-gray-600">gemini-3.1-flash-lite</span>：提示詞生成、圖片分析。免費額度高（約 2,000 次/日）。</li>
                          <li>・ <span className="font-bold text-gray-600">生圖模型</span>：在「生成設定 → 生圖模型」選單切換（Nano Banana 2.1 / 3 / Pro / 2 Lite），頂部會顯示目前用的模型。放大、擴圖、局部重繪、魔法分層則在各自的面板裡選模型。需付費使用。</li>
                        </ul>
                        <span className="text-xs font-bold text-yohaku-text-main block mb-2">Gemini 生圖模型比較：</span>
                        <div className="overflow-x-auto">
                          <table className="w-full text-[10px] text-gray-600 border-collapse">
                            <thead>
                              <tr className="border-b border-gray-200">
                                <th className="text-left py-1.5 pr-2 font-medium text-yohaku-text-muted w-1/4">維度</th>
                                <th className="text-left py-1.5 pr-2 font-medium text-yohaku-text-main">Flash-Lite (極速)</th>
                                <th className="text-left py-1.5 pr-2 font-medium text-yohaku-text-main">Nano Banana 2.1 (預設)</th>
                                <th className="text-left py-1.5 font-medium text-yohaku-text-main">Pro</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                              {[
                                ['底層架構', 'gemini-3.1-flash-lite-image', 'gemini-nano-banana-2.1', 'gemini-3-pro-image'],
                                ['生成速度', '小於 4 秒', '4–6 秒', '8–12 秒'],
                                ['輸出解析度', '1K', '1K / 2K / 4K', '1K / 2K / 4K'],
                                ['文字渲染', '短句・標籤準確', '標題・圖表排版更準', '長句・複雜排版精準'],
                                ['提示詞理解', '高吞吐量・低成本', '視覺直覺・大眾描述', '精確參數（焦距・材質）'],
                              ].map(([dim, lite, flash, pro]) => (
                                <tr key={dim}>
                                  <td className="py-1.5 pr-2 text-yohaku-text-muted">{dim}</td>
                                  <td className="py-1.5 pr-2 text-gray-600">{lite}</td>
                                  <td className="py-1.5 pr-2 text-gray-600">{flash}</td>
                                  <td className="py-1.5 text-gray-600">{pro}</td>
                                </tr>
                              ))}
                              <tr>
                                <td className="py-1.5 pr-2 text-yohaku-text-muted align-top">物件連續性</td>
                                <td className="py-1.5 pr-2 text-gray-600 align-top">每次獨立生成</td>
                                <td className="py-1.5 pr-2 text-gray-600 align-top">多輪編輯一致性提升<br/>最多 4 角色・10 物件</td>
                                <td className="py-1.5 text-gray-600 align-top">鎖定角色視覺特徵<br/>跨圖外觀一致・最多 14 物件</td>
                              </tr>
                            </tbody>
                          </table>
                        </div>

                        {/* 模型限制提示 */}
                        <div className="mt-3 p-3 bg-purple-50/50 rounded-xl border border-purple-100/50 space-y-2 text-[10px] text-gray-600 leading-relaxed">
                          <div className="font-bold text-purple-800 text-[11px] flex items-center gap-1">
                            💡 選用建議與限制提示：
                          </div>
                          <ul className="list-disc list-inside space-y-1">
                            <li><span className="font-bold">Lite (極速)</span>：適合快速草稿預覽，**最大輸出解析度限制為 1K**，不支援角色/物件一致性特徵鎖定。</li>
                            <li><span className="font-bold">Flash (預設)</span>：已升級為 Nano Banana 2.1，速度與費用維持 Flash 等級，畫質、文字渲染與多輪編輯一致性提升，**支援 2K/4K 輸出**，適合日常大多數插畫與常規去背調和。</li>
                            <li><span className="font-bold">Pro (高階)</span>：速度慢但品質最佳，特別適合複雜的文字渲染與物理排版，且**支援最多 14 物件的跨圖特徵鎖定**。</li>
                            <li><span className="font-bold">Nano Banana 3</span>：勾選透明背景時**直接輸出透明 PNG**，另支援 21:9、1:4、4:1、1:8、8:1 等新比例。另外可在各功能面板選用它做**原生放大（最高 8K、不重畫內容）、擴圖與局部重繪（遮罩外完全不動）、魔法分層（一次拆好並補全背景）**。僅限付費 Gemini Key，不支援種子碼。局部重繪帶參考圖時預設改走通用重繪；可勾「實驗：參考圖也走原生遮罩」試試遮罩外完全不動的效果。</li>
                            <li><span className="font-bold">文字理解模型</span>：生成選單裡可切換「省錢快速（Flash-Lite，預設）／平衡（3.8 Flash）／最強（3.1 Pro）」，影響看圖分析、提示詞優化、OCR、魔法分層的物件辨識、語意編輯等。Key 沒有權限時會自動改用 Flash-Lite 並提示。頂部膠囊會同時顯示生圖與文字模型。</li>
                          </ul>
                        </div>
                      </div>

                      {/* Atlas Cloud 模型 */}
                      <div>
                        <span className="text-sm font-bold text-yohaku-text-main block mb-2">🟠 Atlas Cloud 生圖模型（需 Atlas Cloud Key）</span>
                        <p className="text-xs text-gray-500 mb-3">由 Atlas Cloud 代理的生圖模型，於生成設定面板中選擇，支援文生圖與圖生圖。GPT 2.5／2.6 分為 Flare（速度優先）與 Sunburst（精細度優先），皆可直接輸出原生透明 PNG，提供 Low～Max 五檔品質，尺寸最高 3840×2160（超過 2560×1440 屬實驗性支援）。GPT 2.6 生成較快，並新增 GIF 動圖、構圖規劃與重繪的圈選標記；低／中品質每張成本高於 2.5，大量試稿可用 2.5。</p>
                        <div className="overflow-x-auto">
                          <table className="w-full text-[10px] text-gray-600 border-collapse">
                            <thead>
                              <tr className="border-b border-gray-200">
                                <th className="text-left py-1.5 pr-2 font-medium text-yohaku-text-muted" style={{width:'22%'}}>模型</th>
                                <th className="text-left py-1.5 pr-2 font-medium text-yohaku-text-main" style={{width:'18%'}}>開發商</th>
                                <th className="text-left py-1.5 font-medium text-yohaku-text-main">特色與適用場景</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                              <tr>
                                <td className="py-2 pr-2 font-bold text-gray-700 align-top">GPT Image 2.6 Sunburst</td>
                                <td className="py-2 pr-2 text-gray-500 align-top">OpenAI／Atlas</td>
                                <td className="py-2 text-gray-600 align-top">新版・精細度優先；多輪編輯時角色、產品與品牌細節更一致，適合產品圖與正式廣告素材。</td>
                              </tr>
                              <tr>
                                <td className="py-2 pr-2 font-bold text-gray-700 align-top">GPT Image 2.6 Flare</td>
                                <td className="py-2 pr-2 text-gray-500 align-top">OpenAI／Atlas</td>
                                <td className="py-2 text-gray-600 align-top">新版・速度優先，生成較前代快約 50%，排版更佳；適合日常生成、快速試稿與大量變體。</td>
                              </tr>
                              <tr>
                                <td className="py-2 pr-2 font-bold text-gray-700 align-top">GPT Image 2.5 Sunburst</td>
                                <td className="py-2 pr-2 text-gray-500 align-top">OpenAI／Atlas</td>
                                <td className="py-2 text-gray-600 align-top">精細度優先，耗時較長；適合細節要求高的編輯、產品圖與正式廣告素材。</td>
                              </tr>
                              <tr>
                                <td className="py-2 pr-2 font-bold text-gray-700 align-top">GPT Image 2.5 Flare</td>
                                <td className="py-2 pr-2 text-gray-500 align-top">OpenAI／Atlas</td>
                                <td className="py-2 text-gray-600 align-top">速度優先、成本較低；適合日常生成、快速試稿與大量變體。</td>
                              </tr>
                              <tr>
                                <td className="py-2 pr-2 font-bold text-gray-700 align-top">GPT Image 2</td>
                                <td className="py-2 pr-2 text-gray-500 align-top">OpenAI</td>
                                <td className="py-2 text-gray-600 align-top">指令跟隨能力最強，精細文字可精確入畫，適合需要精確排版、產品圖、廣告素材的場景。支援<span className="font-bold text-orange-600">圖生圖</span>。</td>
                              </tr>
                              <tr>
                                <td className="py-2 pr-2 font-bold text-gray-700 align-top">即夢 Seedream v4.5</td>
                                <td className="py-2 pr-2 text-gray-500 align-top">ByteDance</td>
                                <td className="py-2 text-gray-600 align-top">速度快、亞洲美學強項，擅長東方風格插圖與人物生成，中文提示詞理解佳。<span className="font-bold text-gray-700">生成中文標準字（設計師字型、特色標題字）表現突出</span>，適合需要在圖片中嵌入正確中文字的設計場景。支援<span className="font-bold text-orange-600">圖生圖</span>。</td>
                              </tr>
                              <tr>
                                <td className="py-2 pr-2 font-bold text-gray-700 align-top">即夢 Seedream v5 Lite</td>
                                <td className="py-2 pr-2 text-gray-500 align-top">ByteDance</td>
                                <td className="py-2 text-gray-600 align-top">v4.5 升級版，畫面細節更豐富、構圖更穩定，文字渲染提升，兼顧速度與品質。支援<span className="font-bold text-orange-600">圖生圖</span>。</td>
                              </tr>
                              <tr>
                                <td className="py-2 pr-2 font-bold text-gray-700 align-top">即夢 Seedream v5 Pro</td>
                                <td className="py-2 pr-2 text-gray-500 align-top">ByteDance</td>
                                <td className="py-2 text-gray-600 align-top">即夢旗艦款，文字生成與排版最精細，支援 3K 輸出。需要透明背景時於生成後自動去背。支援<span className="font-bold text-orange-600">圖生圖</span>，亦可用於局部重繪、擴圖與魔法分層。</td>
                              </tr>
                              <tr>
                                <td className="py-2 pr-2 font-bold text-gray-700 align-top">FLUX.2 Pro</td>
                                <td className="py-2 pr-2 text-gray-500 align-top">Black Forest Labs</td>
                                <td className="py-2 text-gray-600 align-top">寫實質感與光影表現出色，適合攝影風格、產品與場景圖。支援<span className="font-bold text-orange-600">圖生圖</span>。</td>
                              </tr>
                              <tr>
                                <td className="py-2 pr-2 font-bold text-gray-700 align-top">通義千問 Qwen Image 2.0</td>
                                <td className="py-2 pr-2 text-gray-500 align-top">Alibaba</td>
                                <td className="py-2 text-gray-600 align-top">阿里巴巴頂級多模態生圖模型，中文理解能力出色，支援中英文提示詞（最多 800 字），適合電商、設計素材與創意圖片生成。支援<span className="font-bold text-orange-600">圖生圖</span>。</td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                        <div className="mt-3 p-3 bg-blue-50 rounded-lg border border-blue-100">
                          <p className="text-[10px] text-blue-700 leading-relaxed">
                            <span className="font-bold">🎨 筆刷局部重繪：</span>設定 Atlas Cloud Key 後預設使用 <span className="font-bold">GPT Image 2 Edit</span>（透明遮罩精準填充），並可切換 GPT 2.5／2.6 或即夢 Pro；選 GPT 2.6 時另有「圈選標記」模式。未設定 Atlas Key 時，使用 <span className="font-bold">Gemini</span> 作為預設引擎。
                          </p>
                        </div>
                      </div>

                      {/* fal.ai 模型 */}
                      <div className="pb-3 border-b border-yohaku-border-light">
                        <span className="text-sm font-bold text-yohaku-text-main block mb-2">🟢 fal.ai 去背模型（需 fal.ai Key）</span>
                        <p className="text-xs text-gray-500 mb-3">由 fal.ai 代理的專業影像分割模型，用於「快速去背（BiRefNet）」功能，可精準去除圖片背景並保留透明通道。</p>
                        <div className="overflow-x-auto">
                          <table className="w-full text-[10px] text-gray-600 border-collapse">
                            <thead>
                              <tr className="border-b border-gray-200">
                                <th className="text-left py-1.5 pr-2 font-medium text-yohaku-text-muted" style={{width:'28%'}}>模型</th>
                                <th className="text-left py-1.5 pr-2 font-medium text-yohaku-text-main" style={{width:'20%'}}>開發商</th>
                                <th className="text-left py-1.5 font-medium text-yohaku-text-main">特色與適用場景</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                              <tr>
                                <td className="py-2 pr-2 font-bold text-gray-700 align-top">BiRefNet v2</td>
                                <td className="py-2 pr-2 text-gray-500 align-top">ZhengPeng7</td>
                                <td className="py-2 text-gray-600 align-top">高精度雙向參考網路（Bilateral Reference Network），專為複雜邊緣去背設計。支援 2048px 高解析度推理與前景細化（refine foreground），毛髮、半透明物件邊緣清晰，適合產品圖、人像、設計素材去背。</td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                        <div className="mt-3 p-3 bg-green-50 rounded-lg border border-green-100">
                          <p className="text-[10px] text-green-700 leading-relaxed">
                            <span className="font-bold">💡 計費方式：</span>依模型推理時間（compute seconds）計費，一般圖片約 1–3 秒即完成，費用極低。詳細定價請至 <span className="font-bold">fal.ai/models/fal-ai/birefnet/v2</span> 查閱。
                          </p>
                        </div>
                      </div>

                      <div className="p-3 bg-rose-50 rounded-lg text-xs text-rose-600 border border-rose-100">
                        <b>溫馨提示：</b>建議至 Google Cloud Console 設定預算警示（Gemini），並定期於 Atlas Cloud 與 fal.ai 後台確認餘額，以精確掌控使用成本。
                      </div>
                    </div>
                  </div>
                  <div className="bg-gray-50 border border-gray-200 rounded-xl p-6">
                    <h3 className="text-yohaku-text-main font-bold mb-3 text-sm">🌐 運作環境</h3>
                    <ul className="text-sm text-gray-600 space-y-2 [&>li]:pl-[1.3em] [&>li]:[text-indent:-1.3em]">
                      <li>・ <span className="font-bold text-yohaku-text-main">推薦瀏覽器：</span>Chrome、Edge、Brave、Safari（請更新至最新版本）。</li>
                      <li>・ <span className="font-bold text-yohaku-text-main">支援裝置：</span>最佳體驗建議使用電腦或平板電腦。</li>
                    </ul>
                  </div>
                </div>
              </div>
            )}

            {/* LEGAL */}
            {activeSection === 'legal' && (
              <div className="p-8">
                <h2 className="text-2xl font-bold text-yohaku-text-main mb-6" style={{ fontFamily: "'Noto Serif JP', serif" }}>服務條款 & 免責聲明</h2>
                <div className="space-y-5 bg-white/80 p-6 rounded-xl border border-yohaku-border-light shadow-sm">
                  <div>
                    <h3 className="font-bold text-yohaku-text-main text-sm mb-1">1. 關於服務提供</h3>
                    <p className="leading-relaxed text-gray-600 text-xs">本軟體以「現狀（As-Is）」提供，開發者不保證服務之絕對準確性或特定目的之適用性，並保留隨時變更、中斷或終止服務之權利。</p>
                  </div>
                  <div>
                    <h3 className="font-bold text-yohaku-text-main text-sm mb-1">2. 費用責任與損害賠償免責</h3>
                    <p className="leading-relaxed text-gray-600 text-xs mb-2">所有因 API 使用產生之費用均由用戶自行負擔。開發者對任何非預期扣款、超額費用或計費糾紛概不負賠償責任。</p>
                    <p className="leading-relaxed text-gray-600 text-xs mb-2">【API 金鑰保管】用戶需妥善保管自行輸入之 API 金鑰。本軟體雖不收集亦不上傳金鑰至任何外部伺服器，但若因用戶本機設備安全性受損、遭惡意軟體竊取而導致金鑰外洩或產生超額計費，開發者概不負責。</p>
                    <p className="leading-relaxed text-gray-600 text-xs mb-2">【瀏覽器快取與資料遺失】本軟體採用瀏覽器本地儲存（LocalStorage & IndexedDB）記錄設計進度與圖片快取。若用戶清除瀏覽器快取、Cookies，或使用私密/無痕瀏覽模式，可能導致畫布資料永久遺失。請務必定期使用「另存新檔 (Cmd+Shift+S)」將專案匯出成實體 json 檔案備份。</p>
                    <p className="leading-relaxed text-gray-600 text-xs">對於因使用本軟體或任何第三方 API 延遲、中斷而導致之數據丟失、業務中斷，開發者不負賠償責任。</p>
                  </div>
                  <div>
                    <h3 className="font-bold text-yohaku-text-main text-sm mb-2">3. 數據與隱私保護</h3>
                    <ul className="space-y-1.5 text-gray-600 text-xs [&>li]:pl-[1.3em] [&>li]:[text-indent:-1.3em]">
                      <li>・ <span className="font-bold text-gray-600">Gemini API（Google）：</span>提示詞、上傳影像將傳送至 Google 伺服器處理，遵循 <a href="https://ai.google.dev/terms" target="_blank" rel="noopener noreferrer" className="underline text-blue-600">Google AI Studio 服務條款</a>。</li>
                      <li>・ <span className="font-bold text-gray-600">Atlas Cloud API：</span>提示詞與影像將傳送至 Atlas Cloud 伺服器，並轉發至對應模型供應商（OpenAI / ByteDance / Alibaba）處理，遵循各供應商之使用政策。生成結果以 base64 格式直接回傳至您的裝置，不永久儲存於 Atlas 伺服器（CDN 連結僅保留 1–7 天）。</li>
                      <li>・ <span className="font-bold text-gray-600">fal.ai API：</span>影像將傳送至 fal.ai 伺服器進行推理（去背、智慧放大、BiRefNet 等功能），遵循 <a href="https://fal.ai/policies/privacy" target="_blank" rel="noopener noreferrer" className="underline text-blue-600">fal.ai 隱私政策</a>。推理結果直接回傳至您的裝置，fal.ai 不永久儲存上傳影像。</li>
                      <li>・ <span className="font-bold text-gray-600">本機 AI 推論 (Local AI)：</span>使用者下載之本機 ONNX 模型（包括 SAM 2 Tiny 物件分割、PaddleOCR 文字辨識、LaMa 橡皮擦、ISNet 去背等）的所有推論過程均完全在您裝置的本機瀏覽器執行（利用 WASM / WebGPU 技術），不會傳送任何圖片、文字或語音資料至外部網路，完全離線且保護隱私。</li>
                      <li>・ <span className="font-bold text-gray-600">本機儲存：</span>所有畫布資料、API Key、生成圖片均僅儲存於您的裝置本機（localStorage / IndexedDB），本軟體伺服器不收集任何個人資料。</li>
                      <li>・ <span className="font-bold text-gray-600">版權責任：</span>用戶應確保上傳圖片擁有合法使用權，侵權糾紛由用戶自負法律責任。</li>
                      <li>・ <span className="font-bold text-gray-600">機密資訊：</span>請勿上傳含有個人識別資訊、商業機密或敏感資料之影像。</li>
                    </ul>
                  </div>
                  <div>
                    <h3 className="font-bold text-yohaku-text-main text-sm mb-2">4. 智慧財產權</h3>
                    <ul className="space-y-1.5 text-gray-600 text-xs [&>li]:pl-[1.3em] [&>li]:[text-indent:-1.3em]">
                      <li>・ <span className="font-bold text-gray-600">本軟體主權：</span>YOHAKU 之程式碼邏輯、UI 設計及品牌版權歸開發者 LINUS Nice Day Japan (CHANG CHIN WEI) @linus3524 所有。</li>
                      <li>・ <span className="font-bold text-gray-600">開源致敬：</span>本軟體衍生自 @prompt_case 之 Nano Banana Infinite Canvas，並獲授權重製發佈。</li>
                      <li>・ <span className="font-bold text-gray-600">生成內容：</span>AI 生成內容之權利歸屬依各國法律及各供應商條款（Google、OpenAI、ByteDance、Alibaba）判定，商用前請諮詢法律意見。</li>
                      <li>・ <span className="font-bold text-gray-600">非獨佔性與相似性：</span>由於生成式 AI 的演算法特徵，當不同用戶輸入相同或極其類似之提示詞時，AI 可能輸出相同、相似或重疊之圖像成果。用戶理解並同意，AI 生成之結果不具備排他性的獨佔權利，且開發者對生成內容是否侵害第三方的商標或智慧財產權概不作任何明示或暗示之保證。</li>
                    </ul>
                  </div>
                  <div>
                    <h3 className="font-bold text-yohaku-text-main text-sm mb-1">5. 禁止事項</h3>
                    <p className="leading-relaxed text-gray-600 text-xs">嚴禁利用本軟體進行違法、色情、歧視或侵害他人權利之行為，禁止對本軟體進行惡意逆向工程或系統攻擊。</p>
                  </div>
                  <div>
                    <h3 className="font-bold text-yohaku-text-main text-sm mb-1">6. 準據法與管轄權</h3>
                    <p className="leading-relaxed text-gray-600 text-xs">本條款之解釋與適用，以日本國法律為準。因本服務產生之爭議，雙方合意以東京地方裁判所為第一審專屬合意管轄法院。</p>
                  </div>
                </div>
              </div>
            )}

            {/* ── 本機 AI 模型 ── */}
            {activeSection === 'local_models' && (() => {
              const sam2Status: ModelStatus =
                  modelStatuses.sam2_encoder === 'ready' && modelStatuses.sam2_decoder === 'ready'
                      ? 'ready'
                      : (modelStatuses.sam2_encoder === 'downloading' || modelStatuses.sam2_decoder === 'downloading')
                          ? 'downloading'
                          : (modelStatuses.sam2_encoder === 'error' || modelStatuses.sam2_decoder === 'error')
                              ? 'error'
                              : 'not_downloaded';

              const ocrStatus: ModelStatus =
                  (modelStatuses.ocr_det === 'ready' && modelStatuses.ocr_rec === 'ready' && modelStatuses.ocr_dict === 'ready')
                      ? 'ready'
                      : (modelStatuses.ocr_det === 'downloading' || modelStatuses.ocr_rec === 'downloading' || modelStatuses.ocr_dict === 'downloading')
                          ? 'downloading'
                          : (modelStatuses.ocr_det === 'error' || modelStatuses.ocr_rec === 'error' || modelStatuses.ocr_dict === 'error')
                              ? 'error'
                              : 'not_downloaded';

              return (
                <div className="p-6 space-y-6">
                  <div>
                    <h2 className="text-xl font-bold text-yohaku-text-main" style={{ fontFamily: "'Noto Serif JP', serif" }}>
                      本機 AI 模型
                    </h2>
                    <p className="text-xs text-gray-500 leading-relaxed mt-1">
                      下載後儲存在瀏覽器本機快取（IndexedDB），離線亦可完全運作。無需 API Key，推論 100% 在您的本地裝置執行。
                    </p>
                  </div>

                  {/* 1. 影像去背與分割 */}
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 border-b border-gray-200/80 pb-1.5">
                      <span className="text-[11px] font-bold text-gray-700 tracking-wider">影像去背與分割 (Segmentation & Matte)</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* SAM 2 Card */}
                      {renderModelCard(
                          "SAM 2 Tiny 物件感知分割",
                          "替代 fal.ai 雲端分割。點選、框選或筆塗即可精準選取並切割圖片中任意物件為圖層。支援 WebGPU 瀏覽器硬體加速。",
                          sam2Status,
                          0,
                          handleDownloadSam2,
                          handleDeleteSam2,
                          163,
                          [
                              { key: 'sam2_encoder', name: 'SAM 2 特徵編碼器 (Encoder)', sizeMB: 148 },
                              { key: 'sam2_decoder', name: 'SAM 2 遮罩解碼器 (Decoder)', sizeMB: 15 }
                          ]
                      )}
                      {/* ISNet Card */}
                      {renderModelCard(
                          "本機 AI 快速去背 (ISNet)",
                          "智慧二分圖像分割模型，完全在瀏覽器本機執行，不消耗 API 額度即可高速完成主體去背。",
                          modelStatuses.bria_rmbg,
                          modelProgress.bria_rmbg,
                          () => handleDownload('bria_rmbg'),
                          () => handleDelete('bria_rmbg'),
                          43.2
                      )}
                    </div>
                  </div>

                  {/* 2. 局部修復與填洞 */}
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 border-b border-gray-200/80 pb-1.5">
                      <span className="text-[11px] font-bold text-gray-700 tracking-wider">局部修復與填洞 (Inpainting & Erasing)</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* LaMa Card */}
                      {renderModelCard(
                          "LaMa 圖片橡皮擦 (AI 填洞)",
                          "智慧擦除畫面中塗抹的物件，並由本機 AI 自動生成背景進行無痕補全（內容感知填充）。",
                          modelStatuses.lama,
                          modelProgress.lama,
                          () => handleDownload('lama'),
                          () => handleDelete('lama'),
                          60
                      )}
                      {/* MI-GAN Card */}
                      {renderModelCard(
                          "MI-GAN 語意與人物修復",
                          "適合修復人像、面部五官、服飾與複雜產品等具備高層次語意結構的遮罩重繪區域。",
                          modelStatuses.mi_gan,
                          modelProgress.mi_gan,
                          () => handleDownload('mi_gan'),
                          () => handleDelete('mi_gan'),
                          112
                      )}
                    </div>
                  </div>

                  {/* 3. 無損畫質放大 */}
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 border-b border-gray-200/80 pb-1.5">
                      <span className="text-[11px] font-bold text-gray-700 tracking-wider">無損畫質放大 (4x Upscaling)</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* upscale_photo Card */}
                      {renderModelCard(
                          "寫實相片放大 (PurePhoto SPAN)",
                          "極輕量化 CNN 架構，針對真實相片、擬真材質或一般插圖，進行 4 倍高清無損像素超解析。WASM 執行極快。",
                          modelStatuses.upscale_photo,
                          modelProgress.upscale_photo,
                          () => handleDownload('upscale_photo'),
                          () => handleDelete('upscale_photo'),
                          2
                      )}
                      {/* upscale_anime Card */}
                      {renderModelCard(
                          "動漫線稿放大 (RealESR Anime)",
                          "動漫特化型輕量架構，針對二次元動漫、賽璐璐風、手繪線稿進行 4 倍高清放大與邊緣降噪修補。",
                          modelStatuses.upscale_anime,
                          modelProgress.upscale_anime,
                          () => handleDownload('upscale_anime'),
                          () => handleDelete('upscale_anime'),
                          2
                      )}
                    </div>
                  </div>

                  {/* 4. 文字辨識與佈局 */}
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 border-b border-gray-200/80 pb-1.5">
                      <span className="text-[11px] font-bold text-gray-700 tracking-wider">文字辨識與佈局 (OCR & Layout)</span>
                    </div>
                    <div className="grid grid-cols-1">
                      {/* OCR Card */}
                      {renderModelCard(
                          "本機 OCR 文字辨識 (PaddleOCR-v4)",
                          "本機執行 OCR 文字檢測與多語言（繁中/簡中/英/日）辨識，零延遲且保護隱私。下載後文字編輯器自動開啟離線按鈕。",
                          ocrStatus,
                          0,
                          handleDownloadOcr,
                          handleDeleteOcr,
                          15.4,
                          [
                              { key: 'ocr_dict', name: 'OCR 字元對照字典 (ch_dict)', sizeMB: 0.3 },
                              { key: 'ocr_det', name: 'OCR 文字檢測模型 (DBNet_det)', sizeMB: 4.6 },
                              { key: 'ocr_rec', name: 'OCR 文字識別模型 (SVTR_rec)', sizeMB: 10.5 }
                          ]
                      )}
                    </div>
                  </div>

                  <p className="text-[10px] text-gray-400 text-center pt-2">
                    模型下載後安全儲存於您的瀏覽器本地快取，清除瀏覽器快取或資料時會被一同移除。
                  </p>
                </div>
              );
            })()}

          </div>
        </div>
        </>
      )}
    </>
  );
};
