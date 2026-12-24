# C5 evidence — narrow write set, mechanical self-check, ten-section receipt and READY_FOR_REVIEW local commit

- Task: `PF-DOCK-PROGRESS-TAB-01-REWORK-01`, branch `pf-dock-progress-tab-01-rework-01`, baseline S `b82064285cbe692f8e46b635f4a7bf4a5e12240c` (parent `cbdbebb7139ed9a4af7acc4bb147189dc596278c`).
- Worktree start HEAD=S and clean; environment did not inject `PF_REWORK_S_OID`, so literal S is used as every `--base`.

## Write set

- Allowed categories used: `dsh-pf-route-config/src/progress-service.js` (one-line env addition in `buildChildEnv`), `dsh-pf-route-config/test/progress-service.test.mjs` (three regression assertions/tests), `docs/engineering/plans/next-phase-20261224/DOCK-PROGRESS-TAB.md` (§2.1 minimal env/constraint note), `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/**`, `docs/engineering/tasks/交付-PF-DOCK-PROGRESS-TAB-01-REWORK-01.md`.
- Forbidden files (client.js, index.js, src/service.js, src/routing.js, bundle.test.mjs, package.json, root src/**, tests/**, scripts/**, plugin/**, skills/**, task package/book, audit paths, etc.) have zero byte changes. No new dependency, symlink or binary.

## Mechanical self-check

Commands (all run from the worktree, JSON output; exact raw stdout and exit codes in sibling logs):

- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-DOCK-PROGRESS-TAB-01-REWORK-01.task.json --json`
- `node src/cli.ts task preflight --task=docs/engineering/tasks/PF-DOCK-PROGRESS-TAB-01-REWORK-01.task.json --json`
- `node src/cli.ts receipt check --task=docs/engineering/tasks/PF-DOCK-PROGRESS-TAB-01-REWORK-01.task.json --receipt=docs/engineering/tasks/交付-PF-DOCK-PROGRESS-TAB-01-REWORK-01.md --json`
- `node src/cli.ts delivery check --task=docs/engineering/tasks/PF-DOCK-PROGRESS-TAB-01-REWORK-01.task.json --receipt=docs/engineering/tasks/交付-PF-DOCK-PROGRESS-TAB-01-REWORK-01.md --base=b82064285cbe692f8e46b635f4a7bf4a5e12240c --json`
- `node src/cli.ts check-return --task=docs/engineering/tasks/PF-DOCK-PROGRESS-TAB-01-REWORK-01.task.json --receipt=docs/engineering/tasks/交付-PF-DOCK-PROGRESS-TAB-01-REWORK-01.md --base=b82064285cbe692f8e46b635f4a7bf4a5e12240c --json`

Results are recorded in the final state of `C5-*.log`: the five commands all exited 0, `task validate` reported `ok:true` with no errors/warnings, `task preflight` reported `ok:true` / findings empty, `receipt check` reported `ok:true`, `delivery check` reported passed (including DOC-01 for the declared `doc_impact.update` path), and `check-return` exit 0 with one CR-12 warning only: git's default `core.quotePath` escapes the Chinese receipt filename, so the tool wrongly reports the receipt path as unchanged; `git -c core.quotePath=false diff --name-status S` and scope verification confirm it is changed. The final logs were re-captured after evidence-log whitespace normalization. The scope log records `SCOPE_VERIFY_EXIT=0`, `DIFF_CHECK_EXIT=0`, empty `outsideAllowed`/`forbiddenTouched`/`symlinks`/`binary`.

## Receipt and commit

- Receipt: `docs/engineering/tasks/交付-PF-DOCK-PROGRESS-TAB-01-REWORK-01.md`; first line `---`; six front-matter fields; `doc_type: delivery_receipt`; `status: READY_FOR_REVIEW`; `verified_against: b82064285cbe692f8e46b635f4a7bf4a5e12240c`.
- Ten fixed sections present: 一句话结果 / 变更文件 / 逐条判据结论 / 验证证据 / 未验证 / 自决记录 / 需要人工复核 / 需要决定 / 经验系统交付检查 / 本次发现.
- One local delivery commit D_REWORK on branch `pf-dock-progress-tab-01-rework-01`, parent=S, worktree clean after commit; no push, no gate, no merge main, no audit score claimed. Commit id/tree are observed after commit (cannot be embedded in the same commit without changing its tree).

## Evidence log normalization

- After the first scope pass, `git diff --check S` reported trailing whitespace inside saved `ps` snapshots and trailing blank-space/EOF lines in two test logs (`C5-scope-check.log` initially recorded `DIFF_CHECK_EXIT=2`). Only trailing whitespace and extra EOF blank lines were stripped from those evidence logs, then all scope and mechanical checks were rerun to final exit 0; PID/PPID/command fields, test output text and exit codes were not altered. This decision is also recorded in the receipt.
