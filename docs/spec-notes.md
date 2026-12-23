# Spec and mockup notes

The design doc (`spec.md` in the handoff) is the source of truth. Where a line in it is out of date, the newest dated decision wins: the
"New week shape" entry. Every place where this build differs from the spec or the mockup is listed here, with how it was decided.

## Differences from the spec, and how each was resolved

| # | Spec or mockup says | This build does | Why |
| --- | --- | --- | --- |
| 1 | Older lines describe one direction a day, rows only on some days, and a move limit only on Saturday and Sunday. | The week shape is the newest dated decision. Monday to Wednesday are slides: a drag of any length is one move, par is 2, 3, 4, and the top bar shows a live "Moves left". There is no limit. Thursday to Sunday are single-square moves: every square a line moves is one move, and par is 6, 7, 9, 11. No day has a move limit. | Newest dated entry, then two changes after launch (2026-12-17): the move limit was dropped, and Thursday was made harder (below). |
| 2 | The glossary says the move limit applies on "Saturday and Sunday only". | There is no "Move limit" term. A test fails if any rule or term mentions a limit. | Follows from 1. |
| 3 | A "Not in v1: move limit" bullet. | No limit ships. | The limit shipped at launch and was removed on 2026-12-17: par is a target, not a cap. |
| 4 | Black squares: "3 to 5". | Six on Monday to Wednesday, four to six on Thursday (5x5), six to eight on Friday to Sunday (6x6). | Weekly table in the newest entry. |
| 5 | Patterns come from a stored library. | The generator enumerates every valid pattern row by row (connected, no answer under three letters, every letter checked across and down). The enumeration has 26 patterns for 5x5 with six blacks, 75 for 5x5 with four to six, and 828 for 6x6 with six to eight. | A symmetric library was far too small for the black-square counts above. The spec is silent on symmetry, so grids are not symmetric. |
| 6 | "No slot is green at the start." | Up to 30% of the words may start green. A day also needs at least two black squares displaced and at least 30% of tiles out of place. | A par of 2 cannot break every word. The 30% cap keeps the start looking scrambled. |
| 7 | Locked lines: lines the puzzle never moves. | No line is locked. Every row and column can move. The lines the stored shortest solution uses (`free` in the day data) have highlighted arrows. Par and "Moves left" are proved over every line. | Changed after launch (2026-12-21). All shipped days kept their par when every line was opened. |
| 8 | The mockup has a day picker and a review bar. | Removed. Only today's puzzle is served, by the server clock. | Standing rule: only today is playable. |
| 9 | The mockup loads Google Fonts. | Two self-hosted fonts in `public/fonts/`: Libre Franklin (tiles, labels, buttons) and Source Serif 4 (clues, result). Both are under the SIL Open Font License. System fonts are the fallback. | No outside requests. |
| 10 | Save version 5. | Save version 8, key `crossbix.save`. An older save is discarded with a message. | The rules changed: every line can move. |
| 11 | The share card has a result line and squares. | It also has the game's address on the last line. | So a shared result links back. No fact, letters or answers are on it. |
| 12 | Tracker name. | The tracker game name is `Crossbik’s`, with the curly apostrophe, as in the handoff title. | Confirm it matches the tracker's own list. |
| 13 | Clue pool: not stated. | Answers come from the top 5,000 entries (5x5 days, words up to five letters) and the top 11,000 entries (6x6 days) of the ranked fill list, less a ban list in `data/banned.txt` and `src/blocklist.txt`. A rare day may use the larger redo pool (7,000 and 16,500). | Keeps answers familiar. |
| 14 | The tutorial's practice clues. | Written for this build, for a 4x4 board. | The handoff's practice file did not match the final week shape. |
| 15 | Phrase answers. | Shown with word lengths, for example (2,3). | The clue gives the length and the words. |
| 16 | The generator had a "marked" phase mode. | Dropped. Slide days are phased as the spec describes: one direction, then the other. The line above the board says that the day is rows first or columns first, but not which (2026-12-23). The player has to find it. From 2026-12-21 to 2026-12-23 the line named the order. | Not needed. |
| 17 | Tutorial prose. | Reworded so no number is typed into text. Every number in a line of text comes from a template. A test fails on a typed digit or number word. | Standing rule for player-facing text. |
| 18 | A link to the tracker on the result card. | None. The result goes to the tracker for signed-in players, through `/api/dgt-result`. | The other standalone dailies do the same. |

Thursday's par and line count were retuned on 2026-12-17. See `docs/tuning.md`, "Thursday difficulty".

## Not done here

- A human playtest. Difficulty is set by par and checked by the solver, not by players.
- Listing in the Griffis Daily Games app. That goes through the weekly queue.
