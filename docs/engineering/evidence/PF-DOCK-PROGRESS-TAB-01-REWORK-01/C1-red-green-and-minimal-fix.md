# C1 evidence — red-before-green regression and minimal Electron child-env fix

- Task: `PF-DOCK-PROGRESS-TAB-01-REWORK-01`, branch `pf-dock-progress-tab-01-rework-01`, baseline S `b82064285cbe692f8e46b635f4a7bf4a5e12240c` (parent `cbdbebb7139ed9a4af7acc4bb147189dc596278c`).
- First, while `dsh-pf-route-config/src/progress-service.js` was still unmodified, regression tests were added to `dsh-pf-route-config/test/progress-service.test.mjs` only.
- Then the sole implementation edit was made in `buildChildEnv()`: add `ELECTRON_RUN_AS_NODE: '1'` to the fresh child env object. `process.env` is never mutated; the four whitelisted host variables (`PATH`, `HOME`, `LANG`, `LC_ALL`) are still copied read-only by key; `shell: false`, `DEFAULT_TIMEOUT_MS`, `DEFAULT_MAX_BUFFER_BYTES`, read-only invocation and path redaction were not touched.

## Red (old implementation + new tests)

- Command: `node --test dsh-pf-route-config/test/progress-service.test.mjs`
- Exit: **1** (`C1-red-initial.exit`)
- Raw log: `C1-red-initial.log`
- Result: `tests 27 / pass 24 / fail 3 / cancelled 0 / skipped 0 / todo 0`.
- Failing assertions:
  - existing execFile env test: `ELECTRON_RUN_AS_NODE` was `undefined` instead of `'1'` (line 468).
  - new captured-runner env test: `opts.env.ELECTRON_RUN_AS_NODE` was `undefined` instead of `'1'` (line 508).
  - new real `defaultExecRunner` test: simulated Electron gate emitted non-JSON because `ELECTRON_RUN_AS_NODE !== '1'`, and the service mapped it to `PROGRESS_INVALID_OUTPUT: flow progress did not return valid JSON.` (line 546).

## Green (same command, after one-line fix)

- Command: `node --test dsh-pf-route-config/test/progress-service.test.mjs`
- Exit: **0** (`C1-green-after-fix.exit`)
- Raw log: `C1-green-after-fix.log`
- Result: `tests 27 / pass 27 / fail 0 / cancelled 0 / skipped 0 / todo 0`.
- Unmodified static safety guard and the other four plugin test files are covered in C3 (`C3-directed-tests.log`, `tests 66 / pass 66`).