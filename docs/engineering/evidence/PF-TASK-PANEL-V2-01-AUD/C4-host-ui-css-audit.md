# C4 · Host 服务、脱敏、UI 固定 plan 与 Design Tokens 静态/独立复跑

- 独立脚本 `scripts/c4-host-ui.mjs` 从干净 D 导入真实 `createProgressService`、`projectProgressForPanel`、`formatDisplayTitle`，并通过实际 `apply(ctx)` 注册的 Host handler 做端点测试；exit 0（除了下方单独列出的负例 observation）。
- Host：缺省 `plan/5`；显式 `all/20` 透传；limit 0/21/1.5/字符串 400；重复 scope/limit 400；POST progress 405+Allow GET；缺 cookie 401；非面板 marker 403；不安全 `PF_PROGRESS_SCHED_STATE_DIR` ⇒ 503 `PROGRESS_SCHED_DIR_UNSAFE` 且不调用 runner；ctx.tools 未被访问。默认请求在 fixture 中返回 current-stage recent（NEW-P2,NEW-P）与 unadopted（NEW-AUD），不返回旧阶段 OLD-P/OLD-AUD。
- 相对路径 `src/core/scheduler.ts`、`dsh-pf-route-config/client.js` 原样保留，未出现 `src[path]`；`/Users/secret/file.ts`（含括号内/诊断/审核标题）与 Windows 盘符路径均变为 `[path]`；formatDisplayTitle 去源码路径括号保留业务说明。
- UI/CSS：client.js/locale/README/DETAIL 标题统一；`useState('progress')`；进度 tab 在 routing 前；mount 并行 `void loadState(); void loadProgress();`；client 仅 1 处 `/progress?reviewScope=plan&reviewLimit=5`，无「全部历史/All reviews/scopeAll/handleScopeChange/reviewScope=all」；两个列表逐条渲染 date/role/displayTitle；routing preview/apply/cancel/rollback-*、内存 token、Escape 均在；无 timer/storage。CSS `.pf-rc-root` 集中 49 个 `--pf-*` token，外层无裸 #hex/rgba/hsl，未采纳使用 warning token 3px 左边框。
- **未满足项（C4 Finding F-01）**：含空格的 POSIX 绝对路径未被 100% 脱敏。`projectProgressForPanel` 对输入 `（/Applications/DSH NEXT.app/Contents/Resources/app.asar）` 输出 `（[path] NEXT.app/Contents/Resources/app.asar）`；设计合同 `docs/engineering/plans/next-phase-20261224/PANEL-V2-DESIGN.md:73` 明确要求该例完整替换为 `[path]`。原始证据 `logs/audit-redaction-spaced-path.log`；builder 的回归 `dsh-pf-route-config/test/progress-service.test.mjs:867` 只测了 `DSH-NEXT.app`（连字符），漏掉空格变体。
- 判定：C4 **not met**（其余子项通过，唯一阻断为 F-01）。

## 原始独立复跑输出

```text
Service: default plan/5, explicit all/20, limit rejects, 401/403, unsafe sched 503 PASS
Endpoint: default plan, explicit all, limits 1..20, 400/401/403/405 PASS; recentPlan=NEW-P2,NEW-P unadoptedPlan=NEW-AUD
Endpoint: PF_PROGRESS_SCHED_STATE_DIR unsafe => 503 PROGRESS_SCHED_DIR_UNSAFE PASS
Projection redaction: src/core preserved, /Users and drive paths 100% [path], displayTitle stripped PASS
SPACED_ABSOLUTE_PATH_OBSERVED="（[path] NEXT.app/Contents/Resources/app.asar）"
SPACED_ABSOLUTE_PATH_FINDING=not fully redacted to [path] (design line 73 counterexample)
Static UI/CSS: titles/tabs/default/non-blocking/single-plan-request/5-render-fields/routing-controls/tokens PASS; tokens=49; colorLiteralsOutsideTokens=0
C4 AUDIT SCRIPT COMPLETE
```
