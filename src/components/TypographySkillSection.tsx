// 設計大師「標準字設計」分頁的專用介面：文案、語言、風格卡（審美 DNA＋通用）、模式、底色、提示詞預覽
import React, { useEffect, useMemo, useState } from 'react';
import {
    LANG_LABEL, countGlyphs, glyphCountAdvice, riskyGlyphs, suggestLineBreak, type TypographyLang,
} from '../skills/typography/glyphLock';
import { TYPOGRAPHY_STYLES, TYPOGRAPHY_CATEGORIES, type TypographyStyle } from '../skills/typography/styles';
import { DNA_CARDS, DNA_THUMBS, likedThumbUrl } from '../skills/typography/dnaCards';
import {
    compileTypographyPrompt, getTypographyStyle, modelWarnings, type TypographyConfig,
} from '../skills/typography/compiler';
import {
    LIBRARY_SOURCE_LABEL, libraryStyleId, loadTypographyLibrary, readPicks, searchLibrary, writePick,
    type LibraryEntry, type PickMap,
} from '../skills/typography/library';

type LibSource = 'picked' | 'liked' | 'sucai' | 'all';
const LIB_PAGE = 30;

interface Props {
    config: TypographyConfig;
    onChange: (patch: Partial<TypographyConfig>) => void;
    model: string;
    nativeAlpha: boolean;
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
            {value && <button type="button" onClick={() => onChange('')} className="text-[11px] text-gray-400 hover:text-gray-600">✕</button>}
        </div>
    );
}

export const TypographySkillSection: React.FC<Props> = ({ config: cfg, onChange, model, nativeAlpha }) => {
    const [showGeneric, setShowGeneric] = useState(false);
    const [showPrompt, setShowPrompt] = useState(false);

    // 風格庫（讚過 73＋素材集市 218）：一進分頁就載入，確保上次選的 lib:xxx 在生成前已註冊
    const [lib, setLib] = useState<LibraryEntry[] | null>(null);
    const [libLoaded, setLibLoaded] = useState(0); // 載入完成後觸發提示詞重算
    const [picks, setPicks] = useState<PickMap>(() => readPicks());
    const [libOpen, setLibOpen] = useState(() => cfg.styleIds.some(id => id.startsWith('lib:')));
    const [libSrc, setLibSrc] = useState<LibSource>(() => (Object.values(readPicks()).includes('y') ? 'picked' : 'liked'));
    const [libCat, setLibCat] = useState('全部');
    const [libQuery, setLibQuery] = useState('');
    const [libLimit, setLibLimit] = useState(LIB_PAGE);
    useEffect(() => {
        let alive = true;
        loadTypographyLibrary().then(l => { if (alive) { setLib(l); setLibLoaded(v => v + 1); } }).catch(() => {});
        // 校正頁在另一個分頁勾選時同步
        const sync = () => setPicks(readPicks());
        window.addEventListener('storage', sync);
        window.addEventListener('focus', sync);
        return () => { alive = false; window.removeEventListener('storage', sync); window.removeEventListener('focus', sync); };
    }, []);
    const inSrc = (e: LibraryEntry, src: LibSource) => src === 'all' || (src === 'picked' ? picks[e.id] === 'y' : e.src === src);
    const libVisible = useMemo(() => {
        if (!lib) return [];
        return searchLibrary(lib.filter(e => inSrc(e, libSrc) && (libCat === '全部' || e.category === libCat)), libQuery);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [lib, libSrc, libCat, libQuery, picks]);
    const libCats = useMemo(() => (lib ? ['全部', ...Array.from(new Set(lib.filter(e => inSrc(e, libSrc)).map(e => e.category)))] : ['全部']),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [lib, libSrc, picks]);
    const togglePick = (id: string) => setPicks(writePick(id, picks[id] === 'y' ? null : 'y'));

    const n = countGlyphs(cfg.text, cfg.lang);
    const advice = glyphCountAdvice(n, cfg.lang);
    const risky = riskyGlyphs(cfg.text, cfg.lang);
    const lineSuggestion = suggestLineBreak(cfg.text, cfg.lang);
    const warnings = useMemo(() => modelWarnings(cfg, model), [cfg, model]);
    const prompt = useMemo(() => (showPrompt ? compileTypographyPrompt(cfg, model, nativeAlpha) : ''),
        // libLoaded：風格庫載入後要重算（lib:xxx 這時才找得到）
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [showPrompt, cfg, model, nativeAlpha, libLoaded]);
    const selectedNames = cfg.styleIds.map(id => getTypographyStyle(id)?.name).filter(Boolean) as string[];
    const maxPick = cfg.mode === 'board2x2' ? 4 : 1;

    const toggleStyle = (id: string) => {
        if (maxPick === 1) return onChange({ styleIds: [id] });
        const has = cfg.styleIds.includes(id);
        if (has) return onChange({ styleIds: cfg.styleIds.filter(x => x !== id) });
        onChange({ styleIds: [...cfg.styleIds, id].slice(-maxPick) });
    };

    const card = (s: TypographyStyle) => {
        const idx = cfg.styleIds.indexOf(s.id);
        const on = idx >= 0;
        const thumbs = s.dna ? DNA_THUMBS[s.dna] : undefined;
        const langOk = s.langs.includes(cfg.lang);
        return (
            <button key={s.id} type="button" onClick={() => toggleStyle(s.id)} title={s.desc}
                className={`relative text-left rounded-xl border overflow-hidden transition-all ${on ? 'border-[#AF52DE] ring-2 ring-[#AF52DE]/25' : 'border-[#E2E8F0] hover:border-[#C4B5FD]'} ${langOk ? '' : 'opacity-50'}`}>
                {thumbs && (
                    <div className="grid grid-cols-3 gap-px bg-black">
                        {thumbs.map(t => <img key={t} src={likedThumbUrl(t)} alt="" loading="lazy" className="w-full aspect-square object-cover" />)}
                    </div>
                )}
                <div className="px-2 py-1.5 bg-white">
                    <div className="flex items-center gap-1">
                        <span className="text-[12px] font-bold text-[#1E293B] truncate">{s.name}</span>
                        {s.tier === 'experimental' && <span className="text-[9px] px-1 rounded bg-amber-50 text-amber-600 font-bold shrink-0">實驗</span>}
                        {!s.flat && <span className="text-[9px] px-1 rounded bg-slate-100 text-slate-500 font-bold shrink-0">非平面</span>}
                    </div>
                    <div className="text-[10px] text-[#64748B] leading-snug line-clamp-2">{s.desc}</div>
                </div>
                {on && maxPick > 1 && (
                    <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-[#AF52DE] text-white text-[10px] font-bold flex items-center justify-center">{idx + 1}</span>
                )}
            </button>
        );
    };

    const libCard = (e: LibraryEntry) => {
        const sid = libraryStyleId(e);
        const idx = cfg.styleIds.indexOf(sid);
        const on = idx >= 0;
        const fav = picks[e.id] === 'y';
        return (
            <div key={e.id} role="button" tabIndex={0} onClick={() => toggleStyle(sid)} onKeyDown={ev => { if (ev.key === 'Enter') toggleStyle(sid); }}
                title={e.prompt}
                className={`relative rounded-xl border overflow-hidden cursor-pointer transition-all bg-white ${on ? 'border-[#AF52DE] ring-2 ring-[#AF52DE]/25' : 'border-[#E2E8F0] hover:border-[#C4B5FD]'}`}>
                {e.thumb
                    ? <img src={e.thumb} alt="" loading="lazy" className="w-full aspect-square object-cover bg-black" />
                    : <div className="w-full aspect-square bg-slate-100" />}
                <div className="px-1.5 py-1">
                    <div className="text-[11px] font-bold text-[#1E293B] truncate">{e.title || e.id}</div>
                    <div className="text-[9px] text-[#94A3B8] truncate">{LIBRARY_SOURCE_LABEL[e.src]}{e.flat ? '' : '・非平面'}</div>
                </div>
                <button type="button" onClick={ev => { ev.stopPropagation(); togglePick(e.id); }} title={fav ? '取消精選' : '加入精選'}
                    className={`absolute top-1 left-1 w-6 h-6 rounded-full text-[13px] flex items-center justify-center backdrop-blur ${fav ? 'bg-white/90 text-rose-500' : 'bg-black/30 text-white/80 hover:text-white'}`}>
                    {fav ? '♥' : '♡'}
                </button>
                {on && (
                    <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-[#AF52DE] text-white text-[10px] font-bold flex items-center justify-center">{maxPick > 1 ? idx + 1 : '✓'}</span>
                )}
            </div>
        );
    };

    return (
        <div className="flex flex-col gap-4 bg-purple-50/20 p-4 rounded-2xl border border-purple-100/30">
            {/* 文案 */}
            <div>
                <div className={label}>主文案</div>
                <textarea value={cfg.text} onChange={e => onChange({ text: e.target.value })} rows={2}
                    placeholder={cfg.lang === 'en' ? 'e.g. YOHAKU' : cfg.lang === 'ja' ? '例：よはく珈琲' : '例：夏日橘子（換行＝分行）'}
                    className={`${input} resize-none leading-relaxed`} />
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className={`px-2 py-0.5 rounded-full font-bold ${advice.level === 'ok' ? 'bg-emerald-50 text-emerald-700' : advice.level === 'warn' ? 'bg-amber-50 text-amber-700' : 'bg-gray-100 text-gray-500'}`}>
                        {LANG_LABEL[cfg.lang]} · {advice.text}
                    </span>
                    {lineSuggestion && (
                        <button type="button" onClick={() => onChange({ text: lineSuggestion })}
                            className="px-2 py-0.5 rounded-full font-bold bg-purple-50 text-[#AF52DE] hover:bg-purple-100">
                            建議兩行：{lineSuggestion.replace('\n', '／')}（套用）
                        </button>
                    )}
                </div>
                {risky.length > 0 && (
                    <div className="mt-1.5 text-[11px] text-amber-700 bg-amber-50/70 rounded-lg px-2.5 py-1.5 leading-relaxed">
                        易錯字：{risky.map(r => `「${r.ch}」常被畫成「${r.ja !== r.ch ? r.ja : r.sc}」`).join('、')}。提示詞已逐字鎖定，生成後請再確認。
                    </div>
                )}
            </div>

            <div>
                <div className={label}>語言</div>
                <Seg value={cfg.lang} options={LANGS.map(l => ({ id: l, label: LANG_LABEL[l] }))} onChange={v => onChange({ lang: v })} />
            </div>

            {/* 副標 */}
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
                <div className={label}>意象符號（選填，會長進筆畫）</div>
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

            <div className="grid grid-cols-2 gap-2">
                <div>
                    <div className={label}>模式</div>
                    <Seg value={cfg.mode} options={[{ id: 'single', label: '單一字標' }, { id: 'board2x2', label: '2×2 提案' }]}
                        onChange={v => onChange({ mode: v, styleIds: v === 'single' ? cfg.styleIds.slice(0, 1) : cfg.styleIds })} />
                </div>
                <div>
                    <div className={label}>排列</div>
                    <Seg value={cfg.layout} options={[{ id: 'horizontal', label: '橫排' }, { id: 'vertical', label: '直排' }]} onChange={v => onChange({ layout: v })} />
                </div>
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

            {/* 風格卡 */}
            <div>
                <div className={`${label} flex items-center justify-between`}>
                    <span>我的審美 DNA {maxPick > 1 ? `（可選 ${maxPick} 個，不足會自動補）` : ''}</span>
                    <a href="/docs/typography/dna-review.html" target="_blank" rel="noreferrer" className="normal-case font-semibold text-[#AF52DE] hover:underline">校正 DNA →</a>
                </div>
                <div className="grid grid-cols-2 gap-2">{DNA_CARDS.map(card)}</div>
            </div>

            {/* 風格庫：讚過 73＋素材集市 218，可搜尋、分類、♥ 精選 */}
            <div>
                <button type="button" onClick={() => setLibOpen(v => !v)} className={`${label} flex items-center gap-1 hover:text-[#475569]`}>
                    {libOpen ? '▾' : '▸'} 風格庫（{lib ? lib.length : '載入中'}）・精選 ♥ {Object.values(picks).filter(v => v === 'y').length}
                </button>
                {libOpen && (
                    <div className="flex flex-col gap-2">
                        <div className="flex flex-wrap gap-1">
                            {(['picked', 'liked', 'sucai', 'all'] as LibSource[]).map(src => {
                                const n = lib ? lib.filter(e => inSrc(e, src)).length : 0;
                                const txt = src === 'picked' ? '♥ 精選' : src === 'all' ? '全部' : LIBRARY_SOURCE_LABEL[src];
                                return (
                                    <button key={src} type="button" onClick={() => { setLibSrc(src); setLibCat('全部'); setLibLimit(LIB_PAGE); }}
                                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${libSrc === src ? 'bg-[#AF52DE] text-white border-[#AF52DE]' : 'bg-white text-[#475569] border-[#E2E8F0] hover:border-[#C4B5FD]'}`}>
                                        {txt}（{n}）
                                    </button>
                                );
                            })}
                        </div>
                        <div className="grid grid-cols-[1fr_auto] gap-2">
                            <input value={libQuery} onChange={e => { setLibQuery(e.target.value); setLibLimit(LIB_PAGE); }} placeholder="搜尋：圓潤、書法、星、連筆…" className={input} />
                            <select value={libCat} onChange={e => { setLibCat(e.target.value); setLibLimit(LIB_PAGE); }}
                                className="max-w-[150px] text-[12px] bg-white border border-[#E2E8F0] rounded-xl px-2 py-2 focus:outline-none focus:border-[#AF52DE]">
                                {libCats.map(c => <option key={c} value={c}>{c === '全部' ? '全部分類' : c}</option>)}
                            </select>
                        </div>
                        {libSrc === 'picked' && libVisible.length === 0 && (
                            <div className="text-[11px] text-[#64748B] bg-white rounded-lg px-2.5 py-2 border border-dashed border-[#E2E8F0]">
                                還沒有精選。點卡片左上角的 ♡ 收藏，或到「校正 DNA」頁一次勾選。
                            </div>
                        )}
                        <div className="grid grid-cols-3 gap-2">{libVisible.slice(0, libLimit).map(libCard)}</div>
                        {libVisible.length > libLimit && (
                            <button type="button" onClick={() => setLibLimit(v => v + LIB_PAGE)} className="text-[11px] font-semibold text-[#AF52DE] hover:underline self-center">
                                顯示更多（還有 {libVisible.length - libLimit}）
                            </button>
                        )}
                    </div>
                )}
            </div>

            <div>
                <button type="button" onClick={() => setShowGeneric(v => !v)} className={`${label} flex items-center gap-1 hover:text-[#475569]`}>
                    {showGeneric ? '▾' : '▸'} 通用風格（{TYPOGRAPHY_STYLES.length}）
                </button>
                {showGeneric && TYPOGRAPHY_CATEGORIES.map(cat => {
                    const list = TYPOGRAPHY_STYLES.filter(s => s.category === cat.id);
                    if (!list.length) return null;
                    return (
                        <div key={cat.id} className="mb-2">
                            <div className="text-[10px] font-bold text-[#94A3B8] mb-1">{cat.label}</div>
                            <div className="grid grid-cols-2 gap-2">{list.map(card)}</div>
                        </div>
                    );
                })}
            </div>

            {selectedNames.length > 0 && (
                <div className="text-[11px] text-[#475569]">
                    已選風格：{selectedNames.map((nm, i) => <span key={i} className="inline-block mr-1 mb-1 px-2 py-0.5 rounded-full bg-purple-50 text-[#7E22CE] font-semibold">{maxPick > 1 ? `${i + 1}. ` : ''}{nm}</span>)}
                </div>
            )}

            {warnings.length > 0 && (
                <div className="text-[11px] text-amber-700 bg-amber-50/70 rounded-lg px-2.5 py-1.5 leading-relaxed">
                    {warnings.map(w => <div key={w}>⚠️ {w}</div>)}
                </div>
            )}

            <div>
                <button type="button" onClick={() => setShowPrompt(v => !v)} className="text-[11px] font-semibold text-[#AF52DE] hover:underline">
                    {showPrompt ? '收起提示詞' : '查看編譯後的提示詞'}
                </button>
                {showPrompt && (
                    <pre className="mt-1.5 max-h-56 overflow-y-auto whitespace-pre-wrap text-[10.5px] leading-relaxed text-[#334155] bg-white border border-[#E2E8F0] rounded-xl p-2.5">{prompt}</pre>
                )}
            </div>
        </div>
    );
};
