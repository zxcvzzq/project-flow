# C5 · builder 测试质量、红→绿原件与 OP-008 独占全量检查

## 1. `tests/progress.test.ts` 断言强度

- 1074 行、36 个独立 `test()`、344 处 `assert.` 调用（0 skip/only/todo，无空壳/恒真断言；测试名与断言在 C4/C3 场景均可复核）。
- 覆盖真实 CLI 子进程全生命周期、成对正反传播、计划发现/unknown、坏包/坏回执/环/冲突、review 排序与 mtime、scope/limit/passRate、unadopted、symlink、exit2、零写入快照、真实仓 6/6、CLI 与程序化入口一致（36/36 独立运行通过，见下）。
- 结论：断言强度满足，无弱断言问题。

## 2. 红→绿原件（持久落仓）与独立复现

| 项 | 证据 |
|---|---|
| builder 红原件 | `docs/engineering/evidence/PF-CLI-PROGRESS-01/logs/C4-red-before-impl.log`，已在 D（`git cat-file -e D:path` 成功），sha256 `c0da9b9a…f71197a`；内容为 `ERR_MODULE_NOT_FOUND`，找不到 `src/commands/progress.ts`（S 导出 + 本任务测试） |
| builder 绿原件 | 同目录 `C4-green-after-impl.log`，D 内 sha256 `b5523281…f56b3d5`，36 tests / pass 36 / fail 0 / duration_ms 18522.85725 |
| builder 首轮失败原件 | `C4-progress-tests-attempt1-failed.log`，D 内 sha256 `c9189f71…e4fa57`，tests 36 / pass 30 / fail 6（保留 fixture 修正前原始失败） |
| 独立先红复现 | 导出 S 到 `/tmp/pf-aud-red.*` + 拷入 D 的 `tests/progress.test.ts`，执行 `node --test tests/progress.test.ts` → **exit 1**，`ERR_MODULE_NOT_FOUND`（缺 `src/commands/progress.ts`，与 builder 红原件同类）；日志 `logs/C5-red-reproduced-S-plus-D-tests.log` |
| 独立后绿 | D worktree `node --test tests/progress.test.ts` → **exit 0**；tests 36 / pass 36 / fail 0 / skipped 0 / todo 0 / duration_ms 19610.82；日志 `logs/C5-progress-tests.log` |
| 静态 | `npm run typecheck` exit0（`logs/C5-typecheck.log`）；`npm run docs:check` exit0（`logs/C5-docs-check.log`） |

**先红取得方式事实（Lead 点名偏差）**：builder 自报因上下文刷新，实现文件（02:14–02:15）先于测试（约 02:22）落盘；红原件是之后用 `git archive S` 导出 + 本任务测试的真实复跑，而非时间顺序先写测试。审计独立复跑确认该状态真实、同命令 exit1，随后 D 同命令 exit0，且原始日志真实提交在 D 内、非仅 `/tmp` 引用。该偏差属时间顺序过程口径（见 Findings F-02 P2），不构成“红→绿原件缺失”，也不改变测试真实捕获缺失实现的事实。

## 3. 干净 D 树 OP-008 独占全量 `npm run check`

- cwd：`/Applications/My_everything/dsh/project-flow/.worktrees/pf-cli-progress-01`；HEAD D=`9594fc4d…` tree=`e2ba990e…`；起始 `git status --porcelain` 0 行（clean）。
- 命令：`/usr/bin/time -p npm run check`（`npm run typecheck && npm test`）；Node v24.14.1 / npm 11.11.0；UTC 2026-12-23T18:46:11Z → 18:54:44Z。
- OP-008 采样：pre 匹配 0（`C5-OP008-pre-ps.log`）；运行中每 30s 采样共 16 次（`C5-OP008-mid-1..16-ps.log`），所有 MATCH 仅本次 `npm run check` 链（pid 61579→61580→61582→61604→61644→61674；mid-7 的额外瞬时项 13962 是本链测试自己派生的 `node .../src/cli.ts evidence add --command=npm test ...` 临时夹具子进程，不是外部测试）；post 匹配 0（`C5-OP008-post-ps.log`）。
- 真实结果：**`FULL_CHECK_EXIT=1`**；日志 `logs/C5-full-check.log` 尾部 `tests 2695 / pass 2694 / fail 1 / cancelled 0 / skipped 0 / todo 0 / duration_ms 501820.395916`（real 503.25s）。
- 唯一失败：`tests/eval-matrix.test.ts:698` 的 `executor timeout and nonzero exit are arm-level failures: every arm is attempted and the matrix does not stop`；断言在 :704 `7 !== 8`（expected 8 markers, actual 7），该测试耗时 20219ms；它是 S 既有 120ms 计时夹具测试，S↔D 完全未改动（`git diff --name-only S D -- tests/eval-matrix.test.ts` 空；sha256=a984ec09…857c32）。
- 失败归因核对：pre/post 0 匹配、16 次 mid 采样无外部测试进程，故不能归因并发测试；隔离复跑该测试（`--test-name-pattern='executor timeout and nonzero exit'`）**exit0**（1 test/1 pass，44.9s；`logs/C5-eval-matrix-isolated-rerun.log`），进一步说明是既有时间夹具 flake（上一批审计 F-02 已记录同一 :698 夹具）。
- 独立全量检查**没有**在执行后用重跑替换失败结果：C5 判据要求完整 `npm run check` 真实 exit 0，本次为 exit 1；按任务硬规则“全量 check 非 0 必须退修（CHANGES_REQUESTED）”，C5 判定 **not met**（见 Findings F-01 P1）。
- 说明（保留负例）：另一次全量尝试开始后因审计工具自身 120s 执行上限被中止（非产品失败、非有效门禁），原始日志单独保留在 `logs/attempt1-aborted-full-check/`；D 后被确认仍 clean。
- 运行后 D 树复查：`git status --porcelain` 0 行（`C5-OP008-summary.log` post_status_after=0）；D HEAD/tree 不变。

## 4. 结论

- C5 **not met**：测试质量/红→绿原件落仓/typecheck/docs:check/新测试 36/36 均通过，但干净 D 树独占全量 `npm run check` 真实 exit 1（tests 2695 / pass 2694 / fail 1），未满足“须为 0”的验收硬条件。