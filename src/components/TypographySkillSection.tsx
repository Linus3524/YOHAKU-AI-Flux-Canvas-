// 設計大師「標準字設計」分頁：文案 →「幫我想」（用途＋一句話）或「我自己選」（風格、造字手法、參考圖）→ 底部按鈕生成 4 款
import { ScrollChipRow } from './ScrollChipRow';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
    LANG_LABEL, countGlyphs, suggestLineBreak, type TypographyLang,
} from '../skills/typography/glyphLock';
import { HIDDEN_STYLE_CATEGORIES, TYPOGRAPHY_STYLES, TYPOGRAPHY_CATEGORIES, genericThumbUrl, type SampleVersion, type TypographyCategory } from '../skills/typography/styles';
import { DNA_CARDS, DNA_THUMBS, likedThumbUrl } from '../skills/typography/dnaCards';
import { TECHNIQUES } from '../skills/typography/techniques';
import { USAGE_PRESETS, suggestDetails } from '../skills/typography/proposal';
import { Icon } from './Icon';
import { compileClassicJobs } from '../skills/typography/classic';
import { analyzeReferenceLettering } from '../skills/typography/refAnalysis';
import { DEFAULT_FINISH, isDefaultFinish } from '../skills/typography/finish';
import { FinishPicker } from './TypographyFinishPicker';
import {
    compileProposalJobs, getTypographyStyle, type TypographyConfig,
} from '../skills/typography/compiler';
import {
    libraryStyleId, loadTypographyLibrary, readPicks, writePick,
    type LibraryEntry, type PickMap,
} from '../skills/typography/library';

/** 風格庫篩選：全部／已收藏／某個分類 */
type LibFilter = 'all' | 'recommended' | 'picked' | TypographyCategory;

/** 風格清單裡的一張卡（推薦、基本款、範例都轉成這個形狀） */
interface StyleItem {
    id: string; name: string; desc: string; group: TypographyCategory; recommended: boolean;
    /** 收藏用的 key（風格庫用原始 id） */
    favKey: string;
    sample?: SampleVersion;
    thumb?: string; flat: boolean; experimental: boolean; langOk: boolean; search: string;
}

interface Props {
    config: TypographyConfig;
    onChange: (patch: Partial<TypographyConfig>) => void;
    model: string;
    nativeAlpha: boolean;
    /** Gemini Key：「AI 建議」用 */
    apiKey?: string;
}

/** 參考圖縮到長邊 1024，夠模型看、又不會太大 */
function shrinkImage(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            const k = Math.min(1, 1024 / Math.max(img.naturalWidth, img.naturalHeight));
            const c = document.createElement('canvas');
            c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
            c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
            URL.revokeObjectURL(url);
            resolve(c.toDataURL('image/png'));
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('讀不到這張圖')); };
        img.src = url;
    });
}

const LANGS: TypographyLang[] = ['zh-Hant', 'ja', 'en'];
const label = 'text-[11px] font-bold text-[#86868B] uppercase tracking-wide mb-1.5';
const input = 'w-full text-[13px] text-[#1E293B] bg-white border border-[#E2E8F0] rounded-xl px-3.5 py-2 focus:outline-none focus:border-[#AF52DE] focus:ring-4 focus:ring-[#AF52DE]/10 transition-all';

function Seg<T extends string>({ value, options, onChange }: { value: T; options: Array<{ id: T; label: string }>; onChange: (v: T) => void }) {
    return (
        <div className="flex gap-0.5 bg-[#F1F5F9] p-1 rounded-xl">
            {options.map(o => (
                <button key={o.id} type="button" onClick={() => onChange(o.id)}
                    className={`flex-1 px-2 py-1.5 rounded-lg text-[12px] font-semibold transition-all ${value === o.id ? 'bg-white text-[#1D1D1F] shadow-[0_2px_8px_rgba(0,0,0,0.06)]' : 'text-[#64748B] hover:text-[#1D1D1F]'}`}>
                    {o.label}
                </button>
            ))}
        </div>
    );
}

function ColorField({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
    const valid = /^#[0-9a-f]{6}$/i.test(value);
    return (
        <div className="flex items-center gap-1.5 bg-white border border-[#E2E8F0] rounded-xl px-2 py-1.5">
            <input type="color" value={valid ? value : '#888888'} onChange={e => onChange(e.target.value)}
                className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent p-0" />
            <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
                className="flex-1 min-w-0 text-[12px] text-[#1E293B] bg-transparent focus:outline-none" />
            {value && <button type="button" onClick={() => onChange('')} aria-label="清除" className="text-gray-400 hover:text-gray-600 flex items-center"><Icon name="close" size={14} /></button>}
        </div>
    );
}

export const TypographySkillSection: React.FC<Props> = ({ config: cfg, onChange, model, nativeAlpha, apiKey }) => {
    const [showMore, setShowMore] = useState(false);
    const [showPrompt, setShowPrompt] = useState(false);
    // 進階（參考圖、造字手法、補充要求）：有填過就預設展開
    const [showAdvanced, setShowAdvanced] = useState(() => !!((cfg.techniques ?? []).length || cfg.refImage || cfg.finish || cfg.note?.trim()));
    const [refError, setRefError] = useState('');
    const [refAnalyzing, setRefAnalyzing] = useState(false);
    const entry = cfg.entry ?? 'auto';
    const [suggesting, setSuggesting] = useState(false);
    const [suggestMsg, setSuggestMsg] = useState('');
    // 換了主文案但副標還是舊的：提醒一下（副標收在摺疊區裡，容易沒注意到）
    const textAtOpen = useRef(cfg.text);
    const [staleDismissed, setStaleDismissed] = useState(false);
    const staleSub = !staleDismissed && !!cfg.subText.trim() && cfg.text.trim() !== textAtOpen.current.trim();

    // 風格庫：一進分頁就載入，確保上次選的 lib:xxx 在生成前已註冊
    const [lib, setLib] = useState<LibraryEntry[] | null>(null);
    const [libLoaded, setLibLoaded] = useState(0); // 載入完成後觸發提示詞重算
    const [picks, setPicks] = useState<PickMap>(() => readPicks());
    const [libFilter, setLibFilter] = useState<LibFilter>('all');
    const [libQuery, setLibQuery] = useState('');
    useEffect(() => {
        let alive = true;
        loadTypographyLibrary().then(l => { if (alive) { setLib(l); setLibLoaded(v => v + 1); } }).catch(() => {});
        const sync = () => setPicks(readPicks());
        window.addEventListener('storage', sync);
        window.addEventListener('focus', sync);
        return () => { alive = false; window.removeEventListener('storage', sync); window.removeEventListener('focus', sync); };
    }, []);
    // 推薦（DNA 卡）＋基本款（通用風格）＋範例（風格庫）整理成同一份清單、同一套分類
    const items = useMemo<StyleItem[]>(() => [
        ...DNA_CARDS.map(st => ({
            id: st.id, name: st.name, desc: st.desc, group: st.category, recommended: true, favKey: st.id,
            thumb: st.dna ? likedThumbUrl(DNA_THUMBS[st.dna][0]) : undefined,
            flat: st.flat, experimental: st.tier === 'experimental', langOk: st.langs.includes(cfg.lang), search: `${st.name} ${st.desc}`,
        })),
        ...TYPOGRAPHY_STYLES.map(st => ({
            id: st.id, name: st.name, desc: st.desc, group: st.category, recommended: false, favKey: st.id,
            sample: cfg.sampleVersions?.[st.id] ?? 'A' as const,
            thumb: genericThumbUrl(st.id, cfg.sampleVersions?.[st.id]),
            flat: st.flat, experimental: st.tier === 'experimental', langOk: st.langs.includes(cfg.lang), search: `${st.name} ${st.desc}`,
        })),
        ...(lib ?? []).map(e => ({
            id: libraryStyleId(e), name: e.title || e.id, desc: '', group: e.group, recommended: false, favKey: e.id,
            thumb: e.thumb, flat: e.flat, experimental: false, langOk: true, search: `${e.title} ${e.text} ${e.prompt}`,
        })),
    ].filter(it => !HIDDEN_STYLE_CATEGORIES.has(it.group)), // 立體／材質類收起，特效改由進階外觀選
    [lib, cfg.lang, cfg.sampleVersions]);
    const match = (it: StyleItem, f: LibFilter) => f === 'all' || (f === 'recommended' ? it.recommended : f === 'picked' ? picks[it.favKey] === 'y' : it.group === f);
    const q = libQuery.trim().toLowerCase();
    const visible = useMemo(() => items.filter(it => match(it, libFilter) && (!q || it.search.toLowerCase().includes(q))),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [items, libFilter, q, picks]);
    const countIn = (f: LibFilter) => items.filter(it => match(it, f)).length;
    const togglePick = (id: string) => setPicks(writePick(id, picks[id] === 'y' ? null : 'y'));

    const n = countGlyphs(cfg.text, cfg.lang);
    const techniques = cfg.techniques ?? [];
    const lineSuggestion = suggestLineBreak(cfg.text, cfg.lang);
    const prompts = useMemo(() => (!showPrompt ? [] : cfg.entry === 'single'
        ? [compileClassicJobs(cfg, model, nativeAlpha)[0]?.prompt ?? '']
        : compileProposalJobs(cfg, model, nativeAlpha).map(j => j.prompt)),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [showPrompt, cfg, model, nativeAlpha, libLoaded]);
    const classic = entry === 'single';
    const board = classic && cfg.classicMode === 'board2x2';
    const rawSel = classic ? (cfg.classicStyleIds ?? []) : cfg.styleIds;
    // 已移除的風格（例如被拿掉的款）不佔名額；風格庫載入前先不過濾，免得把庫內風格誤刪
    const selIds = libLoaded ? rawSel.filter(id => !!getTypographyStyle(id)) : rawSel;
    const selectedNames = selIds.map(id => {
        const style = getTypographyStyle(id);
        return style?.sampleText && !classic ? `${style.name}・樣張 ${(cfg.sampleVersions?.[id] ?? 'A') === 'A' ? 1 : 2}` : style?.name;
    }).filter(Boolean);
    const maxPick = classic && !board ? 1 : 4;
    const setSel = (ids: string[]) => onChange(classic ? { classicStyleIds: ids } : { styleIds: ids });

    const toggleStyle = (id: string) => {
        if (selIds.includes(id)) return setSel(selIds.filter(x => x !== id));
        setSel([...selIds, id].slice(-maxPick));
    };

    const onSuggest = async () => {
        if (suggesting) return;
        if (!cfg.text.trim()) { setSuggestMsg('先輸入主文案'); return; }
        if (!apiKey) { setSuggestMsg('需要 Gemini API Key'); return; }
        setSuggesting(true); setSuggestMsg('');
        const names = selIds.map(id => getTypographyStyle(id)?.name).filter((n): n is string => !!n);
        const d = await suggestDetails(cfg, names, apiKey);
        setSuggesting(false);
        if (!d) { setSuggestMsg('這次沒有拿到建議，再按一次試試'); return; }
        onChange({ motifs: d.motifs, mainColor: d.mainColor, accentColor: d.accentColor, ...(cfg.lang === 'en' ? {} : { subText: d.subText, subLang: 'en' as const }) });
        setStaleDismissed(true);
        setSuggestMsg(cfg.lang === 'en' ? '已填入意象與配色' : '已填入意象、配色與英文副標');
    };

    const onRefFile = async (f?: File | null) => {
        setRefError('');
        if (!f) return;
        let img: string;
        try { img = await shrinkImage(f); onChange({ refImage: img, refRules: undefined }); }
        catch (e: any) { setRefError(e?.message || '讀不到這張圖'); return; }
        // 專心做一款：先分析參考圖的造字規則，列出來讓使用者刪掉看錯的
        if (classic && apiKey) {
            setRefAnalyzing(true);
            const rules = await analyzeReferenceLettering(img, apiKey);
            setRefAnalyzing(false);
            onChange({ refRules: rules ?? undefined });
        }
    };
    const removeRule = (i: number) => {
        const r = cfg.refRules; if (!r) return;
        onChange({ refRules: { zh: r.zh.filter((_, k) => k !== i), en: r.en.filter((_, k) => k !== i) } });
    };

    const styleCard = (it: StyleItem) => {
        const idx = selIds.indexOf(it.id);
        const on = idx >= 0;
        const fav = picks[it.favKey] === 'y';
        return (
            <div key={it.id} className={`relative rounded-xl border overflow-hidden bg-white ${on ? 'border-[#AF52DE] ring-2 ring-[#AF52DE]/25' : 'border-[#E2E8F0] hover:border-[#C4B5FD]'} ${it.langOk ? '' : 'opacity-50'}`}>
                <button type="button" aria-pressed={on} aria-label={it.name} title={it.desc || it.name}
                    onClick={() => toggleStyle(it.id)} className="block w-full text-left focus-visible:outline-offset-[-2px]">
                    <span className="w-full aspect-square bg-[#F1F5F9] flex items-center justify-center">
                        {it.thumb ? <img key={it.thumb} src={it.thumb} alt="" loading="lazy" className="w-full h-full object-cover"
                            onError={ev => { (ev.currentTarget as HTMLImageElement).style.display = 'none'; }} /> : (
                            <span className="w-[2em] text-center text-xl font-black leading-tight text-slate-700">{it.name}</span>
                        )}
                    </span>
                    <span className="block px-1.5 py-1">
                        <span className="block text-[11px] font-bold text-[#1E293B] truncate">{it.name}</span>
                        <span className="block text-[9px] text-[#94A3B8] truncate">
                            {[it.experimental && '實驗中', !it.flat && '立體效果'].filter(Boolean).join('・') || '\u00a0'}
                        </span>
                    </span>
                </button>
                {it.sample && !classic && (
                    <div className="flex mx-1 mb-1 p-0.5 rounded-lg bg-slate-100">
                        {(['A', 'B'] as const).map(version => (
                            <button type="button" key={version} aria-label={`${it.name} 樣張 ${version === 'A' ? 1 : 2}`}
                                aria-pressed={on && it.sample === version}
                                onClick={() => onChange({
                                    styleIds: on ? cfg.styleIds : [...cfg.styleIds, it.id].slice(-maxPick),
                                    sampleVersions: { ...cfg.sampleVersions, [it.id]: version },
                                })}
                                className={`flex-1 py-1 rounded-md text-[11px] font-semibold ${it.sample === version
                                    ? on ? 'bg-purple-700 text-white' : 'bg-white shadow-sm text-slate-800'
                                    : 'text-slate-500 hover:text-purple-700'}`}>
                                樣張 {version === 'A' ? 1 : 2}
                            </button>
                        ))}
                    </div>
                )}
                <button type="button" onClick={ev => { ev.stopPropagation(); togglePick(it.favKey); }} title={fav ? '取消收藏' : '加入收藏'} aria-label={fav ? '取消收藏' : '加入收藏'}
                    className={`absolute top-1 left-1 w-6 h-6 rounded-full flex items-center justify-center backdrop-blur ${fav ? 'bg-white/90 text-rose-500' : 'bg-black/30 text-white/80 hover:text-white'}`}>
                    <Icon name="favorite" size={14} filled={fav} />
                </button>
                {on && (
                    <span className="pointer-events-none absolute top-1 right-1 w-5 h-5 rounded-full bg-[#AF52DE] text-white text-[10px] font-bold flex items-center justify-center">{idx + 1}</span>
                )}
            </div>
        );
    };

    const modeView: 'auto' | 'compare' | 'one' = entry === 'auto' ? 'auto' : (entry === 'manual' || board) ? 'compare' : 'one';
    const setModeView = (v: 'auto' | 'compare' | 'one') => {
        if (v === 'auto') return onChange({ entry: 'auto' });
        if (v === 'compare') return onChange(board ? {} : { entry: 'manual' });
        onChange({ entry: 'single', classicMode: 'single', classicStyleIds: (cfg.classicStyleIds ?? []).slice(0, 1) });
    };
    const setCompareOutput = (v: 'four' | 'board') => {
        if (v === 'board' && !board) onChange({ entry: 'single', classicMode: 'board2x2', classicStyleIds: cfg.styleIds.slice(0, 4) });
        if (v === 'four' && board) onChange({ entry: 'manual', styleIds: (cfg.classicStyleIds ?? []).slice(0, 4) });
    };
    const finish = cfg.finish ?? DEFAULT_FINISH;
    const advancedCount = (classic ? 0 : techniques.length) + (cfg.refImage && !board ? 1 : 0) + (isDefaultFinish(finish) ? 0 : 1) + (cfg.note?.trim() ? 1 : 0);

    return (
        <div className="flex flex-col gap-4 bg-purple-50/20 p-4 rounded-2xl border border-purple-100/30">
            {/* 文案 */}
            <div>
                <div className={label}>主文案</div>
                <textarea value={cfg.text} onChange={e => onChange({ text: e.target.value })} rows={2}
                    placeholder={cfg.lang === 'en' ? 'e.g. YOHAKU' : cfg.lang === 'ja' ? '例：よはく珈琲' : '例：夏日橘子（換行＝分行）'}
                    className={`${input} resize-none leading-relaxed`} />
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="px-2 py-0.5 rounded-full font-bold bg-slate-100 text-slate-600">
                        {LANG_LABEL[cfg.lang]} · {n} {cfg.lang === 'en' ? '個字母' : '字'}
                    </span>
                    {staleSub && (
                        <span className="px-2 py-0.5 rounded-full font-semibold bg-amber-50 text-amber-800">
                            副標還是「{cfg.subText.length > 18 ? cfg.subText.slice(0, 18) + '…' : cfg.subText}」
                            <button type="button" onClick={() => { onChange({ subText: '' }); setStaleDismissed(true); }} className="ml-1.5 underline">清掉</button>
                            <button type="button" onClick={() => setStaleDismissed(true)} className="ml-1.5 underline">保留</button>
                        </span>
                    )}
                    {lineSuggestion && (
                        <button type="button" onClick={() => onChange({ text: lineSuggestion })}
                            className="px-2 py-0.5 rounded-full font-bold bg-purple-50 text-[#AF52DE] hover:bg-purple-100">
                            建議兩行：{lineSuggestion.replace('\n', '／')}（套用）
                        </button>
                    )}
                </div>
            </div>

            <div className="grid grid-cols-[3fr_2fr] gap-2">
                <div>
                    <div className={label}>語言</div>
                    <Seg value={cfg.lang} options={LANGS.map(l => ({ id: l, label: LANG_LABEL[l] }))} onChange={v => onChange({ lang: v })} />
                </div>
                <div>
                    <div className={label}>排列</div>
                    <Seg value={cfg.layout} options={[{ id: 'horizontal', label: '橫排' }, { id: 'vertical', label: '直排' }]} onChange={v => onChange({ layout: v })} />
                </div>
            </div>

            {/* 起手式：用「會得到什麼」來命名 */}
            <div>
                <div className={label}>怎麼做</div>
                <Seg value={modeView} options={[{ id: 'auto', label: 'AI 提方向' }, { id: 'compare', label: '挑風格比較' }, { id: 'one', label: '專心做一款' }]} onChange={setModeView} />
                <div className="mt-1.5 text-[11px] text-[#64748B] leading-relaxed">
                    {modeView === 'auto' ? 'AI 依用途挑 4 種不同風格，一次出 4 張；挑喜歡的再精修。'
                        : modeView === 'compare' ? '自己挑 1～4 個風格，一次看你的文字套上各個風格的樣子（不足 4 個 AI 會補）。'
                        : '只用一個風格，在下方調張數，同一款多抽幾張挑最好的。'}
                    {entry === 'auto' && ' AI 也可能依用途調整排列。'}
                </div>
            </div>

            {entry === 'auto' ? (
                <div className="flex flex-col gap-2.5 bg-white rounded-2xl border border-[#E9D5FF] p-3">
                    <div>
                        <div className={label}>用途</div>
                        <div className="flex flex-wrap gap-1.5">
                            {USAGE_PRESETS.map(u => (
                                <button key={u.id} type="button" onClick={() => onChange({ usage: u.id })}
                                    className={`px-2.5 py-1 rounded-full text-[12px] font-semibold border transition-all ${cfg.usage === u.id ? 'bg-[#AF52DE] text-white border-[#AF52DE]' : 'bg-white text-[#475569] border-[#E2E8F0] hover:border-[#C4B5FD]'}`}>
                                    {u.label}
                                </button>
                            ))}
                        </div>
                    </div>
                    <div>
                        <div className={label}>一句話描述（選填）</div>
                        <input value={cfg.brief ?? ''} onChange={e => onChange({ brief: e.target.value })} placeholder="例：日式茶館，安靜、有山有海" className={input} />
                    </div>
                    <div className="text-[11px] text-[#64748B] leading-relaxed">
                        AI 會依用途挑 4 款風格，搭配不同造字手法、意象和顏色，按下方按鈕一次生成 4 張。挑一張喜歡的，就能在結果視窗裡繼續精修。
                    </div>
                </div>
            ) : (
                <div className="flex flex-col gap-4 bg-white rounded-2xl border border-[#E9D5FF] p-3">
                    {modeView === 'compare' && (
                        <div>
                            <div className={label}>出圖方式</div>
                            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="出圖方式">
                                {([
                                    { id: 'four', title: '分開 4 張', sub: '每款一張・畫質較好' },
                                    { id: 'board', title: '一張四格圖', sub: '2×2 合成・只花 1 張' },
                                ] as const).map(o => {
                                    const on = (board ? 'board' : 'four') === o.id;
                                    return (
                                        <button key={o.id} type="button" role="radio" aria-checked={on} onClick={() => setCompareOutput(o.id)}
                                            className={`text-left px-3 py-2 rounded-xl border transition-colors ${on ? 'border-[#AF52DE] bg-purple-50/60' : 'border-[#E2E8F0] bg-white hover:border-[#C4B5FD]'}`}>
                                            <span className={`block text-[13px] font-bold ${on ? 'text-[#7E22CE]' : 'text-[#1E293B]'}`}>{o.title}</span>
                                            <span className="block mt-0.5 text-[11px] text-[#64748B]">{o.sub}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* 風格：全部整理成一區，用分類篩選 */}
                    <div className="flex flex-col gap-2">
                        <div className="flex items-baseline justify-between">
                            <div className={`${label} mb-0`}>風格</div>
                            <span className="text-[11px] text-[#64748B]">{maxPick === 1 ? '選 1 個' : `已選 ${selIds.length}／4`}</span>
                        </div>
                        <input value={libQuery} onChange={e => setLibQuery(e.target.value)} placeholder="搜尋：圓潤、書法、星、連筆…" className={input} />
                        <ScrollChipRow className="px-0.5 pb-0.5">
                            {([['all', '全部'], ['picked', '已收藏'], ...TYPOGRAPHY_CATEGORIES.map(c => [c.id, c.label])] as Array<[LibFilter, string]>).map(([f, txt]) => {
                                const cnt = countIn(f);
                                if (cnt === 0 && f !== 'picked') return null;
                                return (
                                    <button key={f} type="button" onClick={() => setLibFilter(f)}
                                        className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-medium ${libFilter === f ? 'bg-[#AF52DE] text-white' : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#EDE9FE]'}`}>
                                        {txt}<span className={libFilter === f ? 'text-white/70' : 'text-[#94A3B8]'}> {cnt}</span>
                                    </button>
                                );
                            })}
                        </ScrollChipRow>
                        {libFilter === 'picked' && visible.length === 0 && (
                            <div className="text-[11px] text-[#64748B] bg-white rounded-lg px-2.5 py-2 border border-dashed border-[#E2E8F0]">
                                還沒有收藏。點卡片左上角的愛心，常用的風格就會集中在這裡。
                            </div>
                        )}
                        <div className="max-h-[340px] overflow-y-auto overscroll-contain -mx-1 px-1 rounded-xl flex flex-col gap-2">
                            <div className="grid grid-cols-3 gap-2">{visible.map(styleCard)}</div>
                        </div>
                    </div>

                    {selectedNames.length > 0 && (
                        <div className="text-[11px] text-[#475569]">
                            已選：{selectedNames.map((nm, i) => <span key={i} className="inline-block mr-1 mb-1 px-2 py-0.5 rounded-full bg-purple-50 text-[#7E22CE] font-semibold">{i + 1}. {nm}</span>)}
                            <button type="button" onClick={() => setSel([])} className="text-[#94A3B8] hover:text-[#475569]">清除</button>
                        </div>
                    )}

                    <div className="h-px bg-[#F1F5F9]" />

                    <div>
                        <div className="flex items-center justify-between mb-1.5">
                            <div className={`${label} mb-0`}>意象符號（選填，會長進筆畫）</div>
                            <button type="button" onClick={() => void onSuggest()} disabled={suggesting}
                                title="依主文案建議意象、主色、點綴色與英文副標（會覆蓋這幾欄）"
                                className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-[#AF52DE] bg-purple-50 hover:bg-purple-100 disabled:opacity-50 border border-purple-100/50">
                                <Icon name={suggesting ? 'progress_activity' : 'auto_awesome'} size={11} className={suggesting ? 'animate-spin' : ''} />
                                {suggesting ? '思考中…' : 'AI 建議'}
                            </button>
                        </div>
                        {suggestMsg && <div className="mb-1 text-[11px] text-[#64748B]">{suggestMsg}</div>}
                        <input value={cfg.motifs} onChange={e => onChange({ motifs: e.target.value })} placeholder="例：橘瓣、氣泡、茶葉" className={input} />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                        <div>
                            <div className={label}>主色</div>
                            <ColorField value={cfg.mainColor} onChange={v => onChange({ mainColor: v })} placeholder="AI 自選" />
                        </div>
                        <div>
                            <div className={label}>點綴色</div>
                            <ColorField value={cfg.accentColor} onChange={v => onChange({ accentColor: v })} placeholder="不指定" />
                        </div>
                    </div>

                    {/* 進階：預設收合 */}
                    <button type="button" onClick={() => setShowAdvanced(v => !v)} aria-expanded={showAdvanced}
                        className={`${label} flex items-center gap-1 hover:text-[#475569] mb-0 self-start`}>
                        {showAdvanced ? '▾' : '▸'} 進階{board ? '：外觀、補充要求' : classic ? '：參考圖、外觀、補充要求' : '：參考圖、造字手法、外觀、補充要求'}
                        {advancedCount > 0 && <span className="ml-1 px-1.5 rounded-full bg-purple-50 text-[#7E22CE] normal-case">已設 {advancedCount} 項</span>}
                    </button>
                    {showAdvanced && (<>
                    {/* 參考圖 */}
                    {!board && <div>
                        <div className={label}>{classic ? '參考圖（選填：想照著做的字體設計）' : '參考圖（選填：草稿、喜歡的字）'}</div>
                        {cfg.refImage ? (
                            <div className="flex items-center gap-2.5">
                                <img src={cfg.refImage} alt="" className="w-16 h-16 object-contain rounded-lg border border-[#E2E8F0] bg-[#F8FAFC]" />
                                <div className="text-[11px] text-[#64748B] flex-1">{classic ? '會照這張的造字手法寫你的文字，上面選的風格不會使用。' : '會參考這張的筆畫和氣質，但不會照抄裡面的字。'}<br />（參考圖不會存進便利貼，關掉面板後要重新上傳）</div>
                                <button type="button" onClick={() => onChange({ refImage: undefined, refRules: undefined })} className="text-[11px] text-[#94A3B8] hover:text-[#475569]">移除</button>
                            </div>
                        ) : (
                            <label className="flex items-center justify-center gap-1.5 py-3 rounded-xl border border-dashed border-[#CBD5E1] text-[12px] font-semibold text-[#64748B] hover:border-[#AF52DE] hover:text-[#AF52DE] cursor-pointer transition-all">
                                ＋ 上傳參考圖
                                <input type="file" accept="image/*" className="hidden" onChange={e => { void onRefFile(e.target.files?.[0]); e.target.value = ''; }} />
                            </label>
                        )}
                        {refError && <div className="mt-1 text-[11px] text-rose-600">{refError}</div>}
                        {classic && cfg.refImage && (refAnalyzing ? (
                            <div className="mt-2 text-[11px] text-[#64748B]">正在看參考圖的造字手法…</div>
                        ) : cfg.refRules?.zh.length ? (
                            <div className="mt-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-2">
                                <div className="text-[11px] font-semibold text-[#475569] mb-1">AI 看出的造字手法（和參考圖不符的請按 ✕ 刪掉）</div>
                                <ul className="flex flex-col gap-1">
                                    {cfg.refRules.zh.map((r, i) => (
                                        <li key={i} className="flex items-start gap-1.5 text-[11.5px] leading-snug text-[#334155]">
                                            <span className="flex-1">{r}</span>
                                            <button type="button" onClick={() => removeRule(i)} aria-label="刪掉這條" className="shrink-0 w-5 h-5 rounded text-[#94A3B8] hover:bg-[#E2E8F0] hover:text-[#475569]">✕</button>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        ) : null)}
                    </div>}

                    {!classic && <fieldset>
                        <legend className={label}>造字手法（可複選）</legend>
                        <div className="flex flex-wrap gap-1.5">
                            {TECHNIQUES.map(t => {
                                const on = techniques.includes(t.id);
                                const next = on ? techniques.filter(id => id !== t.id)
                                    : [...techniques.filter(id => id !== t.excludes), t.id];
                                return (
                                    <button key={t.id} type="button" aria-pressed={on} title={t.zh}
                                        onClick={() => onChange({ techniques: next })}
                                        className="px-2.5 py-1.5 rounded-full text-[12px] font-semibold border border-[#E2E8F0] text-[#475569] hover:border-[#AF52DE] aria-pressed:border-[#7E22CE] aria-pressed:bg-[#7E22CE] aria-pressed:text-white focus-visible:outline-purple-700">
                                        {t.label}
                                    </button>
                                );
                            })}
                        </div>
                        {techniques.length > 0 && (
                            <ul className="mt-1.5 flex flex-col gap-0.5 text-[11px] text-slate-600 leading-relaxed">
                                {TECHNIQUES.filter(t => techniques.includes(t.id)).map(t => <li key={t.id}><b className="text-slate-700">{t.label}</b>：{t.zh}</li>)}
                            </ul>
                        )}
                        {techniques.length === 0 && <p className="mt-1.5 text-[11px] text-slate-500">不選也可以；點一下會顯示它在做什麼。</p>}
                    </fieldset>}

                    <div>
                        <div className="flex items-baseline justify-between">
                            <div className={label}>外觀（選填：顏色、材質、立體）</div>
                            {!isDefaultFinish(finish) && <button type="button" onClick={() => onChange({ finish: undefined })} className="text-[11px] text-[#94A3B8] hover:text-[#475569]">改回平面</button>}
                        </div>
                        <p className="-mt-0.5 mb-1.5 text-[11px] text-[#64748B] leading-relaxed">預設是平面單色。建議先出平面、再到結果視窗套外觀，字形會比較好；這裡選了就會直接做成這個外觀。</p>
                        <div className="flex flex-col gap-2"><FinishPicker finish={finish} onChange={f => onChange({ finish: isDefaultFinish(f) ? undefined : f })} /></div>
                    </div>

                    <div>
                        <div className={label}>補充要求（選填）</div>
                        <input value={cfg.note ?? ''} onChange={e => onChange({ note: e.target.value })} placeholder="例：最後一筆繞回第一個字下方" className={input} />
                    </div>

                    </>)}
                </div>
            )}

            {/* 其他設定（兩種起手式共用） */}
            <button type="button" onClick={() => setShowMore(v => !v)} className={`${label} flex items-center gap-1 hover:text-[#475569] mb-0`}>
                {showMore ? '▾' : '▸'} 副標、背景
                <span className="ml-1 normal-case font-medium text-[#94A3B8] truncate">
                    （{cfg.subText.trim() ? `副標：${cfg.subText.trim().length > 16 ? cfg.subText.trim().slice(0, 16) + '…' : cfg.subText.trim()}` : '無副標'}・{cfg.background === 'transparent' ? '透明' : cfg.background === 'white' ? '純白底' : '純黑底'}）
                </span>
            </button>
            {showMore && (<>
                <div className="grid grid-cols-[1fr_auto] gap-2 items-end">
                    <div>
                        <div className={label}>副標（選填）</div>
                        <input value={cfg.subText} onChange={e => onChange({ subText: e.target.value })} placeholder="例：CITRUS GREEN TEA SODA" className={input} />
                    </div>
                    <select value={cfg.subLang} onChange={e => onChange({ subLang: e.target.value as TypographyLang })}
                        className="text-[12px] bg-white border border-[#E2E8F0] rounded-xl px-2 py-2 focus:outline-none focus:border-[#AF52DE]">
                        {LANGS.map(l => <option key={l} value={l}>{LANG_LABEL[l]}</option>)}
                    </select>
                </div>
                <div>
                    <div className={label}>背景</div>
                    <Seg value={cfg.background} options={[{ id: 'transparent', label: '透明' }, { id: 'white', label: '純白底' }, { id: 'black', label: '純黑底' }]}
                        onChange={v => onChange({ background: v })} />
                    {cfg.background === 'transparent' && (
                        <div className="mt-1 text-[10px] text-[#64748B]">
                            {nativeAlpha ? '此模型直接輸出透明 PNG。' : '此模型不支援原生透明：先畫在純色底，進畫布後自動轉成透明。'}
                        </div>
                    )}
                </div>
                {entry !== 'auto' && (
                    <div>
                        <button type="button" onClick={() => setShowPrompt(v => !v)} className="text-[11px] font-semibold text-[#AF52DE] hover:underline">
                            {showPrompt ? '收起提示詞' : classic ? '查看提示詞' : '查看 4 張的提示詞'}
                        </button>
                        {showPrompt && (
                            <pre className="mt-1.5 max-h-56 overflow-y-auto whitespace-pre-wrap text-[10.5px] leading-relaxed text-[#334155] bg-white border border-[#E2E8F0] rounded-xl p-2.5">{classic ? prompts[0] : prompts.map((p, i) => `── 方案 ${'ABCD'[i]} ──\n${p}`).join('\n\n')}</pre>
                        )}
                    </div>
                )}
            </>)}
        </div>
    );
};
