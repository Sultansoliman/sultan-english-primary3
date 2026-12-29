// Question bank practice page. No storage, no network: everything lives in the page.
const AR = ['٠','١','٢','٣','٤','٥','٦','٧','٨','٩'];
export const arn = n => String(n).replace(/\d/g, d => AR[+d]);
const norm = s => String(s || '').toLowerCase()
  .replace(/[.,!?;:"'’‘“”()]/g, ' ').replace(/\s+/g, ' ').trim();
const tidy = s => String(s || '').replace(/\s+/g, ' ').trim();
const letters = s => String(s || '').toLowerCase().replace(/[^a-z]/g, '');

export function checkAnswer(q, user) {
  const u = norm(user);
  if (!u) return false;
  const pool = [q.answer, ...(q.accept || [])].map(norm).filter(Boolean);
  return pool.some(a => u === a || u.includes(a));
}
export function checkRewrite(q, user, i) {
  const want = words(q.answer[i] || '');
  return !!want && words(user) === want;
}
// A written answer is compared as words, not as surface form: capitals, commas,
// full stops, question marks and extra spaces never decide whether it is right.
const words = s => String(s || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
// When the words match but the capitals or punctuation do not, we say so as a note,
// not as an error.
export function surfaceNote(wantRaw, gotRaw) {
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
export function checkMissing(q, user) {
  const want = q.answer.split('').filter((ch, i) => q.pattern[i] === '_').join('');
  return letters(user) === want.toLowerCase();
}
export function checkRearrange(q, user) {
  return letters(user) === letters(q.answer);
}
export function checkOrder(q, seq) {
  return seq.length === q.answer.length && seq.every((v, i) => v === q.answer[i]);
}
export function checkMatch(q, pairs) {
  if (pairs.length !== q.pairs.length) return false;
  return pairs.every(([l, r]) => q.pairs.some(([pl, pr]) => pl === l && pr === r));
}
export function checkDialogue(q, picks) {
  return q.turns.filter(t => t.options).every((t, i) => picks[i] === t.answer);
}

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

function init() {
  const dataNode = document.getElementById('qdata');
  if (!dataNode) return;
  const data = JSON.parse(dataNode.textContent);
  const qs = data.questions || [];
  const host = document.getElementById('qhost');
  const barCount = document.getElementById('qcount');
  const barScore = document.getElementById('qscore');
  const barFill = document.getElementById('qprogfill');
  const setCount = (pos, total) => {
    barCount.innerHTML = 'سؤال <b class="num">' + arn(pos) + '</b> من <b class="num">' + arn(total) + '</b>';
    if (barFill) barFill.style.width = Math.round((pos / total) * 100) + '%';
  };
  const fb = document.getElementById('feedback');
  const btnCheck = document.getElementById('check');
  const btnReveal = document.getElementById('reveal');
  const btnNext = document.getElementById('next');
  let i = 0, solved = 0, done = new Set(), state = null;

  function head(q) {
    const box = el('div', 'qhead');
    box.appendChild(el('div', 'qinstr', q.instr_ar));
    const en = el('div', 'qinstr-en', q.instr);
    box.appendChild(en);
    const meta = el('div', 'qmeta');
    meta.appendChild(el('span', 'qpage', 'ص ' + arn(q.page)));
    meta.appendChild(el('span', 'qtype', typeName(q.type)));
    box.appendChild(meta);
    return box;
  }

  function typeName(t) {
    return ({ choose: 'اختار', answer: 'إجابة قصيرة', write: 'اكتب', missing_letter: 'حروف ناقصة',
      rearrange_letters: 'رتّب الحروف', order: 'رتّب الجملة', match: 'وصّل', rewrite: 'ترقيم وحروف كبيرة',
      dialogue: 'كمّل المحادثة' })[t] || t;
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

  function showQuestion() {
    host.innerHTML = '';
    fb.innerHTML = '';
    fb.className = '';
    btnCheck.hidden = true;
    btnReveal.hidden = false;
    btnNext.hidden = true;
    const q = qs[i];
    setCount(i + 1, qs.length);
    barScore.textContent = 'صح ' + arn(solved);
    host.classList.toggle('haspass', !!q.passage);
    const into = q.passage ? el('div', 'qside') : host;
    if (q.passage) { host.appendChild(passageEl(q)); host.appendChild(into); }
    into.appendChild(head(q));
    state = { q, answered: false, correct: false, reveal: revealNow };

    if (q.type === 'choose') {
      const stem = el('div', 'qstem', q.q);
      into.appendChild(stem);
      const list = el('div', 'opts');
      q.options.forEach((opt, idx) => {
        const b = el('button', 'opt');
        b.type = 'button';
        b.appendChild(el('span', 'letter', String.fromCharCode(65 + idx)));
        b.appendChild(el('span', 'otext', opt));
        b.addEventListener('click', () => {
          if (state.answered) return;
          const ok = idx === q.answer;
          b.classList.add(ok ? 'ok' : 'bad');
          if (!ok) {
            list.children[q.answer].classList.add('ok');
          }
          finish(ok);
        });
        list.appendChild(b);
      });
      into.appendChild(list);
    }

    if (q.type === 'answer' || q.type === 'rewrite') {
      if (q.q) into.appendChild(el('div', 'qstem', q.q));
      const lines = q.type === 'rewrite' ? q.lines : [null];
      state.inputs = [];
      lines.forEach((line, li) => {
        if (line) into.appendChild(el('div', 'qline', line));
        const inp = el('input', 'qinput');
        inp.type = 'text';
        inp.dir = 'ltr';
        inp.autocapitalize = 'off';
        inp.autocorrect = 'off';
        inp.spellcheck = false;
        inp.placeholder = 'اكتب إجابتك بالإنجليزي هنا';
        into.appendChild(inp);
        state.inputs.push(inp);
      });
      btnCheck.hidden = false;
    }

    if (q.type === 'write') {
      into.appendChild(el('div', 'qstem', q.q));
      const ta = el('textarea', 'qinput qtext');
      ta.rows = 3;
      ta.dir = 'ltr';
      ta.placeholder = 'اكتب جملتك هنا';
      into.appendChild(ta);
      state.inputs = [ta];
      btnCheck.hidden = true;
      btnReveal.hidden = false;
      btnReveal.textContent = 'ورّيني الإجابة النموذجية';
    }

    if (q.type === 'missing_letter') {
      // One slot per letter of the word: every '_' in the pattern is one removed letter.
      const box = el('div', 'pattern');
      state.gaps = [];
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
          inp.setAttribute('aria-label', 'حرف ناقص');
          state.gaps.push(inp);
          box.appendChild(inp);
        } else {
          box.appendChild(el('span', 'pch', ch));
        }
      });
      into.appendChild(box);
      const hint = el('div', 'qhint', 'الكلمة فيها ' + arn(q.answer.length) + ' حروف. كمّل الحروف الناقصة.');
      into.appendChild(hint);
      btnCheck.hidden = false;
    }

    if (q.type === 'rearrange_letters') {
      const box = el('div', 'tiles');
      q.scrambled.split('').forEach(ch => box.appendChild(el('span', 'tile', ch)));
      into.appendChild(box);
      const inp = el('input', 'qinput');
      inp.type = 'text';
      inp.dir = 'ltr';
      inp.placeholder = 'اكتب الكلمة';
      inp.autocapitalize = 'off';
      inp.spellcheck = false;
      into.appendChild(inp);
      state.inputs = [inp];
      btnCheck.hidden = false;
    }

    if (q.type === 'order') {
      const pool = el('div', 'ordpool');
      const seqBox = el('div', 'ordseq');
      state.seq = [];
      state.pool = pool;
      state.seqBox = seqBox;
      const redraw = () => {
        seqBox.innerHTML = '';
        if (!state.seq.length) seqBox.appendChild(el('div', 'qhint', 'دوس على الجملة بالترتيب الصح.'));
        state.seq.forEach((idx, pos) => {
          const b = el('button', 'orditem picked');
          b.type = 'button';
          b.appendChild(el('span', 'num', arn(pos + 1)));
          b.appendChild(el('span', 'otext', q.lines[idx]));
          b.addEventListener('click', () => {
            if (state.answered) return;
            state.seq = state.seq.filter(v => v !== idx);
            pool.children[idx].classList.remove('gone');
            redraw();
          });
          seqBox.appendChild(b);
        });
      };
      q.lines.forEach((line, idx) => {
        const b = el('button', 'orditem');
        b.type = 'button';
        b.appendChild(el('span', 'otext', line));
        b.addEventListener('click', () => {
          if (state.answered || b.classList.contains('gone')) return;
          state.seq.push(idx);
          b.classList.add('gone');
          redraw();
        });
        pool.appendChild(b);
      });
      into.appendChild(el('div', 'qhint', 'رتّب: دوس على الجملة عشان تحطها في الترتيب.'));
      into.appendChild(seqBox);
      into.appendChild(pool);
      state.redraw = redraw;
      redraw();
      btnCheck.hidden = false;
    }

    if (q.type === 'match') {
      const wrap = el('div', 'matchwrap');
      const left = el('div', 'mcol');
      const right = el('div', 'mcol');
      const pairsBox = el('div', 'pairs');
      state.pairs = [];
      state.selL = null;
      state.selR = null;
      let order = q.pairs.map((p, idx) => idx);
      order = order.concat().sort((a, b) => (a * 7 + 3) % 5 - (b * 7 + 3) % 5 || a - b);
      const redraw = () => {
        left.innerHTML = ''; right.innerHTML = ''; pairsBox.innerHTML = '';
        q.pairs.forEach(([l], idx) => {
          const used = state.pairs.some(p => p[0] === l);
          const b = el('button', 'mitem' + (used ? ' gone' : '') + (state.selL === l ? ' sel' : ''), l);
          b.type = 'button';
          b.addEventListener('click', () => {
            if (state.answered || used) return;
            state.selL = state.selL === l ? null : l;
            redraw();
          });
          left.appendChild(b);
        });
        order.forEach(idx => {
          const [, r] = q.pairs[idx];
          const used = state.pairs.some(p => p[1] === r);
          const b = el('button', 'mitem' + (used ? ' gone' : '') + (state.selR === r ? ' sel' : ''), r);
          b.type = 'button';
          b.addEventListener('click', () => {
            if (state.answered || used) return;
            if (!state.selL) { state.selR = r; redraw(); return; }
            state.pairs.push([state.selL, r]);
            state.selL = null; state.selR = null;
            redraw();
          });
          right.appendChild(b);
        });
        if (!state.pairs.length) pairsBox.appendChild(el('div', 'qhint', 'دوس على الكلمة وبعدين على معناها.'));
        state.pairs.forEach((p, pi) => {
          const b = el('button', 'pair');
          b.type = 'button';
          b.appendChild(el('span', 'pl', p[0]));
          b.appendChild(el('span', 'parrow', '↔'));
          b.appendChild(el('span', 'pr', p[1]));
          b.addEventListener('click', () => {
            if (state.answered) return;
            state.pairs.splice(pi, 1);
            redraw();
          });
          pairsBox.appendChild(b);
        });
      };
      state.redraw = redraw;
      wrap.appendChild(left); wrap.appendChild(right);
      into.appendChild(el('div', 'qhint', 'وصّل الكلمة بمعناها: دوس على الكلمة وبعدين على معناها اللي قصادها.'));
      into.appendChild(wrap);
      into.appendChild(el('div', 'qhint2', 'الجوزات اللي وصّلتها:'));
      into.appendChild(pairsBox);
      redraw();
      btnCheck.hidden = false;
    }

    if (q.type === 'dialogue') {
      const box = el('div', 'dlg');
      state.picks = [];
      q.turns.forEach(t => {
        const row = el('div', 'row');
        row.appendChild(el('span', 'who', t.who + ':'));
        const say = el('span', 'say');
        if (!t.options) {
          say.textContent = t.say;
        } else {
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
          state.picks.push(sel);
          say.appendChild(sel);
          say.appendChild(document.createTextNode(parts[1] || ''));
        }
        row.appendChild(say);
        box.appendChild(row);
      });
      into.appendChild(box);
      btnCheck.hidden = false;
    }

    btnReveal.textContent = q.type === 'write' ? 'ورّيني الإجابة النموذجية' : 'ورّيني الإجابة';
  }

  function finish(ok, note) {
    const q = state.q;
    state.answered = true;
    state.correct = ok;
    if (ok && !done.has(q.id)) { solved++; done.add(q.id); }
    barScore.textContent = 'صح ' + arn(solved);
    fb.className = 'fb ' + (ok ? 'good' : 'bad');
    fb.innerHTML = '';
    fb.appendChild(el('div', 'fbtitle', ok ? 'إجابة صح ✓' : 'الإجابة مش صح ✗'));
    if (note) fb.appendChild(el('div', 'fbnote', note));
    fb.appendChild(el('div', 'fbreason', q.why_ar));
    if (q.type !== 'write') {
      const ansBox = el('div', 'fbans');
      ansBox.appendChild(el('b', null, 'الإجابة: '));
      ansBox.appendChild(el('span', 'ltr', answerText(q)));
      fb.appendChild(ansBox);
    }
    btnCheck.hidden = true;
    btnReveal.hidden = true;
    btnNext.hidden = false;
    btnNext.focus({ preventScroll: true });
    fb.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }

  function answerText(q) {
    if (q.type === 'choose') return q.options[q.answer];
    if (q.type === 'answer') return q.answer;
    if (q.type === 'rewrite') return q.answer.join('  ·  ');
    if (q.type === 'missing_letter') return q.answer;
    if (q.type === 'rearrange_letters') return q.answer;
    if (q.type === 'order') return q.answer.map(i => q.lines[i]).join('  ·  ');
    if (q.type === 'match') return q.pairs.map(p => p[0] + ' = ' + p[1]).join('  ·  ');
    if (q.type === 'dialogue') return q.turns.filter(t => t.options).map(t => t.options[t.answer]).join(' · ');
    return '';
  }

  function revealNow() {
    const q = state.q;
    if (q.type === 'write') {
      const box = el('div', 'fb good');
      box.appendChild(el('div', 'fbtitle', 'إجابة نموذجية'));
      q.model.forEach(m => box.appendChild(el('div', 'ltr model', m)));
      const ul = el('ul', 'checklist');
      q.check.forEach(c => ul.appendChild(el('li', null, c)));
      box.appendChild(el('div', 'qhinline', 'اتأكد إن إجابتك فيها:'));
      box.appendChild(ul);
      const self = el('div', 'selfmark');
      const b1 = el('button', 'opt ok-btn', 'كتبتها صح ✓');
      const b2 = el('button', 'opt bad-btn', 'لسه محتاج تمرين');
      b1.type = 'button'; b2.type = 'button';
      b1.addEventListener('click', () => { state.answered = true; finish(true); });
      b2.addEventListener('click', () => { state.answered = true; finish(false); });
      self.appendChild(b1); self.appendChild(b2);
      box.appendChild(self);
      fb.className = '';
      fb.innerHTML = '';
      fb.appendChild(box);
      btnReveal.hidden = true;
      btnNext.hidden = false;
      fb.scrollIntoView({ behavior: 'smooth', block: 'end' });
      return;
    }
    state.answered = true;
    fb.className = 'fb neutral';
    fb.innerHTML = '';
    fb.appendChild(el('div', 'fbtitle', 'الإجابة'));
    const ansBox = el('div', 'fbans');
    ansBox.appendChild(el('span', 'ltr', answerText(q)));
    fb.appendChild(ansBox);
    fb.appendChild(el('div', 'fbreason', q.why_ar));
    btnReveal.hidden = true;
    btnNext.hidden = false;
    fb.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }

  function doCheck() {
    const q = state.q;
    let ok = false, note = '';
    if (q.type === 'answer') ok = checkAnswer(q, state.inputs[0].value);
    else if (q.type === 'rewrite') {
      ok = state.inputs.every((inp, idx) => checkRewrite(q, inp.value, idx));
      if (ok) note = q.answer.map((want, idx) => surfaceNote(want, state.inputs[idx].value)).filter(Boolean)[0] || '';
    }
    else if (q.type === 'missing_letter') ok = checkMissing(q, state.gaps.map(g => g.value).join(''));
    else if (q.type === 'rearrange_letters') ok = checkRearrange(q, state.inputs[0].value);
    else if (q.type === 'order') ok = checkOrder(q, state.seq);
    else if (q.type === 'match') ok = checkMatch(q, state.pairs);
    else if (q.type === 'dialogue') ok = checkDialogue(q, state.picks.map(s => s.value === '' ? -1 : +s.value));
    finish(ok, note);
  }

  btnCheck.addEventListener('click', doCheck);
  btnReveal.addEventListener('click', () => revealNow());
  btnNext.addEventListener('click', () => {
    if (i + 1 < qs.length) { i++; showQuestion(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    else {
      host.innerHTML = '';
      fb.className = 'fb good';
      fb.innerHTML = '';
      fb.appendChild(el('div', 'fbtitle', 'خلصت الدرس كله 🎉'));
      fb.appendChild(el('div', 'fbreason', 'جاوبت ' + arn(solved) + ' صح من ' + arn(qs.length) + ' سؤال.'));
      const again = el('button', 'opt ok-btn', 'ابدأ من الأول');
      again.type = 'button';
      again.addEventListener('click', () => { i = 0; solved = 0; done = new Set(); showQuestion(); });
      fb.appendChild(again);
      btnNext.hidden = true;
      btnReveal.hidden = true;
      btnCheck.hidden = true;
      barCount.innerHTML = 'خلصت الدرس <b class="num">✓</b>';
      if (barFill) barFill.style.width = '100%';
      barScore.textContent = 'صح ' + arn(solved);
    }
  });
  showQuestion();
}

if (typeof document !== 'undefined') init();
