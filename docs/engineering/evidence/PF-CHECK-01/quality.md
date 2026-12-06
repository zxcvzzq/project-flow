# PF-CHECK-01 quality record (builder side)

Status: builder-measured facts for independent review. Setup baseline **S** = `5c7d3127f288110f6073771117db932a000651d9`; delivery object **D** = `facts.head` in `docs/engineering/tasks/交付-PF-CHECK-01.md`. This file is committed inside D; it contains no self-referential D SHA.

## Required commands and exit codes

All commands were run from the repository root on Node `v24.14.1`, with no network.

| # | Command | Exit | Measured output |
|---|---|---|---|
| 1 | `npm run typecheck` | 0 | `> tsc --noEmit`; no diagnostics |
| 2 | `node --test tests/check-contract.test.ts tests/check-provenance.test.ts tests/receipt.test.ts tests/check-return.test.ts` | 0 | `tests 73`, `pass 73`, `fail 0`, `cancelled 0`, `skipped 0`, `todo 0`, `duration_ms 14273.878042` |
| 3 | `node --test tests/task-package-core.test.ts tests/task-package.test.ts tests/dispatch.test.ts tests/run.test.ts` | 0 | `tests 84`, `pass 84`, `fail 0`, `cancelled 0`, `skipped 0`, `todo 0`, `duration_ms 12165.381208` |
| 4 | `npm test` (full entry) | 0 | `tests 1098`, `pass 1098`, `fail 0`, `cancelled 0`, `skipped 0`, `todo 0`, `duration_ms 116915.28225` |
| 5 | `npm run docs:check` | 0 | `文档校验通过（启动包 v4.6，工具 0.1.0）。` |
| 6 | `npm run check` (typecheck + full test) | 0 | typecheck clean; `tests 1098`, `pass 1098`, `fail 0`, `duration_ms 119169.880917` |
| 7 | `git diff --check` | 0 | no whitespace errors |
| 8 | `PF_ROOT="$PWD" bash docs/engineering/evidence/PF-CHECK-01/fixtures/bad-mode-probe.sh` | 0 | `dispatch exit=2`, `run exit=2` (both name `evidenceMode`), `BAD-MODE: no prompt, output file, executor sentinel or runner ledger` |
| 9 | `node tests/fixtures/pf-eff-calibration/score.mjs --findings=docs/engineering/evidence/PF-CHECK-01/fixtures/cal-correct.json --pretty` | 0 | `confusion {tp:3,fn:0,tn:3,fp:0}`, sensitivity/specificity 1, FP/FN `[]` |
| 10 | `node tests/fixtures/pf-eff-calibration/score.mjs --findings=docs/engineering/evidence/PF-CHECK-01/fixtures/cal-mixed.json --pretty` | 1 (expected mismatch) | `confusion {tp:2,fn:1,tn:2,fp:1}`, FP `["CAL-05"]`, FN `["CAL-06"]` |

The first targeted group was 72 tests at the start of this continuation; the C5 receipt-chain exercise was added and the same command now reports 73. The full suite was 1097 before that addition and 1098 after; both numbers are recorded so the growth is auditable.

## Red before green

- **Red.** `C5 RECEIPT-CHAIN` commits a `pending_review/unverified` stage receipt after D with no independent source. The real CLI `check-return --base=S --json` returns **exit 1**, keeps both rows `pending_review/unverified`, and emits a CR-15/CR-16 finding. The same behavior is what the real stage receipt observes.
- **Green.** In the same temporary repository, after the closed independent manifest and review records exist and only the receipt is changed/committed, the same command returns **exit 0** with `summary.errors=0` and both rows `pass/independent`. A subsequent non-receipt commit after D returns **exit 1** with `FACT-03` naming `src/extra.ts`.

The test asserts these three statuses directly (`stageRes.status === 1`, `finalRes.status === 0`, `staleRes.status === 1`); the test process exits 0 only when all three assertions hold.

## Design document alignment

`docs/DESIGN.md` was updated in the same D:

- `§6.2.1 Optional check_contract (PF-CHECK-01)` — schema, strict parser, early exit 2, deterministic brief, no mandatory seal, `facts.head` setup binding.
- `§6.3.1 Formal ## 检查结果 and ## 交付事实` — strict sections, state/outcome table, two-phase close-out, out-of-repo provenance root, `conflict` vs `unverified`, legacy leniency.
- `§7 check-return rule list` — CR-14/15/16/17 rows and formal implementation status/`checkCoverage`.
- `§16 Change log` — `v0.44` entry summarizing the same behavior.

## Changed paths relative to S (`git diff --name-only S..D`, receipt excluded)

Exactly 16 paths, all inside the task package `allowed_paths`:

1. `src/core/check-contract.ts` (new: pure contract parse + CR-14/CR-15)
2. `src/core/check-provenance.ts` (new: pure CR-16/CR-17 + coverage)
3. `src/core/task-package.ts` (strict optional `check_contract` wiring)
4. `src/core/receipt.ts` (strict formal section/result parsing)
5. `src/commands/check-return.ts` (setup binding, Git blob reads, formal orchestration, coverage report)
6. `src/core/brief.ts` (`## Check contract` rendering)
7. `tests/check-contract.test.ts` (parser, cross-entry, B01–B08/B14–B16, G01–G02, C5)
8. `tests/check-provenance.test.ts` (B09–B13, G03–G06, source trust)
9. `tests/receipt.test.ts` (formal/legacy receipt parsing)
10. `docs/DESIGN.md`
11. `docs/engineering/evidence/PF-CHECK-01/observations.json`
12. `docs/engineering/evidence/PF-CHECK-01/matrix.md`
13. `docs/engineering/evidence/PF-CHECK-01/quality.md`
14. `docs/engineering/evidence/PF-CHECK-01/fixtures/bad-mode-probe.sh`
15. `docs/engineering/evidence/PF-CHECK-01/fixtures/cal-correct.json`
16. `docs/engineering/evidence/PF-CHECK-01/fixtures/cal-mixed.json`

The receipt `docs/engineering/tasks/交付-PF-CHECK-01.md` is committed after D and is excluded from `facts.changedCount`, matching the FACT-03/FACT-04 receipt exclusion.

## Scope and red-line evidence

- No path outside the allowed list was changed; no forbidden path (`gate.json`, `package.json`, `src/cli.ts`, `src/core/rules.ts`, `src/core/agent-runs.ts`, `src/commands/managed-job.ts`, plans/review/ledger/history evidence, `docs/kit`, KIE) was touched. `git status --porcelain` before D contains only the 16 paths above plus the not-yet-created receipt.
- No runner ledger, quota ledger or historical evidence file was written or edited. The C5/G-series fixtures use temporary repositories and isolated `FLOW_HOME` directories; all fixture actors are synthetic.
- `git diff --check` exits 0; `git diff --check S` is recorded after D.
- No gate, push, production or KIE action was performed.

## Residual (not builder-verifiable)

- Independent review records, the source inventory and the final `check-return` sign-off are pending; the stage receipt is `READY_FOR_REVIEW`.
- The formal result rows remain `pending_review/unverified` until `dsh-audit`/`grok-47-ro` and lead replace them with real `executedBy`/`reviewRef` values in a receipt-only commit.
- The PF-EFF-07 replay is scorer-side and unblinded; the independent blind pass is still a lead-side obligation.
