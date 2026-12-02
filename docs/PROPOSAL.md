# Touchline: A Football Career Game with Institutional Memory

*AI 1010 final project proposal · Neal Mahidhar*

## The ambition

Most football management games forget everything the moment it stops mattering to the next match. I want *Touchline*, a football career game for the browser, to do the opposite: build a club that remembers. You start at a small club in the bottom tier and build a career through transfers, team selection, player development, tactics and the big matchday moments. Over seasons, the club's history and relationships pile up and start talking back.

My player is a college student who enjoys web sports games but wants more than a loop of matches, upgrades and stats. The question I want to answer:

> **Can an AI coaching staff, grounded in a club's real history, make a career feel personal and responsive, without inventing facts or breaking the game's rules?**

## What already exists

*Touchline* is already a playable, tested game:

- **Worlds:** two starting worlds (the Iberian and Nordic Peninsulas, with fictional clubs in real towns), four-tier league pyramids, and job offers from 16 countries, each with its own league calendar.
- **Transfers:** a transfer negotiation system with counter-offers, patience, rival bidders and scout value estimates. Every deal is graded A–F and kept in a transfer history.
- **Players and matches:** weekly player development, season statistics with charts, prize money, and matchday decisions including swipe-to-shoot chances.
- **Quality:** an automated test suite of engine tests and an accessibility check across about 23 screens at phone and desktop widths.

What it lacks is memory and voice. Advice today comes from fixed templates that know the current week but nothing of the club's past.

## The idea

An **AI assistant manager and director of football** who read the club's actual history and advise the player in context. Instead of a task list, the Desk might say:

> "The last time we sold a starter mid-season, we lost four straight. Iversen is our only fit left-back. If we sell him, Berg plays out of position."

The player can accept, reject or push back on the advice, and the staff remember how that went.

## The approach

1. **A club memory, "the Chronicle".** I'll add an append-only event log to the game engine. It records results, transfers, promises made and broken, injuries, sackings, promotions and records, each with a timestamp and the people and clubs involved. This is the AI's only source of history.
2. **Grounded generation.** For each conversation, the game assembles the relevant slice of history and current state: the squad, finances, fixtures and recent events. The model must cite the event behind every factual claim. A checker verifies each citation and number against the game state before anything reaches the player. Unsupported claims are cut or flagged.
3. **The engine stays in charge.** The AI never changes numbers. It can only propose actions from a fixed list (sell, start, rest, renew, promise minutes), and the engine checks each one against its own rules before it can happen.
4. **Facts and opinions look different.** The interface separates "what happened" (cited) from "what I'd do" (recommendation), so the player always knows which is which.
5. **Architecture.** The browser game calls Claude through a small local proxy, so the API key never ships in the page. I'll use a fast, inexpensive model for everyday lines and a stronger one for deeper advice. Responses are saved into the Chronicle, so a replayed career gives the same answers.

**Later, if time allows:** AI-voiced agents, players and board members who draw on the same memory. The coaching staff's institutional memory is the core.

## Evidence and testing

**Three versions, same careers:**

| Condition | What it is |
|---|---|
| A. Templates | Today's Desk: fixed text, current state only |
| B. AI, no memory | The same model, given only the current state |
| C. AI with memory | The model with the Chronicle |

**Hard scenarios, replayed from fixed world seeds** so every version faces the identical situation:

1. A starter sold mid-season;
2. a broken promise of playing time to a young player;
3. a six-match losing streak on a tight budget;
4. a promotion run-in;
5. a "pressure cooker" combining contradictory player demands, no money and an outstanding transfer promise.

**What I'll measure:**

- **Factual accuracy:** the share of claims supported by a real Chronicle event, and the rate of invented facts.
- **Constraint violations:** how often it suggests actions the engine forbids. The target is zero.
- **Memory:** whether it correctly recalls decisions made one, two and three seasons earlier.
- **Fact/recommendation separation:** how often history is labelled correctly as history.
- **Usefulness without bloat:** advice compared at the same word budget, so "better" can't just mean "longer".
- **Playtest:** 6–8 classmates play two seasons each with B and C, blind and in random order. They rate whether the club feels like it remembers, how useful the advice is, and which version they'd keep playing.

**Success looks like:** at least 95% of claims grounded, no forbidden actions, clearly better memory recall in C than in B, and playtesters preferring C.

## Plan

| Phase | Deliverable |
|---|---|
| 1 | The Chronicle and fixed world seeds in the engine, with tests |
| 2 | The AI Desk: context assembly, cited answers, the claim checker, the action whitelist |
| 3 | The evaluation harness: the five scenarios, scored automatically across A, B and C |
| 4 | The playtest, the analysis and the write-up |

## Risks

| Risk | Plan |
|---|---|
| The model invents history | Every claim must cite an event; the checker blocks uncited facts |
| Answers get long instead of good | Word limits, and comparing at equal length |
| Cost and speed | A small model for routine lines, cached responses, and history trimmed to what's relevant |
| Inconsistent replays | AI responses stored in the Chronicle and reused on replay |

## Questions for the consult

1. **How much memory?** Should the staff see the whole career, or a curated "folk memory" of the most important moments, and how should old events fade?
2. **How to represent history for the model?** Raw events, summaries per season, or both?
3. **How much role-play?** Should the staff have strong personalities that sometimes disagree with each other, or one clear advisory voice?
4. **How to measure "personal"?** Beyond accuracy and recall, what's a credible way to test that the story feels more personal, not just more verbose?

Project repository: <add your repository link>
