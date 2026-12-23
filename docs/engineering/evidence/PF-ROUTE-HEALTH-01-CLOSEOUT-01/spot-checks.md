# C3 当前 main 的独立实跑与源码读回

本席实跑时间为 2026-12-23T05:41:23Z，cwd 为 `/Applications/My_everything/dsh/project-flow`；原始 stdout/stderr 在本目录日志中。

| 命令 | 退出码 | 关键输出 |
|---|---|---|
| `node --test tests/route-health.test.ts` | 0 | tests 5，pass 5，fail 0，cancelled/skipped/todo 0，duration_ms 125.7145；见 `targeted-tests.log` |
| `npm run typecheck` | 0 | `tsc --noEmit` 无错误；见 `typecheck.log` |
| `npm run docs:check` | 0 | 文档校验通过（启动包 v4.6，工具 0.1.0）；见 `docs-check.log` |
| `node src/cli.ts task validate --task=docs/engineering/tasks/PF-ROUTE-HEALTH-01-CLOSEOUT-01.task.json --json` | 0 | ok=true，errors/warnings 空；见 `task-validate.log` |
| `node docs/engineering/evidence/PF-ROUTE-HEALTH-01-CLOSEOUT-01/independent-probe.mjs` | 0 | 自建只读 probe；见 `independent-probes.log` |

源码实读：`RouteHealthSource/RouteHealthObservation/RouteHealthInput` 在 `src/core/model-routing.ts:252-277`；`routeTime/sourcedBy` 279–289；`latestRouteFact` 299–308 同时刻冲突不算平局；failure 归一 310–314；`explainRouteHealth` 321–416。余额仅接受安全整数非负值并保留观察来源/时刻（336–341、361–362）；resetAt 合法时间保留、非法 null（339），未推余额。冻结 explain 需有来源且时刻不晚于 asOf（327–328）；未评分/无唯一匹配的权重字段为 null，原有 contributions 深拷贝样式输出（364–369）。owner 排序在 low 额度之前（389–394）；硬阻断 `authentication/authorization/policy/security` 或无效 asOf/未批准 owner/空候选清单使 state=BLOCKED、recommendation=null（373–385、402–407）。同已知 backend 的壳只进一个 groups 条目（395–415）；未知 backend 单独列出。`authorization` 恒为 `NONE`。

独立 probe（合成输入，不改仓库源码）在深冻结输入上连续两次结果字节相同且未抛修改异常；冻结 score/weight/probability/contribution 原值承接；timeout 只记事实不降权，除非显式权限；security 为 BLOCKED；合法 resetAt 原样显示、非法 resetAt 仅该字段 null、字符串余额 null；同 shared 后端的 a/c 只计 1。`models.json` 前后 SHA-256 都是 `f1121ed64d8ae40dcfe32cff77ddde9935c662de3adaad000d3f72f04dfade9e`，diff exit 0。只读实现区未发现 fs/网络/子进程/配置写入或权重学习。

正反材料不是只核名称：旧 `positive.json` 实读 `state=ADVISORY, authorization=NONE, recommendation=b, suggestedOrder=[b,a,shell-a], distinctKnownBackends=1, backendGroups=[{shared-fixture:[a,shell-a]}]`，余额 0 附 sourceRef/observedAt；旧 `negative.json` 实读 `state=BLOCKED, authorization=NONE, recommendation=null, suggestedOrder=[], hardStops[0].outcome=policy`，其余候选仍只读保留但不建议。当前 test 逐条断言这些值、阻断、时间与归属边界，5 个测试的实跑结果如上。

未运行 `npm run check`（任务书明确不要求，且未获 OP-008 独占）。未重跑历史红例（本席只读，不 checkout/stash）。
