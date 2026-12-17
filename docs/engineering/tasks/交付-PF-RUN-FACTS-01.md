---
title: 交付记录 · PF-RUN-FACTS-01 隔离返工
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: a1-replacement-builder
last_verified: 2026-12-18
verified_against: 786e9df1f6180fdc47d7298064b127ece36cc4d5
---

# 交付记录：PF-RUN-FACTS-01

## 一句话结果

在已审候选 `786e9df1f6180fdc47d7298064b127ece36cc4d5` 的直接子版本修复了三个问题：旧终态 `at` 是结束时刻；矛盾的 session/start 不产生已观察时长或交付事实；普通查询折叠同一账本的精确重复。原写入入口和以往证据保持不变。新提交由 Lead 从 Git 精确固定，本回执以被审父版本为对照，不是签批。

## 变更文件

- `src/core/agent-runs.ts`
- `src/core/project-status.ts`
- `tests/agent-runs.test.ts`
- `tests/project-status-core.test.ts`
- `docs/engineering/evidence/PF-RUN-FACTS-01/repair-01/positive.md`
- `docs/engineering/evidence/PF-RUN-FACTS-01/repair-01/negative.md`
- `docs/engineering/evidence/PF-RUN-FACTS-01/repair-01/regression.log`
- `docs/engineering/evidence/PF-RUN-FACTS-01/repair-01/manifest.json`
- `docs/engineering/evidence/PF-RUN-FACTS-01/repair-01/raw/cli-ceiling-first.log`
- `docs/engineering/evidence/PF-RUN-FACTS-01/repair-01/raw/cli-repair.log`
- `docs/engineering/evidence/PF-RUN-FACTS-01/repair-01/raw/extended-base.log`
- `docs/engineering/evidence/PF-RUN-FACTS-01/repair-01/raw/extended-first.log`
- `docs/engineering/evidence/PF-RUN-FACTS-01/repair-01/raw/git-healthy.log`
- `docs/engineering/evidence/PF-RUN-FACTS-01/repair-01/raw/git-ledger.log`
- `docs/engineering/evidence/PF-RUN-FACTS-01/repair-01/raw/project-status.log`
- `docs/engineering/evidence/PF-RUN-FACTS-01/repair-01/raw/red-targeted.log`
- `docs/engineering/evidence/PF-RUN-FACTS-01/repair-01/raw/run-facts.log`
- `docs/engineering/evidence/PF-RUN-FACTS-01/repair-01/raw/typecheck.log`

## 逐条判据结论

| 判据 | Builder 自检 | 证据 |
|---|---|---|
| C1 | 保留普通 runner 两次临时 worktree 场景、队列与真实端点的区分；旧终态保留真实结束，有时长可带推断起点，无时长不伪造 | `repair-01/positive.md`、`repair-01/raw/run-facts.log` |
| C2 | session 或显式开始冲突在两种输入顺序下均标出、保留原行和收尾时刻；精确重复查询只计一次 | `repair-01/negative.md`、`repair-01/raw/project-status.log`、`repair-01/raw/cli-repair.log` |
| C3 | 只改白名单文件及本轮证据，保留历史原件；提交父版本和逐件 SHA-256 可复核 | `repair-01/manifest.json`、`repair-01/regression.log` |

## 验证证据

- 先红：冻结父版本，使用同三项新断言，0/3，exit 1。后绿：候选新增三项随 PF-RUN-FACTS-01 定向总组 11/11，exit 0。
- project-status 全组 39/39；4 项正常 Git 账本回归 4/4；类型检查 exit 0。
- 更宽范围的已有测试在本机 home Git 祖先目录下的隔离夹具中有失败，原始输出在本轮附档，未把本轮标为全套已通过。

## 未验证

独立原口径的 32 项、全量测试、真实 Provider、正式验收均未由 Builder 确认；原 26/32 独审证据保留，待独审者按新版本复验。

## 自决记录

保留旧 golden 原件，在允许的测试文件里逐项写明合法的时间事实差异，仍精确对比整份结果。严格读者原去重和残留行为不变；普通查询以原始记录内容识别完全相同的行，不能因不同原始记录投影后形状相同而吞掉它。

## 需要人工复核

用直接父对象绑定新提交、回执 blob 和清单，逐条复验不再依赖本地自证。

## 需要决定

无新增

## 经验系统交付检查

采用 LESSON-GEN-003：保留明确的先红后绿、真实退出码及比较基线；过去的结果不冒充新成果。

## 本次发现

无新增经验
