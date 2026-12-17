// Crossbik's engine: the rules, as pure functions with no DOM and no clock.
// A board is a string of n*n characters, row by row. '#' is a black square, any other character is a letter.
// A move is { axis: 'r' | 'c', line, k }: row or column `line` slides k cells right or down (1..n-1), and tiles that leave one edge
// come back at the other. Slots and clue numbers come from the solved grid and never move.
(function (root) {
  const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  // The week (docs/spec-notes.md): 'slides' days count each drag as one move and show "Moves left";
  // 'steps' days count every square a line moves, and have a limit one above par.
  const WEEK = {
    1: { n: 5, par: 2, metric: 'slides', blacks: [6, 6] },
    2: { n: 5, par: 3, metric: 'slides', blacks: [6, 6] },
    3: { n: 5, par: 4, metric: 'slides', blacks: [6, 6] },
    4: { n: 5, par: 5, metric: 'steps', blacks: [4, 6] },
    5: { n: 6, par: 7, metric: 'steps', blacks: [6, 8] },
    6: { n: 6, par: 9, metric: 'steps', blacks: [6, 8] },
    0: { n: 6, par: 11, metric: 'steps', blacks: [6, 8] },
  };
  const LIMIT_ABOVE_PAR = 1;
  const SLIDE_DAYS = [1, 2, 3, 4, 5, 6, 0].filter(d => WEEK[d].metric === 'slides');
  const STEP_DAYS = [1, 2, 3, 4, 5, 6, 0].filter(d => WEEK[d].metric === 'steps');
  const dateDow = date => new Date(date + 'T12:00:00Z').getUTCDay();
  const shapeOf = date => WEEK[dateDow(date)];
  const limitOf = shape => (shape.metric === 'steps' ? shape.par + LIMIT_ABOVE_PAR : null);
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
  const isFree = (free, axis, line) => free[axis].includes(line);
  // The one place that decides whether a move may be played: the line must be free and, on step days, the cost must fit the limit.
  function check(day, used, m) {
    if (!isFree(day.free, m.axis, m.line)) return { ok: false, why: 'locked' };
    const c = cost(m, day.size, day.metric);
    if (day.limit != null && used + c > day.limit) return { ok: false, why: used >= day.limit ? 'none-left' : 'too-many', need: c, left: day.limit - used };
    return { ok: true, cost: c };
  }
  // Every legal move from a board on a day (used by the page to preview and by tests to compare): free lines, every k, cost within the limit.
  function legalMoves(day, used) {
    const out = [];
    for (const axis of ['r', 'c']) for (const line of day.free[axis]) for (let k = 1; k < day.size; k++) { const m = { axis, line, k }; if (check(day, used, m).ok) out.push(m); }
    return out;
  }
  const blackCount = g => { let b = 0; for (const ch of g) if (ch === '#') b++; return b; };
  const api = { DOW, WEEK, LIMIT_ABOVE_PAR, SLIDE_DAYS, STEP_DAYS, FIRST_DAY, dateDow, shapeOf, limitOf, dayNumber, slots, apply, inverse, slotDone, solved, lineKey, cost, totalCost, freeLines, isFree, check, legalMoves, blackCount };
  if (typeof module !== 'undefined') module.exports = api; else root.CrossbikEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
