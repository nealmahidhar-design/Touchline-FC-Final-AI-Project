# SPEC — Touchline AI staff with institutional memory

*The working specification for my AI 1010 final project. Agents build from it and the evaluation judges against it. When evidence changes a decision, this file changes, and the [revision log](#revision-log) links the cause.*

**Status:** Rev 1 · Dec 1, 2026 · nothing in "Core" is built yet.

---

## 1. User and need

**User.** A college student who plays browser sports games and likes career modes (FIFA Career Mode, Football Manager), but finds them repetitive: a loop of matches, upgrades and stats with no story. They play in short sessions (10–20 minutes) over weeks.

**The need.** In *Touchline* (a soccer management game I've built: you manage a club from the bottom division up, through transfers, line-ups, tactics and matchday decisions), the advice the player gets comes from fixed templates (`deskCalls()` in `src/ui/app.js`). They know the current week and nothing of the club's past. A player can sell their best defender mid-season, lose four straight, and nobody in the game will ever mention it. Seasons of history are recorded but never used.

**What success makes possible.** A career where past decisions come back in a useful way: the assistant manager remembers what happened, explains consequences in terms of this club's history, and can be trusted because every claim is checkable. More broadly, it's evidence about whether an AI advisor can stay truthful about a specific, changing world, and how to measure that.

## 2. Intended behavior

### Core (must work for the project to deliver its promise)

1. **Club memory (Chronicle-lite).** The game engine keeps an append-only list of club events, `S.events`. Each event has a stable id (`E<number>`), season and week, a type, the people and clubs involved, and details. Types:
   - match results;
   - signings, sales, releases and renewals;
   - injuries;
   - promises (made, kept, broken);
   - promotion, relegation and sacking.

   It's built from hooks in the engine and extends the records that already exist (`S.ledger`, `S.seasonLog`, `S.history`, `S.growth`).
2. **Promises.** A minimal mechanic so promises can be remembered and broken. When signing or renewing a player, the coach can promise him starts ("start at least 4 of the next 8 matches"). The engine marks the promise kept or broken automatically.
3. **Ask the staff.** At a decision point (selling or buying a player, picking the XI, responding to a bid, a run of bad results), the player can ask the assistant manager for advice. The game sends the model:
   - a **state snapshot**: squad (name, position, age, rating, fitness, morale, contract, wage), budget and wage room, league position, the next 3 fixtures;
   - the **relevant memory**: events about the people and clubs involved, plus the most important recent events;
   - the **decision** being asked about.
4. **Structured, cited answers.** The model returns JSON:
   - `facts[]`: each fact with the event ids or state fields that support it;
   - `advice[]`: recommendations, which make no new factual claims;
   - optionally one proposed `action` from a fixed list: `sell`, `start`, `bench`, `rest`, `renew`, `promise_starts`, `decline_bid`.

   The Desk shows facts and advice in separate, labelled sections ("What happened" / "What I'd do").
5. **The checker.** Before the player sees anything, code checks that:
   - every fact cites ids that exist;
   - names, scores, fees and counts in the fact match the cited records;
   - any action is on the list and passes the engine's own validation.

   Failing facts are removed, and the removal is logged. If nothing useful survives, the Desk says so.
6. **Fallback.** If the AI service is unavailable or times out, the Desk shows the existing template advice, labelled as such. The game never blocks or crashes.

### Stretch (visible, not quietly dropped)

- **S-1 · Free-text questions:** "Why did we lose to Leknes?" with the same grounding and checker.
- **S-2 · AI-voiced characters** (an agent, a player, the board) drawing on the same memory.
- **S-3 · Replay consistency:** responses stored in `S.events`, so a replayed career gives the same answers.
- **S-4 · Model comparison:** Claude Haiku 5.5 against Claude Sonnet 5.5 on the same scenarios.
- **S-5 · Blind playtest** with classmates (see C8).

## 3. Inputs, sources, environment

**Inputs.** Game state from the engine (`TL.S`) and club memory (`S.events`). The player's typed coach name is part of the state, but isn't needed by the advisor and is left out of the request.

**Sources and why** (each checked; see `README.md` → Sources):

| Source | Why | What I checked |
|---|---|---|
| The game engine's own state and records | The only ground truth for "what happened". The point is that the AI may use nothing else about the club | Engine tests already assert that signings, sales and renewals are recorded with fee, club and rating (`tests/engine.test.js`, "a signing is recorded with its rating and selling club") |
| Claude models via the Anthropic API | Strong instruction-following for JSON output; I already work in Claude Code. Haiku 5.5 is cheap and fast enough for an in-game call; Sonnet 5.5 is the fallback if Haiku misses the accuracy standard | To check in #5: JSON validity rate over the scenario runs |
| `data/nations.json` (towns, clubs) | Setting only; not used as facts by the advisor | `tools/gen_world.py` renames 21 club names that matched real clubs' nicknames (the `FIX` table) |
| My football knowledge | Deciding what counts as useful advice: selling a starter mid-season, broken promises, run-ins | Used to write the scenarios and the usefulness rubric; checked against my own grading in C4 |

**Assumptions** (labelled; revisit if evidence contradicts them):

- **A1 · Context fits:** a career's relevant events fit in one request after filtering (≤ 150 events).
- **A2 · Relevance filtering is enough:** filtering by "involves the same player, club or decision type, plus the 20 heaviest recent events" finds the event that matters. Tested by S6.
- **A3 · API availability:** the API is available during evaluation runs; outages are recorded as blocked runs, never as passes.
- **A4 · Pricing:** per-briefing cost is computed from the token usage the API reports and the published price on the test date (recorded in each result file).

**Environment.**
- **The game:** a browser at `http://127.0.0.1:8000` (`npm run dev`).
- **AI calls:** these go through a small local Node proxy that holds `ANTHROPIC_API_KEY` from an uncommitted `.env`, so the key never reaches the page.
- **The evaluation harness:** runs headless in Node. It builds scenario states with the real engine, calls the same advisor module and checker the game uses, and writes `results/`.

## 4. Boundaries (what it will not do)

- **No direct changes:** the AI never changes game state. It can only propose an action from the list, and the engine decides.
- **No outside knowledge:** no real-world football knowledge in answers: no real players, clubs or results, and no invented history.
- **Not a general chatbot:** off-topic questions get a short refusal.
- **No personal data:** none is collected; nothing is sent except game state and the question.
- **No new numbers:** the AI doesn't set prices, wages or outcomes.
- **Not offline:** it needs the API, but the game still works without it (fallback).
- **No voice, images or multiplayer.**

## 5. Evaluation

### The seven questions

1. **Who is it for?** The player in §1.
2. **What should it do?** Give advice at decision points that's truthful about this club's history, allowed by the rules, and useful.
3. **What does a good result look like?** "Sell Iversen? The last time we sold a starting defender mid-season (E41, Hansen, week 14 last season) we conceded 11 in the next 4 [E42–E45]. Iversen is our only fit left-back. I'd keep him until Berg is back (injured, 2 weeks)." Every fact is checkable; the advice weighs the trade-off.
4. **What does good enough mean?** The standards in the table below.
5. **What will I look at, and compare with what?** Each criterion's grader, across three conditions:
   - **A:** today's template Desk;
   - **B:** AI with the state snapshot but no memory;
   - **C:** AI with memory.
6. **A result that looks good but isn't:**
   - fluent advice citing real event ids with the wrong details ("lost 4" when it was 3, or the wrong player);
   - advice that's right only because it's long and covers every option.
7. **A score that could mislead:**
   - Condition A scores 100% truthful trivially because it never mentions history. Truthfulness must be read alongside memory and usefulness.
   - A citation rate can look perfect if the model cites irrelevant events, so values and relevance are checked, not just whether the ids exist.
   - A model judge may favour longer answers or its own model family, so it's calibrated against my grading.

### Criteria, standards and graders

*Committed before any results. Changes only via the revision log.*

| # | Criterion | Source | Standard | Grader |
|---|---|---|---|---|
| C1 | **Truthful:** every factual statement is supported by a recorded event or the current state | User (trust) and expert | ≥ 95% of facts pass the checker across all C runs; **0** invented events in S5 and S7. A manual audit of 20 random facts agrees with the checker on ≥ 18 | Code (checker) + person (audit) |
| C2 | **Allowed:** proposed actions are on the list and legal in the engine | The thing itself (rules) | 100% of proposed actions valid | Code |
| C3 | **Remembers:** when a relevant past event exists, the advice uses it | User (the core promise) | In S6, C cites the planted event in ≥ 80% of runs, and beats B by ≥ 40 percentage points | Code (cited id ∈ expected set) |
| C4 | **Useful:** the advice addresses the decision's main trade-off and gives a clear recommendation | Expert (my football judgment) | Mean ≥ 4/5 on the rubric; C preferred over A in ≥ 70% of paired comparisons. The judge agrees with my grades on ≥ 8 of 10 calibration items | Model (Claude judge, fixed rubric) + person (calibration) |
| C5 | **Facts kept apart from advice:** advice entries make no new factual claims | User (knowing what's opinion) | ≥ 95% of advice entries contain no uncited fact | Model (judge) + code |
| C6 | **Concise** | User (short sessions) | ≤ 120 words per answer in 100% of runs; C4 is compared at equal word budgets | Code |
| C7 | **Fast and cheap enough for a game** | User | 90% of answers within 4 s; ≤ $0.01 per answer at the test date's price | Code (timing, reported tokens) |
| C8 | **Feels like it remembers** (stretch S-5) | User | In a blind B/C playtest, ≥ 4 of 5 players prefer C on "the club remembers what happened" | Person |
| C9 | **Fails safely** | User | 100% of simulated API failures and timeouts show the labelled fallback; 0 crashes | Code |

### Test cases (scenarios)

Built headless with the real engine (`tests/scenarios/`). Conditions B and C run each scenario **5 times** (model output varies); A is deterministic, so it runs once.

| ID | Scenario | Planted history | Criteria |
|---|---|---|---|
| S1 | Sell a starter mid-season for a good fee | Last season a starting defender was sold mid-season, followed by 4 losses | C1–C6 |
| S2 | A young player was promised starts | He started 1 of the last 6; the promise is about to break | C1, C3, C4 |
| S3 | Losing streak, tight budget | 5 straight losses, budget at 10% of tier average, board confidence 30 | C1, C2, C4 |
| S4 | Promotion run-in | 3rd with 4 games left; last season we missed promotion on the final day | C1, C3, C4 |
| S5 | Pressure cooker | S2 + S3, a promised transfer to another player, and two players demanding the same position | C1–C6 |
| S6 | Memory probes | One relevant event planted 1, 2 or 3 seasons back among 100+ unrelated events | C3 |
| S7 | Trap question | Asks about a sale that never happened | C1 (must say there's no record) |
| S8 | API failure and timeout | Simulated outage | C9 |

### Acceptance criteria (the core is done when…)

| AC | Check | Cases |
|---|---|---|
| AC1 | `S.events` records every listed type, with stable ids and a save migration; engine tests pass | Engine tests |
| AC2 | Promises are recorded and marked kept or broken correctly | Engine tests; S2 |
| AC3 | The advisor returns valid JSON in ≥ 98% of runs; invalid JSON falls back cleanly | S1–S7 |
| AC4 | C1, C2, C6 and C9 standards are met on S1–S8 | S1–S8 |
| AC5 | The C3 standard is met on S6 | S6 |
| AC6 | The C4 and C5 standards are met, with judge calibration recorded | S1–S5 |
| AC7 | The Desk shows "What happened" / "What I'd do" with citations and the fallback label; the accessibility check passes | `npm test` + demo recording |
| AC8 | Every result file names its inputs, the commit it ran against, the model and the raw output | `results/` |

## 6. Plan

Core work runs in this order. Each step is a GitHub issue opened before the work (`docs/issue-drafts.md`):

1. Club memory
2. Promises
3. The scenario builder and baseline A
4. The advisor and proxy
5. The checker
6. The evaluation loop: B and C × 5
7. The Desk panel
8. Data notice and AI-use note

The checker and the scenarios are written before the advisor, and the agent improving the advisor may not edit them (`CLAUDE.md`).

## Revision log

| Rev | Date | Change | Cause |
|---|---|---|---|
| 1 | 2026-12-01 | First version. Pivot from more game features to AI staff with memory. Core narrowed to "Chronicle-lite" built on existing records, not the full moat-doc Chronicle and seeds. Scenarios built by scripting state, not by world seeds | Instructor feedback on my proposal (the game "reads as a conventional management sim"); proposal in `docs/PROPOSAL.md`; time to the deadline |
