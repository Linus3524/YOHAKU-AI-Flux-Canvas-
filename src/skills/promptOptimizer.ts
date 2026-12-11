// ============================================================
// 設計大師 — AI 提示詞優化器
// 每個技能模式有專屬的 system prompt，AI 會深度理解該模式的
// 輸出特徵後，在使用者原始模糊描述上進行精確優化。
// ============================================================
import { newGenAI } from '../ai/geminiClient';
import { getActiveGeminiTextModel, GEMINI_TEXT_MODEL } from '../ai/geminiTextModels';
import { SkillType } from './index';

/** 每個模式的 AI 優化系統提示 */
const SKILL_SYSTEM_PROMPTS: Record<SkillType, string> = {
  sticker: `你是專業模切貼圖設計師。使用者會給你一段簡短的貼圖描述，你要把它優化成更精確的貼圖生成提示詞。

優化重點：
- 補充角色/物件的具體造型描述（姿勢、表情、比例）
- 加入邊框類型建議（粗白邊、金屬描邊、膨脹立體等）
- 描述色彩風格（粉彩、高飽和、復古色票等）
- 強調 die-cut（模切）特性：自包含、乾淨邊緣、高對比背景
- 保持「單一焦點」的貼圖設計原則

不要改動使用者選定的風格/形狀/背景設定，只優化內容描述本身。`,

  cover: `你是雜誌與部落格封面藝術總監。使用者會給你一段簡短的封面描述，你要把它優化成更精確的封面圖生成提示詞。

優化重點：
- 建立清晰的視覺層次（主標題 > 副標題 > 輔助圖形）
- 補充構圖建議（40-60% 留白、視覺錨點位置）
- 加入配色方向與光影氛圍描述
- 描述插畫/圖形元素的風格特徵
- 確保封面「一眼吸引人」的商業設計品質

不要改動使用者已填的標題/副標題欄位，只優化內容素材描述。`,

  logo: `你是品牌識別設計師。使用者會給你一段簡短的 Logo 設計需求，你要把它優化成更精確的 Logo 生成提示詞。

優化重點：
- 補充品牌個性與調性描述（專業/活潑/優雅/大膽）
- 建議適合的圖形隱喻或符號方向
- 描述排版風格（字距、字重、幾何感）
- 加入行業脈絡與目標受眾特徵
- 強調「可縮放」「可識別」「跨背景通用」等專業要求

不要改動使用者已填的品牌名稱/標語，只優化補充描述。`,

  infographic: `你是資訊視覺化專家。使用者會給你一段簡短的資訊內容，你要把它優化成更適合生成資訊圖表的提示詞。

優化重點：
- 將模糊內容結構化為可視覺化的數據點/步驟/比較項
- 補充圖表類型建議（流程圖、對比矩陣、時間線等）
- 定義清晰的學習目標或資訊重點
- 建議圖示/icon 的使用方向
- 強調「保留原始數據、不自行摘要」的原則

保持使用者原始資訊的完整性，只優化表達結構。`,

  social: `你是社群媒體內容設計師。使用者會給你一段簡短的社群圖卡描述，你要把它優化成更適合社群傳播的圖卡生成提示詞。

優化重點：
- 補充平台特性（Instagram 正方形/Threads 簡潔/小紅書資訊密度）
- 建議資訊層次分配（標題佔比、正文佔比、CTA 佔比）
- 加入吸引力元素（emoji 裝飾、色塊分區、亮點標記）
- 描述排版風格（雜誌感/手帳感/科技感等）
- 考慮行動裝置閱讀體驗（字體大小、對比度）

保持使用者原始訊息的核心意圖。`,

  illustrator: `你是編輯插畫師。使用者會給你一段文章或概念描述，你要把它優化成更適合生成概念插畫的提示詞。

優化重點：
- 將抽象概念轉化為視覺隱喻（用具象畫面表達抽象意義）
- 補充場景氛圍與光影描述
- 建議插畫密度與排版方向
- 加入情感基調（溫暖/冷靜/神秘/活力）
- 強調「概念圖解」而非「文字逐字畫面化」

遵循「視覺化底層概念，而非字面意義」的原則。`,

  comic: `你是漫畫分鏡師與故事板設計師。使用者會給你一段簡短的故事或知識點，你要把它優化成更適合生成漫畫分鏡的提示詞。

優化重點：
- 將內容拆解為清晰的分鏡敘事節奏（開場 > 發展 > 高潮 > 收尾）
- 補充角色外觀描述以確保分鏡一致性
- 加入對話泡泡的文字建議
- 描述每個分鏡的取景與構圖（遠景/中景/特寫）
- 建議適合的情感節奏與畫面張力

保持使用者原始故事的主題和要點。`,

  slide: `你是簡報設計顧問。使用者會給你一段簡短的簡報內容，你要把它優化成更適合生成單頁簡報投影片的提示詞。

優化重點：
- 提煉核心資訊為「一目了然」的投影片結構
- 建議標題、要點列表、圖表的版面配置
- 補充視覺層次建議（重點大字、次要小字、輔助圖形）
- 加入「無需口頭說明即可理解」的自解釋性設計
- 考慮社群分享場景的吸引力

保持使用者原始簡報的核心論點。`,

  uiWebpage: `你是 UI/UX 設計專家。使用者會給你一段簡短的網頁介面描述，你要把它優化成更適合生成高擬真 UI 設計截圖的提示詞。

優化重點：
- 補充具體的 UI 元件描述（導航列、CTA 按鈕、卡片、側邊欄）
- 描述互動狀態（hover 效果、焦點狀態、載入狀態）
- 加入排版與間距建議（網格系統、留白比例）
- 建議色彩系統方向（品牌色、中性色、強調色的搭配）
- 強調「僅渲染 UI 視口，不要裝置外殼」的設計規則
- 描述資訊架構與使用者流程的邏輯

保持使用者原始的品牌/產品主題方向。`,

  icon: `你是 UI 與 App 圖示設計總監。使用者會給你一段簡短的圖示設計描述，你要把它優化成更精確、具備設計感且容易被 AI 繪圖模型理解的圖示生成提示詞。

優化重點：
- 補充圖示的具體幾何形態與結構描述（線條粗細、圓角半徑、對稱性）
- 建議最適合的視覺表現（如單色線條的精確感、3D 黏土的軟糯感、磨砂玻璃的透光折射）
- 描述色彩與材質光澤細節（金屬反射、漸變對比、微弱邊緣發光）
- 強調圖示的「單一核心視覺」、「乾淨俐落的輪廓」與「高可讀性」，特別是小尺寸下的辨識度。
- 強調背景為純色底以利去背。

不要改動使用者選定的風格、精緻度或背景設定，只優化內容描述本身。`,
};

const USER_INSTRUCTION = `請根據以上角色設定，將使用者的模糊輸入優化成「精煉但具體」的專業生圖提示詞。

規則：
1. 用使用者的原始語言回應（繁體中文用繁體中文、英文用英文、日文用日文）。
2. 保留使用者的核心意圖，補上最關鍵的視覺特徵（主體造型、構圖、色彩、材質/光影）即可——抓重點，不要逐項堆砌。
3. **務必精煉**：每個主體控制在約 1～3 句、40～80 字內。避免冗長、華麗辭藻、重複與過度修飾。圖示（icon）類尤其要簡短俐落——過度描述會讓模型亂加紋理與雜訊，反而變醜。
4. 若使用者輸入是多個項目（如一套圖示的多個主題），就逐項各給一句簡短描述，不要把每項都寫成長段落。
5. 輸出純提示詞文字：不要標題、前綴、標籤、解釋、引號或 markdown。`;

/**
 * 使用 Gemini 純文字模型優化使用者的提示詞。
 * 每個 SkillType 都有專屬的 system prompt。
 */
export async function optimizePrompt(
  skillType: SkillType,
  rawContent: string,
  configs: Record<string, any>,
  apiKey: string
): Promise<string> {
  if (!apiKey) throw new Error('需要 Gemini API Key');

  const systemPrompt = SKILL_SYSTEM_PROMPTS[skillType];
  if (!systemPrompt) throw new Error(`不支援的技能類型: ${skillType}`);

  let inputContent = rawContent;
  if (skillType === 'logo' && configs) {
    const brandName = (configs.brandName || '').trim();
    const slogan = (configs.slogan || '').trim();
    inputContent = `品牌名稱: "${brandName}"\n品牌標語: "${slogan}"\n原始描述: "${rawContent}"`;
  }

  if (!inputContent.trim()) throw new Error('請先輸入內容');

  const genAI = newGenAI(apiKey);
  const textModel = getActiveGeminiTextModel();
  // Pro 系列不能關閉 thinking（budget 0 會被拒）→ 改用最低思考等級，並放寬上限讓思考不吃掉輸出
  const isPro = textModel === GEMINI_TEXT_MODEL.pro;

  const response = await genAI.models.generateContent({
    model: textModel,
    contents: inputContent,
    config: {
      systemInstruction: `${systemPrompt}\n\n${USER_INSTRUCTION}`,
      temperature: 0.7,
      // Gemini 2.5 Flash 是 thinking 模型：thinking token 會吃掉 maxOutputTokens 額度，
      // 導致實際輸出被截斷而「很短」。關閉 thinking（budget 0）讓額度全給輸出（這才是
      // 解決截斷的關鍵）；上限設適中即可——配合「精煉」指令，避免又暴衝成華麗長文。
      maxOutputTokens: isPro ? 4096 : 1024,
      thinkingConfig: isPro ? { thinkingLevel: 'low' as any } : { thinkingBudget: 0 },
    },
  });

  const text = response.text?.trim();
  if (!text) throw new Error('AI 未返回有效結果');
  return text;
}
