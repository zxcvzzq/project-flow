# C4 evidence — OP-008 exclusive full `npm run check`

## Attempt 1 (aborted by outer tool timeout; not a verdict)

- The first driver invocation exceeded the outer `run_code` 120s budget and its child was terminated before completion; no exit file or post sample existed for it.
- Its raw partial logs are preserved under `attempt1-tool-timeout/` with `README.txt` explicitly marking it as NOT a test verdict. After checking for leftover processes, attempt 2 was run from scratch.

## Attempt 2 (recorded verdict)

- Command: `/usr/bin/time -p npm run check` (root `npm run check` = typecheck + full node test suite).
- Exit: **0** (`C4-full-check.exit`); timing from raw log: `real 527.30`, `user 1646.92`, `sys 542.40`.
- Raw full log: `C4-full-check.log`; summary: `tests 2695 / pass 2695 / fail 0 / cancelled 0 / skipped 0 / todo 0`, `duration_ms 526020.492292`.
- Worktree contained only this task's allowed delivery changes (implementation, test, design doc, evidence); no other concurrent tests were started.

### OP-008 process sampling

- `C4-pre.timestamp` 08:48:07; `C4-pre-ps.log` (459 rows), `C4-pre-ps-filtered.log` empty. Normalized summary in `C4-op008-ps-summary.txt`: only regex match is the own driver shell PID 39031 (parent of root check PID 39039); external matching = 0.
- `C4-mid-ps.log` (104 timestamped samples 08:48:12–08:56:57) and `C4-mid-ps.log` raw rows; summary: 103 in-flight samples all rooted at PID 39039 (`/usr/bin/time -p npm run check`), own matching processes 6–13 (npm/sh/node --test and test workers), **total foreign matching = 0** in every sample. The final 08:56:57 sample is after exit (root absent, own 0, foreign 0).
- `C4-post.timestamp` 08:56:57; `C4-post-ps.log` (455 rows), `C4-post-ps-filtered.log` empty; external matching = 0.
- Classification: pre/post raw ps snapshots contained only the own driver shell PID 39031 whose embedded script text matched the test regex; it is not external test work. No foreign test process was observed at any sample.
- Evidence normalization: saved `ps` snapshots had trailing column padding spaces and the red/typecheck logs had trailing blank-space lines; only trailing whitespace/extra EOF blank lines were stripped so `git diff --check S` is clean. PID/PPID/command fields and exit codes are unchanged.