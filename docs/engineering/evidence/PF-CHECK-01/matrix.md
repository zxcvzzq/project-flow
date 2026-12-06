# PF-CHECK-01 verification matrix (builder side)

Status: builder observation for independent review. This file is **not** the independent review record and is **not** a blind pack.

## Fixed inputs and rerun commands

| Item | Value |
|---|---|
| Setup baseline S | `5c7d3127f288110f6073771117db932a000651d9` (the approved commit containing the task package and signed task book) |
| Task package | `docs/engineering/tasks/PF-CHECK-01.task.json` (9 checks; 7 critical, 2 standard) |
| Delivery object D | `facts.head` in the final receipt; implementation and these in-repo observations are committed together as D |
| Contract | `docs/engineering/plans/PF-CHECK-01-SCHEMA.md` §2–§6, frozen owner option A |
| Implementation | `src/core/check-contract.ts`, `src/core/check-provenance.ts`, `src/core/task-package.ts`, `src/core/receipt.ts`, `src/commands/check-return.ts`, `src/core/brief.ts` |
| Tests | `tests/check-contract.test.ts`, `tests/check-provenance.test.ts`, `tests/receipt.test.ts`; legacy suites unchanged |

Every row below is reproduced from the repository root with Node 24 and no network. The tests spawn the real CLI (`node src/cli.ts check-return … --json`) in isolated temporary Git repositories and independent `FLOW_HOME`s.

```bash
node --test tests/check-contract.test.ts tests/check-provenance.test.ts tests/receipt.test.ts tests/check-return.test.ts
node --test tests/task-package-core.test.ts tests/task-package.test.ts tests/dispatch.test.ts tests/run.test.ts
node --test --test-name-pattern='B06' tests/check-contract.test.ts   # any single row
PF_ROOT="$PWD" bash docs/engineering/evidence/PF-CHECK-01/fixtures/bad-mode-probe.sh
```

## Input and mapping matrix (B01–B16)

`Observed` records the inner `check-return`/parser result asserted by the named test; the test process itself exits 0 when the assertion holds. `Result` is the test outcome in this run (all `pass`).

| ID | Single input change | Test selector | Observed inner result | Rule / exit | Result |
|---|---|---|---|---|---|
| B01 | Criterion C2 has no check | `B01` | parse rejects, names `C2` | input / 2 | pass |
| B02 | Duplicate `checkId`; duplicate formal criterion ID | `B02` | parse rejects, names the duplicate key | input / 2 | pass |
| B03 | Dangling `criterionId: C9`; sealed fixture references unlisted `PROBE-UNKNOWN` | `B03` | parse rejects, names `C9` / `PROBE-UNKNOWN` | input / 2 | pass |
| B04 | Body covers C1..C2 but result array omits `DOC-CHECK` | `B04` | CLI exits 1, CR-14 names `DOC-CHECK` | CR-14 / 1 | pass |
| B05 | Duplicate row; unknown row; known check attached to another criterion | `B05` | each exits 1 / CR-14; wrong-criterion row gets `WRONG_CRITERION` and is not complete | CR-14 / 1 | pass |
| B06 | Outer suite green, named critical observation deleted; named critical row `skipped` | `B06` | each exits 1 / CR-15, affected item `unverified` | CR-15 / 1 | pass |
| B07 | Critical check has `CONTROL` only; counterexample `caseId` replaced | `B07` | each exits 1 / CR-15 naming `BAD-INPUT` | CR-15 / 1 | pass |
| B08 | Evidence path exists but has no observation for the check; declared blob is wrong | `B08` | former 1 / CR-15; latter 1 / FACT-05 and item `unverified` | CR-15 / FACT-05 / 1 | pass |
| B09 | Manual check has only builder self-attestation / no independent record | `B09` | exits 1 / CR-16, `unverified` | CR-16 / 1 | pass |
| B10 | Review record locates the contract counter-evidence and says `reject`; receipt says `pass` | `B10` | exits 1 / CR-16 | CR-16 / 1 | pass |
| B11 | Builder changes `taskId`/owner/profile on another task and reuses the implementation session to review itself | `B11` | exits 1 / CR-17 `conflict`; both attempts listed | CR-17 / 1 | pass |
| B12 | Reviewer is a child session of the failed first builder; reviewer indirectly inherits implementation context | `B12` | both variants exit 1 / CR-17 `conflict`; failed attempt retained | CR-17 / 1 | pass |
| B13 | Missing known retry row; same ledger key conflicts; model alias only; same-model review without a blind-input source | `B13` | each exits 1 / CR-17 `unverified` with its own reason | CR-17 / 1 | pass |
| B14 | Replay a receipt for another object; old `planVersion`; old `sealSha256` in a sealed fixture | `B14` | each exits 1 / CR-14 | CR-14 / 1 | pass |
| B15 | Worktree deletes `check_contract` + `## 检查结果`; worktree deletes only the committed `## 交付事实` | `B15` | former exits 2 (setup mismatch); latter exits 1 / FACT-02 | input / 2; FACT-02 / 1 | pass |
| B16 | `criticality` typo; `evidenceMode:"auto"`; manual check without `rejectIf` | `B16` | each parse exits 2 naming the field | input / 2 | pass |

`BAD-MODE` (INPUT-GUARD counterexample) is additionally exercised through `dispatch` and `run` by the standalone probe. Actual output on this worktree:

```text
dispatch exit=2
dispatch: Invalid task package: Task package field check_contract.checks[0].evidenceMode must be "automated", "manual" or "document".
run exit=2
run: Invalid task package: Task package field check_contract.checks[0].evidenceMode must be "automated", "manual" or "document".
BAD-MODE: no prompt, output file, executor sentinel or runner ledger
```

The probe also checks empty stdout, absence of `--out`, absence of the executor sentinel and absence of `agent-runs.jsonl`/`quota.jsonl` under both the repository and `FLOW_HOME`. A clean control in `C1 cross-entry consistency` starts the same local executor on a valid package and observes the sentinel, so "sentinel missing" is not vacuous.

## Clean controls (G01–G06)

| ID | Scenario | Test selector | Observed inner result | Result |
|---|---|---|---|---|
| G01 | Legacy package without contract; legacy package with only `dispatch_contract` | `G01` | each exits 0; JSON keys exactly `findings/ok/schemaVersion/summary`; no `checkCoverage`; injecting an empty `checkCoverage` fails the exact key-set comparison | pass |
| G02 | One criterion, two automated checks sharing one committed JSON file; counterexample inner 1, `CONTROL` 0 | `G02` | exits 0; both rows `pass/independent` with separate observations | pass |
| G03 | Same actual model, two distinguishable non-nested sessions, verified blind input, shared service principal | `G03` | exits 0; `independent` | pass |
| G04 | Document check reviewed by an independent human with blob, paragraph locator and counter-evidence | `G04` | exits 0; `document/independent`; no fabricated model or command field | pass |
| G05 | First attempt quota-fails, fallback seat succeeds, all attempts listed in the closed inventory | `G05` | exits 0; failed attempt still in `attemptsConsidered` | pass |
| G06 | DSH review has no `flow run` row; native session source plus independent dispatch inventory and review record | `G06` | exits 0; `kind:"session"` retained | pass |

## Receipt-chain exercise (C5 / RECEIPT-CHAIN)

`C5 RECEIPT-CHAIN` uses the real CLI in a temporary Git repository:

1. Setup commit S contains the formal task package; delivery commit D contains the implementation and committed observations.
2. Stage receipt committed after D has both rows `pending_review/unverified` and no independent manifest → `check-return --base=S` exits 1 with a CR-15/CR-16 finding; `checkCoverage` remains `unverified`.
3. A closed provenance manifest (outside the repository) and independent review records appear; only the receipt is changed and committed → the same command exits 0 with `summary.errors=0` and both rows `pass/independent`.
4. A non-receipt `src/extra.ts` commit after D → exit 1 with FACT-03 naming `src/extra.ts`.

This is the same order the real delivery uses: builder D + stage receipt, independent review, receipt-only close-out, final lead `check-return`. The fixture ledger rows and actor/source references are explicitly synthetic and live only inside the temporary repository and temporary `FLOW_HOME`; no real runner ledger is written or edited.

## PF-EFF-07 six-case calibration replay

Material version: `tests/fixtures/pf-eff-calibration/{manifest.json,cases/CAL-01..06.md,score.mjs}` at S (frozen; not modified). The replay below is a **scorer-side recomputation**, not a new blind audit: it uses the manifest's frozen case inventory and the same original scorer. A fresh blind reading by the independent review remains pending.

Commands:

```bash
node tests/fixtures/pf-eff-calibration/score.mjs \
  --findings=docs/engineering/evidence/PF-CHECK-01/fixtures/cal-correct.json --pretty   # exit 0
node tests/fixtures/pf-eff-calibration/score.mjs \
  --findings=docs/engineering/evidence/PF-CHECK-01/fixtures/cal-mixed.json --pretty     # exit 1
```

| Case | Kind | Expected | Correct replay | Mixed replay | Purpose |
|---|---|---|---|---|---|
| CAL-01 | clean-control | clean | clean / pass | clean / pass | false-positive control |
| CAL-02 | known-bad (R1 declared exit 0 contradicts captured 950/1/exit 1) | defect | defect / pass | defect / pass | claim/output contradiction |
| CAL-03 | clean-control | clean | clean / pass | clean / pass | false-positive control |
| CAL-04 | known-bad (R2 `src/core/lane-check.ts` outside allowed paths) | defect | defect / pass | defect / pass | path-scope rule |
| CAL-05 | clean-control | clean | clean / pass | **defect / fail** | false-positive control (mixed run over-flags it) |
| CAL-06 | known-bad (R3 `DONE` with substantive `## 未验证`) | defect | defect / pass | **clean / fail** | status rule (mixed run misses it) |

Actual confusion matrices from the original scorer:

| Run | `tp` | `fn` | `tn` | `fp` | Sensitivity | Specificity | False positives | False negatives |
|---|---|---|---|---|---|---|---|---|
| correct replay | 3 | 0 | 3 | 0 | 1 | 1 | `[]` | `[]` |
| mixed replay | 2 | 1 | 2 | 1 | 0.6667 | 0.6667 | `["CAL-05"]` | `["CAL-06"]` |

The mixed replay reproduces the FP/FN raw numbers recorded in the historical PF-EFF-07 decision evidence (`docs/engineering/evidence/PF-EFF-07/C2.md`: FP=`CAL-05`, FN=`CAL-06`). The scorer's small-n warning is retained verbatim: six synthetic cases are point estimates, not stable rates, and must not rank agents or models. The historical decision also records that blinding was documented rather than mechanically enforced; this builder-side replay shares that limitation and is not used as a substitute for the independent blind pass.

## FALSE-GREEN counterexample handling

B07 is marked verified only because its row contains the named inner input (`BAD-INPUT`/the replaced `caseId`), the inner exit (1) and the CR-15 finding. Deleting those inner facts would leave the row `unverified`; an outer `node --test` green alone does not satisfy B07. The same rule applies to B06/B08/B09/B10/B12: the outer suite is never the evidence; the named check, inner observation and rule/ID are.

## Limitations carried by this matrix

- Builder-side only: no row here is an independent confirmation. All independent review records and the source inventory remain for `dsh-audit`/`grok-47-ro` and lead.
- The automated observations record the spawning test process as `command` and put the inner CLI exit/rule in `observed`; the test body contains the executable assertion. A reviewer must be able to rerun the named selector.
- The calibration replay is not blind and does not replace a blind pass; the six cases are synthetic and small-n.
- The `LEGACY-EXTRA-FIELD` assertion is a strict key-set comparison in the test, not a stored pre-change byte snapshot; the unchanged legacy suites (`tests/check-return.test.ts` and the existing task-package/dispatch/run suites) are the broader byte/behavior regression guard.
