// Dashboard: reads the runs saved on this device and says where the student stands.
// Nothing leaves the browser; with thin data it says so instead of inventing a level.
const AR = ['٠','١','٢','٣','٤','٥','٦','٧','٨','٩'];
const arn = n => String(n).replace(/\d/g, d => AR[+d]);
const pct = (a, b) => (b ? Math.round(a * 100 / b) : 0);

const HIST_KEY = 'exam.history.v1';
const SAVE_KEY = 'exam.run.v1';
const MIN_DISTINCT = 15;      // below this we refuse to name a level
const MIN_PER_SKILL = 2;      // a skill needs this many questions before it is rated

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}
function ltr(text) {
  const b = document.createElement('bdi');
  b.dir = 'ltr';
  b.style.unicodeBidi = 'isolate';
  b.textContent = text;
  return b;
}
function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) { return fallback; }
}
function dateAr(ts) {
  try {
    return new Date(ts).toLocaleDateString('ar-EG', { day: 'numeric', month: 'numeric' });
  } catch (e) { return ''; }
}

let DATA = null;
let HIST = [];
let RUN = null;

// ---------- aggregation ----------
// One row per question attempt across every saved run: {id, skill, unit, ok, runId, at}
function attempts() {
  const out = [];
  HIST.forEach(run => {
    (run.rows || []).forEach(r => {
      if (r.o === null || r.o === undefined) return;      // write questions stay out of the numbers
      out.push({ id: r.i, skill: r.s, unit: r.u || 0, ok: !!r.o, runId: run.id, at: run.at });
    });
  });
  return out;
}

// the latest answer for each question: that is where the student stands now
function latestByQuestion(all) {
  const map = new Map();
  all.forEach(a => {
    const cur = map.get(a.id);
    if (!cur || a.at >= cur.at) map.set(a.id, a);
  });
  return [...map.values()];
}

function groupBy(rows, key) {
  const m = new Map();
  rows.forEach(r => {
    const k = key(r);
    if (!m.has(k)) m.set(k, { ok: 0, total: 0, rows: [] });
    const g = m.get(k);
    g.total++;
    if (r.ok) g.ok++;
    g.rows.push(r);
  });
  return m;
}

function knownSkill(id) { return DATA && DATA.skills.some(s => s.id === id); }
function skillTitle(id) {
  const s = DATA && DATA.skills.find(x => x.id === id);
  return s ? s.title_ar : id;
}
function unitTitle(n) {
  const u = DATA && DATA.units.find(x => x.n === n);
  return u ? u.title : '';
}

// ---------- pieces ----------
function bar(percent, cls) {
  const w = el('div', 'dbarwrap' + (cls ? ' ' + cls : ''));
  const i = el('i');
  i.style.width = Math.max(2, Math.min(100, percent)) + '%';
  w.appendChild(i);
  return w;
}

function startButton(skillId, label) {
  const a = el('a', 'dstart', label || 'امتحان على المهارة دي');
  a.href = 'exam.html?skill=' + encodeURIComponent(skillId);
  return a;
}

// ---------- sections ----------
function summary(all, latest) {
  const box = document.getElementById('dashSummary');
  box.innerHTML = '';
  const card = el('div', 'card dashcard');
  card.appendChild(el('div', 'k', 'مستواك دلوقتي'));

  if (!latest.length) {
    card.appendChild(el('div', 'dempty', 'لسه مفيش إجابات محفوظة على الجهاز ده. اعمل امتحان الأول، وبعدها الصفحة دي هتقولك مستواك وإيه اللي محتاج تطوّره.'));
    const cta = el('a', 'dstart', 'ابدأ امتحان');
    cta.href = 'exam.html';
    card.appendChild(cta);
    card.appendChild(el('div', 'dfoot', 'مفيش أي رقم هنا بيتكتب من غير إجابات حقيقية.'));
    box.appendChild(card);
    return;
  }

  const distinct = latest.length;
  const correct = latest.filter(x => x.ok).length;
  const p = pct(correct, distinct);
  const tries = all.length;

  if (distinct < MIN_DISTINCT) {
    const head = el('div', 'dhead');
    head.appendChild(el('span', 'dlevel warn', 'لسه مش كفاية'));
    card.appendChild(head);
    card.appendChild(el('div', 'dsub', `جاوبت ${arn(distinct)} سؤال بس. محتاجين ${arn(MIN_DISTINCT)} سؤال على الأقل عشان نقولك مستواك بثقة، فاضل ${arn(MIN_DISTINCT - distinct)}.`));
    card.appendChild(el('div', 'dsub muted', `نسبة مبدئية من ${arn(distinct)} سؤال: ${arn(p)}٪ — مش مستوى، دي حسبة على كام سؤال.`));
    const cta = el('a', 'dstart', 'امتحان كمان');
    cta.href = 'exam.html';
    card.appendChild(cta);
  } else {
    const band = p < 50 ? { t: 'محتاج شغل على الأساسيات', c: 'warn' }
      : p < 75 ? { t: 'في الطريق', c: 'mid' }
      : p < 90 ? { t: 'مستوى كويس', c: 'good' }
      : { t: 'مستوى قوي', c: 'top' };
    const head = el('div', 'dhead');
    head.appendChild(el('span', 'dlevel ' + band.c, band.t));
    head.appendChild(el('span', 'dbig', arn(p) + '٪'));
    card.appendChild(head);
    card.appendChild(bar(p, band.c));
    card.appendChild(el('div', 'dsub', `${arn(correct)} صح من ${arn(distinct)} سؤال مختلف جاوبتهم (${arn(tries)} إجابة كلها).`));
  }
  box.appendChild(card);
}

function skills(all, latest) {
  const box = document.getElementById('dashSkills');
  box.innerHTML = '';
  if (!latest.length) return;

  const per = groupBy(latest, r => r.skill);
  const rated = [...per.entries()]
    .filter(([id, v]) => knownSkill(id) && v.total >= MIN_PER_SKILL)
    .map(([id, v]) => ({ id, ok: v.ok, total: v.total, p: pct(v.ok, v.total) }))
    .sort((a, b) => a.p - b.p || b.total - a.total);

  const weak = rated.filter(s => s.p < 90).slice(0, 5);
  const strong = rated.slice().reverse().filter(s => s.p >= 75).slice(0, 3);

  if (weak.length) {
    const card = el('div', 'card dashcard');
    card.appendChild(el('div', 'k', 'محتاج تشتغل على'));
    weak.forEach(s => {
      const row = el('div', 'drow');
      const info = el('div', 'dinfo');
      const t = el('div', 'dname', skillTitle(s.id));
      info.appendChild(t);
      info.appendChild(el('div', 'dmeta', `${arn(s.ok)} من ${arn(s.total)} صح · ${arn(s.p)}٪`));
      row.appendChild(info);
      row.appendChild(startButton(s.id));
      row.appendChild(bar(s.p, s.p < 50 ? 'warn' : 'mid'));
      card.appendChild(row);
    });
    box.appendChild(card);
  }

  if (strong.length) {
    const card = el('div', 'card dashcard');
    card.appendChild(el('div', 'k', 'أقوى المهارات'));
    strong.forEach(s => {
      const row = el('div', 'drow');
      const info = el('div', 'dinfo');
      info.appendChild(el('div', 'dname', skillTitle(s.id)));
      info.appendChild(el('div', 'dmeta', `${arn(s.ok)} من ${arn(s.total)} صح · ${arn(s.p)}٪`));
      row.appendChild(info);
      row.appendChild(bar(s.p, 'good'));
      card.appendChild(row);
    });
    box.appendChild(card);
  }

  if (!rated.length) {
    const card = el('div', 'card dashcard');
    card.appendChild(el('div', 'k', 'المهارات'));
    card.appendChild(el('div', 'dsub', 'كل مهارة محتاجة سؤالين على الأقل عشان تتقيّم. اعمل امتحان كمان وهرجع أقولك إيه أقوى وإيه أضعف.'));
    box.appendChild(card);
  }
}

function units(all, latest) {
  const box = document.getElementById('dashUnits');
  box.innerHTML = '';
  if (!latest.length) return;
  const per = groupBy(latest, r => r.unit);
  const rows = [...per.entries()].filter(([u]) => u > 0).sort((a, b) => a[0] - b[0]);
  const rev = per.get(0);
  if (!rows.length && !rev) return;

  const card = el('div', 'card dashcard');
  card.appendChild(el('div', 'k', 'بالمهارة والوحدة — الوحدات'));
  rows.forEach(([u, v]) => {
    const p = pct(v.ok, v.total);
    const row = el('div', 'drow');
    const info = el('div', 'dinfo');
    const name = el('div', 'dname');
    name.appendChild(document.createTextNode(`الوحدة ${arn(u)} — `));
    name.appendChild(ltr(unitTitle(u)));
    info.appendChild(name);
    info.appendChild(el('div', 'dmeta', `${arn(v.ok)} من ${arn(v.total)} صح · ${arn(p)}٪`));
    row.appendChild(info);
    row.appendChild(bar(p, p < 50 ? 'warn' : p < 75 ? 'mid' : 'good'));
    card.appendChild(row);
  });
  if (rev) {
    const p = pct(rev.ok, rev.total);
    const row = el('div', 'drow');
    const info = el('div', 'dinfo');
    info.appendChild(el('div', 'dname', 'المراجعات'));
    info.appendChild(el('div', 'dmeta', `${arn(rev.ok)} من ${arn(rev.total)} صح · ${arn(p)}٪`));
    row.appendChild(info);
    row.appendChild(bar(p, p < 50 ? 'warn' : p < 75 ? 'mid' : 'good'));
    card.appendChild(row);
  }
  box.appendChild(card);
}

// accuracy over time: every run that touched a skill, in order
function overTime() {
  const box = document.getElementById('dashTime');
  box.innerHTML = '';
  if (HIST.length < 2) return;

  const card = el('div', 'card dashcard');
  card.appendChild(el('div', 'k', 'الحركة مع الوقت'));

  const perSkill = new Map();
  HIST.slice().sort((a, b) => a.at - b.at).forEach(run => {
    const auto = (run.rows || [])
      .filter(r => r.o !== null && r.o !== undefined)
      .map(r => ({ s: r.s, ok: !!r.o }));
    if (!auto.length) return;
    const g = groupBy(auto, r => r.s);
    g.forEach((v, id) => {
      if (!perSkill.has(id)) perSkill.set(id, []);
      perSkill.get(id).push({ at: run.at, p: pct(v.ok, v.total), total: v.total });
    });
  });

  const moved = [...perSkill.entries()]
    .filter(([, seq]) => seq.length >= 2)
    .map(([id, seq]) => ({ id, seq, first: seq[0].p, last: seq[seq.length - 1].p }))
    .sort((a, b) => (b.last - b.first) - (a.last - a.first));

  if (!moved.length) {
    card.appendChild(el('div', 'dsub', 'لسه مفيش مهارة اتكررت في امتحانين. لما تعيد مهارة، هتشوف هنا إذا كانت اتحسنت ولا لأ.'));
  } else {
    moved.slice(0, 6).forEach(s => {
      const row = el('div', 'drow');
      const info = el('div', 'dinfo');
      info.appendChild(el('div', 'dname', skillTitle(s.id)));
      const seq = el('div', 'dseq');
      s.seq.forEach((x, i) => {
        if (i) seq.appendChild(el('span', 'darrow', '←'));
        seq.appendChild(el('span', 'dpill', arn(x.p) + '٪'));
      });
      const d = s.last - s.first;
      seq.appendChild(el('span', 'dmove ' + (d > 0 ? 'up' : d < 0 ? 'down' : 'flat'),
        d > 0 ? `اتحسنت ${arn(d)} نقطة` : d < 0 ? `نزلت ${arn(-d)} نقطة` : 'زي ما هي'));
      info.appendChild(seq);
      row.appendChild(info);
      card.appendChild(row);
    });
  }

  // the last runs as bars
  const recent = HIST.slice().sort((a, b) => a.at - b.at).slice(-10);
  const strip = el('div', 'dstrip');
  recent.forEach(run => {
    const p = pct(run.correct || 0, run.auto || 0);
    const col = el('div', 'dcol');
    const b = el('div', 'dcolbar');
    const fill = el('i');
    fill.style.height = Math.max(3, Math.min(100, p)) + '%';
    fill.className = p < 50 ? 'warn' : p < 75 ? 'mid' : 'good';
    b.appendChild(fill);
    col.appendChild(b);
    col.appendChild(el('span', 'dcolp', arn(p)));
    col.title = (run.scope || '') + ' — ' + arn(p) + '٪';
    strip.appendChild(col);
  });
  card.appendChild(el('div', 'dsub', 'آخر الامتحانات — كل عمود امتحان، وطوله نسبة الصح.'));
  card.appendChild(strip);
  box.appendChild(card);
}

function runs() {
  const box = document.getElementById('dashRuns');
  box.innerHTML = '';
  if (!HIST.length) return;
  const card = el('div', 'card dashcard');
  card.appendChild(el('div', 'k', 'آخر الامتحانات'));
  HIST.slice().sort((a, b) => b.at - a.at).slice(0, 10).forEach(run => {
    const row = el('div', 'drun');
    const h = el('div', 'drunhead');
    h.appendChild(el('span', 'ddate', dateAr(run.at)));
    h.appendChild(el('span', 'dscope', run.scope || ''));
    row.appendChild(h);
    const p = pct(run.correct || 0, run.auto || 0);
    const meta = el('div', 'dmeta');
    meta.appendChild(document.createTextNode(`${arn(run.correct || 0)} من ${arn(run.auto || 0)} صح · ${arn(p)}٪`));
    if (run.total > run.auto) meta.appendChild(document.createTextNode(` · ${arn(run.total - run.auto)} كتابة بتتصحح يدوي`));
    row.appendChild(meta);
    card.appendChild(row);
  });
  box.appendChild(card);
}

function tools() {
  const box = document.getElementById('dashTools');
  box.innerHTML = '';
  const card = el('div', 'card dashcard');
  card.appendChild(el('div', 'k', 'مسح التقدم'));
  card.appendChild(el('div', 'dsub', 'لو الجهاز ده هيستخدمه طالب تاني، أو بداية ترم جديد: امسح كل الإجابات المحفوظة. مفيش حاجة بتتبعت لأي مكان — كله على المتصفح ده.'));
  const btn = el('button', 'ddanger', 'امسح كل التقدم');
  btn.type = 'button';
  let armed = false, timer = null;
  const disarm = () => { armed = false; clearTimeout(timer); btn.textContent = 'امسح كل التقدم'; btn.classList.remove('armed'); };
  btn.addEventListener('click', () => {
    if (!armed) {
      armed = true;
      btn.textContent = 'متأكد؟ كل الإجابات هتتمسح';
      btn.classList.add('armed');
      timer = setTimeout(disarm, 6000);
      return;
    }
    try {
      localStorage.removeItem(HIST_KEY);
      localStorage.removeItem(SAVE_KEY);
    } catch (e) { /* ignore */ }
    disarm();
    render();
  });
  card.appendChild(btn);
  box.appendChild(card);
}

// a run left open, so the student can pick it up from here too
function pausedRun() {
  if (!RUN || RUN.done || !Array.isArray(RUN.ids) || !RUN.ids.length) return;
  if (!DATA || RUN.v !== DATA.version) return;
  const card = el('div', 'card dashcard');
  card.appendChild(el('div', 'k', 'فيه امتحان متوقف'));
  card.appendChild(el('div', 'dsub', `${RUN.text || ''} — واقف عند سؤال ${arn((RUN.i || 0) + 1)} من ${arn(RUN.ids.length)}`));
  const a = el('a', 'dstart', 'كمّل الامتحان');
  a.href = 'exam.html';
  card.appendChild(a);
  return card;
}

// Wide screens: two columns filled by content height, so a short card never sits
// stretched in a tall empty box next to a long one. Narrow: one column, same order.
const DASH_ORDER = ['dashSummary', 'dashSkills', 'dashUnits', 'dashTime', 'dashRuns', 'dashTools'];

function pack() {
  const host = document.querySelector('.body.dash');
  if (!host) return;
  const nodes = DASH_ORDER.map(id => document.getElementById(id)).filter(Boolean);
  const cols = host.querySelector('.dcols');
  const wide = window.matchMedia('(min-width:900px)').matches;
  // nothing to balance when there is only one section with content: let it use the width
  const filled = nodes.filter(n => n.id !== 'dashSummary' && n.children.length).length;
  if (!wide || filled < 2) {
    if (cols) cols.remove();
    nodes.forEach(n => host.appendChild(n));
    return;
  }
  if (!cols) {
    const made = el('div', 'dcols');
    made.appendChild(el('div', 'dcolA'));
    made.appendChild(el('div', 'dcolB'));
    host.appendChild(made);
  }
  const box = host.querySelector('.dcols');
  host.appendChild(box);
  const a = box.querySelector('.dcolA'), b = box.querySelector('.dcolB');
  a.innerHTML = '';
  b.innerHTML = '';
  nodes.forEach(n => {
    if (n.id === 'dashSummary') { host.insertBefore(n, box); return; }
    (a.offsetHeight <= b.offsetHeight ? a : b).appendChild(n);
  });
}

function render() {
  HIST = (readJSON(HIST_KEY, []) || []).filter(r => r && Array.isArray(r.rows));
  RUN = readJSON(SAVE_KEY, null);
  const all = attempts().filter(a => knownSkill(a.skill));
  const latest = latestByQuestion(all);

  ['dashSummary', 'dashSkills', 'dashUnits', 'dashTime', 'dashRuns', 'dashTools'].forEach(id => {
    const n = document.getElementById(id);
    if (n) n.innerHTML = '';
  });
  summary(all, latest);
  const p = pausedRun();
  if (p) document.getElementById('dashSummary').appendChild(p);
  skills(all, latest);
  units(all, latest);
  overTime();
  runs();
  tools();
  pack();
}

let packTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(packTimer);
  packTimer = setTimeout(pack, 150);
});

fetch('exam-data.json')
  .then(r => r.json())
  .then(d => { DATA = d; render(); })
  .catch(() => {
    const box = document.getElementById('dashSummary');
    box.innerHTML = '';
    const card = el('div', 'card dashcard');
    card.appendChild(el('div', 'k', 'مش عارف أحمّل البيانات'));
    card.appendChild(el('div', 'dsub', 'اتأكد من النت وحاول تاني.'));
    box.appendChild(card);
  });
