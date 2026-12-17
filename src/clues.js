// Clue rules the generator and the tests share. checkClue returns a list of problems (empty = fine).
// These are the mechanical part of the second checking pass: right length is shown by the page (from the display form), the answer must not
// leak into the clue, and the text must be plain. The reading pass (one clear answer, fair, plain tone) is recorded in docs/clues.md.
const letters = s => s.toUpperCase().replace(/[^A-Z]/g, '');
// The length shown after a clue: "(4)", or "(2,3)" for a phrase.
function enumOf(display, answer) {
  const d = (display || answer).replace(/[^A-Za-z\s-]/g, '');
  const parts = d.split(/[\s-]+/).filter(Boolean);
  return parts.map(x => x.length).join(',');
}
function checkClue(clue, answer, display) {
  const bad = [];
  if (typeof clue !== 'string' || !clue.trim()) return ['no clue'];
  if (clue.length > 70) bad.push('too long');
  if (/\s{2,}|^\s|\s$/.test(clue)) bad.push('spacing');
  if (/[–—]/.test(clue)) bad.push('dash');
  if (/\d/.test(clue) && !/___/.test(clue) && !/\b\d+\b/.test(clue)) bad.push('digit');
  const words = clue.toUpperCase().split(/[^A-Z]+/).filter(Boolean);
  const stem = answer.length >= 5 ? answer.slice(0, answer.length - 1) : answer;
  for (const w of words) if (w === answer || (answer.length >= 5 && w.startsWith(stem) && w.length <= answer.length + 3)) bad.push('contains answer: ' + w);
  if (letters(display || answer) !== answer) bad.push('display does not match answer');
  if (enumOf(display, answer).split(',').reduce((a, b) => a + +b, 0) !== answer.length) bad.push('length does not match');
  return bad;
}
module.exports = { checkClue, enumOf, letters };
