// npm run generate -- --from 2026-12-17 --to 2027-06-13 [--pool 4000] [--clues data/clues.json] [--strict] [--out data/days.json] [--log data/generation-log.json]
// Builds every day in the range with src/gen.js and writes the days and a log of attempts and reject reasons. Days are seeded by date and
// each day avoids the answers of the 30 days before it, so running again gives the same days. It writes only the two files named.
// --clues attaches a clue to every slot. --strict also limits answers to words that have a clue, so no day can lack one.
const fs = require('fs'), path = require('path');
const E = require('../src/engine.js'), { makeDay, REPEAT_DAYS } = require('../src/gen.js'), W = require('../src/words.js'), C = require('../src/clues.js');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const flag = k => process.argv.includes('--' + k);
const root = path.join(__dirname, '..');
const from = arg('from', E.FIRST_DAY), to = arg('to', '2027-06-13');
const out = path.resolve(root, arg('out', 'data/days.json')), logFile = path.resolve(root, arg('log', 'data/generation-log.json'));
const cluePath = arg('clues', null) ? path.resolve(root, arg('clues')) : null;
const clues = cluePath && fs.existsSync(cluePath) ? JSON.parse(fs.readFileSync(cluePath, 'utf8')) : null;
const { ranked, display, dict } = W.load({ poolSize: 1e9, cluePath: flag('strict') ? cluePath : null });
const pools = { 5: ranked.filter(w => w.length <= 5).slice(0, +arg('pool5', 5000)), 6: ranked.slice(0, +arg('pool6', 16500)) };
const days = [], log = [], recent = [];
for (let d = new Date(from + 'T12:00:00Z'); d <= new Date(to + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1)) {
  const date = d.toISOString().slice(0, 10), t0 = Date.now();
  const avoid = new Set(recent.slice(-REPEAT_DAYS).flat());
  const day = makeDay(date, { pools, display, dict, recent: avoid, clues });
  if (!day) { console.error('FAILED', date); process.exit(1); }
  recent.push(day.slots.map(s => s.answer));
  const { attempts, rejects, ...keep } = day;
  keep.cluesChecked = !!clues && day.slots.every(s => C.checkClue(s.clue, s.answer, s.display).length === 0);
  days.push(keep);
  log.push({ date, number: day.number, attempts, ms: Date.now() - t0, rejects, par: day.par, size: day.size });
  if (!flag('quiet')) console.error(date, 'par', day.par, 'attempts', attempts, Date.now() - t0 + 'ms');
}
fs.writeFileSync(out, JSON.stringify(days));
fs.writeFileSync(logFile, JSON.stringify(log));
console.log(`wrote ${days.length} days (${from} to ${to}) to ${path.relative(root, out)}`);
