# C3 evidence — real packaged Electron read-only probe and directed regressions

## Packaged Electron probe (no DSH restart, no GUI window, no UI click)

- Executable used: `/Applications/DSH NEXT.app/Contents/MacOS/DSH NEXT` (present on this host).
- Exact command is stored verbatim in `C3-electron-probe-command.txt`:

  `env -i PATH=/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin HOME=/Users/zhuzhaoqi ELECTRON_RUN_AS_NODE=1 GIT_OPTIONAL_LOCKS=0 GIT_TERMINAL_PROMPT=0 /Applications/DSH\ NEXT.app/Contents/MacOS/DSH\ NEXT <worktree>/src/cli.ts progress --dir=/tmp/pf-rework-electron-probe-oRTJc6/project --review-scope=all --review-limit=1 --json`

- Target was a temporary read-only-projection fixture git repository; no writes to the repository or DSH host. The explicit `ELECTRON_RUN_AS_NODE=1` was present, so the executable ran only in Node CLI mode.
- Exit: **0** (`C3-electron-probe.exit`), stderr empty (`C3-electron-probe.stderr.log`, 0 bytes).
- Raw stdout: `C3-electron-probe.stdout.json`; parsed JSON has `schemaVersion: 1`, `ok: true`, `command: "progress"`, `boundary: "read-only-progress-projection"`, and a read-only plan/tasks/review projection.

## Directed checks

- Plugin tests: `node --test dsh-pf-route-config/test/bundle.test.mjs dsh-pf-route-config/test/routing.test.mjs dsh-pf-route-config/test/service.test.mjs dsh-pf-route-config/test/progress-service.test.mjs dsh-pf-route-config/test/host-progress-endpoint.test.mjs` → exit **0** (`C3-directed-tests.exit`); `tests 66 / pass 66 / fail 0 / cancelled 0 / skipped 0 / todo 0` (`C3-directed-tests.log`, includes unmodified `bundle.test.mjs` static safety guards).
- Syntax check of the 5 plugin JS files listed in `C3-plugin-js-files.txt` (`client.js`, `index.js`, `src/progress-service.js`, `src/routing.js`, `src/service.js`): each `node --check <file>` exit 0 (`C3-node-check.log`).
- `npm run typecheck` → exit **0** (`C3-typecheck.exit`, `C3-typecheck.log`).
- `npm run docs:check` → exit **0** (`C3-docs-check.exit`, `C3-docs-check.log`, output: 文档校验通过 v4.6 / 工具 0.1.0).