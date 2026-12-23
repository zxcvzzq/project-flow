# C5 — builder 测试质量、红→绿落仓原件与 D 树 OP-008 独占全量门禁

- D worktree `.worktrees/pf-dock-progress-tab-01`: HEAD `cbdbebb...`, clean at start and after every run (raw logs: `C5-typecheck-docs.log`, `C5-full-check.log`, `C5-op008-*.log`).

## Builder test quality / persisted red→green originals (D tree, read-only)

- Original logs are committed in D under `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/`: `red-pre-implementation.log` header `# red: pre-implementation run 2026-12-23T20:53:23Z`, command `node --test dsh-pf-route-config/test/progress-service.test.mjs dsh-pf-route-config/test/host-progress-endpoint.test.mjs`, footer `EXIT_CODE=1`; includes `ERR_MODULE_NOT_FOUND` for the not-yet-created `src/progress-service.js` and failing endpoint assertions. `green-post-implementation.log` same command at `2026-12-23T20:57:34Z`: `tests 35`, `pass 35`, `fail 0`, `EXIT_CODE=0`.
- Builder logs also persist: `plugin-all-tests.log` 64/64 pass, 5 × `node --check` exit 0 (`syntax-check.log`), `typecheck.log` exit 0, `docs-check.log` exit 0; `full-check.log` 2695/2695, 0 fail/cancelled/skipped/todo, duration 524889.77 ms, EXIT_CODE=0; OP-008 pre/mid(35)/post samples all FOREIGN_COUNT=0 (`op008-ps-*.log`).
- New test files: `progress-service.test.mjs` 25 `test(...)` cases / 185 assert calls; `host-progress-endpoint.test.mjs` 10 cases / 75 assert calls; `bundle.test.mjs` now 8 cases (new 3 guard tests, ~95 total asserts). Manual spot-check confirms substantive assertions: path-negative checks against real lstat/symlink/chmod fixtures, whitelist projection values (known 6/6, partial/unknown, null counts), auth/405/400 boundaries via real handler + mock peer, same-key in-flight counted runner, real execFile argv/timeout, real CLI temp-repo integration (builder uses a 1-task fixture) and full-tree SHA-256 zero-write check. No empty/skip-only tests found.
- Minor documentation inconsistency (P2, see Findings): `C5-scope-and-delivery.md:29` claims delivery-check warnings `[]`, but the stored `C5-delivery-check.log` outer `warnings` array contains the same CR-12 receipt-path warning. This does not affect any exit code or criterion.

## Independent D-tree static and OP-008 full check (this audit)

- `npm run typecheck` → TYPECHECK_EXIT=0; `npm run docs:check` → 文档校验通过（启动包 v4.6，工具 0.1.0）/ DOCS_CHECK_EXIT=0. Both in `C5-typecheck-docs.log`.
- OP-008 driver (`C5-op008-driver.log`): started 2026-12-23T21:20:08.644Z, finished 21:28:52.671Z; pre sample matching=0 FOREIGN_COUNT=0; post sample matching=0 FOREIGN_COUNT=0; 35 mid samples every ~15 s all FOREIGN_COUNT=0 (OWN_COUNT 6–12, all descendants of `/usr/bin/time` PID 87429, matching `npm run check` + `tsc --noEmit` + `node --test`/test workers only).
- Command `/usr/bin/time -p npm run check` from clean D: `tests 2695 / suites 0 / pass 2695 / fail 0 / cancelled 0 / skipped 0 / todo 0`, `duration_ms 522668.21525`, time `real 523.85 user 1621.42 sys 534.96`, appended `EXIT_CODE=0`, `ELAPSED_MS=523855`; driver `check_exit=0`, `git_status_after=""` (D remains clean). Full output is in `C5-full-check.log`.

## Criterion verdict: met (full check exit 0, 0 failures; offline macOS Node v24.14.1 only)
