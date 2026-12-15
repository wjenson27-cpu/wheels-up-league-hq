# Playoff fixtures (SIMULATED)

These files are made-up test data for `scripts/check-playoff-fixture.mjs`. They are not Fantrax results.
They are never copied into this repo's `data/`; the test copies the site to a temp folder and drops them in there.

- `scores-w14-final.SIMULATED.json`: a fake Week 14 final, so the live week rolls to Week 15 and seeds can be derived.
- `livescoring-w15-4games.SIMULATED.json`: 4 playoff matchups only (what Fantrax lists for Week 15).
- `livescoring-w15-7games.SIMULATED.json`: 4 playoff matchups plus 3 consolation matchups.

Scenarios: `unpublished` (Week 15, no pairings yet), `playoff4`, `playoff7`.

Added in fix round 2:
- `livescoring-w15-4games-noeddies.SIMULATED.json`: 7 games where the owner's club plays a consolation game, so the featured game is the top-seed bracket game.
- `livescoring-w15-typo.SIMULATED.json`: 4 playoff matchups with one misspelled club name ("Pocket Aagents"). The build and check must FAIL.
- Extra scenarios: `playoff4-noeddies`, `typo` (expected to fail; the script exits 0 only when both the builder and check-site reject it).
