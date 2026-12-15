# 標準字原始做法：完整提示詞與 Seed（2026-12-15）

以下是畫布上留下紀錄的每一張，提示詞為生成時送出的原文。編號對應 `experiments/2026-12-15/liked/` 與公司電腦 `~/Downloads/YOHAKU標準字/` 的檔名（16 是下午重做比對用的那張）。

> 模型代號：`gemini` = Nano Banana 3；`seedream-v5.5` = Seedream 5.5；`qwen-image-3-pro` = Qwen Image 3.0 Pro；`gpt-image-2.6-flare` = GPT Image 2.6。Gemini 的 Seed 只是記錄，不保證能重現同一張。

## 怎麼在 app 裡重做

- **單張（01、07、08、09）**：設計大師 → 標準字設計 → 「指定一款」→ 出圖方式「單張」→ 選對應風格、填意象／配色／副標／排列 → 模型照表選。「指定一款」的提示詞組法就是照這批原文做的，產出的提示詞與原文逐行一致（已用 07、11 驗證）。
- **提案板（03、11、13）**：「指定一款」→ 出圖方式「四格提案板」→ 選 4 個風格。
- **提案板延伸（12、14）**：在結果視窗選格子後按「變化」或「高清精修」。
- **最快的方式**：「從範例開始」已有山海茶屋、よはく珈琲、夏日橘子的整組設定。
- **也可以直接用原文**：把下方提示詞貼到一般生圖（同一個模型），換掉店名、副標、意象即可。

## 下午三模式測試（沒有提示詞紀錄）

這批是從結果視窗直接存檔，沒放上畫布，所以沒有原文；以下是當時在介面上的設定：

- **星夜書店 A～D**：「我自己選」→ 風格「極細高瘦・斷筆連筆」＋「共享借代連體」→ 手法「筆畫共用」「筆畫延伸」→ 意象「星星、書頁」→ #1B2440＋#E8C35A → 直排 → NB3。
- **浪花冰室**：「指定一款」單張 → 「銳利×曲線＋符號融入」→ 意象「浪花、冰塊」→ #0F3D5E＋#4FC3E8 → 直排 → NB3。
- **森林麵包坊 A～D**：「幫我想」→ 用途「餐飲」→ 描述「手作歐式麵包…」→ NB3。風格、意象、配色都是 AI 當次挑的，沒有紀錄。
- 這三組都誤帶了上一輪的副標「MOUNTAIN SEA TEA HOUSE」和直排設定。

---

## 01 よはく珈琲（指定一款・單張）

- 模型：`seedream-v5.5`　Seed：`1170388950`　畫布元素：`1797311509029-077ge4t`

```text
原創創意字體設計 LOGO（標準字），畫面置中、四周保留充足留白。唯一的主文字是「よはく珈琲」（共 5 個字，依序為：よ、は、く、珈、琲；一字不多一字不少，每個字只出現一次）。這是日文：漢字使用日本常用漢字（新字體）的正確字形，假名必須正確，不得出現中文簡體字或錯字。文字橫排。
搭配一行小字副標「YOHAKU COFFEE」（英文，拼寫完全照寫），字級約主文字的五分之一，放在主文字下方，與主字標一起排版。除此之外不要出現任何其他文字。
字体设计富有动感与活力，笔画线条流畅、舒展且具有艺术感，将字体进行抽象变形，相邻字的笔划可以连笔和共用。夸张的笔画弧度，字体造型充满动感且棱角分明，融合尖锐边缘与流畅曲线，营造出大胆、视觉冲击力强的装饰性字体效果，笔画转角圆角处理，部分笔画延伸。筆畫改造重點：誇張的筆畫弧度，融合尖銳邊緣與流暢曲線，筆畫轉角局部圓角、部分筆畫延伸；相鄰字可以連筆共用；部分筆畫自然融入主題幾何符號（例如四角星、意象圖形）。意象符號使用「咖啡豆、蒸氣、四角星」，以極簡扁平幾何形自然長進筆畫，替換後每個字仍清楚可讀。純平面扁平化向量風格，平塗色塊，無漸層、無陰影、無立體效果，邊緣平滑銳利。
這是原創標準字設計，不能只是現成電腦字體加特效：禁止直接使用思源黑體、思源宋體、微軟正黑體、明朝體等電腦現成字體，禁止等大方塊、等距排列的電腦排字感；必須有具體的筆畫結構改造。
配色：主色 #2B1A12，點綴色 #D9822B（只用在少數筆畫或符號）。
只有字標本身，透明背景：不畫任何底色、方框、紙紋、陰影或棋盤格。
排除：錯字、簡體字、多餘文字、亂碼、浮水印、簽名、邊框、樣機、實物照片、雜亂背景。
```

## 02 YOHAKU

- 模型：`gemini`　Seed：`668421172`　畫布元素：`1797311596177-w3p9rsi`

```text
Original custom logotype (wordmark) design, centred with generous margins.
TEXT LOCK: The ONLY main text is "YOHAKU" (exactly 6 letters: Y, O, H, A, K, U). Spell it exactly; no extra, missing or swapped letters. Set the text on a single horizontal line.
Add one small secondary line 「AI FLUX CANVAS」 (English, copy it exactly) at about one fifth of the main size, placed under the logotype as part of the lockup. No other text anywhere.
Skeleton: a bold, chunky streetwear skeleton that breaks the square character grid. Stroke surgery: characters vary strongly in size and bounce up and down in a staggered layout; some strokes stretch dramatically, others get playful arcs or unusual sharp bends; energetic and irregular; one high-saturation accent colour used for highlights. Pure flat vector look: solid fills, no gradients, no shadows, no 3D, crisp smooth edges.
ANTI-SYSTEM-FONT RULE: this is an original custom logotype, not a stock font with effects. Do NOT use Source Han Sans / Noto Sans CJK, Source Han Serif, Microsoft JhengHei, Mincho or any other computer font, and do NOT set the characters as equal-sized boxes with even spacing. The stroke structure itself must be redesigned as described.
Colours: main #FFFFFF, accent #C6FF3D (only on a few strokes or symbols).
Output ONLY the lettering on a fully transparent background: no backdrop colour, no frame, no paper texture, no shadow, no checkerboard.
Avoid: typos, Simplified Chinese, extra words, gibberish, watermark, signature, border, mockup, photo, busy background.
```

## 03 余白 2×2 提案板（指定一款・四格）

- 模型：`seedream-v5.5`　Seed：`919699087`　畫布元素：`1797311656162-dnkqwd0`

```text
原創標準字提案板：2×2 四格，四個方案都是同一組文案的不同設計方向。四格之間保留大量留白，沒有分隔線、格號、標題或說明文字，每格只有一個置中的字標。唯一的主文字是「余白」（共 2 個字，依序為：余、白；一字不多一字不少，每個字只出現一次）。所有中文字必須是筆畫正確的台灣繁體中文字形，不得出現簡體字、日本新字體、錯字或缺筆。文字橫排。
搭配一行小字副標「YOHAKU」（英文，拼寫完全照寫），字級約主文字的五分之一，放在主文字下方，與主字標一起排版。除此之外不要出現任何其他文字。
【左上】潮流跳躍錯落：充满力度与不规则感流动的、跳跃的效果，字体大小变化明显，错落有致排版，部分笔画延长，形态夸张变形，部分笔画带俏皮弧度或独特弯折，字体笔画粗厚醒目，打破常规方块结构。筆畫改造重點：字的大小變化明顯、上下錯落跳躍排版，部分筆畫誇張延長，部分筆畫帶俏皮弧度或獨特彎折，充滿力度與不規則的流動感；以單一高飽和點綴色做重點。純平面扁平化向量風格，平塗色塊，無漸層、無陰影、無立體效果，邊緣平滑銳利。
【右上】柔曲×銳直・動態傾斜：字体笔画融合柔美曲线与锐利直线，曲线飘逸延伸，直线挺拔利落；字形呈横向舒展且略带动态倾斜的布局，字间笔画相互呼应、富有视觉流动感；笔画粗细对比细腻（主笔稳重、辅笔纤细轻盈），线条边缘光滑自然。筆畫改造重點：筆畫融合柔美曲線與銳利直線，曲線飄逸延伸、直線挺拔俐落；字間筆畫相互呼應、有視覺流動感；粗細對比細膩（主筆穩重、輔筆纖細輕盈），邊緣光滑。純平面扁平化向量風格，平塗色塊，無漸層、無陰影、無立體效果，邊緣平滑銳利。
【左下】極細高瘦・斷筆連筆：高瘦体形搭配极细笔画，轮廓修长清雅，中宫开放，字形拉伸，笔画细如发丝，留白感强，重心偏上，整体构图疏朗轻盈；线条多为直线且粗细均匀，部分笔画有断笔、连笔处理。筆畫改造重點：筆畫細如髮絲、粗細均勻、多為直線，字形縱向拉伸、留白感強；部分筆畫做斷筆、部分做連筆，整體疏朗輕盈、優雅知性。純平面扁平化向量風格，平塗色塊，無漸層、無陰影、無立體效果，邊緣平滑銳利。
【右下】書法飛白・拙趣：字体经过独特设计，笔画形态别致，富有中式感与意境美，笔触带飞白与枯笔，朴实拙趣，笔画边缘不规则带有自然磨损，字体不是宋体也不是标准书法字体，风格独特。筆畫改造重點：筆觸帶飛白與枯筆，筆畫形態別致、邊緣不規則有自然磨損，字間錯落、拙中帶巧。純平面扁平化向量風格，平塗色塊，無漸層、無陰影、無立體效果，邊緣平滑銳利。
這是原創標準字設計，不能只是現成電腦字體加特效：禁止直接使用思源黑體、思源宋體、微軟正黑體、明朝體等電腦現成字體，禁止等大方塊、等距排列的電腦排字感；必須有具體的筆畫結構改造。
配色：主色 #1A1A1A，點綴色 #E4572E（只用在少數筆畫或符號）。
只有字標本身，透明背景：不畫任何底色、方框、紙紋、陰影或棋盤格。
排除：錯字、簡體字、多餘文字、亂碼、浮水印、簽名、邊框、樣機、實物照片、雜亂背景。
```

## 04 貓咪商店

- 模型：`qwen-image-3-pro`　Seed：`248715677`　畫布元素：`1797311729278-xr779y4`

```text
原創創意字體設計 LOGO（標準字），畫面置中、四周保留充足留白。唯一的主文字是「貓咪商店」（共 4 個字，依序為：貓、咪、商、店；一字不多一字不少，每個字只出現一次）。所有中文字必須是筆畫正確的台灣繁體中文字形，不得出現簡體字、日本新字體、錯字或缺筆。文字橫排。
畫面中除了主文字之外，不要出現任何其他文字。
以下是風格參考（其中的原始文字內容與背景描述一律忽略，改用本提示詞規定的文案與背景）：采用活泼、圆润的字体设计，卡通手写字体风格，字体造型充满活力与动感，笔画带有流畅的曲线，富有艺术感和一个猫爪的装饰，相邻的笔划可以共用，整体风格轻松、趣味、醒目。純平面扁平化向量風格，平塗色塊，無漸層、無陰影、無立體效果，邊緣平滑銳利。
這是原創標準字設計，不能只是現成電腦字體加特效：禁止直接使用思源黑體、思源宋體、微軟正黑體、明朝體等電腦現成字體，禁止等大方塊、等距排列的電腦排字感；必須有具體的筆畫結構改造。
配色：主色 #2E2A6B，點綴色 #FF6FA5（只用在少數筆畫或符號）。
只有字標本身，背景為完全均勻的純白色平塗底（#FFFFFF），沒有任何紋理、漸層、雜點、邊框或陰影，字標與背景之間界線乾淨。
排除：錯字、簡體字、多餘文字、亂碼、浮水印、簽名、邊框、樣機、實物照片、雜亂背景。
```

## 05 貓咪商店

- 模型：`qwen-image-3-pro`　Seed：`1500906777`　畫布元素：`1797311887567-huc9xoi`

```text
原創創意字體設計 LOGO（標準字），畫面置中、四周保留充足留白。唯一的主文字是「貓咪商店」（共 4 個字，依序為：貓、咪、商、店；一字不多一字不少，每個字只出現一次）。所有中文字必須是筆畫正確的台灣繁體中文字形，不得出現簡體字、日本新字體、錯字或缺筆。特別注意：「貓」必須寫成台灣繁體「貓」，不可寫成日文「猫」。文字橫排。
畫面中除了主文字之外，不要出現任何其他文字。
以下是風格參考（其中的原始文字內容與背景描述一律忽略，改用本提示詞規定的文案與背景）：采用活泼、圆润的字体设计，卡通手写字体风格，字体造型充满活力与动感，笔画带有流畅的曲线，富有艺术感和一个猫爪的装饰，相邻的笔划可以共用，整体风格轻松、趣味、醒目。純平面扁平化向量風格，平塗色塊，無漸層、無陰影、無立體效果，邊緣平滑銳利。
這是原創標準字設計，不能只是現成電腦字體加特效：禁止直接使用思源黑體、思源宋體、微軟正黑體、明朝體等電腦現成字體，禁止等大方塊、等距排列的電腦排字感；必須有具體的筆畫結構改造。
配色：主色 #2E2A6B，點綴色 #FF6FA5（只用在少數筆畫或符號）。
只有字標本身，背景為完全均勻的純白色平塗底（#FFFFFF），沒有任何紋理、漸層、雜點、邊框或陰影，字標與背景之間界線乾淨。
排除：錯字、簡體字、多餘文字、亂碼、浮水印、簽名、邊框、樣機、實物照片、雜亂背景。
```

## 06 貓咪商店

- 模型：`gemini`　Seed：`1490701373`　畫布元素：`1797311968479-9r35cgf`

```text
Original custom logotype (wordmark) design, centred with generous margins.
TEXT LOCK: The ONLY main text is 「貓咪商店」 — exactly 4 Traditional Chinese characters (Taiwan standard glyphs): 貓, 咪, 商, 店. Each character appears exactly once, in this order; no extra, missing or wrong characters. Every character must use correct Traditional Chinese strokes — never Simplified Chinese or Japanese shinjitai forms. Glyph warning: write 貓 in its Traditional Chinese form, NOT the Japanese 猫. Set the text on a single horizontal line.
No other text anywhere in the image.
Skeleton: Follow this Chinese style reference for the letterform design (ignore its original text content and background — use the text lock and background rules of this prompt instead): 采用活泼、圆润的字体设计，卡通手写字体风格，字体造型充满活力与动感，笔画带有流畅的曲线，富有艺术感和一个猫爪的装饰，相邻的笔划可以共用，整体风格轻松、趣味、醒目。. Pure flat vector look: solid fills, no gradients, no shadows, no 3D, crisp smooth edges.
ANTI-SYSTEM-FONT RULE: this is an original custom logotype, not a stock font with effects. Do NOT use Source Han Sans / Noto Sans CJK, Source Han Serif, Microsoft JhengHei, Mincho or any other computer font, and do NOT set the characters as equal-sized boxes with even spacing. The stroke structure itself must be redesigned as described.
Colours: main #2E2A6B, accent #FF6FA5 (only on a few strokes or symbols).
Output ONLY the lettering on a fully transparent background: no backdrop colour, no frame, no paper texture, no shadow, no checkerboard.
Avoid: typos, Simplified Chinese, extra words, gibberish, watermark, signature, border, mockup, photo, busy background.
```

## 07 山海茶屋（指定一款・單張・直排）

- 模型：`gemini`　Seed：`1979684418`　畫布元素：`1797312396164-72xpu7n`

```text
Original custom logotype (wordmark) design, centred with generous margins.
TEXT LOCK: The ONLY main text is 「山海茶屋」 — exactly 4 Traditional Chinese characters (Taiwan standard glyphs): 山, 海, 茶, 屋. Each character appears exactly once, in this order; no extra, missing or wrong characters. Every character must use correct Traditional Chinese strokes — never Simplified Chinese or Japanese shinjitai forms. Set the characters vertically, top to bottom.
Add one small secondary line 「MOUNTAIN SEA TEA HOUSE」 (English, copy it exactly) at about one fifth of the main size, placed under the logotype as part of the lockup. No other text anywhere.
Skeleton: a fluid, expansive, abstractly deformed skeleton — recognisable yet reinvented. Stroke surgery: between neighbouring characters, the last stroke of one character IS the first stroke of the next; adjacent characters share and borrow strokes so the whole word locks together into one compact emblem, with visible connecting strokes between characters (each character must remain readable). Motifs to weave into strokes: 山形、海浪、茶葉 — as minimal flat geometric shapes; every character must stay readable. Pure flat vector look: solid fills, no gradients, no shadows, no 3D, crisp smooth edges.
ANTI-SYSTEM-FONT RULE: this is an original custom logotype, not a stock font with effects. Do NOT use Source Han Sans / Noto Sans CJK, Source Han Serif, Microsoft JhengHei, Mincho or any other computer font, and do NOT set the characters as equal-sized boxes with even spacing. The stroke structure itself must be redesigned as described.
Colours: main #1E3B34, accent #C8963E (only on a few strokes or symbols).
Output ONLY the lettering on a fully transparent background: no backdrop colour, no frame, no paper texture, no shadow, no checkerboard.
Avoid: typos, Simplified Chinese, extra words, gibberish, watermark, signature, border, mockup, photo, busy background.
```

## 08 夏日橘子綠茶氣泡飲（指定一款・單張）

- 模型：`seedream-v5.5`　Seed：`1096294171`　畫布元素：`1797312448594-d2vtyt5`

```text
原創創意字體設計 LOGO（標準字），畫面置中、四周保留充足留白。唯一的主文字是「夏日橘子 綠茶氣泡飲」（共 9 個字，依序為：夏、日、橘、子、綠、茶、氣、泡、飲；一字不多一字不少，每個字只出現一次）。所有中文字必須是筆畫正確的台灣繁體中文字形，不得出現簡體字、日本新字體、錯字或缺筆。特別注意：「綠」必須寫成台灣繁體「綠」，不可寫成日文「緑」或簡體「绿」；「氣」必須寫成台灣繁體「氣」，不可寫成日文「気」或簡體「气」；「飲」必須寫成台灣繁體「飲」，不可寫成簡體「饮」。分 2 行緊密排列：第 1 行「夏日橘子」4 字，第 2 行「綠茶氣泡飲」5 字。
搭配一行小字副標「CITRUS GREEN TEA SODA」（英文，拼寫完全照寫），字級約主文字的五分之一，放在主文字下方，與主字標一起排版。除此之外不要出現任何其他文字。
字体设计富有动感与活力，笔画线条流畅、舒展且具有艺术感，将字体进行抽象变形，相邻字的笔划可以连笔和共用。夸张的笔画弧度，字体造型充满动感且棱角分明，融合尖锐边缘与流畅曲线，营造出大胆、视觉冲击力强的装饰性字体效果，笔画转角圆角处理，部分笔画延伸。筆畫改造重點：誇張的筆畫弧度，融合尖銳邊緣與流暢曲線，筆畫轉角局部圓角、部分筆畫延伸；相鄰字可以連筆共用；部分筆畫自然融入主題幾何符號（例如四角星、意象圖形）。意象符號使用「橘瓣、氣泡、茶葉」，以極簡扁平幾何形自然長進筆畫，替換後每個字仍清楚可讀。純平面扁平化向量風格，平塗色塊，無漸層、無陰影、無立體效果，邊緣平滑銳利。
這是原創標準字設計，不能只是現成電腦字體加特效：禁止直接使用思源黑體、思源宋體、微軟正黑體、明朝體等電腦現成字體，禁止等大方塊、等距排列的電腦排字感；必須有具體的筆畫結構改造。
配色：主色 #1F4D3A，點綴色 #FF7A1A（只用在少數筆畫或符號）。
只有字標本身，透明背景：不畫任何底色、方框、紙紋、陰影或棋盤格。
排除：錯字、簡體字、多餘文字、亂碼、浮水印、簽名、邊框、樣機、實物照片、雜亂背景。
```

## 09 さくら書房

- 模型：`gpt-image-2.6-flare`　Seed：`1664484964`　畫布元素：`1797312489133-80gr3kv`

```text
原創創意字體設計 LOGO（標準字），畫面置中、四周保留充足留白。唯一的主文字是「さくら書房」（共 5 個字，依序為：さ、く、ら、書、房；一字不多一字不少，每個字只出現一次）。這是日文：漢字使用日本常用漢字（新字體）的正確字形，假名必須正確，不得出現中文簡體字或錯字。文字橫排。
搭配一行小字副標「SAKURA BOOKS」（英文，拼寫完全照寫），字級約主文字的五分之一，放在主文字下方，與主字標一起排版。除此之外不要出現任何其他文字。
字體骨架：高對比的明朝／宋體骨架，橫畫極細、豎畫極粗。筆畫改造：把橫畫末端的三角形襯線全部改成小圓點，撇畫末端捲成水滴形，字距緊湊，優雅又有現代感。純平面扁平化向量風格，平塗色塊，無漸層、無陰影、無立體效果，邊緣平滑銳利。
這是原創標準字設計，不能只是現成電腦字體加特效：禁止直接使用思源黑體、思源宋體、微軟正黑體、明朝體等電腦現成字體，禁止等大方塊、等距排列的電腦排字感；必須有具體的筆畫結構改造。
配色：主色 #3A2E2A，點綴色 #E46A8A（只用在少數筆畫或符號）。
只有字標本身，透明背景：不畫任何底色、方框、紙紋、陰影或棋盤格。
排除：錯字、簡體字、多餘文字、亂碼、浮水印、簽名、邊框、樣機、實物照片、雜亂背景。
```

## 10 NIGHT MARKET

- 模型：`seedream-v5.5`　Seed：`1003758971`　畫布元素：`1797312544101-z4ylzye`

```text
原創創意字體設計 LOGO（標準字），畫面置中、四周保留充足留白。唯一的主文字是英文「NIGHT MARKET」（共 11 個字母：N I G H T M A R K E T），拼字必須完全正確，不可多字母、少字母或換字母。文字橫排。
畫面中除了主文字之外，不要出現任何其他文字。
字體骨架：等寬單線燈管骨架，轉角圓順。筆畫改造：每一筆都是一根連續的燈管，燈管之間保留斷點，像真的霓虹招牌。材質光影：燈管發出明亮的色光，外圍有柔和光暈，光暈只在字的周圍，不擴散到整個畫面。
這是原創標準字設計，不能只是現成電腦字體加特效：禁止直接使用思源黑體、思源宋體、微軟正黑體、明朝體等電腦現成字體，禁止等大方塊、等距排列的電腦排字感；必須有具體的筆畫結構改造。
配色：主色 #FF3DA5，點綴色 #3DE3FF（只用在少數筆畫或符號）。
Background: Strictly isolated on a solid, uniform, 100% pure black background（純黑底，無紋理、無光暈擴散）。
排除：錯字、簡體字、多餘文字、亂碼、浮水印、簽名、邊框、樣機、實物照片、雜亂背景。
```

## 11 山海茶屋 2×2 提案板

- 模型：`gemini`　Seed：`702551280`　畫布元素：`1797313710458-h1q9whv`

```text
Original logotype proposal sheet: a 2×2 grid of four design directions for the SAME text. Generous empty space between cells, no divider lines, no numbers, no captions — each cell holds exactly one centred logotype.
TEXT LOCK: The ONLY main text is 「山海茶屋」 — exactly 4 Traditional Chinese characters (Taiwan standard glyphs): 山, 海, 茶, 屋. Each character appears exactly once, in this order; no extra, missing or wrong characters. Every character must use correct Traditional Chinese strokes — never Simplified Chinese or Japanese shinjitai forms. Set the text on a single horizontal line.
No other text anywhere in the image.
[Top-left — 共享借代連體] Skeleton: a fluid, expansive, abstractly deformed skeleton — recognisable yet reinvented. Stroke surgery: between neighbouring characters, the last stroke of one character IS the first stroke of the next; adjacent characters share and borrow strokes so the whole word locks together into one compact emblem, with visible connecting strokes between characters (each character must remain readable). Motifs to weave into strokes: 波浪、茶葉、山巒 — as minimal flat geometric shapes; every character must stay readable. Pure flat vector look: solid fills, no gradients, no shadows, no 3D, crisp smooth edges.
[Top-right — 書法飛白・拙趣] Skeleton: a rustic, characterful hand-brushed skeleton with Eastern mood (not a Song typeface, not standard calligraphy). Stroke surgery: dry-brush flying-white and frayed strokes, distinctive stroke shapes with irregular, naturally worn edges, slightly staggered characters — clumsy charm with craft. Pure flat vector look: solid fills, no gradients, no shadows, no 3D, crisp smooth edges.
[Bottom-left — 明朝重構] Skeleton: a high-contrast Mincho/Song skeleton with hairline horizontals and heavy verticals. Stroke surgery: all triangular serifs at horizontal ends become small round dots, left-falling strokes end in teardrop curls, tight spacing, elegant yet modern. Pure flat vector look: solid fills, no gradients, no shadows, no 3D, crisp smooth edges.
[Bottom-right — 新中式印章] Skeleton: a square structure with seal-script flavour and even stroke weight. Stroke surgery: turns become square folds, curves are straightened, each character fills its square cell; a small vermilion square seal sits at the lower right, modern with an Eastern feel. Pure flat vector look: solid fills, no gradients, no shadows, no 3D, crisp smooth edges.
ANTI-SYSTEM-FONT RULE: this is an original custom logotype, not a stock font with effects. Do NOT use Source Han Sans / Noto Sans CJK, Source Han Serif, Microsoft JhengHei, Mincho or any other computer font, and do NOT set the characters as equal-sized boxes with even spacing. The stroke structure itself must be redesigned as described.
Colours: main #2C3E50, accent #A0522D (only on a few strokes or symbols).
Output ONLY the lettering on a fully transparent background: no backdrop colour, no frame, no paper texture, no shadow, no checkerboard.
Avoid: typos, Simplified Chinese, extra words, gibberish, watermark, signature, border, mockup, photo, busy background.
```

## 12 山海茶屋（提案板延伸）

- 模型：`gemini`　Seed：`604583952`　畫布元素：`1797313739326-936l2ao`

```text
Original custom logotype (wordmark) design, centred with generous margins.
TEXT LOCK: The ONLY main text is 「山海茶屋」 — exactly 4 Traditional Chinese characters (Taiwan standard glyphs): 山, 海, 茶, 屋. Each character appears exactly once, in this order; no extra, missing or wrong characters. Every character must use correct Traditional Chinese strokes — never Simplified Chinese or Japanese shinjitai forms. Set the text on a single horizontal line.
No other text anywhere in the image.
Skeleton: a rustic, characterful hand-brushed skeleton with Eastern mood (not a Song typeface, not standard calligraphy). Stroke surgery: dry-brush flying-white and frayed strokes, distinctive stroke shapes with irregular, naturally worn edges, slightly staggered characters — clumsy charm with craft. Pure flat vector look: solid fills, no gradients, no shadows, no 3D, crisp smooth edges.
ANTI-SYSTEM-FONT RULE: this is an original custom logotype, not a stock font with effects. Do NOT use Source Han Sans / Noto Sans CJK, Source Han Serif, Microsoft JhengHei, Mincho or any other computer font, and do NOT set the characters as equal-sized boxes with even spacing. The stroke structure itself must be redesigned as described.
Colours: main #2C3E50, accent #A0522D (only on a few strokes or symbols).
Output ONLY the lettering on a fully transparent background: no backdrop colour, no frame, no paper texture, no shadow, no checkerboard.
Avoid: typos, Simplified Chinese, extra words, gibberish, watermark, signature, border, mockup, photo, busy background.
```

## 13 山海茶屋 2×2 提案板

- 模型：`gemini`　Seed：`649573745`　畫布元素：`1797323449679-v4ky6bl`

```text
Original logotype proposal sheet: a 2×2 grid of four design directions for the SAME text. Generous empty space between cells, no divider lines, no numbers, no captions — each cell holds exactly one centred logotype.
TEXT LOCK: The ONLY main text is 「山海茶屋」 — exactly 4 Traditional Chinese characters (Taiwan standard glyphs): 山, 海, 茶, 屋. Each character appears exactly once, in this order; no extra, missing or wrong characters. Every character must use correct Traditional Chinese strokes — never Simplified Chinese or Japanese shinjitai forms. Set the text on a single horizontal line.
No other text anywhere in the image.
[Top-left — 柔曲×銳直・動態傾斜] Skeleton: a horizontally stretched skeleton with a slight dynamic slant. Stroke surgery: strokes blend graceful curves with crisp straight lines — curves float and extend, straights stand tall and clean; strokes echo each other across characters with visual flow; refined weight contrast (steady main strokes, light hairline secondary strokes), smooth edges. Pure flat vector look: solid fills, no gradients, no shadows, no 3D, crisp smooth edges.
[Top-right — 意象筆畫替換] Skeleton: a thin geometric monoline skeleton with even stroke width. Stroke surgery: replace 2–3 suitable components with motif shapes — e.g. a box radical becomes a solid round motif, dots become small motif circles, a grass radical becomes leaf shapes; every character stays clearly legible and the remaining strokes stay clean and geometric. Motifs to weave into strokes: 海浪、茶葉、山峰 — as minimal flat geometric shapes; every character must stay readable. Pure flat vector look: solid fills, no gradients, no shadows, no 3D, crisp smooth edges.
[Bottom-left — 極細高瘦・斷筆連筆] Skeleton: a tall, slender skeleton with open inner counters and a high centre of gravity. Stroke surgery: hair-thin, even, mostly straight strokes; vertically stretched forms with generous white space; some strokes deliberately broken, some joined; airy, light, elegant and intellectual. Pure flat vector look: solid fills, no gradients, no shadows, no 3D, crisp smooth edges.
[Bottom-right — 行草毛筆] Skeleton: a running-cursive brush calligraphy skeleton with varied character sizes. Stroke surgery: reverse-tip entries, alternating centre and side brush, heavy starts and sharp tapered ends, natural ligatures between strokes, dry-brush flying-white texture only inside the strokes. Pure flat vector look: solid fills, no gradients, no shadows, no 3D, crisp smooth edges.
ANTI-SYSTEM-FONT RULE: this is an original custom logotype, not a stock font with effects. Do NOT use Source Han Sans / Noto Sans CJK, Source Han Serif, Microsoft JhengHei, Mincho or any other computer font, and do NOT set the characters as equal-sized boxes with even spacing. The stroke structure itself must be redesigned as described.
Colours: main #2C4A3A, accent #D4A373 (only on a few strokes or symbols).
Output ONLY the lettering on a fully transparent background: no backdrop colour, no frame, no paper texture, no shadow, no checkerboard.
Avoid: typos, Simplified Chinese, extra words, gibberish, watermark, signature, border, mockup, photo, busy background.
```

## 14 山海茶屋（提案板延伸）

- 模型：`gemini`　Seed：`1119071062`　畫布元素：`1797323482302-enw7s0c`

```text
Original custom logotype (wordmark) design, centred with generous margins.
TEXT LOCK: The ONLY main text is 「山海茶屋」 — exactly 4 Traditional Chinese characters (Taiwan standard glyphs): 山, 海, 茶, 屋. Each character appears exactly once, in this order; no extra, missing or wrong characters. Every character must use correct Traditional Chinese strokes — never Simplified Chinese or Japanese shinjitai forms. Set the text on a single horizontal line.
No other text anywhere in the image.
Skeleton: a horizontally stretched skeleton with a slight dynamic slant. Stroke surgery: strokes blend graceful curves with crisp straight lines — curves float and extend, straights stand tall and clean; strokes echo each other across characters with visual flow; refined weight contrast (steady main strokes, light hairline secondary strokes), smooth edges. Pure flat vector look: solid fills, no gradients, no shadows, no 3D, crisp smooth edges.
ANTI-SYSTEM-FONT RULE: this is an original custom logotype, not a stock font with effects. Do NOT use Source Han Sans / Noto Sans CJK, Source Han Serif, Microsoft JhengHei, Mincho or any other computer font, and do NOT set the characters as equal-sized boxes with even spacing. The stroke structure itself must be redesigned as described.
Colours: main #2C4A3A, accent #D4A373 (only on a few strokes or symbols).
Output ONLY the lettering on a fully transparent background: no backdrop colour, no frame, no paper texture, no shadow, no checkerboard.
Avoid: typos, Simplified Chinese, extra words, gibberish, watermark, signature, border, mockup, photo, busy background.
```

## 15 山海茶屋（直排）

- 模型：`gemini`　Seed：`175831212`　畫布元素：`1797324208268-m24p3ev`

```text
Original custom logotype (wordmark) design, centred with generous margins.
TEXT LOCK: The ONLY main text is 「山海茶屋」 — exactly 4 Traditional Chinese characters (Taiwan standard glyphs): 山, 海, 茶, 屋. Each character appears exactly once, in this order; no extra, missing or wrong characters. Every character must use correct Traditional Chinese strokes — never Simplified Chinese or Japanese shinjitai forms. Set the characters vertically, top to bottom.
No other text anywhere in the image.
Skeleton: a square structure with seal-script flavour and even stroke weight. Stroke surgery: turns become square folds, curves are straightened, each character fills its square cell; a small vermilion square seal sits at the lower right, modern with an Eastern feel. Pure flat vector look: solid fills, no gradients, no shadows, no 3D, crisp smooth edges.
ANTI-SYSTEM-FONT RULE: this is an original custom logotype, not a stock font with effects. Do NOT use Source Han Sans / Noto Sans CJK, Source Han Serif, Microsoft JhengHei, Mincho or any other computer font, and do NOT set the characters as equal-sized boxes with even spacing. The stroke structure itself must be redesigned as described.
Colours: main #2C3E50, accent #A0522D (only on a few strokes or symbols).
Output ONLY the lettering on a fully transparent background: no backdrop colour, no frame, no paper texture, no shadow, no checkerboard.
Avoid: typos, Simplified Chinese, extra words, gibberish, watermark, signature, border, mockup, photo, busy background.
```

## 16 山海茶屋（「指定一款」重做比對）

- 模型：`gemini`　Seed：`1565367189`　畫布元素：`1797329689411-ey5ft6f`

```text
Original custom logotype (wordmark) design, centred with generous margins.
TEXT LOCK: The ONLY main text is 「山海茶屋」 — exactly 4 Traditional Chinese characters (Taiwan standard glyphs): 山, 海, 茶, 屋. Each character appears exactly once, in this order; no extra, missing or wrong characters. Every character must use correct Traditional Chinese strokes — never Simplified Chinese or Japanese shinjitai forms. Set the characters vertically, top to bottom.
Add one small secondary line 「MOUNTAIN SEA TEA HOUSE」 (English, copy it exactly) at about one fifth of the main size, placed under the logotype as part of the lockup. No other text anywhere.
Skeleton: a fluid, expansive, abstractly deformed skeleton — recognisable yet reinvented. Stroke surgery: between neighbouring characters, the last stroke of one character IS the first stroke of the next; adjacent characters share and borrow strokes so the whole word locks together into one compact emblem, with visible connecting strokes between characters (each character must remain readable). Motifs to weave into strokes: 山形、海浪、茶葉 — as minimal flat geometric shapes; every character must stay readable. Pure flat vector look: solid fills, no gradients, no shadows, no 3D, crisp smooth edges.
ANTI-SYSTEM-FONT RULE: this is an original custom logotype, not a stock font with effects. Do NOT use Source Han Sans / Noto Sans CJK, Source Han Serif, Microsoft JhengHei, Mincho or any other computer font, and do NOT set the characters as equal-sized boxes with even spacing. The stroke structure itself must be redesigned as described.
Colours: main #1E3B34, accent #C8963E (only on a few strokes or symbols).
Output ONLY the lettering on a fully transparent background: no backdrop colour, no frame, no paper texture, no shadow, no checkerboard.
Avoid: typos, Simplified Chinese, extra words, gibberish, watermark, signature, border, mockup, photo, busy background.
```
