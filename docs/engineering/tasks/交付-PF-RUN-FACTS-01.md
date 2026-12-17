---
title: 交付记录 · PF-RUN-FACTS-01 隔离返工
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: a1-replacement-builder
last_verified: 2026-12-18
verified_against: 2ee6074e62020a5122d3376ac4b2ba0d202e6449
---

# 交付记录：PF-RUN-FACTS-01

## 一句话结果

本修订只补充独审 F2 的披露，不改产品、测试、探针或历史清单。2ee6074e62020a5122d3376ac4b2ba0d202e6449 的历史回执和独审原件保留，独审 F1 尚未关闭。

## 变更文件

- `docs/engineering/evidence/PF-RUN-FACTS-01/repair-01/f2-disclosure-manifest.json`

## 逐条判据结论

| 判据 | Builder 自检 | 证据 |
|---|---|---|
| C1 | 保留普通 runner 两次临时 worktree 场景、队列与真实端点的区分；旧终态保留真实结束，有时长可带推断起点，无时长不伪造 | `repair-01/positive.md`、`repair-01/raw/run-facts.log` |
| C2 | session 或显式开始冲突在两种输入顺序下均标出、保留原行和收尾时刻；精确重复查询只计一次 | `repair-01/negative.md`、`repair-01/raw/project-status.log`、`repair-01/raw/cli-repair.log` |
| C3 | 本次仅补 F2 文档披露；历史清单与当前修订清单分开，不重封旧证据 | `repair-01/f2-disclosure-manifest.json` |

## 验证证据

以下是历史对象的结果，不将它们视为对本次仅文档修订的新提交复验。

- 独审对象 `2ee6074e62020a5122d3376ac4b2ba0d202e6449`：新增独立探针 68/68；原冻结回放 31/32、退出 1。原断言 25 与冲突时间投影口径尚待裁决，不称 32/32 或 F1 已关闭。

- 先红：冻结父版本，使用同三项新断言，0/3，exit 1。后绿：候选新增三项随 PF-RUN-FACTS-01 定向总组 11/11，exit 0。
- project-status 全组 39/39；4 项正常 Git 账本回归 4/4；类型检查 exit 0。
- 更宽范围的已有测试在本机 home Git 祖先目录下的隔离夹具中有失败，原始输出在本轮附档，未把本轮标为全套已通过。

## 未验证

- 历史对象 `021c609` 未取得。独审在其固定输入中查找退出 128；未恢复该对象，不把其旧结果归给任何新提交。
- 真实外部 Provider 行为未验证；实际服务模型也独立列为未验证。配置名或合成执行器结果不能证明真实 Provider 或实际服务模型。
- 原冻结回放尚未通过、全量测试尚未通过复验，未正式验收。旧 26/32 和本次父对象的 31/32 均保留。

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
