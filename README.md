# Crossbik’s

A daily crossword Rubik’s puzzle. Rows and columns have slid out of place. Slide them back until every word fits its clue.

One puzzle a day, the same for everyone. Only today's puzzle is playable. There is no timer. Sign in with Griffis login to keep results
across devices and to send them to Daily Games Tracker.

Live at https://crossbiks.adamgriffis.me (folder and id `crossbix`; the old crossbix.adamgriffis.me address redirects here).

## The week

| Day | Board | Counting | Par |
| --- | --- | --- | --- |
| Monday | 5x5 | each drag is one move, shown as a live "Moves left" | 2 |
| Tuesday | 5x5 | same | 3 |
| Wednesday | 5x5 | same | 4 |
| Thursday | 5x5 | each square a line moves is one move; the scramble moves four lines | 6 |
| Friday | 6x6 | same | 7 |
| Saturday | 6x6 | same | 9 |
| Sunday | 6x6 | same | 11 |

There is no move limit on any day. Par is a target: going over it gives a lower result, never a locked board.

Every row and column can move. The arrows of the lines that the shortest solution uses are highlighted. From Monday to Wednesday a line above the
board says which direction to move before the other, and says when that direction is done. Solving in par shows "Perfect".

## Commands

Node 24 (`nvm use` reads `.nvmrc`).

- `npm install`
- `npm test`: text, engine, data and server tests, the build checks and the browser tests. About a minute.
- `npm run test:browser`: only the browser tests. Sections: `node tests/browser.js layout play saves idle campaign`
- `npm run test:slow`: the full solver proof of every day, bulk generation of fresh days with reject rates, and the random-player ramp
- `npm run build`: writes `dist/` (the page, the account bundle, the public files). No day of the puzzle stock goes into `dist/`.
- `npm run dev`: serves `dist/` and `/api` on port 5342 (`CROSSBIK_PORT`). Run `npm run build` first.
- `npm run generate -- --from 2026-12-17 --to 2027-06-13 --clues data/clues.json`: builds the days. Days are seeded by date, so a rerun gives the same days.
- `node scripts/attach-clues.js`: puts the clues into the slots and sets `cluesChecked`.
- `node scripts/redo.js --banned`: rebuilds only the days that use a word on the ban list.
- `node scripts/write-docs.js --write-docs`: rewrites `docs/tuning.md`. Without the flag it prints the text. No script writes into `docs/` without a flag.
- `node scripts/make-icons.js`: rebuilds the icons, favicons, manifest and share image in `public/` from `art/source/` (needs ImageMagick). The share card's tagline is the first sentence of the page's `og:description`.

Browser tests use Chromium at `CHROMIUM_PATH` (default `/opt/pw-browsers/chromium`). Tracing is never switched on.

## Settings

| Name | Where | What it does |
| --- | --- | --- |
| `VITE_ACCOUNT_SUPABASE_URL`, `VITE_ACCOUNT_SUPABASE_KEY` | build time | Griffis login's account project (public values). Without them the account is off and the game still plays. |
| `DGT_KEY` | server | The shared key for Daily Games Tracker. Without it `/api/dgt-result` answers 500. |
| `CROSSBIK_NOW` | tests and previews | Pins the server clock (an ISO time). A production deployment ignores it. |
| `CROSSBIK_PORT` | dev server | Port for `npm run dev`. |
| `CHROMIUM_PATH` | browser tests | Path to Chromium. |

## How it is built

- `src/engine.js`: the rules (moves, costs, highlighted lines, the order of the directions). Pure functions. No DOM, no clock.
- `src/solver.js`: the fewest-moves search (meet in the middle). The generator proves par with it, and the page uses the same code for "Moves left".
- `src/gen.js`, `src/words.js`, `src/clues.js`: the generator. It builds the solved grid first (pattern, then fill), then scrambles it, then proves par, then runs the checks.
- `src/days.js`, `api/day.js`: today's puzzle by the server clock. A day without checked clues is never served. The stored solution path is never sent.
- `src/page.html`, `src/text.js`, `src/practice.js`: the page, every line of player-facing text, and the tutorial's practice board. `scripts/build.js` inlines the engine, solver, practice board and text into the page.
- `src/account.mjs`, `vendor/daily-games-sync`, `api/dgt-result.js`, `src/dgt-server.js`: Griffis login and Daily Games Tracker, as in the other standalone dailies.
- `art/source/`: the painted tile block (`icon.jpg`) and newsprint (`paper.jpg`), made with the Codex CLI. Raw generations stay in `art/codex/`, which git ignores. `public/fonts/`: the two self-hosted fonts.
- `data/days.json`: the shipped days, 2026-12-17 to 2027-06-13. `data/clues.json` and `data/clue-parts/`: the clues. `data/banned.txt`: words kept out of the answers.

## Saves

The page keeps one save in `localStorage` (`crossbix.save`, version 8). A game in progress resumes after a reload. A finished day shows the
result and share card at once, with no replay. A save from another version is cleared, with a message. Signed-in players also keep the
result in their account.

## Content status

See `docs/clues.md` for how the clues were written and checked, and `docs/tuning.md` for generator reject rates and the weekly ramp.
All 179 days have clues that pass the checks. The clues have had one reading pass, by their author. A human read-through before launch is advised.

## Differences from the spec and mockup

`docs/spec-notes.md` lists every difference and how it was settled. In short: the week shape follows the newest dated decision (slides on
Monday to Wednesday, single-square moves on Thursday to Sunday, no move limit), black-square counts follow the weekly table, patterns are not
symmetric, up to 30% of words may start green, every line can move and the lines of the shortest solution are highlighted, save version 8, no day
picker, self-hosted fonts only, and the share card ends with the game's address.

## Third-party material

The ranked fill list is the Nediger List (MIT). The fonts are Libre Franklin and Source Serif 4 (SIL Open Font License). The notices are in `THIRD-PARTY.md`.

## Not done

- A human playtest of the difficulty.
- The listing in the Griffis Daily Games app.
