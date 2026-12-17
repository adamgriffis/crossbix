# Crossbik’s: agent guide

A standalone daily (`crossbix`). Read `README.md` first, then `docs/spec-notes.md`.

## Rules

- Keep `src/engine.js`, `src/solver.js`, `src/gen.js` and the day data pure and separable. Nothing in the engine reads the clock or the disk.
- Only today's puzzle is served. `GET /api/day` picks the day by the server clock. A day needs `cluesChecked` and passing clues to be served.
- Every number, name and count in player-facing text comes from a template in `src/text.js`. A test fails on a typed digit or number word.
- A preview must come from the engine. "Moves left" comes from `src/solver.js`, the code the generator proves par with.
- Bump `SAVE_VERSION` in `src/page.html` when rules, day data or the saved shape change. A test covers an old save.
- Never weaken a test to make it pass. Do not lower the edge-arrow minimum in `tests/browser.js`. Fix the geometry.
- No model or tool names in repo files (`tests/build-check.js` checks).
- Scripts never write into `docs/` without a flag.
- `npm test` stays under two minutes. Long runs go in `npm run test:slow`.
- Make changes on a branch off `main`.
