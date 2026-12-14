// 標準字設計：六層提示詞編譯器（純函式）
//
// 六層：1 文案鎖 → 2 骨架 → 3 筆畫改造＋Anti-System-Font → 4 材質光影 → 5 排版與副標 → 6 背景與負向
// 依模型族群組裝：
//   Seedream／Qwen／GPT → 整段中文（DNA 卡直接帶讚過的原句）
//   Nano Banana 3／Gemini／FLUX → 英文結構描述＋逐字拆列

import { glyphLockEn, glyphLockZh, glyphList, splitLines, LANG_LABEL, type TypographyLang } from './glyphLock';
import { TYPOGRAPHY_STYLES, DEFAULT_BOARD_FILL, type TypographyBackground, type TypographyModelFamily, type TypographyStyle } from './styles';
import { DNA_CARDS } from './dnaCards';

export type TypographyMode = 'single' | 'board2x2';
export type TypographyLayout = 'horizontal' | 'vertical';

export interface TypographyConfig {
    text: string;
    lang: TypographyLang;
    subText: string;
    subLang: TypographyLang;
    styleIds: string[];
    mode: TypographyMode;
    background: TypographyBackground;
    layout: TypographyLayout;
    motifs: string;
    mainColor: string;
    accentColor: string;
}

export const TYPOGRAPHY_DEFAULT_CONFIG: TypographyConfig = {
    text: '',
    lang: 'zh-Hant',
    subText: '',
    subLang: 'en',
    styleIds: ['dna-shared-ligature'],
    mode: 'single',
    background: 'transparent',
    layout: 'horizontal',
    motifs: '',
    mainColor: '',
    accentColor: '',
};

/** DNA 卡在前、通用卡在後 */
export const ALL_TYPOGRAPHY_STYLES: TypographyStyle[] = [...DNA_CARDS, ...TYPOGRAPHY_STYLES];
const STYLE_BY_ID = new Map(ALL_TYPOGRAPHY_STYLES.map(s => [s.id, s]));
export const getTypographyStyle = (id: string) => STYLE_BY_ID.get(id);
/** 風格庫（延遲載入）把自己的卡片註冊進來，編譯器才找得到 lib:xxx */
export function registerTypographyStyles(styles: TypographyStyle[]) {
    for (const s of styles) STYLE_BY_ID.set(s.id, s);
}

export function modelFamily(model: string): TypographyModelFamily {
    if (model === 'nano-banana-3') return 'nb3';
    if (model.startsWith('seedream')) return 'seedream';
    if (model.startsWith('qwen')) return 'qwen';
    if (model.startsWith('gpt')) return 'gpt';
    if (model.startsWith('flux')) return 'flux';
    return 'gemini';
}

const usesChinesePrompt = (f: TypographyModelFamily) => f === 'seedream' || f === 'qwen' || f === 'gpt';

// ── 背景：這些句子同時是 App 放圖後處理的辨識依據，不要改字 ──
/** 不支援原生透明時，先畫在純色底上，放進畫布後做亮度反混合 */
export const LUMA_PLATE_ZH = { black: '背景為完全均勻的純黑色平塗底（#000000）', white: '背景為完全均勻的純白色平塗底（#FFFFFF）' };
export const LUMA_PLATE_EN = { black: 'a perfectly uniform flat pure black (#000000) backdrop', white: 'a perfectly uniform flat pure white (#FFFFFF) backdrop' };
/** 保留不透明底板：沿用既有的純色底辨識字串（App 會清掉紙紋髒污） */
const SOLID_PLATE = {
    white: 'Background: Strictly isolated on a solid, uniform, 100% pure white background',
    black: 'Background: Strictly isolated on a solid, uniform, 100% pure black background',
};

/** 透明模式下，不支援原生透明的模型要用哪種底：主色偏亮用黑底、偏暗用白底，沒指定看風格卡 */
export function pickLumaPlate(cfg: TypographyConfig, styles: TypographyStyle[]): 'black' | 'white' {
    const lum = hexLuminance(cfg.mainColor);
    if (lum !== null) return lum > 0.55 ? 'black' : 'white';
    const blacks = styles.filter(s => s.plate === 'black').length;
    return blacks * 2 >= styles.length ? 'black' : 'white';
}

function hexLuminance(hex: string): number | null {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
    if (!m) return null;
    const n = parseInt(m[1], 16);
    const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

export function resolveStyles(cfg: TypographyConfig): TypographyStyle[] {
    const picked = cfg.styleIds.map(getTypographyStyle).filter((s): s is TypographyStyle => !!s);
    if (cfg.mode === 'single') return picked.slice(0, 1).length ? picked.slice(0, 1) : [DNA_CARDS[0]];
    const out = picked.slice(0, 4);
    for (const id of [...DNA_CARDS.map(d => d.id), ...DEFAULT_BOARD_FILL]) {
        if (out.length >= 4) break;
        const s = getTypographyStyle(id);
        if (s && !out.includes(s) && s.langs.includes(cfg.lang)) out.push(s);
    }
    return out;
}

/** 這組設定在選定模型上的提醒（例：共享借代只有 NB3 做得到） */
export function modelWarnings(cfg: TypographyConfig, model: string): string[] {
    const fam = modelFamily(model);
    const out: string[] = [];
    for (const s of resolveStyles(cfg)) {
        if (s.bestModels && fam !== 'gemini' && !s.bestModels.includes(fam)) {
            out.push(`「${s.name}」建議用 ${s.bestModels.map(b => ({ nb3: 'Nano Banana 3', seedream: 'Seedream', qwen: 'Qwen', gpt: 'GPT Image', flux: 'FLUX', gemini: 'Gemini' })[b]).join('／')}`);
        }
        if (!s.langs.includes(cfg.lang)) out.push(`「${s.name}」較適合中日文`);
    }
    if (cfg.lang === 'zh-Hant' && fam !== 'nb3' && /[綠氣讀團廣鐵圖樂戀櫻濱澤龍黑發單戰對歲實當點燈經驛舊藥價賣從傳圓壓齒鹽劍變戲觀歡齊錢豐邊鄉醫藝譯獨營榮縣處檢險驗續澀爭蟲與歷曆溫輕遲]/.test(cfg.text)) {
        out.push('文案含易錯繁體字，Seedream／Qwen 實測常畫成日文字形，NB3 最穩');
    }
    return Array.from(new Set(out));
}

export function aspectForTypography(cfg: TypographyConfig): string {
    if (cfg.mode === 'board2x2') return '1:1';
    if (cfg.layout === 'vertical') return '3:4';
    return splitLines(cfg.text).length > 1 ? '4:3' : '16:9';
}

// ───────────────────────── 中文組裝 ─────────────────────────

function lineSpecZh(cfg: TypographyConfig): string {
    const lines = splitLines(cfg.text);
    if (cfg.layout === 'vertical') return '文字直排（由上而下）。';
    if (lines.length < 2) return '文字橫排。';
    return `分 ${lines.length} 行緊密排列：${lines.map((l, i) => `第 ${i + 1} 行「${l}」${glyphList(l, cfg.lang).length} ${cfg.lang === 'en' ? '個字母' : '字'}`).join('，')}。`;
}

function subtitleZh(cfg: TypographyConfig): string {
    const t = cfg.subText.trim();
    if (!t) return '畫面中除了主文字之外，不要出現任何其他文字。';
    return `搭配一行小字副標「${t}」（${LANG_LABEL[cfg.subLang]}，拼寫完全照寫），字級約主文字的五分之一，放在主文字下方，與主字標一起排版。除此之外不要出現任何其他文字。`;
}

function styleBlockZh(s: TypographyStyle, cfg: TypographyConfig): string {
    const parts = [s.seedZh || `字體骨架：${s.skeleton.zh}。筆畫改造：${s.strokeMods.zh}。`];
    if (s.seedZh && s.strokeMods.zh) parts.push(`筆畫改造重點：${s.strokeMods.zh}。`);
    if (s.usesMotif && cfg.motifs.trim()) parts.push(`意象符號使用「${cfg.motifs.trim()}」，以極簡扁平幾何形自然長進筆畫，替換後每個字仍清楚可讀。`);
    parts.push(s.effects ? `材質光影：${s.effects.zh}。` : '純平面扁平化向量風格，平塗色塊，無漸層、無陰影、無立體效果，邊緣平滑銳利。');
    return parts.join('');
}

const ANTI_SYSTEM_FONT_ZH = '這是原創標準字設計，不能只是現成電腦字體加特效：禁止直接使用思源黑體、思源宋體、微軟正黑體、明朝體等電腦現成字體，禁止等大方塊、等距排列的電腦排字感；必須有具體的筆畫結構改造。';

function colorZh(cfg: TypographyConfig): string {
    const main = cfg.mainColor.trim(), acc = cfg.accentColor.trim();
    if (!main && !acc) return cfg.background === 'transparent' ? '配色由設計決定，但字標在白色與深色背景上都要清楚。' : '';
    return `配色：主色 ${main || '自選'}${acc ? `，點綴色 ${acc}（只用在少數筆畫或符號）` : ''}。`;
}

function backgroundZh(cfg: TypographyConfig, nativeAlpha: boolean, plate: 'black' | 'white'): string {
    if (cfg.background === 'white') return `${SOLID_PLATE.white}（純白底，無紋理、無陰影）。`;
    if (cfg.background === 'black') return `${SOLID_PLATE.black}（純黑底，無紋理、無光暈擴散）。`;
    if (nativeAlpha) return '只有字標本身，透明背景：不畫任何底色、方框、紙紋、陰影或棋盤格。';
    return `只有字標本身，${LUMA_PLATE_ZH[plate]}，沒有任何紋理、漸層、雜點、邊框或陰影，字標與背景之間界線乾淨。`;
}

const NEGATIVE_ZH = '排除：錯字、簡體字、多餘文字、亂碼、浮水印、簽名、邊框、樣機、實物照片、雜亂背景。';

function compileZh(cfg: TypographyConfig, styles: TypographyStyle[], nativeAlpha: boolean): string {
    const plate = pickLumaPlate(cfg, styles);
    const textLock = glyphLockZh(cfg.text.replace(/\n+/g, ' '), cfg.lang) + lineSpecZh(cfg);
    const head = cfg.mode === 'board2x2'
        ? `原創標準字提案板：2×2 四格，四個方案都是同一組文案的不同設計方向。四格之間保留大量留白，沒有分隔線、格號、標題或說明文字，每格只有一個置中的字標。${textLock}`
        : `原創創意字體設計 LOGO（標準字），畫面置中、四周保留充足留白。${textLock}`;
    const body = cfg.mode === 'board2x2'
        ? styles.map((s, i) => `【${['左上', '右上', '左下', '右下'][i]}】${s.name}：${styleBlockZh(s, cfg)}`).join('\n')
        : styleBlockZh(styles[0], cfg);
    return [
        head,
        subtitleZh(cfg),
        body,
        ANTI_SYSTEM_FONT_ZH,
        colorZh(cfg),
        backgroundZh(cfg, nativeAlpha, plate),
        NEGATIVE_ZH,
    ].filter(Boolean).join('\n');
}

// ───────────────────────── 英文組裝 ─────────────────────────

function lineSpecEn(cfg: TypographyConfig): string {
    const lines = splitLines(cfg.text);
    if (cfg.layout === 'vertical') return 'Set the characters vertically, top to bottom.';
    if (lines.length < 2) return 'Set the text on a single horizontal line.';
    return `Set it in ${lines.length} tightly stacked lines: ${lines.map((l, i) => `line ${i + 1} = 「${l}」 (${glyphList(l, cfg.lang).length} ${cfg.lang === 'en' ? 'letters' : 'characters'})`).join('; ')}.`;
}

function subtitleEn(cfg: TypographyConfig): string {
    const t = cfg.subText.trim();
    if (!t) return 'No other text anywhere in the image.';
    return `Add one small secondary line 「${t}」 (${cfg.subLang === 'en' ? 'English' : cfg.subLang === 'ja' ? 'Japanese' : 'Traditional Chinese'}, copy it exactly) at about one fifth of the main size, placed under the logotype as part of the lockup. No other text anywhere.`;
}

function styleBlockEn(s: TypographyStyle, cfg: TypographyConfig): string {
    const parts = [`Skeleton: ${s.skeleton.en}.`];
    if (s.strokeMods.en) parts.push(`Stroke surgery: ${s.strokeMods.en}.`);
    if (s.usesMotif && cfg.motifs.trim()) parts.push(`Motifs to weave into strokes: ${cfg.motifs.trim()} — as minimal flat geometric shapes; every character must stay readable.`);
    parts.push(s.effects ? `Material & light: ${s.effects.en}.` : 'Pure flat vector look: solid fills, no gradients, no shadows, no 3D, crisp smooth edges.');
    return parts.join(' ');
}

const ANTI_SYSTEM_FONT_EN = 'ANTI-SYSTEM-FONT RULE: this is an original custom logotype, not a stock font with effects. Do NOT use Source Han Sans / Noto Sans CJK, Source Han Serif, Microsoft JhengHei, Mincho or any other computer font, and do NOT set the characters as equal-sized boxes with even spacing. The stroke structure itself must be redesigned as described.';

function colorEn(cfg: TypographyConfig): string {
    const main = cfg.mainColor.trim(), acc = cfg.accentColor.trim();
    if (!main && !acc) return cfg.background === 'transparent' ? 'Colours: designer’s choice, but the logotype must read clearly on both white and dark backgrounds.' : '';
    return `Colours: main ${main || 'designer’s choice'}${acc ? `, accent ${acc} (only on a few strokes or symbols)` : ''}.`;
}

function backgroundEn(cfg: TypographyConfig, nativeAlpha: boolean, plate: 'black' | 'white'): string {
    if (cfg.background === 'white') return `${SOLID_PLATE.white}, no texture, no shadow.`;
    if (cfg.background === 'black') return `${SOLID_PLATE.black}, no texture, no glow spill.`;
    if (nativeAlpha) return 'Output ONLY the lettering on a fully transparent background: no backdrop colour, no frame, no paper texture, no shadow, no checkerboard.';
    return `Output ONLY the lettering on ${LUMA_PLATE_EN[plate]} with no texture, gradient, noise, frame or shadow, and a clean edge between lettering and background.`;
}

function compileEn(cfg: TypographyConfig, styles: TypographyStyle[], nativeAlpha: boolean): string {
    const plate = pickLumaPlate(cfg, styles);
    const head = cfg.mode === 'board2x2'
        ? 'Original logotype proposal sheet: a 2×2 grid of four design directions for the SAME text. Generous empty space between cells, no divider lines, no numbers, no captions — each cell holds exactly one centred logotype.'
        : 'Original custom logotype (wordmark) design, centred with generous margins.';
    const body = cfg.mode === 'board2x2'
        ? styles.map((s, i) => `[${['Top-left', 'Top-right', 'Bottom-left', 'Bottom-right'][i]} — ${s.name}] ${styleBlockEn(s, cfg)}`).join('\n')
        : styleBlockEn(styles[0], cfg);
    return [
        head,
        `TEXT LOCK: ${glyphLockEn(cfg.text.replace(/\n+/g, ' '), cfg.lang)} ${lineSpecEn(cfg)}`,
        subtitleEn(cfg),
        body,
        ANTI_SYSTEM_FONT_EN,
        colorEn(cfg),
        backgroundEn(cfg, nativeAlpha, plate),
        'Avoid: typos, Simplified Chinese, extra words, gibberish, watermark, signature, border, mockup, photo, busy background.',
    ].filter(Boolean).join('\n');
}

/**
 * 編譯最終提示詞。
 * @param nativeAlpha 模型能直接輸出透明 PNG（NB3、Seedream 5.5、GPT 2.5／2.6）
 */
export function compileTypographyPrompt(cfg: TypographyConfig, model: string, nativeAlpha: boolean): string {
    const styles = resolveStyles(cfg);
    const fam = modelFamily(model);
    return usesChinesePrompt(fam) ? compileZh(cfg, styles, nativeAlpha) : compileEn(cfg, styles, nativeAlpha);
}
