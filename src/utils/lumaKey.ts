// 亮度反混合（luma key）：把純黑底／純白底上的字標轉成真透明圖層
//
// 合成模型 C = α·F + (1−α)·B，B 是已知的純黑或純白底：
//   黑底 (B=0)   ：α = max(C)，F = C / α        —— 白字、發光、飛白的半透明都會保留
//   白底 (B=255) ：α = max(255−C) / 255，F = (C − (1−α)·255) / α
// 跟 NB3 拆層的「反推底色再扣除」是同一套數學，只是底色已知。
//
// 用在「模型沒有原生透明」時的備援（例如 Qwen、Seedream 舊版、FLUX）。

const NOISE_FLOOR = 10;   // 底色附近的雜訊（紙紋、壓縮噪點）直接歸零
// 與底色差距超過這個值就視為完全不透明。反混合本身無法分辨「深綠 100%」和「更深的綠 90%」，
// 字標多半是實心色塊，所以偏向不透明；只有貼近底色的抗鋸齒邊、光暈、飛白才保留半透明。
const SOLID_CEIL = 160;

function loadImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('圖片讀取失敗'));
        img.src = src;
    });
}

/** 判斷圖片四邊是不是接近純黑或純白（決定要用哪種反混合） */
export async function detectPlate(src: string): Promise<'black' | 'white' | null> {
    const img = await loadImage(src);
    const S = 128;
    const c = document.createElement('canvas');
    c.width = S; c.height = S;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, S, S);
    const d = g.getImageData(0, 0, S, S).data;
    let dark = 0, light = 0, n = 0;
    for (let i = 0; i < S; i++) {
        for (const [x, y] of [[i, 0], [i, S - 1], [0, i], [S - 1, i]]) {
            const p = (y * S + x) * 4;
            if (d[p + 3] < 200) continue;
            const v = Math.max(d[p], d[p + 1], d[p + 2]);
            const m = Math.min(d[p], d[p + 1], d[p + 2]);
            if (v < 40) dark++;
            if (m > 215) light++;
            n++;
        }
    }
    if (!n) return null;
    if (dark / n > 0.85) return 'black';
    if (light / n > 0.85) return 'white';
    return null;
}

/** 純黑／純白底 → 透明 PNG（dataURL） */
export async function lumaKeyToTransparent(src: string, plate: 'black' | 'white'): Promise<string> {
    const img = await loadImage(src);
    const W = img.naturalWidth, H = img.naturalHeight;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0);
    const id = g.getImageData(0, 0, W, H);
    const d = id.data;
    const span = SOLID_CEIL - NOISE_FLOOR;
    for (let p = 0; p < d.length; p += 4) {
        const r = d[p], gr = d[p + 1], b = d[p + 2];
        // 與底色的距離（0 = 底色，255 = 離底色最遠）
        const dist = plate === 'black' ? Math.max(r, gr, b) : 255 - Math.min(r, gr, b);
        if (dist <= NOISE_FLOOR) { d[p + 3] = 0; continue; }
        const a = Math.min(1, (dist - NOISE_FLOOR) / span);
        if (a >= 1) { d[p + 3] = 255; continue; }
        // 反推前景色：F = (C − (1−α)·B) / α
        const bg = plate === 'black' ? 0 : 255;
        const un = (v: number) => Math.max(0, Math.min(255, Math.round((v - (1 - a) * bg) / a)));
        d[p] = un(r); d[p + 1] = un(gr); d[p + 2] = un(b);
        d[p + 3] = Math.round(a * 255);
    }
    g.putImageData(id, 0, 0);
    return c.toDataURL('image/png');
}
