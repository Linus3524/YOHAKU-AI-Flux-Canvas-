// 生成結果視窗裡的「標準字」延伸列：選一張 → 高清精修／同款變化／微調／換一批
// 延伸一律把選中的那張當參考圖送進模型，確保出來的和你挑的是同一個設計。
import React, { useEffect, useState } from 'react';
import type { TypographyConfig } from '../skills/typography/compiler';
import { nextPalette } from '../skills/typography/proposal';

export type TypographyResultAction =
    | { kind: 'hd'; index: number; cell?: number }
    | { kind: 'variants'; index: number; cell?: number }
    | { kind: 'tweak'; index: number; cell?: number; changes: string[]; patch: Partial<TypographyConfig> }
    | { kind: 'another' };

interface Tweak {
    label: string;
    change: string;
    usesMotif?: boolean;
    weight?: boolean;
}

const TWEAKS: Tweak[] = [
    { label: '筆畫連起來', change: '把前字末筆接進下一字的起筆，形成連續的筆路' },
    { label: '延伸一筆', change: '選一個主筆，大幅延伸到相鄰字的留白中' },
    { label: '更抽象', change: '將重複的部件合併成幾何形塊，只留下辨識所需的轉折和開口' },
    { label: '把一個點換成意象', change: '把一個點換成意象，沿原筆路接合，字外不另加插圖', usesMotif: true },
    { label: '打散方塊', change: '打散方塊結構，讓字有大有小、高低錯落，輪廓彼此嵌合' },
    { label: '粗一點', change: '筆畫整體更粗、更有份量', weight: true },
    { label: '細一點', change: '筆畫整體更細、更精緻', weight: true },
    { label: '更簡潔', change: '減少裝飾，更簡潔俐落' },
    { label: '意象多一點', change: '意象符號更明顯' },
    { label: '手感一點', change: '加入手寫筆觸的溫度' },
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
    return (
        <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-[#E9D5FF] bg-purple-50/30 p-3.5">
            <div className="text-[12px] font-bold text-[#1D1D1F]">
                {total > 1 ? <>點選喜歡的那張（目前選：<span className="text-[#AF52DE]">{resultLabel(picked, total)}</span>），再往下做</> : '用這張繼續往下做'}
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
                <button type="button" disabled={busy} onClick={() => onAction({ kind: 'hd', index: picked, cell: board ? cell : undefined })}
                    className={`${btn} bg-[#1D1D1F] text-white hover:bg-black`}>高清精修<span className="block text-[10px] font-medium opacity-70">生成 1 張</span></button>
                <button type="button" disabled={busy} onClick={() => onAction({ kind: 'variants', index: picked, cell: board ? cell : undefined })}
                    className={`${btn} border border-[#E2E8F0] bg-white text-[#1D1D1F] hover:border-[#C4B5FD]`}>同款變化<span className="block text-[10px] font-medium text-[#86868B]">生成 4 張</span></button>
                <button type="button" disabled={busy} onClick={() => onAction({ kind: 'another' })}
                    className={`${btn} border border-[#E2E8F0] bg-white text-[#1D1D1F] hover:border-[#C4B5FD]`}>{classic ? '同設定再生成' : '換一批方向'}<span className="block text-[10px] font-medium text-[#86868B]">生成 {classic ? (cfg.classicCount ?? 1) : 4} 張</span></button>
            </div>

            <div className="flex flex-col gap-2 rounded-xl bg-white border border-[#E2E8F0] p-2.5">
                <div className="text-[11px] font-bold text-[#86868B]">微調這張（可複選）</div>
                <div className="flex flex-wrap gap-1.5">
                    {TWEAKS.map(t => (
                        <button key={t.label} type="button" aria-pressed={tweaks.includes(t)} onClick={() => toggle(t)} className={chip(tweaks.includes(t))}>{t.label}</button>
                    ))}
                    <button type="button" onClick={() => setColors(nextPalette({ ...cfg, mainColor: colors?.[0] ?? cfg.mainColor }))} className={`${chip(!!colors)} flex items-center gap-1`}>
                        {colors && <>
                            <span className="w-3 h-3 rounded-full border border-white/60" style={{ background: colors[0] }} />
                            <span className="w-3 h-3 rounded-full border border-white/60" style={{ background: colors[1] }} />
                        </>}
                        {colors ? '再換一組配色' : '換配色'}
                    </button>
                    {colors && <button type="button" onClick={() => setColors(null)} className="text-[11px] text-[#94A3B8] hover:text-[#475569]">取消配色</button>}
                    {cfg.lang !== 'en' && (
                        <button type="button" onClick={() => setLayout(layout === 'vertical' ? 'horizontal' : 'vertical')} className={chip(layout !== cfg.layout)}>
                            {cfg.layout === 'vertical' ? '改橫排' : '改直排'}
                        </button>
                    )}
                </div>
                <input value={free} onChange={e => setFree(e.target.value)} placeholder="或自己寫：例「茶字的草字頭換成葉子」"
                    className="w-full text-[12px] text-[#1E293B] bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-[#AF52DE]" />
                <button type="button" disabled={busy || changes.length === 0} onClick={applyTweak}
                    className={`${btn} bg-[#AF52DE] text-white hover:bg-[#9B3FCB]`}>
                    {changes.length ? `套用 ${changes.length} 項修改` : '先選要改的地方'}<span className="block text-[10px] font-medium opacity-80">生成 1 張</span>
                </button>
            </div>
            <div className="text-[10.5px] text-[#86868B] -mt-1">延伸時會把你選的那張當參考圖，並先自動放進畫布，不會不見。</div>
        </div>
    );
};
