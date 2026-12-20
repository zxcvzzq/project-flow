# PF-C5-MCP-READ-01 · self-check and command record (C5)

- Actor: isolated builder `c5-mcp-read-builder`; all times UTC, date 2026-12-20.
- Clone: `/private/tmp/pf-c5-mcp-read.WNqBf5/impl/repo`, branch `layout/pf-c5-mcp-read-01`, HEAD/tree still setup S `122fa217584d5fc98f56ba363b251794456758e4` / `5d7ea041b0593802610e8b3ddb78514a5c1b2c02` (parent I `d9ea245c5cad604114c5b77deab113b27fcc78a4`); no commit, reset, checkout or clean was run.
- Frozen inputs: task package sha256 `ad8e9030eca4ba1792941e7586da027ec91cf79814a68cedecc55fdde4320e97`; task book sha256 `2be20e77e5f1ce34121316ace15613bded7ae9437d2f3323c61b9b09f24cf7ef` (both match dispatch); wrapper sha256 `7928643a60bff357cf497c06bb80f280c48e1d064a42a740b8e2b8cf957c5880`; Node v24.14.1; git 2.50.1 (Apple Git-155).
- Boundary log: `/private/tmp/pf-c5-mcp-read.WNqBf5/impl/logs/c5-baseline-check.log` (tail check 12:57:08Z: revocation absent, HEAD/tree/branch unchanged, wrapper/input hashes match, `flow-c5-mcp-*` leftovers in TMPDIR = 0, run-root entries = 0).

## Commands, exits, pass/fail/skip counts

All node/git commands were invoked through `/private/tmp/pf-c5-mcp-read.WNqBf5/impl/env/pf-env`; log files are outside the repo in `impl/logs/` (0700 parent).

| # | Command (cwd = clone) | Exit | Counts / key output | Log |
|---|---|---|---|---|
| 1 | `node --test tests/c5-mcp-read.test.ts` (first) | 1 | tests 1 / pass 0 / fail 1 / skip 0 — TS parameter property syntax rejected by strip-only mode | `c5-test-first.log` |
| 2 | same | 1 | tests 3 / pass 2 / fail 1 / skip 0 — C3 wording assertion `不接受` vs actual `不被 … 接受` | `c5-test-run2.log` |
| 3 | same | 1 | tests 3 / pass 2 / fail 1 / skip 0 — C3 incorrectly expected `snapshotStale=false` while using snapshot A after B | `c5-test-run3.log` |
| 4 | same | 0 | tests 3 / pass 3 / fail 0 / skip 0 (duration 29260 ms) | `c5-test-run4.log` |
| 5 | `node --test tests/mcp-server.test.ts tests/observatory-detail.test.ts tests/project-status.test.ts tests/project-status-core.test.ts` | 0 | tests 109 / pass 109 / fail 0 / cancelled 0 / skipped 0 / todo 0; duration 133077.506 ms | `c5-regressions.log` |
| 6 | `node --test tests/c5-mcp-read.test.ts` (final, after doc edits) | 0 | tests 3 / pass 3 / fail 0 / cancelled 0 / skipped 0 / todo 0; duration 45684.1475 ms; C1 10713 ms, C2 10805 ms, C3 24017 ms | `c5-test-final.log` (exit in `c5-test-final.exit`) |
| 7 | `git diff --check` | 0 | no output | `c5-diff-check.log` |
| 8 | `git status --porcelain=v1` | 0 | only the write-set paths (see below) | `c5-status.txt` |
| 9 | `git diff --stat` | 0 | 2 tracked files changed, 49 insertions(+), 18 deletions(-); untracked new files not counted by git diff | `c5-diff-stat.txt` |
| 10 | `node src/cli.ts check-return --task=… --receipt=… --base=$PF_C5_BASE --json` | see receipt §验证证据 | run after writing the receipt; log `impl/logs/c5-check-return.log` | receipt |

An earlier foreground attempt of #5 was cut by the tool harness's 120 s command budget (partial summary showed pass 76 / cancelled 1, no assertion failure). It was not treated as a suite result; the complete background rerun is #5 above (exit 0, 109/109 pass) and its log is the one retained as `c5-regressions.log`.

## Write-set / diff check

`git status --porcelain=v1` after the work (before adding the receipt):

```
 M skills/project-flow/observatory/SKILL.md
 M skills/project-flow/observatory/card-format.md
?? docs/engineering/evidence/PF-C5-MCP-READ-01/
?? tests/c5-mcp-read.test.ts
```

- Modified (tracked): the two declared docs only; both are `doc_impact.update` paths and appear in `mapping.md` and the receipt `## 变更文件`.
- New: `tests/c5-mcp-read.test.ts`, `docs/engineering/evidence/PF-C5-MCP-READ-01/{positive.md,negative.md,mapping.md,selfcheck.md,manifest.json}`, receipt `docs/engineering/tasks/交付-PF-C5-MCP-READ-01.md`. No `GEN-PF-C5-MCP-READ-01.md` was written (no new generic experience).
- Not touched: `src/**`, `plugin/**`, configs, tests other than the new one, task package/book, `docs/kit/**`, ledgers, existing receipts, wrapper/private configs, main repo/prep repo. The checkout of `git diff --name-only` contains only the two docs; untracked list contains only the new test/evidence/receipt. `git diff --check` exit 0.
- Evidence files are within `docs/engineering/evidence/PF-C5-MCP-READ-01/**`; no original environment, credentials, repo metadata or whole run directory is copied into evidence.

## Whitelist and cleanup check

- Test subprocesses use `makeCleanEnv`: only system `PATH`, `TZ/LC_ALL/LANG`, private HOME/FLOW_HOME/XDG/TMPDIR/npm cache, empty gitconfig/npmrc, `GIT_CONFIG_NOSYSTEM=1`, `GIT_TERMINAL_PROMPT=0`, `GIT_OPTIONAL_LOCKS=0`; no proxy, no `FLOW_PROJECT_STATUS_ROOTS`, no `PROJECT_FLOW_CLI/OBS_DETAIL` overrides (asserted in C3). Fixture git config is local/fictional and has no remote; `core.hooksPath=/dev/null`, `commit.gpgsign=false`.
- Each C5 test has `try/finally`: `await session?.close()` ends stdio, waits up to 2 s, then kills only its own child if needed; `rmSync(fx.base, {recursive:true,force:true})` removes the fixture base (root + private env) under wrapper TMPDIR.
- After the final C5 run, `impl/env/tmp` has **0** `flow-c5-mcp-*` entries; `impl/runs` has 0 entries after removing only the builder's scratch inspection files created by this attempt. The wrapper TMPDIR still holds `flow-a4d-*` / `flow-mcp-*` / `flow-obs-*` directories left by the pre-existing suites during #5; those are their own outputs and were not deleted (not C5 fixtures).
- Revocation file checked absent at first read (12:47:47Z), before each candidate write/run and at the final baseline log (12:57:08Z); no revocation appeared during the work. Time at final self-check: before 13:12Z, inside the 25-minute limit and before the 13:25:00Z hard deadline.

## Limits carried to the receipt

- No real DSH host/GUI/browser/plugin/install/network/credentials/model was used (all budgets 0). Machine-verified evidence is local stdio MCP + CLI + adapter only; no claim of independent review, host acceptance, milestone closure or prior-task closure.
- The test does not prove browser sandbox safety; it records the inert flag, static absence of network modules/fetch in the adapter and unchanged fixture state (see `negative.md`).
- No commit/push/gate/merge by instruction (`requireCommit=false`); the receipt is `READY_FOR_REVIEW`, not accepted. `check-return` result is in receipt §验证证据 and `impl/logs/c5-check-return.log`.

## Rework 01 (same attempt, after lead independent check)

- Lead independently ran `npm run typecheck` on frozen candidate F and got **exit 1**: `tests/c5-mcp-read.test.ts(684,11): error TS6133: 'beta' is declared but its value is never read.` This was a real gap in the first self-check (typecheck was not run then); the first candidate never passed typecheck.
- Reproduced before fixing in this working tree: `pf-env npm run typecheck` → **exit 1**, same TS6133 (`impl/logs/c5-rework-typecheck-before.log`).
- Test-only fix at `tests/c5-mcp-read.test.ts:684`: the `beta` lookup line now also asserts `beta.projectId !== alpha.projectId` (`'C3: same-path projects stay isolated'`). 822 lines unchanged, so earlier line anchors remain valid; no product code changed and no assertion was weakened.
- Corrected final checks (all via `pf-env`; old logs untouched, rework logs use new names):
  - `npm run typecheck` → **exit 0** (`impl/logs/c5-rework-typecheck.log`; exit recorded in `c5-rework-typecheck.exit`).
  - `node --test tests/c5-mcp-read.test.ts` → **exit 0**, tests 3 / pass 3 / fail 0 / cancelled 0 / skipped 0 / todo 0, duration 40740.574333 ms (`impl/logs/c5-rework-test.log`; exit in `c5-rework-test.exit`).
  - four regressions (`mcp-server`, `observatory-detail`, `project-status`, `project-status-core`) → **exit 0**, tests 109 / pass 109 / fail 0 / cancelled 0 / skipped 0 / todo 0, duration 94650.661875 ms (`impl/logs/c5-rework-regressions.log`; exit in `c5-rework-regressions.exit`).
  - `git diff --check` → **exit 0** (`impl/logs/c5-rework-diff-check.log`); `git status --porcelain=v1` only allowed paths (`impl/logs/c5-rework-status.txt`); `git diff --stat` (`impl/logs/c5-rework-diff-stat.txt`).
  - `check-return --base=S --json` → see receipt §验证证据 and `impl/logs/c5-rework-check-return.log` (this section is finalized before the receipt run).
- Revocation absent before each rework write/run and final check; rework finished before the 13:25:00Z hard cutoff. Limits unchanged: local only, no host/network/commit/gate, not independent acceptance.

## R2 (same attempt): pure evidence rework after independent audit

- Independent R1 audit (`lead/r1-audit/PF-C5-MCP-READ-01-R1-INDEPENDENT-FINAL-AUDIT.md`, SHA-256 `948db762…`) found only P2 evidence text/readings (no remaining code P0/P1); verdict CHANGES_REQUESTED. R2 authorization: `lead/C5-R2-EVIDENCE-REWORK-AUTHORIZATION.md` (SHA-256 `8f75e73732981d302caf76a80a26fdd20430e603c2b51dee5ad62130315f6ee8`), deadline 2026-12-20T13:45:00Z. R2 writes only evidence/manifest/receipt; test stays 822 lines / 37512 B / SHA-256 `1a375ed90d663128c1f84feda5a5709fcd1ae258f18048fe44ecb2c26ce11489`; skill hashes unchanged.
- Corrections (R2): positive buildFixture line 169 (was ~150); C1 470–581, C2 587–670, C3 676–822; negative line 4 676–822; makeCleanEnv :67; negative refusal coverage corrected: helper rows 1–4/11–12 use toolText single block + assertNoStack called at :456 + all 10 markers; RPC rows 5–8 (:718–738) only result undefined/-32602/message checks, no assertNoStack; no-root rows 9–10 (:740–756) use toolText + ok/message, no assertNoStack, only row 9 checks BODY-ALPHA, row 10 has no marker check. No uniform full-table claim remains.
- Capture method: private diagnostic copy of candidate test (`impl/logs/c5-r2-diagnostic-copy.ts`, 832 lines, SHA-256 `cda3f80316c6c65eaa20b658b5178dc1dd65a4064d02e27338acaec56ddeede2`; created in private runs, cleaned after copy). Changes from candidate: absolute ROOT, passive capture writes at C1/C2/C3 ends, one read-only observe(fx) in C2. No assertion/request/product changed. Diagnostic run via wrapper: exit 0, tests 3 / pass 3 / fail 0 / skipped 0, duration 38285.305917 ms (`c5-r2-diagnostic-run.log`), captured file `c5-r2-capture.json` SHA-256 `5d2c742c1c406bd6e4ce51785172f6a4d98d9fa17a8702a6e1bed5974f88d430`. Candidate targeted rerun separately: exit 0, tests 3 / pass 3 / fail 0 / skipped 0 / todo 0, duration 37912.858042 ms (`c5-r2-targeted.log`).
- Actual R2 readings: C1 snapshotA `32e508b4c020e0b8`, projectIds alpha `prj-48c212bc54` / beta `prj-25ac950592`, alphaP1docId `doc-5fb4cec3a9`, betaP1docId `doc-f04397155b`, alphaP1Revision `dfd9572fb2192734ef108c8b27ecc61d42328c2f01389039235e1a6a8349f9f3`, betaP1Revision `48912591d1b253788b33ad093a5b026379d821c6039759aea2b728a39593f995`, tree before=after `8316277814004e0255417b30598c87e5403fdf73b57ea423374e4cbc5ac6fa8b` (14 files), readA snapshotStale=false/source working-copy commit null/body SHA-256 `dfd9572…`, request ids 1 initialize/2 tools-list/3 list/4–6 detail. C2 snapshotA `f2e45744597e0e4e`, snapshotB `7c23a997cce05334`, commitA `31896ccae75813d3f5fc84fe447626f47b9dc0ad`, commitBHead `f03e026279b43ad4ea918715c89e0d53b011f338`, treeB `c698c06d3f95c81c1cad9399664897dbcdad2ddc3b4d31193966d86d256eac83` (14 files), docIdA `doc-5fb4cec3a9`, revA `dfd9572…`, docIdB `doc-57e08f2138`, revB `3a4fb417ed6e7593a4021039405fa231678f3b9eee2de88bcc88cbf18ae4728b`; old-A triple request id5: doc_id `doc-5fb4cec3a9`, revision `dfd9572…`, locator P1.md, snapshot_id `f2e45744597e0e4e`, project_id `prj-48c212bc54`, batch `C5-SYNTH-B1`; old response top-level snapshotId `7c23a997cce05334`, retained.snapshotIdRequested `f2e45744597e0e4e`, snapshotStale true, docId/rev A, indexedRevision null, source {kind:git, commit:`31896ccae75813d3f5fc84fe447626f47b9dc0ad`}, body SHA-256 `dfd9572…` (V1 present, V2 absent), renderHint inert; readB id7 snapshotId B, stale false, requested B, docId `doc-57e08f2138`, rev/indexedRevision `3a4fb417…`, working-copy, body SHA-256 `3a4fb417…`; tool call ids 2–7 sequence list/readA/listB/oldA/listB/readB. C3 snapshotA `aec0fe1a1c749cc5`, snapshotB `15d216ce373f8008`, before/after active tree `c698c06d3f95c81c1cad9399664897dbcdad2ddc3b4d31193966d86d256eac83` (14 files), active detail snapshotStale=false, renderHint inert, body SHA-256 `50b4da97c1de40942bc4fd2eef21f09e884b44c80663047650e936ac03100d16`, tool call ids 2–19 continuous. Full capture: `impl/logs/c5-r2-capture.json`.
- R2 post-edit checks: `npm run typecheck` exit 0 (`c5-r2-typecheck.log`); targeted exit 0 (3/3 pass, 0 fail/skip, 37912.858042 ms, `c5-r2-targeted.log`); four regressions exit 0 (109/109 pass, 0 fail/skip, 85816.361625 ms, `c5-r2-regressions.log`); check-return base S and diff-check results in receipt §验证证据 (`c5-r2-check-return.log`, `c5-r2-diff-check.log`). R2 cleanup: runs 0 entries, TMPDIR flow-c5-mcp-* 0. Hard cutoff for R2 is 13:45:00Z; work completed before it. Limits unchanged: local/offline only, no host/network/commit/gate, not independent acceptance.
