// Today's puzzle, chosen by the server's clock. The page never picks a day itself and never holds another day.
const fs = require('fs'), path = require('path');
const C = require('./clues.js'), E = require('./engine.js');
let cache = null;
function load() { return cache || (cache = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/days.json'), 'utf8'))); }
function clock() { // CROSSBIX_NOW pins the clock for tests and previews; a production deployment ignores it.
  const pinned = process.env.CROSSBIX_NOW;
  return pinned && process.env.VERCEL_ENV !== 'production' ? Date.parse(pinned) : Date.now();
}
/** Today's date (YYYY-MM-DD) in a time zone. An unknown zone counts as UTC. */
function dateInZone(nowMs, tz) {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(nowMs));
    const g = k => parts.find(p => p.type === k).value;
    return `${g('year')}-${g('month')}-${g('day')}`;
  } catch (e) { return dateInZone(nowMs, 'UTC'); }
}
/** A day may be served only if every slot has a clue that passes the clue checks. A day without checked clues never ships. */
const servable = d => !!d && d.cluesChecked === true && d.slots.every(s => C.checkClue(s.clue, s.answer, s.display).length === 0);
/** What the page may see of a day: the board, the goal, the lines to highlight, which direction goes before the other (slide days) and the clues. Not the stored shortest solution or the generator's notes. */
function publicDay(d) {
  const { date, number, size, metric, par, solution, start, nums, free, slots } = d;
  return { date, number, size, metric, par, solution, start, nums, free, order: E.orderOf(d), slots: slots.map(({ num, dir, cells, display, clue }) => ({ num, dir, cells, display, clue })) };
}
function today(tz, nowMs = clock(), list = load()) {
  const date = dateInZone(nowMs, tz);
  const d = list.find(x => x.date === date);
  if (d && servable(d)) return { status: 'ok', date, puzzle: publicDay(d) };
  if (!list.length || date < list[0].date) return { status: 'before', date, first: list.length ? list[0].date : null };
  return { status: date > list[list.length - 1].date ? 'after' : 'missing', date };
}
module.exports = { clock, dateInZone, today, publicDay, servable, load };
