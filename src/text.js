// All player-facing text for Crossbik's. Every number, name and count is templated from game state, from the engine's week table
// or from a constant defined outside the sentences, so no line types a number. tests/text.test.js scans this file for typed digits and
// number words (lines ending "// helper" are the plural and number-word helpers, which hold them on purpose) and checks each rule line
// against the engine rule it states.
(function (root) {
  const E = typeof require !== 'undefined' && typeof module !== 'undefined' ? require('./engine.js') : root.CrossbikEngine;
  const NAME = 'Crossbik’s', URL_TEXT = 'crossbiks.adamgriffis.me', EXAMPLE_K = 2, FIRST_CLUE = { num: 1, dir: 'A' };
  // What the rules say about cost comes from the engine: a drag on a slide day, and a slide of EXAMPLE_K squares on a step day.
  const SLIDE_COST = E.cost({ axis: 'r', line: 0, k: EXAMPLE_K }, E.WEEK[E.SLIDE_DAYS[0]].n, 'slides'), SQUARE_COST = E.cost({ axis: 'r', line: 0, k: 1 }, E.WEEK[E.STEP_DAYS[0]].n, 'steps'), EXAMPLE_COST = E.cost({ axis: 'r', line: 0, k: EXAMPLE_K }, E.WEEK[E.STEP_DAYS[0]].n, 'steps'), ARROW_SQUARES = 1;

  // ---- helpers ----
  const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']; // helper
  const numWord = n => (n >= 0 && n < WORDS.length ? WORDS[n] : String(n)); // helper
  const plural = (n, one, many) => `${n} ${n === 1 ? one : (many || one + 's')}`; // helper
  const wordsPlural = (n, one) => `${numWord(n)} ${n === 1 ? one : one + 's'}`; // helper
  const isAre = n => (n === 1 ? 'is' : 'are'); // helper
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const dt = date => { const [y, m, d] = date.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d, 12)); };
  const dateShort = date => dt(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const dateLine = date => dt(date).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
  const dateTop = date => dt(date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
  const dayName = d => E.DOW[d];
  const dayRange = days => (days.length === 1 ? dayName(days[0]) : `${dayName(days[0])} to ${dayName(days[days.length - 1])}`);
  const slideDays = dayRange(E.SLIDE_DAYS), stepDays = dayRange(E.STEP_DAYS);
  const bigDays = dayRange([1, 2, 3, 4, 5, 6, 0].filter(d => E.WEEK[d].n === Math.max(...Object.values(E.WEEK).map(w => w.n))));

  // ---- control labels: prose that names a control reads it from here, so the words match the buttons ----
  const L = { undo: 'Undo', reset: 'Reset', how: 'How to play', rules: 'Rules', terms: 'Terms', share: 'Share', copied: 'Copied', close: 'Close', next: 'Next', back: 'Back', play: 'Play today’s puzzle', tutorial: 'Play the tutorial', signIn: 'Sign in' };

  // ---- the clue label ("1 Across") ----
  const clueLabel = s => `${s.num} ${s.dir === 'A' ? 'Across' : 'Down'}`;
  const lineName = (axis, line) => `${axis === 'r' ? 'Row' : 'Column'} ${line + 1}`;
  const lineDir = (axis, dir) => (axis === 'r' ? (dir > 0 ? 'right' : 'left') : (dir > 0 ? 'down' : 'up'));
  const arrowLabel = (axis, line, dir, key) => `${lineName(axis, line)} ${lineDir(axis, dir)}${key ? ', highlighted' : ''}`;
  const axisName = axis => (axis === 'r' ? 'rows' : 'columns');

  // ---- messages while playing ----
  const keyTip = (axis, line, key) => (key ? `${lineName(axis, line)} is part of the shortest solution.` : `${lineName(axis, line)} can move, but the shortest solution does not use it.`);
  // The line above the board. `order` comes from the day (null on a step day); `leadDone` says the leading direction is finished (E.phaseDone).
  const orderHint = (order, leadDone, won) => {
    if (won) return 'The puzzle is solved.';
    if (!order) return 'Rows and columns may need to take turns today.';
    const [a, b] = order.map(axisName);
    return leadDone ? `The ${a} are done. Now move the ${b}.` : `Today, move the ${a} before the ${b}.`;
  };
  const keyHint = 'Highlighted arrows mark the lines to move.';
  const undoWhy = (hist, won) => (won ? 'The puzzle is solved.' : hist ? 'Take back the last move.' : 'No moves to undo.');
  const resetWhy = (hist, won) => (won ? 'The puzzle is solved.' : hist ? 'Go back to the starting scramble.' : 'The board is already at the start.');
  const topPar = (d) => `Solvable in ${plural(d.par, 'move')}`;
  const topMoves = (used) => `Moves: ${used}`;
  const movesLeft = (n, cap_) => `Moves left: ${n === Infinity ? `${cap_ + 1}+` : n}`;
  const savedOld = 'A saved game from an older version was cleared.';
  const noPuzzle = {
    before: date => `No puzzle is open yet. Puzzles start on ${dateLine(date)}.`,
    after: 'No puzzle is ready for today yet. Please check back soon.',
    missing: 'No puzzle is ready for today yet. Please check back soon.',
    error: 'Could not load today’s puzzle. Check your connection and reload.',
  };
  const onlyToday = 'Only today’s puzzle can be played. A new puzzle opens at midnight.';
  const nextIn = mins => `A new puzzle opens in ${mins >= 120 ? plural(Math.round(mins / 60), 'hour') : plural(mins, 'minute')}.`;

  // ---- results ----
  const bandOf = (moves, par) => (moves === par ? 'perfect' : moves - par <= 2 ? 'close' : 'long');
  const resultText = (moves, par) => {
    const over = moves - par, band = bandOf(moves, par);
    if (band === 'perfect') return { band, big: 'Perfect', line: 'You found the shortest way back.' };
    const big = `${plural(moves, 'move')}, par ${par}`;
    if (band === 'close') return { band, big, line: `Close. That is ${plural(over, 'move')} more than par.` };
    return { band, big, line: 'Solved. Tomorrow, try to find a shorter way.' };
  };
  const squares = (moves, par) => '🟩'.repeat(Math.min(moves, par)) + '🟨'.repeat(Math.max(0, moves - par));
  const share = (date, moves, par) => `${NAME} ${dateShort(date)} · ${moves === par ? 'Perfect' : `${plural(moves, 'move')}, par ${par}`}\n${squares(moves, par)}\n${URL_TEXT}`;
  const answersTitle = 'Today’s answers';

  // ---- rules ----
  const premise = `Someone scrambled today’s crossword. Slide the rows and columns back until every word fits its clue.`;
  const RULES = [
    premise,
    `Drag a row sideways or a column up and down. Tiles that leave an edge come back at the opposite edge. The arrows around the board move a line ${wordsPlural(ARROW_SQUARES, 'square')} per tap.`,
    `Clue numbers never move. A number marks where an answer starts, so a black square under a number is out of place.`,
    `A word turns green when every letter is in place. Moving a line through a green word can break it again.`,
    `Every row and column can move. Highlighted arrows mark the lines that the shortest solution uses.`,
    `${slideDays}: the puzzle was scrambled a direction at a time. Some days the rows go before the columns. Other days the columns go before the rows. The line above the board tells you today’s order. Finish that direction fully, then move the other. Each drag is ${wordsPlural(SLIDE_COST, 'move')}, however far the line slides.`,
    `${stepDays}: every square a line moves is ${wordsPlural(SQUARE_COST, 'move')}, so sliding a row ${wordsPlural(EXAMPLE_K, 'square')} costs ${wordsPlural(EXAMPLE_COST, 'move')}. There is no set order: rows and columns may need to take turns.`,
    `Par is the fewest moves that solve today’s puzzle. The top bar shows it. On ${slideDays} the top bar shows moves left instead: the fewest moves from where you are, so you can see if a move helped. Try to match par. ${L.undo} and ${L.reset} are free.`,
  ];
  const weekLine = `Puzzles get harder through the week. ${slideDays}: you slide whole lines, and each slide is ${wordsPlural(SLIDE_COST, 'move')}. ${stepDays}: every square counts. ${bigDays} use a bigger grid.`;

  // ---- terms (the Terms tab, and a tip where each first appears) ----
  const TERMS = [
    ['Tile', 'A square on the board: a letter or a black square.'],
    ['Black square', 'A tile with no letter. It separates words, and it moves like any other tile.'],
    ['Row / Column', 'A line of tiles across / down the board.'],
    ['Rotate', 'Slide a whole row or column. Tiles that leave an edge come back at the opposite edge.'],
    ['Move', `A rotation of a row or column, by any distance. ${stepDays}: each square moved is a move.`],
    ['Slot', 'The cells a clue’s answer fills in the solved grid. Slots never move.'],
    ['Clue number', 'The number on a board cell where an answer starts. Numbers never move.'],
    ['Green word', 'A slot that holds its right answer.'],
    ['Highlighted line', 'A row or column that the shortest solution uses. Its arrows are filled in. The other lines can move too, but they do not need to.'],
    ['Par', 'The fewest moves that solve today’s puzzle.'],
    ['Moves left', `${slideDays} only: the fewest moves from the board as it stands to the solution. It updates after every move.`],
    ['Perfect', 'Solved in exactly par moves.'],
  ];

  // ---- tutorial (a small practice board; the page reads the facts from the board) ----
  // f = { nums, start, par, wantCol: {k}, wantRow: {k}, n } built by the page from the practice data and the engine.
  const stepsOf = (k, n) => wordsPlural(Math.min(k, n - k), 'step');
  const tutorial = f => [
    { title: 'What Crossbik’s is', text: premise, next: true },
    { title: 'Clues and slots', text: `Each clue fills fixed cells called a slot. Tap the clue “${clueLabel(FIRST_CLUE)}” to see its slot.`, want: 'select' },
    { title: 'Numbers stay put', text: `Clue numbers never move. A number marks where an answer starts. Here a black square sits under number ${f.blackNum}, so it is out of place.`, next: true },
    { title: 'A direction at a time', text: `Highlighted arrows mark the lines to move. Here, move the ${axisName(f.order[0])} before the ${axisName(f.order[1])}. Drag the right-hand column ${stepsOf(f.col.k, f.n)} up. The other lines can move too, but they do not need to.`, want: f.col, after: 'Words turned green. Every row now holds its own letters.' },
    { title: 'Then rows', text: `The bottom row has its letters, but they sit ${stepsOf(f.row.k, f.n)} too far right. Drag it ${stepsOf(f.row.k, f.n)} to the left. Tiles that leave an edge come back at the opposite edge.`, want: f.row },
    { title: 'Moves and par', text: '', last: true },
  ];
  const tutorialEnd = (moves, par) => moves === par
    ? `That took ${plural(moves, 'move')}. Each drag is ${wordsPlural(SLIDE_COST, 'move')}. Par is the fewest moves that solve the puzzle. Its par is ${par}, so you scored Perfect. ${L.undo} and ${L.reset} are free.`
    : `That took ${plural(moves, 'move')}. Par is the fewest moves that solve the puzzle. Its par is ${par}. ${L.undo} and ${L.reset} are free, so you can try for a shorter way.`;
  const tutNotThat = stepText => `That is not the move this step needs. ${stepText}`;
  const tutReadFirst = 'Read the step, then press Next.';
  const tutStepLabel = (i, total) => `Step ${i} of ${total}`;

  const api = { NAME, URL_TEXT, numWord, plural, wordsPlural, isAre, cap, dateShort, dateLine, dateTop, dayName, dayRange, slideDays, stepDays, bigDays, L, clueLabel, lineName, lineDir, arrowLabel,
    axisName, keyTip, orderHint, keyHint, undoWhy, resetWhy, topPar, topMoves, movesLeft, savedOld, noPuzzle, onlyToday, nextIn, bandOf, resultText, squares, share, answersTitle,
    premise, RULES, weekLine, TERMS, tutorial, tutorialEnd, tutNotThat, tutReadFirst, tutStepLabel, stepsOf, EXAMPLE_K, FIRST_CLUE, SLIDE_COST, SQUARE_COST, EXAMPLE_COST, ARROW_SQUARES };
  if (typeof module !== 'undefined') module.exports = api; else root.CrossbikText = api;
})(typeof window !== 'undefined' ? window : globalThis);
