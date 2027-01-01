#!/usr/bin/env python3
# Build data.js for sultan-english-primary3 (Primary 3 English) from the app's own pages:
#   u1.html..u6.html, u1l1.html..u6l4.html, review1.html, review2.html  -> lesson bodies
#   exam-data.json                                                     -> the question bank
import os, json, re, html
from bs4 import BeautifulSoup

ROOT = os.path.dirname(os.path.abspath(__file__))

def ar(n):
    return str(n).translate(str.maketrans('0123456789', '٠١٢٣٤٥٦٧٨٩'))

def missing_frag(pattern, answer):
    """الحروف الناقصة لوحدها: من الفراغ (__at) والإجابة (what) نطلع wh."""
    m = re.match(r'^([A-Za-z]*)(_+)([A-Za-z]*)$', str(pattern or ''))
    if not m:
        return None
    pre, _, suf = m.groups()
    a = str(answer or '')
    if len(a) > len(pre) + len(suf) and a.lower().startswith(pre.lower()) and a.lower().endswith(suf.lower()):
        return a[len(pre):len(a) - len(suf)]
    return None


def esc(s):
    return html.escape(str(s or ''), quote=False)

D = json.load(open(f'{ROOT}/exam-data.json', encoding='utf-8'))
UNITS_META = D['units']
LESSONS_META = D['lessons']
QUESTIONS = D['questions']

# ---------- unit descriptions + page ranges from the served pages ----------
soup = BeautifulSoup(open(f'{ROOT}/index.html', encoding='utf-8').read(), 'html.parser')
unit_desc = {}
for a in soup.select('a[href^="u"]'):
    href = a.get('href', '')
    if not re.match(r'^u\d\.html$', href):
        continue
    n = int(href[1])
    ms = a.select('.m')
    if len(ms) >= 1:
        unit_desc[n] = ms[0].get_text(' ', strip=True)

def lesson_body(path):
    s = BeautifulSoup(open(path, encoding='utf-8').read(), 'html.parser')
    body = s.select_one('.body.lesson') or s.select_one('.body')
    if body is None:
        return '', ''
    for nav in body.select('.nav'):
        nav.decompose()
    return str(body), ''

REVIEW = {'r1': (3, 5), 'r2': (6, 5)}

# ---------- questions ----------
Q, E = [], []
LETTERS = 'ABCD'

def lesson_ul(lid):
    m = re.match(r'^u(\d)l(\d)$', lid or '')
    if m:
        return int(m.group(1)), int(m.group(2))
    if lid in REVIEW:
        return REVIEW[lid]
    return 0, 0

def passage_html(p):
    if not p:
        return ''
    lines = p.get('lines') or []
    title = p.get('title') or ''
    return ('<details class="passage"><summary>اقرأ ' + esc(title or 'القطعة') + '</summary><div class="ptext">'
            + '<br>'.join(esc(x) for x in lines) + '</div></details>')

for q in QUESTIONS:
    u, l = lesson_ul(q.get('lesson'))
    page = q.get('page')
    why = q.get('why_ar') or ''
    t = q.get('type')
    base = {'u': u, 'l': l}
    if page:
        base['p'] = page
    if why:
        base['r'] = esc(why)
    pas = passage_html(q.get('passage'))

    if t == 'choose':
        Q.append(dict(base, t='mcq', q=pas + esc(q['q']), o=[esc(x) for x in q['options']], a=q['answer']))
    elif t == 'answer':
        acc = q.get('accept') or [q['answer']]
        Q.append(dict(base, t='fill', q=pas + esc(q['q']), f=[x for x in acc], ans=q['answer']))
    elif t == 'missing_letter':
        # الحروف الناقصة: الإجابة الكاملة والحروف الناقصة لوحدها الاتنين صح،
        # والدليل (معنى الكلمة بالعربي من جدول مفردات الدرس) بيتكتب فوق الفراغ.
        acc = [q['answer']]
        fr = q.get('frag') or missing_frag(q['pattern'], q['answer'])
        if fr:
            acc.append(fr)
        clue = ('<div class="qclue">' + esc(q['clue']) + '</div>') if q.get('clue') else ''
        Q.append(dict(base, t='fill', pat=q['pattern'],
                      q='<div class="qask">كمّل الحروف الناقصة وعمل الكلمة</div>' + clue
                      + '<div class="qstem2">' + esc(q['pattern']) + '</div>',
                      f=acc, ans=q['answer']))
    elif t == 'rearrange_letters':
        Q.append(dict(base, t='fill', q='<div class="qask">رتّب الحروف وعمل كلمة</div><div class="qstem2">'
                      + esc(q['scrambled']) + '</div>', f=[q['answer']], ans=q['answer']))
    elif t == 'rewrite':
        lines = q.get('lines') or []
        answers = q.get('answer') or []
        if isinstance(answers, str):
            answers = [answers]
        if not answers:
            continue
        Q.append(dict(base, t='fill', q='<div class="qask">اكتب الجملة تاني بحروف كبيرة وعلامات ترقيم صح</div>'
                      + '<div class="qstem2">' + esc(' '.join(lines)) + '</div>',
                      f=answers, ans=answers[0]))
    elif t == 'order':
        lines = q.get('lines') or []
        order = q.get('answer') or []
        sentence = ' '.join(lines[i] for i in order) if order else ' '.join(lines)
        Q.append(dict(base, t='fill', q='<div class="qask">رتّب الكلمات وعمل جملة</div><div class="qstem2">'
                      + esc(' / '.join(lines)) + '</div>', f=[sentence], ans=sentence))
    elif t == 'dialogue':
        turns = q.get('turns') or []
        for tn in turns:
            if 'options' not in tn:
                continue
            Q.append(dict(base, t='mcq',
                          q='<div class="qask">كمّل المحادثة</div><div class="qstem2"><b>'
                            + esc(tn.get('who', '')) + ':</b> ' + esc(tn.get('say', '')) + '</div>',
                          o=[esc(x) for x in tn['options']], a=tn['answer']))
    elif t == 'match':
        pairs = q.get('pairs') or []
        stem = '<div class="qask">وصّل الكلمة بمعناها</div><div class="qstem2">' + '<br>'.join(
            esc(a) + ' — ' + esc(b) for a, b in pairs) + '</div>'
        model = '\n'.join(a + ' — ' + b for a, b in pairs)
        E.append(dict(base, q=stem, a=esc(model)))
    elif t == 'write':
        model = q.get('model') or []
        if isinstance(model, str):
            model = [model]
        check = q.get('check') or []
        stem = esc(q['q'])
        if check:
            stem += '<div class="qask">لازم تكون فيه: ' + esc(' · '.join(check)) + '</div>'
        E.append(dict(base, q=stem, a=esc('\n'.join(model))))

# ---------- units & lessons ----------
UNIT_PAGES = {}
UNIT_EN = {u['n']: u['title'] for u in UNITS_META}
for n in range(1, 7):
    s = BeautifulSoup(open(f'{ROOT}/u{n}.html', encoding='utf-8').read(), 'html.parser')
    pill = s.select_one('.pill')
    m = re.search(r'صفحات الكتاب\s*(.+)', pill.get_text(' ', strip=True)) if pill else None
    UNIT_PAGES[n] = m.group(1).strip() if m else ''

REVIEW_TITLES = {
    'r1': ('مراجعة ١ — Review 1', 'مراجعة على الوحدات ١ و٢ و٣'),
    'r2': ('مراجعة ٢ — Review 2', 'مراجعة على الوحدات ٤ و٥ و٦'),
}

units_out = []
for n in range(1, 7):
    lessons = []
    for L in [x for x in LESSONS_META if x['unit'] == n]:
        lid = L['id']
        body, _ = lesson_body(f'{ROOT}/{lid}.html')
        lessons.append({
            'id': lid, 'n': L['n'], 'unit': n,
            'title': L['title'],
            'en': L['title'],
            'unitKicker': 'الوحدة ' + ar(n) + ' · ' + UNIT_EN.get(n, ''),
            'pages': 'ص ' + ar(L['from']) + '–' + ar(L['to']),
            'chips': '', 'video': '',
            'html': body,
        })
    for rid, (ru, rn) in REVIEW.items():
        if ru != n:
            continue
        body, _ = lesson_body(f'{ROOT}/review{rid[1]}.html')
        title, sub = REVIEW_TITLES[rid]
        lessons.append({
            'id': rid, 'n': rn, 'unit': n,
            'title': title, 'en': 'Review',
            'unitKicker': 'الوحدة ' + ar(n) + ' · ' + UNIT_EN.get(n, ''),
            'pages': '', 'chips': '', 'video': '',
            'html': body,
        })
    units_out.append({
        'id': 'u%d' % n, 'n': n,
        'title': unit_desc.get(n, UNIT_EN.get(n, '')),
        'en': UNIT_EN.get(n, ''),
        'pages': UNIT_PAGES.get(n, ''),
        'lessons': lessons,
    })

# per-lesson chips: how many questions the lesson has
for u in units_out:
    for l in u['lessons']:
        nq = sum(1 for q in Q if q.get('u') == l['unit'] and q.get('l') == l['n'])
        ne = sum(1 for q in E if q.get('u') == l['unit'] and q.get('l') == l['n'])
        bits = ['<span>' + ar(nq) + ' سؤال</span>']
        if ne:
            bits.append('<span>' + ar(ne) + ' سؤال مقالي</span>')
        if l['pages']:
            bits.append('<span>' + l['pages'] + '</span>')
        l['chips'] = ''.join(bits)

SUBJECT = {
    'key': 'english-primary3',
    'title': 'إنجليزي تالتة ابتدائي',
    'sub': 'شرح كل درس من كتاب الوزارة بالمصري، مع اختبارات وتقدم على جهازك. من غير حساب ولا تسجيل دخول.',
    'book': 'English — الصف الثالث الابتدائي، الترم الأول ٢٠٢٥/٢٠٢٦',
    'passPct': 80,
    'bankNote': ar(len(Q) + len(E)) + ' سؤال بكل الأنواع',
    'examNote': 'امتحان على المنهج كله · ٢٤ سؤال',
    'examChip': '٢٤',
    'homeExam': 'امتحان على المنهج كله — ٢٤ سؤال في ٤٠ دقيقة',
    'units': units_out,
    'Q': Q,
    'E': E,
    'paper': {
        'minutes': 40,
        'title': 'امتحان الترم — إنجليزي تالتة ابتدائي',
        'sections': [
            {'kind': 'mcq', 'count': 14, 'marks': 14, 'instr': 'Choose the correct answer.',
             'title': 'السؤال الأول'},
            {'kind': 'fill', 'count': 10, 'marks': 10, 'instr': 'Complete the sentences.',
             'title': 'السؤال التاني'},
        ],
    },
}

out = ('/* بيانات المادة — تتولد من build_primary3.py. عدّل في المصدر مش هنا. */\n'
       'window.SUBJECT = ' + json.dumps(SUBJECT, ensure_ascii=False, separators=(',', ':')) + ';\n')
# حماية: صفحات الدروس القديمة بقت تحويلات، فممكن البناء يطلع أجساد فاضية.
# لو ده حصل، بناخد أجساد الدروس من data.js الموجود بدل ما نمسحها.
_prev = None
if os.path.exists('data.js'):
    try:
        _txt = open('data.js', encoding='utf-8').read()
        _prev = json.loads(re.search(r'window\.SUBJECT\s*=\s*(\{.*\});?\s*$', _txt, re.S).group(1))
    except Exception:
        _prev = None
if _prev:
    _old = {}
    for _u in _prev.get('units', []):
        for _l in _u.get('lessons', []):
            _old[_l['id']] = _l.get('html') or ''
    reused = 0
    for _u in SUBJECT['units']:
        for _l in _u['lessons']:
            if len(_l.get('html') or '') < 200 and len(_old.get(_l['id']) or '') > 200:
                _l['html'] = _old[_l['id']]
                reused += 1
    if reused:
        print('WARNING: reused lesson bodies from existing data.js for', reused, 'lessons')

_empty = sum(1 for _u in SUBJECT['units'] for _l in _u['lessons'] if len(_l.get('html') or '') < 200)
if _empty:
    raise SystemExit('STOP: %d lesson bodies came out empty — the old lesson pages are redirect stubs now. '
                     'Use the existing data.js bodies instead of writing.' % _empty)

open('data.js', 'w', encoding='utf-8').write(out)

from collections import Counter
print('units', len(units_out), 'lessons', sum(len(u['lessons']) for u in units_out))
print('Q', len(Q), 'E', len(E), 'bytes', len(out))
print('types', Counter(q['t'] for q in Q))
print('per lesson', sorted(Counter((q['u'], q['l']) for q in Q).items()))
