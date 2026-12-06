# PF-GATE-01B-AUD · C1/C2 independent reconstruction (checks)

- Auditor: DSH session `session-0cd4e3ba-75f9-46b6-ae45-d3d3c561f5cb`, root name `lead`, model `deepseek-flash`, workspace-write.
- Fixed objects: A=`f64d604f199c19391e5c41e3f59bc24aa446bccd`, D=`4ddff18fb9eda8c7a0c45442a59d9815c789f610`, R=`ca68843da1cb6bbae20fd74d8b16f25fc2609736`, U=`151193a7ed5745aaeabb54d66f7e62a428e4f520`.
- Method: auditor-written driver `fixtures/probe-formal.mjs` builds synthetic Git repositories and synthetic approvals/archives **outside** those repositories, invokes the real CLI (`node <D>/src/cli.ts gate ...`) as a child process, and records process exit, signal, stdout, stderr, before/after file digests, sentinels, report, run log and archive tree. Builder observations were not used as the source of any pass/fail row.
- Raw originals: `raw/formal-probe.json` (67 records, full stdout/stderr/snapshots), `raw/formal-probe.log` (one line per record), `raw/quality-summary.json`.
- Environment: macOS 27.2.1 arm64, Node v24.14.1, npm 11.11.0, Git 2.34.0, uid 501. Fixtures live under `$TMPDIR/pf-gate01b-aud-work`; `FLOW_RUN_ID` is removed unless explicitly injected.

## Index

| criterionId | checkId | CONTROL / counterexample | stepId/runId or fixture | original | opinion |
|---|---|---|---|---|---|
| C1 | APPROVAL-BINDING | CONTROL-VALID; 34 preflight negatives + MID-RUN-DRIFT + 3 post-sign verify + pre-existing snapshot | `raw/formal-probe.json` records `C1-*`; runIds are per-record `runId`; fixture bases under `raw/formal-probe.json` `.fixture` | `raw/formal-probe.json`, `raw/formal-probe.log` | **Not met**: all listed bindings reject as specified, but an invalid `--report` path is only detected after the environment check and every approved step ran (F-01). |
| C2 | CASE-EXECUTION | CONTROL EXPECTED-NONZERO; WRONG-EXIT; TIMEOUT; ENV-FAIL-PRE; ENV-FAIL-MID; direct `reconcileFormalCases` | records `C2-*`; fixture bases in each record | `raw/formal-probe.json` | **Met**: expected non-zero passes; first mismatch is exit 1 with later steps skipped; timeout is `exitCode:null`; environment failures keep the exact executed/skipped range; no success credential. |
| C3 | ARCHIVE-VERIFY | success/repeat/read-only/tamper/storage/concurrency | see `archive.md` | `raw/formal-probe.json` records `C3-*` | **Met** (see `archive.md`). |

## C1 · APPROVAL-BINDING

### Control and sentinel proof

`C1-CONTROL-VALID` (valid approval, environment pre-check, two approved steps) exits 0 and writes a credential; after the run `checkSentinel` exists (environment check actually ran) and `stepTrace` contains `first\nsecond\n` (both step processes actually started). The control is the paired baseline for the negative rows below.

### Negative matrix (each row changes one condition from the control)

| ID | Single change | Expected | Actual | Diagnostic observed | Side effects vs control | Verdict |
|---|---|---|---|---|---|---|
| `C1-SHORT-CASES` | config and approval both cover only step 1 of 2 | 2 | 2 | `formal.cases has 1 row(s) but gate.json has 2 step(s); missing step(s): second` | none | pass |
| `C1-APPROVAL-SHORT` | approval has 1 row, config has 2 | 2 | 2 | `formal.cases has 2 row(s) but the approval has 1` | none | pass |
| `C1-APPROVAL-EXTRA` | approval has 3 rows, config 2 | 2 | 2 | `formal.cases has 2 row(s) but the approval has 3` | none | pass |
| `C1-APPROVAL-DUPLICATE` | two approval rows name step 1 | 2 | 2 | `duplicate stepId` | none | pass |
| `C1-APPROVAL-DANGLING` | row 2 names `ghost` instead of `second` | 2 | 2 | `case row 2 differs` | none | pass |
| `C1-APPROVAL-REORDER` | rows swapped to `second,first` | 2 | 2 | `case row 1 differs` | none | pass |
| `C1-APPROVAL-MISATTACH` | same step order but `checkId/caseId` attached to the other step | 2 | 2 | `case row 1 differs` | none | pass |
| `C1-SEAT-MISMATCH` | approval approver differs from config | 2 | 2 | `approval seats do not match formal config` | none | pass |
| `C1-ENV-ID-MISMATCH` | approval `environmentId` differs | 2 | 2 | `does not match environment.id` | none | pass |
| `C1-HEAD-MISMATCH` | approval head from baseline, a later clean commit checked out | 2 | 2 | `approval.head does not match the current HEAD` | none | pass |
| `C1-CONFIG-MISMATCH` | config bytes changed (external config, repo stays clean) | 2 | 2 | `approval.configHash does not match the current config bytes` | none | pass |
| `C1-OBJECT-MISMATCH` | approved object digest is `a*64` | 2 | 2 | `current bytes are ... not the approved` | none | pass |
| `C1-OBJECT-ESCAPE` | approved object is a symlink to a file outside the repo | 2 | 2 | `resolves outside the repository` | none | pass |
| `C1-OBJECT-DUPLICATE` | same object path listed twice | 2 | 2 | `listed more than once` | none | pass |
| `C1-IN-REPO-APPROVAL` | approval file placed in the repo | 2 | 2 | `must be outside the repository` | none | pass |
| `C1-SYMLINK-APPROVAL` | out-of-repo symlink resolves to an in-repo approval | 2 | 2 | `must be outside the repository` | none | pass |
| `C1-IN-REPO-ARCHIVE` | `formal.archiveDir` points inside the repo | 2 | 2 | `must be outside the repository` | none | pass |
| `C1-STALE-RUN-DIR` | `archive/<runId>/` pre-exists with a sentinel | 2 | 2 | `already has an archive target` | none; pre-existing bytes unchanged | pass |
| `C1-STALE-RUN-INDEX` | valid index row already names the runId, no directory | 2 | 2 | `already exists in the archive index` | none | pass |
| `C1-STALE-RUN-LOG` | valid run-log record already names the runId | 2 | 2 | `already present in the run log` | none | pass |
| `C1-PORCELAIN-DRIFT-A/B` | two dirty trees with identical `M guard.txt` porcelain text, different bytes | 2 / 2 | 2 / 2 | `the worktree is dirty` | none | pass |
| `C1-PROTECTED-REPORT-CONFIG` | `--report` = tracked `gate.json` | 2 | 2 | `may not point at a protected formal input` | none | pass |
| `C1-PROTECTED-REPORT-APPROVAL` | `--report` = approval file | 2 | 2 | same | none | pass |
| `C1-PROTECTED-REPORT-ARCHIVE` | `--report` = `archive/evidence.json` | 2 | 2 | `may not point inside the formal archive` | none | pass |
| `C1-FLOW-RUN-ID-MISMATCH` | explicit `FLOW_RUN_ID=deadbeef` | 2 | 2 | `does not match approval.runId` | none | pass |
| `C1-NO-ENVIRONMENT` | config has no environment block | 2 | 2 | `requires an environment block` | none | pass |
| `C1-NO-FORMAL` | config has no formal block | 2 | 2 | `gate config has no formal block` | none | pass |
| `C1-APPROVAL-MISSING` | approval file absent | 2 | 2 | `cannot be read` | none | pass |
| `C1-APPROVAL-IS-DIR` | approval path is a directory | 2 | 2 | `is not a regular file` | none | pass |
| `C1-ARCHIVE-MISSING` | archive directory absent | 2 | 2 | `cannot be read` | none | pass |
| `C1-DIR-SUBDIR` | `--dir` is a subdirectory of the Git root | 2 | 2 | `Git repository root` | none | pass |
| `C1-REPORT-IS-DIR` | `--report` points at an existing directory | 2 | 2 | `Report path is a directory, not a file.` | **environment check + both steps ran** (`checkSentinel`, `stepTrace` changed) | **fail** |
| `C1-REPORT-PARENT-FILE` | `--report` parent is an ordinary file | 2 | 2 | `Failed to create the report directory.` | **environment check + both steps ran** | **fail** |

"Side effects: none" means the preflight-negative run left `checkSentinel`, `stepTrace`, report, run log, archive tree and Git status byte-identical; 39 of 41 zero-side-effect cases passed this check (the two exceptions are above).

### Pre-existing report/log/archive/index

`C1-PREEXISTING-SNAPSHOT`: a first valid run produced a credential, report, run log, archive run directory and one index row. A second approval then carried `head=000...`; preflight exited 2 with `approval.head does not match the current HEAD`, and the complete tree (report, run log, archive, index) stayed byte-identical (`existingArtifactsByteIdentical=true`). This is the required "old report/log/archive/index unchanged" witness.

### Porcelain drift

`C1-PORCELAIN-DRIFT-A/B`: both dirty states produced exactly `M guard.txt`; the file bytes hashed to `5cb41c22…` and `1aac08e4…` respectively (`sameText=true, differentBytes=true`). Both runs exited 2 with `the worktree is dirty` and no side effect, so a porcelain string is not treated as content identity.

### Mid-run object drift

`C1-MID-RUN-DRIFT`: step 1 rewrites the approved `guard.txt`; both steps run; the pre-sign re-check (`src/commands/gate.ts:1438`, after the report/run log write at `:1417-1418`) exits 2 with `approved object "guard.txt" changed during the run`. The report exists, the run log exists, and `credential.json` is absent. This is the actual rejection stage, not preflight.

## Finding F-01 (P1) · invalid `--report` path executes the approved steps

- Location: `src/commands/gate.ts:1005-1030` (preflight only compares the report path with protected paths; it never requires the report path to be an ordinary file or its parent to be a directory), `src/commands/gate.ts:1386` (`executeGateWithEnvironment`), `src/commands/gate.ts:1417` (`writeReportText` after execution), `src/commands/gate.ts:475` / `:485` (directory/parent errors detected only at write time).
- Fact: `C1-REPORT-IS-DIR` and `C1-REPORT-PARENT-FILE` both exit 2, but the environment check sentinel and both step process traces exist after the failed command; the report is not written.
- Impact: the delivered C1 statement "输入错误 exit 2，环境检查、步骤、报告、运行日志和凭据均零新增或改写" and `docs/DESIGN.md:426`'s "Any failure ... writes no environment call, step ..." do not hold for this input class. A typo or hostile `--report` path can execute the approved commands without leaving the ordinary report.
- Recommendation: in `prepareFormalRun`, reject an existing non-file report path and an existing non-directory parent before `buildGateEnvironment`; add both cases to `tests/gate-formal.test.ts`. A final permission failure at write time remains an unavoidable storage error, but type errors are preflight-checkable.

## C2 · CASE-EXECUTION

| ID | Single change | Expected | Actual | Observed facts | Credential | Verdict |
|---|---|---|---|---|---|---|
| `C2-EXPECTED-NONZERO` | 3 steps exit `0,1,0`; approval expects `0,1,0` | 0 | 0 | report steps `passed@0, passed@1, passed@0`; trace all three | written | pass |
| `C2-WRONG-EXIT` | second actually exits 0; approval still expects 1 | 1 | 1 | report `passed@0, failed@0, skipped@null`; trace `first,second` only; `credentialExists=false` | absent | pass |
| `C2-TIMEOUT` | first sleeps 5 s with `timeoutMs=300` | 1 | 1 | first `failed@null`, second `skipped@null`; trace `slow` only; no credential | absent | pass |
| `C2-ENV-FAIL-PRE` | `pre` check exits 1 | 1 | 1 | environment `failed`; both steps `skipped`; `checkSentinel=""`; `stepTrace=""`; no credential | absent | pass |
| `C2-ENV-FAIL-MID` | `recheckBeforeEachStep=true`; step 1 creates the marker that makes `before:second` fail | 1 | 1 | checks `pre=passed`, `before:second=failed`; step 1 `passed@0`; step 2 `skipped`; trace `first` only; no credential | absent | pass |

This is the exact executed/skipped range the task asks for: a pre-check failure has no step sentinel; a `before:<stepId>` failure preserves the already-executed step and skips only the guarded suffix.

Note on R wording: the builder receipt's C2 sentence "环境失败 exit 1 且无步骤哨兵" is accurate for the `pre` failure only. A `before:<stepId>` environment failure necessarily keeps the already executed prefix (`C2-ENV-FAIL-MID`: first `passed@0`, second `skipped`, trace `first`); the audit does not read the sentence as covering both stages.

### Same reconciliation function (function return vs probe process vs CLI)

`C2-RECONCILE-FUNCTION` calls `core.reconcileFormalCases` directly (the same function used by signing at `src/commands/gate.ts:1420`):

| Scenario | Function return | Probe process exit | Inner CLI exit |
|---|---|---|---|
| CONTROL (same order/ids/status/exit) | `ok=true`, no mismatches | 0 | n/a (direct function probe) |
| SHORT-RUN (third omitted) | `ok=false`, `missing` step `third` | 1 | separately `C2-WRONG-EXIT` is the CLI-level 1 |
| EXTRA-RUN (fourth observed) | `ok=false`, `extra` step `fourth` | 1 | n/a |
| REORDER | `ok=false`, two `identity` mismatches | 1 | n/a |
| WRONG-IDENTITY | `ok=false`, `identity` at position 2 | 1 | n/a |

The probe process exit is the auditor's minimal wrapper mapping `ok=false` to 1; it is **not** presented as the CLI exit. The CLI-level exit 1 is evidenced by `C2-WRONG-EXIT`, which is the signing path.

`C2-PRINTED-LIST`: one step prints `first executed; second executed; all steps executed` while only one process starts and only `only\n` appears in the trace. The gate signs on the real process result; the printed list is not used as proof of any other step. The audit's minimal invocation unit is therefore the per-step process plus its sentinel, not any self-printed inventory.

## Verdict

- `APPROVAL-BINDING` / C1: **Not met** because of F-01. Every other required binding negative matched its control, pointed at the named field/path, and left the sentinels/report/log/archive/index untouched.
- `CASE-EXECUTION` / C2: **Met**. All observed exits and skipped ranges match the contract; no failing/timeout/environment case produced a credential.
