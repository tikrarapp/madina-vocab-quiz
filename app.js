// The word list is words.csv, in this folder. The quiz shows exactly what is in that file.
const { letters, parseWords, findWord, clash } = window.Words;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = n => `<svg aria-hidden="true"><use href="#i-${n}"/></svg>`;
const arab = s => `<span class="ar" lang="ar">${esc(s)}</span>`;
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('madina-app-' + k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem('madina-app-' + k, JSON.stringify(v)); } catch (e) {} }
};

const MODES = [['mixed', 'Mixed'], ['ar2en', 'Arabic → English'], ['en2ar', 'English → Arabic'], ['plural', 'Plurals']];
const CHOICES = { count: [10, 20, 40, 'All'], related: ['Show', 'Hide'], size: ['Small', 'Medium', 'Large'], theme: ['Auto', 'Light', 'Dark'] };

let DATA = [], weeks = [];
// weeks: null means "all", so a new week joins automatically
const setup = Object.assign({ weeks: null, mode: 'mixed', count: 20, related: 'Show', size: 'Medium', theme: 'Auto' }, store.get('setup'));
let saved = store.get('flags') || [];        // [{w, ar, en}] as they were when flagged
let flags = new Map();                       // current word -> saved entry

// ---- screens. The phone's back button always returns home.
const SCREENS = ['home', 'settings', 'list', 'quiz', 'results'];
let screen = 'home';
function show(id) {
  if (screen === 'home' && id !== 'home') history.pushState({ in: 1 }, '');
  screen = id;
  SCREENS.forEach(x => $(x).hidden = x !== id);
  if (id === 'home') renderHome();
  window.scrollTo(0, 0);
  const h = $(id).querySelector('h1'); if (h) h.focus({ preventScroll: true });
}
window.addEventListener('popstate', () => { if (screen !== 'home') show('home'); });
document.querySelectorAll('[data-home]').forEach(b => b.onclick = () => history.back());

// ---- words
async function load() {
  try {
    const r = await fetch('words.csv');
    if (!r.ok) throw new Error(r.status);
    DATA = parseWords(await r.text());
    weeks = [...new Set(DATA.map(x => x.w))].sort((a, b) => a - b);
    for (const f of saved) { const hit = findWord(DATA, f); if (hit) { flags.set(hit, f); Object.assign(f, { w: hit.w, ar: hit.ar, en: hit.en || f.en }); } }
    store.set('flags', saved);
    renderHome();
  } catch (e) { $('homeTitle').textContent = 'No words'; $('homeSub').textContent = "Couldn't load the words. Check your connection and reload."; }
}
const flagged = () => DATA.filter(d => flags.has(d));
const usable = list => list.filter(d => setup.mode === 'plural' ? d.pl : d.en);
const chosen = () => { const s = (setup.weeks || weeks).filter(w => weeks.includes(w)); return s.length ? s : weeks; };
const weekPool = () => usable(DATA.filter(d => chosen().includes(d.w)));
const plural = (n, s) => `${n} ${s}${n === 1 ? '' : 's'}`;

function weekTitle() {
  const s = chosen().slice().sort((a, b) => a - b);
  if (s.length === weeks.length) return 'All weeks';
  if (s.length === 1) return 'Week ' + s[0];
  if (s.length > 2 && s[s.length - 1] - s[0] === s.length - 1) return `Weeks ${s[0]}–${s[s.length - 1]}`;
  return s.length < 4 ? 'Weeks ' + s.join(', ') : s.length + ' weeks';
}
function renderHome() {
  if (!DATA.length) return;
  const n = weekPool().length, q = setup.count === 'All' ? n : Math.min(n, setup.count);
  $('homeTitle').textContent = weekTitle();
  $('homeSub').textContent = n ? `${plural(q, 'question')} · ${MODES.find(m => m[0] === setup.mode)[1]}` : 'No plurals listed for these words yet';
  $('start').disabled = !n;
  $('nFlagged').textContent = flags.size; $('nAll').textContent = DATA.length;
}

// ---- flags
function setFlag(d, on) {
  if (on === flags.has(d)) return;
  if (on) { const f = { w: d.w, ar: d.ar, en: d.en }; flags.set(d, f); saved.push(f); }
  else { const f = flags.get(d); flags.delete(d); saved = saved.filter(x => x !== f); }
  store.set('flags', saved);
}
function paintFlag(b, d) {
  const on = flags.has(d);
  b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', 'Flag ' + (b.id ? 'this word' : d.en || d.ar));
}
const wordList = ds => `<ul class="words">${ds.map(d => `<li><span>${esc(d.en || 'No meaning yet')}</span>${arab(d.ar)}<button class="icon ${flags.has(d) ? 'on' : ''}" data-k="${DATA.indexOf(d)}" aria-pressed="${flags.has(d)}" aria-label="Flag ${esc(d.en || d.ar)}">${icon('flag')}</button></li>`).join('')}</ul>`;
function onFlagTap(id, after) {
  $(id).onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; const d = DATA[+b.dataset.k]; setFlag(d, !flags.has(d)); paintFlag(b, d); after(); };
}

// ---- settings
function applyLook() {
  const r = document.documentElement;
  if (setup.theme === 'Auto') delete r.dataset.theme; else r.dataset.theme = setup.theme.toLowerCase();
  r.style.setProperty('--ar', { Small: .85, Medium: 1, Large: 1.2 }[setup.size] || 1);
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.body).backgroundColor;
}
const option = (v, label, on, extra = '') => `<button data-v="${v}" aria-pressed="${on}">${label}${extra}</button>`;
function renderSettings() {
  const s = chosen(), all = s.length === weeks.length;
  $('weekCount').textContent = plural(DATA.filter(d => s.includes(d.w)).length, 'word');
  $('setWeeks').innerHTML = option('all', 'All', all) + weeks.map(w => `<button data-v="${w}" aria-label="Week ${w}" aria-pressed="${!all && s.includes(w)}">${w}</button>`).join('');
  $('setMode').innerHTML = MODES.map(([id, name]) => option(id, `<span>${name}</span>`, id === setup.mode, icon('check'))).join('');
  document.querySelectorAll('[data-set]').forEach(el => el.innerHTML = CHOICES[el.dataset.set].map(c => option(c, c, c === setup[el.dataset.set])).join(''));
}
$('settings').addEventListener('click', e => {
  const b = e.target.closest('[data-v]'); if (!b) return;
  const box = b.parentElement, v = b.dataset.v;
  if (box.id === 'setMode') setup.mode = v;
  else if (box.id === 'setWeeks') {
    const n = +v, cur = chosen().length === weeks.length ? [] : chosen();
    const next = v === 'all' ? [] : cur.includes(n) ? cur.filter(x => x !== n) : [...cur, n];
    setup.weeks = next.length && next.length < weeks.length ? next : null;
  } else setup[box.dataset.set] = CHOICES[box.dataset.set].find(c => String(c) === v);
  store.set('setup', setup); applyLook(); renderSettings();
  box.querySelector(`[data-v="${v}"]`).focus({ preventScroll: true });
});
$('openSettings').onclick = () => { renderSettings(); show('settings'); };

// ---- word lists
function flaggedFoot() {
  const n = usable(flagged()).length;
  $('listFoot').hidden = !flags.size;
  $('quizFlagged').disabled = !n;
  $('quizFlagged').textContent = n ? `Quiz these ${n}` : 'No plurals listed for these words';
}
$('openFlagged').onclick = () => {
  $('listTitle').textContent = 'Flagged';
  $('listBody').innerHTML = flags.size ? wordList(flagged()) : '<p class="mute">Nothing flagged yet. Tap the flag during a quiz, or beside any word in All words.</p>';
  onFlagTap('listBody', flaggedFoot); flaggedFoot(); show('list');
};
$('openAll').onclick = () => {
  $('listTitle').textContent = 'All words';
  $('listBody').innerHTML = weeks.map(w => `<h2>Week ${w}</h2>${wordList(DATA.filter(d => d.w === w))}`).join('');
  onFlagTap('listBody', () => {}); $('listFoot').hidden = true; show('list');
};

// ---- questions
function distractors(item, field) {
  const used = new Set([letters(item[field]).toLowerCase()]), out = [];
  const ok = d => d !== item && d[field] && d.en && d.l !== item.l && !clash(d.en, item.en);
  const near = DATA.filter(d => d.w === item.w && ok(d)), far = DATA.filter(d => d.w !== item.w && ok(d));
  for (const d of [...shuffle(near), ...shuffle(far)]) {
    const k = letters(d[field]).toLowerCase();
    if (used.has(k)) continue;
    used.add(k); out.push(d[field]); if (out.length === 3) break;
  }
  return out;
}
function makeQ(item) {
  let m = setup.mode;
  if (m === 'mixed') m = item.pl && Math.random() < 0.2 ? 'plural' : Math.random() < 0.5 ? 'ar2en' : 'en2ar';
  const field = { ar2en: 'en', en2ar: 'ar', plural: 'pl' }[m];
  return { item, m, ans: item[field], opts: shuffle([item[field], ...distractors(item, field)]) };
}

// ---- quiz
let qs = [], qi = 0, right = 0, missed = [], answered = false, lastPool = weekPool;
function start(items, count) {
  if (!items.length) return;
  qs = shuffle(items).slice(0, count === 'All' ? items.length : count).map(makeQ);
  qi = right = 0; missed = []; show('quiz'); renderQ();
}
// shrink long words and phrases until they fit on at most two lines
function fitPrompt(arabic) {
  const p = $('prompt'), scale = arabic ? parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ar')) || 1 : 1;
  const lh = arabic ? 1.7 : 1.1;
  for (let s = (arabic ? 84 : 44) * scale; s >= 24; s -= 4) {
    p.style.fontSize = s + 'px';
    if (p.scrollWidth <= p.parentElement.clientWidth && p.offsetHeight <= s * lh * (s > 48 ? 1.2 : 2.2)) break;
  }
}
function renderQ() {
  const q = qs[qi], arabic = q.m !== 'en2ar', p = $('prompt'); answered = false;
  $('progress').setAttribute('aria-label', `Question ${qi + 1} of ${qs.length}`);
  $('progress').firstElementChild.style.width = `${qi / qs.length * 100}%`;
  p.className = arabic ? 'ar' : ''; p.lang = arabic ? 'ar' : 'en'; p.textContent = arabic ? q.item.ar : q.item.en;
  $('info').innerHTML = q.m === 'plural' ? '<span>Choose the plural</span>' : '';
  $('opts').innerHTML = q.opts.map(o => `<button class="opt">${q.m === 'ar2en' ? `<span>${esc(o)}</span>` : arab(o)}</button>`).join('');
  $('next').hidden = true; paintFlag($('flag'), q.item); fitPrompt(arabic);
  window.scrollTo(0, 0);
}
const related = r => { const m = r.match(/^(.*?)\s*\((.*)\)$/); return `<span>${m ? `${arab(m[1])} ${esc(m[2])}` : `<bdi>${esc(r)}</bdi>`}</span>`; };
function answer(i) {
  const q = qs[qi]; if (answered || !q || i >= q.opts.length) return;
  answered = true;
  const it = q.item, ok = q.opts[i] === q.ans;
  [...$('opts').children].forEach((b, j) => {
    b.disabled = true;
    const good = q.opts[j] === q.ans; if (!good && j !== i) return;
    b.classList.add(good ? 'ok' : 'no'); b.insertAdjacentHTML('beforeend', icon(good ? 'check' : 'x') );
    b.setAttribute('aria-label', `${q.opts[j]}, ${good ? 'correct answer' : 'your answer, wrong'}`);
  });
  if (ok) right++; else missed.push(it);
  $('info').innerHTML = (q.m === 'plural' ? `<span>${esc(it.en)}</span>` : it.pl ? `<span>plural ${arab(it.pl)}</span>` : '') +
    (setup.related === 'Show' && it.rel.length ? `<span class="rel">${it.rel.map(related).join('')}</span>` : '');
  $('progress').firstElementChild.style.width = `${(qi + 1) / qs.length * 100}%`;
  $('next').textContent = qi === qs.length - 1 ? 'See results' : 'Next';
  $('next').hidden = false; $('next').focus({ preventScroll: true }); $('next').scrollIntoView({ block: 'nearest' });
}
function next() { if (!answered) return; answered = false; if (++qi < qs.length) renderQ(); else results(); }
$('opts').onclick = e => { const b = e.target.closest('.opt'); if (b) answer([...$('opts').children].indexOf(b)); };
$('next').onclick = next;
$('flag').onclick = () => { const d = qs[qi].item; setFlag(d, !flags.has(d)); paintFlag($('flag'), d); };
document.addEventListener('keydown', e => { if (screen === 'quiz' && /^[1-4]$/.test(e.key)) answer(+e.key - 1); });
$('start').onclick = () => { lastPool = weekPool; start(weekPool(), setup.count); };
$('quizFlagged').onclick = () => { lastPool = () => usable(flagged()); start(lastPool(), 'All'); };

// ---- results
const flagAllState = () => $('flagAll').hidden = missed.every(d => flags.has(d));
function results() {
  show('results');
  $('score').textContent = `${right} of ${qs.length}`;
  $('reviewHead').hidden = $('retry').hidden = !missed.length;
  $('retry').textContent = missed.length === 1 ? 'Retry this word' : `Retry these ${missed.length}`;
  $('again').classList.toggle('quiet', !!missed.length);
  $('missed').innerHTML = missed.length ? wordList(missed) : '<p class="mute">Nothing to review.</p>';
  flagAllState();
}
onFlagTap('missed', flagAllState);
$('flagAll').onclick = () => { missed.forEach(d => setFlag(d, true)); $('missed').innerHTML = wordList(missed); flagAllState(); };
$('retry').onclick = () => start([...missed], 'All');
$('again').onclick = () => { const p = lastPool(); if (p.length) start(p, lastPool === weekPool ? setup.count : 'All'); else history.back(); };

applyLook();
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', applyLook);
load();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
