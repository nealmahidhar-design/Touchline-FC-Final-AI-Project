# AGENTS.md — Touchline

Instructions for AI coding agents (Claude Code, Copilot, Antigravity, Cursor) working in this repo. For the AI 1010 final project, `SPEC.md` and `CLAUDE.md` come first; this file holds the code rules.

## What this is

Touchline is a football coaching career game in the browser. You start a career in the bottom tier and climb. The core loop: transfer negotiations, the team sheet, matchday decisions and swipe-shot chances. Owner: Neal.

## Run it

```bash
npm install
npm run dev        # Vite dev server with live reload at http://127.0.0.1:8000
npm test           # ESLint + engine tests + style lint + accessibility check (all must pass)
npm run build      # production build into dist/ (copies data/ alongside)
```

- Keep the dev server on `127.0.0.1:8000`. Saved careers live in the browser's localStorage, keyed by origin, so a different host or port starts the player on an empty save.
- The accessibility test (`npm run test:a11y`) drives a fresh career through about 23 screens in headless Chrome. It needs Google Chrome installed, or a `CHROME=/path/to/chrome` environment variable.

## Where things are

| Path | What |
|---|---|
| `index.html` | The page shell: fonts, the stylesheet, the module entry |
| `src/main.js` | Entry point |
| `src/sim/engine.js` | The game engine: pure logic, no DOM. Exports `TL` (state in `TL.S`, every rule and the match sim) |
| `src/ui/app.js` | All screens, input and rendering (template strings into `#app`, delegated `data-act` click handling) |
| `src/styles.css` | All styles. The authoritative design tokens are in the `:root` block near the end, followed by the "v4: the coach's view" layer |
| `data/nations.json` | World packs, clubs, calendars, name pools and palettes; Iberian and Nordic Peninsula are the new-career worlds |
| `tools/gen_world.py`, `tools/world_towns.py` | Regenerate job-offer countries and the regional start worlds (see the generator header) |
| `tests/` | `engine.test.js` (headless engine), `a11y.test.js` (axe-core in Chrome), `lint-style.sh` (banned styles), `camera-preview.js` (dev tool) |
| `docs/PLAN.md` | **The plan and the open decisions.** Check it before building anything big |
| `docs/BACKLOG.md` | Tasks with "done when" checks, in order |
| `docs/moat-run.md` | The moat doc (persistent world, the Chronicle, seeds, afterlives) with integration notes |
| `DESIGN.md` | The older, detailed design system and world bible. PLAN.md wins where they disagree |
| `files/`, `files.zip` | The original design-canvas export. Not game code; don't edit |

## How the code works

- **State:** one object, `TL.S`, saved as JSON to localStorage (`Store` in `app.js`). On the published claude.ai version it also syncs to a per-user database document.
- **The UI:** `render()` redraws the whole screen from state after each action. Focus is restored by `data-act` and `data-arg`, so keep those stable on controls.
- **Actions:** a button carries `data-act="name" data-arg="value"`, and `act()` in `app.js` handles it with a `switch`. Add new actions there.
- **The engine:** it's an IIFE that returns the public API. Anything the UI calls must be in the returned object.
- **Tests:** `tests/engine.test.js` loads `src/sim/engine.js` as text and runs it with the real `data/nations.json`. Keep the engine free of DOM access, or the tests break.

## Rules

1. **Tests stay green.** Run `npm test` before finishing any task. If you change behaviour, add or update an engine test.
2. **No UI or visual changes** unless the task says so. The art direction isn't decided yet (PLAN.md, decision 3).
3. **Design bans:** these are checked by `tests/lint-style.sh` and ESLint:
   - no `border-radius` (0 everywhere), no gradients, no blurred shadows;
   - no decorative emoji (status glyphs ✓ ✕ ★ ✚ and plain arrows are fine);
   - numbers in the mono font; one accent colour (the club primary).
4. **Accessibility:**
   - every control reachable by keyboard;
   - labels on icon buttons;
   - colour never the only signal;
   - charts get an `aria-label` and a table view;
   - no sideways scroll at 320 px wide.
5. **Saves are sacred.** Any change to the shape of `TL.S` needs a migration so existing careers still load. The save version is checked in `Store.readLocal`.
6. **Determinism is coming (Phase 0).** New game-state randomness should go through the engine's `rnd()` (soon labelled streams), never `Math.random()`. Purely visual randomness may use `Math.random()`.
7. **AI-generated text only when grounded.** The final project adds an AI assistant manager (`SPEC.md`). Its answers may state as fact only what the game's records or state support, with citations checked by code before display, and it never changes game state directly. All other in-game lines still come from authored templates with tokens and variants.
8. **The world is real towns** (until PLAN.md decision 1 says otherwise). Never use real club names or nicknames; club names are town plus a local feature.
9. **Don't hand-edit generated world data.** Change `tools/world_towns.py` and regenerate, so the generator stays the source of truth. Regional start worlds are assembled there from real-town source packs.
10. **Keep changes small and focused.** One backlog task per change, with a clear commit message.

## Voice (for any text the player sees)

Short, declarative, a touch dry: like a kit-man's notebook, not a hype video. Sentence case. ✅ "Off the post. Aimed 9 cm inside." ❌ "OMG what a shot!!"
