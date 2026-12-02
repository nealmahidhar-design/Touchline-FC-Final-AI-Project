# Touchline: a soccer career game with an AI staff that remembers

*AI 1010 final project · Neal Mahidhar (solo)*

> **Proposal note.** My proposal was submitted on the course project board before the November 20 deadline. This repository and README were first committed on December 1, 2026; the proposal text is in [`docs/PROPOSAL.md`](docs/PROPOSAL.md). Board entry: *&lt;add link&gt;*

## Start here: key decisions

| # | Decision | Record |
|---|---|---|
| 1 | **Pivoted from more game features to an AI staff with memory,** after feedback that the game read as a conventional management sim | [`SPEC.md` revision log, Rev 1](SPEC.md#revision-log) · [`docs/PROPOSAL.md`](docs/PROPOSAL.md) |
| 2 | **The game engine stays the authority.** The AI may only cite recorded events and propose actions from a fixed list that the engine validates | [`SPEC.md` §2, §4](SPEC.md#2-intended-behavior) |
| 3 | **Narrowed the core:** a "Chronicle-lite" memory built on records the game already keeps, and scenarios built by scripting game state, not the full persistent world and seeds | [`SPEC.md` revision log](SPEC.md#revision-log) |
| 4 | **Didn't merge an agent's unfinished work.** Reviewing Antigravity's first pass at seeded random streams (the review was done with Claude Code) showed it switched one shared stream, so draws after a match kept using that match's stream, and it had no tests. It was parked on a branch, and work continued from a clean `main` | Commit [`5d932e9`](../../commit/5d932e9) on branch `antigravity-p0-1-wip` |
| 5 | *To come:* decisions made during the evaluation loop (issue #6) will be linked here | — |

## The ambition

Most soccer management games forget everything the moment it stops mattering to the next match. I want *Touchline* to build a club that remembers.

You start at a small club in the bottom division and build a career through transfers, team selection, player development, tactics and matchday decisions. Over seasons, the club's history piles up. An **AI assistant manager** reads that history and advises you in context: "The last time we sold a starter mid-season, we lost four straight. Iversen is our only fit left-back."

**For whom:** college students who play browser sports games and like career modes, but find them a repetitive loop of matches and stats.

**Why it matters:** AI models sound knowledgeable but struggle to stay truthful about a specific, changing situation. A game is an ideal test bed, because every fact is recorded and every rule is enforced by code, so I can measure exactly when the AI is right, wrong or making things up.

**What makes it a stretch:**
- the AI has to be useful *and* never invent history;
- the game's rules must hold even when the model suggests otherwise;
- the result has to be shown with evidence, against the baseline of today's scripted advice and an AI without memory.

## The opportunity

**What AI enables:** advice that's specific to your club's past, in natural language, at the moment you need it. Fixed templates can't do this; they only know the current week.

**What I bring:**
- **The game:** I designed and directed the building of *Touchline*, a playable, tested soccer management game.
- **Football knowledge:** *&lt;Neal: add your own background here, e.g. years of FIFA Career Mode or Football Manager, playing or coaching. This shows in the scenarios and in what counts as "useful advice".&gt;*

## What's built and what I'm attempting

**Built (before this project):** a playable browser game.
- **Worlds:** two starting worlds (the Iberian and Nordic Peninsulas, with fictional clubs in real towns), four-tier leagues, and job offers from 16 countries.
- **Transfers:** negotiations with counter-offers and rival bidders, an A–F rating for every deal, and a transfer history.
- **Players and matches:** weekly player growth, season stats with charts, and swipe-to-shoot match moments.
- **Tests:** engine tests, a linter, a style check and an accessibility check.

**Attempting (this project):** the core in [`SPEC.md`](SPEC.md):
1. club memory;
2. promises;
3. an advisor with cited answers;
4. a code checker;
5. a fallback;
6. an evaluation of three conditions on eight scenarios.

| Core piece | Issue | Status |
|---|---|---|
| Club memory (`S.events`) | #1 | Not started |
| Promises | #2 | Not started |
| Scenarios + baseline A | #3 | Not started |
| Checker | #4 | Not started |
| Advisor + proxy | #5 | Not started |
| Evaluation loop | #6 | Not started |
| Desk panel | #7 | Not started |
| Data notice | #8 | Not started |

*Issues are drafted in [`docs/issue-drafts.md`](docs/issue-drafts.md) and are opened on GitHub before each piece of work.*

## Try it

```bash
npm install
npm run dev        # the game at http://127.0.0.1:8000
npm test           # lint, engine tests, style check, accessibility check
```

You need Node 20+ and, for the accessibility check, Google Chrome. The AI staff will need an Anthropic API key in `.env` (see issue #5); without one, the game uses its standard advice.

## Findings and limits

No AI results yet. Findings will be summarised here, with links to `results/`.

**Latest tested version:** *&lt;commit or tag, added when the first evaluation runs&gt;*

## Repository map

| File | What |
|---|---|
| [`SPEC.md`](SPEC.md) | The specification: user, behaviour, boundaries, criteria, standards, test cases, acceptance criteria |
| [`CLAUDE.md`](CLAUDE.md) | How agents work on this project, including the rules that protect the evaluation |
| [`AGENTS.md`](AGENTS.md) | Code rules for the whole repo |
| [`docs/PROPOSAL.md`](docs/PROPOSAL.md) | The proposal |
| [`docs/issue-drafts.md`](docs/issue-drafts.md) | Issue drafts waiting to be opened on GitHub |
| [`tests/`](tests/) | Engine tests, accessibility check, style lint; scenarios and checker to come |
| [`results/`](results/) | Raw evaluation records; format in [`results/README.md`](results/README.md) |
| `src/`, `data/`, `tools/` | The game: engine, screens, world data and its generator |
| [`docs/PLAN.md`](docs/PLAN.md), [`docs/moat-run.md`](docs/moat-run.md) | Earlier game plans; background, not the project spec |

## Sources

| Source | Why I use it | What I checked |
|---|---|---|
| The game's own state and records | The AI's only allowed source of club history | Engine tests assert that transfers are recorded with fee, club and rating |
| Claude (Anthropic API) | Reliable structured output; Haiku 5.5 for speed and cost, Sonnet 5.5 as a fallback | JSON validity and accuracy, measured in `results/` (issue #5) |
| `data/nations.json` town lists | The setting only; never used as facts by the AI | 21 generated club names that matched real clubs' nicknames were renamed (`FIX` table in `tools/gen_world.py`). **Assumption:** the town lists were drafted with an AI model from its own knowledge; I haven't independently verified every town |
| My football knowledge | What counts as useful advice; the scenario design | Calibrated against the model judge (criterion C4) |

**Missing:** there's no real player-usage data. The moat doc refers to a "Lore Bible" that isn't in this repository.

## Data notice

- **Saved locally:** your career is saved only in your browser's local storage on this device. Nothing about it is sent anywhere today.
- **Fonts:** the page loads fonts from Google Fonts (`fonts.googleapis.com`, `fonts.gstatic.com`), so your browser contacts Google when the game opens.
- **When the AI staff are added (issue #5):** asking the staff sends the relevant game state and club history (player names, ratings, results, finances) and your question to Anthropic's API, through a local server on your computer. Your typed coach name isn't sent. I don't know Anthropic's full internal handling of these requests beyond its published policies.

## Credits

- **Libraries:** [Vite](https://vitejs.dev), [ESLint](https://eslint.org), [axe-core](https://github.com/dequelabs/axe-core) and [Puppeteer](https://pptr.dev) (tests).
- **Fonts:** Archivo, JetBrains Mono, IBM Plex Sans KR and Black Han Sans, via Google Fonts.
- **Design:** `docs/moat-run.md`, the "moat" design document, was written by Zack, who worked on the game's design earlier.
- **World data:** town names are real places. Clubs, kits, crests and players are fictional.

## AI use

AI agents wrote most of this repository under my direction. I made the product and design decisions, reviewed the output, and rejected or redirected work (see the key decisions above).

- **Claude Code (Claude Opus 5.5)** built most of the game: the engine, screens, world data generator, tests and documentation, and drafted `SPEC.md`, `CLAUDE.md` and the issue drafts. I asked for features, critiqued screenshots, and changed direction repeatedly. For example, I asked for a simpler interface, then for faces back on the squad screen, and moved the game's focus to transfer negotiations.
- **GitHub Copilot (agent mode, in VS Code)** made the change to Iberian and Nordic start worlds. It's backed up on branch `copilot-wip-backup` ([`0943c53`](../../commit/0943c53)).
- **Google Antigravity** attempted seeded random streams. I didn't merge it (key decision 4).

**Validation:** my record is [`tests/`](tests/) and [`results/`](results/). A claim about the AI feature counts only if a result file supports it.
