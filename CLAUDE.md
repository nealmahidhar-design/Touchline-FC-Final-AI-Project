# CLAUDE.md — working on Touchline

You're working on my AI 1010 final project: an AI assistant manager with institutional memory, added to *Touchline*, a browser soccer management game. Code rules for the whole repo are in @AGENTS.md. This file adds how the project is run.

## Before you start

1. Read `SPEC.md`. It defines the user, the behaviour, the boundaries, the criteria and standards, and the acceptance criteria. If a request conflicts with it, stop and say so. Don't build around it.
2. Work only on an open GitHub issue, one at a time. The issue gives the goal, context, acceptance criteria and a boundary (what you must not change). If an issue has no boundary or acceptance criteria, ask for them before starting.
3. If you're asked to loop toward an objective, the issue states the objective, how progress is judged, and when to stop. Stop when it says to, even if you think one more try would work.

## Rules that protect the evaluation

- **Never edit the graders while improving the solution.** On advisor, prompt or proxy work, you may not change:
  - `tests/scenarios/`, `tests/checker*`, `tests/judge*`;
  - anything in `results/`;
  - the criteria and standards table in `SPEC.md`.

  Those change only through their own issue, with the reason recorded in SPEC.md's revision log.
- **Record runs honestly.** A run that couldn't complete (API down, timeout, missing key) is recorded as `blocked`, never as a pass. Don't describe an untested capability as working.
- **Judge the result, not your report.** Check outcomes by running the harness on the actual solution, not by reading your own code or summary.
- **Keep earlier evidence.** Never delete or overwrite an old result file; write a new one.

## Result files

Every evaluation run writes one JSON file to `results/`. See `results/README.md` for the format. Each file names:
- its inputs (scenario, condition, run number);
- the commit it ran against (`git rev-parse --short HEAD`, with `-dirty` if there are uncommitted changes);
- the model and settings;
- the raw model output, the checker's verdict per fact, timing and token usage.

## The AI feature's hard rules (from SPEC.md §2 and §4)

- The model may state as fact only what the game's records or current state support, and it cites them by event id or state field.
- The model never changes game state. It can propose one action from the fixed list, and the engine validates it.
- No real-world football knowledge in answers: no real players, clubs or results.
- The API key lives only in `.env`, read by the local proxy. Never commit it, never send it to the browser, never print it.
- If the AI fails, the game falls back to the labelled template advice. It never crashes or blocks.

## Commits

- One issue per change. The message says what changed and ends with `Closes #N` when it completes the issue. Leave unresolved issues open.
- Run `npm test` before committing. All checks must pass, or the commit message says plainly which check fails and why.
