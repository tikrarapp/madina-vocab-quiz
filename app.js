// The word list lives in this Google Sheet. Edit the sheet and the quiz updates by itself.
const SHEET = 'https://docs.google.com/spreadsheets/d/1MTDiQnSWXxZv_gzTpFI0YbKqAL2aJ7Jqmgc1oRSAnno';
const GID = '0';
const SOURCES = [`${SHEET}/export?format=csv&gid=${GID}`, `${SHEET}/gviz/tq?tqx=out:csv&gid=${GID}`];

const { letters, parseWords, findWord, clash } = window.Words;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('madina-app-' + k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem('madina-app-' + k, JSON.stringify(v)); } catch (e) {} }
};

const MODES = [['ar2en', 'Arabic → English'], ['en2ar', 'English → Arabic'], ['plural', 'Plurals'], ['mixed', 'Mixed']];
const COUNTS = [10, 20, 40, 'All'];
const FLAG_SVG = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 1.5v13M3 2.5h8.5l-1.8 3 1.8 3H3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';

let DATA = [], weeks = [], pending = null;
// weeks: null means "all", so a new week joins automatically
const setup = Object.assign({ weeks: null, mode: 'mixed', count: 20, source: 'weeks' }, store.get('setup'));
let saved = store.get('flags') || [];        // [{w, ar, en}] as they were when flagged
let flags = new Map();                       // current word -> saved entry
const visible = id => !$(id).classList.contains('hidden');

// ---- words
function useData(d) {
  DATA = d;
  weeks = [...new Set(d.map(x => x.w))].sort((a, b) => a - b);
  flags = new Map();
  for (const f of saved) { const hit = findWord(d, f); if (hit) { flags.set(hit, f); Object.assign(f, { w: hit.w, ar: hit.ar, en: hit.en || f.en }); } }
  store.set('flags', saved);
  if (visible('setup')) renderSetup();
  if (visible('browse')) renderBrowse();
}
async function fetchText(url) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 10000);
  try { const r = await fetch(url, { signal: c.signal, credentials: 'omit', cache: 'no-store' }); if (!r.ok) throw new Error(r.status); return await r.text(); }
  finally { clearTimeout(t); }
}
const plural = (n, s) => `${n} ${s}${n === 1 ? '' : 's'}`;
function describe(when) { $('status').textContent = `${plural(DATA.length, 'word')}, ${plural(weeks.length, 'week')}. ${when}`; }
async function load() {
  const cached = store.get('csv');
  if (cached) { useData(parseWords(cached)); describe('Checking for new words…'); }
  for (const url of SOURCES) {
    try {
      const text = await fetchText(url), d = parseWords(text);
      // a sign-in page or a half-cleared sheet must never replace a good list
      if (d.length < 20 || d.length < DATA.length / 2) continue;
      store.set('csv', text);
      if (visible('quiz') || visible('results')) pending = d; else { useData(d); }
      if (!pending) describe('Up to date with the sheet.');
      return;
    } catch (e) {}
  }
  if (!DATA.length) { try { useData(parseWords(await fetchText('words.csv'))); } catch (e) {} }
  if (DATA.length) describe("Couldn't reach the sheet, so this is the last saved list.");
  else { $('status').textContent = "Couldn't load the words. Check your connection and reload the page."; $('poolInfo').textContent = ''; }
}

// ---- flags
const isFlagged = d => flags.has(d);
function setFlag(d, on) {
  if (on === isFlagged(d)) return;
  if (on) { const f = { w: d.w, ar: d.ar, en: d.en }; flags.set(d, f); saved.push(f); }
  else { const f = flags.get(d); flags.delete(d); saved = saved.filter(x => x !== f); }
  store.set('flags', saved);
}
function paintFlag(b, d) {
  const on = isFlagged(d);
  b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
  if (b.id === 'qflag') b.innerHTML = FLAG_SVG + (on ? 'Flagged' : 'Flag word');
}

// ---- setup screen
const chosen = () => setup.weeks ? setup.weeks.filter(w => weeks.includes(w)) : weeks;
function poolFor(m, src = setup.source) {
  const w = chosen();
  const p = src === 'flagged' ? DATA.filter(isFlagged) : DATA.filter(d => (w.length ? w : weeks).includes(d.w));
  return p.filter(d => m === 'plural' ? d.pl : d.en);
}
const chip = (attr, val, label, on, n) => `<button class="chip ${on ? 'on' : ''}" aria-pressed="${!!on}" data-${attr}="${val}">${label}${n === undefined ? '' : `<small>${n}</small>`}</button>`;
function renderSetup() {
  const sel = chosen(), all = !setup.weeks || !sel.length || sel.length === weeks.length, fl = setup.source === 'flagged';
  $('sources').innerHTML = chip('s', 'weeks', 'By week', !fl) + chip('s', 'flagged', 'Flagged only', fl, flags.size);
  $('weeksGroup').classList.toggle('hidden', fl);
  $('weeks').innerHTML = chip('w', 'all', 'All', all) + weeks.map(w => chip('w', w, 'Week ' + w, !all && sel.includes(w), DATA.filter(d => d.w === w).length)).join('');
  $('modes').innerHTML = MODES.map(([id, name]) => chip('m', id, name, id === setup.mode)).join('');
  $('counts').innerHTML = COUNTS.map(c => chip('c', c, c, c === setup.count)).join('');
  const n = poolFor(setup.mode).length;
  $('start').disabled = !n;
  $('poolInfo').textContent = !DATA.length ? '' : n ? plural(n, 'word') + ' available'
    : fl ? (flags.size ? 'None of your flagged words work with this question type. Pick another type.' : 'No flagged words yet. Flag words during a quiz, or browse the list below.')
    : 'No words with plurals in these weeks. Pick other weeks or another type.';
}
function onChip(id, attr, fn) {
  $(id).onclick = e => { const b = e.target.closest('.chip'); if (!b) return; const v = b.dataset[attr]; fn(v); store.set('setup', setup); renderSetup(); const f = $(id).querySelector(`[data-${attr}="${v}"]`); if (f) f.focus({ preventScroll: true }); };
}
onChip('sources', 's', v => setup.source = v);
onChip('modes', 'm', v => setup.mode = v);
onChip('counts', 'c', v => setup.count = v === 'All' ? v : +v);
onChip('weeks', 'w', v => {
  if (v === 'all') { setup.weeks = null; return; }
  const n = +v, cur = setup.weeks ? chosen() : [];
  const next = cur.includes(n) ? cur.filter(x => x !== n) : [...cur, n];
  setup.weeks = next.length && next.length < weeks.length ? next : null;
});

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
  if (m === 'plural' && !item.pl) m = 'ar2en';
  const field = { ar2en: 'en', en2ar: 'ar', plural: 'pl' }[m];
  return {
    item, ans: item[field], arabic: m !== 'ar2en',
    prompt: m === 'en2ar' ? `<div class="en">${esc(item.en)}</div>` : `<div class="ar" lang="ar">${esc(item.ar)}</div>`,
    kind: m === 'ar2en' ? 'What does this mean?' : m === 'en2ar' ? 'Which Arabic word is this?' : `What is the plural?${item.en ? ` (${item.en})` : ''}`,
    opts: shuffle([item[field], ...distractors(item, field)])
  };
}

// ---- quiz
let qs = [], qi = 0, right = 0, missed = [], answered = false;
function show(id) { ['setup', 'browse', 'quiz', 'results'].forEach(x => $(x).classList.toggle('hidden', x !== id)); window.scrollTo(0, 0); }
function home() {
  show('setup');
  if (pending) { const d = pending; pending = null; useData(d); describe('Up to date with the sheet.'); }
  renderSetup();
}
function start(items, count = setup.count) {
  if (!items.length) return;
  qs = shuffle(items).slice(0, count === 'All' ? items.length : count).map(makeQ);
  qi = right = 0; missed = []; show('quiz'); renderQ();
}
function renderQ() {
  const q = qs[qi]; answered = false;
  $('qnum').textContent = `Question ${qi + 1} of ${qs.length}`;
  $('qscore').textContent = `${right} correct`;
  $('prog').style.width = `${qi / qs.length * 100}%`;
  $('qkind').textContent = q.kind; $('prompt').innerHTML = q.prompt;
  $('opts').innerHTML = q.opts.map((o, i) => `<button class="opt" data-i="${i}"><span class="k">${i + 1}</span><span class="t ${q.arabic ? 'ar' : ''}">${esc(o)}</span></button>`).join('');
  $('fb').className = 'fb'; $('next').classList.add('hidden');
  paintFlag($('qflag'), q.item);
}
const relHTML = r => { const m = r.match(/^(.*?)\s*\((.*)\)$/); return m ? `<span class="ar">${esc(m[1])}</span> (${esc(m[2])})` : `<bdi>${esc(r)}</bdi>`; };
function answer(i) {
  const q = qs[qi]; if (answered || !q || i >= q.opts.length) return;
  answered = true;
  const ok = q.opts[i] === q.ans, it = q.item;
  [...$('opts').children].forEach((b, j) => { b.disabled = true; if (q.opts[j] === q.ans) b.classList.add('ok'); else if (j === i) b.classList.add('bad'); });
  if (ok) right++; else missed.push(it);
  const big = s => `<span class="ar" style="font-size:20px">${esc(s)}</span>`;
  $('fb').innerHTML = `<b class="${ok ? 'ok' : 'bad'}">${ok ? 'Correct!' : 'Not quite.'}</b> ${big(it.ar)}${it.pl ? ` · pl. ${big(it.pl)}` : ''}${it.en ? ' · ' + esc(it.en) : ''} <span style="color:var(--mute)">(Week ${it.w})</span>` +
    (it.rel.length ? `<div class="rel">Related: ${it.rel.map(relHTML).join(' · ')}</div>` : '');
  $('fb').className = 'fb show';
  $('qscore').textContent = `${right} correct`;
  $('next').textContent = qi === qs.length - 1 ? 'See results' : 'Next';
  $('next').classList.remove('hidden');
  $('next').scrollIntoView({ block: 'nearest' });
}
function next() { if (!answered) return; answered = false; qi++; qi < qs.length ? renderQ() : results(); }
$('opts').onclick = e => { const b = e.target.closest('.opt'); if (b) answer(+b.dataset.i); };
$('next').onclick = next;
$('qflag').onclick = () => { const d = qs[qi].item; setFlag(d, !isFlagged(d)); paintFlag($('qflag'), d); };
document.addEventListener('keydown', e => {
  if (!visible('quiz')) return;
  if (/^[1-4]$/.test(e.key)) answer(+e.key - 1);
  else if (e.key === 'Enter' && answered) { e.preventDefault(); next(); }
});

// ---- word lists (results and browse)
const row = d => `<li><span>${d.en ? esc(d.en) : '<i>meaning missing in the sheet</i>'} <span class="wk">· Week ${d.w}</span></span><span><span class="ar" lang="ar">${esc(d.ar)}</span><button class="flag ic ${isFlagged(d) ? 'on' : ''}" data-k="${DATA.indexOf(d)}" aria-pressed="${isFlagged(d)}" aria-label="Flag ${esc(d.en || d.ar)}">${FLAG_SVG}</button></span></li>`;
function onFlagTap(id, after) {
  $(id).onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; const d = DATA[+b.dataset.k]; setFlag(d, !isFlagged(d)); paintFlag(b, d); after(); };
}
function results() {
  show('results');
  $('pct').textContent = Math.round(right / qs.length * 100) + '%';
  $('raw').textContent = `${right} of ${qs.length} correct`;
  $('missedLbl').textContent = missed.length ? `Words to review (${missed.length})` : 'No mistakes. Excellent!';
  $('retry').classList.toggle('hidden', !missed.length);
  $('missed').innerHTML = missed.map(row).join('');
  toggleFlagAll();
}
const toggleFlagAll = () => $('flagAll').classList.toggle('hidden', missed.every(isFlagged));
onFlagTap('missed', toggleFlagAll);
$('flagAll').onclick = () => { missed.forEach(d => setFlag(d, true)); $('missed').innerHTML = missed.map(row).join(''); toggleFlagAll(); };
$('retry').onclick = () => start([...missed], 'All');
$('again').onclick = home;
$('start').onclick = () => start(poolFor(setup.mode));

function browseHead() { $('browseLbl').textContent = `${flags.size} flagged · tap the flag beside any word you don't know`; $('browseQuiz').disabled = !flags.size; }
function renderBrowse() { browseHead(); $('blist').innerHTML = weeks.map(w => `<div class="wkh">Week ${w}</div><ul class="missed blist">${DATA.filter(d => d.w === w).map(row).join('')}</ul>`).join(''); }
onFlagTap('blist', browseHead);
$('browseBtn').onclick = () => { show('browse'); renderBrowse(); };
$('browseBack').onclick = home;
$('browseQuiz').onclick = () => { setup.source = 'flagged'; if (!poolFor(setup.mode).length) setup.mode = 'mixed'; store.set('setup', setup); start(poolFor(setup.mode)); };

renderSetup();
load();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
