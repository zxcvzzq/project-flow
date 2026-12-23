# C2 — Host 进度服务与 `GET /pf-route-config/progress` 独立实跑复验

- Script: `C2-repro-script.mjs` (created in system temp, executed from there, copied here for reproducibility), raw output `C2-host-endpoint-repro.log`.
- Command: `node /tmp/pf-dock-aud-c2-script.mjs` → `C2_AUDIT_RESULT passed=83 failed=0 total=83`, `EXIT_CODE=0` (macOS Node v24.14.1, uid 501). The script imports D's `src/progress-service.js` and `index.js` by file URL from the audited worktree and uses D's `src/cli.ts`; it creates its own temp git repos under the system temp directory, never inside the repository.
- Self-correction note: an intermediate harness run had 2 failures because I accidentally passed fixture A's projectDir when checking fixture B; fixed only the harness (`serviceB` uses `B.project`) and reran; product checks are all green. No product assertion was relaxed.

## Fixture results (raw `flow progress --json` and Host projection agree)

- Fixture A: 6 tasks, each completed (accepted review + delivery receipt); one extra review file without frontmatter → `summary.plannedCount=6`, `completedCount=6`, `reviews.passRate.state='partial'`, `percent=100`, `unknownCount=1`; unadopted audit receipt `PF-AUD-UNADOPTED:ACCEPTED_WITH_LIMITATION` present.
- Fixture B (reviewScope=plan): plan has 3 tasks; one direct review `CHANGES_REQUESTED` → `changesRequestedCount=1`, `current` contains that task; two tasks without receipt/review → `readyCount=2`, `next.length=2`, `nextParallel=true`.
- Fixture C: no plan directory → `plan.state='unknown'` and `plan.reason='no_active_plan_discovered'`, `summary.plannedCount=null`, `completedCount=null`, `completionRate.state='unknown'`; no review directory → `passRate.state='unknown'`, `percent=null` (honest nulls, no 0/0 / 0%).
- Projection vs raw comparison (fixture A) passed for counts, completion/passRate fields, plan/asOf facts, whitelist top-level key set (available, boundary, asOf, asOfShort, fetchedAt, plan, summary, waves, current, next, upcoming, reviews, diagnostics), absence of raw-only `tasks`/`dir`, and no absolute host paths in serialized view (projectDir, temp root, CLI entry, worktree root, `/Applications`, `/Users`, `/private`, `/var`, `/tmp` checked).
- Fixture A temp repo full-tree SHA-256 (includes `.git`) was equal before/after the service call and before/after the endpoint GET: `7fa6dc56...e51ebc` (see log). Zero writes observed.
- Endpoint through real `index.js` with mock DSH prefix registration (`auth:'required'`): GET default → 200 with `ok:true` and 6/6 projection; explicit `reviewScope=plan&reviewLimit=20` → 200 scope plan; unknown-plan fixture → 200 honest unknown; headers `application/json`, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`; `/progress` response contains no host absolute path; `ctx.tools` getter never touched; registration kind prefix `/pf-route-config`.

## Negative/boundary results

- 405: POST, PUT, DELETE each → 405 with `Allow: GET`, code `METHOD_NOT_ALLOWED`.
- 400: `reviewScope=bad`, empty `reviewScope`, `reviewLimit=0/21/-1/abc/1.5`, duplicate reviewScope/reviewLimit → 400 `INVALID_QUERY` even when progress env is unset (query validation precedes config 503).
- Auth: missing peer → 401; aborted peer → 401; non-owner peer → 403; `sec-fetch-site: cross-site` → 403; origin host mismatch → 403; missing `x-pf-route-ui` → 403; wrong marker → 403; missing auth cookie → 401.
- 503 fail-closed (both endpoint and service-layer): missing project dir → `PROGRESS_DIR_MISSING`; relative dir, symlink dir, non-system ancestor symlink, 0777 dir → `PROGRESS_DIR_UNSAFE`; missing CLI entry → `PROGRESS_CLI_MISSING`; invalid suffix, symlink CLI entry, CLI ancestor symlink, 0666 CLI → `PROGRESS_CLI_UNSAFE`.
- Concurrency: two simultaneous identical `getProgress` calls returned ok with exactly 1 child invocation (350 ms synthetic CLI, elapsed ~387 ms); after settle next call invoked again (2); two different scope keys produced 2 more invocations (4 total), so same-key coalescing does not leak or coalesce different keys.
- Error mapping with real child processes: non-zero exit (stderr containing an absolute path and 400 x's) → 502 `PROGRESS_CLI_FAILED`, message path became `[path]`, length ≤240, no host path; real timeout (200 ms vs 8 s child) → 504 `PROGRESS_TIMEOUT`; bad JSON → 502 `PROGRESS_INVALID_OUTPUT`; wrong schema → 502 `PROGRESS_INVALID_OUTPUT`.
- Successful malformed-report hardening: report fields containing absolute paths (planPath, candidates, reason, current title, diagnostics message/path, completion/passRate reason, unadopted receiptPath) were projected as: absolute planPath → null, absolute candidates dropped, diagnostics path omitted, receiptPath null, strings replaced with `[path]`; serialized view contains no temp/work path.

## Criterion verdict: met (all 83 assertions pass; offline CLI/Host scope only)
