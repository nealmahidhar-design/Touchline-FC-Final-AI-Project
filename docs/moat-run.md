# Touchline — The Moat Run

*Oct 18, 2026 · by Zack. Brought into the repo on Oct 27 as a working spec.*

## How this doc fits the current build (integration notes)

Zack wrote this against the fictional Iberian world (the Lore Bible, El Barro, El Grillo, Creed vs Heresy) and an earlier prototype. The build today has real towns in 16 countries. Until the world decision in [`PLAN.md`](PLAN.md) is made, read each part of this doc with these labels:

| Part | Status | Why |
|---|---|---|
| Engineering: persistent people, the Chronicle, split random streams, rule engine, chunked saves | **Adopted now (Phase 0)** | Needed in either world; painful to add later |
| Moat principles (compounds, can't be copied, deterministic, data not code, makes a screenshot) | **Adopted now** | They're the test for every new system, in either world |
| No runtime AI-generated text | **Adopted now** | Matches how the game already writes its lines (templates) |
| System 1: The Living Archive (afterlives, folk memory, coaching tree, Almanac) | **Adopted, world-neutral** | Works with real towns too: your ex-captain coaching a rival is the same story in Norway or Iberia |
| System 4: Canon and Seed (seeded worlds, shareable seeds, Weekly seed) | **Adopted, world-neutral** | Seeds and split streams are engine work; "canon" means our authored clubs and stars in either world |
| System 5: Ghosts | **Later (Phase 3)** | Needs Phase 0 and a small backend |
| System 2: The Argument (doctrine war, eras) | **Waits on the world decision** | Built on the Iberian philosophy war; a real-towns version would need its own axis |
| System 3: The Middle (El Polvo, La Ladera anchors, rites, arcs) | **Arcs adopted; Iberian anchors wait** | Arcs run on any club; the named anchors are Iberian |
| System 6: The Region Kit and kit-lint | **Adopted as a process** | The checklist and validator apply to any country pack |
| "Kits, never faces" | **Open decision** | Conflicts with the request for faces on the squad screen; see PLAN.md (suggestion: stylised illustrated faces) |
| Prototype facts in the audit | **Partly out of date** | The build no longer seeds clubs from `genClubNames`, has a currency picker, and ships real towns in 16 countries instead of three peninsulas. The clock seed, single random stream, one history row per season, deleted releases and the one-blob save are all still true (verified Oct 19) |

Everything below is Zack's doc.

---

## Summary

Touchline's moat is one promise already written in the mechanics doc: a career you can't shortcut, in a world that remembers you. The ideas behind it exist across four docs. The code that would make them true does not exist yet, and that gap is the single biggest risk to the moat.

What the audit found, across Neal's GDD, Neal's playable prototype, the Lore Bible, the Iberian World doc, the mechanics doc and the matchday spec:

- **The memory systems are designed but have nowhere to live.** Echoes, the People screen, Legacy, Called it, the Style Ledger and challenge seeds all assume the game keeps a long, queryable history. The prototype keeps one row per season (`S.history`), regenerates every club you join, and deletes released players outright. A world that forgets its people can't remember you.
- **The prototype's seed isn't shareable.** It seeds from `Date.now()` and uses one random stream for everything, so the same seed diverges as soon as two players make different choices. Challenge seeds and ghosts need split streams.
- **The save will hit a wall.** The whole world is one JSON blob in localStorage (about 5 MB cap) and one database document (256 kB cap). A 30-season world can't fit either.
- **The middle of the climb is thin, not empty.** I said in chat that El Polvo and La Ladera had no authored clubs; that was wrong. The Lore Bible gives them 12 anchor clubs and one cult hero per club. But each anchor is one line, against a Barro club's hook, profile, derby and three heroes, and El Polvo is in the MVP.
- **A few clubs point at one real club each,** and the prototype draws player faces, which the art rules forbid.

This run adds one foundation and six systems. Each one compounds with play time, depends on our authored voice or the player's own history, and ships as data on a deterministic sim.

| System | What the player feels | Why it's a moat | MVP? |
|---|---|---|---|
| The Chronicle (foundation) | Nothing directly; everything below works | One event log every story system reads from | Yes |
| 1. The Living Archive | Their old players come back as coaches, pundits and presidents; clubs name stands after their legends; a new career can start in the world their last one shaped | History unique to each player that no rival can copy | Part |
| 2. The Argument | Their results move the 70-year Creed-vs-Heresy war; their career gets its own era in the history books | The world drifts with them, so every career leaves a different Peninsula | Part |
| 3. The Middle | El Polvo and La Ladera have their own rites, villains and multi-season club stories | Removes the flat stretch where careers churn | Yes |
| 4. Canon and Seed | The same beloved heroes every time, with a different world around them; a weekly shared Peninsula | Shared touchstones plus endless replay | Part |
| 5. Ghosts | Friends' coaches live in their world as rivals with real nicknames | The first network effect in the design | No |
| 6. The Region Kit | Every region feels as deep as Iberia | Makes depth cheap to repeat | Spec now |

## Moat principles

Every system in this doc passes the mechanics doc's five-part touchline test (one screen, visible trade-off, under 30 seconds, leaves a trace, makes a line for the story). A moat system must also pass these five:

1. **It compounds.** It gets more valuable the longer someone plays. Season 20 should hold things season 2 couldn't.
2. **It can't be copied by copying us.** It depends on the player's own history or on our authored voice. A rival can copy a feature list; they can't copy a player's ex-captain becoming the coach who knocks them out of the cup.
3. **It's deterministic.** Same seed plus same choices gives the same world, so seeds, ghosts and bug reports all work.
4. **It's data, not code.** New rules, arcs and Echoes ship as JSON, so the writers can add them without engineering.
5. **It produces a screenshot.** Each system names the one moment a player would post.

**What we're not doing.** No runtime AI-generated text: every line comes from authored templates with tokens and variants. That keeps the voice consistent, the cost at zero per player, the content safe, and the game deterministic. Generated text can be revisited later as a writers' tool, not a runtime one.

## System 1 — The Living Archive

Nobody in the world is ever deleted, and the people a coach worked with come back in new roles. This turns the mechanics doc's Echoes, People screen and Legacy record from one-off callbacks into a world that fills up with the player's own history.

**The screenshot:** "Uxío 'Nécora' Lamas, your captain at Ourexa in 2029, is now Vilacova's coach. He just knocked you out of the Copa."

### Rule one: everyone persists

Today the prototype drops released and retired players from the save. Instead, every person keeps a record for the life of the world. Active people carry full data; retired people shrink to a summary record of about 200 bytes (name, nickname, hometown, career spans, best moments, relationships with the coach). The GDD already plans this compression to keep a 30-season world under 20 MB.

### Afterlives

When a player retires, the game checks his history against a rule table and gives him a second career. Each rule is a JSON entry, so writers can add more.

| If he… | He becomes… | How he comes back | The moment |
|---|---|---|---|
| Captained your team 2+ seasons | A coach, starting in El Barro or El Polvo | AI coach who plays your philosophy; can apply to be your assistant | "The pupil" derby: El Grillo bills it as master against apprentice |
| Played 100+ games for you, high media handling | A pundit on Radio Barro, O Apito or Pelota Diaria | His post-match lines judge you by your shared past | "Even Nécora says you've gone soft" |
| Quit his day job for you | Opens a business in his hometown | His bakery or bar becomes your old club's kit sponsor, in the hand-drawn badge style | Kit card: "Panadería Brandão, est. by our No. 5" |
| Came through your academy and became a star | Returns on a free transfer at 33 | Generalises the youth coach's Prodigy Echo to every coach | "Came home" share card |
| Was sold against his wishes, or had a promise broken | An agent or scout for a rival | Starts cold; can block or leak your deals | People screen: "Still bitter about 2031" |
| Reached La Cumbre and got rich | President of his boyhood club | Offers you a job years later; warm or cold depending on how you treated him | "The President" Echo |
| Played 200+ games for one club, or won it a trophy | A club legend | Stand name, retired shirt or statue; fans quote him | "The Abelleira End" on the stadium skin |

Afterlives are capped so the world doesn't fill with ex-players: at most 3 per season reach a visible role, ranked by how much shared history they have with the coach.

### Club memory

Each club keeps a folk memory: up to 7 moments, ranked by weight, drawn from the Chronicle. Ordinary moments fade over about 5 seasons; trophies, records and derby wins become permanent. Boards, fans and press quote the folk memory ("The last coach who played it long here got the Tribunal treatment"), and the stadium skin gains physical marks: a stand name, a mural, a retired shirt on the clubhouse wall. A club the coach left in ruins remembers that too, as the Legacy record already proposes.

### The coaching tree

Every player who plays 50+ games under the coach and later becomes a coach joins the coach's tree, shown on the Career screen as a simple branching diagram. Tree members lean toward the coach's philosophy, which feeds System 2: a career can spread the Heresy across the Levant one disciple at a time.

### The Almanac

The People screen grows into an in-game encyclopedia generated from the Chronicle: a page per season, club and person, each line linked to the event behind it. Any page can become a share card ("The 2034 Almanac: the year Calvera's windmills turned again").

### Generations (after MVP)

When a career ends, the player can start a new coach in the same world, 10 or 20 years later. The old coach becomes part of the scenery: a retired legend, a club president, a pundit, or still an active rival if young enough. The stands, statues, coaching tree and doctrine shifts all stay. This is the strongest lock-in in the design: the world itself becomes the player's save, and leaving means leaving it behind.

Generations needs a World slot separate from the Career slot. The GDD decided on one save slot for the MVP, built by slot ID; the save format should split World and Career from day one so Generations is a feature later, not a migration.

## System 2 — The Argument

The Creed-versus-Heresy war becomes a live world simulation: every zone holds a doctrine that shifts each season with who wins and how, and a big enough shift writes a new era into the Peninsula's history. The mechanics doc's Style Ledger tracks the coach's own identity; the Argument tracks the world's, and lets the coach move it.

**The screenshot:** "Pelota Diaria, May 2037: LA SEGUNDA HEREJÍA. Three titles in five years for the long ball. The Levant has fallen."

### Doctrine

Each zone holds a share for each of the four philosophies, always summing to 100. Starting values come from the Lore Bible's philosophy table (proposed numbers, tunable):

| Zone | El Credo (possession) | La Jauría (pressing) | El Contragolpe (counter) | La Herejía (direct) |
|---|---|---|---|---|
| Levant Shore | 65 | 10 | 15 | 10 |
| Ribeira Oeste | 45 | 15 | 25 | 15 |
| The Meseta | 40 | 15 | 20 | 25 |
| Sol Bajo | 25 | 10 | 45 | 20 |
| Atlantic Islands | 25 | 15 | 35 | 25 |
| The Forge Valleys | 20 | 55 | 10 | 15 |
| Brétema | 15 | 15 | 15 | 55 |

### How it moves

At season end, every success in a zone credits the winning coach's actual philosophy (the user's Style Ledger reading, not their label; AI coaches use their own). Weights: Cumbre title 6, Copa de los Caminos 3, Ladera promotion 2, Polvo promotion 1, a cup giant-killing 1, Barro promotion 0.5. The user's credit is multiplied by (1 + Iberian reputation / 100), because famous coaches set trends. Credits pull the zone's shares toward the winners, with inertia: no share moves more than 4 points in a season. Coaching-tree members (System 1) credit the coach's philosophy too, at half weight.

### What it changes

- **Boards.** The GDD's style-fit term in board confidence and offer generation reads the zone's doctrine share for the coach's philosophy instead of a fixed table. A direct coach in a Levant at 30% Herejía is an eccentric, not a heretic.
- **AI coaches convert.** When an AI club hires, it picks a philosophy weighted by the zone's doctrine and the last three title winners. Winning changes what everyone else plays.
- **Youth intakes tilt.** The chance of philosophy-linked traits (Rondo Brain, Hunting Dog, Heretic Boots) in a zone's intakes follows its doctrine, so a coach who converts a zone grows the players to prove it.
- **The press takes sides.** Headline templates and Ximena Arriaga's column read the doctrine trend ("Is the Creed dying?").
- **Lore softens or hardens.** El Tribunal de los Abuelos fires less often when Herejía passes 30% in the Levant, and the Matchday spec's Crowd turns stop scales with doctrine.

### Eras

The Lore Bible's history table has seven eras. The player's career can write the eighth. A shift fires when a zone's leading philosophy changes; an era fires when the Peninsula-wide leader changes, or when one coach's tree wins 3 Cumbre titles in 5 seasons. An era gets a name from templates (La Segunda Herejía, El Credo Restaurado, La Jauría del Sur, or La Era de {El Grillo nickname} when it's personal), a row in the in-game history table, an Echo panel, an Almanac page and a share card.

### On one screen

The Career screen shows the Peninsula map tinted by each zone's leading philosophy, plus one chip per season ("Herejía +3 in the Levant"). The detail is one tap away, as the GDD's simplicity rules require.

**Guardrail.** Doctrine never makes a philosophy unplayable. The board penalty from a hostile doctrine is capped, and every board still hires a coach who wins.

## System 3 — The Middle

El Polvo and La Ladera get the same density as El Barro through three layers: a hook and three heroes for each of the 12 anchor clubs, one signature rite per tier, and multi-season arcs that run on any club, including the 18 generated ones. El Polvo is in the MVP, so its six anchors are the priority.

**The screenshot:** "Ciudad de Lorvés reopens the North Stand for the first time in 12 years. You did that."

### Hooks for the 12 anchors

The Lore Bible gives each anchor one line of story. Each line becomes one mechanical hook, matching the mechanics doc's rule of exactly one hook per hand-authored club.

| Club | Tier | Hook | How it plays |
|---|---|---|---|
| UD Cantarranas | Polvo | Frog chorus | Evening home games get a crowd-noise bonus; the first Cuaderno page waits in the clubhouse |
| CD Las Fraguas | Polvo | Peñaserra's next step | Locals-only, but can sign Peñaserra academy graduates at a discount |
| Juventude Serrana | Polvo | The priest scouts at Mass | Free scout reports on village players in the zone; Sunday-morning kickoffs clash with the service |
| CF Arenal Negro | Polvo | Volcanic sand | Visitors lose 2 Pace at home; island travel on away days (treated as an island club, per the data fix) |
| SD Cuevas de Albar | Polvo | The cave clubhouse | Visiting morale drops one step before kickoff; team talks echo for a small bonus |
| CE Sa Torreta | Polvo | Fallen and proud | Barro-level budget, Cumbre-level fan expectations about style; heritage events |
| Ciudad de Lorvés | Ladera | Half-closed ground | Each strong season reopens a section of the 30,000-seat ground, raising gate income and home advantage |
| Racing Castro Alto | Ladera | Horizonte's new toy | Huge budget, promotion within 2 seasons, and the board sacks at 40 confidence, not 0 |
| Gimnástica Torreblanca | Ladera | Castelmar's finishing school | 3 elite loanees a season with minimum minutes; Castelmar recalls them in January if you play direct |
| SC Lagoa Funda | Ladera | The summer sale | Ancoradouro takes your best player each summer at a set fee; refuse and the loan pipeline closes |
| CD Fuenteluz | Ladera | The yo-yo | 11 seasons of alternating promotion and relegation; staying up two years running is a legendary feat |
| Club Náutico Sant Elm | Ladera | Millionaires and part-timers | Big budget, but day jobs still apply, and regatta season takes players away |

Each anchor has one cult hero today. Writing two more per anchor (24 heroes) brings them level with El Barro's three: a legend, a problem and a prospect.

### One rite per tier

- **El Polvo: The Scout in the Stand.** Once a season, a named Cumbre scout sits in the stand at a home match. How your players do that day moves their value and morale, and an offer follows. Sell him, keep him, or hide him on the bench and bear the sulk.
- **El Polvo: The First Floodlights.** El Polvo is the first tier with lights. The first night match is an event with its own stadium-skin state and an El Grillo line.
- **La Ladera: Survival Sunday.** The last matchday plays every relegation-relevant match on one split ticker, with goals elsewhere flashing on screen.
- **La Ladera: Horizonte Azul.** Señor Lanza's consortium becomes the tier's recurring villain through the takeover arc below. The coach can be bought, resist, or take his job offer.

### Arcs

An arc is a small state machine attached to a club: 3 to 5 beats, each fired by world conditions, each changing one rule. One to three arcs run in each league at a time. They play out in the headlines even when the coach isn't involved, so the world feels alive, and an offer card shows any arc in progress ("Arc: Fallen Giant, beat 2 of 4"), so taking a job can mean stepping into a story.

| Arc | Beats | What changes | Payoff |
|---|---|---|---|
| Fallen Giant | Ruin, Stirring, Reopening, Return | Crowd and income grow with each beat | "Woke the giant" share card (generalises Mirandal's "Woke the Ánimas") |
| Horizonte Takeover | Rumour, Offer, Purchase, Rebrand, Revolt or Glory | Budget jumps; strange objectives; the crest is redrawn | A fan revolt event or a glory season; the old crest returns if fans win |
| Ghost Debt | Letter, Freeze, Bucket Collection, Rescue | A La Quiebra-era tax bill freezes wages; fans collect in buckets | Club saved; a permanent folk-memory entry |
| The Merger | Decree, Two Dressing Rooms, Derby Within, One Club | Two village clubs forced together; a feud link splits the squad | A combined crest, or the merger collapses |
| The Last Amateur | The Holdout, The Offer, Quit the Job | One part-timer left in a pro squad | The "last amateur goes pro" share card from the mechanics doc |
| Rising Village | Nobody, Noise, Threat, Arrival | A tiny generated club climbs fast as a rival to watch | Becomes the cup's dream draw, or your next job |
| The Curse | Anniversary, Near Miss, Breaking | A club's cursed year, generalising Almedina's 1964 | Statue event and a reputation spike |

Arcs and Echoes use the same rule format (see Engineering), so writers ship new arcs as JSON.

## System 4 — Canon and Seed

Content splits into two layers: a canon that is identical in every world, and a seeded layer that changes with each world seed. Players get the same beloved heroes every time and a different Peninsula around them, and a seed becomes something friends can share.

**The screenshot:** "Weekly Peninsula, week 42: start at Arraintxo, tuna season starts early. I finished 3rd of 2,113."

### The two layers

| Layer | What's in it | Changes with the seed? |
|---|---|---|
| Canon | 60 clubs and their hooks, 90 cult heroes, the recurring cast, history, rivalries, cups, the 40 Cuadernos | No |
| Seeded | The other ~1,410 players, every youth intake, hidden gems, weather, which arcs start, AI coaches' philosophies, Horizonte Azul's targets | Yes |

Today the Lore Bible generates all 1,500 players from one fixed seed, which is right for the first build but means every career meets the same market, and a wiki solves it in a month. The prototype goes the other way, seeding from the clock so no world can be shared. Canon and Seed keeps the best of both.

### Split random streams

Each system draws from its own stream, derived from the world seed and a label, so the world doesn't depend on the order of the player's choices. Two friends on the same seed see the same intake kids, weather and Horizonte targets even if they manage different clubs.

```
rng(label) = mulberry32(hash32(worldSeed + ":" + label))

worldgen                    players, names, traits for the seeded layer
intake:{clubId}:{season}    each club's youth intake
weather:{season}            the season's weather table per zone
market:{season}:{week}      free agents and AI transfer activity
arcs:{season}               which arcs start where
match:{fixtureId}           one stream per match
story:{season}:{week}       tie-breaks when the director picks events
```

The seed shows on the Career screen as a short code (BARRO-4471). New careers get a random seed; players can type one in.

### Weekly Peninsula (after MVP)

Every Monday, everyone gets the same seed and a set-up card: a start club, a season limit and one twist ("Horizonte Azul is buying your league"). Leaderboards rank several things, not only results: highest tier in 5 seasons, doctrine shifted, Cuadernos found, best Quit the Job squad. Many boards mean many ways to brag. It needs only a small leaderboard backend, which the mechanics doc already budgets for challenge seeds.

### Campus seeds

A room code creates a shared seed for a class or a dorm, with its own leaderboard. This plugs into the GDD's education licence and campus ambassador plan, and it's the cheapest social feature in the doc.

### Determinism as a test

A CI test replays recorded inputs on a fixed seed and checks the Chronicle is byte-identical, alongside the Matchday spec's 10,000-match timing tests.

## System 5 — Ghosts

Friends' coaches live inside each other's single-player worlds as AI rivals that play the way their owners play. It answers the GDD's open question on async multiplayer with no live servers: each world stays offline and deterministic, and only tiny records travel.

**The screenshot:** "Neal's ghost, La Calculadora, just bid for your striker. Tío Paco is laughing."

### The ghost card

A ghost is a 2 kB export of a coach, refreshed at each season end:

- Name, El Grillo nickname, background and Style Ledger reading.
- Career summary: clubs, tier reached, trophies.
- Three voice lines the owner picks from the existing preset pool (no free text).
- A tendency profile learned from the owner's real matches and windows: average sliders, how often and when they shout, when they sub, whether they buy youth or veterans, whether they sell stars or keep them. The AI coach uses it, so a ghost plays like its owner, not like a generic opponent.

### How ghosts enter a world

Players add friends with a friend code or a campus room code (System 4). Up to 6 ghosts join a world, each placed at a club that suits its philosophy, one tier above or below the player, so they stay relevant. From there the sim treats them like any AI coach: they climb or get sacked, bid for the player's targets, poach staff and get El Grillo nicknames of their own. Ghosts join only at season boundaries and are written into the Chronicle, so replays stay deterministic.

### Postcards

When a ghost does something notable in a friend's world (beats them, signs their target, gets sacked by them), the game sends the ghost's owner a postcard: a one-line record with a share-card image ("Your ghost won 2-1 at O Areal. Zack is furious"). Postcards are the re-engagement loop. A player gets a reason to open the game because of something that happened in someone else's world.

### Rivalries with friends

A ghost the player meets three or more times becomes a named rivalry with its own head-to-head record, a derby-style billing, and Echoes like any other. A Generations legend (System 1) can be exported as a ghost too, so a retired career keeps living in friends' worlds.

### Safety

Ghosts are opt-in and removable. Names pass the same filter as coach names, voice lines are presets only, and a player can block a friend's ghost from their world at any time. Ghost and postcard records are small enough to sit in a per-user collection in the runtime database the prototype already uses.

## System 6 — The Region Kit

Iberia's depth becomes a checklist every region must meet, enforced by a validator that fails the build when a region pack is short. Without it, Iberia stays a showcase and the other five regions feel like name pools, which is the GDD's "fictional world feels generic" risk.

**One mismatch to settle first.** The GDD's launch set is Brazilian-style coast, West African coast, Scandinavian north, American South, Southeast Asian league and Iberia. Neal's prototype ships Iberia, an Italian Peninsula and a Scandinavian Peninsula. The kit works for any list, but the team needs one.

### What every region pack contains

| Component | Iberia has | Minimum per region |
|---|---|---|
| Doctrine axis | Creed vs Heresy, four local philosophy names | Four local names and a founding argument |
| Zones | 6 plus the Atlantic Islands | 4 to 7, each with weather, belief, name pool, 2+ zone traits |
| Tiers | 4, official names and nicknames | 3 to 4, each with a nickname and a look |
| Visual grammar | Crest grammar by zone and tier; 8 palette tokens in two states | Same structure, regional tokens |
| Bottom-tier clubs | 15, each with a hook and 3 heroes | Every bottom-tier club: hook, profile, 3 heroes |
| Giants | Big six, one per zone | One per zone, each a named summit for one philosophy |
| Middle anchors | 6 per middle tier | 6 per middle tier, each with a hook and 3 heroes (System 3) |
| Cast | Kit man, radio host, columnist, editor, 5 agents, owners, legends | Same slots, local characters |
| Montage | Cold open, 6 hometown, 4 background, 4 philosophy beats | Cold open, one hometown beat per zone, regional rewrites of the rest |
| Events | 12 region events plus the Vale do Escuro chain | 10 events plus 1 hidden chain |
| Rivalries | 10, each changing one rule | 8, each changing one rule |
| Cups | Copa de los Caminos, La Balanza, La Escalera, Trofeo del Relojero | A knockout cup, a super cup, a playoff, a friendly |
| Collectible | 40 Cuadernos pages | One 40-piece set tied to a legend |
| Matchday flavour | Hydration break, spring tide, dog on the pitch and others | 6 flavour stops |
| Audio | One theme in 4 arrangements, 7 zone ambiences | One theme in tier arrangements, one ambience per zone |
| Arcs and afterlives | Shared system rules | 2 region-specific arcs, regional afterlife flavour lines |

### The validator

`kit-lint` runs in CI on every region pack. It checks counts, required fields, broken token references in templates, that every hook names a real mechanic, and that crest seeds pass the fiction-safety rule below. A region can't ship until it's green.

### Why this is a moat

The kit turns taste into a process. A competitor can copy a single region's flavour; matching six regions at this density needs the same pipeline, the same validator and the same writers' habits. It also makes region packs, a GDD revenue line at $1.99 to $2.99 each, predictable to produce.

### Fiction safety: the real-club pointer pass

The fictional world is the foundation of every system above, so it needs a rule, not just a legal look at crests. **The pointer rule:** a club may share at most two of these markers with any one real club: home city, colour pairing, founding year, founding story, nickname theme, signature policy, stadium signature, ownership model. `kit-lint` checks the ones it can; a person checks the rest.

Four clubs fail today. Each fix is small and keeps the lore.

| Club | Markers it shares with one real club | Risk | Smallest fix |
|---|---|---|---|
| Cádima Athletic | Huelva, founded 1889, by British mining engineers, "1889" on the crest | High | Keep the engineers as Peninsula history; change the club's founding year and take the year off the crest |
| Club Ferrería | Bilbao, a locals-only statute, a socio-owned giant | High | Make the giant's rule a quota (8 local starters) instead of a ban; the absolute rule stays at Peñaserra, Las Fraguas and Arraintxo, where it's a village trait |
| Unió Esportiva Castelmar | Barcelona, a 140,000-member assembly, possession as doctrine | Medium | Change the member count; the doctrine is a shared archetype and can stay |
| Corporación Deportiva Aurenza | Madrid, about 82,000 seats, the trophies-every-year archetype | Low to medium | Change the capacity; purple and gold already keep it distinct |

Three more items from the audit:

- **Faces in the prototype.** Neal's prototype draws player avatars with skin, hair and beards. The GDD and the Iberian doc both say players are kits, never faces. Swap avatars for kit silhouettes before any public build.
- **Calibration data stays internal.** The Lore Bible calibrates ratings against EA SPORTS FC 26 and names a real player. That's fine as research, but it must not appear in shipped JSON or in-game text.
- **Currency.** The Lore Bible's player card and Zack's screens show £; the Iberian doc proposes €. Still open (see Open questions).

## Engineering

Every system above runs on four pieces: persistent entities, one append-only event log (the Chronicle), split random streams, and one rule engine. Build those four first and each system becomes content on top. The stack stays the GDD's: React and TypeScript, the sim as a pure TypeScript module in a Web Worker, IndexedDB on the device.

### Data model

```ts
type Id = string;
type When = [season: number, week: number];

interface World {
  id: Id; seed: number; canonVersion: string; packs: string[];
  now: When;
  doctrine: Record<ZoneId, Record<Philosophy, number>>; // System 2, sums to 100 per zone
  ghosts: GhostRef[];                                    // System 5
}

interface Person {
  id: Id; canonId?: string;              // set for the 90 heroes and the cast
  kind: 'player' | 'coach' | 'staff' | 'cast';
  name: string; nickname?: string; born: number;
  hometown: TownId; zone: ZoneId; traits: TraitId[];
  spans: Span[];                          // every club spell, never deleted
  afterlife?: AfterlifeRole;              // System 1
  ties: Record<Id, number>;               // -100..100 with other people, incl. the user's coach
  summary?: true;                         // retired: compressed to ~200 bytes
}

interface Club {
  id: Id; canonId?: string; tier: number; zone: ZoneId; philosophy: Philosophy;
  memory: MemoryItem[];                   // folk memory, max 7
  marks: Mark[];                          // stand names, retired shirts, statues
  arcs: ArcState[];                       // System 3
}

interface ChronicleEvent {
  i: number; t: When; type: EventType;
  who: Id[]; clubs: Id[];
  w: number;                              // story weight, 1..10
  d?: Record<string, number | string>;    // score, fee, minute...
}

interface Career { id: Id; worldId: Id; coachId: Id; ledger: StyleLedger; fired: string[]; flags: string[]; }
```

### The Chronicle

The sim appends an event whenever something a person could remember happens. About 30 event types cover every system: `match_result`, `goal`, `worldie`, `signing`, `sale`, `release`, `promise_made`, `promise_kept`, `promise_broken`, `quit_the_job`, `debut`, `retirement`, `afterlife`, `hire`, `sacking`, `promotion`, `relegation`, `trophy`, `giant_killing`, `derby_result`, `press_answer`, `called_it`, `echo_fired`, `arc_beat`, `doctrine_shift`, `era`, `ghost_joined`, `record_set`. Indexes by person, club and type are rebuilt at load, never saved. The People screen, the Almanac, folk memory, Legacy and the Why-not list are all queries over this one log.

### One rule format

Echoes, afterlives, arcs, eras and region events share one JSON shape: a trigger, conditions, a weight, a cooldown, a card and effects. Conditions use a fixed library of named predicates written in TypeScript (`spansWithUser.apps`, `wasCaptainUnderUser`, `doctrineShare`, `seasonsSince`), not free expressions. Writers combine predicates; engineers add new ones. That keeps rules fast, safe and testable.

```json
{
  "id": "echo.the_pupil",
  "kind": "echo",
  "when": { "event": "fixture_scheduled" },
  "if": [
    { "q": "opponentCoach.spansWithUser.apps", "gte": 50 },
    { "q": "opponentCoach.wasCaptainUnderUser", "eq": true }
  ],
  "weight": 8,
  "cooldownSeasons": 3,
  "card": {
    "panel": "derby_tunnel",
    "title": "The pupil",
    "text": "{OPP_COACH_NICK} learned it all from you. El Grillo is calling it {FIXTURE_NAME}."
  },
  "effects": { "fanMood": 2, "stopAllowance": 1 },
  "plants": "pupil_result"
}
```

### The story director

Each week the director gathers candidate cards (events, Echoes, arc beats), scores them by weight, novelty and recency, and picks one La Semana card and at most one inbox story card, following the mechanics doc's pacing rules. Ties break on the story random stream, so the choice is deterministic. Text comes from authored templates with tokens and variant lists; the montage's token system already works this way.

### Saves

The save splits into a World and a Career, stored as chunks: `world/meta`, `world/people/{bucket}`, `world/chronicle/{season}`, `career/{id}`. Each chunk stays under 200 kB, inside the runtime database's 256 kB document limit, and cloud sync uploads only changed chunks at season end, as the GDD plans.

| Part | Estimate after 30 seasons |
|---|---|
| Chronicle (~900 events a season at ~70 bytes) | about 1.9 MB |
| Active people (1,500 at ~1 kB) | about 1.5 MB |
| Retired summaries (~6,000 at ~200 bytes) | about 1.2 MB |
| Clubs, doctrine, arcs, career | under 0.3 MB |
| **Total** | **about 5 MB raw, under 2 MB compressed** |

That's well inside the GDD's 20 MB ceiling, leaving room for Generations worlds.

### Code layout

- `sim/` the match and season engine, pure functions over state and a random stream.
- `world/` entities, world generation from canon plus seed, persistence.
- `chronicle/` the log, indexes and the predicate library.
- `story/` the rule engine, director, afterlives, arcs, doctrine and eras.
- `content/{region}/` region packs as JSON, checked by `kit-lint`.
- `social/` seeds, ghost export and import, postcards, leaderboards.
- `ui/` screens.

### Moving Neal's prototype onto this

The prototype is the only code we have and it plays well, so the plan is to migrate it, not restart.

1. Load the 60 canon clubs and 90 heroes from the Lore Bible's JSON instead of `genClubNames`.
2. Replace the clock seed with a stored world seed and the labelled streams from System 4.
3. Keep every club and player alive across seasons; released players go to a free-agent pool, retired ones to summary records.
4. Append Chronicle events in `completeWeek`, `completeSigning`, `release`, `seasonEnd` and `nextSeason`.
5. Move the save from one localStorage blob and one database document to chunked IndexedDB plus per-chunk sync.
6. Swap face avatars for kit silhouettes, and align attributes with the Lore Bible's six face stats and the GDD's six coach stats (the prototype uses five and four).

Choices, the sim and ghosts write events into the Chronicle; the rule engine reads it, logs what fires back into it, and hands candidates to the director, which decides what the player sees each week.

## Roadmap

The foundation goes first, because it's cheap now and a painful migration later: every month the prototype grows on a forgetful world adds code that has to be rewritten. The visible systems then arrive in the GDD's phases, each behind a go/no-go gate.

| Phase | What ships | Gate to move on |
|---|---|---|
| 0. Foundation | Persistent world, the Chronicle, labelled random streams, chunked World and Career saves, the rule engine with its first predicates, a kit-lint skeleton, the four fiction fixes, kit silhouettes instead of faces | Determinism replay test passes; a 30-season soak test stays under 5 MB |
| 1. MVP (with the GDD's MVP) | Hooks and 2 extra heroes for the 6 El Polvo anchors; The Scout in the Stand and The First Floodlights; about 12 Echo rules; 4 afterlives (coach, pundit, sponsor business, came home); folk memory and stand names; doctrine driving board style-fit, with the map tint; 3 arcs (Fallen Giant, The Last Amateur, Rising Village) | The GDD's beta targets, plus: 80% of players see an Echo in their first 3 seasons |
| 2. The living world | La Ladera anchors, Survival Sunday and the Horizonte Azul arc; the other arcs; all afterlives; the coaching tree; eras; the Almanac; challenge, campus and Weekly Peninsula seeds | Day-30 retention at or above the GDD's 8%; moat share cards counted separately |
| 3. Social and legacy | Ghosts and postcards; Generations; the Region Kit applied to the other launch regions | Postcards bring players back; second careers start in an existing world |

### Moat metrics to add to the GDD's table

| Metric | Why it matters |
|---|---|
| Seasons per career (median) | The Archive and the Argument only pay off on long careers |
| Echoes fired per season | Too few and the world feels forgetful; too many and nothing feels special |
| Share cards per 100 weekly players from moat systems | Shows which systems produce stories people retell |
| New careers started in an existing world | The direct measure of Generations lock-in |
| Sessions started from a postcard | The direct measure of the ghost network effect |

## Open questions

The earlier docs' open questions still stand. These are the ones this run adds or sharpens, with a suggested call where there's an obvious one.

- [ ] **Start rule.** Suggested call: every career starts in the bottom tier (the Lore Bible's rule). The Middle, the Archive and the Argument all pay off most over the full climb.
- [ ] **Launch regions.** The GDD lists six regions; the prototype ships Iberia, Italy and Scandinavia. Which list does the Region Kit target?
- [ ] **Save slots.** Confirm the MVP keeps one slot but splits World and Career inside it, so Generations needs no migration.
- [ ] **Attribute set.** Lore Bible: six face stats. GDD: six attributes. Prototype: five attributes and four coach stats. Pick one before the Chronicle stores ratings.
- [ ] **Doctrine numbers.** Are the starting shares and season weights in System 2 the right first guess, and who owns tuning them in playtest?
- [ ] **Afterlife cap.** Is 3 visible afterlives per season too many, or too few, for a 30-season world?
- [ ] **Ghost placement.** Can a friend's ghost start in the player's own league in season one, or only from season two?
- [ ] **Fiction fixes.** Who signs off the four club changes, and does the pointer rule replace the open crest legal sign-off?
- [ ] **Writing load.** Who writes the 24 anchor heroes, about 40 Echo and afterlife templates, and 7 arcs for phases 1 and 2?
- [ ] **Currency.** £ or € for Iberia, still open from the Iberian doc.
