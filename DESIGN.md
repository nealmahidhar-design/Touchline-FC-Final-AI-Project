# Touchline — Design System & World Bible · v3.1

> **Start with [`docs/PLAN.md`](docs/PLAN.md) and [`AGENTS.md`](AGENTS.md).** PLAN.md holds the current plan and open decisions and wins where this file disagrees. Since Oct 27 the game is a Vite project: the engine is `src/sim/engine.js`, the screens `src/ui/app.js`, the styles `src/styles.css`. Older references to `touchline.html` below mean those files.

> **What this file is.** This is the single source of truth for how Touchline looks, feels and plays: brand, color, density, type, components, motion, the shot system, scouting, the calendar, screens and accessibility. **World data does not live here.** Every nation, tier, club, kit, starter hometown, calendar and name pool is in [`data/nations.json`](data/nations.json). This file describes the rules, the JSON holds the values, and if they disagree the JSON wins.
>
> **v3 → v3.1 changes (from the design review)**
> 1. **Touchline is the brand, not a club.** The player picks a real **hometown** in the bottom tier from three hand-built starters per nation.
> 2. **Color belongs to your club.** Each club has a full palette (primary, secondary, "good" green, and three threat colors). Nation colors are used only for nation-level UI. The Touchline brand color appears only before a career starts.
> 3. **Main buttons and states use several colors.** Every PERFECT is shown in the palette's "good" green.
> 4. **The opposing team's best players get fixed threat colors.**
> 5. **Flashes are much lighter.** No full-screen flashes and no invert frames.
> 6. **The shot tutorial is swipe only.** The timing ring is now an optional web setting, and a tap skips any shot sequence.
> 7. **New: scouting with three functions** (youth, opposition, senior) plus a time-allocation bar. Opponent reports appear before every match, and you can set **countermeasures**.
> 8. **New: a FIFA-style season calendar** following each nation's real football schedule.
> 9. **League sizes:** 16 clubs per tier in Norway and Korea, 20 in Colombia. Towns with confusable names were removed and replaced, and every club has a unique 3-letter code.
> 10. **New: currency choice** (€ / £ / $) before nation select.
> 11. **New sections:** solid neutral tokens, SVG for all circles, breakpoints and screen layouts, and accessibility rules.

---

## 1 · Brand core

**Name:** Touchline (a brand, never a club name in-game)
**Promise:** *Build the squad. Win the window. Earn every season.*
**Look in one line:** a Swiss athletic poster printed on a coach's tactics board.
**References:** Nike Run Club (type and confidence) × Hudl / Bloomberg terminal (density and precision).

### Pillars

| # | Pillar | Design consequence |
|---|---|---|
| 1 | **The window is the game** | Transfer, scouting and contract screens get the richest data tables. Every number a manager needs is visible without a tap. |
| 2 | **Three-minute matchdays** | Prep, play and react fit on a bus ride. Every animation can be skipped with a tap. |
| 3 | **No shortcuts, ever** | No coins, no loot boxes, no sim-to-trophy. Locked milestones are shown honestly. |
| 4 | **Every shot is a moment** | A chance is the payoff of a whole week of management. It gets the most sensory feedback in the game (§8). |
| 5 | **Know your opponent** *(new)* | Scouting turns into a visible edge before kickoff (§9). Intel is shown with its confidence level, never as certainty. |

### Voice

Short, declarative, a touch dry. It sounds like a kit-man's notebook, not a hype video.
✅ "Off the post. Aimed 9 cm inside." ✅ "Board wants top six." ✅ "They go wide. 72% sure." ❌ "OMG what a shot!!" ❌ "Unlock epic rewards!"

### Anti-slop rules (hard bans)

- No pixel art, no retro 8-/16-bit styling, no chunky pixel fonts. **Remove `Press Start 2P` and `VT323` from `touchline.html`.**
- No `linear-gradient` / `radial-gradient` / `repeating-*-gradient` anywhere, no blurred `box-shadow`, no `border-radius`, no glassmorphism, no pill buttons.
- No stock "AI dashboard" look: no rounded tiles, soft shadows or pastel icons.

### The coach's view (v4: this overrides older screen notes)

Touchline is played from the coach's chair. Every screen answers one question: **what does the coach decide here?** Anything that doesn't feed a decision is cut. Transfer-fee negotiation is the heart of the game, and everything else feeds it: scouting sets what you know a player is worth, the calendar sets the deadline, and the budget sets the limit.

**Four tabs:**

| Tab | What the coach does there |
|---|---|
| **Desk** (home) | *Your calls*: every decision waiting on you, most pressing first, each with its stakes, deadline and one button. Live negotiations and bids for your players come first. Beside it: the next match (opponent, scout report, mode, kick off) and four club numbers (league, budget, wage room, window). |
| **Transfers** | *Talks* (buying and selling), *Shortlist* (one-tap ☆ on every player row), *Scouting* (your scouts, the brief, reports; time split, training and hiring folded away), *Youth* (youth reports and your under-20s), *Find players*, *History* (every deal, rated). |
| **Squad** | Three sub-tabs. *Team sheet*: formation, pitch and bench. *Players*: grouped by position, with faces, fitness and a one-tap **Start / Bench**. *Tactics & training*: tactics, training and the matchup with the next opponent. |
| **Club** | *Money & contracts*, *Calendar*, *Career & table* (board, coach skills, league table, history). |

**The negotiation table** (buying and selling share one layout):
- **Header:** player, who you're dealing with, their patience (pips), and the window or expiry.
- **The numbers:** a number line with their ask, your offer and your scout's value range, plus your budget when it's in play. A key-value list beside it: they want, your scout says, your budget, other clubs.
- **The talks:** a log of every offer and counter. Below it sit the offer stepper, the deal structure (10% sell-on, goal bonus, include a player) and the actions: **Walk away · Pay their price · Offer X**. An "Ask his agent" link reveals roughly what gets it done, once per deal.
- **Rules:**
  - Each club has a hidden floor.
  - An offer below 72% of the floor is an insult: it costs a turn and they hold their price.
  - A closer offer brings a counter that comes down toward you, never below the floor, and never up.
  - Three misses end talks for the window.
  - Paying their price always agrees the fee.
  - Some players have a rival club in for them. Each week the price rises about 4%, and there's a 12% chance the rival signs him first.
- **What scouting buys you:** the value range narrows as your best scout improves (±21% at 1★ down to ±6%), and you can read their live reaction to an offer only once he's scouted.
- **After the fee:** contract talks with the agent on the same table, about wages and length, with his patience.

**Deal ratings:** every signing, sale and renewal is graded A–F when it completes. The summary shows the grade and the reasons, and History keeps them.
- **Signings:** 60% fee against his value, 40% wages against the going rate, plus up to +0.2 for room to grow (full credit at 21 or under).
- **Sales:** the fee against his value. You lose 0.1 if he was in your XI, and the profit or loss on what you paid is noted.
- **Renewals:** wages against the going rate. Three-plus years for a player 31 or older costs 0.15. Tying down a rising player 23 or under gains 0.1.
- **Grade bands:** A ≥ 0.8, B ≥ 0.6, C ≥ 0.4, D ≥ 0.2, F below that.

**Prize money:** at season end your league finish pays out of that tier's budget.
- **League position:** champions get 80%, 2nd 50%, 3rd 40%, then sliding down to 3% at the bottom.
- **Bonuses:** promotion adds 40%, and each tournament won (Colombia, Mexico) adds 30%.
- **Where it goes:** it's added to next season's transfer budget if you stay. If you leave or are sacked, it stays with the club. The season-end screen shows the breakdown.

**Scout fund:** you can move 10% of the transfer budget into the scout fund, and take back what you moved in. The club's own scouting grant stays in the fund.

**Growth:** every player below his potential improves a little each week, faster when he plays.
- **By age:** full rate at 21 and under, 75% at 22–24, 40% at 25–27, 15% at 28–30, and nothing at 31+. Ageing decline still happens at season end.
- **Modifiers:** training focus, the coach's youth skill and personality (Professional, Dreamer) still count. Pre-season and break weeks count as training weeks.
- **Where you see it:** a ▲ in the Players list, a "Recent growth" line on the profile, a Development line after matches, and "Improved: …" in the week summary.

**Season stats and charts** (dataviz method: thin marks, one axis, a hover tooltip on every mark, a table view beside the season charts, identity never by colour alone):
- **Colours:** us/for is blue `#4C8DF0`, them/against is orange `#D47A2E`. Both pass the CVD and contrast checks on the dark surface (ΔE 27). Single-series charts use ink.
- **Club → Season:** stat tiles (position, played, W·D·L, goals, points), a form strip, a league-position line with the promotion and drop zones, goals per match (scored v conceded), and a player stats table (apps, goals, clean sheets, MOTM, average rating bar, last-10 sparkline).
- **Player profile:** the season stat line, a match-rating trend, and an attribute radar against the squad average at his position.
- **Players list:** average rating with a last-5 sparkline.
- **Desk:** form plus a compact league-position chart.

**Visual rules for v4:**
- One accent: the club primary, used only for the main action, your team and the selected tab.
- Panels are flat with 1px seams. No coloured stripes, no colour per section, no hard shadows.
- Headings are sentence case in Archivo. Numbers are in mono.
- No cartoon faces in lists, and no rarity tags or confetti on deals.
- Achievements are recorded quietly in Career, with no pop-ups. The guided tour is off until it's rewritten for this layout.

---

## 2 · Color system

Color comes in **three layers**, and each layer has exactly one job:

| Layer | Where it shows | Source |
|---|---|---|
| **Brand** | title, currency, nation and hometown screens, app icon, store art | `brand` in JSON: Touchline Volt `#D4FF3D` + white |
| **Nation** | nation-level UI only: nation picker, league headers, tier marks, flags | `nations.<id>.nationColor`: Fjord `#3D8BFF`, Oro `#FFCD00`, Taegeuk `#FF2A3D` |
| **Club palette** | **everything in your career**: buttons, selection, your team on the pitch, the shot screen | your club's palette (§2.3); it changes if you take a job at another club |

### 2.1 Neutrals (all solid hex, no transparency)

| Token | Hex | Use |
|---|---|---|
| `--bg` | `#111215` | page background |
| `--surface` | `#1A1C20` | panels |
| `--surface-2` | `#23262C` | hover, raised rows, input fields |
| `--seam` | `#2B2E34` | 1px panel seams and table hairlines |
| `--ink` | `#FFFFFF` | primary text, strong lines |
| `--ink-2` | `#A6ABB4` | secondary text (7.5:1 on `--surface`) |
| `--ink-3` | `#6C717B` | disabled text, quiet lines (3.4:1; never for body copy) |

v3's semi-transparent `--ink-2/3` and `--seam` are gone. Solid values render identically on every surface and match the "100% solid hex" rule. **v3.1 ships dark only.** Light mode is deferred (§16), because several club palettes fail contrast on cream and each would need its own light variant.

### 2.2 The Touchline brand

Volt `#D4FF3D` on slate, with black text on Volt. It is used for everything **before** a career exists: title, currency, nation and hometown selection, settings when no save is loaded, the app icon and marketing. Once you sign at a club, the brand color does not appear inside the career again.

### 2.3 Club palettes: color belongs to the town

Every club has a palette. **Your** club's palette drives the whole career UI.

| Role | Token | Used for |
|---|---|---|
| **Primary** | `--primary` / `--on-primary` / `--primary-press` | main buttons, selection, your team on the pitch, quality ladder (§2.6), the shot-screen background |
| **Secondary** | `--secondary` / `--on-secondary` | the hard offset shadow on main buttons, secondary buttons, active tabs, Moment wipes, second kit color |
| **Good** | `--good` / `--on-good` | **every PERFECT**, wins, "on track", positive deltas: the outcome ladder (§2.6) |
| **Threats ×3** | `--threat-1/2/3` | the opponent's best players only (§2.5) |
| Negative | no hue: **INV** (ink fill, bg text) plus `!` or `×` | losses, red cards, deadline under 24h, injuries |

**Rules**

1. **Text on a color is always that color's `on-` token** (black or white, whichever has the higher contrast). Colored text on `--bg` is allowed only at 18px bold or above, or for mono numerals.
2. **Coverage at rest:** primary + secondary together cover at most 25% of the screen. The exceptions are the **shot screen** (full-bleed primary, §8) and Moments (a 300ms wipe).
3. **Keyline rule:** any colored mark that sits on another colored field gets a 2px keyline in that field's `on-` color. Examples are a good-green PERFECT tag on a yellow shot screen, or a threat ring on a primary-colored pitch. This keeps adjacent colors readable regardless of how they contrast with each other.
4. **Good is always green-family.** The nation defaults are Aurora `#43EE96` (Norway), Esmeralda `#2BE38B` (Colombia) and Jade `#3DDC97` (Korea). A palette may swap in a different green when its secondary is already green-blue (Røros uses lime "Fjellgras").

### 2.4 The nine starter palettes (fully developed)

These are the hometowns a new career can start in (§11.3). Their values live in JSON under each club's `starter.palette`. All contrast checks were computed by the generator; the minimums are 3:1 for color against the background and 4.5:1 for text on color.

| Nation | Hometown | Palette | Primary | Secondary | Good | Threats 1 · 2 · 3 |
|---|---|---|---|---|---|---|
| 🇳🇴 | **Svolvær** | Rorbu | `#E8412C` Rorbu Red | `#1FA3C7` Vestfjord | `#43EE96` Aurora | violet · lemon · magenta |
| 🇳🇴 | **Hammerfest** | Polar | `#8FDBFF` Polar Ice | `#3F5BFF` Polar Night (white text) | `#43EE96` Aurora | magenta · orange · violet |
| 🇳🇴 | **Røros** | Kobber | `#E8834A` Copper | `#3CC2A8` Verdigris | `#A6F04A` Fjellgras | blue · magenta · cyan |
| 🇨🇴 | **Mompox** | Filigrana | `#F2C230` Filigree Gold | `#24A8B4` Río Magdalena | `#2BE38B` Esmeralda | magenta · violet · cyan |
| 🇨🇴 | **Leticia** | Boto | `#FF7FB2` Boto Pink | `#F2A33A` Amazon Dusk | `#2BE38B` Esmeralda | blue · cyan · lemon |
| 🇨🇴 | **Guatapé** | Zócalo | `#3D7BFF` Zócalo Cobalt | `#FF5A4A` Zócalo Coral | `#2BE38B` Esmeralda | lemon · cyan · violet |
| 🇰🇷 | **Ulleung** | Jibeodeung | `#FFE14D` Squid Lamp | `#3D6BFF` Night Sea | `#3DDC97` Jade | magenta · orange · violet |
| 🇰🇷 | **Wando** | Jeonbok | `#B58CFF` Nacre | `#4C8DFF` Wando Blue | `#3DDC97` Jade | orange · magenta · lemon |
| 🇰🇷 | **Uljin** | Daege | `#FF6A3D` Snow Crab | `#2F7BFF` East Sea | `#3DDC97` Jade | lemon · magenta · cyan |

Each starter also has a home ground, a ground trait with a real gameplay effect, a rival, a board personality and a one-line story (§11.3).

### 2.5 Threat colors: the opponent's best players

The opponent's **top three threats** each get a fixed color for the whole match: in the pre-match report, on the tactics board, in the live match and on the chance screen.

- **Pool:** magenta `#FF3EA5`, cyan `#19D3FF`, violet `#A98BFF`, orange `#FF8A1F`, lemon `#F2EA3B`, blue `#5C7CFF`.
- **Selection:** each palette takes the three pool colors farthest (in OKLab) from its own primary, secondary and good colors, and from each other. The choice is precomputed per club and stored as `palette.threats`. **Threat 1 is always the same color for a given club**, so players learn "magenta = their star" within a career.
- **Rendering:** opponent tokens are ink-outlined circles. A threat is a **4px colored ring with a 2px keyline**, plus a mono rank badge (`1`, `2`, `3`), so the meaning never relies on hue alone.
- **Who counts as a threat:** the three highest-danger players by OVR × form × position weight. How many are *revealed* depends on scouting quality (§9.3); unrevealed threats show as ordinary tokens.

### 2.6 State encoding: two ladders plus negative

| Step | Quality ladder (primary): rarity, grades, elite | Outcome ladder (good): PERFECT, wins, on track |
|---|---|---|
| 0 | 1px `--ink-3` outline | — |
| 1 | 2px `--ink` outline | 2px `--good` outline (GOOD) |
| 2 | 2px `--primary` outline | solid `--good` fill (PERFECT, W, on track) |
| 3 | solid `--primary` fill | `--good` fill + `3px 3px 0 var(--ink)` (PERFECT goal, promotion, trophy) |
| 4 | `--primary` fill + `3px 3px 0 var(--ink)` | — |
| **Negative** | **INV**: `--ink` fill, `--bg` text, plus `×` or `!` | ← same |

Glyphs always accompany fill: ▲ ▼ ● × ! ★.

| Domain | Mapping |
|---|---|
| Player rarity | Common Q0 · Rare Q1 · Epic Q2 · Legendary Q3 · Icon Q4 |
| Shot grade | none: nothing · POOR: INV `×` · GOOD: O1 · **PERFECT: O2** · PERFECT goal: O3 |
| Form strip | W: O2 · D: Q1 · L: INV |
| Board confidence | <40%: INV · 40–59%: Q1 · 60–79%: O1 · 80%+: O2 |
| Scout grade | unknown Q0 · C Q1 · B Q2 · A Q3 · A+ Q4 |
| Intel confidence | <50%: Q0 · 50–74%: Q1 · 75–89%: Q2 · 90%+: Q3 |
| Deadlines | >7d: none · 3–7d: Q1 · <24h: INV |

**Buttons are not on a ladder.** A main button is a primary fill with a **secondary** hard offset (§6), so it never reads as "legendary."

### 2.7 Generated palettes (every non-starter club)

The other 199 clubs' palettes are generated at load from their kit, so they don't have to be hand-authored:

1. **Primary** is the most saturated non-neutral kit color, adjusted in OKLCH lightness until it reaches at least 4.5:1 against `--bg` and at least 4.5:1 with its `on-` text. If both kit colors are neutral, use the nation color.
2. **Secondary** is the other kit color, adjusted to at least 3:1 against `--bg`. If it's neutral, use the nation color, and if that is too close to primary (ΔE < 0.1), use `--ink`.
3. **Good** is the nation default. If ΔE to primary or secondary is below 0.1, use the next of mint `#3BE8C8` or lime `#A6F04A`.
4. **Threats** use the greedy OKLab pick from §2.5.

These palettes matter when you **move clubs** (job offers, §10). Opponents only ever show their crest and kit, never their palette in your UI chrome.

### 2.8 Crests and kits

Crests and kit swatches are **content, not chrome**. They may use their kit colors inside a crest box (16–64px, square) or kit swatch only. Kits are pre-generated in JSON from each nation's `kitPool` with three rules:

- the two kit colors must have at least 2.5:1 contrast with each other;
- no two clubs in the same tier share a kit pair;
- a town's **reserved colorways** (the signature colors of its famous real clubs) are banned from both kit slots.

### 2.9 Tier marks

Tiers have no colors. A tier is shown as four square bars filled from the left in the **nation color**, plus the local tier name: `▮▯▯▯ JINHEUK`. This is nation-level UI, so it uses the nation layer.

---

## 3 · Density: the "no dead space" rules

| Token | Value | Use |
|---|---|---|
| `--u` | 4px | base unit |
| `--pad` | 12px (xs–sm) / 16px (md+) | max internal panel padding |
| `--gap` | **1px `--seam`** | between tiled panels |
| `--gap-loose` | 8px | only between unrelated groups |
| `--row` | 40px (xs–sm) / 32px (md+) | table row height |
| `--page` | 0 | edge to edge; the safe area is the only margin |

1. **Tile, don't float.** Panels butt up against each other on 1px seams. No card floats in empty space.
2. **Every panel earns its place.** Empty states show mono dashes inside the real table structure plus one line of instruction.
3. **Information budget above the fold:** at least 5 data modules on xs and at least 8 on lg+.
4. **Heroes are bands** (72–120px) holding data, never a stage with a slogan.
5. **Flush-left Swiss grid** (§12.1). Text flush left, numbers flush right in mono.
6. **Prose is capped at 72ch** and is rare.
7. **Whitespace budget:** at most 20% unused background per screen.
8. **Dense, not busy.** Density means data, not decoration. Every element must map to a feature in this doc.
   - **No emoji.** Icons are the SVG set. The only glyphs are status marks that sit next to text: ✓ ✕ ★ ✚ and plain arrows.
   - **No flavour copy:** no page taglines, no speech-bubble avatars, no radio-commentator voice. A one-line note (`.line-note`) only when it tells the player something they need, such as "Paco is away scouting. Back in 2 weeks."
   - **No screen repeats the nav:** the hub shows the next match and the to-do list, nothing that duplicates the tab bar.
   - **Removed in the v3.1 cleanup:** the Matchday programme banner, the hub's "This week" grid, the match lower-third ribbon, the duplicate Match stats panel (the live stats strip replaces it), and emoji on to-dos, stop cards, the commentary feed, status chips and buttons.

---

## 4 · Typography

| Role | Family / settings | Size lg / xs | Notes |
|---|---|---|---|
| Display: scorelines, Moments | **Archivo** `wdth 125`, `wght 900`, caps | 96 / 64 | brand band and Moments |
| Display: UI headings, labels on pitch, stamps | **Archivo** `wdth 75` (condensed), `wght 900`, caps | per component | takes Anton's place, so existing layouts keep their widths |
| Title: screen names | Archivo `wdth 112`, `wght 800`, caps, `.02em` | 32 / 24 | |
| Heading: panel titles | Archivo `wdth 100`, `wght 800`, caps, `.12em` | 14 / 13 | |
| Body | Archivo `wdth 100`, `wght 500` | 15 / 15 | |
| **Data: every number** | **JetBrains Mono** → `'Courier New', monospace`; `tabular-nums slashed-zero` | 14 / 14 | |
| Korean | **Black Han Sans** (display), **IBM Plex Sans KR** (body) | match role | fallbacks after Archivo |

```css
--font-sans: 'Archivo', 'IBM Plex Sans KR', system-ui, sans-serif;
--font-display: 'Archivo', 'Black Han Sans', Impact, sans-serif;
--font-mono: 'JetBrains Mono', 'Courier New', monospace;
```

Load: `Archivo:wdth,wght@62..125,100..900`, `JetBrains+Mono:wght@500;700;800`, `Black+Han+Sans`, `IBM+Plex+Sans+KR:wght@500;700`. **Delete Anton, Press Start 2P and VT323.**

**The mono rule is absolute:** OVR, POT, age, money, minutes, xG, points, goal difference, clocks, confidence % and shot readouts. Counters tick in place without shifting columns. Test strings on every new component: `Ålesund`, `Bodø`, `Ørsta`, `Zipaquirá`, `Itagüí`, `Puerto Carreño`, `Ráquira`, `진흙`.

---

## 5 · Logo & crests

**Mark:** the **T is the touchline and the ball sits on it**. It is redrawn with `rx="0"` on every rectangle.

- **Lockups:** horizontal (mark plus `TOUCHLINE` in Archivo 125/900), stacked, and app icon (black mark on Volt). **The "FC" is dropped:** Touchline is a brand, not a club.
- **Color:** Volt or ink only. The mark never takes a club or nation color.
- **Clear space:** one ball-diameter. Minimum size 20px for the mark, 96px for the lockup.

**Crests:** square box, `shape` from `shield · roundel · plate · diamond · medallion` (in JSON), kit pair, and a **hook glyph** (one flat vector icon of the town's hook: Svolvær cod, Leticia dolphin, Ulleung squid lamp). Town name in caps beneath. No real club crests or colors.

---

## 6 · Components

All components: `border-radius: 0`. `box-shadow` only as a **hard offset** (`Npx Npx 0 color`). No gradients.

### Buttons: several colors, one hierarchy

| Variant | Rest | Hover | Pressed |
|---|---|---|---|
| **Main** (one per view) | `--primary` fill, `--on-primary` text, 2px `--ink` border, **`4px 4px 0 var(--secondary)`** | offset → `5px 5px 0` | `translate(4px,4px)`, offset `0` |
| **Secondary** | `--secondary` fill, `--on-secondary` text, 2px `--ink` border | `--surface-2` keyline inset | `translate(2px,2px)` |
| **Confirm** (accept offer, sign, save lineup) | `--good` fill, `--on-good` text, 2px `--ink` border | | `translate(2px,2px)` |
| **Tertiary** | transparent, 2px `--ink` border, ink text | `--surface-2` fill | `translate(2px,2px)` |
| **Danger** | INV + `!` glyph | | |

Height is 44px on xs–sm and 40px on md+. Labels are Archivo 800 caps at `.06em`. Keyboard hints sit inside the button in mono: `KICK OFF ⏎`.

### Tags

Square, 22px, mono caps, 1px border. Positions use Q1. The active filter is Q3. `LOAN` / `FREE` / `U23` / `ACADEMY` use Q0–Q1. Intel tags (`GOES WIDE 72%`) use the intel confidence ladder.

### Tables

1px `--seam` hairlines. Header in label caps at `--ink-2`. Mono numbers, right-aligned. The selected row gets a 4px `--primary` left bar plus a Q2 outline. Sortable, with ▲/▼ in `--primary`, and a sticky header. Names truncate with an ellipsis per §11.6. Codes never truncate.

### Stat bars

Ten 1px-gapped square cells: filled cells in `--ink`, potential cells as `--primary` outlines, value in mono. `PWR ■■■■■■■■□□ 82 POT ▲ 89`

### Allocation bar *(new; shared by money and scouting)*

One horizontal bar split into segments by draggable square handles. Each segment shows its label and mono % or amount, and the segments always sum to 100%.

- **Money:** transfers | wages (the existing slider at ~line 2280 becomes this component).
- **Scouting:** youth | opposition | senior (§9.2).

Segment fills use primary, secondary and `--surface-2` with ink text, in that order. Handles are 24×40 hit areas. Keyboard: Tab to a handle, then ←/→ to move it 5%, or Shift+arrow for 1%. Readout example: `YOUTH 30% · OPPOSITION 50% · SENIOR 20%`.

### Scoreboard band

A full-bleed ink band. Club **codes** in Archivo 125/900, score in mono 800, minute in a mono tag with a live `●` in `--good`. Your code is underlined 4px in `--primary`. The opponent gets an 8px strip of their kit color at the far edge, their only color in your chrome.

### Tactics pitch (SVG)

A `--surface` field with 1px `--ink-3` lines and no green. Your players are `--primary` filled circles with mono numbers in `--on-primary`. Opponents are `--ink` outlined circles. Threats get colored rings (§2.5), and the ball is solid ink.

### Circles: SVG, not CSS. Decision and reasoning

**Every circle in the product is an SVG `<circle>`:** ball, player tokens, threat rings, the optional timing ring and the live dot. The global `*{border-radius:0 !important}` stays with **no exceptions**.

1. **The rule stays absolute.** CSS circles need `border-radius:50%`, which means carving an exception into the one rule we most want enforced by lint. With SVG circles, "`border-radius` anywhere = bug" stays a one-line grep.
2. **The pitch is a coordinate system.** Tokens, lines, the ball path and the net all live in one `viewBox` measured in pitch units. Everything scales together at any breakpoint and pixel density, with no px math per breakpoint.
3. **The animation code is already SVG.** `fireShot` moves `#ball`, `#kp` and `#ballp`, and `rippleNet` bends `#net polyline`. HTML circles would mean two rendering systems on one screen.
4. **Crisp at every size.** SVG strokes stay razor sharp at 0.5× and 3×, whereas CSS borders on scaled elements render at fractional pixels.
5. **Accessibility is easy.** `<g role="button" tabindex="0" aria-label="Okonjo-Brandt, threat 1">` around a circle gives focus and screen-reader names (§13).
6. **Performance is not a factor.** A pitch has at most 23 circles. SVG handles thousands.

`clip-path: circle()` is rejected for the same reason as `border-radius`: it's a hidden exception.

### Power strip

Twenty square cells. It's live while charging (charge controls) or shown right after a swipe, so the player sees where their power landed. The **perfect band** is marked by a `--good` tick above cells 11–13 (§8.3).

---

## 7 · Motion & feedback

Every effect is built from **solid fills, transforms and timing**: no blur, no glow, no gradients.

**v3.1 lightens the flashes:**

- **No full-screen flashes.** No invert frames. No color strobes anywhere.
- At most **one flash per event**, at most **100ms**, covering no more than **25% of the viewport or 340×256 CSS px, whichever is smaller** (WCAG's small-area threshold), and **never more than 3 flashes in any one second** (WCAG 2.3.1).
- **Never flash red.** If the palette's primary is red-family (Svolvær, Uljin), the flash uses `--good` or `--ink`.

| Primitive | Implementation | Use |
|---|---|---|
| **Hit-stop** | freeze all animation for N ms | ball contact, big save |
| **Pulse** *(replaces flash frames)* | the goal frame or label stroke goes from 2px to 6px in `--good`, then back, over 160ms | PERFECT, goal |
| **Punch** | `scale(1→1.12→1)`, 140ms overshoot | label slam, score change |
| **Shake** | `translate` up to **4px** max, 4 keyframes | post, worldie |
| **Ticker** | mono numbers count in place | xG, money, points |
| **Wipe** | a solid `--secondary` block slides across in 300ms (motion, not a flash) | Moments, worldie |
| **Confetti** | 0-radius squares in primary, secondary and good | wins, signings, worldies |

Easing: `cubic-bezier(.2,.9,.1,1)` for entrances and `cubic-bezier(.6,0,.8,.2)` for exits.

**Tap to skip:** any tap, click, `Space` or `Esc` during a sequence (shot, Moment, celebration, confetti) jumps to its end state. The setting **Quick chances** skips shot sequences automatically and shows the compact shot card.

**Reduced motion** (OS setting or in-game toggle): no shake, pulse, wipe or confetti. Hit-stop, the ticker and all *information* remain.

**Sound and vibration:** deferred (§16). The hooks are named in §8.7, but nothing is specified yet.

---

## 8 · Shot system: EA SPORTS FC dopamine, flat-vector delivery

### 8.1 The triggers we borrow

| FC / FIFA mechanic | Trigger | Our version |
|---|---|---|
| Power bar | anticipation and agency | power strip with a **perfect band** |
| Timed finishing (FIFA 19+) | mastery signal | **power-band grade** on every shot; the timing ring is optional (web) |
| Finesse / chip / power shots | expression | shot types (8.5) |
| Net ripple, crowd, commentary | sensory payoff | vector net ripple, pulse, label punch; sound later |
| Off the post | near-miss "one more go" | `AIM 9 CM FROM POST`, measured from the real aim |
| Celebration choice | self-expression | pick 1 of 3 in 2s (skippable) |
| Replay of a screamer | savoring | worldie tactics replay |
| Post-match ratings | progress made visible | shot card, finishing profile |

### 8.2 Inputs: the mechanic is replaceable, the resolver is not

Every mechanic is an **adapter** that outputs the same `ShotInput`:

```js
{ gx, gh,     // aim: -1..1 across the goal, 0..1 up to the bar (|gx|>1 or gh>1 = off frame)
  power,      // 0..1.3
  curve,      // -0.35..0.35
  type,       // 'normal' | 'finesse' | 'chip' | 'power'
  grade }     // 'perfect' | 'good' | 'poor' | null
```

| Scheme | Platforms | How it fills `ShotInput` | Default? |
|---|---|---|---|
| **Swipe** | all (finger on touch, mouse drag on web) | direction → `gx/gh`, speed → `power`, bow → `curve`; `grade` from the power band (8.3). **Swipe only:** no tap-to-aim, no quick-shot buttons | **Yes, and it's the only scheme in the tutorial** |
| Charge | web, keyboard + mouse | mouse aims a square reticle; hold `Space` to charge, release to shoot; `Shift` finesse, `C` chip, `F` power | settings |
| Timed finishing | web, Charge scheme only | adds a ring after release; a second `Space` press sets `grade` instead of the power band | settings, **off by default** |

The timing ring is **never required** and never appears on touch. A second tap after a swipe is awkward, so mobile grades come from the swipe alone.

**The swipe is one fluid motion.** The ball leaves the moment the finger lifts, at the swipe's speed: power is weighted toward the speed at release, and flight time shortens as power rises. The trail is smoothed from every pointer sample and fades after release. A bowed swipe is a finesse shot and a short flick (under 55 units) is a chip. There is no hold-then-swipe gesture, because a pause breaks the motion. **Power shots exist only on the Charge scheme.**

**Tutorial (first match, three scripted chances, swipe only):**

1. **Aim:** swipe toward a highlighted corner.
2. **Power:** the strip appears after the shot. Land in the green band.
3. **Curl:** bow the swipe around a defender.

There is no ring and no second tap. Each step can be skipped, and the tutorial can be replayed from settings.

### 8.3 The power strip and the grade

`inp.power = cells × 0.065` (20 cells). It works the same for swipe (power from speed) and charge (power from hold time, 900ms empty to full, ease-in).

| Cells | `power` | Zone | Strip | Grade (swipe and charge) |
|---|---|---|---|---|
| 1–5 | 0.07–0.33 | WEAK | Q0 | **POOR** |
| 6–8 | 0.39–0.52 | SOFT | Q1 | none |
| 9–10, 14–15 | 0.59–0.65, 0.91–0.98 | SWEET | O1 outline | **GOOD** |
| **11–13** | **0.72–0.85** | **PERFECT BAND** | **O2 `--good` fill + tick** | **PERFECT** |
| 16–17 | 1.04–1.11 | HOT | Q3 | none (SCREAMER label eligible) |
| 18–20 | 1.17–1.30 | SKY | INV | **POOR** |

This grade counts power twice on purpose: power is already part of `s`, and the grade adds a separate reward for hitting the band. Power is the swipe's skill axis, so it should carry the most reward. **Tune after the first playtests.**

### 8.4 Optional timed finishing (web)

The ring closes over 350ms after release. A press within ±40ms is **PERFECT**, ±41–90ms is **GOOD**, outside that is **POOR**, and no press is `null`. The power shot halves the windows. The ring is an SVG circle, and its grade tag uses the outcome ladder.

### 8.5 Shot types

| Type | Input (swipe / charge) | Changes to `inp` | Strength | Goal label |
|---|---|---|---|---|
| Normal | — | — | all-rounder | `GOAL!` / `IN THE CORNER!` |
| Finesse | bowed swipe / `Shift` | `curve` ±0.35, power capped at 0.98 | far corner, `|bend|>.1` gets +0.15 | `WHAT A CURLER!` |
| Chip | flick + hook / `C` | `gh` 0.85–1.0, power ×0.6 | +0.35 to `s` if the keeper has committed (`lean ≠ 0`) | `DINKED IT!` |
| Power | Charge scheme only (`F`) | power floor 0.9 | grade term ×1.5 | `ROCKET!` |

### 8.6 Resolution: the capped dice roll stays

`shotCapped()` (called from `resolveChance`, ~line 1284) alone decides goal or no goal. The older `shotSwipe()` (~line 1068) is **legacy and not used in matches**.

#### 8.6a The probability

```
p = clamp(base + K·s + g, 0.03, 0.85)        // aimed on frame
p = 0.04                                      // aimed off frame: deflections only
```

| Term | What it is | Range |
|---|---|---|
| `base` | `chanceBase()`: shooter PWR vs keeper, chance `q`, hot streak, **plus countermeasure modifiers (§9.5)** | 0.08–0.65 |
| `s` | existing execution math (placement, power zone, top corner, bend, edge) plus the chip bonus | −1…1 |
| `K` | weight of `s` | **0.15** |
| `g` | grade term: PERFECT +0.08 · GOOD +0.03 · POOR −0.06 · none 0 (×1.5 for power shots) | −0.09…+0.12 |

`g` sits outside `s` because good aim already maxes out `s`, so a bonus inside it would be clipped away for exactly the players who earned it. Off-frame shots are a flat 0.04. Today they score at about `base − 0.15`, which feels broken.

```js
const K = .15, G = { perfect: .08, good: .03, poor: -.06 }, OFF_FRAME_P = .04;
if (inp.type === 'chip' && lean) s = clamp(s + .35, -1, 1);
const g = (G[inp.grade] || 0) * (inp.type === 'power' ? 1.5 : 1);
const p = offFrame ? OFF_FRAME_P : clamp(base + K * s + g, .03, .85);
const goal = rnd() < p;
res.xg = { before: base, after: p };
res.deflected = goal && offFrame;
res.tier = goal && !offFrame && top && s >= .75 && (inp.grade === 'perfect' || inp.grade == null) ? 'worldie' : …;
```

Worked example, typical chance (`base` 0.38):

| Execution | `p` |
|---|---|
| Aimed off frame | **0.04** |
| Scuffed, POOR | **0.25** |
| Average, no grade | **0.41** |
| Good placement, GOOD | **0.50** |
| Perfect placement, PERFECT | **0.61** |
| Perfect power shot | **0.65** |

**Playtest target:** perfect execution beats an average shot by +0.15 to +0.25 on the same chance. Tune `K` and `G`, not the structure.

#### 8.6b The visuals must agree with the aim

| Outcome | Visual (checked in this order) | Label |
|---|---|---|
| Goal, on frame | ball ends at the aim point, clamped inside the frame | tier label |
| Goal, off frame | visible deflection off a defender; capped at the GOAL tier | `DEFLECTED IN!` |
| Miss, power < 0.22 | keeper gathers | `TOO SOFT` |
| Miss, edge of box, low and soft | charged down (30%) | `BLOCKED!` |
| Miss, aimed off frame | ball goes where it was aimed | `WIDE!` / `OVER!` |
| Miss, woodwork band (`|gx|>.85` or `gh>.88`) | post (40%) / bar (35%), else saved | `OFF THE POST!` / `CROSSBAR!` |
| Miss, otherwise | keeper dives to the aim point | `SAVED!` |

Readouts measure the **aim** on a 7.32 × 2.44 m goal, where 1.0 `gx` = 366 cm and 1.0 `gh` = 244 cm: `AIM 9 CM FROM POST`, `AIMED 40 CM WIDE`, `AIMED 25 CM OVER`.

### 8.7 The chance screen and the feedback timeline

**The chance screen is full-bleed `--primary`.** It's the one screen where the club color floods everything.

- **Drawn in `--on-primary`:** goal frame, net, keeper and ball.
- **Threat rings and `--good` marks** carry 2px keylines in `--on-primary` (§2.3, rule 3).
- **Scoreboard:** stays as an ink band on top.

| t (ms) | Event | Goal | Save | Woodwork | Off target |
|---|---|---|---|---|---|
| 0 | release | hit-stop 60ms; `[sfx: strike]` `[haptic: tap]` | ← | ← | ← |
| 60 | grade | power strip shows the landing cell; **PERFECT → O2 tag + goal-frame pulse in `--good`** | ← | ← | ← |
| 60–960 | flight | trail in `--on-primary`; PERFECT trail is 2× thicker with a `--good` core | ← | ← | ← |
| 960 | contact | hit-stop 90ms → net ripple `[sfx: net]` | glove pop | shake ≤4px `[sfx: woodwork]` | — |
| 1050 | label | punch label | `SAVED!` Q1 | `OFF THE POST!` INV | `WIDE!` / `OVER!` Q0 |
| 1200 | payoff | confetti by tier | aim readout | `AIM 9 CM FROM POST` | `AIMED 40 CM WIDE` |
| 1500 | shot card | ← | ← | ← | ← |
| 2000 | celebration pick (goals) | 3 options, 2s, default = last used | — | — | — |

**A tap at any point skips to the shot card, and a second tap closes it.** `[sfx:]` and `[haptic:]` are hook names only (§16).

| Goal tier | Trigger | Hit-stop | Pulse | Shake | Confetti | Extra |
|---|---|---|---|---|---|---|
| GOAL | any | 90ms | — | — | 20 | |
| CORNER / CURLER | placement or bend | 110ms | 1× | — | 30 | |
| SCREAMER / ROCKET / DINK | type or power | 130ms | 1× | 2px | 40 | |
| TOP BINS | `|fx|>.72 && fh>.62` | 150ms | 1× | 3px | 50 | achievement ping |
| **WORLDIE** | on frame, top, `s≥.75`, PERFECT or no grade | 200ms | 1× | 4px | 60 | **`--secondary` wipe + tactics replay** |

### 8.7b The keeper

- **Figure:** a jointed flat-vector keeper, about 1.9 m tall at the goal's scale. He has a head, the opponent's second kit colour as his shirt, shorts, legs, boots, gloves, and arms hinged at the shoulders.
- **Before the shot:** he sways on his toes. When the swipe starts he sets: knees bend and hands come up.
- **Reaction:** his reaction delay depends on his rating (about 6–26% of the flight), and he reaches full stretch as the ball arrives.
- **Dive:** on a save he goes for the ball; on a goal or miss he goes where he read it (`kdive`). Scale is 38 units per metre.
  - Knees bend before the spring.
  - The push-off carries the hips sideways, up to about 2.5 m.
  - The body rotates about the hips `(0,−36)`, not the feet, with 1.1 m from hip to hands, so he never falls like a plank.
  - The legs hinge at the hips: the push-off leg extends and the other trails.
  - A small hop arc lifts him through the air. Low dives drop the hips below standing height, and a ball straight at him low makes him go down onto it.
- **Landing:** gravity-eased, slow then fast. After a jump he comes back onto his feet, and after a dive he lands on his side (tilt ±86°).

### 8.7c Ball flight and after contact

- **The ball is always in the middle.** Every chance is taken from the centre of the pitch (`lane` 0), at a distance of close, box or edge. Every camera sits straight behind the ball on the shooter's line, so the ball is always at the horizontal centre of the shot screen and the swipe starts from the middle. Variety comes from five heights and distances (striker, ground level, high broadcast, over the shoulder, drone), never from orbiting to the side. The odds use the same centred position the player sees.
- **Flight:** the ball flies in world space from the spot to the outcome's end point, projected each frame. Its size comes from perspective, and a ground shadow fades with height.
  - Arc is gravity: the hump is `g·T²/8`, with `T` = distance ÷ strike speed (11–37 m/s by power). Soft shots loop and drives stay flat. A chip peaks at 2.4 m.
  - Curve bulges the path out and bends it back in.
  - It leaves the boot fast and slows (`1−(1−k)^1.4`).
- **After contact:**
  - Goals drop onto the net floor at the depth of the net.
  - Central low saves (|gx| < .35, gh < .55) are **caught**. Higher saves are **tipped over**, and the rest are **palmed out wide**, in front of goal.
  - The post knocks it back into play, the crossbar sends it up and over, wide shots carry on, and blocks deflect out.

### 8.8 The shot card

```
OKONJO-BRANDT  67'  1v1 · BOX · FINESSE
POWER   ■■■■■■■■■■■■□□□□□□□□  12/20  PERFECT BAND
GRADE   PERFECT            CURVE  +0.18
AIM     TOP L · 31 CM FROM POST
xG      0.38 → 0.61 ▲      RESULT  TOP BINS!
```

`PERFECT` renders as an O2 tag (`--good`). The xG line shows the sim's `base`, then the `p` that was actually rolled. The full card shows for the first 3 chances of a session, then a **compact one-line card** (`TOP BINS! · PERFECT · xG 0.38→0.61`). Tap the compact card to expand it.

### 8.8b Decision time

Every match decision gets about 60% more time than v2: chances 13 s, defending 8 s, shouts and late-game calls 10 s, injuries and discipline 8 s, tactical reads 7 s, set pieces 10 s, half-time 20 s. **The match clock pauses while a decision is open**, so thinking time no longer comes out of the three-minute budget. Matches with many decisions run a little past three minutes of real time, but play itself stays at three.

### 8.8c Big moments: the quick-sim ticker

Big moments mode is an FC-style quick sim: a fast match clock, one phase (3 minutes) per beat, about 0.5 s per beat, and 1.3 s after a goal, save or miss. Your decisions stop it, and Pause holds it.

- **Ticker lines** read like the FC feed, each with a team-code chip (yours in `--primary`). For example: "Attempt saved. Moreno (MOM) right-footed shot from outside the box is saved in the bottom left corner." Shots carry the shooter's foot, the position (`SHOT_FROM`) and where they went.
- **Pressure lines** appear when one side has had three straight phases of momentum.
- **A stats line** appears every 15 minutes: possession, shots, and shots on target.
- **A live stats strip** sits above the feed: a possession bar, shots, on target, and corners.

### 8.9 Longer loops

- **Finishing streak:** 3 PERFECT grades in a row gives the shooter an `IN FORM` tag (O2). **Cosmetic only: no stat bonus** (the +2 PWR was cut). A miss resets it.
- **Season finishing profile:** a 3×3 goal-mouth grid, each bin shaded by conversion on the quality ladder.
- **Achievements** (add near ~line 2181): `green_band` (first PERFECT), `rocket`, `dink`, `perfect_hat`, `post_rattler`.
- **Celebrations** unlock from achievements, never from purchases.

### 8.10 Guardrails

- No paid currency, loot boxes or "boost" items.
- The outcome is a capped roll, and the shot card shows the probability that was rolled.
- Visuals agree with the aim (8.6b). Never widen the woodwork band or rates to farm near-misses.
- New mechanics plug in through `ShotInput`. Never add a mechanic-specific branch to the resolver.

---

## 9 · Scouting & opposition intel *(new)*

### 9.1 Three functions

| Function | What it finds | Output | Arrives |
|---|---|---|---|
| **Youth** | young talent, age 15–20 | youth report: prospects with POT shown as a range (e.g. `POT 74–88`) that narrows with quality | first week of each month |
| **Opposition** | the next opponent | **pre-match report** (9.3) | 2 days before each match (mid-week) |
| **Senior** | experienced, reputable transfers, age 27–33 | target list with true OVR, asking price, wage demand and willingness to join | when an assignment completes: 1–3 weeks, faster with more allocation |

The existing scouts map onto the functions. Each scout has three ratings (1–5), set by their type and raised by their stars:

| Existing scout (`SCOUTS`) | Youth eye | Opposition analysis | Senior network |
|---|---|---|---|
| `local`, Paco "El Ojo" Ferrer: *knows every muddy pitch nearby* | 2 | **4** | 2 |
| `youth`, Inês Valadares | **4** | 2 | 2 |
| `bargain`, Tomás Ruiz: *lives on the phone* | 2 | 2 | **4** |

Each star above 1 adds +0.25 to all three ratings, capped at 5. **Scout slots:** 1 in tiers 0–1, 2 in tier 2, and 3 in tier 3 (the existing `scout2` unlock becomes the tier-2 slot). Scout names should be localized per nation in a later pass. The current names are Iberian leftovers.

### 9.2 The scouting allocation bar

This uses the same component as the transfers | wages money bar (§6). The bar splits **the scouting department's time** across Youth | Opposition | Senior and always sums to 100%. The default is 30 / 40 / 30, and changes apply from the next week.

The quality of each function is:

```
Q_f      = clamp( (rating_f / 5) × alloc_f^0.6 , 0, 1 )     // one scout
Q_f,team = 1 − Π (1 − Q_f,i)                                // several scouts combine, with diminishing returns
```

The 0.6 exponent rewards specialization without making a 100% allocation mandatory. For example, a rating-4 analyst at 50% gives Q ≈ 0.53 (Detailed), and at 80% gives Q ≈ 0.70.

### 9.3 Pre-match report tiers

Shown on the **Pre-match screen** (§12.4) for every league match:

| Q_opposition | Tier | Formation | Tactics style | Likely XI | Threats revealed | Extras |
|---|---|---|---|---|---|---|
| < 0.25 | **Rumour** | shown, 60% chance correct | `?` | — | Threat 1 | — |
| 0.25–0.49 | **Basic** | 85% correct | primary style | — | 1–2 | — |
| 0.50–0.74 | **Detailed** | 95% correct | primary + secondary style | 8 of 11 named | 1–3 | set-piece taker |
| ≥ 0.75 | **Dossier** | exact | both styles + **Plan B** ("goes long if losing at 60'") | full XI | 1–3 + weak foot and role | the existing mid-match "read" stop is twice as likely |

Every intel item shows a **confidence %** in mono, using the intel ladder (§2.6). Below Dossier, the report **can be wrong**. A wrong item is generated honestly from the confidence (a 72% item is wrong 28% of the time), and it's revealed after the match in the report's "what we got right" line.

### 9.4 Opponent tactics styles

AI clubs get a primary and secondary style, mapped onto the existing `tactics {press, width, tempo}` (0–2) used by `strength()`:

| Style | press | width | tempo | Tell |
|---|---|---|---|---|
| **Box-to-box** | 1 | 1 | 2 | midfield runners, high M |
| **Go out wide** | 1 | 2 | 1 | crosses, fullbacks high |
| **Through the middle** | 1 | 0 | 1 | narrow, combinations |
| **Long ball** | 0 | 1 | 2 | target forward, second balls |
| **High press** | 2 | 1 | 1 | pressing your build-up |
| **Low block** | 0 | 0 | 0 | deep, compact, few chances |
| **Counter-attack** | 0 | 1 | 2 | sits, then breaks fast |
| **Possession** | 1 | 1 | 0 | slow, patient, high M |

### 9.5 Countermeasures

Before kickoff you choose **up to 2 countermeasures** (3 once the coach's `tactics` stat reaches 6). Each one targets a style or a threat:

| Countermeasure | Beats | If right | If wrong (the style isn't there) |
|---|---|---|---|
| Double-mark threat *N* | a revealed threat | that threat's chances −35% | your M −0.5 |
| Show them inside | Go out wide | their A −1.5 | your D −0.5 |
| Pack the middle | Box-to-box / Through the middle | their M −1.5 | your A −0.5 |
| Drop deeper | Long ball / Counter | their A −1.5 | your A −0.5 |
| Press their build-up | Possession / Low block | your M +1.5 | your D −0.5 |
| Play over the press | High press | your A +1.5 | your M −0.5 |
| Be patient | Low block | your chance quality `q` +0.05 | your A −0.5 |
| Rest defence | Counter-attack | their counter chances −40% | your A −0.5 |

Effects scale by the existing `tactScale()` (coach tactics stat). This creates the loop: **better scouting → more accurate reports → countermeasures that land**. Picking a counter for a style the report got wrong is the risk, and the confidence % tells you how big it is. Countermeasure effects feed into `strength()` and, for chance quality, into `chanceBase()` (§8.6a).

### 9.5b As built (v3.1 implementation notes)

- **AI identity:** every AI club gets a formation (4-4-2 weighted, 4-3-3, 4-2-3-1, 3-5-2) and a primary and secondary style, derived from a hash of its name. Old saves get identities too. The style feeds `strength()` through the press/width/tempo table.
- **Plan B is real:** a side losing after the hour switches to its secondary style.
- **Allocation control:** the allocation bar uses −/+ steppers (5% each, taken from the largest other share) instead of draggable handles. They're simpler to operate by keyboard and screen reader.
- **"Be patient"** gives your attack +1 rather than +0.05 chance quality, so every countermeasure works through the same A/M/D path.
- **Double-marking** also cuts the marked star's share of his side's goals by 35%.
- **Still pending:** scout slots remain unlocked by reputation (the existing `scout2` rule), not by tier.

### 9.6 Where it lives in the UI

- **Scouting screen** (§12.4): the allocation bar, scout cards (three ratings each), and three tabs: Youth, Opposition, Senior.
- **Pre-match screen:** the report, the opponent's formation on the tactics board with threat rings, the countermeasure picker, and Confirm (a `--good` button).
- **Hub:** a "Report ready · Detailed · 3 threats" tile on report day.

---

## 10 · Season calendar: FIFA-style, real schedules *(new)*

### 10.1 How it plays

- **One turn = one calendar week.** The Hub has **Advance** (one week) and **Sim to next event**, as in EA FC career mode. Sim stops at every event below.
- The **Calendar screen** is a month grid with weeks as rows. Matchdays are `--primary` cells with the opponent code, window weeks have a `--secondary` band, international breaks are Q0 outlined cells, and event glyphs mark the rest.
- The engine's fixed `WEEKS = 30` is replaced by the nation's `calendar` block in JSON.

### 10.2 Events: FIFA career mode → Touchline

| EA FC career event | Touchline | When |
|---|---|---|
| Pre-season objectives | board sets targets | first pre-season week |
| Pre-season friendlies | 2–3 low-stakes matches (chances still count for tutorials and achievements) | pre-season |
| Transfer window opens / closes | money bar unlocked; bids live | per nation (10.3) |
| **Deadline Day** | live ticker: offers resolve hour by hour on the final day | last window week |
| Global Transfer Network | **Senior** scouting assignments | any week |
| Youth Academy reports | **Youth** report | first week of each month |
| *(not in FC)* | **Opposition** report | mid-week before each match |
| International break | no league match; called-up players unavailable; injury recovery | FIFA windows: Mar, Jun, Sep, Oct, Nov |
| Mid-season board review | board confidence update | halfway matchday |
| Contract expiry / pre-contracts | players in their final 6 months can sign pre-contracts | from Jul 1 (contracts end Dec 31) |
| End of season | awards, promotion, relegation and playoffs, job offers, youth intake, retirements | after the final matchday |
| *(not in FC)* | **weather events** per nation | per JSON `weather` |

### 10.3 Nation schedules (month-level; verify exact dates each real season)

| | 🇳🇴 Norway | 🇰🇷 Korea | 🇨🇴 Colombia |
|---|---|---|---|
| Model | calendar year | calendar year | **two tournaments a year** |
| Pre-season | Jan–Mar (Spanish warm-weather camp in Feb) | Jan–Feb (Jeju / south-coast camp) | Dec–Jan |
| League | Apr–Dec · 16 clubs · 30 matchdays (double round robin) | Mar–Nov · 16 clubs · 30 matchdays | **Apertura** Jan–Jun and **Finalización** Jul–Dec · 20 clubs · 19 matchdays each, then top-8 **cuadrangulares** (2 groups × 6 matchdays) and a two-legged final |
| Windows | Jan–Mar · Jul–Aug | Jan–Mar · Jun–Jul | Jan–Feb · Jun–Jul |
| Up / down | top 2 up, 3rd–6th playoff vs 14th of the tier above; bottom 2 down | 1st up, 2nd–4th playoffs vs 14th–15th above; bottom 1 down | top 2 and bottom 2 on the **combined annual table** (real Colombia uses a three-season average, simplified here) |
| Weather | snow (Apr, Nov–Dec, tiers 0–1), midnight sun (Jun), artificial turf in the north | yellow dust (Mar–May), monsoon (Jun–Jul), heat (Aug), typhoons (Aug–Sep, coastal) | altitude above 2,000 m (away stamina), rainy seasons (Apr–May, Oct–Nov), Caribbean heat |

**Why 16 / 16 / 20:** 16 clubs give exactly 30 matchdays in a double round robin, which matches the current engine and Norway's real top flight. Colombia's real league is 20 clubs in two short tournaments, and that format is its signature: two trophies a year, plus playoff drama.

**Pacing note:** a Colombian year is up to 54 matches, against 30 in Norway and Korea. Pre-season friendlies can be simulated, and playoff legs use the same three-minute matchday. Revisit after playtests.

### 10.4 As built (v3.1 implementation notes)

- **Calendar model:** the engine still counts league matchdays (`S.week`). The season calendar (`S.cal`, one entry per turn) lays those matchdays over the nation's months:
  - two pre-season weeks per pre-season month, the last three of them friendlies;
  - matchdays spread evenly across the league months;
  - one international-break week in each FIFA-window month;
  - for Colombia, 8 playoff weeks at the end of each tournament (6 group rounds plus a two-legged final).
- **Saves from before the calendar** get one, positioned at their current matchday.
- **Transfer windows** are the calendar weeks whose month falls in the nation's window months. "Opens in N weeks" counts turns.
- **Colombia:** the double round robin's first half is the Apertura and its second half the Finalización. Each has its own table: the top 8 go to the cuadrangulares (groups 1-4-5-8 and 2-3-6-7, home and away), and the group winners meet in a two-legged final, with a coin toss if level on aggregate. Relegation and promotion use the combined annual table.
- **Promotion and relegation** follow the JSON rules:
  - Norway: 2 up, a 3rd–6th playoff, 2 down plus a 14th-place playoff.
  - Korea: 1 up, a 2nd–4th playoff, 1 down plus 14th–15th playoffs.
  - Colombia: 2 up and 2 down.
  - Relegation playoffs are a 55% survival roll against the tier below's challenger. The drop-zone label follows the zone size.
- **Weekly upkeep** (scout trips, AI offers, Wando's sponsor money) runs every turn. A youth report arrives in the first week of each month, and friendlies are simulated in pre-season.
- **Weather** (JSON `weather`) is decided at kick-off and applies to both sides. Altitude above 2,000 m hits the away side after the hour.
- **Ground traits** apply to your home matches (by month where the JSON says so):
  - **Team strength:** Vestfjord wind, polar light, river heat, frost plateau, and the crab festival and crowd boosts change attack, midfield or defence.
  - **Travel and storms:** "no road in" and the island ferry tire visitors. Ulleung's storm risk plays the match in a storm rather than postponing it.
  - **Money:** Guatapé's tourist gate pays per home match, Wando's sponsor pays weekly, and Leticia's away trips (scouting abroad) cost ×1.25.
  - **Academy:** Mompox's academy adds +2 TEC to youth intakes.
- **Deferred:** Deadline Day live ticker; pre-contract talks; national-team call-ups (breaks currently rest the squad).

**Phase 2 (not in v3.1):** national cups (Norwegian NM Cup, Korea Cup, Copa Colombia) and a World Cup-year pause.

---

## 11 · The world

### 11.0 Worldwide jobs

Careers start in Norway, Colombia or Korea, the only countries with hand-built hometowns. Thirteen more countries can be reached only through job offers: England, Spain, Germany, Italy, France, Netherlands, Brazil, Argentina, USA, Mexico, Japan, Nigeria and Australia.
- **Clubs:** each has 64 real towns in four tiers of 16, from small towns up to big cities. Club names come from a local feature (Whitby Jet, Colgados de Cuenca, Takayama Yatai) and were checked against real club names and nicknames.
- **Calendars:**
  - The European leagues and Japan (since 2026) run August to May.
  - Brazil runs April to December, after the state championships.
  - Argentina runs February to December, and the USA March to October.
  - Mexico plays Apertura and Clausura. Real Liga MX uses a knockout liguilla; Touchline uses the group format.
  - Nigeria runs October to June, and Australia October to May.
  - The USA and Australia have no real promotion; Touchline gives them a pyramid.
- **Offers:** from coach rating 10, one foreign club may call each summer. From 35, a second one may call too, always from different countries.
- **Scouting:** any scout can travel to any of the 16 countries from day one, picked from a dropdown grouped by continent. Distance sets the price: your own continent costs 5% of the tier's budget and adds one week; another continent costs 8% and adds two weeks (one with a 3★+ scout). Players found abroad come from that country's clubs and name pools, slightly better and a little pricier.
- **Regenerating:** `tools/gen_world.py` with `tools/world_towns.py` rebuilds these countries without touching the hand-built three.

### 11.1 Onboarding flow

`Title → Currency → Nation → Hometown → Manager → Career`. The first four screens use the **brand** palette, except that Nation previews each nation color and Hometown previews each starter palette.

### 11.2 Currency

Before nation select, the player picks **Euros (€), Pounds (£) or US dollars ($)**. It can be changed later in settings.

- **Symbol swap, no conversion.** The economy is fictional, and its numbers are tuned to read cleanly (€6.8M, not €6.81M). Converting would turn £6.8M into $8.63M, which is uglier and adds nothing. All three currencies display the same figures with a different symbol.
- **Format:** mono, symbol prefix, one decimal, M or K suffix: `€6.8M`, `£950K`, `$18K/WK`. Every symbol is one character wide, so columns stay aligned.
- **Code:** `fmtM` / `fmtW` read `S.currency.symbol` instead of the hard-coded `€` (line 1925). The v2 boards' `£` was a separate inconsistency, and this resolves both.

### 11.3 Hometowns: the nine starters

The player chooses one of **three hand-built tier-0 hometowns** for the nation. The town is real. The club's rating is made up (low-tier quality, randomized within a band). Its features come from the town:

| Nation | Hometown | Ground | Trait (gameplay effect) | Rival | Board |
|---|---|---|---|---|---|
| 🇳🇴 | **Svolvær** (Svolvær Skrei) | Skreibanen | **Vestfjord wind:** long balls and crosses −6% accuracy for both sides; the home side's penalty is halved | Leknes | fishing co-op: patient, rewards locals |
| 🇳🇴 | **Hammerfest** (Hammerfest Isbjørn) | Isbanen | **Polar light:** home games in Apr, Nov and Dec are dark and cold; visitors tire late (−5% late stamina) | Honningsvåg | gas-town money: a bigger budget, less patience |
| 🇳🇴 | **Røros** (Røros Kobber) | Smeltehytta | **Frost plateau:** early-season tempo −1; isolated, loud home crowd +4% | — (the loneliest club) | heritage trust: academy first, balanced books |
| 🇨🇴 | **Mompox** (Filigrana de Mompox) | La Albarrada | **River heat:** visitors −5% stamina after 60'; academy produces +2 TEC youth | Aracataca | goldsmiths' guild: prizes technique |
| 🇨🇴 | **Leticia** (Delfines de Leticia) | El Malecón | **No road in:** visitors +6% travel fatigue; your away trips cost ×1.25 | Mitú | frontier town: cheap foreign youth, tight money |
| 🇨🇴 | **Guatapé** (Zócalos de Guatapé) | El Malecón del Embalse | **Tourist town:** matchday income ×1.2 | Jardín | tourism board: wants attacking football |
| 🇰🇷 | **Ulleung** (Ulleung Squid) | Dodong Harbour Ground | **Island ferry:** 8% storm-postponement chance; visitors +5% travel fatigue | Uljin (the **ferry derby**) | fishing co-op: superstitious about weather |
| 🇰🇷 | **Wando** (Wando Abalone) | Cheonghaejin Field | **Sea-farm money:** weekly sponsor income ×1.15 | Haenam | aquaculture families: love a clean sheet |
| 🇰🇷 | **Uljin** (Uljin Snow Crab) | Hupo Port Ground | **Crab festival:** +5% home boost in Mar–Apr | Ulleung | port authority: judges on results |

Each starter's palette, ground, effect keys, rival id, board text and story line are in JSON. **Ground names are invented,** not real stadiums.

### 11.4 Tiers, sizes and movement

| | 🇳🇴 Norway | 🇨🇴 Colombia | 🇰🇷 Korea |
|---|---|---|---|
| Clubs per tier | **16** | **20** | **16** |
| Tier 0 → 3 | Myra · Grusbanen · Lia · Toppen | El Barro · El Polvo · La Ladera · La Cumbre | Jinheuk 진흙 · Meonji 먼지 · Bital 비탈 · Jeongsang 정상 |
| Club name format | `{Town} {Hook}` | `{Hook} de {Town}` | `{Town} {Hook}` |
| Name order | given family | given family | family given (`Kim Min-jun`, shirt `M.J. KIM`) |

**The climb is geography:** villages at the bottom, cities at the top. **AI clubs never move between tiers. Only your club does.** This is deliberate. Each tier is a fixed set of real places, and promotion means arriving somewhere new on the map. When you're promoted, you replace the weakest club in the tier above for that season (the existing `buildLeague` behavior). Its town still exists, and it reappears when you leave.

### 11.5 Club codes and the duplicate purge

- **Code rule:** 3 letters, unique within a nation, starting with the town's first letter. The default is the first three letters (folded to ASCII). Where that collides or reads badly, a hand override is used, taken from the IATA airport code where one exists (`TRD` Trondheim, `TOS` Tromsø, `BOG`, `MDE`, `PUS`, `ICN`).
- **Confusable-name rule:** no two towns in a nation may share their **first four letters**. Where they did, the smaller town was removed and replaced:

| Nation | Removed (confusable with) | Added |
|---|---|---|
| 🇳🇴 | Kristiansund (Kristiansand), Kongsvinger (Kongsberg), Sandefjord (Sandnes) | Longyearbyen, Rjukan, Bryne, Jessheim, Stjørdal, Verdal, Fauske; Larvik moved up to Toppen |
| 🇰🇷 | Cheonan (Cheongju), Chungju (Chuncheon), Gwangyang (Gwangju), Jeongseon (Jeonju) | Paju, Siheung, Uijeongbu, Naju, Gongju, Sangju, Yangyang, Jindo |
| 🇨🇴 | Cartago (Cartagena), Barrancabermeja (Barranquilla), Villa de Leyva (Villavicencio) | Soacha, Soledad, Chía, Dosquebradas, Yumbo, Maicao, Lorica, Espinal, Pitalito, Chinchiná, Mariquita, Roldanillo, Ráquira, Socorro, Paipa, Aguadas, Coveñas, Nobsa, Filandia, Inírida, Capurganá, Tuchín, Nuquí |

Totals: Norway 64, Colombia 80, Korea 64 = **208 real towns**. Skien's hook changed from "Ibsen" (a real person, breaking §14) to the Telemark Canal.

### 11.6 Names on screen

| Context | Shows | Max |
|---|---|---|
| Scoreboard, fixtures, form strips, calendar cells | code (`SVO`) | 3 |
| Tables, lists | town (`Puerto Carreño`) | 14 ch, then ellipsis on xs |
| Headers, pre-match, crests | full club name (`Pavones de Puerto Carreño`) | wraps to 2 lines; never truncated |

### 11.7 Data: `data/nations.json`

```
{ version, brand, neutrals, threatPool, currencies[],
  nations: { norway|colombia|korea: {
    id, name, nationColor, good, nameOrder, clubFormat, blurb, leagueSize,
    tiers[ {index, name, local, note} ], calendar{…}, kitPool{…}, reservedColorways{…},
    starters[ clubId ×3 ], names{…}, stars[ {first,last,nick,pos,ovr,age,club} ],
    clubs[ {id, code, town, region, tier, name, hook, crest, kit[c1,c2], altitudeM?, starter?{palette, ground, rival, board, story}} ] } } }
```

The view layer reads `NATIONS` and `S` only, with no club, town or color strings in render code. Validation runs on every data change: league sizes, unique codes, the confusable-name rule, kit contrast, reserved colorways and palette contrast. Re-run it before committing.

---

## 12 · Screens & breakpoints *(new)*

> The screen map below predates the coach's view (§1). The four-tab structure there wins where they disagree; breakpoints and layout rules still apply.

### 12.1 Breakpoints

| Name | Width | Grid | Navigation | Layout |
|---|---|---|---|---|
| **xs** | 0–479 | 4 col | bottom tab bar (5) | single column; tables show 4 key columns, tap a row to expand |
| **sm** | 480–767 | 4 col | bottom tab bar (5) | single column; stat modules 2-up |
| **md** | 768–1023 | 8 col | left rail, icons only (64px) | 2 columns |
| **lg** | 1024–1439 | 12 col | left rail with labels (200px) | 2–3 columns |
| **xl** | ≥ 1440 | 12 col | left rail (240px) + **right context rail** (320px: inbox, next fixture, window clock) | 3 columns |

There is no max-width container: layouts are full-bleed and density rules apply. The chance screen is always full-viewport. Test widths: 360, 390, 768, 1024, 1280, 1440, 1920.

**Navigation items:** Hub · Squad · Transfers · Scouting · Calendar · Career (the bottom bar shows the first five, and Career sits under Hub's header menu on xs). Match is entered from the Hub's next-fixture band.

### 12.2 Screen inventory

| # | Screen | Primary job | Key modules |
|---|---|---|---|
| 0 | Title / Currency / Nation / Hometown / Manager | start a career | brand palette; three starter cards with live palette preview |
| 1 | **Hub** | what's next | next-fixture band, form strip, money bar, window clock, inbox, table snippet, board meter, scout-report tile |
| 2 | **Squad & Tactics** | pick the XI and shape | tactics pitch (SVG), bench, formation, press/width/tempo |
| 3 | **Transfers** | buy and sell | filters, market table, money allocation bar, shortlist |
| 3a | Player & Bid | one player | stat bars, bid stepper, agent chat, confirm |
| 4 | **Scouting** | intel | scouting allocation bar, scout cards, Youth / Opposition / Senior tabs |
| 5 | **Pre-match** | prepare for the opponent | report, threat-ringed pitch, countermeasures, lineup check, Kick off |
| 6 | **Match** | play | scoreboard band, momentum, timeline, shouts |
| 6a | **Chance** | shoot | full-bleed primary, goal, power strip, shot card |
| 7 | **Calendar** | the season | month grid, events, Sim to next event |
| 8 | **Career** | the climb | league table, tier mark, history, achievements |

### 12.3 Layouts

**Hub: xl**

```
┌RAIL 240┬──────────────────────── NEXT · MD 7 · SAT 15:00 ─────────────────────────┬CONTEXT 320─┐
│ ▣ HUB  │ SVO ▮ vs ▮ LEK   Svolvær Skrei vs Leknes Lofot   [PREPARE ▸]  (primary band) │ INBOX (5)  │
│ SQUAD  ├──────────────┬──────────────┬──────────────┬──────────────────────────────┤ ─────────  │
│ TRANSF │ FORM W W D L │ BUDGET €0.1M │ WINDOW 9D    │ REPORT READY · DETAILED · 3▲ │ NEXT 3     │
│ SCOUT  ├──────────────┴──────────────┼──────────────┴──────────────────────────────┤ FIXTURES   │
│ CALEND │ LEAGUE TABLE (8 rows, mono) │ MONEY  [TRANSFERS 62% ┃ WAGES 38%]          │ ─────────  │
│ CAREER │                             ├─────────────────────────────────────────────┤ BOARD 71%  │
│        │                             │ TOP SCORER · INJURIES · YOUTH (3 tiles)      │            │
└────────┴─────────────────────────────┴─────────────────────────────────────────────┴────────────┘
```

**Hub: xs**

```
┌ SVO 4TH ▮▯▯▯ MYRA ──── ☰ ┐
│ NEXT · SAT · vs LEK      │  primary band
│ [PREPARE ▸]              │
├──────────┬───────────────┤
│ FORM     │ BUDGET €0.1M  │
├──────────┴───────────────┤
│ REPORT READY · 3 THREATS │
├──────────────────────────┤
│ TABLE (5 rows)           │
├──────────────────────────┤
│ INBOX (3)                │
├──────────────────────────┤
│ HUB SQD TRF SCT CAL      │  bottom bar
└──────────────────────────┘
```

**Pre-match: xl** (md stacks the right column under the pitch; xs is pitch, then report, then a sticky countermeasure sheet)

```
┌RAIL┬──────────── PRE-MATCH · vs LEKNES LOFOT · REPORT: DETAILED (Q 0.58) ────────────────┐
│    ├──────────────────────────────────────┬────────────────────────────────────────────┤
│    │ THEIR SHAPE  4-4-2  95%              │ STYLE   GO OUT WIDE 78% · LONG BALL 61%     │
│    │  [tactics pitch, SVG]                │ THREATS ①violet ST #9  ②lemon LW #11  ③magenta CM #8 │
│    │   opponents ink-outlined,            │ SET PIECES  #8 takes corners                │
│    │   threats ringed ① ② ③               ├────────────────────────────────────────────┤
│    │                                      │ COUNTERMEASURES (2)                         │
│    │                                      │ [✓ SHOW THEM INSIDE] [✓ DOUBLE-MARK ①]       │
│    │                                      │ [ DROP DEEPER ] [ PACK THE MIDDLE ] …       │
│    │                                      │ EFFECT  THEIR A −1.5 · ① CHANCES −35%       │
│    ├──────────────────────────────────────┴────────────────────────────────────────────┤
│    │ YOUR XI (strip) · CHEMISTRY · [CONFIRM ✓ good]            [KICK OFF ▸ primary]     │
└────┴───────────────────────────────────────────────────────────────────────────────────┘
```

**Scouting: lg**

```
┌RAIL┬─ SCOUTING ── [ YOUTH 30% ┃ OPPOSITION 40% ┃ SENIOR 30% ]  Q: Y .19 · O .46 · S .19 ─┐
│    ├──────────────┬────────────────────────────────────────────────────────────────────┤
│    │ SCOUT CARDS  │ [YOUTH] [OPPOSITION] [SENIOR]   ← tabs (active = secondary)       │
│    │ Ferrer ★★    │ table: name · age · pos · OVR · POT range · from · ask            │
│    │ Y2 O4 S2     │                                                                    │
└────┴──────────────┴────────────────────────────────────────────────────────────────────┘
```

**Chance: all breakpoints**

```
┌──────────── ink scoreboard band: SVO 1–1 LEK 67' ────────────┐
│                                                              │
│        goal + net + keeper in --on-primary                   │
│        (threat keeper? ringed + keyline)                     │  full-bleed --primary
│                                                              │
│                         ● ball                               │
│   [power strip ■■■■■■■■■■■■□□□□□□□□]   (appears after swipe)  │
└──────────────────────────────────────────────────────────────┘
```

On xs the goal mouth fills the top 60%, with the swipe zone below. On xl it's centered at a maximum of 960px wide, and the primary fill continues to the edges.

**Calendar: lg**: a 12-column month grid with weeks as rows. Cells show the code + H/A for matchdays (`--primary`), a `--secondary` band for window weeks, Q0 outlines for international breaks, and event glyphs (`Y` youth, `O` opposition, `S` senior, `B` board, `D` deadline). The right panel lists upcoming events, with **Sim to next event**.

---

## 13 · Accessibility *(new)*

Concrete rules. They're testable, and the release checklist runs them.

### 13.1 Perception

- **Contrast:** body text at least 4.5:1, text 18px bold and above at least 3:1, UI components and graphics at least 3:1. Palettes are validated by the generator (§2.4, §11.7).
- **Never color alone:** every state pairs fill with a glyph or text (ladders §2.6). Threats have rank badges, and intel has %.
- **Color-blind check:** threat colors were chosen for distinct lightness as well as hue. Each new palette must pass a deuteranopia/protanopia simulation with its threats distinguishable.
- **Reflow:** layouts must survive 200% zoom without horizontal page scroll, and never fail before 320 CSS px wide (WCAG 1.4.10: 1280 at 400%). The chance screen is excepted. The header's club name truncates before anything scrolls.
- **Flashes:** at most 3 per second, no larger than 25% of the viewport or 340×256 px, never red (§7).

### 13.2 Operation

- **Keyboard:** every action is reachable by keyboard. Tab order follows reading order (rail → header band → content left to right → context rail).
- **Focus ring:** `outline: 3px solid var(--ink); outline-offset: 2px;` plus a 3px `--bg` inner gap, so it's visible on any fill. Never `outline: none`.
- **Shortcuts:** shown in mono inside buttons. `?` opens the shortcut list.
- **The shot itself is swipe only** (a design decision: the shot screen stays uncluttered). Mouse drag works on web. Keyboard and switch users take every chance through the decision screen: **Shoot**, **Pass** or **Let him decide**. "Let him decide" resolves the chance automatically, so no chance requires a swipe. The career-start flashback shot has no decision screen, so it has a **Shoot (keyboard)** button that is invisible until it gets keyboard focus. The swipe screen stays clean for touch and mouse players.
- **Timing:** every decision countdown can be turned off with **Career → Save → Decision timers: Off**, per WCAG 2.2.1. The ring shows "–" and the match waits. The optional timing ring is never required.
- **Focus is kept across re-renders.** The whole screen re-renders on every action, so focus is remembered by `data-act` + `data-arg` and put back. When the screen changes, focus moves to its `h1`.
- **Anything clickable is reachable:** a non-button `[data-act]` gets `role="button"`, `tabindex="0"` and Enter/Space, unless it contains its own controls (never a button inside a button).
- **Shortcuts:** `?` (or Shift+/) opens the list. `P` pauses or resumes, `Space` skips a replay, `Esc` closes.
- **Hit targets:** at least 44×44px on xs–sm and at least 32×32px on md+. Allocation handles are 24×40 with a 44×44 hit area.

### 13.3 Understanding and assistive tech

- **Landmarks:** `nav` (rail and bottom bar), `main`, `aside` (context rail), and one `h1` per screen.
- **Tables:** real `<table>` with `<th scope>` and sortable headers using `aria-sort`.
- **Meters:** stat bars, the power strip and board confidence use `role="meter"` with `aria-valuenow/min/max`. Allocation bars use `role="slider"` on each handle.
- **Live match:** two live regions live outside `#app` (`#srlive` polite, `#sralert` assertive), so re-renders never recreate them. `announce()` reads each new commentary line politely. Goals and the shot result are assertive, one short line such as "TOP BINS!. xG 0.61."
- **Pitch tokens:** SVG `<g role="button" tabindex="0" aria-label="Number 9, striker, threat 1, 84 overall">`.
- **Crests:** `aria-label="{club name} crest"`. Decorative hook glyphs are `aria-hidden`.
- **Language:** `lang` attributes on Korean and Spanish strings (`<span lang="ko">진흙</span>`) so screen readers pronounce them correctly. *Not yet done:* the game shows only romanised names today (the Hangul tier names in the JSON aren't rendered), so this lands when local-script names appear.

### 13.4 Testing

`npm test` runs the engine tests, the style lint and `tests/a11y.test.js`.
- **The a11y test:** it drives a fresh career through 21 screens in headless Chrome, at 1280 and 390 wide, and runs axe-core (WCAG 2.2 AA plus best practice) on each. Serious or critical violations fail the build, and so does any sideways scroll at the reflow width.
- **CI:** `.github/workflows/test.yml` runs the same suite on every push.
- **Manual passes** still happen per release: keyboard only, and VoiceOver.

---

## 14 · Legal & likeness guardrails

- **Real towns, original clubs.** Club names, crests, ground names and colors are original. Reserved colorways block the signature colors of famous real clubs (§2.8). Before shipping, check every club name against current top-four-division clubs in each country.
- **Real people:** no club, hook or star named after a real person. The generator rerolls any full name matching a current senior national-team player (`BLOCKED_NAMES` per nation).
- **"FIFA" / "EA SPORTS FC"** are design references only and never appear in game or marketing text.
- **Sensitive history:** hooks avoid conflict sites, tragedies and disputed territories.
- **Hook accuracy:** hooks come from general knowledge and were not researched. Fact-check them before they become crest glyphs. The weakest are Levanger (raven), Steinkjer (moose), Elverum (forest), Daejeon (Nova), Gimpo (Jetstream), Anyang (Current) and Gumi (Circuit).

---

## 15 · Implementation notes for `touchline.html`

### 15.1 Tokens

```css
:root{
  --bg:#111215; --surface:#1A1C20; --surface-2:#23262C; --seam:#2B2E34;
  --ink:#FFFFFF; --ink-2:#A6ABB4; --ink-3:#6C717B;
  /* club palette: set at runtime from JSON by applyPalette(club) */
  --primary:#D4FF3D; --on-primary:#000; --primary-press:#A5C730;
  --secondary:#FFFFFF; --on-secondary:#000;
  --good:#43EE96; --on-good:#000;
  --threat-1:#FF3EA5; --threat-2:#19D3FF; --threat-3:#A98BFF;
  --nation:#3D8BFF;
  --hard:3px 3px 0 var(--ink); --u:4px; --pad:16px; --row:32px;
  --font-sans:'Archivo','IBM Plex Sans KR',system-ui,sans-serif;
  --font-display:'Archivo','Black Han Sans',Impact,sans-serif;
  --font-mono:'JetBrains Mono','Courier New',monospace;
  color-scheme:dark;
}
*,*::before,*::after{border-radius:0 !important}
.num,td.n,[data-num]{font-family:var(--font-mono);font-variant-numeric:tabular-nums slashed-zero}
:focus-visible{outline:3px solid var(--ink);outline-offset:2px;box-shadow:0 0 0 2px var(--bg) inset}
```

```js
function applyPalette(p) {            // p = club.starter?.palette ?? generatePalette(club)
  const r = document.documentElement.style;
  for (const [k, v] of Object.entries({ primary: p.primary, 'on-primary': p.onPrimary, 'primary-press': p.primaryPress,
    secondary: p.secondary, 'on-secondary': p.onSecondary, good: p.good, 'on-good': p.onGood,
    'threat-1': p.threats[0].hex, 'threat-2': p.threats[1].hex, 'threat-3': p.threats[2].hex })) r.setProperty('--' + k, v);
}
```

Before a career starts, the defaults above *are* the brand palette (Volt + white).

### 15.2 Lint (stops the bans creeping back)

A CI grep fails the build on any match of: `border-radius:(?!0)`, `gradient\(`, `box-shadow:[^;]*\d+px\s+\d+px\s+[1-9]` (blur), `rgba\(` in color tokens, `Press Start|VT323|Anton`. It runs on `touchline.html` and every `*.dc.html`.

### 15.3 Migration checklist

- [x] Load `data/nations.json`. Rename `PEN` → `NATIONS`, `S.pen` → `S.nation`, `pen()` → `nation()`. Remove the `' Peninsula'` replaces.
- [x] Delete `genClubNames`, `prefixes` and `suffixes`; `clubPool(n, t)` reads JSON. `buildLeague` takes `leagueSize − 1` others (15 or 19).
- [x] `shortName()` → use `club.code`.
- [x] Onboarding: add Currency → Nation → Hometown (three starters) before Manager. `S.currency`, `S.clubId` = the starter's id. Remove "Touchline FC" as a club name everywhere, including the canvas boards. *(Done in the game; the canvas boards in `files/` still say "Touchline FC" and get rebuilt in step 3.)*
- [x] `applyPalette` on career start and on club change; nation color on `--nation`.
- [x] Tokens per §15.1. Remove `data-tier` color blocks (~lines 236–239, 304–307, 720–723) and add tier marks.
- [x] Fonts per §4. Sweep radius, gradients and blurred shadows (§15.2). Pitch, tokens and rings become SVG. *(Match pitches are SVG on a flat field. Opponent tokens still use kit shirts; ink-outline tokens and threat rings come with scouting, step 5.)*
- [x] Motion: remove flash frames and invert frames; add pulse and wipe; apply flash limits; tap-to-skip; Quick chances.
- [x] Shot: swipe adapter emits `ShotInput` with `grade` from the power band. Add `g`, `OFF_FRAME_P`, `res.xg`, `res.deflected`, the 8.6b presentation and `DEFLECTED IN!`. Charge scheme and timing ring go behind settings. Swipe-only tutorial. Compact shot card. Remove any streak stat bonus. *(Done except the Charge scheme and optional timing ring, which are deferred; both are off by default.)*
- [x] Scouting: three ratings per scout, a scouting allocation bar, report generation per §9.3, styles on AI clubs, countermeasures into `strength()` / `chanceBase()`, and a Pre-match screen. *(See §9.5b for the as-built notes.)*
- [x] Calendar: replace `WEEKS` with the JSON calendar, Advance / Sim to next event, a Calendar screen, Colombia's two-tournament format with cuadrangulares, and per-nation promotion and relegation. Starter ground traits (§11.3) take effect here too: most are tied to months. *(See §10.4.)*
- [x] Money: `fmtM` / `fmtW` use `S.currency.symbol`.
- [x] Korean name order and `M.J. KIM` shirt names.
- [x] Accessibility per §13; axe-core in CI. *(Step 7. `lang` attributes wait for local-script names; see §13.3.)*
- [x] Saves: bump the `Store` version. Old saves start a new career.

---

## 16 · Deferred & open

| Item | Status |
|---|---|
| **Sound & vibration** | Deferred by decision. Hook names (`[sfx: …]`, `[haptic: …]`) are placed in §8.7. Note: `navigator.vibrate` doesn't work in iOS Safari. |
| **Light mode** | Deferred. Needs a light variant for every palette (several fail on cream). |
| **Iteration on shot feel** | After 2–3 playtests of this version: tune `K`, `G`, the perfect band and the compact-card threshold. |
| National cups, World Cup-year pause | Phase 2 (§10.3). |
| Scout names per nation | Current names are Iberian leftovers; localize. |
| Celebration art | Flat vector poses vs typographic cards: open. |
| "Korea" = South Korea's football map | Assumed; confirm. |
