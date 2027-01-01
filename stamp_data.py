#!/usr/bin/env python3
"""يختم نسخة data.js في كل صفحة (index/bank/exam) ببصمة من محتواه.

بيتشغّل بعد أي بناء لـ data.js:
    python3 _platform/stamp_data.py sultan-english-primary3
عشان المتصفح ما يفضلش يقرا نسخة قديمة من الكاش.
"""
import hashlib, pathlib, re, sys

def stamp(repo):
    d = pathlib.Path(repo)
    data = d / 'data.js'
    if not data.exists():
        return None
    h = hashlib.sha1(data.read_bytes()).hexdigest()[:10]
    changed = []
    for page in ['index.html', 'bank.html', 'exam.html']:
        p = d / page
        if not p.exists():
            continue
        s = p.read_text(encoding='utf-8')
        new = re.sub(r'src="data\.js(\?v=[^"]*)?"', 'src="data.js?v=' + h + '"', s)
        if new != s:
            p.write_text(new, encoding='utf-8')
            changed.append(page)
    return h, changed, data.stat().st_size

if __name__ == '__main__':
    for repo in sys.argv[1:]:
        print(repo, stamp(repo))
