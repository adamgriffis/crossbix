// The tutorial's practice board: 4x4, black squares in two corners, a two-move scramble that leaves a black square under a clue number.
// It runs on the same engine as the daily. The tutorial text reads its facts from this board (practice.facts), so a rule change shows up in the text.
(function (root) {
  const E = typeof require !== 'undefined' && typeof module !== 'undefined' ? require('./engine.js') : root.CrossbikEngine;
  const BASE = { size: 4, solution: '#SEATHATROSEYET#', scramble: [{ axis: 'r', line: 3, k: 1 }, { axis: 'c', line: 3, k: 1 }], par: 2 };
  const CLUES = { SEA: 'Ocean', SHOE: 'Footwear for a run', EAST: 'Direction of the sunrise', ATE: 'Had lunch', THAT: 'Not this one', TRY: 'Give it a go', ROSE: 'Thorny garden bloom', YET: 'Up to now' };
  function build() {
    const { slots, nums } = E.slots(BASE.solution, BASE.size);
    let start = BASE.solution; for (const m of BASE.scramble) start = E.apply(start, BASE.size, m);
    const path = BASE.scramble.slice().reverse().map(m => E.inverse(m, BASE.size));
    return { size: BASE.size, solution: BASE.solution, start, par: BASE.par, nums, free: E.freeLines(path), path, order: E.orderOf({ metric: 'slides', path }), metric: 'slides',
      slots: slots.map(s => { const answer = s.cells.map(i => BASE.solution[i]).join(''); return { ...s, answer, display: answer.toLowerCase(), clue: CLUES[answer] }; }) };
  }
  // What the tutorial text says, read from the board: the number a black square sits under, and the two moves that solve it.
  function facts() {
    const p = build(), blackIdx = p.nums.findIndex((k, i) => k && p.start[i] === '#');
    return { n: p.size, order: p.order, blackNum: p.nums[blackIdx], col: p.path.find(m => m.axis === 'c'), row: p.path.find(m => m.axis === 'r'), par: p.par };
  }
  const api = { BASE, CLUES, build, facts };
  if (typeof module !== 'undefined') module.exports = api; else root.CrossbikPractice = api;
})(typeof window !== 'undefined' ? window : globalThis);
