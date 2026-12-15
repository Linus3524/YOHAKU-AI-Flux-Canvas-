#!/usr/bin/env python3
"""把「即夢讚過 73 筆」與「素材集市 218 筆」整理成余白內建的標準字風格庫。

用法：python3 -I scripts/typography/build-library.py
輸出：src/skills/typography/library.json（前端延遲載入）
縮圖：public/typography/thumbs/liked/NN.webp、public/typography/thumbs/sucai/NNN.webp（另外下載轉檔）
"""
import json, os, re, sys

# 名稱、分類、標籤、提示詞一律轉成繁體（台灣字形）顯示；縮圖上的簡體字不動。
# 需要 opencc-python-reimplemented（pip install opencc-python-reimplemented）
try:
    from opencc import OpenCC
    _cc = OpenCC('s2tw')
    tw = _cc.convert
except ImportError:
    sys.exit('缺少 opencc：pip install opencc-python-reimplemented')

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DATA = os.path.expanduser('~/.gemini/config/skills/chinese-typography-prompt/data')
OUT = os.path.join(ROOT, 'src/skills/typography/library.json')

QUOTE = re.compile(r'[“"「『]([^”"」』]{1,24})[”"」』]')
BLACK = re.compile(r'黑色背景|黑底|纯黑|黑色的背景|深色背景|黑色高端')
FLAT_NO = re.compile(r'3D|3d|立体|C4D|渲染|玻璃|金属|质感|材质|光泽|膨胀|浮雕')

def entry(eid, src, title, text, category, tags, prompt, thumb):
    prompt = re.sub(r'\s+', ' ', prompt or '').strip()
    category = re.sub(r'^[A-Z]\.\s*', '', category or '')  # 「F. 實驗質感…」→「實驗質感…」
    return {
        'id': eid, 'src': src, 'title': tw(title or text or ''), 'text': tw(text or ''),
        'category': tw(category), 'tags': [tw(t) for t in (tags or [])], 'prompt': tw(prompt),
        'plate': 'black' if BLACK.search(prompt) else 'white',
        'flat': not FLAT_NO.search(prompt),
        'thumb': thumb,
    }

out = []
liked = json.load(open(os.path.join(DATA, 'user-jimeng-liked-73.json'), encoding='utf-8'))
for i, it in enumerate(liked, 1):
    p = it.get('prompt', '')
    m = QUOTE.search(p)
    cat = re.sub(r'（.*?）', '', it.get('category', '')).strip()
    out.append(entry(f'L{i}', 'liked', m.group(1) if m else '', m.group(1) if m else '', cat, [], p,
                     f'/typography/thumbs/liked/{i:02d}.webp'))

sucai = json.load(open(os.path.join(DATA, 'sucaijishi-218-prompts.json'), encoding='utf-8'))
for it in sorted(sucai, key=lambda x: x['id']):
    sid = it['id']
    thumb = f'/typography/thumbs/sucai/{sid:03d}.webp'
    if not os.path.exists(os.path.join(ROOT, 'public', thumb.lstrip('/'))):
        thumb = ''
    out.append(entry(f'S{sid}', 'sucai', it.get('title', ''), it.get('title', ''), it.get('category', ''),
                     it.get('tags', []), it.get('prompt', ''), thumb))

json.dump(out, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(f'wrote {OUT}: {len(out)} entries, {os.path.getsize(OUT)//1024} KB, no-thumb {sum(1 for e in out if not e["thumb"])}')
