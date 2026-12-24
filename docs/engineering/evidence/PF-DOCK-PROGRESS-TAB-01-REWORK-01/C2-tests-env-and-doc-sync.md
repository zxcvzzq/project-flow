# C2 evidence — permanent regression coverage, closed env and minimal design sync

## Tests (`dsh-pf-route-config/test/progress-service.test.mjs`)

- `createProgressService: default execFile args, timeout, maxBuffer and explicit env are exact` now asserts `opts.env.ELECTRON_RUN_AS_NODE === '1'` and keeps the key whitelist limited to `ELECTRON_RUN_AS_NODE`, `GIT_OPTIONAL_LOCKS`, `GIT_TERMINAL_PROMPT`, `PATH`, `HOME`, `LANG`, `LC_ALL`.
- `createProgressService: runner receives ELECTRON_RUN_AS_NODE=1 and a closed child-only env` sets host `PF_REWORK_SENTINEL_SECRET` and a hostile host `ELECTRON_RUN_AS_NODE='host-sentinel'` inside `try`; asserts every key of the captured `opts.env` is in the closed whitelist, `ELECTRON_RUN_AS_NODE === '1'`, `GIT_OPTIONAL_LOCKS === '0'`, `GIT_TERMINAL_PROMPT === '0'`, the sentinel is absent from the env object and serialized env, and host `process.env.ELECTRON_RUN_AS_NODE` remains `'host-sentinel'`. Host env is restored/deleted in `finally`.
- `createProgressService: real default execFile runner enables Electron Node mode and leaks no host sentinel` writes a temporary `cli.js` (mode 0600): it prints non-JSON and exits when `ELECTRON_RUN_AS_NODE !== '1'`, or prints non-JSON if the sentinel leaked, otherwise returns valid report JSON with a `NODE_MODE` diagnostic carrying the observed value. Assertions require HTTP 200 `ok: true`, `NODE_MODE` message `'1'`, and unchanged host sentinel/Electron env. The test contains no `/Applications/...` path and uses existing `os.tmpdir()` fixtures only.
- Same-command red (exit 1, 3 failed) → green (exit 0, 27/27) raw logs are recorded in `C1-red-initial.log` / `C1-green-after-fix.log` and described in `C1-red-green-and-minimal-fix.md`.

## Design doc minimal sync

- `docs/engineering/plans/next-phase-20261224/DOCK-PROGRESS-TAB.md` §2.1 only: add `ELECTRON_RUN_AS_NODE: '1'` to the sample `execFile` env and one bullet stating the Electron host constraint, unchanged whitelist/readonly/redaction/timeout/`shell:false` semantics and the 2026-12-24 verification fact. No design rewrite and no other doc changed.
- DOC-01 is checked mechanically in C5 (`delivery check`) because this path is the declared `doc_impact.update`.