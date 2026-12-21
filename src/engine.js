// Crossbik's engine: the rules, as pure functions with no DOM and no clock.
// A board is a string of n*n characters, row by row. '#' is a black square, any other character is a letter.
// A move is { axis: 'r' | 'c', line, k }: row or column `line` slides k cells right or down (1..n-1), and tiles that leave one edge
// come back at the other. Slots and clue numbers come from the solved grid and never move.
(function (root) {
  const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  // The week (docs/spec-notes.md): 'slides' days count each drag as one move and show "Moves left";
  // 'steps' days count every square a line moves. No day has a move limit. `lines` (step days) is how many lines the scramble moves.
  const WEEK = {
    1: { n: 5, par: 2, metric: 'slides', blacks: [6, 6] },
    2: { n: 5, par: 3, metric: 'slides', blacks: [6, 6] },
    3: { n: 5, par: 4, metric: 'slides', blacks: [6, 6] },
    4: { n: 5, par: 6, metric: 'steps', blacks: [4, 6], lines: 4 },
    5: { n: 6, par: 7, metric: 'steps', blacks: [6, 8] },
    6: { n: 6, par: 9, metric: 'steps', blacks: [6, 8] },
    0: { n: 6, par: 11, metric: 'steps', blacks: [6, 8] },
  };
  const SLIDE_DAYS = [1, 2, 3, 4, 5, 6, 0].filter(d => WEEK[d].metric === 'slides');
  const STEP_DAYS = [1, 2, 3, 4, 5, 6, 0].filter(d => WEEK[d].metric === 'steps');
  const dateDow = date => new Date(date + 'T12:00:00Z').getUTCDay();
  const shapeOf = date => WEEK[dateDow(date)];
  const FIRST_DAY = '2026-12-17';
  const dayNumber = date => Math.round((Date.parse(date + 'T12:00:00Z') - Date.parse(FIRST_DAY + 'T12:00:00Z')) / 86400000) + 1;

  function slots(sol, n) {
    const at = (r, c) => sol[r * n + c], out = [], nums = new Array(n * n).fill(0);
    let k = 0;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      if (at(r, c) === '#') continue;
      const a = (c === 0 || at(r, c - 1) === '#') && c + 1 < n && at(r, c + 1) !== '#';
      const d = (r === 0 || at(r - 1, c) === '#') && r + 1 < n && at(r + 1, c) !== '#';
      if (a || d) { k++; nums[r * n + c] = k; }
      if (a) { const cells = []; for (let cc = c; cc < n && at(r, cc) !== '#'; cc++) cells.push(r * n + cc); out.push({ num: k, dir: 'A', cells }); }
      if (d) { const cells = []; for (let rr = r; rr < n && at(rr, c) !== '#'; rr++) cells.push(rr * n + c); out.push({ num: k, dir: 'D', cells }); }
    }
    return { slots: out, nums };
  }
  function apply(g, n, m) {
    const a = g.split('');
    if (m.axis === 'r') { const row = a.slice(m.line * n, m.line * n + n); for (let c = 0; c < n; c++) a[m.line * n + (c + m.k) % n] = row[c]; }
    else { const col = []; for (let r = 0; r < n; r++) col.push(a[r * n + m.line]); for (let r = 0; r < n; r++) a[((r + m.k) % n) * n + m.line] = col[r]; }
    return a.join('');
  }
  const inverse = (m, n) => ({ axis: m.axis, line: m.line, k: (n - m.k) % n });
  const slotDone = (g, sol, s) => s.cells.every(i => g[i] === sol[i]);
  const solved = (g, sol) => g === sol;
  const lineKey = m => m.axis + m.line;
  // What a move costs. Slide days: one per drag. Step days: one per square, the short way round.
  const cost = (m, n, metric) => (metric === 'steps' ? Math.min(m.k, n - m.k) : 1);
  const totalCost = (hist, n, metric) => hist.reduce((a, m) => a + cost(m, n, metric), 0);
  const freeLines = path => { const f = { r: [], c: [] }; for (const m of path) if (!f[m.axis].includes(m.line)) f[m.axis].push(m.line); f.r.sort((a, b) => a - b); f.c.sort((a, b) => a - b); return f; };
  // A highlighted line is one the stored shortest solution uses (`free` in the day data). It is a hint. Every line can move.
  const isKey = (free, axis, line) => free[axis].includes(line);
  // The order of the directions on a slide day: ['r', 'c'] when the rows go before the columns, ['c', 'r'] the other way round.
  // Null on a step day, where the shortest solution may mix the directions.
  function orderOf(day) {
    if (day.metric !== 'slides') return null;
    const axes = day.path.map(m => m.axis).filter((a, i, all) => a !== all[i - 1]);
    return axes.length === 2 ? axes : null;
  }
  // True when moves along `axis` have done their part: every line of the other direction holds its own tiles in the right cyclic order,
  // so moves along the other direction alone solve the board.
  function phaseDone(g, sol, n, axis) {
    const other = (b, i) => { let s = ''; for (let j = 0; j < n; j++) s += axis === 'r' ? b[j * n + i] : b[i * n + j]; return s; };
    for (let i = 0; i < n; i++) if (!(other(sol, i) + other(sol, i)).includes(other(g, i))) return false;
    return true;
  }
  // The one place that decides whether a move may be played: any row or column, any distance that changes it. There is no move limit.
  function check(day, m) {
    const whole = (v, lo) => Number.isInteger(v) && v >= lo && v < day.size;
    if (!['r', 'c'].includes(m.axis) || !whole(m.line, 0) || !whole(m.k, 1)) return { ok: false, why: 'notAMove' };
    return { ok: true, cost: cost(m, day.size, day.metric) };
  }
  // Every legal move on a day (used by the page to preview and by tests to compare): every line, every k.
  function legalMoves(day) {
    const out = [];
    for (const axis of ['r', 'c']) for (let line = 0; line < day.size; line++) for (let k = 1; k < day.size; k++) { const m = { axis, line, k }; if (check(day, m).ok) out.push(m); }
    return out;
  }
  const blackCount = g => { let b = 0; for (const ch of g) if (ch === '#') b++; return b; };
  const api = { DOW, WEEK, SLIDE_DAYS, STEP_DAYS, FIRST_DAY, dateDow, shapeOf, dayNumber, slots, apply, inverse, slotDone, solved, lineKey, cost, totalCost, freeLines, isKey, orderOf, phaseDone, check, legalMoves, blackCount };
  if (typeof module !== 'undefined') module.exports = api; else root.CrossbikEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
