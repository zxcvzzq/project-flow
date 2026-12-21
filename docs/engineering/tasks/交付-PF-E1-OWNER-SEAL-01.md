---
title: "PF-E1-OWNER-SEAL-01 交付回执"
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder
last_verified: 2026-12-21
verified_against: 66cc39b086ab757c490c9805b7717d0d50c68075
---

## 一句话结果

已完成 PF-E1-OWNER-SEAL-01 返工修复（Attempt 02 / Rework R1，基于被拒基线 `F_old = 66cc39b086ab757c490c9805b7717d0d50c68075`，对照 setup 基线 `S = bc63e3c90bdbede508509e968ecbca14660e215b`）：在 `src/core/e1-owner-seal.ts` 根治 P1 原型链敏感 `instanceof` 漏洞（以无钩子边界内建检测 `hasHooklessSameRealmPrototype` 替代提交视图与后备缓冲的 `instanceof`，先判 `types.isProxy` 绝不触发 `Proxy` 原型 `getPrototypeOf` 陷阱），新增视图/缓冲/快照 `Proxy` `[[Prototype]]` 非抛出与抛出陷阱回归用例并通过先红后绿双跑、五组判据、四项 E1 回归、`typecheck` 与 `docs:check`，保持纯内存、零 I/O、无入口接线与 `fixtureOnly: true` / `releaseAuthorized: false`，止步于未提交工作区待 lead 复核与外部独审。

## 变更文件

- `src/core/e1-owner-seal.ts`
- `tests/e1-owner-seal.test.ts`
- `docs/engineering/evidence/PF-E1-OWNER-SEAL-01/checks.txt`
- `docs/engineering/evidence/PF-E1-OWNER-SEAL-01/manifest.json`
- `docs/engineering/tasks/交付-PF-E1-OWNER-SEAL-01.md`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 已完成合成核验（P1 根治已验证） | [checks.txt](docs/engineering/evidence/PF-E1-OWNER-SEAL-01/checks.txt)（`[C1]` 段，`node --test --test-name-pattern='^C1 ' tests/e1-owner-seal.test.ts` 6/6 通过，退出码 0）。导出唯一同步运行时函数 `evaluateE1OwnerSeal`（`length===6`）；移除 `captureSubmittedView` 中 `instanceof Uint8Array` 与 `instanceof ArrayBuffer`，改用 `hasHooklessSameRealmPrototype`（逐跳先 `types.isProxy` 拦截、最多 8 跳仅用捕获的 `Object.getPrototypeOf`）；覆盖真实 `Uint8Array` 视图与后备 `ArrayBuffer`（含 1 跳/2 跳及 `snapshot`）的 `Proxy` `[[Prototype]]` 非抛出与抛出 `getPrototypeOf` 陷阱，均得 `hookCalls===0`、无异常逃逸、无哨兵泄漏、受控 `non-match`（`originals/SNAPSHOT` 或 `owner/SNAPSHOT_UNREADABLE`）且 `fixtureOnly: true, releaseAuthorized: false`；保留 `SubUint8`/`Buffer` 为 `VIEW_SHAPE`、跨 realm 为 `SNAPSHOT`；静态扫描 `instanceof` 为 0、无新增依赖/I/O/入口，公开披露 `./e1-owner-record.ts` 限定 Unicode 转义静态 ESM 导入。局限：仅内存合成样本，无真实文件或入口运行。 |
| C2 | 已完成合成核验 | [checks.txt](docs/engineering/evidence/PF-E1-OWNER-SEAL-01/checks.txt)（`[C2]` 段，`node --test --test-name-pattern='^C2 ' tests/e1-owner-seal.test.ts` 2/2 通过，退出码 0）。直接复用 `compareE1Originals` 核验独立冻结向量 `A`、`A2`、`B` 及单字节、错序、错配、编码、身份、规划自摘要（与联合摘要区分）；两核皆过后独立核验 `expected.taskId === request.taskId`、`expected.planVersion === request.planVersion` 及实际原始可见字节 SHA-256 绑定 `request.originals.packageSha256/bookSha256`，覆盖仅改书正文刷新清单时外层报 `non-match/binding/BOOK_SHA256`。局限：仅内存合成样本，无真实 Astra 原件与包书文件对照。 |
| C3 | 已完成合成核验 | [checks.txt](docs/engineering/evidence/PF-E1-OWNER-SEAL-01/checks.txt)（`[C3]` 段，`node --test --test-name-pattern='^C3 ' tests/e1-owner-seal.test.ts` 1/1 通过，退出码 0）。每次无短路原样调用 `evaluateE1OwnerRecord` 并保留完整结果；覆盖 `brief`/`dispatch`/`run`/`managed` 四操作与交叉拒绝、精确 `scope`、`STALE_ANCHOR`、`FUTURE_EVENT`、`REVOKED`、`99/100/101/199/200/201` 与 `150/159/160` 跨界点检，并演示全同源回滚至旧三元组仍匹配且 `releaseAuthorized: false`。局限：无真实负责人记录、真实墙钟或全局撤销完整性。 |
| C4 | 已完成合成核验 | [checks.txt](docs/engineering/evidence/PF-E1-OWNER-SEAL-01/checks.txt)（`[C4]` 段，`node --test --test-name-pattern='^C4 ' tests/e1-owner-seal.test.ts` 3/3 通过，退出码 0）。深比 22 项 owner 拒绝原因、五层及行内顺序、P2-01 继承偏差（`earlier event INTERVAL > later event AUTHORITY`）与 2x3x2 笛卡尔真值表（12 格仅全正格匹配，始终 `fixtureOnly: true, releaseAuthorized: false`）；通过 `node:inspector/promises` V8 精确覆盖观测确认 pass、reject 及 binding-reject 均实际进入真实 `compareE1Originals` 与 `evaluateE1OwnerRecord`（各计数 `>=1`）。局限：无真实外部通道与实际签名/运行环境。 |
| C5 | 已完成合成核验 | [manifest.json](docs/engineering/evidence/PF-E1-OWNER-SEAL-01/manifest.json) 与 [checks.txt](docs/engineering/evidence/PF-E1-OWNER-SEAL-01/checks.txt)（`[RED]`、`[GREEN]`、`[C5]`、`[STATIC-AND-REGRESSIONS]`）。完成针对被拒 `F_old` 的 P1 回归先 RED（退出码 1，复现 `hookCalls` `1 !== 0`）后 GREEN 双跑（两次退出码 0，13/13 通过）；独立 SHA-256 重算与链式 `issue->change->revoke->prefix->rollback` 通过；`typecheck`、四项 E1 回归（331/331）与 `docs:check` 均通过；五件写集、字节/SHA-256 与 DOC-01 对账一致。局限：全仓 `npm test`、正式 `gate` 与外部独审未执行，禁止自批或提交。 |

## 验证证据

### 1. 被拒基线 F_old 与 P1 根治说明

- 被拒 Attempt 01 提交 `F_old = 66cc39b086ab757c490c9805b7717d0d50c68075` 存在 P1 漏洞：`captureSubmittedView` 对外部传入视图和缓冲执行 `value instanceof Uint8Array` 与 `buffer instanceof ArrayBuffer`，当真实 `Uint8Array` 或其后备 `ArrayBuffer` 的 `[[Prototype]]` 为带 `getPrototypeOf` 陷阱的 `Proxy` 时会触发外部钩子（`hookCalls = 1`）。
- 根治方案：在 `src/core/e1-owner-seal.ts` 移除所有 `instanceof` 检查，改以无钩子 `hasHooklessSameRealmPrototype`（在每次读取 `[[Prototype]]` 前以 `types.isProxy` 阻断，有界 `MAX_PROTO_HOPS = 8`）结合 `types.isUint8Array` / `types.isArrayBuffer` / `types.isSharedArrayBuffer` 及内建槽位 getter 判定同域与后备缓冲合法性。

### 2. 先红（RED against F_old）与后绿（GREEN）对比

- RED 锁：`F_old` 核心 `src/core/e1-owner-seal.ts`（`22568` bytes，sha256 `6c654c37d7a0c067f763cfc123aec92e42b86d5604ba87bb3c3a7d3bc512336e`）与新增 P1 回归后的 `tests/e1-owner-seal.test.ts`（`96462` bytes，sha256 `93b0c8db80e477ba41763bdef1f91c4470e0aad31f4985fe2a1a4f36b62ea706`）。
- RED 命令 1：`node --test --test-name-pattern='^C1 proxy prototype' tests/e1-owner-seal.test.ts`
  - 退出码：`1`
  - 关键输出：`ℹ tests 2` / `ℹ pass 0` / `ℹ fail 2`（`AssertionError [ERR_ASSERTION]: view proxy getPrototypeOf trap fired on note: 1 !== 0` 与 `buffer proxy getPrototypeOf trap fired on note: 1 !== 0`）。
- RED 命令 2：`node --test tests/e1-owner-seal.test.ts`
  - 退出码：`1`
  - 关键输出：`ℹ tests 13` / `ℹ pass 11` / `ℹ fail 2`（新增 2 项 P1 回归在 `F_old` 上均因 `1 !== 0` 失败）。
- GREEN Run 1：`node --test tests/e1-owner-seal.test.ts` -> 退出码 `0`（`ℹ tests 13` / `ℹ pass 13` / `ℹ fail 0` / `ℹ skipped 0`）
- GREEN Run 2：`node --test tests/e1-owner-seal.test.ts` -> 退出码 `0`（`ℹ tests 13` / `ℹ pass 13` / `ℹ fail 0` / `ℹ skipped 0`）

### 3. 分组、类型检查、四项 E1 回归与文档校验

- `node --test --test-name-pattern='^C1 ' tests/e1-owner-seal.test.ts`：退出码 `0`（6/6 通过）
- `node --test --test-name-pattern='^C2 ' tests/e1-owner-seal.test.ts`：退出码 `0`（2/2 通过）
- `node --test --test-name-pattern='^C3 ' tests/e1-owner-seal.test.ts`：退出码 `0`（1/1 通过）
- `node --test --test-name-pattern='^C4 ' tests/e1-owner-seal.test.ts`：退出码 `0`（3/3 通过）
- `node --test --test-name-pattern='^C5 ' tests/e1-owner-seal.test.ts`：退出码 `0`（1/1 通过）
- `npm run typecheck`（`tsc --noEmit` Version 7.0.2）：退出码 `0`
- `npm run docs:check`：退出码 `0`（`文档校验通过（启动包 v4.6，工具 0.1.0）。`）
- `node --test tests/e1-owner-record.test.ts tests/e1-originals.test.ts tests/e1-projection.test.ts tests/e1-preflight.test.ts`：退出码 `0`（331/331 通过）

### 4. 字节与 SHA-256 复算（upstream 三件 + manifest.json）

- `src/core/e1-owner-seal.ts`: `23132` bytes, sha256 `9ee0154a763589b89ceb3243a674dc90c68379a5d3e1639b3f86dff82df7e78e`
- `tests/e1-owner-seal.test.ts`: `96462` bytes, sha256 `93b0c8db80e477ba41763bdef1f91c4470e0aad31f4985fe2a1a4f36b62ea706`
- `docs/engineering/evidence/PF-E1-OWNER-SEAL-01/checks.txt`: `15654` bytes, sha256 `52a963ac46d9a0cdb4a6acc6fda69211f21f58dce541ace14e0cac23d47764e8`
- `docs/engineering/evidence/PF-E1-OWNER-SEAL-01/manifest.json`: `4279` bytes, sha256 `ae74f8fa002ed7c55c6bdfee6331fef71a3248bf9fe1689d35b7310e9cb2d646`

### 5. 基线范围与 check-return 终检

- `git rev-parse HEAD`：`66cc39b086ab757c490c9805b7717d0d50c68075`（`F_old`，未提交/未 amend/未 push）
- `git diff --name-status --no-renames bc63e3c90bdbede508509e968ecbca14660e215b`：仅上述五件允许路径（含工作区对核心、测试、证据与回执的返工修改）
- `node src/cli.ts check-return --task=docs/engineering/tasks/PF-E1-OWNER-SEAL-01.task.json --receipt=docs/engineering/tasks/交付-PF-E1-OWNER-SEAL-01.md --base=bc63e3c90bdbede508509e968ecbca14660e215b --json`：退出码 `0`（`ok: true`，`errors: 0`，`warnings: 1`，仅保留回执自列 `CR-12` 已知警告，待 lead 裁定）。

## 未验证

- 真实文件系统来源、权限、真实 Astra 原件、真实负责人记录与真实 `~/.project-flow/owner/` 通道未验（纯内存核心禁止一切 I/O 与环境访问）。
- 真实密码学签名/加密、独立可信墙钟、网络与密钥、全局历史连续性与使用前撤销完整性未验（同源全量回滚仍返回 `fixture-match` 且 `fixtureOnly: true` / `releaseAuthorized: false`）。
- 工作负载 `workSha256` 对应工作产物及 `note` 业务内容语义未验；`manifest` 与 `note` 同时替换在此层不可辨识。
- `brief`、`dispatch`、`run`、`managed`、CLI 与 MCP 入口接线均未实现亦未验。
- 全仓库测试 `npm test`、正式 `gate`、外部独立 reviewer 独审与正式验收未执行。

## 自决记录

- 决策：在 `src/core/e1-owner-seal.ts` 使用有界 `hasHooklessSameRealmPrototype`（逐跳先 `types.isProxy` 拦截、最多 8 跳仅用模块加载期捕获的 `Object.getPrototypeOf`）替代 `captureSubmittedView` 中的 `instanceof Uint8Array` 与 `instanceof ArrayBuffer`。理由：在完全消除原型链 `Proxy` `getPrototypeOf`/`Symbol.hasInstance` 钩子风险的同时，保持既有契约（同域 `SubUint8`/`Buffer` 复制后判 `VIEW_SHAPE`、跨 realm 判 `SNAPSHOT`、`Proxy` 原型直接拒绝为 `SNAPSHOT` 且 `hookCalls===0`）。影响：无运行时外部钩子路径、无新增依赖或 API。
- 决策：依据 Lead 签发前裁定第 1 条与第 2 条，保留 `./e1-owner-\u0072ecord.ts` 唯一 Unicode 转义静态 ESM 导入、`./e1-originals.ts` 普通导入及外层形状复制分离，并在测试中使用 `node:inspector/promises` 做非侵入 V8 实调计数。理由与影响：沿用既定静态纯度与旧核边界约束。

## 需要人工复核

- P1 返工根治复核：请 lead 与外部独立 reviewer 复核 `hasHooklessSameRealmPrototype` 与新增 2 项 `Proxy` `[[Prototype]]` 回归测试（对 `F_old` 先红复现 `1 !== 0`、修复后 `hookCalls===0`）。
- 限定静态 ESM 导入与 P2-01 继承偏差复核：`src/core/e1-owner-seal.ts` 唯一 Unicode 转义导入、`e1-owner-record.ts` 原样继承的 P2-01 原因顺序偏差、以及 `fixtureOnly: true, releaseAuthorized: false` 信任边界。
- CR-12 警告裁定：回执按 DOC-01 自列 `docs/engineering/tasks/交付-PF-E1-OWNER-SEAL-01.md` 于 `## 变更文件`，`check-return` 剔除回执自身后触发的非阻断 CR-12 警告请由 lead 裁定（不删项消警）。
- 最终五件精确字节与 SHA-256 复算、全仓 `npm test`、`gate` 及正式验收决定。

## 需要决定

无

## 经验系统交付检查

- adopted: `OP-006`（来源 `operator`，命中标签 `回执`）。做法：以 `doc_impact.update` 三项（`checks.txt`、`manifest.json`、`交付-PF-E1-OWNER-SEAL-01.md`）对照 `S` 后五件实际变更并逐行列于 `## 变更文件` 与 `manifest.json`，不把 setup 包书计入施工变更。结果与证据：在 `manifest.json` `docImpact` 与本回执完成对账，DOC-01 与 `git diff --name-status` 一致。
- adopted: `L-002`（来源 `project`，命中标签 `回执/纯函数`）。做法：对一切 `unknown`/`invalid`/`Proxy` 原型保持 fail-closed 永不匹配，并在 `tests/e1-owner-seal.test.ts` 用正反对照、2x3x2 笛卡尔真值表及针对 `F_old` 的先红后绿双锁边界与 `hookCalls===0`。结果与证据：13 项测试对 `F_old` 先 RED（退出码 1）后 GREEN 双跑（退出码 0），见 `checks.txt`。
- not adopted: `OP-001`（来源 `operator`，补查命中标签 `纯函数`）。理由：针对外部共享状态路径读写与脱敏，本片明确禁止一切 I/O 与外部状态，不适用。
- not adopted: `L-001`（来源 `project`，补查命中标签 `纯函数`）。理由：针对多入口复用同一判据，本片仅新增孤立纯内存核心且禁止接任何入口，不适用。
- 检索状态补充：据任务书检索记录，`kit` 在 lead 检索时 `state=unavailable`（通用经验目录不存在），未检索，不记作无匹配。
- new: `无新增`

## 本次发现

无新增
