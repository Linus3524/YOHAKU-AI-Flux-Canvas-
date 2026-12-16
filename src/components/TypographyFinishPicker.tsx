// 標準字「外觀」選擇：顏色、立體、材質（結果視窗與面板進階共用）
import { ScrollChipRow } from './ScrollChipRow';
import React, { useState } from 'react';
import { FINISH_COLORS, FINISH_DEPTHS, FINISH_MATERIALS, MATERIAL_GROUPS, type MaterialGroup, type TypographyFinish } from '../skills/typography/finish';

const chip = (on: boolean) =>
    `px-2.5 py-1 rounded-full text-[12px] font-semibold border transition-all ${on ? 'bg-[#AF52DE] text-white border-[#AF52DE]' : 'bg-white text-[#475569] border-[#E2E8F0] hover:border-[#C4B5FD]'}`;

export const FinishPicker: React.FC<{ finish: TypographyFinish; onChange: (f: TypographyFinish) => void }> = ({ finish, onChange }) => {
    const [matGroup, setMatGroup] = useState<MaterialGroup>(() => FINISH_MATERIALS.find(m => m.id === finish.material)?.group ?? 'common');
    const setFinish = (fn: (f: TypographyFinish) => TypographyFinish) => onChange(fn(finish));
    return (<>
                    <div className="grid grid-cols-2 gap-2">
                        <div>
                            <div className="text-[11px] text-[#64748B] mb-1">顏色</div>
                            <div className="flex gap-1">
                                {FINISH_COLORS.map(c => (
                                    <button key={c.id} type="button" aria-pressed={finish.color === c.id} onClick={() => setFinish(f => ({ ...f, color: c.id }))} className={chip(finish.color === c.id)}>{c.label}</button>
                                ))}
                            </div>
                        </div>
                        <div>
                            <div className="text-[11px] text-[#64748B] mb-1">立體</div>
                            <div className="flex gap-1">
                                {FINISH_DEPTHS.map(d => (
                                    <button key={d.id} type="button" aria-pressed={finish.depth === d.id} onClick={() => setFinish(f => ({ ...f, depth: d.id }))} className={chip(finish.depth === d.id)}>{d.label}</button>
                                ))}
                            </div>
                        </div>
                    </div>
                    <div>
                        <div className="flex items-baseline justify-between mb-1">
                            <span className="text-[11px] text-[#64748B]">材質</span>
                            {finish.material !== 'none' && <button type="button" onClick={() => setFinish(f => ({ ...f, material: 'none' }))} className="text-[11px] text-[#94A3B8] hover:text-[#475569]">不加材質</button>}
                        </div>
                        <ScrollChipRow className="px-0.5 pb-1">
                            {MATERIAL_GROUPS.map(g => (
                                <button key={g.id} type="button" onClick={() => setMatGroup(g.id)}
                                    className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-medium ${matGroup === g.id ? 'bg-[#1D1D1F] text-white' : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#EDE9FE]'}`}>
                                    {g.label}
                                </button>
                            ))}
                        </ScrollChipRow>
                        <div className="flex flex-wrap gap-1.5 max-h-[132px] overflow-y-auto">
                            {FINISH_MATERIALS.filter(mt => mt.group === matGroup).map(mt => (
                                <button key={mt.id} type="button" title={mt.zh} aria-pressed={finish.material === mt.id}
                                    onClick={() => setFinish(f => ({ ...f, material: f.material === mt.id ? 'none' : mt.id }))} className={chip(finish.material === mt.id)}>
                                    {mt.label}
                                </button>
                            ))}
                        </div>
                        {finish.material !== 'none' && (
                            <p className="mt-1 text-[11px] text-[#64748B] leading-relaxed">{FINISH_MATERIALS.find(mt => mt.id === finish.material)?.zh}</p>
                        )}
                    </div>
    </>);
};
