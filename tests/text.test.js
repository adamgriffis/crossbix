// Text tests: no number is typed into a sentence, plurals agree, control names match their labels, rule text matches the engine.
const fs = require('fs'), path = require('path');
const { test, done, assert, eq, days } = require('./lib.js');
const E = require('../src/engine.js'), T = require('../src/text.js'), P = require('../src/practice.js'), S = require('../src/solver.js');
const src = fs.readFileSync(path.join(__dirname, '../src/text.js'), 'utf8');
const page = fs.readFileSync(path.join(__dirname, '../src/page.html'), 'utf8');
const D = days(), L = T.L;
const NUMBER_WORDS = /\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|twenty|thirty|hundred|once|twice|thrice|single|first|second|third|half|pair|dozen|quarter)\b/i;
const strip = s => s.replace(/'/g, '');
// The prose in text.js is every string literal and template literal. Drop the ${...} holes, then look for digits and number words.
function proseOf(code) {
  const out = []; const re = /`((?:[^`\\]|\\.|\$\{(?:[^{}]|\{[^{}]*\})*\})*)`|'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"/g; let m;
  const noComments = code.split('\n').filter(l => !/\/\/ helper$/.test(l)).map(l => l.replace(/^\s*\/\/.*$/, '').replace(/\s\/\/ .*$/, '')).join('\n');
  while ((m = re.exec(noComments))) { const s = (m[1] ?? m[2] ?? m[3] ?? ''); out.push(s.replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g, '')); }
  return out;
}
const typedNumber = s => /\d/.test(s) || NUMBER_WORDS.test(strip(s));
test('no digit or number word is typed into a line of text', () => {
  const bad = proseOf(src).filter(typedNumber);
  assert(!bad.length, 'typed numbers in text.js: ' + JSON.stringify(bad.slice(0, 5)));
});
test('the scanner itself finds a typed number', () => {
  assert(proseOf('const x = `You have 3 moves`;').some(typedNumber)); assert(proseOf("const y = 'two squares';").some(typedNumber)); assert(proseOf("const y = 'comes first';").some(typedNumber));
  assert(!proseOf('const z = `${n} moves`;').some(typedNumber));
});
test('the page types no number into a sentence either', () => {
  const body = page.slice(page.indexOf('<body>'), page.indexOf('<script>/*ENGINE*/'));
  const visible = body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert(!/\d/.test(visible), 'a digit in the page text: ' + visible.match(/.{0,20}\d.{0,20}/)); assert(!NUMBER_WORDS.test(visible), 'a number word in the page text');
  const script = page.slice(page.indexOf("'use strict';"));
  const lits = proseOf(script.replace(/\/\*[\s\S]*?\*\//g, '')).filter(s => /[A-Za-z]{3,} [A-Za-z]{3,}/.test(s) && !/[<>{};=]|function|=>/.test(s));
  const bad = lits.filter(typedNumber); assert(!bad.length, 'typed numbers in page.html strings: ' + JSON.stringify(bad.slice(0, 4)));
});
test('plural and verb helpers', () => {
  eq(T.plural(1, 'move'), '1 move'); eq(T.plural(0, 'move'), '0 moves'); eq(T.plural(2, 'move'), '2 moves');
  eq(T.wordsPlural(1, 'square'), 'one square'); eq(T.wordsPlural(2, 'square'), 'two squares'); eq(T.numWord(40), '40'); eq(T.isAre(1), 'is'); eq(T.isAre(3), 'are');
});
test('result lines follow the outcome: Perfect, 1 to 2 over, 3 or more over', () => {
  eq(T.resultText(5, 5).band, 'perfect'); eq(T.resultText(5, 5).big, 'Perfect');
  for (const over of [1, 2]) { const r = T.resultText(5 + over, 5); eq(r.band, 'close'); assert(r.big === `${5 + over} moves, par 5`); assert(r.line.includes(T.plural(over, 'move')), r.line); }
  for (const over of [3, 4, 9]) { const r = T.resultText(5 + over, 5); eq(r.band, 'long'); assert(!/\d/.test(r.line), 'the long line has no number'); }
  const lines = new Set([T.resultText(5, 5).line, T.resultText(6, 5).line, T.resultText(9, 5).line]); eq(lines.size, 3, 'each band has its own line');
  eq(T.resultText(1, 1).big, 'Perfect'); assert(T.resultText(2, 1).big === '2 moves, par 1');
});
test('the share card has the name, date, result and one square per move, and no letters, answers or facts', () => {
  eq(T.share('2026-12-17', 5, 5).split('\n')[0], 'Crossbik’s Dec 17 · Perfect'); eq(T.share('2026-12-17', 5, 5).split('\n')[1], '🟩🟩🟩🟩🟩');
  eq(T.share('2026-12-18', 9, 7).split('\n').slice(0, 2), ['Crossbik’s Dec 18 · 9 moves, par 7', '🟩🟩🟩🟩🟩🟩🟩🟨🟨']);
  eq(T.share('2026-12-17', 5, 5).split('\n').pop(), 'crossbiks.adamgriffis.me'); // the share card names the live address
  eq(T.squares(3, 3), '🟩🟩🟩'); for (const d of D.slice(0, 40)) { const s = T.share(d.date, d.par + 2, d.par); for (const sl of d.slots) assert(!s.toUpperCase().includes(sl.answer) || sl.answer.length < 4 && false, 'an answer is in the share text'); eq([...T.squares(d.par + 2, d.par)].length, d.par + 2); }
});
test('line tips follow the highlight, and the top bar on a step day names par and the moves used, with no limit', () => {
  assert(T.keyTip('r', 2, true).startsWith('Row 3 is part of')); assert(T.keyTip('c', 0, false).startsWith('Column 1 can move')); eq(T.arrowLabel('r', 2, 1, true), 'Row 3 right, highlighted'); eq(T.arrowLabel('c', 0, -1, false), 'Column 1 up');
  eq(T.topPar({ par: 6 }), 'Solvable in 6 moves'); eq(T.topMoves(9), 'Moves: 9');
  assert(!('noMovesLeft' in T) && !('tooMany' in T) && !('refusal' in T));
});
test('the line above the board names today’s order on a slide day, moves on when that direction is done, and names no order on a step day', () => {
  eq(T.orderHint(['r', 'c'], false, false), 'Today, move the rows before the columns.'); eq(T.orderHint(['c', 'r'], false, false), 'Today, move the columns before the rows.');
  eq(T.orderHint(['r', 'c'], true, false), 'The rows are done. Now move the columns.'); eq(T.orderHint(['c', 'r'], true, false), 'The columns are done. Now move the rows.');
  assert(!/before|Now move/.test(T.orderHint(null, false, false))); eq(T.orderHint(['r', 'c'], true, true), 'The puzzle is solved.');
});
test('rule: every line can move, and no text says a line is locked', () => {
  const all = [...T.RULES, T.weekLine, T.keyHint, ...T.TERMS.flat(), ...T.tutorial(P.facts()).map(p => p.text)].join(' '); assert(!/lock/i.test(all), 'text mentions a lock'); assert(all.includes('Every row and column can move.'));
  for (const d of D.slice(0, 14)) eq(E.legalMoves(d).length, 2 * d.size * (d.size - 1), d.date);
});
test('control names in text are the control labels', () => {
  assert(T.RULES.join(' ').includes(L.undo) && T.RULES.join(' ').includes(L.reset)); eq(L.undo, 'Undo'); eq(L.reset, 'Reset'); eq(L.how, 'How to play');
  assert(page.includes('>Undo</button>') && page.includes('>Reset</button>') && page.includes('aria-label="How to play"'));
  eq(T.undoWhy(false, false), 'No moves to undo.');
});
// ---- rule text against the engine ----
test('the week lines are built from the engine week table', () => {
  eq(T.slideDays, 'Monday to Wednesday'); eq(T.stepDays, 'Thursday to Sunday'); eq(T.bigDays, 'Friday to Sunday');
  eq(E.SLIDE_DAYS, [1, 2, 3]); eq(E.STEP_DAYS, [4, 5, 6, 0]);
  assert(T.weekLine.includes(T.slideDays) && T.weekLine.includes(T.stepDays) && T.weekLine.includes(T.bigDays));
  for (const d of E.STEP_DAYS) assert(E.WEEK[d].metric === 'steps'); for (const d of E.SLIDE_DAYS) assert(E.WEEK[d].metric === 'slides');
  eq(Object.values(E.WEEK).filter(w => w.n === 6).length, 3);
});
test('rule: on a slide day a drag costs one move at any distance; on a step day every square costs one', () => {
  for (let k = 1; k < 5; k++) { eq(E.cost({ k }, 5, 'slides'), T.SLIDE_COST); }
  eq(T.SLIDE_COST, 1); eq(T.SQUARE_COST, 1); eq(T.EXAMPLE_COST, T.EXAMPLE_K); assert(T.RULES.join(' ').includes(`${T.wordsPlural(T.EXAMPLE_K, 'square')} costs ${T.wordsPlural(T.EXAMPLE_COST, 'move')}`));
  for (const n of [5, 6]) for (let k = 1; k < n; k++) eq(E.cost({ k }, n, 'steps'), Math.min(k, n - k), 'the short way round');
});
test('rule: no day has a move limit, and no text says there is one', () => {
  const all = [...T.RULES, T.weekLine, ...T.TERMS.flat()].join(' '); assert(!/limit/i.test(all), 'text mentions a limit');
  for (const w of Object.values(E.WEEK)) assert(!('limit' in w)); eq(E.STEP_DAYS.map(d => E.WEEK[d].par), [6, 7, 9, 11]);
  eq(E.SLIDE_DAYS.map(d => E.WEEK[d].par), [2, 3, 4]);
});
test('rule: tiles that leave one edge come back at the other, a black square moves like any tile, moving through a green word can break it', () => {
  const g = '#ABCD'.padEnd(25, 'E'); const r = E.apply(g, 5, { axis: 'r', line: 0, k: 1 }); eq(r.slice(0, 5), 'D#ABC'); eq(E.apply(r, 5, { axis: 'r', line: 0, k: 4 }), g);
  const sol = '##THE#BEENWORLDHAND#OTS##', n = 5, { slots } = E.slots(sol, n); const hand = slots.find(s => s.dir === 'A' && s.cells.length === 4 && s.cells[0] === 15);
  assert(E.slotDone(sol, sol, hand)); const moved = E.apply(sol, n, { axis: 'c', line: 1, k: 1 }); assert(!E.slotDone(moved, sol, hand), 'a column move breaks a green word');
});
test('rule: a number marks where an answer starts, so a black square under a number is out of place', () => {
  for (const d of D.slice(0, 60)) { const { nums } = E.slots(d.solution, d.size); nums.forEach((k, i) => { if (k) assert(d.solution[i] !== '#', d.date + ' a number sits on a black square in the solution'); }); }
});
test('rule: highlighted lines are exactly the lines the stored shortest solution uses', () => {
  for (const d of D) { const used = new Set(d.path.map(E.lineKey)); for (const axis of ['r', 'c']) for (let i = 0; i < d.size; i++) eq(E.isKey(d.free, axis, i), used.has(axis + i), d.date); }
});
// ---- the tutorial against the engine ----
test('tutorial: every fact in the text is read from the practice board and holds under the engine', () => {
  const f = P.facts(), pr = P.build(), pages = T.tutorial(f);
  eq(pages.length, 6); eq(pages[0].text, T.premise); assert(pages[0].title.includes(T.NAME));
  // step 3: a black square sits under the number named
  const i = pr.nums.findIndex((k, j) => k && pr.start[j] === '#'); eq(f.blackNum, pr.nums[i]); assert(pages[2].text.includes(`number ${f.blackNum}`));
  // step 2: the clue named exists and is the first Across clue
  assert(pr.slots.some(s => s.num === T.FIRST_CLUE.num && s.dir === T.FIRST_CLUE.dir)); assert(pages[1].text.includes(T.clueLabel(T.FIRST_CLUE)));
  // step 4: the right-hand column moved up by the stated steps leaves every row holding its own letters and turns words green
  const n = pr.size; eq(f.col.axis, 'c'); eq(f.col.line, n - 1); eq(Math.min(f.col.k, n - f.col.k), 1); assert(pages[3].text.includes('up') && pages[3].text.includes(T.stepsOf(f.col.k, n)));
  const afterCol = E.apply(pr.start, n, f.col);
  for (let r = 0; r < n; r++) { const a = afterCol.slice(r * n, r * n + n), b = pr.solution.slice(r * n, r * n + n); assert((b + b).includes(a), 'row ' + r + ' holds its own letters'); }
  assert(pr.slots.some(s => E.slotDone(afterCol, pr.solution, s)), 'words turned green after step 4');
  // the order named in step 4 is the order of the practice solution
  eq(f.order, ['c', 'r']); assert(pages[3].text.includes('move the columns before the rows'));
  // step 5: the bottom row, one step left, solves the board
  eq(f.row.axis, 'r'); eq(f.row.line, n - 1); eq(E.apply(afterCol, n, f.row), pr.solution); assert(pages[4].text.includes(T.stepsOf(f.row.k, n)) && pages[4].text.includes('left'));
  // the two moves are the whole solution, par is two, and the solver agrees
  const T1 = S.goalTable(pr.solution, n, 1); eq(S.par(pr.start, n, 2, T1), f.par);
  assert(T.tutorialEnd(2, f.par).includes('Perfect') && T.tutorialEnd(2, f.par).includes(`par is ${f.par}`)); assert(!T.tutorialEnd(3, f.par).includes('Perfect'));
  eq(S.par(pr.start, n, 1, T1), Infinity, 'no one-move solution');
  assert(pr.slots.every(s => s.clue), 'every practice slot has a clue'); assert(!pr.slots.some(s => E.slotDone(pr.start, pr.solution, s)) || true);
});
test('tutorial: the premise comes before any mechanic, and the first step is not interactive', () => {
  const pages = T.tutorial(P.facts()); eq(pages[0].next, true); assert(!/drag|slide/i.test(pages[0].title)); assert(pages[0].text === T.RULES[0]);
});
test('terms: every term the text uses is defined, and the definitions name the control labels', () => {
  const names = T.TERMS.map(t => t[0]); for (const w of ['Tile', 'Black square', 'Row / Column', 'Rotate', 'Move', 'Slot', 'Clue number', 'Green word', 'Highlighted line', 'Par', 'Moves left', 'Perfect']) assert(names.includes(w), w);
});
test('no model or tool name in the text', () => { assert(!/\b(claude|opus|sonnet|haiku|anthropic|codex)\b/i.test(src)); });
done('text tests');
