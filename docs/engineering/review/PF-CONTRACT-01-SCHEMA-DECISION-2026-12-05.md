---
title: PF-CONTRACT-01 封本循环摘要修复裁决
doc_type: decision
status: ACCEPTED
owner: lead
last_verified: 2026-12-05
verified_against: e79738de6cdb50855a425aeb8592d39e9c30985c
---

# PF-CONTRACT-01 封本循环摘要修复裁决

## 1. 触发

首轮 Codex Sol 交付回执为 `BLOCKED`，未提交代码，但在工作区完成了 `dispatch_contract` 结构解析和负例测试。回执指出：按 `docs/engineering/plans/PF-CONTRACT-01-SCHEMA.md` §2–§5，封本需要记录任务包原始字节 SHA-256，任务包又需要记录封本原始字节 SHA-256，二者互为输入，无法生成第一份封本。

复现要点（首轮回执，未提交工作区）：

- 预置 `seal_sha256` 为 64 个 `0`，计算任务包原始哈希并写入封本；
- 写封本后把封本原始哈希写回任务包；
- 此时任务包原始哈希已变，封本中的 `task_package` 资产失配；
- 修封本里的任务包哈希后，封本原始哈希又变，任务包 `seal_sha256` 再次失配。
- 原子包 `npm run check` 为 1036 通过 / 0 失败；`check-return` errors=0；旧任务包 dispatch prompt 逐字未变。

## 2. 裁决

采用**任务包投影哈希**：

- 封本文件自身仍用原始字节 SHA-256，写入任务包 `dispatch_contract.seal_sha256`。
- 封本 `assets[role=task_package].sha256` 改为任务包投影的规范 JSON SHA-256。
- 投影 = 任务包 JSON 顶层对象删除 `dispatch_contract.seal_sha256` 字段，其余字段原值保留，按键名递归升序、无空白、UTF-8 序列化。
- 不改写任务包原文件；任务包工作区字节仍须与 `HEAD` blob 完全一致。
- 生成顺序：占位指针 → 投影哈希 → 封本 → 封本哈希 → 回填指针。
- 校验顺序：封本原始哈希 → 任务包投影哈希 vs 封本 `task_package` 资产 → 其余资产/探针 `HEAD` blob 哈希。

## 3. 为什么不选其他方案

- **封本不记录任务包哈希**：任务包 criteria、路径、模型声明可被替换而不使封本失效，违背“封本绑定验收条件”。
- **任务包用固定点/占位符迭代**：SHA-256 固定点没有可行构造，迭代不收敛。
- **另建 sidecar 记录指针**：多一个可替换文件，失败路径和证据链更复杂，且没有消除“哪份字节是权威”的问题。
- **任务包哈希只覆盖 criteria**：路径、模型声明、探针集合仍可漂移；C2/C3 的绑定范围不足。

## 4. 独立计算验证

用与实现无关的最小脚本验证投影不随指针变化：

```text
before.task_projection = 1c11de3857b230c26c216225186439c730e51133d494dc4687dc1e206fc181b8
before.seal            = 48e4bc2c96c061704c931b6a3dc23f1a75db6cfe25f20623f4dab564b3169e67
after.task_projection  = 1c11de3857b230c26c216225186439c730e51133d494dc4687dc1e206fc181b8
after.seal             = 48e4bc2c96c061704c931b6a3dc23f1a75db6cfe25f20623f4dab564b3169e67
projection_stable = true
seal_stable = true
```

脚本位置为 `/tmp/pf-seal-projection-check.mjs`，仅用于本次裁决复核，不进入仓库。正式实现必须在 `tests/contract-seal.test.ts` 重做同类断言，不能引用本脚本。

## 5. 影响

- 规范升为 v1.1，修改 §2、§3、§4、§5、§6、§9。
- 任务包 C2/C3 改为投影语义；C1、C4、C5、C6 不变。
- 首轮工作区的结构解析、负例测试和 `docs/DESIGN.md` 草稿保留，builder 在此基础上继续，不重做。
- 旧任务包无 `dispatch_contract` 的路径不受影响。
- 未解决风险：投影依赖“解析后的 JSON + 规范序列化”，实现必须与 schema 的规范 JSON 定义完全一致；由独立 auditor 用真实临时仓库验证，不接受仅单测通过。

## 6. 后续

- 更新 schema 与任务包/任务书后重新派单，builder 必须提交实现并重写回执，状态不得沿用 `BLOCKED`。
- 独立 auditor 必须执行：端到端生成封本、只改指针不失效、改任一绑定资产失效、旧任务包逐字兼容。
