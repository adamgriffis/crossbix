# Clues

Every answer on every shipped day has a clue written for it. The clue text lives in `data/clues.json` (answer to clue) and is copied into
each slot of `data/days.json` by `scripts/attach-clues.js`.

## How the clues were written

- The first 214 clues came with the handoff (`clues.json`). They were kept.
- The rest (about 2,160 more, for about 1,430 distinct answers) were written by the author of the build in six parts,
  `data/clue-parts/a.json` to `f.json`, merged by `scripts/merge-clues.js`.
- Tone: plain, fair, like a newspaper mini. One clear answer. The clue matches the answer's part of speech and tense. Puns are rare.
- Words that were obscure, rude, or hard to clue fairly went on the ban list (`data/banned.txt`). `scripts/redo.js` rebuilt only the
  days that used a banned word.

## Checks

`src/clues.js` `checkClue` rejects a clue that:

- is missing or longer than 70 characters,
- has odd spacing, a dash, or a digit,
- contains the answer, or its stem for answers of five letters or more,
- does not match the answer's display form or length.

`tests/data.test.js` runs it on every slot of every day, and fails if two clues in one grid are the same text. `src/days.js` runs it again
at serve time: a day whose clues fail, or whose `cluesChecked` flag is not true, is never served.

## Review pass, honestly stated

The second pass was a mechanical pass (the checks above, plus a search for duplicate clue texts across used answers) and a read of every
clue of two words or fewer and every clue that came up in a spot check. The same session that wrote the clues did the reading. It was not an
independent review. A few obscure answers remain (for example LIEGE, UTOPIA, NUCLEI) and a few abbreviations. Adam should read the clues
for the first weeks before launch and add any word that feels wrong to `data/banned.txt`, then run `node scripts/redo.js --banned` for the days
affected and `node scripts/attach-clues.js`.
