// A random player that follows the highlight: it picks a legal move on a highlighted line (E.legalMoves and E.isKey, as on the page) until the
// board is solved or it has used a fixed budget of moves (there is no limit in play, so the bot needs one). It is a sanity check on the weekly ramp, not a measure of human difficulty.
const E = require('../src/engine.js');
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const SLIDE_CAP = 6; // slide days: the bot stops after this many drags
const STEP_EXTRA = 1; // step days: the bot stops after par plus this many squares
function play(d, rnd) {
  let g = d.start, used = 0, moves = 0;
  while (g !== d.solution) {
    if (d.metric === 'steps' ? used >= d.par + STEP_EXTRA : moves >= SLIDE_CAP) return false;
    const legal = E.legalMoves(d).filter(m => E.isKey(d.free, m.axis, m.line)).filter(m => d.metric !== 'steps' || used + E.cost(m, d.size, d.metric) <= d.par + STEP_EXTRA); if (!legal.length) return false;
    const m = legal[Math.floor(rnd() * legal.length)]; g = E.apply(g, d.size, m); used += E.cost(m, d.size, d.metric); moves++;
  }
  return true;
}
function stats(days, games, seed) {
  const out = {}; const rnd = rng(seed);
  for (const d of days) { const w = E.dateDow(d.date), o = out[w] = out[w] || { days: 0, games: 0, wins: 0 }; o.days++; for (let i = 0; i < games; i++) { o.games++; if (play(d, rnd)) o.wins++; } }
  for (const o of Object.values(out)) o.rate = o.wins / o.games;
  return out;
}
module.exports = { stats, play };
