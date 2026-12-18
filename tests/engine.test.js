// Engine and solver tests: the rules, the shared "Moves left" solver, and the legal-move invariant.
const { test, done, assert, eq, days, provable } = require('./lib.js');
const E = require('../src/engine.js'), S = require('../src/solver.js');
const D = days();
const dayOf = d => ({ size: d.size, metric: d.metric, free: d.free, solution: d.solution });

// The distance the page would show, by brute force: breadth-first over the free lines, one move or one square at a time.
function bfs(day, from, cap) {
  const n = day.size, unit = day.metric === 'steps', lines = S.lineSet(day.free), ms = S.movesList(n, unit, lines);
  if (from === day.solution) return 0;
  const seen = new Map([[from, 0]]); let frontier = [from];
  for (let d = 0; d < cap; d++) {
    const next = [];
    for (const g of frontier) for (const m of ms) { const h = E.apply(g, n, m); if (!seen.has(h)) { seen.set(h, d + 1); if (h === day.solution) return d + 1; next.push(h); } }
    frontier = next; if (!frontier.length) break;
  }
  return Infinity;
}

test('a move and its inverse give the board back, on every size', () => {
  for (const n of [4, 5, 6]) { const g = Array.from({ length: n * n }, (_, i) => String.fromCharCode(65 + (i % 26))).join('');
    for (const axis of ['r', 'c']) for (let line = 0; line < n; line++) for (let k = 1; k < n; k++) { const m = { axis, line, k }; eq(E.apply(E.apply(g, n, m), n, E.inverse(m, n)), g); } }
});
test('a row slides right and a column slides down, and tiles wrap round', () => {
  eq(E.apply('ABCDEFGHIJKLMNOPQRSTUVWXY', 5, { axis: 'r', line: 0, k: 1 }).slice(0, 5), 'EABCD');
  eq(E.apply('ABCDEFGHIJKLMNOPQRSTUVWXY', 5, { axis: 'c', line: 0, k: 1 })[0], 'U');
});
test('black squares travel with their line', () => { eq(E.apply('A#CDE', 5, { axis: 'r', line: 0, k: 2 }).indexOf('#'), 3 % 5); });
test('slots and numbers come from the solved grid', () => {
  const r = E.slots('AB#CDEFGHIJKLMNOPQRSTUVWX', 5); assert(r.slots.length > 3); eq(r.nums[0], 1);
});
test('slide days cost one per drag, step days cost the squares moved the short way round', () => {
  eq(E.cost({ axis: 'r', line: 0, k: 3 }, 5, 'slides'), 1); eq(E.cost({ axis: 'r', line: 0, k: 3 }, 5, 'steps'), 2); eq(E.cost({ axis: 'r', line: 0, k: 4 }, 6, 'steps'), 2); eq(E.cost({ axis: 'c', line: 1, k: 3 }, 6, 'steps'), 3);
});
test('the week table: par, lines and black squares by weekday; no move limit', () => {
  const w = E.WEEK; eq([1, 2, 3].map(i => w[i].par), [2, 3, 4]); eq([4, 5, 6, 0].map(i => w[i].par), [6, 7, 9, 11]);
  eq(w[4].lines, 4, 'Thursday moves four lines, as many as Wednesday'); assert(!('limitOf' in E) && !('LIMIT_ABOVE_PAR' in E));
  for (const i of [1, 2, 3]) eq(w[i].metric, 'slides'); for (const i of [4, 5, 6, 0]) eq(w[i].metric, 'steps');
  eq(E.dayNumber('2026-12-17'), 1); eq(E.dateDow('2026-12-17'), 4);
});
test('check: locked lines say locked, and every move on a free line passes, however many moves came before', () => {
  for (const d of D.filter(x => x.metric === 'steps').slice(0, 8)) { const free = d.free, n = d.size;
    const lockedLine = [...Array(n).keys()].find(i => !free.r.includes(i)); if (lockedLine !== undefined) eq(E.check(d, { axis: 'r', line: lockedLine, k: 1 }).why, 'locked');
    const a = free.r.length ? { axis: 'r', line: free.r[0] } : { axis: 'c', line: free.c[0] };
    let g = d.start; for (let i = 0; i < d.par * 4; i++) { const m = { ...a, k: 1 + (i % (n - 1)) }; const r = E.check(d, m); eq(r.ok, true, d.date + ' move ' + i); eq(r.cost, E.cost(m, n, d.metric)); g = E.apply(g, n, m); }
  }
});
test('legalMoves lists exactly the moves check allows', () => {
  for (const d of D.filter((_, i) => i % 9 === 0)) {
    const legal = new Set(E.legalMoves(d).map(m => JSON.stringify(m))), all = new Set();
    for (const axis of ['r', 'c']) for (let line = 0; line < d.size; line++) for (let k = 1; k < d.size; k++) { const m = { axis, line, k }; if (E.check(d, m).ok) all.add(JSON.stringify(m)); }
    eq([...legal].sort(), [...all].sort(), d.date); eq(legal.size, (d.free.r.length + d.free.c.length) * (d.size - 1), d.date + ' every k on every free line');
  }
});
test('free lines are the lines the stored shortest solution uses', () => { for (const d of D) eq(E.freeLines(d.path), d.free, d.date); });
test('"Moves left" at the start is par, on every day (same solver the generator proves par with)', () => {
  for (const d of provable(D)) { const left = S.movesLeft(dayOf(d)); eq(left(d.start, d.par + 2), d.par, d.date); }
});
test('"Moves left" falls by the cost of each move along the stored solution, to zero at the end', () => {
  for (const d of provable(D)) { const left = S.movesLeft(dayOf(d)); let g = d.start, rest = d.par;
    for (const m of d.path) { g = E.apply(g, d.size, m); rest -= E.cost(m, d.size, d.metric); eq(left(g, d.par + 2), rest, d.date + ' after ' + E.lineKey(m)); }
    eq(g, d.solution, d.date); eq(rest, 0); }
});
test('"Moves left" equals a brute-force search over the free lines, for boards reached by random moves (invariant)', () => {
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (const d of D.filter((x, i) => i % 6 === 0 && x.par <= 5)) { const day = dayOf(d), left = S.movesLeft(day), ms = S.movesList(d.size, d.metric === 'steps', S.lineSet(d.free));
    for (let t = 0; t < 6; t++) { let g = d.solution; const len = 1 + Math.floor(rnd() * 6); for (let i = 0; i < len; i++) g = E.apply(g, d.size, ms[Math.floor(rnd() * ms.length)]);
      const want = bfs(day, g, 7), got = left(g, 7); eq(got, want, d.date + ' ' + g); }
    eq(left(d.start, 8), bfs(day, d.start, 8), d.date + ' start'); }
});
test('a board that needs a locked line shows as out of reach, not as a number', () => {
  let tried = 0;
  for (const d of D) { const locked = [0, 1, 2, 3, 4, 5].filter(i => i < d.size && !d.free.r.includes(i)); if (!locked.length) continue;
    const g = E.apply(d.solution, d.size, { axis: 'r', line: locked[0], k: 1 }); if (g === d.solution) continue;
    eq(S.movesLeft(dayOf(d))(g, 6), Infinity, d.date); if (++tried >= 5) break; }
  assert(tried >= 3);
});
test('solved is true only for the exact solution', () => { for (const d of D.slice(0, 20)) { assert(E.solved(d.solution, d.solution)); assert(!E.solved(d.start, d.solution)); } });
test('the engine loads with no browser, disk or clock', () => {
  const fs = require('fs'), path = require('path');
  for (const f of ['engine.js', 'solver.js', 'gen.js', 'practice.js', 'text.js']) { const t = fs.readFileSync(path.join(__dirname, '../src', f), 'utf8').replace(/\/\/.*$/gm, ''); assert(!/Date\.now|new Date\(\)|document\.|localStorage|window\.(?!CrossbikEngine|CrossbikSolver|CrossbikPractice|CrossbikText)/.test(t.replace(/typeof window[^;]*;?/g, '')), f + ' touches the outside world'); }
});
done('engine tests');
