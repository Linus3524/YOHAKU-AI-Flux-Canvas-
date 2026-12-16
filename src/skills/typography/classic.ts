// 「指定一款」：照 2026-12-14 早上的提示詞組法生成（單張或 2×2 提案板）。
// 不加造字手法、不帶風格範例參考圖。有填意象就一律長進筆畫（早上原版只對部分風格生效，2026-12-15 使用者決定改成一律套用）。風格原句來自 classicData.ts 的凍結版本。
import { glyphLockEn, glyphLockZh, glyphList, splitLines, LANG_LABEL } from './glyphLock';
import type { TypographyStyle } from './styles';
import {
    LUMA_PLATE_EN, LUMA_PLATE_ZH, SOLID_PLATE, chosenFinishLine, compileRefCopyPrompt, getTypographyStyle, modelFamily, pickLumaPlate, resolveStyles, usesChinesePrompt,
    type TypographyConfig, type TypographyJob,
} from './compiler';
import { CLASSIC_STYLES, type ClassicStyleData } from './classicData';

interface ClassicStyle { id: string; name: string; plate: 'black' | 'white'; data: ClassicStyleData }

/** 取早上版本的風格描述：凍結資料優先；風格庫用原始提示詞；之後新增的風格退回現行造字規則 */
function classicOf(s: TypographyStyle): ClassicStyle {
    const frozen = CLASSIC_STYLES[s.id];
    if (frozen) return { id: s.id, name: s.name, plate: s.plate, data: frozen };
    if (s.classicSource) {
        const ref = s.classicSource;
        return {
            id: s.id, name: s.name, plate: s.plate, data: {
                name: s.name,
                seedZh: `以下是風格參考（其中的原始文字內容與背景描述一律忽略，改用本提示詞規定的文案與背景）：${ref}`,
                skeleton: { zh: '依照風格參考的字體骨架', en: `Follow this Chinese style reference for the letterform design (ignore its original text content and background — use the text lock and background rules of this prompt instead): ${ref}` },
                strokeMods: { zh: '', en: '' },
            },
        };
    }
    return {
        id: s.id, name: s.name, plate: s.plate, data: {
            name: s.name, seedZh: s.construction.zh, skeleton: { zh: '', en: s.construction.en }, strokeMods: { zh: '', en: '' },
            effects: s.flat ? undefined : s.finish, usesMotif: s.usesMotif,
        },
    };
}

/** 「指定一款」實際用到的風格：單張 1 個，提案板 4 個（不足照早上的規則補） */
export function classicStyles(cfg: TypographyConfig): TypographyStyle[] {
    return resolveStyles({ ...cfg, styleIds: cfg.classicStyleIds ?? [], mode: cfg.classicMode ?? 'single', variantOf: '' });
}

function lineSpecZh(cfg: TypographyConfig): string {
    const lines = splitLines(cfg.text);
    if (cfg.layout === 'vertical') return '文字直排（由上而下）。';
    if (lines.length < 2) return '文字橫排。';
    return `分 ${lines.length} 行緊密排列：${lines.map((l, i) => `第 ${i + 1} 行「${l}」${glyphList(l, cfg.lang).length} ${cfg.lang === 'en' ? '個字母' : '字'}`).join('，')}。`;
}

function lineSpecEn(cfg: TypographyConfig): string {
    const lines = splitLines(cfg.text);
    if (cfg.layout === 'vertical') return 'Set the characters vertically, top to bottom.';
    if (lines.length < 2) return 'Set the text on a single horizontal line.';
    return `Set it in ${lines.length} tightly stacked lines: ${lines.map((l, i) => `line ${i + 1} = 「${l}」 (${glyphList(l, cfg.lang).length} ${cfg.lang === 'en' ? 'letters' : 'characters'})`).join('; ')}.`;
}

function styleBlockZh({ data: s }: ClassicStyle, cfg: TypographyConfig): string {
    const parts = [s.seedZh || `字體骨架：${s.skeleton.zh}。筆畫改造：${s.strokeMods.zh}。`];
    if (s.seedZh && s.strokeMods.zh) parts.push(`筆畫改造重點：${s.strokeMods.zh}。`);
    if (cfg.motifs.trim()) parts.push(`意象符號使用「${cfg.motifs.trim()}」，以極簡扁平幾何形自然長進筆畫，替換後每個字仍清楚可讀。`);
    parts.push(chosenFinishLine(cfg, true) || (s.effects ? `材質光影：${s.effects.zh}。` : '純平面扁平化向量風格，平塗色塊，無漸層、無陰影、無立體效果，邊緣平滑銳利。'));
    return parts.join('');
}

function styleBlockEn({ data: s }: ClassicStyle, cfg: TypographyConfig): string {
    const parts = [`Skeleton: ${s.skeleton.en}.`];
    if (s.strokeMods.en) parts.push(`Stroke surgery: ${s.strokeMods.en}.`);
    if (cfg.motifs.trim()) parts.push(`Motifs to weave into strokes: ${cfg.motifs.trim()} — as minimal flat geometric shapes; every character must stay readable.`);
    parts.push(chosenFinishLine(cfg, false) || (s.effects ? `Material & light: ${s.effects.en}.` : 'Pure flat vector look: solid fills, no gradients, no shadows, no 3D, crisp smooth edges.'));
    return parts.join(' ');
}

const ANTI_ZH = '這是原創標準字設計，不能只是現成電腦字體加特效：禁止直接使用思源黑體、思源宋體、微軟正黑體、明朝體等電腦現成字體，禁止等大方塊、等距排列的電腦排字感；必須有具體的筆畫結構改造。';
const ANTI_EN = 'ANTI-SYSTEM-FONT RULE: this is an original custom logotype, not a stock font with effects. Do NOT use Source Han Sans / Noto Sans CJK, Source Han Serif, Microsoft JhengHei, Mincho or any other computer font, and do NOT set the characters as equal-sized boxes with even spacing. The stroke structure itself must be redesigned as described.';

function compileZh(cfg: TypographyConfig, styles: ClassicStyle[], plate: 'black' | 'white', nativeAlpha: boolean, board: boolean): string {
    const textLock = glyphLockZh(cfg.text.replace(/\n+/g, ' '), cfg.lang) + lineSpecZh(cfg);
    const head = board
        ? `原創標準字提案板：2×2 四格，四個方案都是同一組文案的不同設計方向。四格之間保留大量留白，沒有分隔線、格號、標題或說明文字，每格只有一個置中的字標。${textLock}`
        : `原創創意字體設計 LOGO（標準字），畫面置中、四周保留充足留白。${textLock}`;
    const body = board
        ? styles.map((s, i) => `【${['左上', '右上', '左下', '右下'][i]}】${s.name}：${styleBlockZh(s, cfg)}`).join('\n')
        : styleBlockZh(styles[0], cfg);
    const t = cfg.subText.trim();
    const main = cfg.mainColor.trim(), acc = cfg.accentColor.trim();
    return [
        head,
        t ? `搭配一行小字副標「${t}」（${LANG_LABEL[cfg.subLang]}，拼寫完全照寫），字級約主文字的五分之一，放在主文字下方，與主字標一起排版。除此之外不要出現任何其他文字。` : '畫面中除了主文字之外，不要出現任何其他文字。',
        body,
        ANTI_ZH,
        !main && !acc ? (cfg.background === 'transparent' ? '配色由設計決定，但字標在白色與深色背景上都要清楚。' : '') : `配色：主色 ${main || '自選'}${acc ? `，點綴色 ${acc}（只用在少數筆畫或符號）` : ''}。`,
        cfg.note?.trim() && `補充要求：${cfg.note.trim()}。`,
        cfg.background === 'white' ? `${SOLID_PLATE.white}（純白底，無紋理、無陰影）。`
            : cfg.background === 'black' ? `${SOLID_PLATE.black}（純黑底，無紋理、無光暈擴散）。`
            : nativeAlpha ? '只有字標本身，透明背景：不畫任何底色、方框、紙紋、陰影或棋盤格。'
            : `只有字標本身，${LUMA_PLATE_ZH[plate]}，沒有任何紋理、漸層、雜點、邊框或陰影，字標與背景之間界線乾淨。`,
        '排除：錯字、簡體字、多餘文字、亂碼、浮水印、簽名、邊框、樣機、實物照片、雜亂背景。',
    ].filter(Boolean).join('\n');
}

function compileEn(cfg: TypographyConfig, styles: ClassicStyle[], plate: 'black' | 'white', nativeAlpha: boolean, board: boolean): string {
    const head = board
        ? 'Original logotype proposal sheet: a 2×2 grid of four design directions for the SAME text. Generous empty space between cells, no divider lines, no numbers, no captions — each cell holds exactly one centred logotype.'
        : 'Original custom logotype (wordmark) design, centred with generous margins.';
    const body = board
        ? styles.map((s, i) => `[${['Top-left', 'Top-right', 'Bottom-left', 'Bottom-right'][i]} — ${s.name}] ${styleBlockEn(s, cfg)}`).join('\n')
        : styleBlockEn(styles[0], cfg);
    const t = cfg.subText.trim();
    const main = cfg.mainColor.trim(), acc = cfg.accentColor.trim();
    return [
        head,
        `TEXT LOCK: ${glyphLockEn(cfg.text.replace(/\n+/g, ' '), cfg.lang)} ${lineSpecEn(cfg)}`,
        t ? `Add one small secondary line 「${t}」 (${cfg.subLang === 'en' ? 'English' : cfg.subLang === 'ja' ? 'Japanese' : 'Traditional Chinese'}, copy it exactly) at about one fifth of the main size, placed under the logotype as part of the lockup. No other text anywhere.` : 'No other text anywhere in the image.',
        body,
        ANTI_EN,
        !main && !acc ? (cfg.background === 'transparent' ? 'Colours: designer’s choice, but the logotype must read clearly on both white and dark backgrounds.' : '') : `Colours: main ${main || 'designer’s choice'}${acc ? `, accent ${acc} (only on a few strokes or symbols)` : ''}.`,
        cfg.note?.trim() && `User direction: ${cfg.note.trim()}.`,
        cfg.background === 'white' ? `${SOLID_PLATE.white}, no texture, no shadow.`
            : cfg.background === 'black' ? `${SOLID_PLATE.black}, no texture, no glow spill.`
            : nativeAlpha ? 'Output ONLY the lettering on a fully transparent background: no backdrop colour, no frame, no paper texture, no shadow, no checkerboard.'
            : `Output ONLY the lettering on ${LUMA_PLATE_EN[plate]} with no texture, gradient, noise, frame or shadow, and a clean edge between lettering and background.`,
        'Avoid: typos, Simplified Chinese, extra words, gibberish, watermark, signature, border, mockup, photo, busy background.',
    ].filter(Boolean).join('\n');
}

/** 單一提示詞（給預覽用） */
export function compileClassicPrompt(cfg: TypographyConfig, model: string, nativeAlpha: boolean): string {
    const styles = classicStyles(cfg);
    const board = (cfg.classicMode ?? 'single') === 'board2x2';
    const plate = pickLumaPlate(cfg, styles);
    const cs = styles.map(classicOf);
    return usesChinesePrompt(modelFamily(model)) ? compileZh(cfg, cs, plate, nativeAlpha, board) : compileEn(cfg, cs, plate, nativeAlpha, board);
}

/** 「指定一款」：同一個提示詞生成 N 張（預設 1 張） */
export function compileClassicJobs(cfg: TypographyConfig, model: string, nativeAlpha: boolean): TypographyJob[] {
    // 有參考圖（單張模式）→ 照參考圖做，參考圖就是風格
    if (cfg.refImage && !isClassicBoard(cfg)) {
        const refPrompt = compileRefCopyPrompt(cfg, model, nativeAlpha);
        return Array.from({ length: cfg.classicCount ?? 1 }, () => ({ prompt: refPrompt, ref: 'user' as const, styleId: '' }));
    }
    const prompt = compileClassicPrompt(cfg, model, nativeAlpha);
    const styleId = classicStyles(cfg)[0]?.id ?? '';
    return Array.from({ length: cfg.classicCount ?? 1 }, () => ({ prompt, styleId }));
}

export const isClassicBoard = (cfg: TypographyConfig) => cfg.entry === 'single' && (cfg.classicMode ?? 'single') === 'board2x2';
export { getTypographyStyle };
