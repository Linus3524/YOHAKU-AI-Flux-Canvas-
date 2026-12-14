#!/usr/bin/env python3
"""產生審美校正頁 docs/typography/dna-review.html（只在開發伺服器上開；資料來自 library.json）。"""
import json, os, re
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
lib = json.load(open(os.path.join(ROOT, 'src/skills/typography/library.json'), encoding='utf-8'))
FEATURES = [
    ('黑底', r'黑色背景|黑底|纯黑|黑色高端|黑色的背景'), ('白底', r'白色背景|白底|纯白'),
    ('抽象變形', r'抽象变形'), ('連筆／共用', r'连笔|共用|共享|借代|末笔'), ('符號融入', r'星|符号|图形'),
    ('扁平向量', r'扁平|矢量'), ('3D 立體', r'3D|3d|立体|C4D|渲染'), ('書法', r'书法|毛笔|飞白|行书|草书'),
    ('手寫', r'手写|签名'), ('英文副標', r'英文|小字'), ('大小錯落', r'错落|大小变化|跳跃'), ('高瘦細筆', r'高瘦|细如发丝|极细|纤细'),
]
rows = [{**{k: e[k] for k in ('id', 'src', 'title', 'category', 'prompt', 'thumb')},
         'tags': [n for n, p in FEATURES if re.search(p, e['prompt'])]} for e in lib]
data = json.dumps({'rows': rows, 'features': [f[0] for f in FEATURES]}, ensure_ascii=False)
tpl = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'review-template.html'), encoding='utf-8').read()
out = os.path.join(ROOT, 'docs/typography/dna-review.html')
open(out, 'w', encoding='utf-8').write(tpl.replace('__DATA__', data))
print('wrote', out, len(rows))
