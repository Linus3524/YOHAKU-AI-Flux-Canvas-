// 在專案根目錄執行 node scripts/typography/check-letterforms.mjs，不需要金鑰，也不會生圖。
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createServer } from 'vite';

const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
});
const load = name => server.ssrLoadModule(`/src/skills/typography/${name}.ts`);

try {
    const { TYPOGRAPHY_STYLES, genericThumbUrl } = await load('styles');
    const { TECHNIQUES } = await load('techniques');
    const {
        TYPOGRAPHY_DEFAULT_CONFIG, compileProposalJobs, compileRefineJobs, persistableTypography,
    } = await load('compiler');
    const { applyProposal, fallbackPlan, parseProposal } = await load('proposal');
    const { loadTypographyLibrary } = await load('library');
    const cfg = { ...TYPOGRAPHY_DEFAULT_CONFIG, text: '山海日常', background: 'white' };
    const jobs = (patch, model = 'nano-banana-3') => compileProposalJobs({ ...cfg, ...patch }, model, true);

    assert.equal(TYPOGRAPHY_STYLES.length, 26);
    assert.equal(new Set(TYPOGRAPHY_STYLES.map(s => s.id)).size, 26);
    for (const s of TYPOGRAPHY_STYLES) {
        assert.ok(s.sampleText && existsSync('public' + genericThumbUrl(s.id)), s.id);
        for (const [model, lang, lock, freedom] of [
            ['nano-banana-3', 'en', 'TEXT LOCK', 'Draw from scratch'],
            ['seedream', 'zh', '唯一的主文字', '從空白起稿'],
        ]) {
            const first = patch => jobs({ styleIds: [s.id], ...patch }, model)[0].prompt;
            const prompt = first({ techniques: undefined });
            assert.ok(prompt.startsWith(s.construction[lang]), s.id);
            assert.ok(prompt.indexOf(freedom) > 0 && prompt.indexOf(freedom) < prompt.indexOf(lock));
            if (s.finish) {
                assert.ok(s.construction[lang].length > s.finish[lang].length);
                assert.ok(prompt.indexOf(s.finish[lang]) > prompt.indexOf(lock));
            }
            assert.ok(prompt.indexOf('Background:') > prompt.indexOf(lock));
            for (const t of TECHNIQUES) {
                assert.ok(!prompt.includes(t[lang]));
                assert.ok(first({ techniques: [t.id] }).includes(t[lang]));
            }
        }
    }

    const { glyphLockZh, glyphLockEn } = await load('glyphLock');
    for (const lock of [glyphLockZh, glyphLockEn]) {
        const text = lock('綠貓年終祭', 'zh-Hant');
        assert.doesNotMatch(text, /緑|绿|猫|终/);
        assert.match(text, /豸部|beast radical/);
        assert.match(text, /糸部|silk radical/);
        assert.doesNotMatch(lock('泡泡星球', 'zh-Hant'), /each character appears exactly once|每個字只出現一次/i);
    }
    const styleIds = ['rounded-pop', 'minimal-sans', 'pixel-grid', 'brush-run'];
    assert.match(jobs({ styleIds })[0].prompt, /2 tightly stacked lines/);
    assert.match(jobs({ styleIds, layout: 'vertical' })[0].prompt, /vertically/);
    assert.match(jobs({ styleIds, text: '山\n海日常' })[0].prompt, /line 1 = 「山」/);
    const manual = { entry: 'manual', styleIds, sampleVersions: { 'rounded-pop': 'B' } };
    for (const model of ['nano-banana-3', 'seedream-v5.5', 'qwen-image-3-pro']) {
        const batch = jobs(manual, model);
        assert.equal(batch[0].styleRefUrl, genericThumbUrl('rounded-pop', 'B'));
        assert.equal(batch[1].styleRefUrl, genericThumbUrl('minimal-sans', 'A'));
        assert.ok(batch.every(j => j.ref === 'style'));
        assert.ok(jobs({ ...manual, refImage: 'upload' }, model).every(j => j.ref === 'user' && !j.styleRefUrl));
        assert.equal(jobs({ ...manual, styleIds: [...styleIds].reverse() }, model)[3].styleRefUrl, batch[0].styleRefUrl);
    }
    for (const s of TYPOGRAPHY_STYLES) assert.ok(existsSync('public' + genericThumbUrl(s.id, 'B')));
    const fallback = fallbackPlan(cfg);
    const plan = { ...fallback, styleIds, techniques: [['join'], ['open'], ['cut', 'share'], ['extend']] };
    assert.deepEqual(parseProposal(JSON.stringify([plan]), cfg), plan);
    for (const techniques of [
        undefined, [], ['join', 'open', 'cut', 'extend'], Array(4).fill(['join']),
        ...[['bad'], [], ['cut', 'cut'], ['open', 'tight'], ['join', 'cut', 'open']].map(row => [row, ...plan.techniques.slice(1)]),
    ]) assert.deepEqual(parseProposal(JSON.stringify({ ...plan, techniques }), cfg), fallback);
    assert.ok(fallbackPlan(cfg, fallback.styleIds).styleIds.every(id => !fallback.styleIds.includes(id)));
    const run = applyProposal({ ...cfg, techniques: ['motif'] }, plan);
    const directions = jobs(run);
    assert.equal(directions.length, 4);
    directions.forEach(({ prompt }, i) => {
        for (const t of TECHNIQUES) assert.equal(prompt.includes(t.en), plan.techniques[i].includes(t.id));
    });
    const saved = persistableTypography({ ...run, refImage: 'temporary' });
    assert.deepEqual(saved.techniques, ['motif']);
    assert.ok(!saved.refImage && !saved.proposalTechniques);

    const lib = await loadTypographyLibrary();
    assert.ok(lib.every(e => !/我讚過的|素材集市/.test(e.title)));
    const mixed = { styleIds: ['dna-shared-ligature', 'lib:S40', 'pixel-grid', 'rounded-pop'] };
    assert.deepEqual(jobs(mixed).map(j => j.ref), ['style', 'style', 'style', undefined]);
    for (const j of jobs(mixed).slice(0, 3)) assert.ok(existsSync('public' + j.styleRefUrl));
    assert.ok(jobs(mixed, 'seedream').every(j => !j.ref));
    assert.ok(jobs({ ...mixed, refImage: 'uploaded' }).every(j => j.ref === 'user' && !j.styleRefUrl));
    const refine = kind => compileRefineJobs(cfg, 'nano-banana-3', true, kind, 'rounded-pop', ['延伸一筆']);
    assert.ok(refine('variants').every(j => j.ref === 'pick'));
    assert.equal(new Set(refine('variants').map(j => j.prompt)).size, 4);
    assert.match(refine('tweak')[0].prompt, /延伸一筆/);
    console.log('標準字檢查通過，涵蓋雙語提示詞、手法、提案、參考圖與延伸。');
} finally {
    await server.close();
}
