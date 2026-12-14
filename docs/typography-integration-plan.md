# 余白 × 中日英標準字／藝術字系統：整合提案 v2

> 狀態：規劃稿｜日期：2026-12-14｜v2：納入「即夢讚過 73 筆」審美 DNA 與 Anti-System-Font 鐵律
> **已決定**：
> - 授權不另處理，5 份資料集都可以用。
> - 入口是設計大師的獨立分頁「標準字設計」。
> - 語言要有繁中、日文、英文三種。
> - 即夢 Seedream 列為主力模型之一。
>
> **輸入資料**：
> - `~/.gemini/config/skills/chinese-typography-prompt/`：SKILL.md、六層架構、5 份資料集共 600+ 筆。
> - `jimeng_user_73_liked_prompts_analysis.md`。
> - 2026-12-14 用 Qwen 3.0 Pro、Seedream 5.5、NB3 的實測結果（見 §3.0）。

---

## 0. 結論

1. **形態**：設計大師新增獨立分頁「**標準字設計**」作為主入口，再加兩個畫布右鍵動作：「換字重繪」和「字標去背／轉向量」。Agent 指令放到 P2。
2. **核心是 Prompt Compiler**，使用者要做的事：
   - 輸入文案，系統自動算字數，超過 6 字會建議拆成兩行。
   - 選語言（繁中／日文／英文）。
   - 選風格卡。第一批就是你的 **73 筆審美 DNA** 歸納出的 8 張「DNA 卡」。
   - 選底色，預設**黑底**，對應你 79.5% 的偏好。

   編譯器會固定套用「六層架構＋Anti-System-Font＋三道防翻車鎖」，再依模型編成各自的寫法。
3. **模型分工以實測為準**：
   - 「跨字連筆／共享借代」只有 **NB3** 做得到（你那張絲帶款，「綠」也寫對了）。Qwen 和 Seedream 實測都會退回一般粗黑體，所以這類卡片預設用 NB3。
   - **Seedream 5.5**（$0.014，最便宜、最快）負責提案板和大量探索。
4. **輸出預設＝透明背景**（2026-12-14 使用者決定，取代原本的黑底方案）：NB3、Seedream 5.5、GPT 2.5／2.6 直接要原生透明 PNG（實測 NB3、Seedream 5.5 都成功）；其他模型先畫在純黑／純白底，進畫布後用「亮度反混合」轉透明。另可選「保留純白底／純黑底」。
5. **要盡快處理的一件事**：73 筆的縮圖網址是即夢的簽章網址，約 **2027-01-02 過期**（`x-expires=1798848000`）。要拿來當風格卡縮圖的話，要在那之前先下載到 repo（見 §4.3）。

---

## 1. 現況盤點：余白已有、可以直接複用的能力

| 需要的能力 | 余白現況 | 位置 | 評估 |
|---|---|---|---|
| 技能化提示詞 | 設計大師 `SKILL_LIST`：`buildXxxPrompt(content, config)`＋`optionGroups`，UI 依選項自動產生 | `src/skills/index.ts`、`src/components/DesignMasterPanel.tsx` | ✅ 新增一個技能即可 |
| 生成管線 | `onGenerate → handleGenerate(..., model, autoRemoveBg, aspect, imageSize, ...)`；生成後的去背由 `pendingAutoDebg` 處理 | `src/App.tsx:2212`、`src/hooks/useAI.ts:1036`、`src/App.tsx` 放圖區段 | ✅ 加一條「亮度反混合」分支 |
| 多模型 | Gemini（NB2.1／**NB3**／Pro）、Atlas（GPT 2–2.6、Seedream 4.5/5/5 Pro/**5.5**、Qwen 2/**3 Pro**、FLUX） | `src/utils/atlasImage.ts`、`src/ai/` | ⚠️ 設計大師的 Gemini 選項是吃全域設定，**沒辦法直接指定 NB3**，要加 `geminiImageModelOverride` |
| 參考圖 | 便利貼參考圖插槽（最多 8 張）＋`ref-style` | `buildSkillPrompt()` | ✅ 換字重繪沿用 |
| 網格切分 | 貼圖合集切分 `splitStickerCollectionByGridDetailed`（≤ 6×6） | `src/utils/imageProcessing.ts:1218` | ✅ 3×4 切格直接用 |
| 黑白底平板處理 | `flattenBackgroundToColor`（把髒污紙紋重塗成純白或純黑） | `src/App.tsx` 放圖區段 | ✅ 反混合前先清底 |
| 精準摳像 | 三角測量摳像（白底＋黑底各一張 → 連續 alpha） | `src/utils/triangulationMatting.ts` | ✅ 高品質模式（成本 ×2） |
| 混合模式 | 元素 `blendMode`（含 `screen`），匯出時也會套用 | `src/types.ts:23`、`exportArtboard.ts` | ✅ |
| 逆向分析 | 右鍵「提取提示詞」 | `ContextMenu.tsx` | ⚠️ 要另寫字體結構拆解格式 |
| OCR | `detectTextBlocks` | `src/utils/ocrService.ts` | ✅ 自動驗字 |
| 點陣轉 SVG | 沒有 | — | ❌ P2（imagetracerjs，Unlicense。避開 GPL 的 potrace） |

---

## 2. 產品定位與切入點

| 入口 | 內容 | 階段 |
|---|---|---|
| **設計大師 →「標準字設計」分頁**（主入口） | 文案、語言、DNA／風格卡、模式（單字標／2×2／3×4）、底色、模型 | MVP |
| 右鍵圖片 →「換字重繪」 | 用畫布上任一張字體圖當參考，換成新文案 | P1 |
| 右鍵圖片 →「字標去背／轉向量」 | 黑底轉透明、白底轉透明、轉 SVG | MVP 做轉透明，P2 做 SVG |
| 生成結果圖層的「精修這格」 | 提案板切格後，點一格精修 | P1 |
| 功能助手 Agent 指令 | 「幫我做一組 XX 的標準字」→ 自動填好分頁並送出 | P2 |

不併進現有「標誌設計」的原因：那裡是英文、拉丁字母的 logo 提示詞（letterforms、kerning）。中文字標需要文案鎖、字形鎖、筆畫改造、Anti-System-Font 這套完全不同的結構。

---

## 3. 核心功能評估

### 3.0 實測結果（決定模型分工與風格卡的分級）

| 測試 | NB3 | Qwen 3.0 Pro | Seedream 5.5 |
|---|---|---|---|
| 跨字連筆／絲帶共用筆畫 | ✅ 做得到（夏→日絲帶、橘瓣替換） | ❌ 退回雙色粗圓體 | ❌ 退回單色粗黑體 |
| 具體筆畫替換（口→橘子、點→氣泡、草頭→茶葉） | ✅ | ✅ | ✅ 茶葉融合最自然 |
| 斷筆負空間 | — | ⚠️ 像鉚釘 | ✅ 斜切明顯 |
| 繁中「綠」字形 | ✅ 綠 | ❌ 緑 | ❌ 緑 |
| 背景純度 | 純白 | 純白 255 | 微灰帶紋理（247–255），需要清底 |
| 單價／時間 | 較貴、較慢 | $0.04／約 120 秒 | **$0.014／約 60 秒** |

**推論**：
- 你 DNA 裡最重要的「共享借代連體」，**預設走 NB3**。
- 繁中字形，NB3 最穩。
- Seedream 負責提案板和便宜的探索，生成後一定要跑 OCR 驗字。
- 每張風格卡都記錄 `bestModels`。使用者選了不擅長該手法的模型時，介面要提示「此風格建議用 NB3」。

### 3.1 視覺化風格庫＋Prompt Compiler｜可行性：高

**第一批精選：8 張 DNA 卡**（直接對應你的 73 筆分類，每張附讚過的原句作為種子）

| DNA 卡 | 來源分類（筆數） | 核心句型 | 預設底色 | 建議模型 |
|---|---|---|---|---|
| ① 共享借代連體 | A（7）＋黃金句型 #1 | 上一字末筆＝下一字首筆，多字咬合成一個圖騰，似是而非 | 黑 | NB3 |
| ② 銳利×曲線＋符號融入 | B（4）＋#2 | 稜角分明加流暢曲線，誇張弧度，部分筆畫融入主題幾何符號（四角星、橘瓣、氣泡） | 黑／白 | NB3、Seedream |
| ③ 柔曲×銳直・動態傾斜 | C（4）＋#3 | 曲線飄逸、直線挺拔，橫向舒展略帶傾斜，主筆穩重、輔筆纖細 | 黑 | NB3、Seedream |
| ④ 潮流跳躍錯落 | D（9）＋#4 | 大小變化明顯、錯落排版、筆畫誇張延長，白字加高飽和單色點綴 | 黑 | Seedream、NB3 |
| ⑤ 極細高瘦・斷筆連筆 | E（14）＋#5 | 高瘦、細如髮絲、中宮開放、重心偏上，直線為主、局部斷筆或連筆 | 黑／白 | 全部 |
| ⑥ 實驗光影解構 | F（6） | 光影、解構與立體特效（少數派，保留給需要的人） | 黑 | GPT、NB3 |
| ⑦ 書法飛白・拙趣 | G（11） | 逆鋒、飛白枯筆、拙趣復古 | 黑 | Seedream、NB3 |
| ⑧ 文藝手寫・簽名 | H（18） | 現代手寫、藝術簽名、連筆 | 黑／白 | NB3 |

第二批是 MVP 已經寫好的 26 張通用卡（幾何單線、意象筆畫替換、斷筆負空間、明朝重構、像素、內線、3D 果凍……），涵蓋 10 大類，作為 DNA 卡以外的選擇。

**編譯器的六層，每層由一個小函式產生片段**

| 層 | 內容 | 規則 |
|---|---|---|
| 1 文案鎖 | 引號＋字數鎖＋逐字列出＋語言字形鎖 | 繁中額外列出「易被畫成日文／簡體」的字（綠、氣、讀、團…共 90 字）；**超過 6 字自動建議拆兩行**，並分別鎖住每行字數（例如上行 4 字、下行 5 字） |
| 2 骨架 | 風格卡的 `skeleton` | — |
| 3 筆畫改造＋**Anti-System-Font** | 風格卡的 `strokeMods`＋**固定附加的反電腦字體條款** | 固定附加：「不得使用思源黑體、思源宋體、微軟正黑等電腦現成字體或等大方塊排列；必須有具體的結構改造（連筆共用、筆畫延伸、負空間符號、大小錯落）」。另外加意象替換（使用者填「橘子、茶葉、氣泡」） |
| 4 材質光影 | 平面卡：「純平面平塗、無漸層陰影」；3D 卡：由內而外的效果層 | 平滑抗鋸齒、局部受控紋理 |
| 5 排版與輔助 | 橫排／直排／兩行、副標（可選語言）、紅印章、方框標記 | — |
| 6 背景與負向 | 黑底 #000／白底 #FFF、排除多餘文字、亂碼、水印、棋盤格；平面卡排除 3D、書法、漸層 | Seedream 另外輸出「反向提示詞」段落 |

**各模型的組裝方式**
- **Seedream／Qwen**：整段中文。DNA 卡直接用你讚過的原句（簡體原文），只把文案鎖換成繁中。這是即夢使用者實測最有效的寫法。
- **NB3／Gemini**：英文結構描述加上逐字拆列漢字（`exact 4 Traditional Chinese characters: 橘, 子, 綠, 茶`）。
- **GPT Image**：繁中規格句。底色選透明時直接用原生透明。

**介面**
- 文案框下方即時顯示「繁中 · 9 字 ⚠️ 建議兩行：夏日橘子／綠茶氣泡飲」，可以一鍵套用。
- 易錯字以黃色標記，例如「綠：模型常畫成『緑』」。
- 提供「查看編譯後的提示詞」，可以編輯後再送出。

### 3.2 提案板 → 選格精修 → 進畫布｜可行性：高

- 提供 **2×2**（品質佳，預設）和 **3×4**（探索 12 個方向）兩種。實測發現格子越多，每格越像現成字體，所以 3×4 定位為「找方向」，而且一定要接精修。
- 流程：
  1. 生成提案板後，自動用網格切分（已有現成程式）。
  2. 面板裡顯示可點選的格子。
  3. 點「精修這格」：以該格當參考圖，用同文案、同語言、同 DNA，改走「單字標」模式做圖生圖，建議用 NB3。
  4. 結果落地為新圖層，元素 metadata 記錄來源提案板、格號、風格 id、提示詞。
- 提案板提示詞要求「格子之間大量留白、無分隔線、每格只有一個字標」，切格才會準。

### 3.3 畫布去背整合｜可行性：高（向量化除外）

| 底色 | 生成後處理 | 結果 |
|---|---|---|
| **黑底（預設）** | ① 清底（髒污重塗為純黑）→ ② 亮度反混合：α = max(R,G,B)，色 = C/α | 真透明 PNG，白字、彩色點綴、飛白的半透明都保留 |
| 黑底＋Screen（開關） | 不轉透明，圖層設 `blendMode: 'screen'` | 疊在深色海報上很方便，但在淺色畫布上看不到 |
| 白底 | 清底 → 白底反混合（對稱算法） | 透明 PNG；P2 可再轉 SVG |
| 保留白底／黑底 | 只清底 | 不透明底板 |
| 原生透明 | GPT 2.5／2.6 原生透明 | 透明 PNG |

- 反混合是新的工具 `src/utils/lumaKey.ts`，約 60 行。數學跟 NB3 去色邊的「反推底色再扣除」同一套。
- 預設轉透明的理由：Screen 只在深色底上有效，匯出到 PS 或 AI 也不一定保留；透明圖層則到哪裡都能用。

### 3.4 參考圖反推換字｜可行性：中高（P1）

1. 文字理解模型用固定 JSON 拆解參考圖：`{ skeleton, strokeMods[], effects{fill,inline,stroke,bevel,shadow}, layout, background, palette }`。拆解結果可以編輯。
2. 編譯器套用「模板 5：風格遷移換字」，帶原圖當參考圖做圖生圖。
3. 用 OCR 檢查兩件事：新字對不對、舊字有沒有殘留。
4. 拆解結果可以「存成我的風格卡」。這樣使用者每反推一次，個人庫就成長一次，延續你的「讚過」品味庫的概念。

風險：舊字殘留、字數差太多時版面會跑掉（差超過 2 倍就提醒使用者）。

---

## 4. 資料整合方案

### 4.1 權重與用途

| 資料集 | 筆數 | 權重 | 在余白的用途 |
|---|---|---|---|
| **user-jimeng-liked-73** | 73 | **最高** | 8 張 DNA 卡的種子原句、預設值（黑底、平面）、縮圖 |
| yazelin-185 | 185 | 中 | 繁中風格描述，擴充通用卡（10 大類） |
| smaball-100 | 100 | 中 | 商用場景（電商、國潮、遊戲），已有結構化欄位（font_structure、material、lighting），最好轉換 |
| sucaijishi-218 | 218 | 低 | 筆畫行話詞庫（抽象變形、連筆、飛白、切割），補強第 3 層詞彙 |
| jimeng-samples | 29 | 低 | 海報版式範例（模式 C，P2） |

### 4.2 統一 Schema

```ts
interface TypographyStyle {
  id: string;                         // 'dna-shared-ligature'
  name: string; desc: string;         // 繁中顯示
  category: TypographyCategory;       // 統一 10 大類
  dna?: 'A'|'B'|'C'|'D'|'E'|'F'|'G'|'H'; // 對應 73 筆分類（DNA 卡才有）
  weight: number;                     // 排序權重：liked-73 = 100，其餘依來源
  tier: 'stable' | 'experimental';
  bestModels: ModelFamily[];          // 實測擅長的模型（§3.0）
  langs: Array<'zh-Hant'|'ja'|'en'>;
  skeleton: Localized;  strokeMods: Localized;  effects?: Localized;
  seedPrompts?: string[];             // 讚過的原句（Seedream／Qwen 直接使用）
  flat: boolean;  defaultBg: 'black-key'|'white-key'|'black'|'white';
  usesMotif?: boolean;
  tags: string[];  scenes: string[];
  searchText: string;                 // 建置時產生：繁＋簡＋英，已正規化
  thumbnail?: string;                 // /typography/thumbs/{id}.webp（存在 repo，不連外）
  source: { dataset: string; ids: string[] };
}
```

### 4.3 建置流程（離線腳本，產出結果進 repo）

```
scripts/typography/
  fetch-liked-thumbs.mjs  ★ 盡快執行：把 73 筆的即夢簽章縮圖下載並轉成 webp 256px
                            → public/typography/thumbs/liked/{n}.webp（網址約 2027-01-02 過期）
  build-styles.mjs        讀 5 份 JSON ＋ 手寫的 dna-cards.ts → 清洗、分類對應、
                          簡轉繁（opencc-js，只在建置時用）→ searchText → schema 驗證
                          → src/skills/typography/styles.generated.json
  gen-thumbs.mjs          其餘卡片用固定示範字（余白／よはく／YOHAKU）以 Seedream 5.5 生成縮圖
                          （100 張約 $1.4，300 張約 $4.2）
```

前端搜尋：幾百張卡直接做記憶體內比對；查詢字串用一張小的常用繁簡對照表正規化（跟 `search_styles.py` 同一個做法），不必把整個 opencc 打包進前端。

---

## 5. 分階段路線圖

### MVP（約 3–4 天）

| 項目 | 內容 |
|---|---|
| 分頁 | 設計大師「標準字設計」：文案（字數、兩行建議、易錯字提示）、語言（繁中／日文／英文）、副標（可選語言）、意象關鍵字、主色和點綴色 |
| 風格 | **8 張 DNA 卡**（含讚過原句）＋ 26 張通用卡；每張卡標示建議模型 |
| 模式 | 單字標、2×2 提案板 |
| 底色 | 透明（預設；原生透明或亮度反混合）、保留純白底、保留純黑底 |
| 編譯器 | 六層＋Anti-System-Font＋三道鎖；三種模型族群；「查看提示詞」 |
| 模型 | 設計大師補上 **NB3** 選項（需要 `geminiImageModelOverride`）；DNA ① 預設 NB3 |
| 後處理 | 清底＋亮度反混合（新的 `lumaKey.ts`） |
| 驗證 | 編譯器單元測試；三種語言、三個模型各實際生 1 張 |

**MVP 改動檔案**

```
新增  src/skills/typography/glyphLock.ts      三語言字形鎖、字數、易錯字表、兩行拆分建議   （已寫好，未接線）
新增  src/skills/typography/styles.ts         26 張通用卡                               （已寫好，未接線）
新增  src/skills/typography/dnaCards.ts       8 張 DNA 卡（含讚過原句）
新增  src/skills/typography/compiler.ts       六層編譯器（純函式）＋ Anti-System-Font
新增  src/skills/typography/index.ts          技能註冊、預設設定、選項群組
新增  src/utils/lumaKey.ts                    黑底／白底反混合轉透明
修改  src/skills/index.ts                     SkillType 加 'typography'、SKILL_LIST
修改  src/skills/promptOptimizer.ts           SKILL_SYSTEM_PROMPTS 補上 typography
修改  src/components/DesignMasterPanel.tsx    分頁 UI、NB3 選項、編譯器接線
修改  src/hooks/useAI.ts                      handleGenerate 加 geminiImageModelOverride
修改  src/App.tsx                             設計大師 NB3 對應；放圖後的亮度反混合／Screen 分支
修改  src/components/FloatingAssistant.tsx    功能指南新增說明（JSX 內嵌的 t/d 陣列）
```

### P1（約 1 週）

- 3×4 提案板、自動切格、點格精修。
- 右鍵「換字重繪」（結構拆解 JSON → 可編輯 → 圖生圖），可存成「我的風格卡」。
- OCR 自動驗字：錯字、簡體、日文字形、舊字殘留；不通過時提供「重生」。
- 建置腳本：5 份資料集清洗成 generated.json，搜尋加分類篩選，縮圖（liked-73 用下載的，其餘自產）。

### P2

- 右鍵「字標轉 SVG」（imagetracerjs，限平面卡）。
- 海報直出模式（jimeng-samples 版式）。
- 功能助手 Agent 指令。
- 系列延展：同一個 DNA 套到多組文案。
- 三角測量雙底高品質透明。

---

## 6. 決策紀錄（2026-12-14 已確認）

- 73 筆縮圖已下載到 `public/typography/thumbs/liked/`（webp，共 616 KB）。
- 輸出預設為透明背景（見 §0 第 4 點）。
- 共享借代 DNA 預設建議 NB3；選其他模型時介面會提醒。
- MVP 同時上 8 張 DNA 卡與 26 張通用卡（通用卡預設收合）。
- 審美 DNA 可在 `docs/typography/dna-review.html`（只在開發伺服器上開）逐張勾選校正；涵蓋讚過 73＋素材集市 218。
- 風格庫（原 P1）提前做：`src/skills/typography/library.json`（291 筆，延遲載入）由 `scripts/typography/build-library.py` 產生；分頁內可搜尋、分來源、分類、♥ 精選。素材集市縮圖在 `public/typography/thumbs/sucai/`（1.9 MB）。
- 「精選」存在 localStorage `yohaku-typo-picks-v1`，校正頁與分頁共用（同一個瀏覽器、同一個網址才會同步；正式站和本機各自獨立）。

## 6-舊. 原本待確認的設計決策

1. **73 筆縮圖**：要我現在就把即夢簽章縮圖下載進 repo 嗎（約 73 個檔案，轉 webp 後合計約 2–4 MB）？網址約 2027-01-02 過期。
2. **黑底輸出預設**：轉成真透明（建議），還是保留黑底＋Screen？
3. **DNA ① 共享借代的預設模型**：NB3（實測唯一做得到，但較貴較慢），可以嗎？
4. **讚過原句是簡體**：送 Seedream 時保留簡體原句（即夢實測最有效），只把文案鎖換成繁中，可以嗎？
5. **兩行拆分**：超過 6 字自動建議斷行點（依詞意斷，例如「夏日橘子／綠茶氣泡飲」），由使用者確認後再套用，還是直接自動套用？
6. **26 張通用卡**：MVP 跟 DNA 卡一起上，還是 MVP 只放 8 張 DNA 卡，保持簡潔？
