// node scripts/merge-clues.js: merges data/clue-parts/*.json into data/clues.json (keeps handoff clues, parts win on a clash), sorted by answer.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), parts = path.join(root, 'data/clue-parts'), out = path.join(root, 'data/clues.json');
const all = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : {};
for (const f of fs.readdirSync(parts).filter(f => f.endsWith('.json')).sort()) Object.assign(all, JSON.parse(fs.readFileSync(path.join(parts, f), 'utf8')));
const sorted = Object.fromEntries(Object.entries(all).sort(([a], [b]) => (a < b ? -1 : 1)));
fs.writeFileSync(out, JSON.stringify(sorted, null, 1) + '\n');
console.log(Object.keys(sorted).length, 'clues');
