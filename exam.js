// Custom exam: pick a scope, draw questions from the bank, check each answer as you go,
// and finish with a full result sheet. Static page: no accounts, no storage.
const AR = ['٠','١','٢','٣','٤','٥','٦','٧','٨','٩'];
const arn = n => String(n).replace(/\d/g, d => AR[+d]);
const norm = s => String(s || '').toLowerCase().replace(/[.,!?;:"'’‘“”()]/g, ' ').replace(/\s+/g, ' ').trim();
const tidy = s => String(s || '').replace(/\s+/g, ' ').trim();
const letters = s => String(s || '').toLowerCase().replace(/[^a-z]/g, '');

// ---- bidi: keep English words intact inside Arabic sentences ----
// Every maximal Latin run becomes <bdi dir="ltr"> so a "?" cannot jump to the front of
// the run, two English sentences inside one Arabic line cannot swap places, and a word
// like "&" cannot split "Teamwork & Chores" into two runs.
const BIDI_RUN = /(?:[([]?[A-Za-z0-9][A-Za-z0-9'\u2019\-.]*)(?:(?:(?:[ \t]*[\/+=&\-\u2013\u2014,:;!?.\u00ab\u00bb()\[\]\"'\u00b7\u2022%\uE000-\uF8FF][ \t]*)+|[ \t]+)?[A-Za-z0-9][A-Za-z0-9'\u2019\-.]*)*[?!.,:;\u00bb)\]]*/g;
const bidi = s => String(s === undefined || s === null ? '' : s)
  .replace(/&/g, '\uE000').replace(/</g, '\uE001').replace(/>/g, '\uE002')
  .replace(BIDI_RUN, m => '<bdi dir="ltr">' + m + '</bdi>')
  .replace(/\uE000/g, '&amp;').replace(/\uE001/g, '&lt;').replace(/\uE002/g, '&gt;');

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.innerHTML = bidi(text);
  return n;
}
function ltr(text) {
  const b = document.createElement('bdi');
  b.dir = 'ltr';
  b.style.unicodeBidi = 'isolate';
  b.textContent = text;
  return b;
}

const TYPE_AR = {
  choose: 'اختار', answer: 'إجابة قصيرة', write: 'اكتب', missing_letter: 'حروف ناقصة',
  rearrange_letters: 'رتّب الحروف', order: 'رتّب الجملة', match: 'وصّل',
  rewrite: 'ترقيم وحروف كبيرة', dialogue: 'كمّل المحادثة'
};

// ---------- grading (same rules as the practice pages) ----------
function checkAnswer(q, user) {
  const u = norm(user);
  if (!u) return false;
  const pool = [q.answer, ...(q.accept || [])].map(norm).filter(Boolean);
  return pool.some(a => u === a || u.includes(a));
}
function checkRewrite(q, user, i) {
  const want = words(q.answer[i] || '');
  return !!want && words(user) === want;
}
// A written answer is compared as words, not as surface form: capitals, commas,
// full stops, question marks and extra spaces never decide whether it is right.
const words = s => String(s || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
// When the words match but the capitals or punctuation do not, we say so as a note,
// not as an error.
function surfaceNote(wantRaw, gotRaw) {
  const want = tidy(wantRaw), got = tidy(gotRaw);
  if (!got || !words(want) || words(want) !== words(got)) return '';
  const tips = [];
  if (/^[A-Z]/.test(want) && /^[a-z]/.test(got)) tips.push('أول الجملة بيبدأ بحرف كبير');
  if (/(^|\s)I(\s|$|[.,!?])/.test(want) && /(^|\s)i(\s|$|[.,!?])/.test(got)) tips.push('I دايمًا بحرف كبير');
  if (/[.?!]$/.test(want) && !/[.?!]$/.test(got)) tips.push('في الآخر نقطة أو علامة');
  if (/,/.test(want) && !/,/.test(got)) tips.push('في فاصلة ناقصة');
  if (/\s{2,}/.test(gotRaw) || gotRaw !== gotRaw.trim()) tips.push('مسافات زيادة');
  return tips.length ? 'خد بالك: ' + tips.join(' · ') : '';
}
function checkMissing(q, gaps) {
  const want = q.answer.split('').filter((ch, i) => q.pattern[i] === '_').join('');
  return letters((gaps || []).join('')) === want.toLowerCase();
}
function checkRearrange(q, user) { return letters(user) === letters(q.answer); }
function checkOrder(q, seq) { return !!seq && seq.length === q.answer.length && seq.every((v, i) => v === q.answer[i]); }
function checkMatch(q, pairs) {
  if (!pairs || pairs.length !== q.pairs.length) return false;
  return pairs.every(([l, r]) => q.pairs.some(([pl, pr]) => pl === l && pr === r));
}
function checkDialogue(q, picks) {
  const t = q.turns.filter(x => x.options);
  return !!picks && picks.length === t.length && t.every((x, i) => picks[i] === x.answer);
}
const MANUAL = new Set(['write']);

function gradeOne(q, a) {
  if (MANUAL.has(q.type)) return null;
  if (q.type === 'choose') return a === q.answer;
  if (q.type === 'answer') return checkAnswer(q, a);
  if (q.type === 'rewrite') return !!a && q.answer.every((_, i) => checkRewrite(q, (a || [])[i] || '', i));
  if (q.type === 'missing_letter') return checkMissing(q, a);
  if (q.type === 'rearrange_letters') return checkRearrange(q, a);
  if (q.type === 'order') return checkOrder(q, a);
  if (q.type === 'match') return checkMatch(q, a);
  if (q.type === 'dialogue') return checkDialogue(q, a);
  return null;
}

function correctText(q) {
  if (q.type === 'choose') return q.options[q.answer];
  if (q.type === 'answer') return q.answer;
  if (q.type === 'rewrite') return q.answer.join(' · ');
  if (q.type === 'missing_letter') return q.answer;
  if (q.type === 'rearrange_letters') return q.answer;
  if (q.type === 'order') return q.answer.map(i => q.lines[i]).join(' · ');
  if (q.type === 'match') return q.pairs.map(p => p[0] + ' = ' + p[1]).join(' · ');
  if (q.type === 'dialogue') return q.turns.filter(t => t.options).map(t => t.options[t.answer]).join(' · ');
  if (q.type === 'write') return (q.model || []).join(' · ');
  return '';
}

function givenText(q, a) {
  if (a === null || a === undefined) return '';
  if (q.type === 'choose') return typeof a === 'number' ? q.options[a] : '';
  if (q.type === 'missing_letter') {
    let gi = 0;
    return q.pattern.split('').map(ch => ch === '_' ? ((a[gi++] || '') || '·') : ch).join('');
  }
  if (q.type === 'rewrite') return (a || []).filter(Boolean).join(' · ');
  if (q.type === 'order') return (a || []).map(i => q.lines[i]).join(' · ');
  if (q.type === 'match') return (a || []).map(p => p[0] + ' = ' + p[1]).join(' · ');
  if (q.type === 'dialogue') {
    const t = q.turns.filter(x => x.options);
    return t.map((x, i) => (a[i] === null || a[i] === undefined) ? '—' : x.options[a[i]]).join(' · ');
  }
  return String(a);
}

// ---------- state ----------
const S = {
  data: null, mode: 'unit', unit: 1, lessons: new Set(),
  from: 5, to: 117, skill: '', want: 10, all: false,
  list: [], i: 0, answers: [], checked: [], grades: [], scopeText: '', done: false, runId: null
};

const $ = id => document.getElementById(id);
const views = { pick: $('pickView'), exam: $('examView'), result: $('resultView') };
function showView(name) {
  Object.entries(views).forEach(([k, v]) => { v.hidden = k !== name; });
  window.scrollTo({ top: 0 });
}

// ---------- autosave: the run stays on this device, nothing is sent anywhere ----------
// localStorage holds one snapshot: the scope, the drawn question ids, the answers, which
// ones were checked, and whether the result sheet is showing. A reload resumes exactly there.
const SAVE_KEY = 'exam.run.v1';
const HIST_KEY = 'exam.history.v1';
const HIST_MAX = 80;
let storageOK = true;

function snapshot() {
  return {
    v: (S.data && S.data.version) || '',
    runId: S.runId,
    at: Date.now(),
    scope: { mode: S.mode, unit: S.unit, lessons: [...S.lessons], from: S.from, to: S.to, skill: S.skill, want: S.want, all: S.all },
    text: S.scopeText,
    ids: S.list.map(q => q.id),
    i: S.i,
    answers: S.answers,
    checked: S.checked,
    grades: S.grades.map(g => g || null),
    done: !!S.done
  };
}

function save() {
  if (!storageOK || !S.data || !S.list.length) return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(snapshot())); }
  catch (e) { storageOK = false; }
}

function clearSave() {
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ }
}

function readSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}

// a saved run is only usable against the same bank it was drawn from
function usable(saved) {
  if (!saved || !Array.isArray(saved.ids) || !saved.ids.length) return false;
  if (!S.data || !S.data.version || saved.v !== S.data.version) return false;
  const ids = new Set(S.data.questions.map(q => q.id));
  return saved.ids.every(id => ids.has(id));
}

// ---------- scope ----------
function lessonById(id) { return S.data.lessons.find(l => l.id === id); }
function unitById(n) { return S.data.units.find(u => u.n === n); }
function skillById(id) { return S.data.skills.find(s => s.id === id); }

function pool() {
  if (!S.data) return [];
  const qs = S.data.questions;
  if (S.mode === 'unit') return qs.filter(q => q.unit === S.unit);
  if (S.mode === 'lessons') return qs.filter(q => S.lessons.has(q.lesson));
  if (S.mode === 'pages') return qs.filter(q => q.page >= S.from && q.page <= S.to);
  if (S.mode === 'skill') return qs.filter(q => q.skill === S.skill);
  return [];
}

function scopeText() {
  if (!S.data) return '';
  if (S.mode === 'unit') {
    const u = unitById(S.unit);
    return `الوحدة ${arn(S.unit)} — ${u ? u.title : ''}`;
  }
  if (S.mode === 'lessons') {
    const ids = [...S.lessons];
    if (!ids.length) return 'دروس مختارة: مفيش دروس مختارة';
    const names = ids.map(id => { const l = lessonById(id); return l ? `الدرس ${arn(l.n)}` : id; });
    const head = ids.length <= 4 ? names.join(' · ') : `${names.slice(0, 3).join(' · ')} و${arn(ids.length - 3)} كمان`;
    return `دروس مختارة (${arn(ids.length)}): ${head}`;
  }
  if (S.mode === 'pages') return `صفحات الكتاب ${arn(S.from)}–${arn(S.to)}`;
  if (S.mode === 'skill') {
    const s = skillById(S.skill);
    if (!s) return 'مهارة: مفيش مهارة مختارة';
    const l = lessonById(s.lesson);
    return `مهارة: ${s.title_ar} — ${l ? 'الدرس ' + arn(l.n) : ''}`;
  }
  return '';
}

function drawCount() {
  const p = pool().length;
  if (S.all) return p;
  return Math.min(S.want, p);
}

function refresh() {
  const p = pool().length;
  const want = S.all ? p : S.want;
  const n = drawCount();
  const box = $('avail');
  box.className = 'avail';
  if (!S.data) { box.textContent = 'بيتم تجهيز الأسئلة…'; $('start').disabled = true; return; }
  if (p === 0) {
    box.classList.add('warn');
    box.textContent = 'النطاق ده مفيهوش أسئلة. غيّر النطاق أو عدد الأسئلة.';
    $('start').disabled = true;
    return;
  }
  if (want > p) {
    box.classList.add('warn');
    box.textContent = `النطاق ده فيه ${arn(p)} سؤال بس — أقل من ${arn(want)}. الامتحان هيكون ${arn(p)} سؤال.`;
  } else {
    box.textContent = `النطاق ده فيه ${arn(p)} سؤال. الامتحان هيكون ${arn(n)} سؤال.`;
  }
  $('start').disabled = false;
  const label = n === 1 ? 'سؤال واحد' : `${arn(n)} سؤال`;
  $('start').textContent = (n > 1 && n === p && want >= p) ? `ابدأ الامتحان — كل ${label}` : `ابدأ الامتحان — ${label}`;
}

// ---------- picker wiring ----------
function setMode(mode) {
  S.mode = mode;
  [...document.querySelectorAll('#modeSeg button')].forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
  ['unit', 'lessons', 'pages', 'skill'].forEach(m => { $('m-' + m).hidden = m !== mode; });
  refresh();
}

document.getElementById('modeSeg').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (b && b.dataset.mode) setMode(b.dataset.mode);
});

document.getElementById('unitChips').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  S.unit = +b.dataset.unit;
  [...document.querySelectorAll('#unitChips button')].forEach(x => x.classList.toggle('on', x === b));
  refresh();
});

document.getElementById('lessonList').addEventListener('change', e => {
  const cb = e.target.closest('input[type=checkbox]');
  if (!cb) return;
  if (cb.checked) S.lessons.add(cb.value); else S.lessons.delete(cb.value);
  const lab = cb.closest('.lrow');
  if (lab) lab.classList.toggle('on', cb.checked);
  refresh();
});

document.getElementById('lessonsAll').addEventListener('click', () => {
  const boxes = [...document.querySelectorAll('#lessonList input[type=checkbox]')];
  const allOn = boxes.every(b => b.checked);
  boxes.forEach(b => {
    b.checked = !allOn;
    if (b.checked) S.lessons.add(b.value); else S.lessons.delete(b.value);
    const lab = b.closest('.lrow');
    if (lab) lab.classList.toggle('on', b.checked);
  });
  refresh();
});

['fromPage', 'toPage'].forEach(id => {
  $(id).addEventListener('input', () => {
    let a = parseInt($('fromPage').value, 10), b = parseInt($('toPage').value, 10);
    if (isNaN(a)) a = 1; if (isNaN(b)) b = 120;
    S.from = Math.max(1, Math.min(120, a));
    S.to = Math.max(1, Math.min(120, b));
    refresh();
  });
});

$('skillSel').addEventListener('change', () => { S.skill = $('skillSel').value; refresh(); });

$('countChips').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  [...document.querySelectorAll('#countChips button')].forEach(x => x.classList.toggle('on', x === b));
  if (b.dataset.all) { S.all = true; }
  else { S.all = false; S.want = +b.dataset.n; $('countIn').value = S.want; }
  refresh();
});

$('countIn').addEventListener('input', () => {
  const n = parseInt($('countIn').value, 10);
  if (!isNaN(n) && n > 0) { S.want = n; S.all = false; [...document.querySelectorAll('#countChips button')].forEach(x => x.classList.remove('on')); }
  refresh();
});

// ---------- draw ----------
function shuffle(a) {
  const r = a.slice();
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

function beginExam() {
  const p = pool();
  if (!p.length) return;
  S.list = shuffle(p).slice(0, drawCount());
  S.answers = new Array(S.list.length).fill(null);
  S.checked = new Array(S.list.length).fill(false);
  S.grades = new Array(S.list.length).fill(undefined);
  S.i = 0;
  S.done = false;
  S.runId = 'r' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
  S.scopeText = scopeText();
  $('exScope').textContent = S.scopeText;
  showView('exam');
  renderQ();
}

$('start').addEventListener('click', beginExam);

// ---------- exam rendering ----------
const qhost = $('qhost');
const barCount = $('qcount');
const barFill = $('qprogfill');
const fbBox = $('feedback');

qhost.addEventListener('input', save);
qhost.addEventListener('change', save);

function head(q) {
  const box = el('div', 'qhead');
  box.appendChild(el('div', 'qinstr', q.instr_ar || TYPE_AR[q.type] || ''));
  if (q.instr) box.appendChild(el('div', 'qinstr-en', q.instr));
  const meta = el('div', 'qmeta');
  meta.appendChild(el('span', 'qpage', 'ص ' + arn(q.page)));
  meta.appendChild(el('span', 'qtype', TYPE_AR[q.type] || q.type));
  box.appendChild(meta);
  return box;
}

function ansLabel(text) {
  const l = el('div', 'anslab');
  l.appendChild(el('span', 'pen', '✍'));
  l.appendChild(el('span', null, text));
  return l;
}

function lockedInput(node, locked) {
  if (locked) { node.disabled = true; }
  return node;
}


// ---- the book's own text for this skill (see bank/passages.py) ----
let passageOpen = true;
function passageEl(q) {
  const p = q.passage;
  const box = el('div', 'passage');
  const head = el('div', 'passhead');
  head.appendChild(el('span', 'ptag', 'القطعة · ص ' + arn(p.page)));
  const btn = el('button', 'ptoggle');
  btn.type = 'button';
  const body = el('div', 'pbody');
  const note = el('div', 'pclosed', 'القطعة مقفولة — دوس «افتح القطعة» عشان تقراها.');
  const sync = () => {
    body.hidden = !passageOpen;
    note.hidden = passageOpen;
    btn.textContent = passageOpen ? 'اقفل القطعة' : 'افتح القطعة';
  };
  btn.addEventListener('click', () => { passageOpen = !passageOpen; sync(); });
  head.appendChild(btn);
  box.appendChild(head);
  if (p.title) body.appendChild(el('div', 'ptitle', p.title));
  if (p.kind === 'words') {
    const w = el('div', 'pwords');
    p.lines.forEach(x => w.appendChild(el('span', 'pword', x)));
    body.appendChild(w);
  } else if (p.kind === 'dialogue') {
    p.lines.forEach(line => {
      const m = line.match(/^([^:]{1,20}):\s*(.*)$/);
      const row = el('p', 'pline');
      if (m) {
        row.appendChild(el('b', null, m[1] + ':'));
        row.appendChild(document.createTextNode(' ' + m[2]));
      } else row.textContent = line;
      body.appendChild(row);
    });
  } else {
    p.lines.forEach(t => body.appendChild(el('p', 'pline', t)));
  }
  box.appendChild(body);
  box.appendChild(note);
  sync();
  return box;
}

function renderQ() {
  renderQInner();
  save();
}

function renderQInner() {
  const q = S.list[S.i];
  const a = S.answers[S.i];
  const checked = !!S.checked[S.i];
  const locked = checked;
  qhost.innerHTML = '';
  fbBox.innerHTML = '';
  fbBox.className = '';
  qhost.classList.toggle('locked', locked);
  qhost.classList.toggle('haspass', !!q.passage);
  // With a passage, the question body lives in its own column so the two can sit
  // side by side on a wide screen and stack on a phone.
  const host = q.passage ? el('div', 'qside') : qhost;
  if (q.passage) { qhost.appendChild(passageEl(q)); qhost.appendChild(host); }
  barCount.innerHTML = 'سؤال <b class="num">' + arn(S.i + 1) + '</b> من <b class="num">' + arn(S.list.length) + '</b>';
  barFill.style.width = Math.round(((S.i + 1) / S.list.length) * 100) + '%';
  $('check').hidden = locked;
  $('next').hidden = !locked;
  $('next').textContent = S.i === S.list.length - 1 ? 'سلّم الامتحان' : 'السؤال اللي بعده';
  host.appendChild(head(q));

  if (q.type === 'choose') {
    host.appendChild(el('div', 'qstem', q.q));
    host.appendChild(el('div', 'qhint pick', 'دوس على الإجابة الصح من التلاتة تحت.'));
    const list = el('div', 'opts');
    q.options.forEach((opt, idx) => {
      const isChosen = a === idx;
      const isRight = idx === q.answer;
      let cls = 'opt';
      if (isChosen) cls += ' sel';
      if (locked && isChosen) cls += isRight ? ' ok' : ' bad';
      if (locked && !isChosen && isRight) cls += ' ok';
      const b = el('button', cls);
      b.type = 'button';
      b.appendChild(el('span', 'letter', String.fromCharCode(65 + idx)));
      b.appendChild(el('span', 'otext', opt));
      if (locked && isRight) b.appendChild(el('span', 'otick', '✓'));
      if (locked && isChosen && !isRight) b.appendChild(el('span', 'otick bad', '✗'));
      b.addEventListener('click', () => {
        if (locked) return;
        S.answers[S.i] = idx;
        renderQ();
      });
      list.appendChild(b);
    });
    host.appendChild(list);
    finishRender(q, a, checked);
    return;
  }

  if (q.type === 'answer' || q.type === 'rewrite') {
    if (q.q) host.appendChild(el('div', 'qstem', q.q));
    const lines = q.type === 'rewrite' ? q.lines : [null];
    host.appendChild(ansLabel(q.type === 'rewrite' ? 'اكتب الجملة معدّلة هنا' : 'اكتب إجابتك هنا'));
    lines.forEach((line, li) => {
      if (line) host.appendChild(el('div', 'qline', line));
      const inp = el('input', 'qinput');
      inp.type = 'text';
      inp.dir = 'ltr';
      inp.autocapitalize = 'off';
      inp.autocorrect = 'off';
      inp.spellcheck = false;
      inp.placeholder = 'الإجابة بالإنجليزي…';
      if (q.type === 'answer') inp.value = a || '';
      else inp.value = (a && a[li]) || '';
      lockedInput(inp, locked);
      inp.addEventListener('input', () => {
        if (q.type === 'answer') S.answers[S.i] = inp.value;
        else {
          const cur = Array.isArray(S.answers[S.i]) ? S.answers[S.i].slice() : [];
          cur[li] = inp.value;
          S.answers[S.i] = cur;
        }
      });
      host.appendChild(inp);
    });
    finishRender(q, a, checked);
    return;
  }

  if (q.type === 'write') {
    host.appendChild(el('div', 'qstem', q.q));
    host.appendChild(ansLabel('اكتب جملتك هنا'));
    const ta = el('textarea', 'qinput qtext');
    ta.rows = 4;
    ta.dir = 'ltr';
    ta.placeholder = 'جملتك بالإنجليزي…';
    ta.value = a || '';
    lockedInput(ta, locked);
    ta.addEventListener('input', () => { S.answers[S.i] = ta.value; });
    host.appendChild(ta);
    host.appendChild(el('div', 'qhint', 'سؤال كتابة: دوس تحقّق وهتشوف الإجابة النموذجية وتقارن.'));
    finishRender(q, a, checked);
    return;
  }

  if (q.type === 'missing_letter') {
    host.appendChild(ansLabel('كمّل الحروف الناقصة في الخانات'));
    const box = el('div', 'pattern');
    let gi = 0;
    q.pattern.split('').forEach(ch => {
      if (ch === '_') {
        const inp = el('input', 'pgap');
        inp.type = 'text';
        inp.dir = 'ltr';
        inp.maxLength = 1;
        inp.size = 1;
        inp.autocapitalize = 'off';
        inp.autocorrect = 'off';
        inp.spellcheck = false;
        inp.value = (a && a[gi]) || '';
        lockedInput(inp, locked);
        const idx = gi++;
        inp.addEventListener('input', () => {
          const cur = Array.isArray(S.answers[S.i]) ? S.answers[S.i].slice() : [];
          cur[idx] = inp.value;
          S.answers[S.i] = cur;
        });
        box.appendChild(inp);
      } else {
        box.appendChild(el('span', 'pch', ch));
      }
    });
    host.appendChild(box);
    host.appendChild(el('div', 'qhint', 'الكلمة فيها ' + arn(q.answer.length) + ' حروف. اكتب كل حرف ناقص في خانته.'));
    finishRender(q, a, checked);
    return;
  }

  if (q.type === 'rearrange_letters') {
    const box = el('div', 'tiles');
    q.scrambled.split('').forEach(ch => box.appendChild(el('span', 'tile', ch)));
    host.appendChild(box);
    host.appendChild(ansLabel('اكتب الكلمة بالترتيب الصح هنا'));
    const inp = el('input', 'qinput');
    inp.type = 'text';
    inp.dir = 'ltr';
    inp.placeholder = 'الكلمة…';
    inp.autocapitalize = 'off';
    inp.spellcheck = false;
    inp.value = a || '';
    lockedInput(inp, locked);
    inp.addEventListener('input', () => { S.answers[S.i] = inp.value; });
    host.appendChild(inp);
    finishRender(q, a, checked);
    return;
  }

  if (q.type === 'order') {
    const seq = Array.isArray(a) ? a.slice() : [];
    const poolBox = el('div', 'ordpool');
    const seqBox = el('div', 'ordseq');
    const redraw = () => {
      seqBox.innerHTML = '';
      if (!seq.length) seqBox.appendChild(el('div', 'qhint', 'لسه مختارتش حاجة — دوس على الجملة بالترتيب الصح.'));
      seq.forEach((idx, pos) => {
        const b = el('button', 'orditem picked');
        b.type = 'button';
        b.appendChild(el('span', 'num', arn(pos + 1)));
        b.appendChild(el('span', 'otext', q.lines[idx]));
        b.addEventListener('click', () => {
          if (locked) return;
          S.answers[S.i] = seq.filter(v => v !== idx);
          renderQ();
        });
        seqBox.appendChild(b);
      });
    };
    q.lines.forEach((line, idx) => {
      const b = el('button', 'orditem' + (seq.includes(idx) ? ' gone' : ''));
      b.type = 'button';
      b.appendChild(el('span', 'otext', line));
      b.addEventListener('click', () => {
        if (locked || seq.includes(idx)) return;
        S.answers[S.i] = [...seq, idx];
        renderQ();
      });
      poolBox.appendChild(b);
    });
    host.appendChild(el('div', 'qhint pick', 'دوس على الجملة عشان تحطها في الترتيب.'));
    host.appendChild(seqBox);
    host.appendChild(poolBox);
    redraw();
    finishRender(q, a, checked);
    return;
  }

  if (q.type === 'match') {
    const pairs = Array.isArray(a) ? a.slice() : [];
    const wrap = el('div', 'matchwrap');
    const left = el('div', 'mcol');
    const right = el('div', 'mcol');
    const pairsBox = el('div', 'pairs');
    let selL = null;
    let order = q.pairs.map((p, idx) => idx);
    order = order.concat().sort((x, y) => ((x * 7 + 3) % 5) - ((y * 7 + 3) % 5) || x - y);
    const redraw = () => {
      left.innerHTML = ''; right.innerHTML = ''; pairsBox.innerHTML = '';
      q.pairs.forEach(([l]) => {
        const used = pairs.some(p => p[0] === l);
        const b = el('button', 'mitem' + (used ? ' gone' : '') + (selL === l ? ' sel' : ''), l);
        b.type = 'button';
        b.addEventListener('click', () => { if (used || locked) return; selL = selL === l ? null : l; redraw(); });
        left.appendChild(b);
      });
      order.forEach(idx => {
        const r = q.pairs[idx][1];
        const used = pairs.some(p => p[1] === r);
        const b = el('button', 'mitem' + (used ? ' gone' : ''), r);
        b.type = 'button';
        b.addEventListener('click', () => {
          if (used || !selL || locked) return;
          S.answers[S.i] = [...pairs, [selL, r]];
          selL = null;
          renderQ();
        });
        right.appendChild(b);
      });
      if (!pairs.length) pairsBox.appendChild(el('div', 'qhint', 'لسه مفيش جوزات — دوس على الكلمة وبعدين على معناها.'));
      pairs.forEach((p, pi) => {
        const b = el('button', 'pair');
        b.type = 'button';
        b.appendChild(el('span', 'pl', p[0]));
        b.appendChild(el('span', 'parrow', '↔'));
        b.appendChild(el('span', 'pr', p[1]));
        b.addEventListener('click', () => {
          if (locked) return;
          const cur = pairs.slice();
          cur.splice(pi, 1);
          S.answers[S.i] = cur;
          renderQ();
        });
        pairsBox.appendChild(b);
      });
    };
    wrap.appendChild(left); wrap.appendChild(right);
    host.appendChild(el('div', 'qhint pick', 'وصّل الكلمة بمعناها: دوس على الكلمة وبعدين على معناها اللي قصادها.'));
    host.appendChild(wrap);
    host.appendChild(el('div', 'qhint2', 'الجوزات اللي وصّلتها:'));
    host.appendChild(pairsBox);
    redraw();
    finishRender(q, a, checked);
    return;
  }

  if (q.type === 'dialogue') {
    const picks = Array.isArray(a) ? a.slice() : [];
    const box = el('div', 'dlg');
    let pi = 0;
    q.turns.forEach(t => {
      const row = el('div', 'row');
      row.appendChild(el('span', 'who', t.who + ':'));
      const say = el('span', 'say');
      if (!t.options) say.textContent = t.say;
      else {
        const parts = t.say.split('______');
        say.appendChild(document.createTextNode(parts[0]));
        const sel = document.createElement('select');
        sel.className = 'qsel';
        const ph = document.createElement('option');
        ph.value = ''; ph.textContent = '— اختار —';
        sel.appendChild(ph);
        t.options.forEach((o, oi) => {
          const op = document.createElement('option');
          op.value = String(oi); op.textContent = o;
          sel.appendChild(op);
        });
        if (picks[pi] !== undefined && picks[pi] !== null) sel.value = String(picks[pi]);
        lockedInput(sel, locked);
        const idx = pi++;
        sel.addEventListener('change', () => {
          const cur = Array.isArray(S.answers[S.i]) ? S.answers[S.i].slice() : [];
          cur[idx] = sel.value === '' ? null : +sel.value;
          S.answers[S.i] = cur;
        });
        say.appendChild(sel);
        say.appendChild(document.createTextNode(parts[1] || ''));
      }
      row.appendChild(say);
      box.appendChild(row);
    });
    host.appendChild(el('div', 'qhint pick', 'اختار الرد الصح من القايمة في كل سطر.'));
    host.appendChild(box);
    finishRender(q, a, checked);
    return;
  }
}

// after the question body is built: show the checked feedback, if it has been checked
function finishRender(q, a, checked) {
  if (!checked) return;
  showFeedback(q, a);
}

function showFeedback(q, a) {
  const g = S.grades[S.i];
  const manual = g && g.ok === null;
  const ok = g && g.ok === true;
  fbBox.innerHTML = '';
  fbBox.className = 'fb ' + (manual ? 'neutral' : ok ? 'good' : 'bad');
  if (manual) {
    fbBox.appendChild(el('div', 'fbtitle', 'الإجابة النموذجية'));
    (q.model || []).forEach(m => {
      const line = el('div', 'model');
      line.appendChild(ltr(m));
      fbBox.appendChild(line);
    });
    if (Array.isArray(q.check) && q.check.length) {
      fbBox.appendChild(el('div', 'qhinline', 'اتأكد إن إجابتك فيها:'));
      const ul = el('ul', 'checklist');
      q.check.forEach(c => ul.appendChild(el('li', null, c)));
      fbBox.appendChild(ul);
    }
    fbBox.appendChild(el('div', 'fbreason', 'سؤال كتابة بيتصحح من المدرّس — قارن إجابتك بالنموذج فوق.'));
    return;
  }
  fbBox.appendChild(el('div', 'fbtitle', ok ? 'إجابة صح ✓' : 'الإجابة مش صح ✗'));
  const gv = givenText(q, a);
  if (gv) {
    const line = el('div', 'fbans');
    line.appendChild(document.createTextNode('إجابتك: '));
    line.appendChild(ltr(gv));
    fbBox.appendChild(line);
  }
  const right = el('div', 'fbans');
  right.appendChild(document.createTextNode('الصح: '));
  right.appendChild(ltr(correctText(q)));
  fbBox.appendChild(right);
  if (q.why_ar) fbBox.appendChild(el('div', 'fbreason', q.why_ar));
  if (ok && q.type === 'rewrite') {
    const notes = q.answer.map((want, i) => surfaceNote(want, (a || [])[i] || '')).filter(Boolean);
    if (notes.length) fbBox.appendChild(el('div', 'fbnote', notes[0]));
  }
}

$('check').addEventListener('click', () => {
  if (S.checked[S.i]) return;
  const q = S.list[S.i];
  const a = S.answers[S.i];
  const ok = gradeOne(q, a);
  S.grades[S.i] = { ok };
  S.checked[S.i] = true;
  renderQ();
  const y = fbBox.getBoundingClientRect().top + window.scrollY - 90;
  window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
  $('next').focus({ preventScroll: true });
});

$('next').addEventListener('click', () => {
  if (!S.checked[S.i]) return;
  if (S.i + 1 < S.list.length) { S.i++; renderQ(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  else finish();
});

// ---------- the run log the dashboard reads ----------
// One compact record per finished run. A reload on the result sheet re-runs finish(),
// so records are keyed by run id and never counted twice.
function recordRun(rows) {
  if (!storageOK) return;
  try {
    const raw = localStorage.getItem(HIST_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const id = S.runId || ('r' + Date.now());
    if (list.some(x => x.id === id)) return;
    const rec = {
      id,
      at: Date.now(),
      v: (S.data && S.data.version) || '',
      scope: S.scopeText,
      mode: S.mode,
      unit: S.mode === 'unit' ? S.unit : 0,
      skill: S.mode === 'skill' ? S.skill : '',
      total: rows.length,
      auto: rows.filter(r => r.ok !== null).length,
      correct: rows.filter(r => r.ok === true).length,
      rows: rows.map(r => ({ i: r.q.id, s: r.q.skill, u: r.q.unit || 0, o: r.ok === null ? null : (r.ok ? 1 : 0) }))
    };
    list.push(rec);
    localStorage.setItem(HIST_KEY, JSON.stringify(list.slice(-HIST_MAX)));
  } catch (e) { /* storage full or blocked: the exam itself keeps working */ }
}

// ---------- result sheet ----------
function skillTitle(id) {
  const s = S.data.skills.find(x => x.id === id);
  return s ? s.title_ar : id;
}

function finish() {
  const rows = S.list.map((q, i) => {
    const g = S.grades[i];
    return { q, a: S.answers[i], ok: g ? g.ok : gradeOne(q, S.answers[i]) };
  });
  const auto = rows.filter(r => r.ok !== null);
  const correct = auto.filter(r => r.ok === true).length;
  const manual = rows.length - auto.length;
  const pct = auto.length ? Math.round(correct * 100 / auto.length) : 0;

  const bySkill = new Map();
  rows.forEach(r => {
    if (r.ok === null) return;
    const k = r.q.skill;
    if (!bySkill.has(k)) bySkill.set(k, { ok: 0, total: 0 });
    const s = bySkill.get(k);
    s.total++;
    if (r.ok) s.ok++;
  });

  const res = $('resultView');
  res.innerHTML = '';
  const top = el('div', 'top');
  top.appendChild(el('div', 'crumb', 'امتحان مخصص'));
  top.appendChild(el('h1', 'h1x', 'نتيجة الامتحان'));
  top.appendChild(el('div', 'sub', S.scopeText));
  const pill = el('div', 'pill');
  pill.appendChild(el('span', 'pf', `${arn(correct)} من ${arn(auto.length)} صح · ${arn(pct)}٪`));
  if (manual) {
    pill.appendChild(el('span', 'psep'));
    pill.appendChild(el('span', 'pf', `${arn(manual)} سؤال كتابة بيتصحح من المدرّس`));
  }
  top.appendChild(pill);
  res.appendChild(top);

  const body = el('div', 'body');

  if (bySkill.size > 1) {
    const card = el('div', 'card resside');
    card.appendChild(el('div', 'k', 'النتيجة بالمهارة'));
    const tb = el('table');
    const hr = el('tr');
    ['المهارة', 'صح', 'من'].forEach(t => hr.appendChild(el('th', null, t)));
    tb.appendChild(hr);
    [...bySkill.entries()].sort((x, y) => (x[1].ok / x[1].total) - (y[1].ok / y[1].total)).forEach(([id, v]) => {
      const tr = el('tr');
      const td1 = el('td', null, skillTitle(id));
      td1.style.fontSize = '12.5px';
      tr.appendChild(td1);
      tr.appendChild(el('td', 'c', arn(v.ok)));
      tr.appendChild(el('td', 'c', arn(v.total)));
      tb.appendChild(tr);
    });
    card.appendChild(tb);
    body.appendChild(card);
  }

  const card = el('div', 'card resmain' + (bySkill.size > 1 ? '' : ' full'));
  card.appendChild(el('div', 'k', 'كل سؤال — إجابتك والإجابة الصح'));
  rows.forEach((r, i) => {
    const box = el('div', 'rrow' + (r.ok === null ? ' manual' : r.ok ? ' ok' : ' bad'));
    const h = el('div', 'rh');
    h.appendChild(el('span', 'rn', arn(i + 1)));
    h.appendChild(el('span', 'rskill', skillTitle(r.q.skill)));
    h.appendChild(el('span', 'rmark', r.ok === null ? 'تصحيح يدوي' : r.ok ? '✓' : '✗'));
    box.appendChild(h);
    const qline = el('div', 'rq');
    qline.appendChild(ltr(r.q.q || (r.q.type === 'missing_letter' ? r.q.pattern : r.q.type === 'order' ? r.q.lines.join(' / ') : r.q.type === 'match' ? r.q.pairs.map(p => p[0]).join(' / ') : '')));
    box.appendChild(qline);
    const given = el('div', 'ra');
    given.appendChild(document.createTextNode('إجابتك: '));
    const gv = givenText(r.q, r.a);
    if (gv) given.appendChild(ltr(gv)); else given.appendChild(el('span', 'empty', 'ماجاوبتش'));
    box.appendChild(given);
    const right = el('div', 'rc');
    right.appendChild(document.createTextNode('الصح: '));
    right.appendChild(ltr(correctText(r.q)));
    box.appendChild(right);
    if (r.ok === true && r.q.type === 'rewrite') {
      const notes = r.q.answer.map((want, i) => surfaceNote(want, (r.a || [])[i] || '')).filter(Boolean);
      if (notes.length) box.appendChild(el('div', 'fbnote', notes[0]));
    }
    card.appendChild(box);
  });
  body.appendChild(card);

  const nav = el('div', 'qnav');
  const again = el('button', null, 'امتحان جديد بنفس النطاق');
  again.type = 'button';
  again.addEventListener('click', beginExam);
  const back = el('button', 'ghost', 'غيّر النطاق');
  back.type = 'button';
  back.addEventListener('click', () => { showView('pick'); refresh(); paintResume(); });
  nav.appendChild(again); nav.appendChild(back);
  body.appendChild(nav);
  body.appendChild(el('div', 'foot', 'الامتحان ده اتولّد من بنك الأسئلة على منهج كتاب الوزارة. إجاباتك محفوظة على جهازك بس — لو الصفحة اتقفلت ترجع تلاقي الامتحان والنتيجة زي ما هما. مفيش حاجة بتتبعت لأي مكان.'));
  res.appendChild(body);
  S.done = true;
  recordRun(rows);
  showView('result');
  save();
}

// ---------- resume, and a clean way to start over ----------
function syncPicker() {
  [...document.querySelectorAll('#modeSeg button')].forEach(b => b.classList.toggle('on', b.dataset.mode === S.mode));
  ['unit', 'lessons', 'pages', 'skill'].forEach(m => { $('m-' + m).hidden = m !== S.mode; });
  [...document.querySelectorAll('#unitChips button')].forEach(x => x.classList.toggle('on', +x.dataset.unit === S.unit));
  [...document.querySelectorAll('#lessonList input[type=checkbox]')].forEach(cb => {
    cb.checked = S.lessons.has(cb.value);
    const lab = cb.closest('.lrow');
    if (lab) lab.classList.toggle('on', cb.checked);
  });
  $('fromPage').value = S.from;
  $('toPage').value = S.to;
  if (S.skill) $('skillSel').value = S.skill;
  [...document.querySelectorAll('#countChips button')].forEach(x => x.classList.toggle('on', S.all ? !!x.dataset.all : +x.dataset.n === S.want));
  $('countIn').value = S.want;
  refresh();
}

function paintResume() {
  const box = $('resume');
  box.innerHTML = '';
  const saved = readSave();
  if (!usable(saved)) { box.hidden = true; return; }
  const n = saved.ids.length;
  const at = Math.min((saved.i || 0) + 1, n);
  const card = el('div', 'resume');
  card.appendChild(el('div', 'rtitle', saved.done ? 'فيه امتحان خلصان على الجهاز' : 'فيه امتحان متوقف على الجهاز'));
  if (saved.text) card.appendChild(el('div', 'rsub', saved.text));
  card.appendChild(el('div', 'rsub', saved.done
    ? `النتيجة محفوظة — ${arn(n)} سؤال`
    : `واقف عند سؤال ${arn(at)} من ${arn(n)}`));
  const row = el('div', 'rrow2');
  const go = el('button', 'rgo', saved.done ? 'ورّيني النتيجة' : 'كمّل الامتحان');
  go.type = 'button';
  go.addEventListener('click', () => { if (!tryResume()) { refresh(); paintResume(); } });
  const del = el('button', 'rdel', 'امسحه وابدأ من الأول');
  del.type = 'button';
  del.addEventListener('click', () => { clearSave(); paintResume(); });
  row.appendChild(go);
  row.appendChild(del);
  card.appendChild(row);
  box.appendChild(card);
  box.hidden = false;
}

function tryResume() {
  const saved = readSave();
  if (!usable(saved)) { if (saved) clearSave(); return false; }
  S.mode = saved.scope.mode;
  S.unit = saved.scope.unit;
  S.lessons = new Set(saved.scope.lessons || []);
  S.from = saved.scope.from;
  S.to = saved.scope.to;
  S.skill = saved.scope.skill;
  S.want = saved.scope.want;
  S.all = !!saved.scope.all;
  syncPicker();
  const byId = new Map(S.data.questions.map(q => [q.id, q]));
  S.list = saved.ids.map(id => byId.get(id));
  S.i = Math.max(0, Math.min(saved.i || 0, S.list.length - 1));
  S.answers = (saved.answers || []).slice(0, S.list.length);
  while (S.answers.length < S.list.length) S.answers.push(null);
  S.checked = (saved.checked || []).slice(0, S.list.length);
  while (S.checked.length < S.list.length) S.checked.push(false);
  S.grades = (saved.grades || []).slice(0, S.list.length).map(g => g || undefined);
  while (S.grades.length < S.list.length) S.grades.push(undefined);
  S.scopeText = saved.text || scopeText();
  S.runId = saved.runId || null;
  S.done = !!saved.done;
  $('exScope').textContent = S.scopeText;
  if (S.done) { finish(); return true; }
  showView('exam');
  renderQ();
  return true;
}

function startFresh() {
  clearSave();
  S.list = [];
  S.answers = [];
  S.checked = [];
  S.grades = [];
  S.i = 0;
  S.done = false;
  S.scopeText = '';
  qhost.innerHTML = '';
  fbBox.innerHTML = '';
  fbBox.className = '';
  showView('pick');
  refresh();
  paintResume();
}

// the way out of a resumed run: two taps, so a stray tap never wipes an exam
let freshArmed = false, freshTimer = null;
function disarmFresh() {
  freshArmed = false;
  clearTimeout(freshTimer);
  const b = $('fresh');
  b.textContent = 'امتحان جديد';
  b.classList.remove('armed');
}
$('fresh').addEventListener('click', () => {
  const b = $('fresh');
  if (!freshArmed) {
    freshArmed = true;
    b.textContent = 'متأكد؟ اللي جاوبته هيضيع';
    b.classList.add('armed');
    freshTimer = setTimeout(disarmFresh, 6000);
    return;
  }
  disarmFresh();
  startFresh();
});

// ---------- boot ----------
fetch('exam-data.json')
  .then(r => r.json())
  .then(d => {
    S.data = d;
    if (d.units && d.units.length) {
      S.unit = d.units[0].n;
      [...document.querySelectorAll('#unitChips button')].forEach(x => x.classList.toggle('on', +x.dataset.unit === S.unit));
    }
    if (d.skills && d.skills.length) {
      S.skill = d.skills[0].id;
      $('skillSel').value = S.skill;
    }
    refresh();
    const wantSkill = new URLSearchParams(location.search).get('skill');
    const known = wantSkill && d.skills && d.skills.some(x => x.id === wantSkill);
    if (known) {
      const saved = readSave();
      const paused = usable(saved) && !saved.done;
      S.mode = 'skill';
      S.skill = wantSkill;
      syncPicker();
      if (!paused) { beginExam(); return; }
      paintResume();
      const box = $('resume');
      const note = el('div', 'rsub', 'فيه امتحان متوقف — كمّله أو امسحه الأول، وبعدين ابدأ امتحان المهارة دي.');
      box.firstChild.appendChild(note);
      showView('pick');
      return;
    }
    if (!tryResume()) paintResume();
  })
  .catch(() => {
    $('avail').className = 'avail warn';
    $('avail').textContent = 'مش عارف أحمّل أسئلة الامتحان. اتأكد من النت وحاول تاني.';
  });

refresh();
