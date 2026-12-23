# C4 evidence — offline tests, red→green originals, plugin suite and exclusive root full check

- Task: PF-DOCK-PROGRESS-TAB-01
- New/changed tests: `dsh-pf-route-config/test/progress-service.test.mjs` (25 test cases), `dsh-pf-route-config/test/host-progress-endpoint.test.mjs` (10 test cases), `dsh-pf-route-config/test/bundle.test.mjs` (existing 5 + new 3 = 8 test cases).
- Existing `test/routing.test.mjs` and `test/service.test.mjs` were not modified.

## Red before green (real exit codes, same test command)

- Red command: `node --test dsh-pf-route-config/test/progress-service.test.mjs dsh-pf-route-config/test/host-progress-endpoint.test.mjs` run before implementation. Log `red-pre-implementation.log` records `EXIT_CODE=1`: progress-service import missing (`ERR_MODULE_NOT_FOUND`) and `/progress` endpoint not yet present (404 assertions failed).
- Green command (identical): same two test files after implementation. Log `green-post-implementation.log` records `EXIT_CODE=0`, `tests 35`, `pass 35`, `fail 0`, `duration_ms 892.034667`.
- The red and green logs both start with a timestamp and the exact command line.

## Plugin suite and syntax

- Command: `node --test dsh-pf-route-config/test/bundle.test.mjs dsh-pf-route-config/test/routing.test.mjs dsh-pf-route-config/test/service.test.mjs dsh-pf-route-config/test/progress-service.test.mjs dsh-pf-route-config/test/host-progress-endpoint.test.mjs` → `plugin-all-tests.log`: `tests 64`, `pass 64`, `fail 0`, `EXIT_CODE=0`.
- Command per file: `node --check` on `index.js`, `client.js`, `src/routing.js`, `src/service.js`, `src/progress-service.js` → `syntax-check.log`: five `EXIT_CODE=0` lines (total EXIT 0).

## Root static checks

- `npm run typecheck` → `typecheck.log`: `EXIT_CODE=0`.
- `npm run docs:check` → `docs-check.log`: `文档校验通过（启动包 v4.6，工具 0.1.0）。`, `EXIT_CODE=0` (also rerun after the final evidence/receipt files were written; same log records the final run).

## OP-008 exclusive `npm run check`

- Driver was a shell script stored outside the repository (`/tmp/pf-op008-driver.sh`) so its own command line is not counted. Sampler `/tmp/pf-op008-sample.mjs` walks ppid chains to classify matching test/check processes (`node --test|npm test|npm run check|npm run typecheck|tsc --noEmit|node src/cli.ts`) as OWN descendants of the launched `npm run check` PID or FOREIGN.
- Pre sample `op008-ps-pre.log` (2026-12-23T20:57:49.165Z, rootPid=0): `matching=0`, `OWN_COUNT=0 FOREIGN_COUNT=0` — no competing test/check process at start.
- Mid sampling `op008-ps-mid.log`: 35 samples taken every ~15 s while check PID 79342 ran; every sample reports `FOREIGN_COUNT=0`; OWN_COUNT ranged 5–12 (the launched typecheck/test tree only).
- Post sample `op008-ps-post.log` (2026-12-23T21:06:41.811Z): `matching=0`, `OWN_COUNT=0 FOREIGN_COUNT=0`.
- `full-check.log`: command `npm run check` (typecheck + `node --test tests/*.test.ts`), final summary `tests 2695`, `pass 2695`, `fail 0`, `cancelled 0`, `skipped 0`, `todo 0`, `duration_ms 524889.770459`, appended `EXIT_CODE=0`; driver recorded `CHECK_EXIT=0`.
- Code was frozen before launching this run; only evidence markdown files and the delivery receipt were written while/after the test run, and no source/test code changed afterwards. The receipt-backed delivery commit follows this run.

## Artifacts in this directory

`red-pre-implementation.log`, `green-post-implementation.log`, `plugin-all-tests.log`, `syntax-check.log`, `typecheck.log`, `docs-check.log`, `full-check.log`, `op008-ps-pre.log`, `op008-ps-mid.log`, `op008-ps-post.log`, `op008-driver.log`.
