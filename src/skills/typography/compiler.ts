// 標準字設計：造字規則 → 造字自由度 → 文案與排版 → 外觀 → 背景 → 排除。
import { glyphLockEn, glyphLockZh, glyphList, splitLines, LANG_LABEL, type TypographyLang } from './glyphLock';
import { TYPOGRAPHY_STYLES, genericThumbUrl, type SampleVersion, DEFAULT_BOARD_FILL, type TypographyBackground, type TypographyModelFamily, type TypographyStyle } from './styles';
import { techniqueRules } from './techniques';
import { finishTaskEn, finishTaskZh, isDefaultFinish, type TypographyFinish } from './finish';
import { DNA_CARDS, DNA_THUMBS, likedThumbUrl } from './dnaCards';

export type TypographyMode = 'single' | 'board2x2';
export type TypographyLayout = 'horizontal' | 'vertical';

export interface TypographyConfig {
    text: string;
    lang: TypographyLang;
    subText: string;
    subLang: TypographyLang;
    styleIds: string[];
    /** 手選風格的範例版本，以風格編號記住，調整順序不影響選擇。 */
    sampleVersions?: Record<string, SampleVersion>;
    mode: TypographyMode;
    background: TypographyBackground;
    layout: TypographyLayout;
    motifs: string;
    mainColor: string;
    accentColor: string;
    /** 「幫我提案」用：用途（USAGE_PRESETS 的 id）與一句話描述 */
    usage: string;
    brief: string;
    /** 微調補充（粗一點、細一點…），會附在提示詞後面 */
    note: string;
    /** 有值時：2×2 四格都是這個風格的變化（「再來 4 張類似的」） */
    variantOf: string;
    /** 上一次提案的 4 個風格（依結果順序） */
    proposal: string[];
    /** 起手式：幫我想（用途＋一句話，AI 挑風格）／我自己選（自己挑風格＋手法＋參考圖）／指定一款（單一風格，沿用最早的提示詞組法） */
    entry: 'auto' | 'manual' | 'single';
    /** 「指定一款」選的風格（與「我自己選」分開記；單張用第一個，提案板最多 4 個） */
    classicStyleIds?: string[];
    /** 「指定一款」出圖方式：單張／2×2 提案板（一張圖四格四種風格） */
    classicMode?: TypographyMode;
    /** 「指定一款」一次生成幾張（預設 1） */
    classicCount?: 1 | 2 | 3 | 4;
    /** 手動選擇的造字手法，空陣列沿用風格本身的規則 */
    techniques: string[];
    /** 當次提案每款各自的手法，不寫回手動設定 */
    proposalTechniques?: string[][];
    /** 使用者上傳的參考圖（只放記憶體，不存進便利貼） */
    refImage?: string;
    /** 參考圖分析出的造字規則（照參考圖做時用；只放記憶體） */
    refRules?: { zh: string[]; en: string[] };
    /** 生成前就指定的外觀（顏色、材質、立體）；預設平面單色，不影響原本風格的外觀 */
    finish?: TypographyFinish;
}

export const TYPOGRAPHY_DEFAULT_CONFIG: TypographyConfig = {
    text: '',
    lang: 'zh-Hant',
    subText: '',
    subLang: 'en',
    styleIds: [],
    sampleVersions: {},
    mode: 'single',
    background: 'transparent',
    layout: 'horizontal',
    motifs: '',
    mainColor: '',
    accentColor: '',
    usage: 'brand',
    brief: '',
    note: '',
    variantOf: '',
    proposal: [],
    entry: 'auto',
    techniques: [],
};

/** 存進便利貼前拿掉暫存欄位（參考圖太大） */
/** 進階「外觀」有選時，取代風格原本的外觀描述；沒選回傳空字串 */
export function chosenFinishLine(cfg: TypographyConfig, zh: boolean): string {
    const f = cfg.finish;
    if (!f || isDefaultFinish(f)) return '';
    const deep = f.depth !== 'flat';
    return zh
        ? `外觀：${finishTaskZh(cfg, f)}${deep ? '（立體厚度屬於字本身，不要在背景投下陰影。）' : ''}`
        : `Finish: ${finishTaskEn(cfg, f)}${deep ? ' (The depth belongs to the letters; cast no shadow onto the background.)' : ''}`;
}

export function persistableTypography(cfg: TypographyConfig): TypographyConfig {
    const { refImage: _drop, refRules: _rules, proposalTechniques: _directions, ...rest } = cfg;
    return rest;
}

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

export const usesChinesePrompt = (f: TypographyModelFamily) => f === 'seedream' || f === 'qwen' || f === 'gpt';

// ── 背景：這些句子同時是 App 放圖後處理的辨識依據，不要改字 ──
/** 不支援原生透明時，先畫在純色底上，放進畫布後做亮度反混合 */
export const LUMA_PLATE_ZH = { black: '背景為完全均勻的純黑色平塗底（#000000）', white: '背景為完全均勻的純白色平塗底（#FFFFFF）' };
export const LUMA_PLATE_EN = { black: 'a perfectly uniform flat pure black (#000000) backdrop', white: 'a perfectly uniform flat pure white (#FFFFFF) backdrop' };
/** 保留不透明底板：沿用既有的純色底辨識字串（App 會清掉紙紋髒污） */
export const SOLID_PLATE = {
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
    const variant = cfg.variantOf ? getTypographyStyle(cfg.variantOf) : undefined;
    if (variant) return [variant, variant, variant, variant];
    const out = picked.slice(0, 4);
    for (const id of [...DNA_CARDS.map(d => d.id), ...DEFAULT_BOARD_FILL]) {
        if (out.length >= 4) break;
        const s = getTypographyStyle(id);
        if (s && !out.includes(s) && s.langs.includes(cfg.lang)) out.push(s);
    }
    return out;
}

export function aspectForTypography(cfg: TypographyConfig): string {
    if (cfg.mode === 'board2x2') return '1:1';
    if (cfg.layout === 'vertical') return '3:4';
    return splitLines(cfg.text).length > 1 ? '4:3' : '16:9';
}

// ───────────────────────── 中文組裝 ─────────────────────────

/** 圓體普普的短句分成兩行交錯。手動換行、直排和英文保持原樣。 */
function letteringLines(cfg: TypographyConfig, styleId?: string): string[] {
    const lines = splitLines(cfg.text);
    if (styleId !== 'rounded-pop' || cfg.layout !== 'horizontal' || cfg.lang === 'en' || lines.length !== 1) return lines;
    const chars = Array.from(lines[0].replace(/\s/g, ''));
    if (chars.length < 4 || chars.length > 6) return lines;
    const mid = Math.ceil(chars.length / 2);
    return [chars.slice(0, mid).join(''), chars.slice(mid).join('')];
}

function lineSpecZh(cfg: TypographyConfig, styleId?: string): string {
    const lines = letteringLines(cfg, styleId);
    if (cfg.layout === 'vertical') return '文字直排（由上而下）。';
    if (lines.length < 2) return '文字橫排。';
    return `分 ${lines.length} 行緊密排列：${lines.map((l, i) => `第 ${i + 1} 行「${l}」${glyphList(l, cfg.lang).length} ${cfg.lang === 'en' ? '個字母' : '字'}`).join('，')}。`;
}

function subtitleZh(cfg: TypographyConfig): string {
    const t = cfg.subText.trim();
    if (!t) return '畫面中除了主文字之外，不要出現任何其他文字。';
    return `搭配一行小字副標「${t}」（${LANG_LABEL[cfg.subLang]}，拼寫完全照寫），字級約主文字的五分之一，放在主文字下方，與主字標一起排版。除此之外不要出現任何其他文字。`;
}

function colorZh(cfg: TypographyConfig): string {
    const main = cfg.mainColor.trim(), acc = cfg.accentColor.trim();
    if (!main && !acc) return cfg.background === 'transparent' ? '配色由設計決定，但字標在白色與深色背景上都要清楚。' : '';
    return `指定配色優先：主色 ${main || '自選'}${acc ? `，點綴色 ${acc}（只用在少數筆畫或符號）` : ''}。`;
}

function backgroundZh(cfg: TypographyConfig, nativeAlpha: boolean, plate: 'black' | 'white'): string {
    if (cfg.background === 'white') return `${SOLID_PLATE.white}（純白底，無紋理、無陰影）。`;
    if (cfg.background === 'black') return `${SOLID_PLATE.black}（純黑底，無紋理、無光暈擴散）。`;
    if (nativeAlpha) return '只有字標本身，透明背景：不畫任何底色、方框、紙紋、陰影或棋盤格。';
    return `只有字標本身，${LUMA_PLATE_ZH[plate]}，沒有任何紋理、漸層、雜點、邊框或陰影，字標與背景之間界線乾淨。`;
}

/** 「再來 4 張類似的」四格的變化方向（與格子順序一致） */
export const VARIANT_ZH = ['最接近原風格的標準版', '相鄰字共用一條主筆，讓輪廓緊密咬合', '拉長一筆跨過字界，讓其他筆畫退開留白', '簡化重複部件，讓大小不同的字上下交錯'];
const VARIANT_EN = ['the closest, standard take on the style', 'interlock two adjacent forms with a single shared main stroke', 'extend one stroke across a glyph boundary and clear space around it', 'simplify recurring components and stagger large and small forms'];

const NEGATIVE_ZH = '排除：現成字型、等大方格排字、錯字、簡體字、多餘文字、亂碼、浮水印、簽名、邊框、樣機、實物照片、雜亂背景。';

// ───────────────────────── 英文組裝 ─────────────────────────

function lineSpecEn(cfg: TypographyConfig, styleId?: string): string {
    const lines = letteringLines(cfg, styleId);
    if (cfg.layout === 'vertical') return 'Set the characters vertically, top to bottom.';
    if (lines.length < 2) return 'Set the text on a single horizontal line.';
    return `Set it in ${lines.length} tightly stacked lines: ${lines.map((l, i) => `line ${i + 1} = 「${l}」 (${glyphList(l, cfg.lang).length} ${cfg.lang === 'en' ? 'letters' : 'characters'})`).join('; ')}.`;
}

function subtitleEn(cfg: TypographyConfig): string {
    const t = cfg.subText.trim();
    if (!t) return 'No other text anywhere in the image.';
    return `Add one small secondary line 「${t}」 (${cfg.subLang === 'en' ? 'English' : cfg.subLang === 'ja' ? 'Japanese' : 'Traditional Chinese'}, copy it exactly) at about one fifth of the main size, placed under the logotype as part of the lockup. No other text anywhere.`;
}

function colorEn(cfg: TypographyConfig): string {
    const main = cfg.mainColor.trim(), acc = cfg.accentColor.trim();
    if (!main && !acc) return cfg.background === 'transparent' ? 'Colours: designer’s choice, but the logotype must read clearly on both white and dark backgrounds.' : '';
    return `Override any default colours: main ${main || 'designer’s choice'}${acc ? `, accent ${acc} (only on a few strokes or symbols)` : ''}.`;
}

function backgroundEn(cfg: TypographyConfig, nativeAlpha: boolean, plate: 'black' | 'white'): string {
    if (cfg.background === 'white') return `${SOLID_PLATE.white}, no texture, no shadow.`;
    if (cfg.background === 'black') return `${SOLID_PLATE.black}, no texture, no glow spill.`;
    if (nativeAlpha) return 'Output ONLY the lettering on a fully transparent background: no backdrop colour, no frame, no paper texture, no shadow, no checkerboard.';
    return `Output ONLY the lettering on ${LUMA_PLATE_EN[plate]} with no texture, gradient, noise, frame or shadow, and a clean edge between lettering and background.`;
}

const FREEDOM = {
    zh: '從空白起稿，讓主筆越過原本的字框，依疏密調整部件比例。保留辨識字義的關鍵轉折，其餘接點可以移位、合併或斷開。只看單色輪廓就要能辨認這套造字手法。',
    en: 'Draw from scratch. Let dominant strokes cross character boundaries and redistribute space between components. Preserve identifying turns but relocate, merge or interrupt other junctions. Make the construction unmistakable in silhouette alone.',
};
const NEGATIVE_EN = 'Avoid stock type, evenly typeset boxes, typos, Simplified Chinese, extra words, gibberish, watermarks, signatures, borders, mockups, photos and busy backgrounds.';

function compile(cfg: TypographyConfig, styles: TypographyStyle[], nativeAlpha: boolean, zh: boolean, styleRef = false): string {
    const lang = zh ? 'zh' : 'en';
    const plate = pickLumaPlate(cfg, styles);
    const board = cfg.mode === 'board2x2';
    const cells = zh ? ['左上', '右上', '左下', '右下'] : ['Top left', 'Top right', 'Bottom left', 'Bottom right'];
    const prefix = (i: number) => board ? `[${cells[i]}] ` : '';
    const text = cfg.text.replace(/\n+/g, ' ');
    const motif = cfg.motifs.trim();
    const layout = board
        ? (zh ? '同一文案做成四格提案，排成兩列兩欄。各格置中，格間留白，不加格線或標籤。' : 'Four centred wordmarks for the same copy in a 2×2 grid with clear gaps, no dividers or labels.')
        : (zh ? '單一原創字標置中，四周留白。' : 'One centred original wordmark with clear margins.');
    return [
        ...styles.map((s, i) => prefix(i) + s.construction[lang] + (board && cfg.variantOf ? ' ' + (zh ? VARIANT_ZH : VARIANT_EN)[i] : '')),
        techniqueRules(cfg.techniques ?? [], lang),
        motif && (cfg.techniques?.includes('motif') || styles.some(s => s.usesMotif)) && (zh ? `將${motif}融入原有筆畫，保留辨識特徵。` : `Integrate ${motif} into existing strokes, keeping them recognisable.`),
        cfg.refImage && (zh ? USER_REF_ZH : USER_REF_EN),
        styleRef && (zh
            ? '只參考範例的筆畫變形與連接方式。依指定文案重新造字，不沿用範例的文字、圖案、構圖或配色。'
            : 'Study only how the reference transforms and joins strokes. Invent new forms for the locked text. Do not copy any lettering, symbols, composition or colours from the reference.'),
        FREEDOM[lang],
        layout,
        zh ? glyphLockZh(text, cfg.lang) + lineSpecZh(cfg, board ? undefined : styles[0].id) : `TEXT LOCK: ${glyphLockEn(text, cfg.lang)} ${lineSpecEn(cfg, board ? undefined : styles[0].id)}`,
        zh ? subtitleZh(cfg) : subtitleEn(cfg),
        chosenFinishLine(cfg, zh),
        ...(chosenFinishLine(cfg, zh) ? [] : styles).map((s, i) => {
            const flat = s.flat ? (zh ? '平塗，無漸層、陰影或立體效果。' : 'Flat fills, no gradients, shadows or depth.') : '';
            const finish = [s.finish?.[lang], flat].filter(Boolean).join(' ');
            return finish && prefix(i) + (zh ? '外觀：' : 'Finish: ') + finish;
        }),
        zh ? colorZh(cfg) : colorEn(cfg),
        cfg.note?.trim() && (zh ? `補充要求：${cfg.note.trim()}。` : `User direction: ${cfg.note.trim()}.`),
        zh ? backgroundZh(cfg, nativeAlpha, plate) : backgroundEn(cfg, nativeAlpha, plate),
        zh ? NEGATIVE_ZH : NEGATIVE_EN,
    ].filter(Boolean).join('\n');
}

/**
 * 編譯最終提示詞。
 * @param nativeAlpha 模型能直接輸出透明 PNG（NB3、Seedream 5.5、GPT 2.5／2.6）
 */
export function compileTypographyPrompt(cfg: TypographyConfig, model: string, nativeAlpha: boolean): string {
    const styles = resolveStyles(cfg);
    const fam = modelFamily(model);
    return compile(cfg, styles, nativeAlpha, usesChinesePrompt(fam));
}

// ───────────────────────── 4 款／拿圖延伸 ─────────────────────────

/** 一次生成裡的一張：prompt＋要不要帶參考圖 */
export interface TypographyJob {
    prompt: string;
    /** 使用者上傳圖、選中的結果，或風格縮圖 */
    ref?: 'user' | 'pick' | 'style';
    styleRefUrl?: string;
    /** 這張是哪個風格（結果視窗延伸時沿用） */
    styleId: string;
}

const USER_REF_ZH = '附上的參考圖是使用者提供的字體參考：參考它的筆畫特徵、氣質與質感，但要依造字規則重新設計，不要照抄參考圖裡的文字或構圖。';
const USER_REF_EN = 'The attached image is a lettering reference supplied by the user: borrow its stroke character, mood and finish, but redesign according to the construction rules — do NOT copy its text or layout.';

/** 「生成 4 款」：4 個風格各出一張完整單張（不再拼成 2×2） */
export function compileProposalJobs(cfg: TypographyConfig, model: string, nativeAlpha: boolean): TypographyJob[] {
    const styles = resolveStyles({ ...cfg, mode: 'board2x2', variantOf: '' });
    const family = modelFamily(model);
    const zh = usesChinesePrompt(family);
    return styles.map((s, i) => {
        const one: TypographyConfig = {
            ...cfg, mode: 'single', variantOf: '', styleIds: [s.id],
            techniques: cfg.proposalTechniques?.[i] ?? cfg.techniques,
        };
        // 手動指定的通用風格沿用所選範例。自動補齊及 AI 提案維持原本的帶圖規則。
        const manualSample = cfg.entry === 'manual' && !cfg.proposalTechniques
            && cfg.styleIds.includes(s.id) && s.sampleText;
        let styleRefUrl: string | undefined;
        if (!cfg.refImage) {
            if (manualSample) styleRefUrl = genericThumbUrl(s.id, cfg.sampleVersions?.[s.id]);
            else if (family === 'nb3') styleRefUrl = s.dna ? likedThumbUrl(DNA_THUMBS[s.dna][0]) : s.referenceThumb;
        }
        return {
            prompt: compile(one, [s], nativeAlpha, zh, !!styleRefUrl),
            ref: cfg.refImage ? 'user' : styleRefUrl ? 'style' : undefined,
            styleRefUrl, styleId: s.id,
        };
    });
}

/** 「照參考圖」：參考圖是唯一的風格來源，把它的造字手法套到新文字上（不套風格規則） */
export function compileRefCopyPrompt(cfg: TypographyConfig, model: string, nativeAlpha: boolean): string {
    const zh = usesChinesePrompt(modelFamily(model));
    const plate = pickLumaPlate(cfg, []);
    const hasColor = !!(cfg.mainColor.trim() || cfg.accentColor.trim());
    if (zh) return [
        '附上的參考圖是使用者提供的字體設計參考。用「同一套字體設計」寫出新的文字：照搬它的造字邏輯——筆畫的形狀與粗細、起收筆與轉角、筆畫怎麼被簡化、合併、彎折或替換、字的比例與字距、特殊手法（例如漩渦、圈繞、像素階梯、挖空、連筆），以及邊緣質感。新字要看起來像出自參考圖同一套原創字型。',
        cfg.refRules?.zh.length ? '參考圖的造字規則（套到每個字上，不是只做一兩個字；如果某條和參考圖本身不符，以參考圖為準）：\n' + cfg.refRules.zh.map(r => '- ' + r).join('\n') : '',
        '不要照抄參考圖裡的文字、版面或裝飾，也不要加入參考圖沒有的元素。',
        `文字內容必須是：${glyphLockZh(cfg.text.replace(/\n+/g, ' '), cfg.lang)}${lineSpecZh(cfg)}`,
        subtitleZh(cfg),
        hasColor ? colorZh(cfg) : '配色沿用參考圖。',
        chosenFinishLine(cfg, true),
        cfg.note?.trim() ? `補充要求：${cfg.note.trim()}` : '',
        backgroundZh(cfg, nativeAlpha, plate),
        NEGATIVE_ZH,
    ].filter(Boolean).join('\n');
    return [
        'The attached image is a lettering reference from the user. Write NEW text in the SAME custom typeface: copy its construction logic — stroke shapes and weights, terminals and corners, how strokes are simplified, merged, bent or substituted, character proportions and spacing, any signature tricks (spirals, loops, pixel steps, cut-outs, joined strokes), and the edge texture. The new characters must look like they come from the same original typeface as the reference.',
        cfg.refRules?.en.length ? 'Construction notes on the reference — apply them across ALL characters, not just one or two. The reference image itself is the authority: if a note disagrees with what the image shows, follow the image:\n' + cfg.refRules.en.map(r => '- ' + r).join('\n') : '',
        'Do NOT copy the reference\'s words, layout or decorations, and do not add elements the reference does not have.',
        `TEXT LOCK: ${glyphLockEn(cfg.text.replace(/\n+/g, ' '), cfg.lang)} ${lineSpecEn(cfg)}`,
        subtitleEn(cfg),
        hasColor ? colorEn(cfg) : 'Colours: follow the reference.',
        chosenFinishLine(cfg, false),
        cfg.note?.trim() ? `Extra request (in Chinese): ${cfg.note.trim()}` : '',
        backgroundEn(cfg, nativeAlpha, plate),
        NEGATIVE_EN,
    ].filter(Boolean).join('\n');
}

export type RefineKind = 'hd' | 'variants' | 'tweak' | 'finish';

/** 同款變化的 4 個方向（第 1 張保持原設計） */
export const REFINE_VARIANTS_ZH = ['保持原設計，只把比例與細節修得更好', ...VARIANT_ZH.slice(1)];
const REFINE_VARIANTS_EN = ['keep the design as is, only refine proportions and details', ...VARIANT_EN.slice(1)];

/**
 * 拿選中的那張延伸：參考圖就是設計本身，提示詞只說「保留什麼、改什麼」。
 * @param changes tweak 用：使用者要改的地方（中文句子）
 */
/** @param boardCell 參考圖是 2×2 提案板時，要延伸的那一格（0 左上、1 右上、2 左下、3 右下） */
export function compileRefineJobs(cfg: TypographyConfig, model: string, nativeAlpha: boolean, kind: RefineKind, styleId: string, changes: string[] = [], boardCell?: number, finish?: TypographyFinish): TypographyJob[] {
    const zh = usesChinesePrompt(modelFamily(model));
    const style = getTypographyStyle(styleId);
    const plate = pickLumaPlate(cfg, style ? [style] : []);
    if (kind === 'finish' && finish) {
        const deep = finish.depth !== 'flat';
        return [{ ref: 'pick', styleId, prompt: (zh ? [
            '附上的參考圖是使用者選定的原創標準字。把它做成下方指定的外觀，字形完全不變：每一筆的形狀、粗細、位置、連接方式，以及字距、行距與排列，都要和參考圖一模一樣；只改變表面的顏色、材質與立體效果。',
            boardCell !== undefined && `參考圖是 2×2 四格提案板：只取【${['左上', '右上', '左下', '右下'][boardCell]}】那一格的字標，做成畫面中唯一一個完整字標，其他三格不要出現。`,
            finishTaskZh(cfg, finish),
            `文字內容必須是：${glyphLockZh(cfg.text.replace(/\n+/g, ' '), cfg.lang)}`,
            subtitleZh(cfg),
            '正視圖，字標置中、完整入鏡。',
            backgroundZh(cfg, nativeAlpha, plate) + (deep ? '（立體厚度屬於字標本身，但不要在背景上畫投影。）' : ''),
            NEGATIVE_ZH,
        ] : [
            'The attached image is the original logotype the user picked. Give it the finish described below while keeping the lettering IDENTICAL: every stroke\'s shape, weight, position and joins, plus the spacing, line breaks and layout, must match the reference exactly. Change only the surface colour, material and depth.',
            boardCell !== undefined && `The reference is a 2×2 proposal sheet: use ONLY the ${['top-left', 'top-right', 'bottom-left', 'bottom-right'][boardCell]} logotype as the single logotype in the image; the other three cells must not appear.`,
            finishTaskEn(cfg, finish),
            `TEXT LOCK: ${glyphLockEn(cfg.text.replace(/\n+/g, ' '), cfg.lang)}`,
            subtitleEn(cfg),
            'Front view, logotype centred and fully in frame.',
            backgroundEn(cfg, nativeAlpha, plate) + (deep ? ' (The 3D depth belongs to the letters; do not cast a shadow onto the background.)' : ''),
            'Avoid: changing letter shapes, typos, Simplified Chinese, extra words, gibberish, watermark, signature, border, mockup, photo, scenery, busy background.',
        ]).filter(Boolean).join('\n') }];
    }
    const colorKept = !changes.some(c => c.includes('配色'));
    const build = (task: string) => zh
        ? [
            '附上的參考圖是使用者選定的原創標準字設計。依照下方要求修改指定部分，其餘保留原作的筆畫特色' + (colorKept ? '與配色' : '') + '。',
            boardCell !== undefined && `參考圖是 2×2 四格提案板：只取【${['左上', '右上', '左下', '右下'][boardCell]}】那一格的字標設計，做成畫面中唯一一個完整字標，其他三格完全忽略、不要出現。`,
            task,
            `文字內容必須是：${glyphLockZh(cfg.text.replace(/\n+/g, ' '), cfg.lang)}${lineSpecZh(cfg, styleId)}`,
            subtitleZh(cfg),
            colorKept ? '' : colorZh(cfg),
            backgroundZh(cfg, nativeAlpha, plate),
            NEGATIVE_ZH,
        ].filter(Boolean).join('\n')
        : [
            'The attached image is the original logotype the user picked. Apply the requested edits to the indicated parts. Otherwise preserve its distinctive stroke treatment' + (colorKept ? ' and colours' : '') + '.',
            boardCell !== undefined && `The reference is a 2×2 proposal sheet: use ONLY the ${['top-left', 'top-right', 'bottom-left', 'bottom-right'][boardCell]} logotype and turn it into the single complete logotype in the image. Ignore the other three cells completely.`,
            task,
            `TEXT LOCK: ${glyphLockEn(cfg.text.replace(/\n+/g, ' '), cfg.lang)} ${lineSpecEn(cfg, styleId)}`,
            subtitleEn(cfg),
            colorKept ? '' : colorEn(cfg),
            backgroundEn(cfg, nativeAlpha, plate),
            'Avoid: typos, Simplified Chinese, extra words, gibberish, watermark, signature, border, mockup, photo, busy background.',
        ].filter(Boolean).join('\n');
    if (kind === 'hd') {
        return [{ ref: 'pick', styleId, prompt: build(zh
            ? '把它重新繪製成高解析度完稿：邊緣乾淨銳利、筆畫粗細一致、細節更精緻。不要改變設計本身。'
            : 'Redraw it as a high-resolution final: crisp clean edges, consistent stroke weights, refined details. Do NOT change the design.') }];
    }
    if (kind === 'variants') {
        return (zh ? REFINE_VARIANTS_ZH : REFINE_VARIANTS_EN).map(v => ({ ref: 'pick' as const, styleId, prompt: build(zh
            ? `在同一個設計的基礎上做一個變化版本：${v}。`
            : `Make one variation of this same design: ${v}.`) }));
    }
    return [{ ref: 'pick', styleId, prompt: build(zh
        ? `只做以下修改，其餘全部保持不變：${changes.join('；')}。`
        : `Apply ONLY these changes (requested in Chinese), keep everything else identical: ${changes.join('; ')}.`) }];
}
