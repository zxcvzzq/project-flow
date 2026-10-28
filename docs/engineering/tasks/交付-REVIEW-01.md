---
title: 交付记录 · REVIEW-01
doc_type: task
status: READY_FOR_REVIEW
owner: builder（REVIEW-01 子会话）
last_verified: 2026-10-28
verified_against: c3d4024 + 未提交工作区
risk: L2
---

# 交付记录：REVIEW-01 变更批次复核包与自决/人工复核节

## 一句话结果

回执新增固定两节「## 自决记录」「## 需要人工复核」：`check-return` 只对缺节/空节给 stderr warning（“无/无新增”算已回答），判据收敛在 `src/core/receipt.ts` 供 `check-return`/`handoff`/`review` 共用；新增只读命令 `flow review --tasks=<ID[,ID]>` 生成「变更批次复核包」（逐任务一句话结果/自决/待复核/未验证 + 闸门 current/stale/unknown + 建议下一步留白，不写当前时间）；`handoff` 的 Markdown 追加「交付记录自决与待复核」（只展开至少一节有内容的交付记录，两节都缺/空的旧记录省略并汇总条数；`--json` 契约不变）。未实现 phase 状态机、push guard、autonomy、doc check。

## 变更文件

- `src/cli.ts`
- `src/commands/review.ts`
- `src/core/review.ts`
- `src/commands/check-return.ts`
- `src/core/receipt.ts`
- `src/commands/handoff.ts`
- `src/core/handoff.ts`
- `tests/review.test.ts`
- `tests/check-return.test.ts`
- `tests/handoff.test.ts`
- `tests/json-contract.test.ts`
- `tests/cli.test.ts`
- `tests/e2e-flow.test.ts`
- `tests/mcp-server.test.ts`
- `tests/fixtures/check-return/good/receipt.md`
- `tests/fixtures/task-package/flat/receipt.md`
- `tests/fixtures/task-package/legacy/receipt.md`
- `tests/fixtures/task-package/conflict/receipt.md`
- `README.md`
- `docs/DESIGN.md`
- `docs/RUNBOOK.md`
- `AGENTS.md`
- `skills/project-flow/SKILL.md`
- `CHANGELOG.md`
- `docs/engineering/experience/GEN-REVIEW-01.md`
- `docs/engineering/tasks/REVIEW-01.task.json`
- `docs/engineering/tasks/任务书-REVIEW-01.md`

说明：任务包与任务书由主会话生成并扩充 allowed_paths，builder 未改其内容，仅为 CR-12 对照声明；其余文件均为 builder 本次改动。

## 逐条判据结论

| 判据 | 结论 | 证据 |
|---|---|---|
| R1 | 通过 | `src/commands/check-return.ts:450` 追加 warning；`tests/check-return.test.ts:643` 覆盖缺节/空节/显式无/旧回执 exit 1 回归；stdout 汇总 errors=0 warnings=0 不变 |
| R2 | 通过 | `src/core/receipt.ts:183` 三态解析；`src/core/receipt.ts:194` 原文入口；`src/core/receipt.ts:208` 首条实质行；`src/core/review.ts:66` 任务事实 |
| R3 | 通过 | `src/commands/review.ts` 读入/退出码；`src/core/review.ts:119` 渲染；`tests/review.test.ts:158` 聚合、确定性、exit 2、建议下一步留白 |
| R4 | 通过 | `tests/review.test.ts` RV-03/RV-04；`tests/json-contract.test.ts:483` 成功契约；`:525` 用法错误信封；`--out` 覆盖需 `--force`，`--json`+`--out` 同用 |
| R5 | 通过 | `src/core/handoff.ts:87` 只展开有内容的记录；`src/core/handoff.ts:338` 追加节；`tests/handoff.test.ts:635` 逐条/未提供/（空）/无/省略行；`:732` 无交付记录；`--json` 字段集不变 |
| R6 | 通过 | README/DESIGN/RUNBOOK/AGENTS/SKILL/CHANGELOG 已同步；`tests/cli.test.ts:194` 断言 help 不出现 phase/stage；文档未声称阶段已实现 |
| R7 | 通过 | `npm run check` 退出 0（465 条）；`npm run docs:check` 退出 0；未新增依赖，未改 `docs/kit`、`.gitignore` 外配置与 gate/auto/lesson |

## 验证证据

先红：在写实现前新增 E6/E7/E8 三节用例并运行 `node --test tests/check-return.test.ts`，退出码 `exit 1`（缺节 warning 尚未实现，三例全红）；`tests/review.test.ts` 首次运行时 `flow review` 命令未接线，`node src/cli.ts review --tasks=RV-A` 退出码 `exit 2`（用法错误）。
后绿：完成实现后同一命令 `node --test tests/check-return.test.ts` 退出码 `exit 0`（32 条通过）；`node --test tests/review.test.ts` 退出码 `exit 0`（7 条通过）；`npm run check` 退出码 `exit 0`（465 条，0 失败）；`npm run docs:check` 退出码 `exit 0`（文档校验通过）。
行为证据：`node src/cli.ts review --tasks=OPHOME-01,EXP-MCP-01` 退出码 `0`，输出含「## 批次信息 / as_of / ## 任务：… / 自决记录 / 需要人工复核 / 未验证 / ## 闸门事实 / 对当前 HEAD：过期 / ## 建议下一步（待人工判断）」；同输入两次运行 stdout 逐字一致；`--json` 退出码 `0`，顶层键为 `schemaVersion/ok/asOf/tasks/gate`，`gate` 键为 `state/head/ranAt/ok`；缺 ID 时 `node src/cli.ts review --tasks=../x` 退出码 `2`。`node src/cli.ts handoff --dir=.` 退出码 `0`，Markdown 含「## 交付记录自决与待复核」，只展开 REVIEW-01 一份回执并输出「- 另有 32 份旧交付记录未提供两节，已省略」，交接从 182 行降到 87 行；`--json` 键集仍为 `dir/branch/head/lastCommit/dirtyCount/origin/config/gate/unverified`。

## 未验证

- 未在 Windows/Linux 实机跑 `review`（路径分隔符、git shell 差异）；本机 macOS + Node 24。
- 未在 DSH 会话里实测 `flow_check_return` 第二块新增 warning 的客户端渲染（MCP 未新增工具；只按测试断言 stderr 透传）。
- 未跑正常 `gate`（任务边界：不跑 gate）；复核包的 gate 事实只用临时仓库报告夹具与既有 `gate-latest.json` 验证。
- 未验证跨盘符/绝对路径 `--dir`、符号链接项目目录下的 review 行为。
- 未 commit/push（按任务边界留给 reviewer）。

## 自决记录

- 范围冲突：实现前发现 `tests/mcp-server.test.ts` 的「无 warning 时只有一个 content 块」用例会因 R1 新 warning 变红，且该文件原不在 allowed_paths；未越界修改，先上报主会话，获准扩 allowed_paths 后按「夹具补显式无、保留原意」处理，未弱化任何断言。
- 共享判据：把“缺节/空节/显式无”收敛为 `extractReviewSections` 的 `missing/empty/present` 三态，`check-return` 的 warning 与 `review`/`handoff` 读同一份；`handoff` 原私有的“首条实质行”并入 `src/core/receipt.ts`，不留两份（L-001/L-002）。
- handoff 的汇总口径（复核后修订）：节名改为「交付记录自决与待复核」；扫 `交付-*.md` 时只展开至少一节为 present 的记录，两节都缺/空的旧记录不展开、只在节尾汇总「另有 N 份…已省略」，单文件一节 present、另一节 missing 仍写“未提供”；无交付记录写“无交付记录”。未新增 CLI 参数、未改 `--json` 字段。
- review 的 gate 口径：复用 handoff 的 `parseGateReportFact` 与同一工作区哈希（排除 `gate-latest.json` 与 `runs.jsonl`），不另写判据；`as_of` 在 JSON 用完整 HEAD、Markdown 用短 SHA；缺报告/坏报告只记 unknown/null。
- 参数细节：`--tasks` 重复 ID 去重保序；空段/非法字符按用法错误退出 2，不静默过滤；`--force` 只允许配合 `--out`。
- `review` 的 Markdown 末尾只保留「## 建议下一步（待人工判断）」标题，不写任何建议。

## 需要人工复核

- 已决（主会话 2026-10-28 复核）：handoff 追加节改名为「交付记录自决与待复核」，只展开至少一节为 present 的交付记录；两节都缺/空的旧记录省略并汇总条数；单文件一节 present、另一节 missing 仍写“未提供”。`--json` 契约不动。
- 已决：`review --json` 继续暴露节原文 `content` 与条目 `items`，不裁剪（本地只读，信任边界内）。
- 已决：报告缺失时 `gate.ok=null`、`state=unknown`（缺失≠失败），不升 schema。
- 已决：缺节/空节各一条 warning，不合并。
- 已决：README 与 DESIGN §0 不再写精确测试数（改为“全量测试通过 `npm run check`”）；CHANGELOG 保留 465 作为当时快照，DESIGN §16 历史记录不动。
- 剩余待复核：无。

## 经验系统交付检查

- 检索结论：操作者库 1 条（OP-001）但本任务无命中；项目库命中 L-001、L-002；通用库命中 LESSON-GEN-003。
- 采用：L-002（跨入口共享判据收敛为 `src/core/receipt.ts` 纯函数，warning 与 review/handoff 同口径，正反用例锁住会红/不会红）；L-001（先加同一输入多入口一致性用例 E6/E7/E8 + handoff P0H-9，再抽共享函数）；LESSON-GEN-003（gate 事实标 current/stale/unknown，复核包只陈述报告事实，不把一次通过写成当前通过）。
- 未采用：无（任务书候选三条均采用，无 rejected 条目）。
- 新增：`## 本次发现` 第 1 条；通用经验提案 `docs/engineering/experience/GEN-REVIEW-01.md`（已脱敏，来源 `SRC-005`；只提案，未改 `docs/kit`）。

## 本次发现

- 触发信号：给已有多条非阻断 warning 的检查器新增一条 stderr 警告时，把“stderr 为空/只有一个返回块”当契约的集成用例会静默变红。
- 一句话结论：新增非阻断 warning 前先枚举 stderr 消费者（透传层、“无警告”夹具、空 stderr 断言），给夹具补“显式无”内容再落实现；不要把“不改退出码”当成“无兼容成本”。
- 证据：`tests/mcp-server.test.ts:583`（单块用例因新 warning 变红，补显式无后恢复）；`tests/check-return.test.ts:643`（缺节/空节警告与显式无不警告的正反用例）。
- 适用范围：检查器/校验器的非阻断提示；有 RPC/stdio 透传层或“输出为空”回归断言的项目。
- 失效条件：警告改走结构化字段（JSON `warnings[]`）且透传层按字段处理，或没有下游以 stderr 作为契约。
- 复核日期：2026-11-28。
