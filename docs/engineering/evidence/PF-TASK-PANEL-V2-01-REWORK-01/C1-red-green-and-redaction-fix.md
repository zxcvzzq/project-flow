# C1 · 先红后绿与 redactAbsolutePaths 最小修复证据

- Task: `PF-TASK-PANEL-V2-01-REWORK-01`
- Worktree: `/Applications/My_everything/dsh/project-flow/.worktrees/pf-task-panel-v2-01-rework-01`
- Branch: `pf-task-panel-v2-01-rework-01`
- Frozen setup base / S_REWORK: `5f1676725415ed9d54f6550181d23e00f00ba1c3`

## 真实先红（旧实现 + 新测试）

- 顺序：先在未修改 `dsh-pf-route-config/src/progress-service.js` 的工作树中仅写入新增回归测试（`dsh-pf-route-config/test/progress-service.test.mjs`，新增 4 个 `V2/F-01` 测试），在获得 lead `LANE_CLEAR` 后执行。
- Command: `node --test dsh-pf-route-config/test/progress-service.test.mjs`
- Exit code: **1**（日志末行 `EXIT_CODE=1`）
- 汇总：`ℹ tests 37` / `ℹ pass 34` / `ℹ fail 3` / `ℹ cancelled 0` / `ℹ skipped 0`
- 旧实现失败事实：
  - `（/Applications/DSH NEXT.app/Contents/Resources/app.asar）` 输出 `（[path] NEXT.app/Contents/Resources/app.asar）`（后缀泄漏，命中 F-01）。
  - 无引号句中 `failed at /Applications/DSH NEXT.app/.../app.asar, retry` 被截断为 `[path] NEXT.app/...`；`修复 /Users/alice/My App/src/cli.ts 与 src/core/scheduler.ts` 输出 `修复 [path] App/src/cli.ts 与 src/core/scheduler.ts`。
  - 标题测试同样在原实现上失败。
  - 病理输入计时测试在旧实现上本就通过（第 4 个新测试是回归护栏，不是复现 F-01 的红项）。
- 原始日志（含命令头、完整 stdout/stderr、`EXIT_CODE`）: `docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01/C1-red-old-implementation.log`（4109 字节 / 49 行）。

## 最小修复

- 唯一实现改动：`dsh-pf-route-config/src/progress-service.js:188-193` `redactAbsolutePaths` 的 POSIX 绝对路径正则。
- 新行为：绝对路径起点仍限定为 `^` 或原有边界字符（含 `（`/`(`/引号/反引号/空白/`：`/`=`/`,`）；路径内部允许空格分隔的后续段，但仅当该后续词含 `/`（仍是路径段）或紧邻闭合定界符（`)`/`）`/`"`/`'`/反引号）时才纳入同一路径，因此：
  - 含空格路径被一次性整体替换为 `[path]`，无后缀泄漏；
  - `see /Users/secret/file.ts and src/core/scheduler.ts` 在空格后遇到普通词 `and`（无 `/` 且后随空格）即停止，保留正文与后续相对路径；
  - 相对路径缺绝对起点，原样保留；Windows 盘符替换分支未改。
- 安全边界未改：`ELECTRON_RUN_AS_NODE=1`、7 键 env 白名单、异步 `execFile`、零写盘、零新依赖均未触碰。
- 线性/无回溯说明：正则各段为单字符类的加号/星号与有界前瞻，无嵌套量词；`V2/F-01` 病理输入（4000 空格 + 4000×`/a ` + 4000 斜杠）实测整次 `projectProgressForPanel` 耗时约 0.35ms（< 50ms 断言）。

## 转绿（同一命令、修复后）

- Command: `node --test dsh-pf-route-config/test/progress-service.test.mjs`
- Exit code: **0**（日志末行 `EXIT_CODE=0`）
- 汇总：`ℹ tests 37` / `ℹ pass 37` / `ℹ fail 0` / `ℹ cancelled 0` / `ℹ skipped 0` / `duration_ms 1027.1355`
- 原始日志: `docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01/C1-green-fixed-implementation.log`（4109 字节 / 49 行）。
- 原始 diff 快照: `docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01/C1-code-and-test.diff`。

## C1 结论

PASS：先红（exit 1，34/37）后绿（exit 0，37/37）同命令真实取得，原始日志落仓。