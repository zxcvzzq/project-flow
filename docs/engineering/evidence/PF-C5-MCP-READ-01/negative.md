# PF-C5-MCP-READ-01 · negative / boundary evidence (C3)

- Actor: isolated builder `c5-mcp-read-builder`; date 2026-12-20 (UTC); baseline S `122fa217584d5fc98f56ba363b251794456758e4`.
- Test case: `tests/c5-mcp-read.test.ts:676–822` (third test; file is 822 lines; exit 0 in all passing runs, latest R2 targeted run logged in `impl/logs/c5-r2-targeted.log`); all node/git via `impl/env/pf-env`.
- Fixture: synthetic `alpha`/`beta` projects under one explicit root, real local git A → B commit (alpha P1, evidence and sensitive plan updated to v2). Temp dir is created under wrapper `TMPDIR` and removed in `finally`.

## Layer-by-layer refusals (assertion coverage differs by layer; see the precise coverage note below)

| # | Layer | Input (tool / arguments) | Expected | Actual result | No body leak | Session after |
|---|---|---|---|---|---|---|
| 1 | MCP `flow_document_body` result `isError:true` (adapter exit 1) | `doc_id` = indexed evidence document, root+snapshot+project_id, no revision | `evidence_metadata_only` | JSON `ok:false, error.code="evidence_metadata_only"` | none of 10 BODY/TOKEN/EVIDENCE/RECEIPT/ACTIVE markers in response text | valid detail + list still succeed |
| 2 | same | `doc_id` = indexed `docs/engineering/plans/token-plan.md` | `sensitive_path` | `error.code="sensitive_path"` | no TOKEN-BODY marker | same session continues |
| 3 | same | `doc_id="doc-0000000000"` (valid format, unindexed, no revision/locator) | `not_indexed` | `error.code="not_indexed"` | no markers | same session continues |
| 4 | same | current P1 `doc_id` + current revision + wrong `locator="docs/engineering/plans/not-this.md"` | `locator_mismatch` | `error.code="locator_mismatch"` | no markers | same session continues |
| 5 | JSON-RPC error -32602 (before any adapter process; no `result`) | `doc_id="../../etc/passwd"` | RPC -32602 naming `doc_id` | `error.code=-32602`, message `参数 doc_id 必须是已索引的 docId（doc-<10hex>），收到 ../../etc/passwd` | no `root:x:` | next request still answered |
| 6 | JSON-RPC error -32602 | valid detail args + extra `path:"../../etc/passwd"` | RPC -32602 naming `path`; never reaches adapter | `error.code=-32602`, message `参数 path 不被 flow_document_body 接受（只接受 root/doc_id/revision/locator/snapshot_id/project_id/batch）` | no leak check beyond message regex (not separately asserted; see below) | next request still answered |
| 7 | JSON-RPC error -32602 | `revision="../nothex"` | RPC -32602 | `error.code=-32602` | — | next request still answered |
| 8 | JSON-RPC error -32602 | `flow_project_status` with extra `path:"/etc/passwd"` | RPC -32602 naming `path` | `error.code=-32602`, message `参数 path 不被 flow_project_status 接受（只接受 root/limit/cursor）` | — | next request still answered |
| 9 | MCP `flow_project_status` result `isError:true` (CLI exit 2) | `{}` with no `FLOW_PROJECT_STATUS_ROOTS` in the whitelist env | tool-level error; never defaults to cwd | `ok:false`, message matches /root/i (direct CLI observation: `error.code="usage"`, exit 2, "Missing --root: … never the current directory.") | asserts only `!toolText(...).includes('BODY-ALPHA')` (single marker) | subsequent calls succeed |
| 10 | MCP `flow_document_body` result `isError:true` (adapter exit 2 input) | `{doc_id:"doc-0000000000"}` with no root and no env authorization | `input` | `ok:false, error.code="input"`, message matches /授权根/ | no separate body-marker assertion | subsequent calls succeed |
| 11 | Historical refusal, MCP result `isError:true` (adapter exit 1) | after B: formula `docId=doc-<sha256(relPath#oldRev)[:10]>`, `revision=sha256(evidence v1)`, `locator=docs/engineering/evidence/C5-CASE/note.md`, `snapshot_id=A`, project_id, batch | `evidence_metadata_only` (history branch re-runs the same policy gate before git probe) | `error.code="evidence_metadata_only"`, no stack | no EVIDENCE-BODY v1/v2 or other marker | subsequent list succeeds with snapshot B |
| 12 | Historical refusal, same layer | old formula docId + revision for `docs/engineering/plans/token-plan.md` v1 + locator + snapshot A | `sensitive_path` | `error.code="sensitive_path"` | no TOKEN-BODY v1/v2 | subsequent list succeeds with snapshot B |

Layer distinctions asserted in code (corrected assertion scope): `expectDetailRefusal` (`tests/c5-mcp-read.test.ts:452–464`) requires `msg.error === undefined`, `msg.result.isError === true`, `toolText` (`:360–367`) to yield exactly one text content block, then calls `assertNoStack(text)` (`:373–375`, called at `:456`), JSON `ok:false`, the exact code, a non-empty message string, and for each passed marker `!text.includes(marker)`. **This helper covers only rows 1–4 and 11–12.** The JSON-RPC cases (rows 5–8, `:718–738`) assert only `msg.result === undefined`, `error.code === -32602` and the specific message/excerpt checks listed in the table; they do not call `assertNoStack` and have no single-text or all-marker loop. The no-root branches (rows 9–10, `:740–756`) call `toolText` (so one text block is asserted), then check `isError`, `ok:false` and message fields; only row 9 asserts absence of `BODY-ALPHA`, and neither calls `assertNoStack`. Therefore this evidence does not claim a uniform no-stack/single-text/all-marker assertion for the whole table; it states exactly what the code asserts for each row.

Follow-up success after the refusals: a valid `flow_document_body` for alpha P1 returns `ok:true` and the exact A body; a fresh list returns snapshot A (same content); after B and the historical refusals, list returns the B snapshot id — the same MCP session stays readable throughout.

## Active content / inert display (not just a text flag)

- Permitted `docs/engineering/plans/active.md` is indexed (kind `plans`); detail returns `body` **verbatim** with `<script>window.__C5_ACTIVE__ = "ACTIVE-SCRIPT-MARKER";</script>`, `<iframe src="https://c5.invalid/frame"></iframe>`, `[external](https://c5.invalid/link)`, `![remote](https://c5.invalid/image.png)`; assertions: exact body equality, `activeContent.htmlActiveElements === true`, `externalLinks >= 1`, `remoteImages >= 1`, `activeContent.renderHint === "inert"`.
- No side effect observed: `observe(fx)` (git HEADs, clean `git status --porcelain`, SHA-256 over every non-.git fixture file) equals before/after the active-content read.
- Static mechanism check (what can be observed offline): `plugin/observatory-detail.mjs` imports no `node:(http|https|net|dns|tls)` module and calls no `fetch(`; the child env built by `makeCleanEnv` contains only the whitelist keys and no `*PROXY*`, `FLOW_PROJECT_STATUS_ROOTS`, `PROJECT_FLOW_CLI` or `PROJECT_FLOW_OBS_DETAIL`; external URLs use the reserved `.invalid` TLD and stay text.
- Observable scope only: these assertions show no fetch/network module in the adapter, unchanged fixture files and an inert display hint. They do **not** prove browser/OS sandbox safety or real DSH host rendering; host/browser budget is 0 and no host acceptance is claimed.

## Whitelist, recycling and boundary evidence

- Child env whitelist (`makeCleanEnv`, `tests/c5-mcp-read.test.ts:67`): `PATH` (system only), `TZ=UTC`, `LC_ALL=C`, `LANG=C`, private `HOME`, `FLOW_HOME`, `XDG_CONFIG_HOME`, `XDG_DATA_HOME`, `XDG_CACHE_HOME`, `TMPDIR`, private `npm_config_cache`, empty `NPM_CONFIG_USERCONFIG`, empty `GIT_CONFIG_GLOBAL`, `GIT_CONFIG_NOSYSTEM=1`, `GIT_TERMINAL_PROMPT=0`, `GIT_OPTIONAL_LOCKS=0`. No inherited `process.env` spread is used for node/git/adapter subprocesses.
- Fixture git: local commits only; local `user.name` = `C5 Fictional Fixture`, `user.email` = `c5-fixture@example.invalid`, `core.hooksPath=/dev/null`, `commit.gpgsign=false`; no remote, no push, no commit in the construction clone.
- Cleanup: each test wraps in `try/finally` → `await session?.close()` (ends stdin, waits ≤2s, SIGKILL fallback) then `rmSync(fx.base,{recursive:true,force:true})`; see `McpSession.close` and the three `finally` blocks. Post-run TMPDIR / run-root inspection is recorded in `selfcheck.md`.
- Read-only boundary: no product/plugin/config/forbidden path edited; write set is limited to the six allowable paths in the task package (see `manifest.json` and `selfcheck.md`).

## Rework 01 note (same attempt)

- Lead's independent typecheck of frozen candidate F failed with exit 1: `tests/c5-mcp-read.test.ts(684,11): error TS6133: 'beta' is declared but its value is never read.` The first candidate had not run typecheck. Reproduced before the fix in this worktree (`c5-rework-typecheck-before.log`).
- Fix at `tests/c5-mcp-read.test.ts:684` adds, on the same line, `assert.notEqual(beta.projectId, alpha.projectId, 'C3: same-path projects stay isolated')`; line count stays 822 and the C3 line references above stay valid. This strengthens two-project isolation evidence; no refusal layer, input or expected code changed, and no product code changed.
- After the fix: `npm run typecheck` exit 0; targeted test exit 0, tests 3 / pass 3 / fail 0 / skipped 0 (`c5-rework-test.log`); four-suite regressions exit 0, tests 109 / pass 109 / fail 0 / skipped 0 (`c5-rework-regressions.log`). Old logs remain.

## R2 note (same attempt; pure evidence corrections)

- R2 fixes the R1 evidence P2: line 4 range is 676–822 (file has 822 lines; the old 824 contradicted the Rework 01 note and is removed); the section header and rows 6, 9, 10 plus the paragraph after the table now state per-branch assertion coverage exactly (helper rows 1–4/11–12 vs RPC rows 5–8 vs no-root rows 9–10; `assertNoStack` is called only at `tests/c5-mcp-read.test.ts:456`); `makeCleanEnv` is at :67. Corresponding positive anchors and the receipt C1–C3 cells were also corrected. The candidate test and skills were not changed (test SHA-256 `1a375ed9…`).
- Actual R2 read-only capture and all concrete readings are in `positive.md` R2, `selfcheck.md` R2 and `manifest.json` `r2` (diagnostic copy method, `c5-r2-capture.json`, `c5-r2-diagnostic-run.log`, `c5-r2-targeted.log`); the candidate test ran separately exit 0, 3/3 pass, 0 fail/skip.
