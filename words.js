// Turns the Google Sheet (CSV) into the word list, and keeps flags attached when words are corrected.
(function (root) {
  const AR = /[\u0600-\u06FF]/;
  const clean = s => (s || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  // letters only: ignores vowel marks, so fixing a harakah does not make it a different word
  const letters = s => clean(s).normalize('NFC').replace(/[\u064B-\u065F\u0670\u0640]/g, '');

  function parseCSV(text) {
    const rows = []; let row = [], cell = '', q = false;
    text = text.replace(/^\uFEFF/, '');
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (c !== '\r') cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  // Each week starts with a header row: "Original Word, Plural, ..., Week N"
  function parseWords(text) {
    const out = []; let w = 0;
    for (const raw of parseCSV(text)) {
      const c = raw.map(clean);
      const wk = c.map(x => /^week\s*(\d+)$/i.exec(x)).find(Boolean);
      if (wk) { w = +wk[1]; continue; }
      if (/^original word$/i.test(c[0]) || !w) continue;
      let [ar = '', pl = '', en = ''] = c;
      const rel = c.slice(3).filter(Boolean);
      const note = /\(([^)]*)\)/.exec(pl);
      if (note) { pl = clean(pl.replace(note[0], '')); rel.push('Plural note: ' + note[1]); }
      if (!ar && pl) { ar = pl; pl = ''; }
      if (!AR.test(ar)) continue;
      if (!AR.test(pl)) pl = '';
      if (AR.test(en)) en = '';            // Arabic typed in the meaning column: treat as missing
      out.push({ w, ar, pl, en, rel, l: letters(ar) });
    }
    return out;
  }

  // Find the current entry for a saved flag, even after a correction in the sheet
  function findWord(data, f) {
    const l = letters(f.ar), en = f.en.toLowerCase();
    const same = d => d.en.toLowerCase() === en;
    const inWeek = data.filter(d => d.w === f.w), hit = inWeek.filter(d => d.l === l);
    if (hit.length) return hit.find(d => d.ar === f.ar) || hit.find(same) || hit[0];
    const moved = data.filter(d => d.l === l && (d.ar === f.ar || same(d)));
    if (moved.length) return moved[0];
    const respelled = en ? inWeek.filter(same) : [];
    return respelled.length === 1 ? respelled[0] : null;
  }

  // Two meanings clash when one could fairly be accepted for the other ("bird" / "flying thing (bird)")
  const parts = en => en.toLowerCase().split(/[\/,;]/).map(x => x.replace(/[^a-z' ]/g, ' ').replace(/\b(the|a|an)\b/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
  function clash(a, b) {
    return parts(a).some(x => parts(b).some(y => (' ' + x + ' ').includes(' ' + y + ' ') || (' ' + y + ' ').includes(' ' + x + ' ')));
  }

  root.Words = { clean, letters, parseWords, findWord, clash };
  if (typeof module !== 'undefined') module.exports = root.Words;
})(typeof window !== 'undefined' ? window : globalThis);
