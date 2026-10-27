# Touchline — Backlog

Small tasks with a clear "done when". Work top to bottom inside a phase. Every task: run `npm test` before finishing, and keep it green. Don't change the UI until the art direction (PLAN.md step 4) exists, unless the task says so.

## Phase 0 — Foundations (from `moat-run.md`)

### P0-1 · World seed and split random streams
- Add a stored `S.world.seed` (random on a new career; can be typed in later).
- Replace the single `rnd()` stream with labelled streams: `rng(label) = mulberry32(hash32(seed + ':' + label))`. Labels: `worldgen`, `intake:{clubId}:{season}`, `weather:{season}`, `market:{season}:{week}`, `match:{fixtureId}`, `story:{season}:{week}`.
- Remove `Math.random()` from anything that changes game state. Purely visual randomness (ball animation, confetti) may stay.
- **Done when:** a test starts two careers on the same seed, makes different choices in week 1, and gets the same youth intakes and weather in season 2. A replay test plays a fixed seed with recorded inputs twice and gets identical state.

### P0-2 · Nobody is deleted
- `release()` moves the player to a free-agent pool instead of dropping him.
- Retirements (age, or no contract for 2 seasons) shrink a player to a summary record of about 200 bytes: name, nickname, hometown, career spans, best moments, ties to the coach.
- Every club spell is recorded on the player as a span: club, from, to, apps, goals.
- **Done when:** after 10 simulated seasons, every player who ever existed can be found by id, either full or as a summary, and the save stays under 1 MB.

### P0-3 · The Chronicle
- An append-only event log `S.chronicle`: `{ i, t: [season, week], type, who: [ids], clubs: [ids], w (weight 1–10), d (details) }`.
- Append in `completeWeek` (match_result, goal), `completeSigning` (signing), `respondOffer` (sale), `release`, `renew`, `seasonEnd` (promotion, relegation, trophy, sacking), `nextSeason` (hire, retirement).
- Fold the existing `S.ledger` (transfer history) and `S.seasonLog` (match log) into Chronicle queries. Keep them working for old saves.
- Indexes by person, club and type are built at load, never saved.
- **Done when:** History, Club → Season and the deal ratings read from the Chronicle, and the existing tests still pass.

### P0-4 · Split saves
- Split the save into World (`world/meta`, `world/people/{bucket}`, `world/chronicle/{season}`) and Career (`career/{id}`), each chunk under 200 kB.
- localStorage on the device for now; IndexedDB when it outgrows it. The published claude.ai version syncs only changed chunks.
- Migrate the current single-blob save on load (version 3 → 4), so existing careers keep working.
- **Done when:** a 30-season soak test stays under 5 MB in total, with no chunk over 200 kB, and an old version-3 save loads.

### P0-5 · Rule engine skeleton
- One JSON rule format for Echoes, afterlives and arcs: `{ id, kind, when: { event }, if: [ { q, op, value } ], weight, cooldownSeasons, card: { title, text }, effects }`.
- A fixed predicate library (`spansWithUser.apps`, `wasCaptainUnderUser`, `seasonsSince`, …), not free expressions.
- Rules live in `data/rules/*.json`.
- **Done when:** one sample Echo ("your old captain is now the opposing coach") fires in a test world and is logged back into the Chronicle.

## Phase 1 — The fun (after Phase 0 and the art direction)

### P1-1 · Chance variety
- Add chance types: 1v1 through ball, cut-back, cross/header, free kick, penalty, 2v1 counter, rebound, long-range. Each has its own input. See PLAN.md.
- Keep the capped dice-roll odds model; each type maps its input to the existing shot input.
- **Done when:** a season shows at least 5 different chance types, no type appears more than 3 times in a row, and engine tests cover each type's odds.

### P1-2 · Squad hub rebuild
- Spec first (PLAN.md): drag-and-drop line-ups, roles, fitness/morale/form at a glance, a best-XI suggestion against the next opponent.
- **Done when:** a line-up can be built with drag and drop or keyboard only, and the accessibility check passes.

### P1-3 · Balance harness
- A script that simulates N seasons and prints win rates by tactic, budget against finish, morale and fitness effects, and fee curves.
- **Done when:** it runs from `npm run balance` and the numbers go in `docs/balance.md`.

### P1-4 · The moving world
- AI clubs buy and sell from each other, managers get sacked and hired, monthly awards, and a news feed. All written to the Chronicle.
- **Done when:** a season without the player touching the market shows AI transfers and at least one sacking in the news.

### P1-5 · First afterlives (moat doc System 1)
- Coach, pundit, came home, club legend. Capped at 3 visible a season.
- **Done when:** in a 10-season test world, at least one ex-player of the coach returns in a new role, logged in the Chronicle.

## Later
- Folk memory and stadium marks; the coaching tree; the Almanac.
- Shareable seeds and the weekly seed.
- Arcs (Fallen Giant, The Last Amateur, Rising Village first).
- The Region Kit validator (`kit-lint`).
- Ghosts and postcards; Generations.
- If Iberia: the Argument (doctrine war) and the middle-tier anchors.
