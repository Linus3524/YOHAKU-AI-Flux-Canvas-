// 生成結果視窗裡的「標準字」延伸列：選一張 → 高清精修／同款變化／微調／換一批
// 延伸一律把選中的那張當參考圖送進模型，確保出來的和你挑的是同一個設計。
import React, { useEffect, useState } from 'react';
import type { TypographyConfig } from '../skills/typography/compiler';
import { nextPalette } from '../skills/typography/proposal';
import { DEFAULT_FINISH, finishLabel, isDefaultFinish, type TypographyFinish } from '../skills/typography/finish';
import { FinishPicker } from './TypographyFinishPicker';

export type TypographyResultAction =
    | { kind: 'hd'; index: number; cell?: number }
    | { kind: 'variants'; index: number; cell?: number }
    | { kind: 'tweak'; index: number; cell?: number; changes: string[]; patch: Partial<TypographyConfig> }
    | { kind: 'finish'; index: number; cell?: number; finish: TypographyFinish }
    | { kind: 'another' };

interface Tweak {
    label: string;
    change: string;
    usesMotif?: boolean;
    weight?: boolean;
}

// 只留看得懂結果的具體修改；抽象的（連筆、延伸、打散…）改由使用者自己寫要改哪個字哪一筆
const TWEAKS: Tweak[] = [
    { label: '筆畫加粗', change: '筆畫整體更粗、更有份量，字形結構不變', weight: true },
    { label: '筆畫變細', change: '筆畫整體更細、更精緻，字形結構不變', weight: true },
    { label: '拿掉裝飾', change: '拿掉筆畫以外的裝飾和小符號，只留字本身' },
];


const chip = (on: boolean) =>
    `px-2.5 py-1 rounded-full text-[12px] font-semibold border transition-all ${on ? 'bg-[#AF52DE] text-white border-[#AF52DE]' : 'bg-white text-[#475569] border-[#E2E8F0] hover:border-[#C4B5FD]'}`;

export const resultLabel = (i: number, total: number) => (total > 1 ? `方案 ${'ABCD'[i] ?? i + 1}` : '');

interface Props {
    cfg: TypographyConfig;
    picked: number;
    total: number;
    busy: boolean;
    /** 「指定一款」：換一批改成用同樣設定再生成 */
    classic?: boolean;
    /** 結果是 2×2 提案板：延伸前要先選一格 */
    board?: boolean;
    /** 提案板四格的風格名稱（左上、右上、左下、右下） */
    cellNames?: string[];
    onAction: (a: TypographyResultAction) => void;
}

export const BOARD_CELLS = ['左上', '右上', '左下', '右下'];

export const TypographyResultPicker: React.FC<Props> = ({ cfg, picked, total, busy, classic, board, cellNames, onAction }) => {
    const [cell, setCell] = useState(0);
    const [tweaks, setTweaks] = useState<Tweak[]>([]);
    const [colors, setColors] = useState<[string, string] | null>(null);
    const [layout, setLayout] = useState(cfg.layout);
    const [free, setFree] = useState('');
    const [tab, setTab] = useState<'edit' | 'finish'>('edit');
    const [finish, setFinish] = useState<TypographyFinish>(DEFAULT_FINISH);
    // 換了一批結果就清掉上次的微調
    useEffect(() => { setCell(0); setTweaks([]); setColors(null); setLayout(cfg.layout); setFree(''); }, [cfg]);

    const changes = [
        ...tweaks.map(t => t.usesMotif ? t.change + '。意象取自' + (cfg.motifs.trim() || '主文案的含義') : t.change),
        ...(colors ? [`配色改成主色 ${colors[0]}、點綴色 ${colors[1]}`] : []),
        ...(layout !== cfg.layout ? [layout === 'vertical' ? '文字改成直排（由上而下）' : '文字改成橫排'] : []),
        ...(free.trim() ? [free.trim()] : []),
    ];
    const toggle = (c: Tweak) => setTweaks(current => {
        if (current.includes(c)) return current.filter(x => x !== c);
        return [...(c.weight ? current.filter(x => !x.weight) : current), c];
    });
    const applyTweak = () => onAction({
        kind: 'tweak', index: picked, cell: board ? cell : undefined, changes,
        patch: { layout, ...(colors ? { mainColor: colors[0], accentColor: colors[1] } : {}) },
    });

    const btn = 'py-2.5 rounded-xl text-[12.5px] font-bold disabled:opacity-50 transition-all';
    const sub = 'block text-[10.5px] font-medium mt-0.5';
    const tabBtn = (on: boolean) => `flex-1 py-1.5 rounded-lg text-[12px] font-semibold transition-all ${on ? 'bg-white text-[#1D1D1F] shadow-sm' : 'text-[#86868B] hover:text-[#1D1D1F]'}`;
    const cellArg = board ? cell : undefined;
    return (
        <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-[#E2E8F0] bg-[#FAFAFB] p-3.5">
            <div className="text-[12px] font-bold text-[#1D1D1F]">
                {total > 1 ? <>用 <span className="text-[#AF52DE]">{resultLabel(picked, total)}</span> 繼續做<span className="font-normal text-[#86868B]">（點上面的圖可換一張）</span></> : '用這張繼續做'}
            </div>
            {board && (
                <div>
                    <div className="text-[11px] font-bold text-[#86868B] mb-1.5">先選要延伸哪一格（會做成單一字標）</div>
                    <div className="grid grid-cols-2 gap-1.5">
                        {BOARD_CELLS.map((c, i) => (
                            <button key={c} type="button" aria-pressed={cell === i} onClick={() => setCell(i)} className={`${chip(cell === i)} text-left truncate`}>
                                {c}{cellNames?.[i] ? `・${cellNames[i]}` : ''}
                            </button>
                        ))}
                    </div>
                </div>
            )}
            <div className="grid grid-cols-3 gap-2">
                <button type="button" disabled={busy} onClick={() => onAction({ kind: 'hd', index: picked, cell: cellArg })}
                    className={`${btn} bg-[#1D1D1F] text-white hover:bg-black`}>高清精修<span className={`${sub} opacity-70`}>同一張放大、修邊・1 張</span></button>
                <button type="button" disabled={busy} onClick={() => onAction({ kind: 'variants', index: picked, cell: cellArg })}
                    className={`${btn} border border-[#E2E8F0] bg-white text-[#1D1D1F] hover:border-[#C4B5FD]`}>同款變化<span className={`${sub} text-[#86868B]`}>設計不變、細節小改・4 張</span></button>
                <button type="button" disabled={busy} onClick={() => onAction({ kind: 'another' })}
                    className={`${btn} border border-[#E2E8F0] bg-white text-[#1D1D1F] hover:border-[#C4B5FD]`}>{classic ? '同設定再生成' : '換一批方向'}<span className={`${sub} text-[#86868B]`}>{classic ? '不參考這張' : '全新提案'}・{classic ? (cfg.classicCount ?? 1) : 4} 張</span></button>
            </div>

            <div className="rounded-xl bg-white border border-[#E2E8F0] p-2.5 flex flex-col gap-2.5">
                <div className="flex gap-1 p-0.5 rounded-xl bg-[#F1F5F9]">
                    <button type="button" aria-pressed={tab === 'edit'} onClick={() => setTab('edit')} className={tabBtn(tab === 'edit')}>修改這張</button>
                    <button type="button" aria-pressed={tab === 'finish'} onClick={() => setTab('finish')} className={tabBtn(tab === 'finish')}>換顏色・材質</button>
                </div>
                {tab === 'edit' && (<>
                    <div>
                        <div className="text-[11px] text-[#64748B] mb-1">寫出要改哪個字、哪一筆（最準）</div>
                        <textarea value={free} onChange={e => setFree(e.target.value)} rows={2}
                            placeholder={'例：「茶」的草字頭換成兩片葉子\n例：「夏」最後一筆往右拉長，托住「日」'}
                            className="w-full resize-none text-[12px] leading-relaxed text-[#1E293B] bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-[#AF52DE]" />
                    </div>
                    <div>
                        <div className="text-[11px] text-[#64748B] mb-1">常用修改（可複選）</div>
                        <div className="flex flex-wrap gap-1.5">
                            {TWEAKS.map(t => (
                                <button key={t.label} type="button" aria-pressed={tweaks.includes(t)} onClick={() => toggle(t)} className={chip(tweaks.includes(t))}>{t.label}</button>
                            ))}
                            <button type="button" onClick={() => setColors(nextPalette({ ...cfg, mainColor: colors?.[0] ?? cfg.mainColor }))} className={`${chip(!!colors)} flex items-center gap-1`}>
                                {colors && <>
                                    <span className="w-3 h-3 rounded-full border border-white/60" style={{ background: colors[0] }} />
                                    <span className="w-3 h-3 rounded-full border border-white/60" style={{ background: colors[1] }} />
                                </>}
                                {colors ? '再換一組配色' : '換一組配色'}
                            </button>
                            {colors && <button type="button" onClick={() => setColors(null)} className="text-[11px] text-[#94A3B8] hover:text-[#475569]">取消配色</button>}
                            {cfg.lang !== 'en' && (
                                <button type="button" onClick={() => setLayout(layout === 'vertical' ? 'horizontal' : 'vertical')} className={chip(layout !== cfg.layout)}>
                                    {cfg.layout === 'vertical' ? '改成橫排' : '改成直排'}
                                </button>
                            )}
                        </div>
                    </div>
                    <button type="button" disabled={busy || changes.length === 0} onClick={applyTweak}
                        className={`${btn} bg-[#AF52DE] text-white hover:bg-[#9B3FCB]`}>
                        {changes.length ? `套用 ${changes.length} 項修改` : '先寫或選要改的地方'}<span className={`${sub} opacity-80`}>生成 1 張</span>
                    </button>
                </>)}
                {tab === 'finish' && (<>
                    <div className="text-[11px] text-[#64748B] -mt-1">字形不動，只換表面的顏色、材質和立體感。</div>
                    <FinishPicker finish={finish} onChange={setFinish} />
                    <button type="button" disabled={busy || isDefaultFinish(finish)}
                        onClick={() => onAction({ kind: 'finish', index: picked, cell: cellArg, finish })}
                        className={`${btn} bg-[#AF52DE] text-white hover:bg-[#9B3FCB]`}>
                        {isDefaultFinish(finish) ? '先選顏色、材質或立體' : `套用：${finishLabel(finish)}`}<span className={`${sub} opacity-80`}>生成 1 張</span>
                    </button>
                </>)}
            </div>
            <div className="text-[10.5px] text-[#86868B] -mt-1">往下做時，選的那張會先自動放進畫布，不會不見。</div>
        </div>
    );
};
