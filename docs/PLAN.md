# Touchline — Plan

*Neal and Zack · started Oct 27, 2026. This is the top-level plan; it outranks older notes in `DESIGN.md` where they disagree.*

## Where we are

A playable web game: a coaching career from the bottom tier up, real towns in Norway, Colombia and Korea, plus 13 countries reachable through job offers. Built so far:

- **The coach's view:** a Desk of decisions, four tabs (Desk, Transfers, Squad, Club).
- **Transfers:** the negotiation table (counter-offers, scout value ranges, patience, rivals), deal ratings A–F and a transfer history.
- **Seasons:** real league calendars, prize money and season stats with charts.
- **Players:** weekly player growth.
- **Matches:** quick sim, a play-by-play ticker and swipe-shot chances.
- **Quality:** engine tests, a style lint and an automated accessibility check across 21 screens.

## What's wrong (Neal, Oct 27)

1. **The UI has no personality.** Not enough visuals or animation, and nothing that makes the features feel alive.
2. **The squad hub and the game mechanics need fixing.**
3. **Goal chances are repetitive and boring.**

## The plan

| Step | What | Who |
|---|---|---|
| 1 | Decide the open questions below | Neal and Zack |
| 2 | Move the game from one HTML file to a real project (Vite), so Antigravity can work in it. Behaviour unchanged, tests ported | Claude (done Oct 27, see `AGENTS.md`) |
| 3 | Phase 0 foundations from the moat doc: world seed and split random streams, nobody deleted, the Chronicle, split saves | Antigravity or Claude, from `BACKLOG.md` |
| 4 | Art direction: a mood board and style frames for 5 screens (Desk, Squad, negotiation, match, chance) | Neal and Zack, then an agent builds a motion and token system from it |
| 5 | Chance variety, then the squad hub, then a mechanics balance pass | Antigravity, from `BACKLOG.md` |
| 6 | The moving world: AI transfers, sackings, awards, news; the moat doc's Living Archive on top | After Phase 0 |

No UI changes until step 4 gives them a direction.

## Decision sheet

Fill these in before an agent builds on top of them. Each one changes data, saves or art.

| # | Decision | Options | Suggested call | Status |
|---|---|---|---|---|
| 1 | **The world** | Real towns in real countries (built) · the fictional Iberian Peninsula (Zack's Lore Bible) | Either works with the plan. If Iberia, it must meet the FIFA-universe bar below | Open |
| 2 | **Faces** | Illustrated faces (built) · kit silhouettes only (moat doc) | Stylised illustrated faces, not photoreal: FIFA's personality comes from faces | Open |
| 3 | **Art direction** | Mood board with 5 reference games, a palette and a type pair | Needed before any UI work | Open |
| 4 | **Platform** | Web first · mobile app soon | Web first, built mobile-ready (touch-first input) | Open |
| 5 | **Version 1 scope** | Which countries, which features stay | Fewer, deeper features; 3 starting countries | Open |
| 6 | **Attribute set** | 5 (built) · 6 (Lore Bible and GDD) | Pick before the Chronicle stores ratings | Open |
| 7 | **Continental cup and national team** | Add · leave out | Add: they're core to the FIFA feel | Open |
| 8 | **Save layout** | One slot split into World and Career | Yes, from Phase 0 (moat doc) | Proposed |
| 9 | **Stack** | Vite + TypeScript, plain DOM screens today; React later if screens are rebuilt | Vite now; decide React with the UI rebuild | Proposed |

The moat doc's own open questions (start rule, launch regions, afterlife cap, ghost placement, fiction fixes, writing load, currency) are in [`moat-run.md`](moat-run.md#open-questions).

## The FIFA-universe bar (required if the world is Iberia)

A fictional world has to feel like a FIFA career universe with invented names. Pro Evolution Soccer's unlicensed teams show it works when everything around the names feels like real football.

1. **A familiar structure:** a four-tier pyramid, a domestic cup, a super cup, play-offs, a continental competition for the top clubs, and a national team.
2. **Stars everyone knows:** a fixed cast of famous players with ratings, nicknames and transfer sagas, seen everywhere: in news, the market and opponents' line-ups.
3. **A world that moves without you:** AI clubs trade stars, managers get sacked, giants have bad seasons, and rumours and deadline-day drama run in a news feed.
4. **Awards and rankings:** player of the month, team of the week, a golden boot, a Ballon d'Or equivalent, wonderkid lists, and rating upgrades after big seasons.
5. **Personality:**
   - named people with consistent voices: a radio host, a rival manager, an agent, a club president;
   - press conferences where answers matter;
   - player relationships: friends, feuds, a captain, a homesick signing;
   - chants and derbies that differ per club.
6. **Faces,** stylised (see decision 2).
7. **Football presentation:** line-ups, replays, celebrations and a scoreboard bug, so matches feel like a broadcast, not a menu.

Most of this applies to the real-towns world too.

## How Zack's moat doc fits

The full doc and its integration notes are in [`moat-run.md`](moat-run.md). In short:

- **Now (Phase 0):** persistent people, the Chronicle, split random streams, the rule engine format, split saves, and the five moat principles as the test for every new system.
- **World-neutral, next:** the Living Archive (afterlives, folk memory, coaching tree, Almanac), Canon and Seed (shareable seeds), arcs, and the Region Kit as a process.
- **Waits on the world decision:** the Argument (Creed vs Heresy) and the Iberian middle-tier anchors.
- **Later:** Ghosts and Generations.

## Fix plans

### Goal chances

Today every chance is the same screen: a centred ball, a swipe and five camera heights. Variety should come from the situation.

| Chance | Input | What makes it different |
|---|---|---|
| 1v1 through ball | Swipe placement | Keeper rushes out; chip or round him |
| Cut-back | Timing tap on a moving ball | First time, or take a touch |
| Cross | Header timing | Near or far post, a defender jumping too |
| Free kick | Aim plus curl; the wall moves | Read the wall and the keeper |
| Penalty | Placement plus a nerve meter | The keeper's habits from the scout report |
| 2v1 counter | Pass or shoot, then the finish | A teammate's run you can choose |
| Rebound or scramble | Fast reaction | Chaos, little time |
| Long-range | Power-band swipe | Low odds, big reward |

Context changes the feel: minute, scoreline, a derby, a hot or cold shooter, crowd noise. The capped dice-roll odds model stays; each chance type is a new input on top of it. The same goes for defending moments.

### Squad hub

Spec first, then build:

- drag-and-drop line-ups;
- roles per position;
- fitness, morale and form visible at a glance;
- a "best XI against this opponent" suggestion;
- one screen that answers: who plays, who's tired, who's unhappy.

### Mechanics balance pass

A simulation harness that prints numbers, then tuning. Cover:

- **Tactics:** show their effect on results.
- **Economy:** budgets, prize money and fees across tiers.
- **Morale and fitness:** make them matter.
- **Training and XP:** make it feel like coaching, not a currency.
- **Board pressure.**

### Visuals and personality

After the art direction:

- **A motion system:** durations, easing, enter and exit.
- **Animated match moments.**
- **Characters:** illustrated staff with consistent voices.
- **Club identity:** stadiums, crests and chants.
- **Celebrations:** for goals, wins and deals.
- **Tools:** Rive or Lottie for characters, PixiJS or Canvas for match scenes.
