---
title: 交付记录 · PF-ENV-ISO-01 临时工作树与环境资源隔离
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: dsh-deepseek
last_verified: 2026-12-17
verified_against: 1a682b60a2e49841a7cb8d91f397b1dea0b154f6
---

# 交付记录 · PF-ENV-ISO-01 临时工作树与环境资源隔离

## 一句话结果

在冻结写集内为每角色增加环境隔离声明（workspace、动态/显式 loopback 端口、databaseKey、writableDependencyDir、运行环境变量名与离线/时钟策略）及可复用预检（`preflightEnvironmentIsolation`、`validateEnvironmentIsolation`、`createTaskClock`、`createDatabaseTestDouble`），并在 `doctor` 中以可选 D9 只读接入；合成正例与故障反例均按预期通过，但全量 `npm run check` 在本隔离沙箱的 TMPDIR 布局下有 37 个既有环境/非 git 测试失败，已如实记为未完成回归，未改动范围外代码。

## 变更文件

- `src/core/environment.ts`
- `src/commands/doctor.ts`
- `tests/environment-isolation.test.ts`
- `docs/engineering/tasks/交付-PF-ENV-ISO-01.md`
- `docs/engineering/evidence/PF-ENV-ISO-01/positive.md`
- `docs/engineering/evidence/PF-ENV-ISO-01/negative.md`
- `docs/engineering/evidence/PF-ENV-ISO-01/manifest.json`
- `docs/engineering/evidence/PF-ENV-ISO-01/red-before.log`
- `docs/engineering/evidence/PF-ENV-ISO-01/raw/green-targeted.log`
- `docs/engineering/evidence/PF-ENV-ISO-01/raw/doctor-fixtures.mjs`
- `docs/engineering/evidence/PF-ENV-ISO-01/raw/doctor-fixtures.log`
- `docs/engineering/evidence/PF-ENV-ISO-01/raw/full-check.log`

## 逐条判据结论

| 判据 | 结论 | 证据 |
|---|---|---|
| C1 | 达成：两任务在独立临时根用 loopback 动态端口、独立内存 DB 替身、注入 clock；分别写读哨兵、释放自己 8 个独占总线 lease 并保留其他所有者资源；测试与 CLI 正例均通过。 | `docs/engineering/evidence/PF-ENV-ISO-01/positive.md`、`docs/engineering/evidence/PF-ENV-ISO-01/raw/green-targeted.log` |
| C2 | 达成（本包行为范围）：复用端口（静态重复、活动端口、已 lease 端口）、相同 databaseKey、共享/越界可写依赖目录、缺必需变量、目标 root/head 漂移与 HEAD 不可核实均在启动前拒绝；拒绝路径不创建 lease/工作区，不终止端口占用者，报告与 CLI 均不含合成密钥值；既有 doctor/gate 无效输入回归通过。 | `docs/engineering/evidence/PF-ENV-ISO-01/negative.md`、`docs/engineering/evidence/PF-ENV-ISO-01/raw/doctor-fixtures.log` |
| C3 | 部分达成：diff 仅在冻结写集内；先红/后绿原件、实际命令/退出码/对象与 manifest 已落盘；目标全量回归因沙箱 TMPDIR 下的 37 个既有非 git/环境类失败未闭环，明确列于未验证。 | `docs/engineering/evidence/PF-ENV-ISO-01/manifest.json`、`docs/engineering/evidence/PF-ENV-ISO-01/raw/full-check.log` |

## 验证证据

### 先红（实现前）

```text
$ node --test tests/environment-isolation.test.ts
SyntaxError: The requested module '../src/core/environment.ts' does not provide an export named 'ENVIRONMENT_ISOLATION_RELATIVE'
ℹ tests 1
ℹ pass 0
ℹ fail 1
[exit code: 1]
```

原件：`docs/engineering/evidence/PF-ENV-ISO-01/red-before.log`。

### 后绿（实现后，实际命令与退出码）

```text
$ node --test tests/environment-isolation.test.ts
ℹ tests 12
ℹ pass 12
ℹ fail 0
[exit code: 0]
```

```text
$ node docs/engineering/evidence/PF-ENV-ISO-01/raw/doctor-fixtures.mjs
positive-two-independent-roles exit=0 D9=ok; reused-port/same-database-key/same-writable-dependency-dir/missing-required-variable/target-drift/offline-disabled exit=1 D9=fail; secretLeaked=false workspaceCreated=false
[exit code: 0]
```

```text
$ npm run typecheck
[exit code: 0]

$ npm run docs:check
文档校验通过（启动包 v4.6，工具 0.1.0）。
[exit code: 0]

$ node --test tests/doctor.test.ts tests/doctor-gate.test.ts tests/gate-environment.test.ts
ℹ tests 34
ℹ pass 34
ℹ fail 0
[exit code: 0]

$ npm run check
ℹ tests 1226
ℹ pass 1189
ℹ fail 37
[exit code: 1]
```

说明：全量失败集中在依赖“临时目录为干净非 git 目录”的既有测试（如 agent-runs 非 git 路径、run 非 git/ledger 用例）。本沙箱的 `os.tmpdir()` 指向隔离路径而非干净 `/tmp`，单独复跑 `tests/agent-runs.test.ts` 仍在基线逻辑上失败，与本包 environment/doctor 改动无交集；未通过放宽沙箱或修改范围外代码来掩盖。Raw 见 `docs/engineering/evidence/PF-ENV-ISO-01/raw/full-check.log`。本包相关回归与类型检查、文档检查均通过。

## 未验证

- 全量 `npm run check` 未在干净 TMPDIR/基线环境闭环（1189 pass / 37 fail）；失败为非 git/临时目录/运行台账相关既有测试，需 lead 在正确环境复跑或由基线负责人确认。补证条件：在 `TMPDIR=/tmp` 且无祖先 git 的隔离环境运行同一命令。
- 未启动真实 Compose/业务数据库或外部服务；C1/C2 仅使用本地临时目录、127.0.0.1 临时端口、内存 DB 替身与合成环境变量，真实 DB/凭据源未验证且本包禁止接触。
- 跨进程并发抢占租约的压力场景未验证；已验证同进程顺序复用与 `mkdir` EEXIST 冲突路径。
- 独立审计（Sol）与 Dot 签审未由 Builder 执行或代签；正式 gate/push/发布未操作。
- 交付候选提交本身无法在收据内自引用完整 OID；`verified_against` 与 manifest 绑定目标基线 `1a682b60a2e49841a7cb8d91f397b1dea0b154f6`，候选 D 由 lead 在固定提交后绑定。

## 自决记录

- 决策：把隔离声明作为可选文件 `docs/engineering/environment-isolation.json` 由 `doctor` 读取，缺省不新增检查项。理由：写集不含 `src/cli.ts`、`docs/DESIGN.md` 且既有 doctor 测试固定 6 项检查。影响：既有 doctor 输出与回归保持，D9 仅在声明存在时出现。
- 决策：要求 `writableDependencyDir` 位于本角色 workspace 内并对现有路径做 realpath 规范化。理由：直接阻断共享缓存与符号链接逃逸。影响：共享/越界依赖声明在启动前拒绝。
- 决策：`doctor` 的 D9 仅做只读静态/存在性/目标核对，不绑定端口、不取 lease、不创建工作区；异步 `preflightEnvironmentIsolation` 才分配动态端口并取独占 lease。理由：保持 doctor 只读契约。影响：启动前资源抢占入口为可复用库函数，由测试与后续调用方使用。
- 决策：报告中的环境变量只输出 `source: "runtime"` 与 `present`，不输出值；错误/CLI 同样只含变量名。影响：满足凭据仅来源/存在性要求。
- 决策：manifest 不包含自身哈希（自引用），候选提交 OID 由 lead 固定后记录；原始证据日志保持原样未删改。

## 需要人工复核

- 在干净基线/TMPDIR 环境复跑全量 `npm run check`，确认 37 个失败为既有沙箱环境差异并补全 C3 影响面证据。
- 审核可选声明路径约定与 `writableDependencyDir` 必须位于 workspace 内的设计边界。
- 由 Dot/lead 固定候选交付提交 D、回执 blob 后交独立 Sol 审计；Builder 未签审计结论。

## 需要决定

- needs: lead
- blocking: false
- question: 是否接受 `docs/engineering/environment-isolation.json` 作为本包 D9 的可选环境预检声明入口（写集不含 CLI 参数与 DESIGN 文档），后续再由独立包接正式入口/文档？
- options: (A) 接受该固定相对路径约定并在后续包决定 CLI/文档接线；(B) 要求本包改用其他入口（需扩写集或由 lead 另行裁决）。
- recommendation: A——当前实现保持既有 CLI/doctor 契约与回归，且声明预检行为已有可复算证据。
- consequence: 选 B 需退回扩写集并重跑影响面回归；选 A 不改变本文写集和既有输出形状。

## 经验系统交付检查

- 采纳 LESSON-GEN-005：C1/C2 以独立临时根、独立 databaseKey/依赖缓存、内存 DB 替身、动态端点和各自清理实现无串扰，并验证释放只清理自己的 lease。
- 未采用 OP-003：与任务包 rejected 理由一致，本片优先使用冻结快照中直接对应独验反例的条目，不另注入泛标签命中。
- 新增：无新增。

## 本次发现

无新增
