# PF-C5-MCP-READ-01 · positive evidence (C1, C2)

- Task: PF-C5-MCP-READ-01 (C5 first slice: read-only MCP list → detail snapshot/history chain)
- Actor: isolated builder `c5-mcp-read-builder`
- Date: 2026-12-20 (TZ=UTC)
- Baseline: setup S `122fa217584d5fc98f56ba363b251794456758e4`, tree `5d7ea041b0593802610e8b3ddb78514a5c1b2c02`, parent I `d9ea245c5cad604114c5b77deab113b27fcc78a4`
- Clone: `/private/tmp/pf-c5-mcp-read.WNqBf5/impl/repo` (branch `layout/pf-c5-mcp-read-01`), no commit made
- Frozen inputs checked: task package sha256 `ad8e9030eca4ba1792941e7586da027ec91cf79814a68cedecc55fdde4320e97`, task book sha256 `2be20e77e5f1ce34121316ace15613bded7ae9437d2f3323c61b9b09f24cf7ef` (match dispatch)
- Tool versions: Node v24.14.1, git 2.50.1 (Apple Git-155); all node/git runs via `impl/env/pf-env` sha256 `7928643a60bff357cf497c06bb80f280c48e1d064a42a740b8e2b8cf957c5880`
- Revocation path checked absent before every write and run; original hard deadline 2026-12-20T13:25:00Z was not reached; the R2 evidence-only rework was separately authorized to 2026-12-20T13:45:00Z (see R2 section).
- Test file: `tests/c5-mcp-read.test.ts` (new, Node built-in test runner, offline only)

## Regulation run

Command (through wrapper, cwd = clone):

```
/private/tmp/pf-c5-mcp-read.WNqBf5/impl/env/pf-env node --test tests/c5-mcp-read.test.ts
```

First green result (log `impl/logs/c5-test-run4.log`): **exit 0**, tests 3 / pass 3 / fail 0 / skipped 0 / duration ~29.3s. Latest R2 result is in the R2 section.

- `✔ C1: real-stdio list→detail for two same-path projects; list has no body; CLI and adapter agree; read-only` (tests/c5-mcp-read.test.ts:470)
- `✔ C2: A→B; old A triple returns snapshotStale history from git, explicit B list returns current B` (tests/c5-mcp-read.test.ts:587)
- `✔ C3: layered refusals (current/history evidence+sensitive, unknown, mismatch, bad params, no root) and inert content` (tests/c5-mcp-read.test.ts:676)

## First red → fix → green (self-authored test defects only; no product change)

| Run | Command | Exit | Counts | Failure observed | Fix |
|---|---|---|---|---|---|
| 1 | `pf-env node --test tests/c5-mcp-read.test.ts` (log `c5-test-first.log`) | 1 | tests 1 / pass 0 / fail 1 / skip 0 | `ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX: TypeScript parameter property is not supported in strip-only mode` at `constructor(private readonly env…)` | rewrote the class as an explicit field + constructor body |
| 2 | same (log `c5-test-run2.log`) | 1 | tests 3 / pass 2 / fail 1 / skip 0 | C3 expected the wording `不接受`, actual JSON-RPC message is `参数 path 不被 flow_document_body 接受（只接受 root/doc_id/revision/locator/snapshot_id/project_id/batch）` | assertion now matches the actual wording; product message untouched |
| 3 | same (log `c5-test-run3.log`) | 1 | tests 3 / pass 2 / fail 1 / skip 0 | C3 asserted `snapshotStale === false` while it still used snapshot A after committing B; actual true was correct | request the active document through the current B snapshot index; assert false there |
| 4 | same (log `c5-test-run4.log`) | 0 | tests 3 / pass 3 / fail 0 / skip 0 | — | — |

All four logs are retained under `/private/tmp/pf-c5-mcp-read.WNqBf5/impl/logs/`; failure states were not deleted. No assertion was relaxed to hide a product behaviour.

## C1 — two same-path projects, real stdio MCP call whitelist, snapshot/index facts, parity, read-only

Test: `tests/c5-mcp-read.test.ts:470–581`.

- Fixture is built by `buildFixture()` (`tests/c5-mcp-read.test.ts:169`): one temp root with `alpha/` and `beta/`, each with `.flow.json`, identical relative paths (`docs/engineering/plans/P1.md`, `docs/engineering/plans/active.md`, `docs/engineering/plans/token-plan.md`, `docs/engineering/evidence/C5-CASE/note.md`, `docs/engineering/tasks/FX-C5-01.task.json`, `docs/engineering/tasks/交付-FX-C5-01.md`), content distinguishable by `ALPHA` / `BETA` body markers. Author identity is fictional (`C5 Fictional Fixture <c5-fixture@example.invalid>`); local git commits only in the fixture.
- Explicit batch: task package `{"id":"FX-C5-01","batch_id":"C5-SYNTH-B1","criteria":[{"id":"C1"}]}`; list shows `currentBatchIds.state = known`, value `["C5-SYNTH-B1"]`, receipt/task documents `batchId = "C5-SYNTH-B1"`, receipt locator `docs/engineering/tasks/交付-FX-C5-01.md#sec=验证证据`.
- Real transport: `spawn(process.execPath, [plugin/mcp-server.mjs], {stdio:['pipe','pipe','pipe'], env: whitelist})`; line-delimited JSON-RPC `initialize` → `notifications/initialized` → `tools/list` → `tools/call`. `McpSession.call()` refuses any business tool other than `flow_project_status` and `flow_document_body` (assert in `assertAllowedCalls`), and the first business request is the list (no prefetch). Request ids are recorded monotonically.
- List result: single text content block parsed as `project-status.v1`; `schemaVersion=1`, `ok=true`, `asOf` ends with `Z`, `snapshotId` 16 hex; exactly 2 projects; no `body` key anywhere and raw text contains none of the 10 BODY/TOKEN/EVIDENCE/RECEIPT/ACTIVE markers (list never carries bodies).
- Isolation: `alpha`/`beta` have different `projectId`; the same relative path `docs/engineering/plans/P1.md` has distinct `docId` values; detail for alpha returns exactly `planText('alpha','v1')` and beta returns `planText('beta','v1')` (beta body contains no `ALPHA` marker).
- Alignment: for each project, `evidence[]` matched by `projectId + docId` gives actual `revision` = sha256 of the exact document bytes (asserted against `sha256(planText(...))`) and the same `locator`; detail called with `root`, `doc_id`, `revision`, `locator`, `snapshot_id`, `project_id`, `batch`.
- Detail envelope: `schema="observatory-detail.v1"`, `ok=true`, `snapshotId == list.snapshotId`, `snapshotStale=false`, `retained={projectId,batch,snapshotIdRequested,locator}`, `document.docId/revision/locator/projectId` equal the indexed triple, `source.kind="working-copy"`, `source.commit=null`, `body` equals the fixture bytes verbatim, `activeContent.renderHint="inert"`. Receipt locator returns `section.kind="sec"`, `section.found=true`, `section.text` contains `RECEIPT-BODY-ALPHA-V1`, `body` is the full receipt file.
- CLI parity: `node src/cli.ts project-status --json --root=<ws> --limit=20` exit 0; after deleting only top-level `asOf` and each `projects[].worktrees[].observedAt`, asserts `deepEqual` with the MCP list envelope and equal `snapshotId`. Those two wall-clock fields exist and are asserted as strings before removal; nothing else is exempt.
- Adapter parity: `node plugin/observatory-detail.mjs get --json --root … --doc … --revision … --locator … --snapshot-id … --project-id … --batch …` exit 0; the whole parsed envelope is `deepEqual` to the MCP detail envelope.
- Read-only: before/after `observe(fx)` compares git HEAD, `git status --porcelain` (empty), and a SHA-256 digest over every non-.git fixture file (path + bytes); all equal after all list/detail calls. The list call is asserted before any detail call.

## C2 — real A→B commit, stale old triple returns historical A, explicit B re-list returns current B

Test: `tests/c5-mcp-read.test.ts:587–670`.

1. Fixture A commit; list A → `snapshotA`; detail alpha P1 at A → `snapshotStale=false`, body `planText('alpha','v1')`, `source.kind="working-copy"`.
2. Commit B in alpha only: same path `docs/engineering/plans/P1.md` gets `v2`, and the two refusal categories (`docs/engineering/evidence/C5-CASE/note.md`, `docs/engineering/plans/token-plan.md`) also change; `git commit` creates a new HEAD. B's snapshot differs from A; P1 `docId` and evidence `revision` both move (asserted `notEqual`, new revision = sha256(v2)).
3. Stale old A triple request (same saved `doc_id, revision, locator, snapshot_id=A, project_id, batch`): tool success (`isError` absent), `ok=true`, **top-level `snapshotId = snapshotB`**, `snapshotStale=true`, `retained.snapshotIdRequested = snapshotA`, `retained.projectId = alpha.projectId`, `retained.batch = "C5-SYNTH-B1"`, `retained.locator` = A locator, `document.docId = A docId`, `document.revision = A revision`, `document.indexedRevision = null`, `source.kind="git"`, `source.commit = commitA`, `body = planText('alpha','v1')`, `activeContent.renderHint="inert"`. A old body is never marked as B.
4. Explicit new list request → same `snapshotId` as B; read B-indexed P1 triple → `snapshotStale=false`, `retained.snapshotIdRequested=B`, `source.kind="working-copy"`, `document.docId/revision` = B values, `indexedRevision = B revision`, `body = planText('alpha','v2')`.
5. Request order asserted from recorded tool calls: `flow_project_status, flow_document_body, flow_project_status, flow_document_body, flow_project_status, flow_document_body`, with monotonically increasing JSON-RPC ids. Every step is a separate explicit request; there is no automatic refresh. Historical revision (source git commitA) and snapshot staleness (requested A vs current B) are asserted separately.

## Limits of this evidence

- Offline machine evidence only. No real DSH host, GUI, browser, plugin, installation, network, credentials, model or paid service was used (budget 0); host acceptance and independent review are out of scope. See `## 未验证` in the receipt.
- Snapshot ids and commit hashes are runtime values of the temp fixture, not hard-coded; assertions compare real generated A/B values.

## Rework 01 (same attempt): lead-found typecheck failure → corrected final

- Lead's independent check of frozen candidate F ran `npm run typecheck` and got exit 1: `tests/c5-mcp-read.test.ts(684,11): error TS6133: 'beta' is declared but its value is never read.` The first self-check omitted typecheck, so the first candidate never passed this script.
- Reproduced pre-fix in this worktree: `pf-env npm run typecheck` exit 1, identical TS6133 (`c5-rework-typecheck-before.log`).
- Fix (test-only, same line, 822 lines preserved): `tests/c5-mcp-read.test.ts:684` now also asserts `assert.notEqual(beta.projectId, alpha.projectId, 'C3: same-path projects stay isolated')`. The beta lookup now carries a real same-path isolation check; no assertion was relaxed and no product code changed. All C1/C2/C3 line anchors used in this file and other evidence remain the same.
- Corrected final checks after the fix (old logs untouched, rework logs new): `npm run typecheck` → exit 0 (`c5-rework-typecheck.log`); targeted test → exit 0, tests 3 / pass 3 / fail 0 / skipped 0, duration 40740.574333 ms (`c5-rework-test.log`); four-suite regressions → exit 0, tests 109 / pass 109 / fail 0 / skipped 0, duration 94650.661875 ms (`c5-rework-regressions.log`).
- Status remains READY_FOR_REVIEW / local self-check only; not independent acceptance.

## R2 (same attempt): pure evidence rework after independent audit

- Trigger/basis: independent R1 audit `lead/r1-audit/PF-C5-MCP-READ-01-R1-INDEPENDENT-FINAL-AUDIT.md` (SHA-256 `948db76268f7f71fc47a53910924d359e9b0318dc049567b3d0aa90744229a04`) returned CHANGES_REQUESTED for P2 evidence text/gaps only (no remaining code P0/P1). R2 authorization `lead/C5-R2-EVIDENCE-REWORK-AUTHORIZATION.md` (SHA-256 `8f75e73732981d302caf76a80a26fdd20430e603c2b51dee5ad62130315f6ee8`), deadline 2026-12-20T13:45:00Z. Only evidence/manifest/receipt changed; both skills and `tests/c5-mcp-read.test.ts` stayed byte-identical (822 lines / 37512 B / SHA-256 `1a375ed90d663128c1f84feda5a5709fcd1ae258f18048fe44ecb2c26ce11489`).
- Corrected anchors: `buildFixture()` is at `tests/c5-mcp-read.test.ts:169` (was "~150"); C1 test block 470–581, C2 587–670, C3 676–822 (was 676–824; file has 822 lines); `makeCleanEnv` is at :67 (was "~55"). `negative.md` now states assertion coverage by branch: rows 1–4/11–12 use `expectDetailRefusal` (toolText single text block :360–367, assertNoStack :373–375 called at :456, exact code, all 10 markers); RPC rows 5–8 (:718–738) assert result undefined and -32602 plus listed message checks but have no assertNoStack/single-text/all-marker loop; no-root rows 9–10 (:740–756) use toolText and ok/message checks but no assertNoStack, only row 9 checks BODY-ALPHA and row 10 has no marker assertion. The earlier "every row" wording is removed.
- **Read-only capture method (candidate untouched)**: made a private diagnostic copy `impl/runs/c5-r2-capture/c5-mcp-read-diagnostic.test.ts` from the candidate test, preserved after cleanup at `impl/logs/c5-r2-diagnostic-copy.ts` (SHA-256 `cda3f80316c6c65eaa20b658b5178dc1dd65a4064d02e27338acaec56ddeede2`, 832 lines). Relative to candidate bytes it changes only the ROOT constant to the absolute repo path, adds passive capture writes at the end of C1/C2/C3, and adds one read-only `observe(fx)` in C2 to read the B tree digest; no assertion/request/product/env logic changed. Diagnostic run via wrapper: exit 0, tests 3 / pass 3 / fail 0 / skipped 0, duration 38285.305917 ms (`c5-r2-diagnostic-run.log`), saving `c5-r2-capture.json` (SHA-256 `5d2c742c1c406bd6e4ce51785172f6a4d98d9fa17a8702a6e1bed5974f88d430`). The actual candidate test was then rerun separately: exit 0, tests 3 / pass 3 / fail 0 / cancelled 0 / skipped 0 / todo 0, duration 37912.858042 ms (`c5-r2-targeted.log`).
- **Actual readings from this R2 capture** (per-run fixture values, not hard-coded): C1 snapshotA=`32e508b4c020e0b8`, alpha projectId=`prj-48c212bc54`, beta projectId=`prj-25ac950592`, alpha P1 docId=`doc-5fb4cec3a9` revision=`dfd9572fb2192734ef108c8b27ecc61d42328c2f01389039235e1a6a8349f9f3`, beta P1 docId=`doc-f04397155b` revision=`48912591d1b253788b33ad093a5b026379d821c6039759aea2b728a39593f995`, tree before=after `8316277814004e0255417b30598c87e5403fdf73b57ea423374e4cbc5ac6fa8b` (14 files, all non-.git), readA snapshotStale=false, requested A, source working-copy/commit null, body SHA-256 `dfd9572…`; request ids 1=initialize, 2=tools/list, 3=list, 4/5/6=details.
- C2 actual: snapshotA=`f2e45744597e0e4e`, snapshotB=`7c23a997cce05334`, commitA=`31896ccae75813d3f5fc84fe447626f47b9dc0ad`, commitBHead=`f03e026279b43ad4ea918715c89e0d53b011f338`, treeB digest=`c698c06d3f95c81c1cad9399664897dbcdad2ddc3b4d31193966d86d256eac83` (14 files); P1 docId/revision A=`doc-5fb4cec3a9`/`dfd9572…`, B=`doc-57e08f2138`/`3a4fb417ed6e7593a4021039405fa231678f3b9eee2de88bcc88cbf18ae4728b`. Old A triple request (id 5): doc_id=`doc-5fb4cec3a9`, revision=`dfd9572…`, locator=`docs/engineering/plans/P1.md`, snapshot_id=`f2e45744597e0e4e`, project_id=`prj-48c212bc54`, batch=`C5-SYNTH-B1`. Old response: top-level snapshotId=`7c23a997cce05334` (B), retained.snapshotIdRequested=`f2e45744597e0e4e` (A), snapshotStale=true, document.docId=`doc-5fb4cec3a9`, document.revision=`dfd9572…`, indexedRevision=null, source={kind:"git",commit:"31896ccae75813d3f5fc84fe447626f47b9dc0ad"}, body SHA-256=`dfd9572…`, bodyHasV1=true/bodyHasV2=false, activeContent.renderHint="inert". readA (id 3): snapshotStale=false, requested A, working-copy, same body SHA-256 as old. readB (id 7): snapshotId=B, snapshotStale=false, requested B, docId=`doc-57e08f2138`, revision=indexedRevision=`3a4fb417…`, working-copy, body SHA-256=`3a4fb417…` (distinct from old). Tool-call ids in order: 2 list, 3 read A, 4 list B, 5 old-A detail, 6 re-list B, 7 read B.
- C3 actual: snapshotA=`aec0fe1a1c749cc5`, snapshotB=`15d216ce373f8008`, before/after active tree digest=`c698c06d3f95c81c1cad9399664897dbcdad2ddc3b4d31193966d86d256eac83` (14 files, same as C2 B tree), active detail snapshotStale=false, renderHint="inert", body SHA-256=`50b4da97c1de40942bc4fd2eef21f09e884b44c80663047650e936ac03100d16`; tool-call ids 2–19 continuous (name/id pairs in `c5-r2-capture.json`).
- R2 post-edit checks: `npm run typecheck` → exit 0 (`c5-r2-typecheck.log`); candidate targeted → exit 0, tests 3 / pass 3 / fail 0 / skipped 0, 37912.858042 ms (`c5-r2-targeted.log`); four regressions → exit 0, tests 109 / pass 109 / fail 0 / skipped 0, 85816.361625 ms (`c5-r2-regressions.log`); `git diff --check` exit 0 and check-return base S exit 0/ok=true/errors=0/warnings=0 are recorded in the receipt §验证证据 (`c5-r2-diff-check.log`, `c5-r2-check-return.log`). Old R1 logs remain.
