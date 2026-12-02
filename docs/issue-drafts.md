# Issue drafts

Drafts of the GitHub issues that direct the core work, in order. Open each on GitHub **before** the work starts (the rubric counts issues opened after the work as record-keeping, not direction). Once an issue is opened, delete its draft here and keep GitHub as the record.

---

## 1 · Club memory: append-only event log (`S.events`)

**Goal:** give the game a memory the AI can cite: every event a person could remember, with a stable id.
**Spec:** §2 Core 1; AC1; criteria C1 and C3.

**Context:** the engine already keeps partial records: `S.ledger` (transfers and renewals, `src/sim/engine.js`), `S.seasonLog` (matches), `S.history` (seasons) and `S.growth` (attribute gains). Released players are deleted, and injuries and promotions aren't logged as events.

**Acceptance criteria:**
- [ ] `S.events` entries look like `{ id: 'E<n>', s, w, type, who: [playerIds], clubs: [clubIds], d: {…} }`, with ids that never repeat or change.
- [ ] Events are appended for: `match_result`, `signing`, `sale`, `release`, `renewal`, `injury`, `promotion`, `relegation`, `sacking`.
- [ ] Released players are kept as summary records, so events about them stay resolvable.
- [ ] A save migration: an old save loads with `S.events = []` and still plays.
- [ ] New engine tests: a simulated season produces the expected event types and counts, and ids stay stable across save and load.
- [ ] `npm test` passes.

**Boundary:** no UI changes. Don't change any game rule, odds or outcome. Don't remove `S.ledger` or `S.seasonLog` (the History and Season screens still read them).

---

## 2 · Promises of starts (minimal mechanic)

**Goal:** promises the engine tracks and can mark broken, needed for scenarios S2 and S5.
**Spec:** §2 Core 2; AC2.

**Acceptance criteria:**
- [ ] On signing or renewal, a promise can be recorded: "start at least K of the next N matches" (default 4 of 8).
- [ ] The engine marks it `promise_kept` or `promise_broken` in `S.events` as soon as the outcome is certain.
- [ ] A broken promise lowers that player's morale by a fixed, tested amount.
- [ ] Engine tests cover kept, broken and decided-early cases.
- [ ] `npm test` passes.

**Boundary:** an engine-level API only, with no new screens; a single UI checkbox comes later, in #7. No other morale or contract rules change.

---

## 3 · Scenario builder and baseline A

**Goal:** build the eight test scenarios headless with the real engine, and record baseline A (today's template Desk) on them.
**Spec:** §5 test cases S1–S8; AC8.

**Acceptance criteria:**
- [ ] `tests/scenarios/S1.js` … `S8.js` each build a game state and its planted history through engine calls (not by hand-writing state), plus the decision being asked.
- [ ] Each scenario declares its expected relevant event ids (used by C3) and the facts that must not be claimed (used by S7).
- [ ] `npm run eval -- --condition A` writes one result file per scenario in the format in `results/README.md`, with the real commit hash.
- [ ] A summary file lists what A says in each scenario.

**Boundary:** no advisor or model code. Don't change engine rules to make a scenario easier to build; if one can't be built, record that and ask.

---

## 4 · The checker (code grader)

**Goal:** an independent code grader for criteria C1, C2 and C6, written before the advisor exists.
**Spec:** §2 Core 5; criteria C1, C2, C6.

**Acceptance criteria:**
- [ ] `checkAnswer(answer, state, events)` returns a verdict per fact (cited ids exist; names, scores, fees and counts in the text match the cited records), the action's validity (through the engine's own validation), and the word count.
- [ ] Test fixtures: hand-written good answers that pass; bad answers that must fail, including a wrong score with a real id, a nonexistent id, a correct id with the wrong player, an illegal action, and 150 words.
- [ ] Engine and checker tests pass.

**Boundary:** never import or call the advisor; the checker must not know how answers are generated.

---

## 5 · The advisor and local proxy (conditions B and C)

**Goal:** the AI advisor. It assembles state and memory, calls Claude through a local proxy, and returns structured, cited JSON.
**Spec:** §2 Core 3, 4 and 6; §3 environment; criteria C1–C7, C9.

**Acceptance criteria:**
- [ ] A local Node proxy reads `ANTHROPIC_API_KEY` from `.env` (gitignored; `.env.example` committed) and exposes one endpoint to the game and the harness.
- [ ] `advise(decision, state, events, { memory: true|false })`: B sends the state only, C adds the relevance-filtered events (SPEC A2).
- [ ] The output follows the JSON shape in SPEC §2.4; invalid JSON triggers one retry, then the labelled fallback.
- [ ] Timeouts (8 s) and API errors produce the fallback.
- [ ] The prompt is versioned (`prompt_version`) and stored in the repo.
- [ ] `npm run eval -- --condition B` and `--condition C` run S1–S8 five times each and write result files.

**Boundary:** do not edit `tests/scenarios/`, the checker, the judge, `results/`, or SPEC's criteria table. Don't change engine rules. Never log or commit the key.

---

## 6 · Evaluation loop: improve C until it meets the standards or stops

**Goal:** reach the SPEC §5 standards for condition C, or stop with an honest limit.
**Spec:** §5; AC3–AC6.

- **Objective:** C meets C1, C2, C3, C5, C6 and C7 on S1–S8, and C4 with a calibrated judge.
- **How progress is judged:** each iteration reruns all scenarios × 5 runs for B and C, and writes a summary against every standard. Compare it with the previous summary, including regressions on criteria that had passed.
- **Allowed changes:** the prompt, the relevance filter, the output schema handling, and the model choice (Haiku → Sonnet, recorded as a decision).
- **Stop when:** every standard is met, or 3 iterations in a row bring no improvement on the failing criterion, or 6 iterations total. Then write the verdict and leave the limit documented.
- **Per iteration:** a comment with the diagnosis, the change, and links to the before and after summaries (each naming its commit).

**Boundary:** never edit scenarios, the checker, the judge rubric or the standards to make a run pass. If a criterion itself seems wrong, stop and raise it here for a decision.

---

## 7 · The Desk panel: "Ask the staff"

**Goal:** show the advice in the game.
**Spec:** §2 Core 3–6; AC7.

**Acceptance criteria:**
- [ ] An "Ask the staff" button at the decision points (sell or buy, the XI, a bid, after a losing run) shows "What happened" with citations you can tap to see the event, and "What I'd do".
- [ ] A proposed action shows as a button the engine validates before it happens.
- [ ] Clear states for loading, fallback ("Staff unavailable · standard advice") and "nothing checkable to say".
- [ ] The promise checkbox for #2 sits on the signing and renewal screens.
- [ ] The accessibility check passes, with the new screens added to `tests/a11y.test.js`.
- [ ] A short screen recording of S1 in the game is saved and linked.

**Boundary:** no changes to other screens. Follow `AGENTS.md`'s design rules.

---

## 8 · Data notice, credits and AI-use note

**Goal:** the responsible-use record (rubric item 11).

**Acceptance criteria:**
- [ ] The README has a data notice covering:
  - what's stored locally;
  - what goes to Anthropic (game state and questions, not the coach name);
  - Google Fonts requests;
  - what I don't know about those services' retention.
- [ ] The same short notice appears in the game before the first "Ask the staff" use.
- [ ] Credits cover every library, font and reused document.
- [ ] The AI-use note says which tools and models did what, what I kept and changed, and points to `tests/` and `results/`.

**Boundary:** documentation and one notice screen only.
