// Crossbik's generator, built backwards: pattern -> fill -> scramble -> solver par -> checks (spec step 1 to 7).
// Pure: no file or clock access. Everything it needs comes in through `ctx`:
//   { pool, display, dict, recent (Set of answers used in the last 30 days), clues (answer -> clue, optional) }
// The same date and context always give the same day.
const E = require('./engine.js'), S = require('./solver.js');

const REPEAT_DAYS = 30;
function rngFor(date, salt = 0) { // mulberry32, seeded by the date
  let h = 2166136261 ^ salt; for (const c of date) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  let s = h >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const shuffle = (a, rnd) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// The pattern library: every black-square pattern with min..max blacks where every answer has 3 or more letters (so every letter is checked
// Across and Down) and all letters connect. Built row by row, so the library is complete, not a sample.
const patternCache = {};
function patterns(n, minB, maxB) {
  const k = n + ':' + minB + ':' + maxB; if (patternCache[k]) return patternCache[k];
  const rows = [], N = n * n, out = [];
  const bits = m => { let c = 0; while (m) { c += m & 1; m >>= 1; } return c; };
  for (let m = 0; m < (1 << n); m++) { let run = 0, ok = true; for (let c = 0; c <= n; c++) { if (c < n && !((m >> c) & 1)) run++; else { if (run > 0 && run < 3) { ok = false; break; } run = 0; } } if (ok) rows.push(m); }
  const colrun = new Array(n).fill(0), grid = [];
  const connected = g => {
    const start = g.indexOf('A'), seen = new Set([start]), st = [start];
    while (st.length) { const i = st.pop(), r = Math.floor(i / n), c = i % n; for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const rr = r + dr, cc = c + dc; if (rr < 0 || cc < 0 || rr >= n || cc >= n) continue; const j = rr * n + cc; if (g[j] !== '#' && !seen.has(j)) { seen.add(j); st.push(j); } } }
    return seen.size === g.split('').filter(ch => ch !== '#').length;
  };
  (function rec(r, b) {
    if (r === n) {
      for (let c = 0; c < n; c++) if (colrun[c] > 0 && colrun[c] < 3) return;
      if (b < minB) return;
      const g = grid.map(m => { let s = ''; for (let c = 0; c < n; c++) s += (m >> c) & 1 ? '#' : 'A'; return s; }).join('');
      if (connected(g)) out.push(g);
      return;
    }
    for (const m of rows) {
      const nb = b + bits(m); if (nb > maxB) continue;
      const save = colrun.slice(); let ok = true;
      for (let c = 0; c < n; c++) { if ((m >> c) & 1) { if (colrun[c] > 0 && colrun[c] < 3) { ok = false; break; } colrun[c] = 0; } else colrun[c]++; }
      if (ok) { grid.push(m); rec(r + 1, nb); grid.pop(); }
      for (let c = 0; c < n; c++) colrun[c] = save[c];
    }
  })(0, 0);
  return patternCache[k] = out.sort();
}

// Fill a pattern by backtracking over the ranked pool. Higher-ranked words are tried first, with some jitter.
function hash01(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; return (h >>> 0) / 4294967296; }
function fillGrid(pat, n, ctx, rnd, budget = 12000, salt = '') {
  const { slots } = E.slots(pat, n), byLen = {}, avoid = ctx.recent || new Set();
  for (const w of ctx.pool) { if (avoid.has(w)) continue; (byLen[w.length] = byLen[w.length] || []).push(w); }
  const inPool = new Set(); for (const k in byLen) { const a = byLen[k].map((w, i) => [w, (i + 20) * (0.3 + hash01(salt + w))]); a.sort((x, y) => x[1] - y[1]); byLen[k] = a.map(x => x[0]); byLen[k].forEach(w => inPool.add(w)); }
  const cache = new Map(), index = {};
  for (const L in byLen) { index[L] = {}; byLen[L].forEach(w => { for (let i = 0; i < w.length; i++) { const k = i + w[i]; (index[L][k] = index[L][k] || []).push(w); } }); }
  const match = p => {
    let r = cache.get(p); if (r) return r;
    const L = p.length; let base = byLen[L] || [];
    for (let i = 0; i < L; i++) if (p[i] !== '.') { const l = (index[L] && index[L][i + p[i]]) || []; if (l.length < base.length) base = l; }
    r = base.filter(w => { for (let i = 0; i < L; i++) if (p[i] !== '.' && p[i] !== w[i]) return false; return true; });
    cache.set(p, r); return r;
  };
  const grid = pat.split('').map(c => (c === 'A' ? '.' : c)), usedWords = new Set(); let steps = 0;
  const pstr = s => s.cells.map(i => grid[i]).join('');
  const rec = () => {
    if (++steps > budget) return false;
    let best = null, bc = null;
    for (const s of slots) {
      const p = pstr(s); if (!p.includes('.')) continue;
      const c = match(p); let cnt = 0;
      for (const w of c) if (!usedWords.has(w)) { cnt++; if (bc && cnt >= bc.length) break; }
      if (cnt === 0) return false;
      if (!best || cnt < bc.length) { best = s; bc = c.filter(w => !usedWords.has(w)); }
    }
    if (!best) return true;
    for (const w of bc.slice(0, 25)) {
      const saved = best.cells.map(i => grid[i]); best.cells.forEach((i, k) => { grid[i] = w[k]; }); usedWords.add(w);
      let ok = true;
      for (const s of slots) { if (s === best) continue; const p = pstr(s); if (!p.includes('.') && !inPool.has(p)) { ok = false; break; } }
      if (ok) { const all = slots.map(pstr).filter(p => !p.includes('.')); if (new Set(all).size !== all.length) ok = false; }
      if (ok && rec()) return true;
      usedWords.delete(w); best.cells.forEach((i, k) => { grid[i] = saved[k]; });
    }
    return false;
  };
  return rec() ? grid.join('') : null;
}

// Another grid within `depth` slides of the solution that has a real word in every slot would fit the clues but never turn green.
function altFill(sol, n, dict, depth = 3) {
  const { slots } = E.slots(sol, n), ms = S.movesList(n, false, null);
  const words = g => slots.every(s => { let w = ''; for (const i of s.cells) { const ch = g[i]; if (ch === '#') return false; w += ch; } return dict.has(w); });
  let found = null;
  (function dfs(g, d, prev) {
    if (found) return;
    for (const m of ms) {
      if (!S.canFollow(prev, m, false)) continue;
      const h = E.apply(g, n, m);
      if (h !== sol && words(h)) { found = h; return; }
      if (d + 1 < depth) dfs(h, d + 1, m);
      if (found) return;
    }
  })(sol, 0, null);
  return found;
}

const REASONS = ['noFill', 'altFill', 'greenAtStart', 'blacks', 'tiles', 'mix', 'shortcut', 'noScramble', 'noPath', 'noClue'];
function makeDay(date, ctx, opts = {}) {
  const shape = E.shapeOf(date), n = shape.n, unit = shape.metric === 'steps';
  const rnd = rngFor(date, opts.salt || 0), rejects = Object.fromEntries(REASONS.map(r => [r, 0]));
  const P = patterns(n, shape.blacks[0], shape.blacks[1]);
  const attempts = opts.attempts || 800, failed = new Map();
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const open = P.filter(p => (failed.get(p) || 0) < 2), choices = open.length ? open : P;
    const pat = choices[Math.floor(rnd() * choices.length)];
    const sol = opts.solution || fillGrid(pat, n, { ...ctx, pool: ctx.pools ? ctx.pools[n] : ctx.pool }, rnd, opts.budget || 12000, date + ':' + attempt + (opts.saltTag ? ':' + opts.saltTag : ''));
    if (!sol) { rejects.noFill++; failed.set(pat, (failed.get(pat) || 0) + 1); continue; }
    const { slots, nums } = E.slots(sol, n);
    const answers = slots.map(s => s.cells.map(i => sol[i]).join(''));
    const missing = ctx.clues ? answers.filter(a => !ctx.clues[a]) : [];
    if (missing.length) { rejects.noClue++; continue; }
    const sc = scramble(sol, n, shape, slots, rnd, rejects);
    if (!sc) { rejects.noScramble++; continue; }
    if (altFill(sol, n, ctx.dict)) { rejects.altFill++; continue; }
    const path = sc.path || S.path(sc.start, sol, n, sc.par, sc.table);
    if (!path) { rejects.noPath++; continue; }
    const free = E.freeLines(path);
    return {
      date, number: E.dayNumber(date), size: n, metric: shape.metric, par: sc.par,
      solution: sol, start: sc.start, nums, free, path, blacks: E.blackCount(sol),
      slots: slots.map((s, i) => ({ num: s.num, dir: s.dir, cells: s.cells, answer: answers[i], display: ctx.display[answers[i]], clue: ctx.clues ? ctx.clues[answers[i]] : undefined })),
      attempts: attempt, rejects,
    };
  }
  return null;
}

// Scramble the solved grid and prove par. Returns { start, par, path?, table } or null.
function scramble(sol, n, shape, slots, rnd, rejects) {
  const par0 = shape.par, unit = shape.metric === 'steps';
  for (let t = 0; t < 40; t++) {
    let g = sol, lineSet = null, plan = null;
    if (!unit) {
      // Slides: all of one direction, then all of the other, each on a different line, exactly par moves. The order is random and never shown.
      const nr = 1 + Math.floor(rnd() * (par0 - 1)), nc = par0 - nr;
      const pick = (axis, cnt) => shuffle([...Array(n).keys()], rnd).slice(0, cnt).sort((a, b) => a - b).map(line => ({ axis, line, k: 1 + Math.floor(rnd() * (n - 1)) }));
      const rows = pick('r', nr), cols = pick('c', nc), rowsFirst = rnd() < 0.5, used = rowsFirst ? [...rows, ...cols] : [...cols, ...rows];
      for (const m of used) g = E.apply(g, n, m);
      plan = (rowsFirst ? [...cols, ...rows] : [...rows, ...cols]).map(m => E.inverse(m, n));
    } else {
      // Steps: the shape's `lines` count (else 3 to 5 lines), both directions present, each slid 1 to half the grid, total = par, applied in random order.
      const maxc = Math.floor(n / 2), nl = shape.lines || Math.min(par0, Math.ceil(par0 / maxc) + Math.floor(rnd() * 2));
      const all = shuffle([...Array(2 * n).keys()].map(i => (i < n ? 'r' + i : 'c' + (i - n))), rnd), pickL = all.slice(0, nl);
      if (!pickL.some(l => l[0] === 'r') || !pickL.some(l => l[0] === 'c')) { rejects.mix++; continue; }
      const cost = pickL.map(() => 1); let extra = par0 - nl, guard = 0;
      while (extra > 0 && guard++ < 200) { const i = Math.floor(rnd() * nl); if (cost[i] < maxc) { cost[i]++; extra--; } }
      if (extra > 0) { rejects.mix++; continue; }
      const slides = pickL.map((l, i) => ({ axis: l[0], line: +l.slice(1), k: rnd() < 0.5 ? cost[i] : n - cost[i] }));
      for (const m of shuffle(slides, rnd)) g = E.apply(g, n, m);
      lineSet = new Set(pickL);
    }
    // Short scrambles leave some words untouched: up to 30% may start green.
    const greens = slots.filter(s => E.slotDone(g, sol, s)).length;
    if (greens > Math.floor(0.3 * slots.length)) { rejects.greenAtStart++; continue; }
    let blacksOut = 0, out = 0; for (let i = 0; i < n * n; i++) { if (g[i] !== sol[i]) out++; if (sol[i] === '#' && g[i] !== '#') blacksOut++; }
    if (blacksOut < 2) { rejects.blacks++; continue; }
    if (out < 0.3 * n * n) { rejects.tiles++; continue; }
    // Prove par over every line, because the player can move every line. On step days the lines the scramble used are tried before that:
    // it is quicker, and its table also gives the stored path, so the path uses only those lines.
    const G = Math.max(1, Math.floor(par0 / 2)), table = S.goalTable(sol, n, G, unit, lineSet);
    if (S.par(g, n, par0, table) !== par0) { rejects.shortcut++; continue; }
    if (lineSet && !S.noShorter(g, sol, n, par0, unit)) { rejects.shortcut++; continue; }
    return { start: g, par: par0, path: plan, table };
  }
  return null;
}

module.exports = { makeDay, patterns, fillGrid, altFill, scramble, rngFor, REPEAT_DAYS, REASONS };
