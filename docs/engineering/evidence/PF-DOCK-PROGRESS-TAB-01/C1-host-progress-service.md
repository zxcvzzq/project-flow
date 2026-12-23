# C1 evidence — Host read-only progress service and authenticated GET endpoint

- Task: PF-DOCK-PROGRESS-TAB-01
- Scope files: `dsh-pf-route-config/src/progress-service.js` (new), `dsh-pf-route-config/index.js` (minimal additive route)
- Design binding: docs/engineering/plans/next-phase-20261224/DOCK-PROGRESS-TAB.md §2.1/§2.2

## Implementation facts

- `src/progress-service.js` exports `inspectProgressConfig(cfg)`, `projectProgressForPanel(rawReport, meta)`, `createProgressService(options)`.
- The only child-process primitive is `execFile` imported from `node:child_process`; `shell: false` is set explicitly and the default timeout/maxBuffer are 10_000 ms and 2 * 1024 * 1024 bytes.
- The argv is exactly `[cliEntry, 'progress', '--dir=<projectDir>', '--review-scope=<scope>', '--review-limit=<n>', '--json']`. The child env contains only PATH/HOME/LANG/LC_ALL when defined plus `GIT_OPTIONAL_LOCKS=0` and `GIT_TERMINAL_PROMPT=0`.
- Missing `PF_PROGRESS_PROJECT_DIR` → `PROGRESS_DIR_MISSING`; missing `PF_PROGRESS_CLI_ENTRY` → `PROGRESS_CLI_MISSING`; both map to HTTP 503 from `getProgress`. There is no implicit fallback to cwd, `~/.dsh`, or the models directory.
- Project dir validation: absolute, no NUL, lstat non-symlink, directory, uid == current uid, (mode & 0o022) == 0, ancestors contain no non-system symlink (`/tmp` and `/var` root-owned macOS links tolerated). Unsafe → `PROGRESS_DIR_UNSAFE` (503).
- CLI entry validation: absolute, no NUL, lstat non-symlink, regular file, uid == current uid, (mode & 0o022) == 0, basename matches `^cli\.(js|mjs|ts)$`, ancestors contain no non-system symlink and no group/world-writable ancestor owned by the current user. Unsafe → `PROGRESS_CLI_UNSAFE` (503).
- `inspectProgressConfig` uses only `fs.lstatSync` / `fs.realpathSync` from `node:fs`; `progress-service.js` contains no write filesystem API and no dynamic import of project-flow progress modules.
- In-flight dedupe: `Map<\`${reviewScope}:${reviewLimit}\`, Promise>` inside `createProgressService`; same-key concurrent calls share one runner invocation, the entry is removed in `finally`, and different keys are not coalesced.
- Whitelist projection (`projectProgressForPanel`) copies only the contract fields: plan (state/source/planPath/planDate/reason/candidates ≤20 relative), summary (counts + completionRate state/percent/numerator/denominator/reason + nextParallel), waves ≤20, current ≤30, next ≤30, upcoming ≤30, reviews (recent shape without raw path, unadopted receipts, passRate full breakdown, sameDateOrderNote), diagnostics ≤20. Absolute paths are dropped from path fields; message/title/reason text is redacted with `/(?:\/[A-Za-z0-9._-]+)+/g` → `[path]` and bounded.
- Error mapping: timeout/timedOut/ETIMEDOUT → 504 `PROGRESS_TIMEOUT`; non-zero exit → 502 `PROGRESS_CLI_FAILED`; invalid JSON or schema/command/boundary mismatch → 502 `PROGRESS_INVALID_OUTPUT`; messages are redacted and capped at 240 chars.
- `index.js` adds only `GET /pf-route-config/progress` inside the existing authenticated prefix handler after `verifySameOriginBrowserCaller`. It validates `reviewScope` (default `all`, only `all|plan`, duplicate values rejected) and `reviewLimit` (default 5, `/^[0-9]+$/`, integer 1..20), returns `405` with `Allow: GET` for non-GET, and never touches `ctx.tools`.
- Existing seven routes (`/state`, `/preview`, `/cancel`, `/rollback-cancel`, `/apply`, `/rollback-preview`, `/rollback`) and `src/service.js` / `src/routing.js` are unchanged (see C5 scope evidence and git diff).

## Self-decision recorded

The literal design sentence 'ancestors ... group/world writable → unsafe' was reconciled with the real macOS host path: `/Applications` is root-owned mode 0775 (`root:admin`), so treating every root-owned ancestor as a write-bit violation would reject the real repository `src/cli.ts` and make the required real-CLI integration impossible. The implementation rejects group/world-writable ancestors owned by the current Host user (including the CLI parent directory) and still rejects every non-system symlink; root-owned system ancestors are exempt from the write-bit check only. All negative permission fixtures owned by the current user (0777 project dir, 0666 CLI, 0777 CLI parent) are rejected and tested.

## Verification (all real exit codes in the logs beside this file)

- `node --test dsh-pf-route-config/test/progress-service.test.mjs dsh-pf-route-config/test/host-progress-endpoint.test.mjs` — red before implementation: exit 1 (`red-pre-implementation.log`), green after implementation: exit 0, 35/35 pass (`green-post-implementation.log`).
- progress-service.test.mjs has 25 independent `test(...)` cases (≥16 required); host-progress-endpoint.test.mjs has 10 independent cases (≥8 required).
- Path safety negative cases covered: missing/empty dir and CLI, relative paths, symlinked dir and CLI, non-system ancestor symlink, non-directory project dir, 0777 dir, invalid CLI basename/suffix, CLI directory, 0666 CLI, 0777 CLI ancestor.
- Projection cases covered: 6/6 known completion, parallel `nextParallel`, `changes_requested`, `plan.state='unknown'` with null counts (no 0/0), passRate `partial` (50% 1/2, unknownCount) and `unknown` (percent null, no 0%), unadopted audit receipts, recent review whitelist, absolute-path stripping, array truncation limits, fetchedAt/asOfShort.
- Service cases covered: auth re-assertion 401/403, invalid query 400, exact argv/env/timeout/maxBuffer, same-key in-flight dedupe and cleanup, different-key non-coalescing, 502 CLI failure with redaction+240 cap, 504 timeout (fake and real execFile timeout), 502 bad JSON/wrong schema, real default execFile runner argument handling.
- Endpoint cases covered: single required prefix registration without ctx.tools, default all/5, explicit plan/20 arg forwarding, 400 invalid scope/limit (9 URLs) without CLI invocation, 405+Allow for POST/PUT/DELETE, 401 missing peer/aborted/no cookie, 403 wrong marker/non-owner/cross-site, 503 missing config, 502 CLI failure redaction, existing seven routes still dispatch before/after progress.
- Real CLI integration: `node src/cli.ts progress --json` against a temp git repo with a task package, plan, delivery receipt and accepted review; service returns plan known, 1/1 completed, recent review, passRate known 100%; directory tree SHA-256 before == after (zero writes); absolute projectDir and repoRoot do not appear in the serialized projection.
- Static guard: `node --test dsh-pf-route-config/test/bundle.test.mjs` (8/8 pass) checks `progress-service.js` syntax and bans exec/execSync/spawn/shell:true/ctx.tools/dynamic import/require/write fs APIs/internal progress imports, and asserts explicit env/timeout/maxBuffer tokens.
- Files: `red-pre-implementation.log`, `green-post-implementation.log`, `plugin-all-tests.log`, `syntax-check.log`, `typecheck.log`, `docs-check.log`, `full-check.log`, OP-008 `op008-ps-*.log`.
