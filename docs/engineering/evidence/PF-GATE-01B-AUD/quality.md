# PF-GATE-01B-AUD · C5 LEGACY-REGRESSION and clean-D quality

Binding: A=`f64d604f199c19391e5c41e3f59bc24aa446bccd`, D=`4ddff18fb9eda8c7a0c45442a59d9815c789f610`, R=`ca68843da1cb6bbae20fd74d8b16f25fc2609736`. Raw: `raw/legacy-records.json`, `raw/quality-summary.json`, `raw/c5-*.log|exit`, `raw/paths-*.txt`, `raw/c5-red-D-tests-on-A.log`.

## A/D legacy comparison (no `formal` block)

`fixtures/probe-legacy.mjs` rebuilds an identical fixture at `/tmp/pf-audit/legacy-fixture` for A and D (same path, same config bytes, same environment, same deterministic commit dates; both heads were byte-identical: `sameHead=true`). It runs the real CLI from `/tmp/pf-audit/baseA` and `/tmp/pf-audit/baseD`. Masking is limited to the checkout prefix inside `argv` and the dynamic fields `runId`, `ranAt`, `ts`, `durationMs`; nothing else is replaced.

| Case | A exit | D exit | stdout | stderr | report | run log | sentinels |
|---|---:|---:|---|---|---|---|---|
| normal-human | 0 | 0 | identical | identical | identical | identical | identical |
| normal-json | 0 | 0 | identical | identical | identical | identical | identical |
| dry-run-json | 0 | 0 | identical | identical | no report | no log | identical |
| step-fail-json | 1 | 1 | identical | identical | identical | identical | identical |
| pre-fail-json | 1 | 1 | identical | identical | identical | identical | identical |
| before-drift-json | 1 | 1 | identical | identical | identical | identical | identical |
| bad-config-json | 2 | 2 | identical | identical | no report | no log | identical |

All 7 cases pass; the no-`formal` report/plan has no `formal` key on either side, and no stdout/stderr byte changed outside the masked dynamic fields.

### LEGACY-FIELD comparator

`legacy-records.json.summary.comparator`: the same canonical comparator returns `equalBefore=true` on the two identical D JSON objects; after injecting `formal:null` into only the report copy it returns `equalAfter=false`, `verdict="detected"`. The comparator is therefore sensitive to exactly the field class the criterion names.

## Quality commands on a real clean D Git checkout

`/tmp/pf-audit/cloneD` is a real Git clone with `HEAD=4ddff18fb9eda8c7a0c45442a59d9815c789f610` and tracked tree clean (the only untracked entry was the `node_modules` symlink adapter; no tracked file differs). Commands were run serially:

| Command | Exit | Counts / output | Raw |
|---|---:|---|---|
| `node --test tests/gate-formal.test.ts` | 0 | 23 tests / 23 pass / 0 fail | `raw/c5-real-gate-formal.log` |
| `node --test tests/gate.test.ts tests/gate-environment.test.ts tests/doctor-gate.test.ts tests/run-log.test.ts` | 0 | 35 / 35 / 0 | `raw/c5-real-gate-targeted.log` |
| `npm run typecheck` | 0 | `tsc --noEmit` | `raw/c5-real-typecheck.log` |
| `npm run build` | 0 | `build-info：project-flow@0.1.0 4ddff18fb9ed` | `raw/c5-real-build.log` |
| `npm test` | 0 | 1152 / 1152 / 0 | `raw/c5-real-npmtest.log` |
| `npm run docs:check` | 0 | `文档校验通过（启动包 v4.6，工具 0.1.0）` | `raw/c5-real-docscheck.log` |
| `npm run check` | 0 | 1152 / 1152 / 0 | `raw/c5-real-npmcheck.log` |
| `git diff --check` / `git diff --cached --check` / `git diff --check A D` | 0 / 0 / 0 | no whitespace errors | `raw/c5-repo-diff-check.log`, `raw/c5-repo-diff-cached-check.log`, `raw/c5-range-diff-check.log` |

The builder's claims 23/23, 35/35 and 1152/1152 are therefore reproduced. The former 1152/1151 figure in the builder's receipt is not the tested denominator here; the real D checkout is 1152/1152.

### First failure and rerun (kept, not hidden)

The first `npm test` was run in `/tmp/pf-audit/baseD`, a `git archive` export **without `.git`**. It exited 1 with 1152 tests / 1151 pass / 1 fail: `tests/mcp-server.test.ts:123` expected `audit status.drift` to be boolean, but `flow audit status` returned `drift:null` because there was no Git HEAD (`raw/c5-npmtest.log`, `raw/c5-npmtest.exit`). This is an environment difference, not a D behavior difference. The same command was rerun in the real `cloneD` real Git checkout and passed 1152/1152 (`raw/c5-real-npmtest.log`). The audit reports the failed first run rather than deleting it.

## Red-before-green

Real pair, both raw logs:

- **Red**: `node --test tests/gate-formal.test.ts` with the D test file against **A** source → exit 1, 23 tests / 3 pass / 20 fail; first assertion `Unknown option '--formal'` (`raw/c5-red-D-tests-on-A.log`, `raw/c5-red-D-tests-on-A.exit`).
- **Green**: the same test file against **D** → exit 0, 23 / 23 / 0 (`raw/c5-real-gate-formal.log`).

The builder's `red-before-green.txt` second stage (23 tests / 3 pass / 20 fail) is thus independently reproduced. Its earlier 18-test stage is a different test-file version and is not used as the audit denominator.

## Write-set and receipt diff

- `A..D`: **22** paths (`raw/paths-A-D.txt`), exactly the builder receipt's `facts.changedCount=22`; all are inside the builder `allowed_paths` (three `src/*`, one `tests/*`, `docs/DESIGN.md`, the `docs/engineering/evidence/PF-GATE-01B/**` tree, `GEN-PF-GATE-01B.md`). None is in a builder `forbidden_paths` entry.
- `D..R`: **1** path, only `docs/engineering/tasks/交付-PF-GATE-01B.md` (`raw/paths-D-R.txt`).
- `D..U`: **2** paths, only the audit task package and task book (`raw/paths-D-U.txt`).
- The receipt's `facts.base=A`, `facts.head=D`, `changedCount=22`, six `objectVersion=D` and all eight declared evidence blobs match the Git objects (`provenance.md`).

## Verdict

`LEGACY-REGRESSION` / C5: **Met**. The no-`formal` bytes/behavior are identical across A and D after the declared minimal mask, the comparator detects an injected `formal` field, the quality commands all pass on a real clean D checkout, and the write set/receipt scope matches the frozen objects. The only failed run was a git-archive environment artifact, preserved with its cause and its successful rerun.
