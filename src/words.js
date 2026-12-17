// Word pools for the generator. fill.tsv is the ranked fill list built from the Nediger List (MIT licence, see THIRD-PARTY.md),
// one "FILL<TAB>display" per line, most common first. `dict` is everything that counts as a real entry (for the alternate-fill check);
// `pool` is what the generator may use as an answer: ranked, filtered, and (if data/clues.json is given) only words that have a clue.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
// Abbreviations a newspaper mini would use. Other all-capitals entries (roman numerals, plural initials) are dropped.
const ABBREVIATIONS = new Set('BBC NFL DVD USA ABC DNA NBA CBS NBC NHL CEO FIFA NASA IBM NATO MLB CIA ESPN USSR NASCAR RNA RBI MGM MIT MVP PBS MPH HBO UCLA PGA BMW AKA CNN UFC AAA CPU MLS HTML GPS MBA USB TNT UAE RPG NPR NYC NGO UFO PDF MRI LSD YMCA ABBA IOU HVAC VHS SNL ATM FAQ SUV ETA TBA ASAP RSVP DIY CPR HIV DUI IRS FBI NYC LAX CPA PTA EMT TSA NSA NRA ACLU'.split(' '));
function parse(file) {
  const rows = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    const [f, d] = line.includes('\t') ? line.split('\t') : [line.trim().toUpperCase(), line.trim()];
    rows.push([f.toUpperCase(), d]);
  }
  return rows;
}
function usable(fill, display) {
  if (!/^[A-Z]{3,6}$/.test(fill)) return false;
  if (/['’]/.test(display)) return false;                      // contractions
  if (/^-|-$/.test(display.trim())) return false;              // prefixes such as "multi-"
  if (/^I /.test(display)) return false;                       // partial phrases that start with "I"
  if (/^[A-Za-z]+\.$/.test(display)) return false;
  if (/[A-Z]/.test(display)) return ABBREVIATIONS.has(fill) && display === fill; // keep known abbreviations only
  return true;
}
function load({ fillPath = path.join(__dirname, 'fill.tsv'), blockPath = path.join(__dirname, 'blocklist.txt'), poolSize = 6000, banPath = path.join(root, 'data/banned.txt'), cluePath = null } = {}) {
  const block = new Set(fs.readFileSync(blockPath, 'utf8').split(/\s+/).filter(Boolean).map(w => w.toUpperCase()));
  const ban = fs.existsSync(banPath) ? new Set(fs.readFileSync(banPath, 'utf8').split(/\s+/).filter(Boolean).map(w => w.toUpperCase())) : new Set();
  const clues = cluePath && fs.existsSync(cluePath) ? JSON.parse(fs.readFileSync(cluePath, 'utf8')) : null;
  const display = {}, ranked = [], dict = new Set();
  for (const [w, d] of parse(fillPath)) {
    if (!/^[A-Z]{3,6}$/.test(w) || block.has(w)) continue;
    if (display[w] !== undefined) continue;
    display[w] = d; dict.add(w);
    if (usable(w, d) && !ban.has(w)) ranked.push(w);
  }
  let pool = ranked.slice(0, poolSize);
  if (clues) pool = pool.filter(w => clues[w]);
  return { dict, pool, display, ranked: clues ? ranked.filter(w => clues[w]) : ranked };
}
module.exports = { load, usable, ABBREVIATIONS };
