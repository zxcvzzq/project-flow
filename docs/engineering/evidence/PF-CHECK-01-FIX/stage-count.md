# PF-CHECK-01 stage replay count (C3 / F-03)

## Objects and cutoff

| Item | Value |
|---|---|
| Original stage receipt | `R=90e2a18eb84a80e2a882cc9581668cdbfd9c4bdb` (`docs/engineering/tasks/交付-PF-CHECK-01.md`, line 59 says 15 errors) |
| Original setup | `S=5c7d3127f288110f6073771117db932a000651d9` |
| Repair start | `907f9ec29892046ba874f83509ac45f09a16aae2` |
| Archived audit object | `619b9de` (mechanical commit of the auditor artifacts; the receipt was not rewritten) |
| Archived six-row report | `docs/engineering/evidence/PF-CHECK-01-AUD/raw/stage-checkreturn-real-ledger.json` |
| Earlier archived report | `docs/engineering/evidence/PF-CHECK-01-AUD/raw/stage-checkreturn.json` (10 errors, 0 attempts considered) |

The original collection command was run in the `R` checkout with an isolated `FLOW_HOME`
whose `agent-runs.jsonl` was a copy of the then-current real ledger:

```
node src/cli.ts check-return --repo=. \
  --task=docs/engineering/tasks/PF-CHECK-01.task.json \
  --receipt=docs/engineering/tasks/交付-PF-CHECK-01.md \
  --base=5c7d3127f288110f6073771117db932a000651d9 --json
```

**Collection cutoff.** The count is the post-exit six-row replay: the successful DSH attempt
`57c0d058-d050-4a59-b597-cacd53b6dfbd` is appended to `agent-runs.jsonl` after the builder
process exits, so it is absent from the earlier five-row snapshot (the receipt's 15) and present
in the archived six-row replay (16). The archived file's first line is the JSON report and its
last line is the collector's `EXIT=1`; the report itself is unchanged from the audit artifact.

## Replay verification (executed in the FIX tree)

```
PF_STAGE_RAW=docs/engineering/evidence/PF-CHECK-01-AUD/raw/stage-checkreturn-real-ledger.json
git show "619b9de:$PF_STAGE_RAW" | sed -n '1p' | jq -e '
  def countfinding($r; $s): [.findings[] | select(.rule == $r and .severity == $s)] | length;
  .summary.errors == 16 and .summary.warnings == 1
  and countfinding("CR-15"; "error") == 9
  and countfinding("CR-17"; "error") == 7
  and countfinding("CR-12"; "warning") == 1
  and (.checkCoverage.attemptsConsidered | length) == 6
  and any(.checkCoverage.attemptsConsidered[]; (.attemptKey | contains("57c0d058")) and .exitCode == 0)
  and any(.findings[]; .rule == "CR-17" and (.message | contains("57c0d058")))'
test "$(git show "619b9de:$PF_STAGE_RAW" | tail -n 1)" = 'EXIT=1'
```

Observed: `jq -e` printed `true` and the second test exited 0 (both conditions held).

## Result

| Metric | Value |
|---|---|
| Exit code | `1` |
| `summary.errors` | `16` |
| `summary.warnings` | `1` |
| CR-15 errors | `9` (nine `pending_review` rows) |
| CR-17 errors | `7` |
| CR-12 warnings | `1` (the receipt lists itself in `## 变更文件`) |
| `checkCoverage.attemptsConsidered` | `6` |

The six attempts considered are:

| attemptKey | role | exitCode | failure |
|---|---|---|---|
| `PF-CHECK-01:5c7bc251-4069-4e16-964b-6076163b1b53:1` | builder | 1 | other |
| `PF-CHECK-01:870775ba-a5b4-4aba-a3a3-276ea47485d2:1` | builder | 1 | auth |
| `PF-CHECK-01:3eae662d-eeb6-494f-8012-7ee2358f1f09:1` | builder | 0 | other |
| `PF-CHECK-01:097908cc-3e45-4f61-a4b0-798b3943d973:1` | builder | 3 | quota |
| `PF-CHECK-01:097908cc-3e45-4f61-a4b0-798b3943d973:2` | builder | 0 | other |
| `PF-CHECK-01:57c0d058-d050-4a59-b597-cacd53b6dfbd:1` | builder | 0 | none |

The seventh CR-17 error is the ledger attempt missing from the provenance manifest:

```
dispatch ledger attempt (PF-CHECK-01:57c0d058-d050-4a59-b597-cacd53b6dfbd:1,
role=builder, model=deepseek-v4-flash) is missing from provenance manifest
```

The other six CR-17 errors are one unavailable-manifest finding plus the five earlier attempt rows
missing from the provenance manifest; the seventh is `57c0d058` itself.

## Interpretation

- The original 15 is not wrong for its cutoff: it is the five-row count before the successful
  DSH attempt was appended.
- The six-row post-exit count is **16 errors = 9 CR-15 + 7 CR-17**, plus **1 CR-12 warning**,
  exit `1`. The warning is not an error and is not included in 16.
- 16 is the stage-replay count, **not** the FIX acceptance result. The FIX batch's own
  `check-return` result is recorded separately.
- The old receipt (`R`) and the historical audit originals under
  `docs/engineering/evidence/PF-CHECK-01-AUD/` were read via the Git object only; this FIX
  batch did not modify them.
