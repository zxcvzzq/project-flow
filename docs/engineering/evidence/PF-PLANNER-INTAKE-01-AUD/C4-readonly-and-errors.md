# C4 · 只读快照、无副作用与错误边界

判据 ID：C4　独立结论：**met**

## 源码/静态边界

- `src/core/planner-intake.ts` 无 import、无时间/随机/网络/进程/写 API；纯函数仅解析对象与比较（`source-scan.log`）。
- `src/commands/planner-intake.ts:5-6` 只 import `node:fs` 的 `readFileSync/statSync` 与 `node:util` 的 `parseArgs`；`:78-101` 仅对显式 `--snapshot` 路径 `statSync` + `readFileSync`；`:46-48,103-114,119-136,161` 的 `process.*` 仅 stdout/stderr。
- 静态扫描无 write/append/mkdir/unlink/rename/truncate/spawn/exec/fetch/http/net/child_process/models.json/readdir/clock/random 命中（`source-scan.log`）。未读 `~/`、其它项目、预算、models.json；不调用真实模型/网络/宿主。
- Node permission-model 探针（`permission-model-probe.log`）：以 `--permission --allow-fs-read=<D worktree> --allow-fs-read=<snapshot>`（无可写路径许可）运行 READY CLI，exit0、stderr 空、输出 READY 四诚实字段；若对其它路径读取或任何写尝试会被权限模型拒绝，说明成功路径只读显式快照/bootstrap。

## 字节/时间/目录不变（独立 /private/tmp 唯一 mkdtemp 目录）

独立脚本 `verify-planner-intake.mjs` 在 `/private/tmp/pf-planner-intake-aud-vf5Kss/readonly` 写入自建 ready.json 与 blocked.json，然后实跑：ready --json、ready human、blocked --json、blocked human、缺文件 --json（exit 2）。

- 目录条目 before=`[blocked.json, ready.json]`，after 相同。
- ready sha256 before=after=`4a136bebc16a97d0ac59a431955059c2de79addd4b6212b3876746a687343ad4`；blocked sha256 before=after=`ec1ad155bee31440661a2f29d762a381e2fa750fe4e74946932eabd6fe5b68da`。
- mtime before=after：ready `2026-12-23T08:06:09.404Z`，blocked `2026-12-23T08:06:09.404Z`；size 未变（after 断言）。
- 5 次调用 exit=[0,0,0,0,2]，stdout bytes=[611,548,697,689,173]，stderr bytes 全 0。
- 全部 30 个场景后，`git -C .worktrees/pf-planner-intake-01 status --porcelain -uall` 仍为空、HEAD 仍为 D（`independent-cli-scenarios.json` 的 post；`baseline-initial.log`）。临时目录由脚本清理并记 `tempRemoved=true`。

## 错误与拒绝路径

- 输入错：缺 snapshot、未知 flag、重复 snapshot、位置参数 → `invalid_arguments` exit2；缺文件/目录 → `snapshot_unreadable` exit2；坏 JSON、顶层数组、schemaVersion≠1、字段缺失/类型错、非法 hex → `invalid_snapshot` exit2。全部 `--json` 输出单行 `{schemaVersion:1,ok:false,error:{code,message}}`、stderr 空、无 stack（`independent-cli-scenarios.json` + 断言 `noStack`）。
- 合法但 blocked：exit0；`--json` 顶层 `state:"blocked"` 与 `reasons`，human 首行 `state=blocked` 并列出每个 reason（`determinism-and-json-human`、`blockedReasonCodes=[approval-plan-mismatch,batch-empty,fork-parent-mismatch]`）；没有把 blocked 藏进成功文案或伪 READY。
- 重复 id：valid schema 的语义 blocked exit0（3 场景），不是 exit2（lead 裁定）。
- caller 额外字段不能翻转 `authority/ownerConfirmationVerified/budgetAuthorized/mainPlanPreserved`；输出无 `ownerConfirmed`（`caller-cannot-flip-honesty-flags`）。
- 无真实 owner 确认/签名，真实预算/模型/plan 执行/fork 写回：所有输出与源码均无此能力；本审未调用真实模型/网络/宿主。

## 限制

- 未对系统调用做内核级全程追踪；以源码静态扫描、Node 权限模型（禁写/限制读）与调用前后 sha256/mtime/目录/git 状态四重证据为限。`mainPlanPreserved=true` 是输出常量，其语义由只读实现与这些实跑支撑，不等于真实审批/预算授权。

结论：C4 met；无 P0/P1/P2。