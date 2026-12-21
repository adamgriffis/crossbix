// Data tests: every shipped day is a valid puzzle. The solver re-proves each one. Doing nothing never solves.
const { test, done, assert, eq, days, provable } = require('./lib.js');
const E = require('../src/engine.js'), S = require('../src/solver.js'), G = require('../src/gen.js'), C = require('../src/clues.js'), W = require('../src/words.js');
const D = days();
const shape = d => E.shapeOf(d.date);
const ws = W.load({});

test('days run from number 1 on 2026-12-17 to at least 2027-06-13, one a day with no gaps', () => {
  eq(D[0].date, '2026-12-17'); eq(D[0].number, 1); assert(D[D.length - 1].date >= '2027-06-13', 'runway: ' + D[D.length - 1].date); assert(D.length >= 179);
  D.forEach((d, i) => { eq(d.number, i + 1); eq(E.dayNumber(d.date), i + 1); if (i) eq(Date.parse(d.date + 'T12:00:00Z') - Date.parse(D[i - 1].date + 'T12:00:00Z'), 86400000, d.date); });
});
test('size, metric, par and black squares follow the weekday; no day carries a move limit', () => {
  for (const d of D) { const s = shape(d);
    eq(d.size, s.n, d.date); eq(d.metric, s.metric, d.date); eq(d.par, s.par, d.date); assert(!('limit' in d), d.date + ' has a limit field');
    if (s.lines) eq(d.free.r.length + d.free.c.length, s.lines, d.date + ' moves the weekday\'s number of lines');
    assert(d.solution.length === d.size * d.size && d.start.length === d.solution.length, d.date + ' length');
    const b = E.blackCount(d.solution); assert(b >= s.blacks[0] && b <= s.blacks[1], d.date + ' blacks ' + b); eq(d.blacks, b); eq(E.blackCount(d.start), b, 'black squares only move'); }
});
test('Monday to Wednesday are slides (par 2, 3, 4); Thursday to Sunday are single-square steps (6, 7, 9, 11)', () => {
  const by = {}; for (const d of D) (by[E.dateDow(d.date)] = by[E.dateDow(d.date)] || new Set()).add(d.par + d.metric);
  eq([1, 2, 3, 4, 5, 6, 0].map(i => [...by[i]]), [['2slides'], ['3slides'], ['4slides'], ['6steps'], ['7steps'], ['9steps'], ['11steps']]);
});
// The boards a player can reach within par of the start, over the highlighted lines, counted the way the day counts. A brute-force measure of
// how much there is to search; Thursday was smaller than Wednesday when it moved only three or four lines by a square or two.
function searchSpace(d) {
  const ms = S.movesList(d.size, d.metric === 'steps', S.lineSet(d.free)); let seen = new Set([d.start]), fr = [d.start];
  for (let i = 0; i < d.par; i++) { const nx = []; for (const g of fr) for (const m of ms) { const h = E.apply(g, d.size, m); if (!seen.has(h)) { seen.add(h); nx.push(h); } } fr = nx; }
  return seen.size;
}
test('Thursday has more to search than Wednesday', () => {
  const med = dow => { const a = D.filter(d => E.dateDow(d.date) === dow).slice(0, 5).map(searchSpace).sort((x, y) => x - y); return a[a.length >> 1]; };
  const wed = med(3), thu = med(4); assert(thu > wed, `Thursday ${thu} vs Wednesday ${wed}`);
});
test('difficulty is monotonic through the week: par never falls from Monday to Sunday', () => {
  const order = [1, 2, 3, 4, 5, 6, 0].map(i => E.WEEK[i].par); for (let i = 1; i < order.length; i++) assert(order[i] > order[i - 1]);
});
test("doing nothing never solves: the starting scramble is not the solution and no slot set is complete, on every day", () => {
  for (const d of D) { assert(d.start !== d.solution, d.date); assert(!E.solved(d.start, d.solution)); assert(d.start.split('').sort().join('') === d.solution.split('').sort().join(''), 'same tiles'); }
});
test('the stored path solves the start in exactly par, on the day\'s own metric', () => {
  for (const d of D) { let g = d.start, c = 0; for (const m of d.path) { g = E.apply(g, d.size, m); c += E.cost(m, d.size, d.metric); } eq(g, d.solution, d.date); eq(c, d.par, d.date + ' cost'); }
});
test('the solver proves par over every row and column, and no cheaper way exists', () => {
  // The stored path reaches the solution in par (the test above), so par is exact when nothing shorter exists.
  for (const d of provable(D)) assert(S.noShorter(d.start, d.solution, d.size, d.par, d.metric === 'steps'), d.date + ' has a way under par');
});
test('slide days: par holds over every line, so no line gives a shortcut; and the path is one direction, then the other, on different lines', () => {
  for (const d of D.filter(x => x.metric === 'slides')) {
    const T = S.goalTable(d.solution, d.size, Math.max(1, Math.floor(d.par / 2)), false, null); eq(S.par(d.start, d.size, d.par, T), d.par, d.date);
    assert(S.par(d.start, d.size, d.par - 1, T) > d.par - 1, d.date + ' shortcut');
    const axes = d.path.map(m => m.axis); const firstChange = axes.findIndex(a => a !== axes[0]); assert(firstChange > 0, d.date + ' one axis only');
    assert(axes.slice(firstChange).every(a => a !== axes[0]), d.date + ' directions interleave'); eq(new Set(d.path.map(E.lineKey)).size, d.par, d.date + ' distinct lines');
  }
});
test('step days: the path uses three to five lines, in both directions, and exactly those are highlighted', () => {
  for (const d of D.filter(x => x.metric === 'steps')) { const lines = new Set(d.path.map(E.lineKey)); assert(lines.size >= 3 && lines.size <= 5, d.date + ' lines ' + lines.size); assert(d.free.r.length && d.free.c.length, d.date + ' both axes');
    eq(E.freeLines(d.path), d.free); assert(lines.size < 2 * d.size, 'some line is not highlighted'); }
});
test('the start is scrambled enough: at most 30% of words green, at least 2 black squares moved, at least 30% of tiles out of place', () => {
  for (const d of D) { const { slots } = E.slots(d.solution, d.size); const greens = slots.filter(s => E.slotDone(d.start, d.solution, s)).length; assert(greens <= Math.floor(0.3 * slots.length), d.date + ' greens ' + greens + '/' + slots.length);
    let blacks = 0, out = 0; for (let i = 0; i < d.size ** 2; i++) { if (d.start[i] !== d.solution[i]) out++; if (d.solution[i] === '#' && d.start[i] !== '#') blacks++; }
    assert(blacks >= 2, d.date + ' blacks moved ' + blacks); assert(out >= 0.3 * d.size ** 2, d.date + ' tiles out ' + out); }
});
test('no other grid within three slides of the solution reads as real words (no second fill)', () => { for (const d of D) eq(G.altFill(d.solution, d.size, ws.dict), null, d.date); });
test('slots and numbers match the solved grid, and every slot has a clue', () => {
  for (const d of D) { const { slots, nums } = E.slots(d.solution, d.size); eq(d.nums, nums, d.date); eq(d.slots.length, slots.length);
    d.slots.forEach((s, i) => { eq(s.cells, slots[i].cells); eq(s.dir, slots[i].dir); eq(s.num, slots[i].num); eq(s.answer, s.cells.map(c => d.solution[c]).join('')); assert(s.clue && s.clue.length > 0, d.date + ' clue'); }); }
});
test('every answer is a word in the dictionary; none repeats in its grid or within 30 days of itself', () => {
  const seen = new Map();
  D.forEach((d, i) => { const here = new Set();
    for (const s of d.slots) { assert(ws.dict.has(s.answer), d.date + ' ' + s.answer + ' not in the dictionary'); assert(!here.has(s.answer), d.date + ' repeats ' + s.answer); here.add(s.answer);
      const prev = seen.get(s.answer); if (prev !== undefined) assert(i - prev > G.REPEAT_DAYS, d.date + ' ' + s.answer + ' within ' + G.REPEAT_DAYS + ' days of day ' + prev); }
    for (const a of here) seen.set(a, i); });
});
test('every day has checked clues that pass the clue checks; no clue gives the answer away; no two clues in a grid are the same', () => {
  for (const d of D) { eq(d.cluesChecked, true, d.date); const texts = new Set();
    for (const s of d.slots) { const p = C.checkClue(s.clue, s.answer, s.display); eq(p, [], d.date + ' ' + s.answer + ': ' + p.join(', ')); assert(!texts.has(s.clue), d.date + ' same clue twice'); texts.add(s.clue); } }
});
test('the generator core loads with no browser, disk or clock: engine, solver, gen and practice need only each other', () => {
  const fs = require('fs'), path = require('path');
  for (const f of ['engine.js', 'solver.js', 'practice.js']) { const t = fs.readFileSync(path.join(__dirname, '../src', f), 'utf8'); assert(!/\brequire\(['"]fs['"]\)|\bprocess\./.test(t), f + ' reads the disk'); }
  assert(!/\brequire\(['"]fs['"]\)/.test(fs.readFileSync(path.join(__dirname, '../src/gen.js'), 'utf8')), 'gen reads the disk');
});
done('data tests');
