# C5 evidence — narrow write set, mechanical self-check, ten-section receipt and local READY_FOR_REVIEW commit

- Task: PF-DOCK-PROGRESS-TAB-01
- Baseline S: `35709be90fa08549eee84c9bb0ff76b7c1eb1732` (branch `pf-dock-progress-tab-01`, worktree `.worktrees/pf-dock-progress-tab-01`, HEAD=S at start, clean).
- Shell did not inject `PF_SETUP_OID`; the literal frozen baseline S above was used as `--base`.

## Write set

- Allowed categories used: `dsh-pf-route-config/src/progress-service.js`, `dsh-pf-route-config/index.js`, `dsh-pf-route-config/client.js`, `dsh-pf-route-config/locale/{zh,en}.json`, `dsh-pf-route-config/README.md`, `dsh-pf-route-config/docs/DETAIL.md`, `dsh-pf-route-config/test/bundle.test.mjs`, `dsh-pf-route-config/test/progress-service.test.mjs`, `dsh-pf-route-config/test/host-progress-endpoint.test.mjs`, `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01/**`, `docs/engineering/tasks/交付-PF-DOCK-PROGRESS-TAB-01.md`.
- Forbidden files unchanged (zero bytes): `dsh-pf-route-config/src/service.js`, `dsh-pf-route-config/src/routing.js`, `dsh-pf-route-config/package.json`, `dsh-pf-route-config/cordis.patch.yml`, `dsh-pf-route-config/icon.svg`, `dsh-pf-route-config/test/routing.test.mjs`, `dsh-pf-route-config/test/service.test.mjs`, root `src/**`, `tests/**`, `plugin/**`, `skills/**`, `scripts/**`, root config/docs, task package/book and audit paths. No dependencies added.
- Scope verification log: `C5-scope-check.log` (contains `git status --porcelain=v1 -uall`, `git diff --stat`, `git diff --name-status --no-renames -M S` including staged/untracked paths, checks for symlinks/binaries, and `git diff --check S`).

## Mechanical self-check

The following commands were run before creating/amending the delivery commit and again on the committed state where applicable; raw JSON/stdout and exit codes are in the sibling `C5-*.log` files:

- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-DOCK-PROGRESS-TAB-01.task.json --json`
- `node src/cli.ts task preflight --task=docs/engineering/tasks/PF-DOCK-PROGRESS-TAB-01.task.json --json`
- `node src/cli.ts receipt check --task=docs/engineering/tasks/PF-DOCK-PROGRESS-TAB-01.task.json --receipt=docs/engineering/tasks/交付-PF-DOCK-PROGRESS-TAB-01.md --json`
- `node src/cli.ts delivery check --task=docs/engineering/tasks/PF-DOCK-PROGRESS-TAB-01.task.json --receipt=docs/engineering/tasks/交付-PF-DOCK-PROGRESS-TAB-01.md --base=35709be90fa08549eee84c9bb0ff76b7c1eb1732 --json`
- `node src/cli.ts check-return --task=docs/engineering/tasks/PF-DOCK-PROGRESS-TAB-01.task.json --receipt=docs/engineering/tasks/交付-PF-DOCK-PROGRESS-TAB-01.md --base=35709be90fa08549eee84c9bb0ff76b7c1eb1732 --json`

The final runs recorded in the sibling logs exited 0:

- `C5-task-validate.log`: `EXIT_CODE=0`, `ok:true`, errors `[]`, warnings `[]`.
- `C5-task-preflight.log`: `EXIT_CODE=0`, findings `[]`, warnings `[]`.
- `C5-receipt-check.log`: `EXIT_CODE=0`, `ok:true`, findings `[]`.
- `C5-check-return.log`: `EXIT_CODE=0`; findings contain one CR-12 warning that the receipt path itself appears 'declared but not actually changed' (the check's git output escapes the non-ASCII receipt filename under default `core.quotePath`); no error findings.
- `C5-delivery-check.log`: `EXIT_CODE=0`, delivery `status:"passed"`, `gitDiffCheck.status:"passed"`, warnings `[]`.
- `C5-scope-check.log`: scope verification `SCOPE_VERIFY_EXIT=0`, `FORBIDDEN_DIFF_LINES_COUNT=0`, `DIFF_CHECK_EXIT=0`, `outsideAllowed:[]`, `forbiddenTouched:[]`, `symlinks:[]`, `binary:[]`.

Caveat: the first mechanical run before staging only saw tracked files and therefore reported the new files as undeclared; files were then staged and the checks rerun with the same commands, producing the exit-0 results above. The receipt lists all 33 staged/changed paths (10 plugin files + evidence + the receipt).

## Receipt and commit

- Receipt path: `docs/engineering/tasks/交付-PF-DOCK-PROGRESS-TAB-01.md`; first line `---`; front matter six fields; `doc_type: delivery_receipt`; `status: READY_FOR_REVIEW`; `verified_against: 35709be90fa08549eee84c9bb0ff76b7c1eb1732`.
- Ten fixed sections: 一句话结果 / 变更文件 / 逐条判据结论 / 验证证据 / 未验证 / 自决记录 / 需要人工复核 / 需要决定 / 经验系统交付检查 / 本次发现.
- One local delivery commit D on branch `pf-dock-progress-tab-01`, parent = S; worktree clean after commit; no push, no gate, no merge main, no audit score claimed.
- The commit hash/tree are observed after commit via `git rev-parse HEAD HEAD^{tree} git rev-list --parents -n 1 HEAD`; since they are produced by the commit itself they are not embedded in files inside that same commit (self-reference would change the tree). Lead can verify parent=S with git.
