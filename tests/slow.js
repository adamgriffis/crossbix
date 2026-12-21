// npm run test:slow: a full solver proof of every shipped day (Sundays included), bulk generation of fresh days with reject rates,
// and the random-player ramp. Several minutes. It never writes into data/ or docs/.
const { test, done, assert, eq, days } = require('./lib.js');
const E = require('../src/engine.js'), S = require('../src/solver.js'), G = require('../src/gen.js'), W = require('../src/words.js'), Sim = require('./sim.js');
const D = days();
test('the solver proves par on every shipped day, Sundays included', () => {
  for (const d of D) assert(S.noShorter(d.start, d.solution, d.size, d.par, d.metric === 'steps'), d.date + ' has a way under par');
});
test('bulk generation: 28 fresh days past the shipped range are valid puzzles, and the reject log is complete', () => {
  const ws = W.load({}), pools = { 5: ws.ranked.filter(w => w.length <= 5).slice(0, 5000), 6: ws.ranked.slice(0, 11000) };
  const rejects = {}; let attempts = 0, n = 0;
  for (let t = Date.parse('2027-09-06T12:00:00Z'), i = 0; i < 28; i++, t += 86400000) {
    const date = new Date(t).toISOString().slice(0, 10), x = G.makeDay(date, { pools, display: ws.display, dict: ws.dict, recent: new Set(), clues: null });
    assert(x, date + ' no day'); attempts += x.attempts; n++; for (const [k, v] of Object.entries(x.rejects)) rejects[k] = (rejects[k] || 0) + v;
    const sh = E.shapeOf(date); eq(x.par, sh.par, date); eq(x.size, sh.n); assert(x.start !== x.solution); eq(E.totalCost(x.path, x.size, x.metric), x.par, date); assert(S.noShorter(x.start, x.solution, x.size, x.par, x.metric === 'steps'), date); eq(G.altFill(x.solution, x.size, ws.dict), null, date);
    const known = new Set(G.REASONS); for (const k of Object.keys(x.rejects)) assert(known.has(k), 'unknown reject reason ' + k);
  }
  console.log('attempts', attempts, 'for', n, 'days; rejects', JSON.stringify(rejects)); assert(attempts >= n);
});
test('the ramp: par rises every weekday, and a random player solves Monday more often than Tuesday, and Tuesday more often than Wednesday', () => {
  const pars = [1, 2, 3, 4, 5, 6, 0].map(w => E.WEEK[w].par); for (let i = 1; i < pars.length; i++) assert(pars[i] > pars[i - 1]);
  const st = Sim.stats(D.slice(0, 120), 300, 11), rate = w => st[w].rate;
  console.log('random-player win rate by weekday (Mon..Sun):', [1, 2, 3, 4, 5, 6, 0].map(w => (rate(w) * 100).toFixed(2) + '%').join(' '));
  assert(rate(1) > rate(2) && rate(2) >= rate(3), 'the slide days ramp down for a random player'); assert(rate(1) > Math.max(rate(4), rate(5), rate(6), rate(0)), 'Monday is the easiest');
});
test('doing nothing never wins: no shipped start board is solved', () => { for (const d of D) assert(d.start !== d.solution, d.date); });
done('slow tests');
