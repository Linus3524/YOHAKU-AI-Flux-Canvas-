# 任務：讓「標準字設計」真的在造字，而不是現成字型＋上色

> 給 Codex 的交接文件。2026-12-15 由 Claude 整理，含三輪實驗結果。
> 專案：YOHAKU AI Flux Canvas（React + TS + Vite），先讀根目錄 `CLAUDE.md`。

---

## 0. 背景與問題

設計大師（便利貼右鍵 → 設計大師）有一個「標準字設計」分頁。使用者回饋：

> 字體還是太像現成字體，不是有設計過的。我要的不是只針對文字做顏色、排版、裝飾。

**目標**：生成結果的**字形結構本身**要被重新設計，也就是筆畫改造、字與字共用筆畫、部件簡化、打破方塊結構，而不只是在現成字型上加顏色、描邊、星星。

**產品定位**：主要客群是不懂設計的店家、社群經營者和行銷人員，其次是設計師。介面一律用**台灣繁體中文**，不要出現簡體字。

---

## 1. 實驗結果（圖在 `docs/typography/experiments/2026-12-15/`）

| 圖 | 內容 | 結論 |
|---|---|---|
| `generic-26-summer-market.jpg` | 26 個通用風格，全部用「夏日市集」生成的範例圖（目前 app 正在用） | 風格特色不明顯，像同一套字型換顏色 |
| `round1-decoration-vs-summer-market.jpg` | 上：舊版／下：描述改成「配色＋描邊＋裝飾」並換成合適的範例文字 | 變搶眼了，但只是**字的穿著**，骨架仍是現成字型，使用者不滿意 |
| `round2-construction-rules.jpg` | 上：裝飾版／下：描述改成「造字規則」（每種筆畫怎麼改、字與字共用筆畫），單色、無裝飾 | 部分有效：像素格出現共用橫畫，促銷斜體有統一切角和箭頭末筆；圓體普普失敗，變成細單線字型加紅點 |
| `round3-freedom-and-model.jpg` | 上：第二輪（NB3）／中：A＝NB3＋「造字自由度」段落＋風格描述移到鎖字前面／下：B＝Seedream 5.5＋中文造字描述＋同一段自由度 | A 與第二輪差異很小，**改鎖字寫法對 NB3 幫助有限**。B 明顯更像設計過的字（圓體普普變成雙行、捲圈、連筆），但**把「終」寫成簡體「终」** |

### 對照組：之前效果好的那幾張是怎麼做的
使用者覺得效果好的作品，條件都一樣：

| 作品 | 模型 | 風格 | 意象 | 配色 | 其他 |
|---|---|---|---|---|---|
| よはく珈琲 | Seedream 5.5 | 推薦「銳利×曲線＋符號融入」 | 咖啡豆、蒸氣、四角星 | #2B1A12＋#D9822B | 副標 YOHAKU COFFEE |
| 山海茶屋（直排） | NB3 | 推薦「共享借代連體」 | 山形、海浪、茶葉 | #1E3B34＋#C8963E | 副標 MOUNTAIN SEA TEA HOUSE |
| 夏日橘子／綠茶氣泡飲 | Seedream 5.5 | 推薦「銳利×曲線＋符號融入」 | 橘瓣、氣泡、茶葉 | #1F4D3A＋#FF7A1A | 自動拆成兩行，副標 CITRUS GREEN TEA SODA |

共同點：
- **都用推薦風格**（`dnaCards.ts`，描述是造字語言）
- **都有意象**：意象長進筆畫，本身就是一種造字（筆畫替換）
- 都有品牌主色加點綴色、副標，文案是真的品牌名

這次 26 個通用風格的範例圖，剛好全部缺這些：
- 用通用風格
- 意象大多是空的，第二輪還要求「不要任何裝飾」
- 範例文字沒有品牌語境

⇒ 任務 2 改寫通用風格時，**優先把「意象替換筆畫」和推薦風格的結構語言放進去**；範例圖也要帶意象、配色和品牌感文案。

### 結論
1. 風格描述必須寫**造字規則**（結構），不能只寫外觀。推薦風格（`dnaCards.ts` 的 `seedZh`）效果好，就是因為它寫的是「似是而非、上一字末筆是下一字首筆、打破方塊結構、中宮開放、斷筆連筆」這類結構語言。
2. 「字寫得準」和「造字幅度」在目前模型上互相拉扯：
   - NB3（Gemini）字最準、造字最保守；
   - Seedream / Qwen 造字大膽，但容易出現簡體或日本字形，例如 終→终、綠→緑、貓→猫。
3. 光靠提示詞，NB3 很難做到推薦風格那種造字程度。值得試試 **把風格範例圖當參考圖（img2img）** 來傳遞造字手法，見任務 7。

---

## 2. 使用者已經做過的決定（不要違反）

- **不要提示錯字風險、不要自動切換模型**。使用者明確說過：「文案容易錯字這不用提醒也不用自動切換」。之前的易錯字提醒已經拿掉了。
- **可以純平面**。不需要 3D、漸層、陰影，靠造字本身做出差異。本來就是 3D 或發光的風格（3D 果凍玻璃、3D 充氣、霓虹燈管）維持原樣。
- **按鈕不要用 emoji**。需要圖示時用 `src/components/Icon.tsx`（Material Symbols）。
- **不要讓使用者看到「我讚過的」或「素材集市」等來源**，也不要使用者自己的偏好標記。
- 所有名稱、描述、註解都用**繁體**，即使範例圖是簡體。
- 風格「推薦／更多／通用」已經合併成**一個風格區、一套分類**，不要再拆回去。

---

## 3. 現況程式碼地圖（都還沒 commit）

| 檔案 | 角色 |
|---|---|
| `src/skills/typography/styles.ts` | 26 個通用風格（`TYPOGRAPHY_STYLES`）、10 個分類（`TYPOGRAPHY_CATEGORIES`）、`genericThumbUrl()`。**其中 `pixel-grid`、`rounded-pop`、`promo-italic` 已改成第二輪的造字規則版，其餘 23 個還是舊的「骨架＋筆畫」短句。** |
| `src/skills/typography/dnaCards.ts` | 8 張推薦風格（`seedZh` 是效果好的原句，可當寫法範本） |
| `src/skills/typography/library.json`＋`library.ts` | 291 筆風格庫（原始提示詞已轉繁體），載入時用 `GROUP_BY_SOURCE`＋關鍵字分到 10 類（`group` 欄位） |
| `src/skills/typography/compiler.ts` | 提示詞編譯器，有兩種組法：`compileZh`（Seedream／Qwen／GPT）和 `compileEn`（NB3／Gemini／FLUX）。另有：<br>• `compileProposalJobs`（4 款，各一個風格）<br>• `compileRefineJobs`（拿選中的圖延伸：高清、同款變化、微調）<br>• 字形參數 `gFamily`／`gWeight`／`gContrast`／`gSpacing`，對應 `glyphParamsZh/En` |
| `src/skills/typography/glyphLock.ts` | 鎖字：`glyphLockZh/En`、易錯字表 |
| `src/skills/typography/proposal.ts` | 「幫我想」：`USAGE_PRESETS`（8 種用途），`planProposal()` 用文字模型回傳 `{styleIds, motifs, mainColor, accentColor, layout}` |
| `src/components/TypographySkillSection.tsx` | 面板 UI，分「幫我想」和「我自己選」：<br>• 我自己選：參考圖、字形參數、意象、配色、補充要求、風格網格<br>• 風格網格：分類篩選、收藏、搜尋 |
| `src/components/TypographyResultPicker.tsx` | 結果視窗的延伸列：高清精修（1 張）、同款變化（4 張）、換一批（4 張）、微調（粗一點、細一點、更簡潔、意象多一點、手感一點、換配色、直橫排、自由輸入） |
| `src/components/GeneratedResultsModal.tsx` | 結果視窗。標準字的 4 張排成一列、可點選 |
| `src/hooks/useAI.ts` → `generateImageJobs()` | 多個不同提示詞或參考圖一次生成。支援 Gemini（NB3）和 Atlas（Seedream 等），參考圖走 img2img |
| `src/App.tsx` | `startTypography`、`runTypographyJobs`、`handleTypographyAction`（延伸前先把選中的圖放進畫布） |
| `public/typography/thumbs/generic/*.webp` | 26 張舊範例圖（夏日市集），384×384 |

---

## 4. 任務清單

依優先順序排列。每一項做完都要跑 `npm run lint`。

### 任務 1：風格資料分成「造字」和「外觀」兩層
- 在 `TypographyStyle` 新增 `construction: Localized`，寫造字規則，必填：
  - 每種筆畫（橫、豎、點、撇捺、鉤、轉折）怎麼改；
  - 字與字怎麼連（共用筆畫、連筆、延伸）；
  - 哪些部件要簡化或重組；
  - 負空間或斷筆怎麼處理。
- 再新增可選的 `finish: Localized`，寫配色、描邊、質感，**不能寫裝飾圖案**。
- 編譯器組裝順序改成：**造字規則 → 造字自由度 → 鎖字 → 外觀 → 背景 → 排除**，造字規則放最前面。
- 驗收：`compileProposalJobs` 產出的提示詞裡，造字規則在鎖字之前，而且篇幅明顯多於外觀。

### 任務 2：改寫 26 個通用風格的造字規則
- 每個風格先從風格庫同一 `group` 找 3～5 筆最接近的原句參考（`library.json` 的 `prompt`），再參考 `dnaCards.ts` 的結構語言，寫出具體、可執行的造字規則。不照抄，全部用繁體。
- 寫法範本：`styles.ts` 裡已經改好的 `pixel-grid`、`promo-italic`。`rounded-pop` 第二輪失敗了，要重寫，往 Seedream 那張的方向走：雙行、筆畫捲圈、連筆。
- 每個風格加 `sampleText`（範例文字），要配合主題，例如書法配「山海經」、霓虹配「深夜食堂」、促銷配「年終大促」。
- 驗收：26 個風格都有 `construction`；`desc` 一行說明要描述造字特徵，不是顏色。

### 任務 3：「我自己選」的字形參數改成造字手法
- 拿掉 `gFamily/gWeight/gContrast/gSpacing`（骨架、粗細、對比、字距）。這些是字型屬性，等於叫模型去挑字型。
- 改成「造字手法」複選 chips，每個手法都有中文和英文的提示詞片段：
  - 筆畫共用（相鄰字共用一筆）
  - 連筆
  - 筆畫延伸
  - 斷筆、負空間
  - 意象替換筆畫（搭配意象欄位）
  - 部件簡化
  - 打破方塊結構（大小錯落）
  - 中宮放大或收緊
- 新增 `TypographyConfig.techniques: string[]`；舊存檔沒有這個欄位時，預設值要能補齊（面板會用 `TYPOGRAPHY_DEFAULT_CONFIG` merge）。
- 驗收：選了手法，提示詞裡就會出現對應的規則句；不選，就不出現。

### 任務 4：結果視窗的微調改成造字方向
- `TypographyResultPicker.tsx` 的 TWEAKS 增加造字方向的選項：
  - 筆畫連起來
  - 延伸一筆
  - 更抽象
  - 把一個點換成意象
  - 打散方塊
- 保留粗一點、細一點、換配色、直橫排，「手感一點」可以留著。微調會走 `compileRefineJobs(kind='tweak')`，帶選中的圖當參考，這條路已經通了。

### 任務 5：「幫我想」的 AI 提案也要規劃造字手法
- `planProposal()` 的 JSON 增加 `techniques: string[][]`，代表 4 個方向各自的 1～2 個招牌造字手法，4 個方向的手法不能全部一樣。
- 驗證欄位格式；格式錯時退回 `fallbackPlan`，替每個方向輪流分配手法。
- `compileProposalJobs` 把各方向的手法帶進對應的那一張。
- 注意：模型有時會回傳外面包一層陣列的 JSON，現有程式已經處理，不要拿掉。

### 任務 6：模型的取捨交給使用者，不提醒
- **不要加錯字提醒，也不要自動切換模型**（使用者決定，見第 2 節）。
- 可以在模型選單的說明文字寫中性描述，例如「NB3：字形最穩」「Seedream 5.5：造字幅度大」，不寫「可能寫錯字」這類警告。動手前先問使用者要不要做這一項。

### 任務 7（實驗）：用風格範例圖當參考圖
- 構想：推薦風格和風格庫都有範例縮圖（`DNA_THUMBS`、`library.json` 的 `thumb`）。生成時把該風格的範例圖當參考圖送進模型（`generateImageJobs` 的 `refImage`，NB3 和 Seedream 都支援），並寫明「參考它的造字手法，不要照抄文字」，看 NB3 能不能因此做出更大幅度的造字。
- 先拿 3 個風格各生成 1 張，跟不帶參考圖的版本比較，把比較圖放進 `docs/typography/experiments/`。有效再接進 `compileProposalJobs`，新增 `ref: 'style'`。

### 任務 8：重新生成 26 張範例圖
- 等任務 1 和任務 2 定案後再做。每個風格用自己的 `sampleText`，NB3 生成 2 張，挑比較好的一張，存成 384×384 webp，覆蓋 `public/typography/thumbs/generic/<id>.webp`。
- 生成方式可以參考 Claude 用過的做法：
  - 在 dev server 頁面裡用 `import('/src/...')` 呼叫 `compileTypographyPrompt`＋`geminiGenerateImage`；
  - 金鑰在頁面的 `localStorage`（`yohaku_api_key`、`yohaku_atlas_key`），**不要印出或寫進任何檔案**；
  - 圖片 POST 到一個本機的小存檔伺服器。
- 存檔要檢查 HTTP 狀態，Claude 之前就因為沒檢查，掉了一批圖。

---

## 5. 驗收與驗證

- `npm run lint`（`tsc --noEmit`）0 錯誤，`npm run build` 通過。
- 在 dev server（`npm run dev`，port 5175）實測一次：
  1. 「我自己選」選 2 個造字手法，按「生成 4 款」；
  2. 挑一張按「同款變化」。

  設計大師的開法（canvas 元素不在 a11y tree）：對便利貼元素派發 `contextmenu` 事件，再點選單裡的「設計大師」。細節見 `CLAUDE.md`。
- 4 張結果要能**一眼看出造字差異**，例如有共用筆畫、延伸、部件簡化，而不是同一套字型換顏色。把比較圖放進 `docs/typography/experiments/`。
- 外觀由使用者自己看，不需要截圖回報 UI。

## 6. 提交規則

- **commit 或 push 前一定要先問使用者**。push 到 `main` 會自動部署 Vercel 正式站。
- 目前工作目錄裡有大量還沒 commit 的改動（新的標準字流程、風格合併、範例圖等），不要 reset 或丟棄。
- commit 訊息用中文，格式比照 `git log`，例如 `feat(設計大師): ...`。
