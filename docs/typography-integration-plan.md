# 余白 × 中日英標準字／藝術字系統：整合提案

> 狀態：規劃稿（尚未動程式碼）｜日期：2026-12-14
> **已決定**：授權不另處理，4 份資料集都可用；入口為設計大師獨立分頁「標準字設計」；即夢 Seedream 列為主力模型之一（見 §3.1 模型表）
> 輸入資料：`~/.gemini/config/skills/chinese-typography-prompt/`（SKILL.md、六層架構與 5 套模板、4 份資料集 500+ 筆）與當日 Qwen Image 3.0 Pro／NB3 實測結果

---

## 0. 先講結論

1. **形態**：在「設計大師」新增一個獨立技能「**標準字設計**」，不要塞進現有的「標誌設計」。另外補兩個畫布右鍵動作：「換字重繪」和「字標去背／轉向量」。
2. **核心是 Prompt Compiler**：使用者只需要做 4 件事，
   - 輸入文案
   - 選**語言**（繁體中文／日文／英文）
   - 選風格卡
   - 選底色
   
   系統會套用「六層架構＋防翻車鎖」，再依後端模型編譯成各自最適合的寫法。
3. **MVP 不需要的東西**：新的資料庫、縮圖批次生成、向量化套件都可以先不做。MVP 用 24–30 張自寫風格卡＋編譯器＋黑白底轉透明，就能驗證完整流程。
4. **最大的風險是授權，不是技術**。4 份資料集裡只有 smaball 是 MIT，其餘不能原樣內建到要部署的軟體（見 §3.1）。

---

## 1. 現況盤點：余白已經有、可以直接複用的東西

| 需要的能力 | 余白現況 | 位置 | 複用程度 |
|---|---|---|---|
| 技能化提示詞產生器 | 設計大師的 `SKILL_LIST`，每個技能是 `buildXxxPrompt(content, config)` 加上 `optionGroups`，UI 依選項自動產生 | `src/skills/index.ts`、`src/skills/logo.ts`、`src/components/DesignMasterPanel.tsx` | ✅ 直接照樣新增一個技能 |
| 多模型生圖 | Gemini（NB2.1／NB3）、Atlas（GPT 2/2.5/2.6、Seedream、Qwen 2/3 Pro、FLUX） | `src/utils/atlasImage.ts`、`src/ai/` | ✅ 但**設計大師目前沒有 NB3 選項**，要補 |
| 參考圖風格繼承 | `ref-style`（全部繼承／只取風格） | `buildSkillPrompt()` | ✅ 換字重繪可沿用 |
| 網格切分 | 貼圖／圖示合集一鍵切分 `splitStickerCollectionByGridDetailed`（rows/columns ≤ 6） | `src/utils/imageProcessing.ts:1218` | ✅ 3×4 提案板切格直接用 |
| 黑白雙底精準摳像 | 三角測量摳像（白底＋黑底兩張 → 連續 alpha，適合發光、半透明、飛白） | `src/utils/triangulationMatting.ts`、`DynamicBackgroundRemoval.ts` | ✅ 高品質透明輸出 |
| 色鍵去背 | chroma key 加還原透明 | `src/ai/transparency.ts` | ✅ |
| 圖層混合模式 | 元素有 `blendMode`（含 `screen`），匯出時也會套用 | `src/types.ts:23`、`TransformableElement.tsx`、`exportArtboard.ts` | ✅ 黑底發光字可直接設 Screen |
| 圖片逆向分析 | 右鍵「提取提示詞」（文字理解模型） | `ContextMenu.tsx` | ⚠️ 要另寫「字體結構拆解」專用格式 |
| OCR | `detectTextBlocks` | `src/utils/ocrService.ts` | ✅ 可用來**自動驗字**（抓錯字、簡體、日文字形） |
| 點陣轉向量 SVG | **沒有**（目前的 SVG 匯出只是把點陣圖包進去） | — | ❌ 要新增（P2） |

---

## 2. 產品定位與切入點

**建議：一個主入口，加上兩個畫布動作。**

| 入口 | 內容 | 理由 |
|---|---|---|
| **設計大師 → 新技能「標準字設計」**（主入口） | 文案、語言、風格卡、模式（提案板／單字標／海報）、底色、模型 | 使用者心智一致（設計大師就是「選風格出圖」）；技能框架現成 |
| **右鍵圖片 →「換字重繪」** | 選畫布上任一張字體圖當參考，輸入新文案 | 畫布才有參考圖，放這裡最順手 |
| **右鍵圖片 →「字標去背／轉向量」** | 黑底轉透明、白底轉透明、（P2）轉 SVG | 適用所有字標圖，不限這個技能生成的 |
| 功能助手 Agent 指令（P2） | 「幫我做一組『橘子綠茶』的標準字」→ 自動填好技能並送出 | 等編譯器穩定再接 |

**為什麼不放進現有的「標誌設計」**：那個技能的提示詞是英文、為拉丁字母寫的（letterforms、kerning）。中日文標準字需要的是文案鎖、字形鎖、筆畫改造這套完全不同的六層結構。硬併會讓兩邊選項互相干擾。做法是在「標誌設計 → 文字標識」那裡加一個連結：「中日文字標請用『標準字設計』」。

---

## 3. 四個核心功能：可行性與體驗

### 3.0 語言選項：繁體中文／日文／英文（新需求）

語言不只影響文字，**也決定「字形鎖」怎麼寫**，所以要放在編譯器的第一層：

| 語言 | 字形鎖 | 字數計算 | 自動檢查 |
|---|---|---|---|
| 繁體中文 | 台灣繁體字形，逐字列出並禁止簡體與日本新字體（例如「綠」不可寫成「緑」、「氣」不可寫成「気」） | 漢字逐字計數 | OCR 比對；內建「易被畫成日文字形」的字表（綠、氣、讀、團、廣…）提示風險 |
| 日文 | 日本常用字形（新字體）加假名，「緑」「気」在這裡是**正確**的 | 漢字＋假名逐字計數 | OCR 比對 |
| 英文 | 字母拼寫鎖（逐字母列出），走 letterform、kerning、ligature 的詞彙 | 字母數（空白不算） | OCR 比對 |

也可以混排：主標選一種語言，副標另選語言（例如主標繁中、副標英文），對應六層架構的第 5 層。

> 這也解決了今天實測的問題：Qwen 3.0 Pro 一律把「綠」寫成「緑」。選「日文」時這是對的，選「繁體中文」時就要加強鎖定並跑 OCR 驗字；不通過就提示使用者重生，或改用 NB3。

### 3.1 視覺化風格庫＋Prompt Compiler｜可行性：高

**使用流程**

```
輸入文案「橘子綠茶」→ 自動顯示「繁中 · 4 字 ✓」（超過 6 字顯示黃色警告）
 → 選風格卡（分類標籤＋搜尋）→ 選底色（白／黑／透明／海報）
 → 選模式（單字標／2×2 提案／3×4 提案／海報）→ 選模型 → 生成
 →（可展開）「查看編譯後的提示詞」，方便進階使用者修改
```

**編譯器架構**（純函式，好測試）

```ts
compileTypographyPrompt({
  text, lang: 'zh-Hant' | 'ja' | 'en', subText?, subLang?,
  style: TypographyStyle,           // 統一 schema，見 §4
  mode: 'single' | 'board2x2' | 'board3x4' | 'poster',
  background: 'white' | 'black' | 'transparent' | 'scene',
  motifs?: string[],                // 意象：橘子、茶葉、氣泡
  model: ModelFamily,
}) → { prompt, negativePrompt?, size, postProcess }
```

- 六層由 6 個小函式各自產生片段，最後依模型族群組裝：
  - **NB3／Gemini**：英文結構描述加逐字拆列（`exact 4 Traditional Chinese characters: 橘, 子, 綠, 茶`）。
  - **Qwen／Seedream**：整段中文（今天實測中文提示詞明顯較好），可附反向提示詞。
  - **GPT Image**：繁中規格句；底色選「透明」時直接用原生 `background: transparent`。
- `postProcess` 告訴生成完成後要做什麼：黑底轉透明、白底轉透明、切格、OCR 驗字。

**各模型的提示詞寫法**（編譯器輸出）

| 模型族群 | 余白目前有的 | 編譯寫法 | 定位 |
|---|---|---|---|
| 即夢 Seedream | v4.5、v5 Lite、v5 Pro（**缺 5.5**；Atlas 已上架 `bytedance/seedream-v5.5`，文生圖 $0.014、編輯最多 10 張參考圖，是即夢網頁版同代模型） | 整段中文分層結構＋反向提示詞；4 份資料集原生就是這種寫法，可以幾乎直接套用 | 提案板、海報小字排版、便宜大量探索 |
| Nano Banana 3／2.1 | NB2.1、NB3（設計大師缺 NB3） | 英文結構＋逐字拆列漢字 | 繁中最穩（實測零錯字） |
| Qwen Image 3.0 Pro | 有 | 整段中文 | 字體設計感好，但繁中有日文字形問題 |
| GPT Image 2.5/2.6 | 有 | 繁中規格句；透明底用原生 `background: transparent` | 透明素材 |

**實測帶來的設計限制**（今天測 Qwen 3.0 Pro 得到的結論，要寫進編譯器）：
1. **「具體筆畫手術」有效，「抽象結構手法」無效**。「這個口換成橘子」「點換成氣泡」做得到；「字與字共用筆畫」「連筆成整體」做不到。風格卡要分等級：手法太抽象的標成「實驗性」，或改寫成具體指令。
2. **一張圖放越多方案，每格越像現成字體**。9 格那張幾乎都是字庫字，4 格那張有 1–2 個方案有設計感。所以預設用 2×2；3×4 只當「找方向」用，而且一定要接「選格精修」。

### 3.2 「提案板 → 選格精修 → 進畫布」｜可行性：高（大多是現成零件）

```
生成提案板（2×2／3×4）
 → 自動用現有網格切分，切成 N 個小圖（先不上畫布，在面板內顯示成可點選的格子）
 → 使用者點選喜歡的格子 → 「精修這一款」
 → 用該格當參考圖 + 編譯器「單字標」模式（同文案、同語言、指定底色）做圖生圖
 → 精修結果作為新圖層落在提案板旁邊，並記錄 metadata（來源提案板、格號、風格 id、提示詞）
```

- 切格用 `splitStickerCollectionByGridDetailed`。提案板提示詞要求「格線對齊、格間大量留白、無分隔線」，切格成功率會比較高。
- 精修走各模型的圖生圖：NB3、GPT、Seedream 可以直接用；Qwen 編輯模式最多 3 張參考圖、輸出上限 1440。
- metadata 存在元素上，P1 的「再生一次」「換字」都可以從這裡續作。

### 3.3 畫布去背整合｜可行性：高（向量化除外）

| 底色模式 | 生成後自動處理 | 結果 | 備註 |
|---|---|---|---|
| **黑底**（發光、飛白、書法） | **亮度反混合**：α = max(R,G,B)，色 = C/α，得到真的透明圖層 | 透明 PNG，任何底色都能用 | 比單純設 Screen 混合模式好：Screen 在淺色畫布上會變淡，匯出到其他軟體也不一定保留。另外提供一個開關「保留黑底＋Screen 混合」給要疊在深色海報上的人 |
| **白底**（平面字標） | 白底反混合（對稱算法），得到透明圖層 | 透明 PNG | P2 加「轉 SVG」 |
| **透明** | GPT 2.5/2.6 用原生透明；其他模型用色鍵，或加錢「黑白雙底」走三角測量摳像（最精準，成本 ×2） | 透明 PNG | 三角測量已有現成程式 |
| **海報** | 不處理 | 一般圖層 | — |

黑底和白底的反混合都是約 50 行的新工具（`src/utils/lumaKey.ts`），原理跟今天 NB3 去色邊的「反推底色再扣除」同一套數學。

**點陣轉向量（P2）**：
- 建議用 `imagetracerjs`（Unlicense，可以商用）。不要用 potrace 系列，那是 GPL，會傳染。
- 流程：先做透明化 → 減色到 2–4 色 → 描圖 → 產生 SVG data URL 圖層。余白已支援 SVG 圖片元素（`normalizeSvgDataUrl`）。
- 單色或雙色平面字標效果會很好；漸層或 3D 字不建議轉，介面上直接停用這個按鈕。

### 3.4 參考圖反推換字｜可行性：中高

```
右鍵字體圖 →「換字重繪」→ 對話框：新文案＋語言
 → ①文字理解模型用固定 JSON 格式拆解：
     { skeleton, strokeMods[], effects:{fill, inline, stroke, bevel, shadow}, layout, background, palette }
   （拆解結果顯示給使用者看，可以修改）
 → ②編譯器用「模板 5：風格遷移換字」組提示詞，帶原圖當參考圖做圖生圖
 → ③OCR 驗字 → 落地為新圖層
```

- 風險一：**舊字殘留**（模型把原圖的字也照抄）。提示詞要明確寫「不得保留原圖任何舊文字」，並用 OCR 檢查是否還有舊字。
- 風險二：**字數差很多時版面會跑掉**（原圖 4 字、新文案 8 字）。字數差超過 2 倍就提醒使用者。
- 拆解格式就是六層架構的第 2–6 層，所以拆出來的東西可以直接存成「我的風格卡」。這是很好的成長飛輪：使用者每反推一次，自己的風格庫就多一張卡。

---

## 4. 資料整合方案

### 4.1 授權（要先決定，會影響整個資料策略）

| 資料集 | 筆數 | 授權現況（我用 GitHub API 查的） | 能不能原樣內建到部署的軟體 |
|---|---|---|---|
| smaball117/typography-prompt-skill | 100 | **MIT** | ✅ 可以，要附 LICENSE 與出處 |
| yazelin/ai-font-styles | 185 | **未標授權**（repo 沒有 LICENSE，README 也沒寫） | ❌ 預設為「保留所有權利」，不能直接搬 |
| chenyaolun-art/font-copy-master | — | **未標授權** | ❌ 只能參考方法論 |
| 素材集市 sucaijishi | 218 | 爬取的網站內容，縮圖直接連到對方網站 | ❌ 不能內建，也不能盜連縮圖 |
| 即夢探索廣場 | 29 | 平台使用者的作品提示詞 | ❌ 不能內建 |

**建議做法**：把這 500 筆當成**研究語料**，不當內建資料。
1. smaball 的 100 筆可以清洗後內建（附 MIT 出處）。
2. 其餘的由我們**自己改寫**成原創風格卡：保留手法和行話（這些是業界通用知識），不照抄原句。你的六層架構和行話詞典本身是你的整理成果，可以直接用。
3. 縮圖**全部自己生成**（見 §4.3），不連外部圖片。

### 4.2 統一 Schema

```ts
interface TypographyStyle {
  id: string;                    // 'ty-geo-monoline'
  name: string;                  // 顯示名（繁中）：幾何單線
  nameEn: string;
  category: TypographyCategory;  // 統一 10 大類（見下）
  tier: 'stable' | 'experimental'; // 實測穩定度（今天的發現：抽象結構手法 = experimental）
  langs: Array<'zh-Hant' | 'ja' | 'en'>; // 適用語言（像書法就不適用英文）
  // —— 六層片段（編譯器組裝用，中英各一份）——
  skeleton: Localized;           // 字體骨架層
  strokeMods: Localized[];       // 筆畫改造層（具體指令）
  effects?: { fill?: Localized; inline?: Localized; stroke?: Localized; bevel?: Localized; shadow?: Localized };
  layoutHint?: Localized;
  defaultBackground: 'white' | 'black' | 'transparent' | 'scene';
  palette?: string[];            // 建議色票
  vectorFriendly: boolean;       // 平面、可轉 SVG
  bestModels?: ModelFamily[];    // 實測表現好的模型
  // —— 搜尋 ——
  tags: string[];                // 繁中標籤
  searchText: string;            // 建置時產生：繁簡雙寫＋英文，已正規化
  scenes: string[];              // 適用場景：茶飲、電商、電競…
  thumbnail: string;             // /typography/thumbs/{id}.webp（自產）
  source: { kind: 'original' | 'smaball-mit'; ref?: string };
}
type Localized = { zh: string; en: string };
```

**統一 10 大類**（合併各資料集的分類）：
1. 商用品牌・極簡
2. 幾何重構・抽象變形
3. 宋明朝・國潮新中式
4. 書法水墨
5. 手寫連筆・簽名
6. 圓潤卡通・潮流趣味
7. 3D 材質・特效
8. 賽博機甲・遊戲電競
9. 復古懷舊（含昭和）
10. 電商促銷

### 4.3 建置流程（離線腳本，不進執行期）

```
scripts/typography/
  build-styles.mjs   ① 讀 smaball JSON + 我們自寫的 styles.source.yaml
                     ② 簡轉繁（opencc-js，MIT，只在建置時用，不進前端 bundle）
                     ③ 產生 searchText（繁＋簡＋英，小寫正規化）
                     ④ 驗證 schema → 輸出 src/skills/typography/styles.generated.json
  gen-thumbs.mjs     用編譯器 + 固定示範字（繁中「余白」/ 日文「よはく」/ 英文 YOHAKU）
                     逐一生成縮圖 → public/typography/thumbs/*.webp（約 256px）
```

- 縮圖成本：100 張 × 約 $0.04 ≈ **$4**；300 張 ≈ $12。只要跑一次，結果進 repo。
- 前端搜尋：風格卡最多幾百張，直接做記憶體內的字串比對就夠了，不需要搜尋引擎。查詢字串在前端用一張小的常用繁簡對照表正規化（跟你的 `search_styles.py` 做法一樣），不必把整個 opencc 打包進前端。

---

## 5. 分階段路線圖

### MVP（約 3–4 天）：驗證「選風格 → 編譯 → 生成 → 落地透明圖層」

| 項目 | 內容 |
|---|---|
| 新技能「標準字設計」 | 文案（自動字數）＋**語言：繁中／日文／英文**＋副標（可選語言）＋意象關鍵字 |
| 風格卡 24–30 張 | 自寫，以今天實測有效的手法為主（筆畫替換、幾何單線、明朝重構、像素、內線、圓體、書法、3D 果凍等）。**MVP 先不放縮圖**，用文字卡＋代表色 |
| 模式 | 單字標、2×2 提案板 |
| 底色 | 白、黑、透明、海報 |
| 編譯器 | 三個模型族群（NB3／Gemini、Qwen／Seedream、GPT），附「查看提示詞」 |
| 模型 | 設計大師**補上 NB3 選項**；繁中預設 NB3（你實測零錯字），Qwen 3 Pro 可選但顯示字形警告 |
| 後處理 | 黑底、白底亮度反混合轉透明（新工具） |
| 驗證 | 編譯器單元測試（字數鎖、字形鎖、各模型輸出）；每種語言實際生 1–2 張 |

**MVP 預計改動的檔案**

```
新增  src/skills/typography/index.ts          技能註冊、預設設定、optionGroups
新增  src/skills/typography/compiler.ts       六層編譯器（純函式）
新增  src/skills/typography/glyphLock.ts      三語言字形鎖、字數計算、易錯字表
新增  src/skills/typography/styles.ts         MVP 的 24–30 張風格卡（之後換成 generated.json）
新增  src/utils/lumaKey.ts                    黑底／白底反混合轉透明
修改  src/skills/index.ts                     加入 'typography' 到 SkillType、SKILL_LIST、buildSkillPrompt
修改  src/components/DesignMasterPanel.tsx    技能 UI 區塊、NB3 選項、後處理接線
修改  src/components/FloatingAssistant.tsx    功能指南新增說明（改 JSX 內嵌的 t/d 陣列）
```

### P1（約 1 週）：提案板精修＋換字重繪＋正式風格庫

- 3×4 提案板、自動切格、點選精修（複用網格切分）。
- 右鍵「換字重繪」：結構拆解 JSON → 可編輯 → 圖生圖。
- **OCR 自動驗字**：字數或字形不符時標紅，並提供「重生一次」。
- 建置腳本加 smaball（MIT）清洗、自產縮圖，風格卡擴充到約 100 張。
- 拆解結果可以「存成我的風格卡」（存在 localStorage）。

### P2：向量化與自動化

- 右鍵「字標轉 SVG」（imagetracerjs，限平面風格）。
- 功能助手 Agent 指令。
- 系列延展：同一風格套到多組文案。
- 三角測量雙底透明（高品質模式，成本 ×2）。

---

## 6. 需要你決定的事

1. **資料授權策略**：同意「smaball 內建＋其餘改寫成原創風格卡、不搬原句和外部縮圖」嗎？或者你有 yazelin 等作者的授權？
2. **入口**：新技能「標準字設計」獨立一個分頁（建議），還是放進「標誌設計」裡當一個類型？
3. **繁中預設模型**：NB3（你實測零錯字，但較慢較貴）還是 Qwen 3.0 Pro（便宜、字體設計感好，但「綠→緑」這類字形會跑掉）？建議繁中預設 NB3、日文預設 Qwen。
4. **黑底輸出**：預設轉成真透明（建議），還是預設保留黑底＋Screen 混合模式？
5. **提案板預設格數**：建議 2×2（品質較好）；3×4 當「探索更多方向」。
6. **縮圖預算**：P1 自產縮圖約 $4–12，可以嗎？
7. **英文**：要獨立的英文風格卡（拉丁字母手法），還是共用同一套風格卡、只換字形鎖？建議共用，並用 `langs` 欄位過濾掉不適用的卡（像書法、篆書）。
