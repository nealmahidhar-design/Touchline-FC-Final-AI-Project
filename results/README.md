# results/

Raw evaluation records. One JSON file per run, never edited after it's written. Results are judged against the standards in [`SPEC.md` §5](../SPEC.md#5-evaluation).

## File name

`YYYY-MM-DD_<scenario>_<condition>_run<n>_<commit>.json`, for example `2026-12-05_S1_C_run3_a1b2c3d.json`

## Fields

```json
{
  "scenario": "S1",
  "condition": "C",
  "run": 3,
  "date": "2026-12-05T14:02:11Z",
  "commit": "a1b2c3d",
  "status": "ok | blocked | error",
  "blocked_reason": null,
  "model": { "name": "claude-haiku-5-5", "temperature": 0.7, "max_tokens": 600 },
  "inputs": {
    "decision": "Sell Iversen to Bodø for €140K?",
    "state_snapshot_hash": "…",
    "events_sent": ["E41", "E42", "…"],
    "prompt_version": "advisor-v1"
  },
  "raw_output": "…exact text returned by the model…",
  "parsed": { "facts": [], "advice": [], "action": null },
  "checker": {
    "facts": [{ "text": "…", "cites": ["E41"], "verdict": "pass | fail", "reason": "…" }],
    "action": { "type": "…", "valid": true, "reason": "…" },
    "words": 96
  },
  "judge": { "model": "…", "score": 4, "rationale": "…" },
  "timing_ms": 2140,
  "usage": { "input_tokens": 0, "output_tokens": 0 },
  "price_note": "price per million tokens on the test date, with source"
}
```

## Summaries

The harness also writes `summary_<date>_<commit>.md`. It holds one table per criterion: each condition's result against its standard, and the number of runs behind each figure. Blocked runs are counted and listed separately, never dropped.
