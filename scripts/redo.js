// node scripts/redo.js [--dates 2027-01-05,2027-01-06 | --banned | --weekday 4 --from 2026-12-24] [--rescramble] [--clues data/clues.json]
// Regenerates single days of data/days.json in place and leaves every other day alone. The new day avoids the answers of every day
// within 30 days before and after it. --banned picks the days that use a word now in data/banned.txt. Used when a word turns out to be unfit.
// --weekday picks every day of one weekday (0 is Sunday) from --from on. --rescramble keeps each day's solved grid and its clues and
// builds only a new scramble and par: used when a weekday's par or scramble shape changes.
// It writes data/days.json only (and appends to data/generation-log.json).
const fs = require('fs'), path = require('path');
const E = require('../src/engine.js'), { makeDay, REPEAT_DAYS } = require('../src/gen.js'), W = require('../src/words.js'), C = require('../src/clues.js');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const root = path.join(__dirname, '..'), daysFile = path.join(root, arg('days', 'data/days.json')), logFile = path.join(root, 'data/generation-log.json');
const days = JSON.parse(fs.readFileSync(daysFile, 'utf8'));
const clueFile = path.join(root, arg('clues', 'data/clues.json')), clues = fs.existsSync(clueFile) ? JSON.parse(fs.readFileSync(clueFile, 'utf8')) : null;
const { ranked, display, dict } = W.load({ poolSize: 1e9 });
const pools = { 5: ranked.filter(w => w.length <= 5).slice(0, +arg('pool5', 7000)), 6: ranked.slice(0, +arg('pool6', 16500)) };
const banned = new Set(fs.readFileSync(path.join(root, 'data/banned.txt'), 'utf8').split(/\s+/).filter(Boolean).map(w => w.toUpperCase()));
const rescramble = process.argv.includes('--rescramble');
const dates = arg('dates', null) ? arg('dates').split(',')
  : arg('weekday', null) != null ? days.filter(d => E.dateDow(d.date) === +arg('weekday') && d.date >= arg('from', E.FIRST_DAY)).map(d => d.date)
  : days.filter(d => d.slots.some(s => banned.has(s.answer))).map(d => d.date);
const log = fs.existsSync(logFile) ? JSON.parse(fs.readFileSync(logFile, 'utf8')) : [];
for (const date of dates) {
  const i = days.findIndex(d => d.date === date); if (i < 0) throw new Error('no day ' + date);
  const avoid = new Set(); for (const d of days) if (d.date !== date && Math.abs(Date.parse(d.date) - Date.parse(date)) <= REPEAT_DAYS * 86400000) for (const s of d.slots) avoid.add(s.answer);
  const salt = (days[i].redo || 0) + 1, t0 = Date.now();
  const old = days[i];
  const day = makeDay(date, { pools, display, dict, recent: avoid, clues: null }, { salt, saltTag: 'redo' + salt, attempts: +arg('attempts', 3000), ...(rescramble ? { solution: old.solution } : {}) });
  if (!day) throw new Error('could not rebuild ' + date);
  const { attempts, rejects, ...keep } = day; keep.redo = salt;
  if (rescramble) keep.slots = keep.slots.map((s, j) => ({ ...s, clue: old.slots[j].clue }));
  keep.cluesChecked = !!clues && keep.slots.every(s => C.checkClue(s.clue, s.answer, s.display).length === 0);
  days[i] = keep;
  const li = log.findIndex(l => l.date === date); const entry = { date, number: day.number, attempts, ms: Date.now() - t0, rejects, par: day.par, size: day.size, redo: salt };
  if (li >= 0) log[li] = entry; else log.push(entry);
  console.log('rebuilt', date, 'attempts', attempts);
}
fs.writeFileSync(daysFile, JSON.stringify(days)); fs.writeFileSync(logFile, JSON.stringify(log));
