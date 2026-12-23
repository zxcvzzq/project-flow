# C4 — 插件全套回归与语法检查（独立复跑）

- Worktree: `.worktrees/pf-dock-progress-tab-01` (clean, HEAD = D `cbdbebb...`).
- Raw log: `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-AUD/C4-plugin-regression.log`.
- Commands (run independently by this auditor, not copied from builder's log):

```
node --check dsh-pf-route-config/index.js            # EXIT=0
node --check dsh-pf-route-config/client.js           # EXIT=0
node --check dsh-pf-route-config/src/routing.js      # EXIT=0
node --check dsh-pf-route-config/src/service.js      # EXIT=0
node --check dsh-pf-route-config/src/progress-service.js  # EXIT=0
node --test dsh-pf-route-config/test/bundle.test.mjs dsh-pf-route-config/test/routing.test.mjs dsh-pf-route-config/test/service.test.mjs dsh-pf-route-config/test/progress-service.test.mjs dsh-pf-route-config/test/host-progress-endpoint.test.mjs
```

- Observed result: `tests 64`, `pass 64`, `fail 0`, `PLUGIN_TEST_EXIT=0` (TAP lines in log); all five `node --check` lines show `EXIT=0`; `git status --porcelain -uall -b` after the suite is only `## pf-dock-progress-tab-01` (worktree remains clean).
- Suites include the untouched existing `routing.test.mjs` and `service.test.mjs`, plus `bundle.test.mjs` (8 tests), `progress-service.test.mjs` (25 tests), `host-progress-endpoint.test.mjs` (10 tests). The suite covers routing read/preview/apply rollback semantics, token/lock behavior, progress path safety, projection, auth, 405/400/401/403/503/502/504, concurrency, real CLI integration and zero-write snapshot.
- Static safety guard test in `bundle.test.mjs:142-188` independently re-checked by file contents and by this run; new guards at `190-242` also pass.

## Criterion verdict: met (exit 0 / 0 fail; offline macOS Node v24.14.1 only)
