// 橫向捲動的標籤列（行為比照設計大師分頁列）：點標籤會把它捲到中間、露出旁邊被遮住的；
// 滑鼠滾輪轉成左右捲動；兩側另有箭頭。
import React, { useCallback, useEffect, useRef, useState } from 'react';

export const ScrollChipRow: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => {
    const ref = useRef<HTMLDivElement>(null);
    const [edge, setEdge] = useState({ left: false, right: false });
    const update = useCallback(() => {
        const el = ref.current; if (!el) return;
        setEdge({ left: el.scrollLeft > 2, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 });
    }, []);
    useEffect(() => {
        const el = ref.current; if (!el) return;
        update();
        // 直向滾輪 → 橫向捲動（React 的 onWheel 是 passive，無法 preventDefault，改用原生事件）
        const onWheel = (e: WheelEvent) => {
            if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || el.scrollWidth <= el.clientWidth) return;
            const atStart = el.scrollLeft <= 0 && e.deltaY < 0, atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1 && e.deltaY > 0;
            if (atStart || atEnd) return; // 到底了就讓外層照常上下捲
            e.preventDefault();
            el.scrollLeft += e.deltaY;
        };
        el.addEventListener('wheel', onWheel, { passive: false });
        const ro = new ResizeObserver(update); ro.observe(el);
        return () => { el.removeEventListener('wheel', onWheel); ro.disconnect(); };
    }, [update]);
    useEffect(update);
    const go = (dir: number) => ref.current?.scrollBy({ left: dir * Math.max(120, (ref.current?.clientWidth ?? 200) * 0.6), behavior: 'smooth' });
    const arrow = (dir: number, show: boolean) => show && (
        <button type="button" aria-label={dir < 0 ? '往左' : '往右'} onClick={() => go(dir)}
            className={`absolute top-1/2 -translate-y-1/2 ${dir < 0 ? 'left-0' : 'right-0'} z-10 w-6 h-6 rounded-full bg-white border border-[#E2E8F0] shadow-sm flex items-center justify-center text-[#475569] hover:text-[#1D1D1F] hover:border-[#C4B5FD]`}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">{dir < 0 ? <polyline points="15 18 9 12 15 6" /> : <polyline points="9 18 15 12 9 6" />}</svg>
        </button>
    );
    return (
        <div className="relative">
            {edge.left && <div className="pointer-events-none absolute left-0 top-0 bottom-0 w-8 z-[5] bg-gradient-to-r from-white to-transparent" />}
            {edge.right && <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-8 z-[5] bg-gradient-to-l from-white to-transparent" />}
            {arrow(-1, edge.left)}
            {arrow(1, edge.right)}
            <div ref={ref} onScroll={update}
                onClickCapture={e => (e.target as HTMLElement).closest('button')?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' })}
                className={`flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${className}`}>
                {children}
            </div>
        </div>
    );
};
