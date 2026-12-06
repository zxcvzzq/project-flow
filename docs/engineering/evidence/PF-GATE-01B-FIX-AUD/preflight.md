# PF-GATE-01B-FIX-AUD · F-01 independent reconstruction

- Task: `PF-GATE-01B-FIX-AUD`, criterion `F-01` (independent re-review of the FIX `F-01`).
- Fixed objects: `D=4ddff18fb9eda8c7a0c45442a59d9815c789f610` (defective), `A_FIX=6c863dd5791a71621b3365f28ead7b32b29428e9` (setup), `D_FIX=6d7cc6d448ce73882f8959c9187216d5dc38332d` (fixed).
- Environment: macOS arm64, Node `v24.14.1`, npm `11.11.0`, Git available in PATH, uid 501. Two clean clones at `$TMPDIR`-independent paths (`/tmp/pf-gate01b-fixaud.nQ4Ic8/checkouts/{d,d_fix}`), each at the exact commit with no tracked diff before the runs.
- Method: an auditor-written driver (`fixtures/f01.mjs`, 189 lines) runs the **real CLI** (`node <checkout>/src/cli.ts gate ...`) as a child process from each checkout with the **same** fixture builder, sequence and snapshots. Fixtures live outside both checkouts. The driver is not the builder's `tests/gate-formal.test.ts`.
- Raw results: `raw/f01-d.json`, `raw/f01-dfix.json`, `raw/direct-d.json`, `raw/direct-dfix.json`.

## 1. Fixture and sequence

One synthetic Git repository per version, outside the checkout:

- tracked `guard.txt`, `fixture.txt`, `.gitignore`, `docs/README.md` (so `docs` is a real directory);
- two approved steps that append `first\n` / `second\n` to an out-of-repo trace and print their label;
- one environment pre-check that appends to an out-of-repo `check.sentinel` and prints `env-ok`;
- `formal.approvalPath` and `formal.archiveDir` outside the repository; generated approval binds the exact `HEAD`, `configHash`, seats and case rows.

Sequence per version:

1. `LEGAL1` (runId `aaaa0001`, default report path): must sign and seed a real old report, run log, archive directory, one-row index and credential.
2. Commit those seeded artifacts in the fixture repo, so the worktree is clean again and the negative cases are judged by the report type check, not by the dirty check.
3. `NEG-IS-DIR` (runId `bbbb0002`, `--report <repo>/docs`).
4. `NEG-PARENT-FILE` (runId `cccc0003`, `--report <repo>/fixture.txt/child.json`).
5. `LEGAL2` (runId `dddd0004`, default report path): paired legal path must still sign.

For each negative the driver snapshots, immediately before and after: the report target, the report parent, the old report, the run log, the complete archive tree, the index rows, every credential path, the environment sentinel, the step trace, the approval/config bytes, the worktree file digests and `git status --porcelain -uall`.

## 2. Result on D (defective)

| Case | Exit | Diagnostic | Environment sentinel | Step trace | Stable artifacts |
|---|---:|---|---|---|---|
| `NEG-IS-DIR` | 2 | `Report path is a directory, not a file.` / `<repo>/docs` | size `1 → 2` | size `13 → 26` | old report, run log, archive tree `5 → 5`, index `1 → 1` row, credential `1 → 1`, all byte-identical |
| `NEG-PARENT-FILE` | 2 | `Failed to create the report directory.` / `<repo>/fixture.txt/child.json` | size `2 → 3` | size `26 → 39` | same: all stable artifacts byte-identical |
| `LEGAL1` / `LEGAL2` | 0 / 0 | — | written by the environment check | `first\nsecond\n` per run | `1 → 2` index rows, `1 → 2` credentials, `5 → 9` archive entries |

Fact: both inner CLI processes returned exit 2, yet the environment pre-check and both approved steps had already executed (the sentinel and trace grew by exactly one check plus two steps each). This reproduces the original audit's F-01 on the fixed baseline object `D`.

The full-snapshot equality is `false` only because the sentinel/trace grew; `stableArtifactsUnchanged` is `true`: report directory members, old report SHA-256, run-log SHA-256, archive tree, index rows, credential list, approval bytes and config bytes did not change. `git status` stayed empty before and after.

## 3. Result on D_FIX

| Case | Exit | Diagnostic | Environment sentinel | Step trace | Whole snapshot |
|---|---:|---|---|---|---|
| `NEG-IS-DIR` | 2 | `--report path is not a regular file: <repo>/docs` / path `<repo>/docs` | size `1 → 1` | size `13 → 13` | `unchanged=true` |
| `NEG-PARENT-FILE` | 2 | `--report parent path is not a directory: <repo>/fixture.txt` / path `<repo>/fixture.txt/child.json` | size `1 → 1` | size `13 → 13` | `unchanged=true` |
| `LEGAL1` / `LEGAL2` | 0 / 0 | — | the second legal run appended one check | `first\nsecond\n` per legal run | `1 → 2` index rows, `1 → 2` credentials |

Fact: both type diagnostics point at the offending report path/parent; neither negative wrote an environment sentinel byte, a step trace byte, a report, a run-log row, an archive member, an index row or a credential. The complete before/after snapshot is byte-equal, including the old report and the seeded chain. Both legal controls signed, so the paired legal report paths are not broken by the fix.

Note: in the fresh-fixture named test (`FORMAL FIX C1-REPORT-*` on D_FIX, `raw/q1/named-tests.log`) the sentinel and trace are **absent** after each negative because no legal run seeded them; in the seeded fixture above they pre-exist and stay byte-identical. Both forms show the negative writes nothing.

## 4. Which function throws (static call order + direct stack)

`D_FIX` (`src/commands/gate.ts`):

- `prepareFormalRun` spans lines 824–1136; the new type checks are at 1062–1073 (`--report path is not a regular file` / `--report parent path is not a directory`).
- `runGateFormal` calls `const context = prepareFormalRun(options);` at line 1415 and `sanitizedEnv = buildGateEnvironment(...)` at line 1418.
- The only `buildGateEnvironment` call in `src/commands/gate.ts` outside `prepareFormalRun` is the ordinary-gate path at line 583; `prepareFormalRun` itself never calls it.

`D`:

- `prepareFormalRun` spans lines 824–1092 and contains no report-type check (`reportTypeChecks: []`).
- `runGateFormal` calls `prepareFormalRun` at 1371 and `buildGateEnvironment` at 1374; `writeReportText` at line 476 is reached from 1417, after execution.

Direct-call stack witness (`fixtures/direct.mjs` imports the checkout's `runGateFormal` and catches the error; the fixture is clean before the call):

```text
D_FIX:
GateInputError: --report path is not a regular file: <repo>/docs
    at prepareFormalRun (checkouts/d_fix/src/commands/gate.ts:1063:11)
    at Module.runGateFormal (checkouts/d_fix/src/commands/gate.ts:1415:19)

D:
GateInputError: Report path is a directory, not a file.
    at writeReportText (checkouts/d/src/commands/gate.ts:476:13)
    at Module.runGateFormal (checkouts/d/src/commands/gate.ts:1417:3)
```

This is a direct runtime witness (not only an inference from the message) that on D_FIX the type error is thrown from `prepareFormalRun` before `runGateFormal` reaches `buildGateEnvironment`, while on D it is thrown from `writeReportText` after execution.

## 5. Verdict

**Met.** On D the two inner exit-2 counterexamples still execute the environment check and both steps; on D_FIX both diagnostics come from `prepareFormalRun` before `buildGateEnvironment`, neither case changes the environment sentinel, step trace, report target/parent, old report, run log, archive tree, index or credentials, and both paired legal report paths sign.

## 6. Limits

- Both versions were exercised on synthetic Git fixtures only; the real custodian paths, real archive and real approved project were not touched (task red line). C4's independent custodian witness remains a lead/ops item (see `provenance.md`).
- The two counterexamples are exactly `C1-REPORT-IS-DIR` and `C1-REPORT-PARENT-FILE`. Adjacent classes (dangling symlink, FIFO, permission race) were not exercised and are not claimed.
- The driver ran the real CLI with the checkout's own `src/cli.ts`; the builder's `observations.json` was read only for comparison, never used as a pass/fail source.
