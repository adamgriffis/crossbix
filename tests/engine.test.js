// Engine and solver tests: the rules, the shared "Moves left" solver, and the legal-move invariant.
const { test, done, assert, eq, days } = require('./lib.js');
const E = require('../src/engine.js'), S = require('../src/solver.js');
const D = days();
const dayOf = d => ({ size: d.size, metric: d.metric, par: d.par, solution: d.solution });

// The distance the page would show, by brute force: breadth-first over every row and column, one move or one square at a time.
function bfs(day, from, cap) {
  const n = day.size, unit = day.metric === 'steps', ms = S.movesList(n, unit, null);
  if (from === day.solution) return 0;
  const seen = new Set([from]); let frontier = [from];
  for (let d = 0; d < cap; d++) {
    const next = [];
    for (const g of frontier) for (const m of ms) { const h = E.apply(g, n, m); if (!seen.has(h)) { seen.add(h); if (h === day.solution) return d + 1; next.push(h); } }
    frontier = next;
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
test('check: every row and column can move on every day, highlighted or not, however many moves came before', () => {
  for (const d of D) for (const axis of ['r', 'c']) for (let line = 0; line < d.size; line++) for (let k = 1; k < d.size; k++) { const m = { axis, line, k }; eq(E.check(d, m), { ok: true, cost: E.cost(m, d.size, d.metric) }, d.date); }
  const d = D[0]; for (const m of [{ axis: 'x', line: 0, k: 1 }, { axis: 'r', line: d.size, k: 1 }, { axis: 'r', line: -1, k: 1 }, { axis: 'c', line: 0, k: 0 }, { axis: 'c', line: 0, k: d.size }]) eq(E.check(d, m).ok, false, JSON.stringify(m));
});
test('legalMoves lists exactly the moves check allows', () => {
  for (const d of D.filter((_, i) => i % 9 === 0)) {
    const legal = new Set(E.legalMoves(d).map(m => JSON.stringify(m))), all = new Set();
    for (const axis of ['r', 'c']) for (let line = 0; line < d.size; line++) for (let k = 1; k < d.size; k++) { const m = { axis, line, k }; if (E.check(d, m).ok) all.add(JSON.stringify(m)); }
    eq([...legal].sort(), [...all].sort(), d.date); eq(legal.size, 2 * d.size * (d.size - 1), d.date + ' every k on every line');
  }
});
test('highlighted lines are the lines the stored shortest solution uses', () => { for (const d of D) eq(E.freeLines(d.path), d.free, d.date); });
// Sundays are left out here for time. tests/data.test.js and tests/slow.js prove their par with noShorter.
test('"Moves left" is par at the start, and falls by the cost of each move along the stored solution, to zero at the end', () => {
  for (const d of D.filter(x => x.par < 11)) { const left = S.movesLeft(dayOf(d)); let g = d.start, rest = d.par; eq(left(g, d.par + 2), rest, d.date);
    for (const m of d.path) { g = E.apply(g, d.size, m); rest -= E.cost(m, d.size, d.metric); eq(left(g, d.par + 2), rest, d.date + ' after ' + E.lineKey(m)); }
    eq(g, d.solution, d.date); eq(rest, 0); }
});
test('noShorter agrees with "Moves left" on random boards: true up to the fewest moves, false one past it', () => {
  let seed = 5; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (const d of [1, 2, 4, 5].map(w => D.find(x => E.dateDow(x.date) === w))) { const unit = d.metric === 'steps', ms = S.movesList(d.size, unit, null), left = S.movesLeft(dayOf(d));
    for (let t = 0; t < 5; t++) { let g = d.solution; for (let i = 0; i < 4; i++) g = E.apply(g, d.size, ms[Math.floor(rnd() * ms.length)]); const v = left(g, 4); if (!v) continue;
      eq(S.noShorter(g, d.solution, d.size, v, unit), true, d.date + ' ' + g); eq(S.noShorter(g, d.solution, d.size, v + 1, unit), false, d.date + ' ' + g); } }
});
test('"Moves left" equals a brute-force search over every line, for boards reached by random moves (invariant)', () => {
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (const d of D.filter((x, i) => i % 12 === 4 && x.par <= 4)) { const day = dayOf(d), left = S.movesLeft(day), ms = S.movesList(d.size, d.metric === 'steps', null);
    for (let t = 0; t < 6; t++) { let g = d.solution; const len = 1 + Math.floor(rnd() * 4); for (let i = 0; i < len; i++) g = E.apply(g, d.size, ms[Math.floor(rnd() * ms.length)]);
      const want = bfs(day, g, 3), got = left(g, 3); eq(got, want, d.date + ' ' + g); }
  }
});
test('"Moves left" counts a move on a line that is not highlighted: one move away from solved shows one', () => {
  let tried = 0;
  for (const d of D.filter(x => x.metric === 'slides')) { const left = S.movesLeft(dayOf(d));
    for (const axis of ['r', 'c']) for (let i = 0; i < d.size; i++) { if (E.isKey(d.free, axis, i)) continue; const g = E.apply(d.solution, d.size, { axis, line: i, k: 1 }); if (g === d.solution) continue; eq(left(g, 6), 1, d.date); tried++; } }
  assert(tried > 100);
});
// The fewest slides that solve the day with every move on one direction made before any move on the other.
function phasedPar(d, lead) {
  const n = d.size, ms = S.movesList(n, false, null), reach = (s, axis) => { const seen = new Map([[s, 0]]); let fr = [s];
    for (let i = 1; i <= d.par; i++) { const nx = []; for (const g of fr) for (const m of ms) if (m.axis === axis) { const h = E.apply(g, n, m); if (!seen.has(h)) { seen.set(h, i); nx.push(h); } } fr = nx; } return seen; };
  const a = reach(d.start, lead), b = reach(d.solution, lead === 'r' ? 'c' : 'r'); let best = Infinity; for (const [g, c] of a) if (b.has(g)) best = Math.min(best, c + b.get(g)); return best;
}
test('slide days: the order the page shows solves in par, and the other order does not; step days show no order', () => {
  const seen = new Set();
  for (const d of D) { const o = E.orderOf(d); if (d.metric === 'steps') { eq(o, null, d.date); continue; }
    assert(o && o.length === 2, d.date); seen.add(o[0]); eq(phasedPar(d, o[0]), d.par, d.date); assert(phasedPar(d, o[1]) > d.par, d.date + ' the other order also works'); }
  eq([...seen].sort(), ['c', 'r'], 'both orders occur');
});
test('phaseDone turns true exactly when the leading direction of the stored solution is finished', () => {
  for (const d of D.filter(x => x.metric === 'slides')) { const lead = E.orderOf(d)[0], last = d.path.filter(m => m.axis === lead).length; let g = d.start;
    assert(!E.phaseDone(g, d.solution, d.size, lead), d.date + ' start');
    d.path.forEach((m, i) => { g = E.apply(g, d.size, m); eq(E.phaseDone(g, d.solution, d.size, lead), i + 1 >= last, d.date + ' after move ' + (i + 1)); }); }
});
test('solved is true only for the exact solution', () => { for (const d of D.slice(0, 20)) { assert(E.solved(d.solution, d.solution)); assert(!E.solved(d.start, d.solution)); } });
test('the engine loads with no browser, disk or clock', () => {
  const fs = require('fs'), path = require('path');
  for (const f of ['engine.js', 'solver.js', 'gen.js', 'practice.js', 'text.js']) { const t = fs.readFileSync(path.join(__dirname, '../src', f), 'utf8').replace(/\/\/.*$/gm, ''); assert(!/Date\.now|new Date\(\)|document\.|localStorage|window\.(?!CrossbikEngine|CrossbikSolver|CrossbikPractice|CrossbikText)/.test(t.replace(/typeof window[^;]*;?/g, '')), f + ' touches the outside world'); }
});
done('engine tests');
