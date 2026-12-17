// node scripts/attach-clues.js [--days data/days.json] [--clues data/clues.json]
// Puts each answer's clue into every slot of every day and sets cluesChecked on a day only if every clue passes the clue checks (src/clues.js).
// A day with a missing or failing clue gets cluesChecked: false, and the server never serves it. Prints which days and answers are missing.
const fs = require('fs'), path = require('path'), C = require('../src/clues.js');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const root = path.join(__dirname, '..'), daysFile = path.join(root, arg('days', 'data/days.json')), clues = JSON.parse(fs.readFileSync(path.join(root, arg('clues', 'data/clues.json')), 'utf8'));
const days = JSON.parse(fs.readFileSync(daysFile, 'utf8')); let ok = 0; const missing = new Set(), failing = [];
for (const d of days) {
  let good = true;
  for (const s of d.slots) { s.clue = clues[s.answer]; const p = C.checkClue(s.clue, s.answer, s.display); if (p.length) { good = false; if (!s.clue) missing.add(s.answer); else failing.push(d.date + ' ' + s.answer + ': ' + p.join(', ')); } }
  d.cluesChecked = good; if (good) ok++;
}
fs.writeFileSync(daysFile, JSON.stringify(days));
console.log(`${ok} of ${days.length} days have checked clues`);
if (missing.size) console.log('missing clues for:', [...missing].sort().join(' '));
if (failing.length) console.log('failing clue checks:\n' + failing.join('\n'));
