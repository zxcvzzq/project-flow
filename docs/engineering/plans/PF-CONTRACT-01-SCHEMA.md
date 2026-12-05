---
title: PF-CONTRACT-01 派单契约封样与校验规范
doc_type: design
status: PREPARED
owner: lead
last_verified: 2026-12-05
verified_against: 39720b2390a23ab2ace702440749efec2b1f2215
---

# PF-CONTRACT-01 派单契约封样与校验规范

本文件冻结 PF-CONTRACT-01 的数据格式和失败语义。实现必须逐条满足；本文件不授权的行为不得增加。

> 2026-12-05 修订（v1.1）：修复任务包与封本互相嵌入原始字节哈希造成的循环依赖。`task_package` 资产改用任务包投影哈希；封本自身仍用原始字节哈希。见 §4、§5、§6、§9。此修订由首轮 builder 的 BLOCKED 回执触发，未改变其余字段和失败语义。

## 1. 目的与边界

派单前把"这次按什么验收"固化成一份仓库外封本（seal）。封本绑定任务包、验收条款、闸门、包清单、被引用的脚本/配置/测试/夹具和独立探针。`flow dispatch` 与 `flow run` 在生成 prompt、写 `--out`、启动执行器、写台账之前独立重算校验；任何不一致都以退出码 2 停止。

非目标：

- 不验证模型身份、会话身份或人的真实签名；只验证内容字节和声明的角色字段。
- 不替代 `flow check-return`、`flow gate` 或主会话裁决。
- 不自动生成批准、不自动轮换封本、不自动修改任务包。
- 不改变没有 `dispatch_contract` 的旧任务包行为。

## 2. 任务包字段

在现有任务包顶层增加可选对象：

```json
{
  "dispatch_contract": {
    "schema_version": 1,
    "plan_version": 1,
    "approval_ref": "OWNER-2026-12-05-PLAN57",
    "seal_path": "/Users/example/.project-flow/seals/PF-CONTRACT-02.seal.json",
    "seal_sha256": "<64 lowercase hex>",
    "protected_paths": ["tests/fixtures/contract-seal/protected/**"],
    "probe_ids": ["PROBE-001"]
  }
}
```

规则：

- `dispatch_contract` 缺省 = 旧行为，逐字保持现有 dispatch/run 路径。
- `schema_version` 必须为 `1`。
- `plan_version` 必须是大于等于 1 的整数。
- `approval_ref` 非空字符串。
- `seal_path` 非空；必须是仓库外真实路径（解析符号链接后仍不在仓库内）。
- `seal_sha256` 必须是 64 位小写十六进制；它是封本文件原始字节的 SHA-256。封本内 `task_package` 资产记录的是任务包投影哈希（§4），两者不构成循环。
- `protected_paths` 是仓库相对路径数组；每一项必须能被现有路径声明语法表达。
- `probe_ids` 是字符串数组；每一项必须唯一，且必须与封本 `probes[].probe_id` 一一对应。
- 任务包本身必须已提交在 `HEAD`，且工作区字节与 `HEAD` 中的 blob 完全一致；否则停止。

## 3. 封本格式

封本是独立 JSON 文件，UTF-8，无 BOM：

```json
{
  "schema_version": 1,
  "task_id": "PF-CONTRACT-02",
  "plan_version": 1,
  "approval": {
    "ref": "OWNER-2026-12-05-PLAN57",
    "approver": "owner",
    "approved_at": "2026-12-05T21:28:10+08:00",
    "scope": "PF-CONTRACT-02 only"
  },
  "criteria_sha256": "<64 lowercase hex>",
  "assets": [
    {"role": "task_package", "path": "docs/engineering/tasks/PF-CONTRACT-02.task.json", "sha256": "<64 hex>"},
    {"role": "gate", "path": "gate.json", "sha256": "<64 hex>"},
    {"role": "package_manifest", "path": "package.json", "sha256": "<64 hex>"},
    {"role": "test", "path": "tests/contract-seal.test.ts", "sha256": "<64 hex>"}
  ],
  "probes": [
    {
      "probe_id": "PROBE-001",
      "author": "auditor",
      "custodian": "ops",
      "path": "tests/fixtures/contract-seal/protected/probe-001.ts",
      "sha256": "<64 hex>",
      "handoff_ref": "docs/engineering/evidence/PF-CONTRACT-02/probe-001-handoff.md"
    }
  ]
}
```

字段规则：

- `schema_version` 必须为 `1`。
- `task_id` 必须等于任务包 `id`。
- `plan_version` 必须等于 `dispatch_contract.plan_version`。
- `approval.ref` 必须等于 `dispatch_contract.approval_ref`；`approver`、`approved_at`、`scope` 均非空。
- `criteria_sha256` 是任务包 `criteria` 数组按规范 JSON 序列化后的 SHA-256。
- `assets` 至少包含 `task_package`、`gate`、`package_manifest` 三个角色，每个角色至少一项。
- `assets` 中 `role=task_package` 的 `sha256` 按 §4 的投影规则计算，不按任务包原始文件字节；其余资产按 `HEAD` blob 原始字节计算。
- `assets[].role` 只允许：`task_package`、`plan`、`gate`、`package_manifest`、`script`、`config`、`test`、`fixture`。
- `assets[].path` 是仓库相对路径；必须是普通文件；不得是符号链接；必须存在于 `HEAD`。
- `probes[].probe_id` 唯一；`author`、`custodian`、`handoff_ref` 非空；`author` 与 `custodian` 必须不同。
- `probes[].path` 必须被 `protected_paths` 的某一项覆盖，且不得被任务包 `allowed_paths` 的任何一项覆盖。
- `probes[].sha256` 是探针文件在 `HEAD` 中的 blob 哈希。
- 空 `probes` 允许；此时 `probe_ids` 必须为空。

## 4. 规范 JSON 与哈希

- 规范 JSON：递归按键名升序排序；对象内无空白；UTF-8；数组保持原顺序；禁止 `undefined`、NaN、Infinity。
- `criteria_sha256` 的输入是任务包解析后的 `criteria` 数组，不是文件字节。
- 封本文件自身的 SHA-256 是原始字节哈希，十六进制小写，写入任务包 `seal_sha256`。
- 任务包投影：取任务包 JSON 的顶层对象，删除 `dispatch_contract.seal_sha256` 字段，其余字段保持原值，按规范 JSON 序列化；`assets` 中 `role=task_package` 的 `sha256` 是该投影 UTF-8 字节的 SHA-256。投影不删除 `dispatch_contract` 的其他字段，也不改写原文件；任务包工作区与 `HEAD` 字节仍须一致。
- 生成顺序：先写占位 `seal_sha256`（64 个 `0`）并计算投影哈希；把投影哈希写入封本 `task_package` 资产；写封本文件并计算原始字节哈希；把封本哈希写回任务包 `seal_sha256`。此后任务包投影哈希不变，封本哈希也不变。
- 校验顺序：先比较封本原始字节哈希；再用“当前任务包去掉 `seal_sha256` 后的投影”重算哈希，与封本 `task_package` 资产比较。两步都通过才算绑定；不得用任务包原始字节哈希与封本资产比较。
- `criteria_sha256` 的输入是任务包解析后的 `criteria` 数组，不是文件字节。
- 其他资产与探针的哈希是对 `HEAD:<path>` 的 blob 原始字节做 SHA-256；不是工作区文件，不是规范化后的 JSON。

## 5. 校验顺序与失败语义

`buildDispatchPrompt` 在现有任务包解析、路径声明检查之后，渲染 prompt 之前执行：

1. 若 `dispatch_contract` 缺省，直接返回旧行为。
2. 解析仓库根；确认任务包路径可映射为仓库相对路径。
3. 确认任务包在 `HEAD` 中，且工作区字节等于 `HEAD` blob。
4. 解析 `seal_path` 为真实路径；确认是普通文件、不是符号链接、不在仓库内。
5. 计算封本原始字节 SHA-256；与 `dispatch_contract.seal_sha256` 比较。
6. 解析封本并做结构校验。
7. 比较 `task_id`、`plan_version`、`approval_ref`。
8. 重算 `criteria_sha256`。
9. 逐个校验 `assets`：路径、角色、`HEAD` blob、哈希；`task_package` 使用 §4 投影哈希，其余使用 blob 原始字节哈希。
10. 逐个校验 `probes`：`probe_id` 集合、角色分离、`protected_paths` 覆盖、与 `allowed_paths` 不重叠、`HEAD` blob、哈希。
11. 全部通过才渲染 prompt。

任何一步失败：

- 抛出 `DispatchInputError`，消息点名失败字段/资产路径，提示如何修复。
- 退出码 2。
- 不生成 prompt，不写 `--out`，不启动执行器，不写 `agent-runs.jsonl` / `quota.jsonl`。
- 不自动修复、不自动降级、不回退到无封本路径。

`flow run` 必须复用同一条校验路径；不得在 `runTask` 内复制一份简化校验。

## 6. 版本与轮换

- 封本绑定的任务包内容（criteria、路径、模型声明等）变化会使旧封本失效；`seal_sha256` 指针本身不参与投影，改指针不改变投影哈希，但必须指向当前封本，旧封本只保留为历史证据。
- 封本绑定的任何其他内容变化（gate.json、package.json、被引用脚本/配置/测试/夹具/探针）都会使旧封本失效。
- 变更后必须：提升 `plan_version`、生成新 `approval_ref`、重新批准、重新生成封本、更新任务包 `seal_sha256`。
- 旧封本保留为历史证据，不得覆盖；旧封本对应结论不得复用到新版本。
- `plan_version` 只增不减；相同版本不允许换封本。

## 7. 独立探针交接

- 审计员写探针文本，交给独立 ops 落盘并登记 `handoff_ref`。
- 封本记录探针路径、作者、保管人、交接引用和哈希。
- 工具验证：内容存在、哈希匹配、作者与保管人不同、路径受保护且不在 builder 写集内。
- 工具不验证"谁真的写了这段文本"；角色分离是流程记录，不是密码学身份认证。

## 8. 兼容性

- 没有 `dispatch_contract` 的任务包保持现有行为，包括现有 warning、`--out`、model routing、ledger 写入。
- 现有 `access.*` / `review.*` 旧字段继续按现有规则解析；新字段只增加，不删除旧字段。
- 不新增 CLI 命令；不改 `gate.json`、`package.json` 或 `src/cli.ts`。
- 本包自身是最后一个手工冻结、不带封本的派单；从下一个包开始使用本机制。

## 9. 测试矩阵

至少覆盖：

1. 无 `dispatch_contract` 的旧任务包：dispatch 输出与改动前一致。
2. 合法封本：dispatch 成功，prompt 含任务 id，`--out` 正常写入。
3. 封本不存在、不是普通文件、是符号链接、在仓库内：拒绝。
4. `seal_sha256` 不匹配：拒绝，错误点名封本路径。
5. `task_id` / `plan_version` / `approval_ref` 不匹配：拒绝。
6. `criteria` 改动：拒绝；提升版本并重签后通过。
7. `gate.json` / `package.json` / 被引用脚本 / 测试 / 夹具 / 探针任一字节改动：拒绝。
8. 任务包工作区与 `HEAD` 不一致：拒绝。
9. 缺少 `task_package` / `gate` / `package_manifest` 角色：拒绝。
10. 探针 `author == custodian`、`handoff_ref` 为空、路径不在 `protected_paths`、路径命中 `allowed_paths`：拒绝。
11. 失败时 `--out` 不存在，run 的 sentinel 执行器未被调用，ledger 未新增。
12. 旧封本在新版本下拒绝，新封本通过，旧证据文件仍在。
13. 任务包写入新 `seal_sha256` 后，投影哈希保持不变；仅改指针不能使 `task_package` 资产失配。
14. 从占位指针开始可完成一次端到端封本生成；不得要求任务包原始字节哈希与封本资产相等。

## 10. 首包执行说明

PF-CONTRACT-01 自身：

- 由主会话人工冻结任务边界，不带 `dispatch_contract` 派单；这是计划 57 明确允许的唯一例外。
- builder 只实现机制和测试，不修改 `gate.json`、`package.json`、`src/cli.ts` 或任务包。
- 独立 auditor 必须用真实临时仓库执行正反例，不得只看测试文件。
- 通过后，从 `PF-GATE-01A` 开始，所有新派单必须带封本；旧任务包继续走兼容路径。
