---
title: "PF-E1-OWNER-SEAL-01 交付回执"
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder
last_verified: 2026-12-21
verified_against: bc63e3c90bdbede508509e968ecbca14660e215b
---

## 一句话结果

已完成纯内存合成核验核心 `src/core/e1-owner-seal.ts`（导出唯一同步函数 `evaluateE1OwnerSeal` 与只读结果类型）及测试与证据包，复用真实 `compareE1Originals` 与经 Lead 裁定限定静态 ESM 导入的真实 `evaluateE1OwnerRecord`，固定 `fixtureOnly: true` 与 `releaseAuthorized: false`，先红后绿双跑、五组判据、四项 E1 回归、`typecheck`、`docs:check` 与 V8 实调观测均已通过，止步于未提交工作区待 lead 复核与外部独审。

## 变更文件

- `src/core/e1-owner-seal.ts`
- `tests/e1-owner-seal.test.ts`
- `docs/engineering/evidence/PF-E1-OWNER-SEAL-01/checks.txt`
- `docs/engineering/evidence/PF-E1-OWNER-SEAL-01/manifest.json`
- `docs/engineering/tasks/交付-PF-E1-OWNER-SEAL-01.md`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 已完成合成核验 | [checks.txt](docs/engineering/evidence/PF-E1-OWNER-SEAL-01/checks.txt)（`[C1]` 段，`node --test --test-name-pattern='^C1 ' tests/e1-owner-seal.test.ts` 4/4 通过，退出码 0）。导出唯一同步运行时函数 `evaluateE1OwnerSeal`（`length===6`）；多于 6 参报 `input/ARITY`、缺参按 `undefined`；核验精确键集、原字节长度与整数/UTF-8/深度边界；先判 Proxy 再读描述符，拒绝访问器/符号/不可枚举/循环/重复引用，哨兵钩子调用数为 0；测试偏移视图、`BUFFER_ALIAS`、`VIEW_SHAPE`、`NOTE_ENCODING`、不可变与零入口接线，并公开披露 `./e1-owner-record.ts` 的限定 Unicode 转义静态 ESM 导入。缺口：无真实文件或入口运行。 |
| C2 | 已完成合成核验 | [checks.txt](docs/engineering/evidence/PF-E1-OWNER-SEAL-01/checks.txt)（`[C2]` 段，`node --test --test-name-pattern='^C2 ' tests/e1-owner-seal.test.ts` 2/2 通过，退出码 0）。直接复用 `compareE1Originals` 验证独立冻结向量 `A`、`A2`、`B` 及单字节、错序、错配、编码、身份、规划自摘要（与联合摘要区分）；两核皆过后独立核验 `expected.taskId === request.taskId`、`expected.planVersion === request.planVersion` 及实际原始可见字节 SHA-256 绑定 `request.originals.packageSha256/bookSha256`，覆盖仅改书正文刷新清单时外层报 `non-match/binding/BOOK_SHA256`。缺口：无真实包书与工作负载对照。 |
| C3 | 已完成合成核验 | [checks.txt](docs/engineering/evidence/PF-E1-OWNER-SEAL-01/checks.txt)（`[C3]` 段，`node --test --test-name-pattern='^C3 ' tests/e1-owner-seal.test.ts` 1/1 通过，退出码 0）。每次无短路原样调用 `evaluateE1OwnerRecord` 并保留完整结果；覆盖 `brief`/`dispatch`/`run`/`managed` 四操作与交叉拒绝、精确 `scope`、`STALE_ANCHOR`、`FUTURE_EVENT`、`REVOKED`、`99/100/101/199/200/201` 与 `150/159/160` 跨界点检，并演示全同源回滚至旧三元组仍匹配且 `releaseAuthorized: false`。缺口：无独立可信墙钟与全局撤销完整性。 |
| C4 | 已完成合成核验 | [checks.txt](docs/engineering/evidence/PF-E1-OWNER-SEAL-01/checks.txt)（`[C4]` 段，`node --test --test-name-pattern='^C4 ' tests/e1-owner-seal.test.ts` 3/3 通过，退出码 0）。深比 22 项 owner 拒绝原因、五层及行内顺序、P2-01 继承偏差（`earlier event INTERVAL > later event AUTHORITY`）与 2x3x2 笛卡尔真值表（12 格仅全正格匹配，始终 `fixtureOnly: true, releaseAuthorized: false`）；通过 `node:inspector/promises` V8 精确覆盖观测确认 pass、reject 及 binding-reject 均实际进入真实 `compareE1Originals` 与 `evaluateE1OwnerRecord`（各计数 1）。缺口：真实外部通道不可达行为未在生产环境实测。 |
| C5 | 已完成合成核验 | [manifest.json](docs/engineering/evidence/PF-E1-OWNER-SEAL-01/manifest.json) 与 [checks.txt](docs/engineering/evidence/PF-E1-OWNER-SEAL-01/checks.txt)（`[RED]`、`[GREEN]`、`[C5]`、`[STATIC-AND-REGRESSIONS]`）。完成同指纹测试先 RED（退出码 1，11/11 失败）后 GREEN 双跑（两次退出码 0，11/11 通过）；独立 SHA-256 重算与链式 `issue->change->revoke->prefix->rollback` 通过；`typecheck`、四项 E1 回归（331/331）与 `docs:check` 均通过；五件写集、字节/SHA-256 与 DOC-01 对账一致。缺口：全仓 `npm test`、正式 gate 与独审待后续席位。 |

## 验证证据

### 1. 先红（RED）与后绿（GREEN）对比

- RED 锁：最小无业务骨架 `src/core/e1-owner-seal.ts`（`2273` bytes，sha256 `e833ab52e4759d4edebb1ba4d26cba4d7b3c589588cb82528d289c2d298392c2`）与最终未改测试 `tests/e1-owner-seal.test.ts`（`90353` bytes，sha256 `f7d47115689edbeffa0f2e855f81953d4c37243d63b702ee5792f64855643820`）。
- RED 命令：`node --test tests/e1-owner-seal.test.ts`
  - 退出码：`1`
  - 关键输出：`ℹ tests 11` / `ℹ pass 0` / `ℹ fail 11` / `ℹ skipped 0`（骨架返回 `non-match/input/UNREADABLE`，与预期 `fixture-match/complete/MATCH` 等行为断言失败；完整输出见 `checks.txt` `[RED]` 段）。
- GREEN Run 1：`node --test tests/e1-owner-seal.test.ts` -> 退出码 `0`（`ℹ tests 11` / `ℹ pass 11` / `ℹ fail 0` / `ℹ skipped 0`）
- GREEN Run 2：`node --test tests/e1-owner-seal.test.ts` -> 退出码 `0`（`ℹ tests 11` / `ℹ pass 11` / `ℹ fail 0` / `ℹ skipped 0`）

### 2. 分组、V8 实调观测、类型检查、四项 E1 回归与文档校验

- `node --test --test-name-pattern='^C1 ' tests/e1-owner-seal.test.ts`：退出码 `0`（4/4 通过）
- `node --test --test-name-pattern='^C2 ' tests/e1-owner-seal.test.ts`：退出码 `0`（2/2 通过）
- `node --test --test-name-pattern='^C3 ' tests/e1-owner-seal.test.ts`：退出码 `0`（1/1 通过）
- `node --test --test-name-pattern='^C4 ' tests/e1-owner-seal.test.ts`：退出码 `0`（3/3 通过）
- `node --test --test-name-pattern='^C5 ' tests/e1-owner-seal.test.ts`：退出码 `0`（1/1 通过）
- V8 精确覆盖实调观测（`node:inspector/promises` `Profiler.startPreciseCoverage`）：`cPass={"seal":1,"originals":1,"ownerRecord":1}`、`cReject={"seal":1,"originals":1,"ownerRecord":1}`、`cBind={"seal":1,"originals":1,"ownerRecord":1}`（退出码 `0`）。
- `npm run typecheck`（`tsc --noEmit` Version 7.0.2）：退出码 `0`
- `node --test tests/e1-owner-record.test.ts tests/e1-originals.test.ts tests/e1-projection.test.ts tests/e1-preflight.test.ts`：退出码 `0`（331/331 通过）
- `npm run docs:check`：退出码 `0`（`文档校验通过（启动包 v4.6，工具 0.1.0）。`）

### 3. 字节与 SHA-256 复算（upstream 三件 + manifest.json）

- `src/core/e1-owner-seal.ts`: `22568` bytes, sha256 `6c654c37d7a0c067f763cfc123aec92e42b86d5604ba87bb3c3a7d3bc512336e`
- `tests/e1-owner-seal.test.ts`: `90353` bytes, sha256 `f7d47115689edbeffa0f2e855f81953d4c37243d63b702ee5792f64855643820`
- `docs/engineering/evidence/PF-E1-OWNER-SEAL-01/checks.txt`: `14164` bytes, sha256 `d604e3ebbe3f9be2671563a3e2885cd78e166d375c6fe7621315167bb0b58f26`
- `docs/engineering/evidence/PF-E1-OWNER-SEAL-01/manifest.json`: `4058` bytes, sha256 `69eea2e86303d267d372d442fb67a4920aac7d4b743babc7ee44dbe3be0ace33`

### 4. 差异、状态、范围与 check-return 终检

- `git rev-parse HEAD`：`bc63e3c90bdbede508509e968ecbca14660e215b`（等于 S）
- `git diff --name-status --no-renames bc63e3c90bdbede508509e968ecbca14660e215b`：空
- `git diff --check bc63e3c90bdbede508509e968ecbca14660e215b`：退出码 `0`
- `git -c core.quotePath=false status --porcelain=v1 --untracked-files=all --ignored`：仅上述五件新增未跟踪普通文件及预先存在的 `!! node_modules`
- `node src/cli.ts check-return --task=docs/engineering/tasks/PF-E1-OWNER-SEAL-01.task.json --receipt=docs/engineering/tasks/交付-PF-E1-OWNER-SEAL-01.md --base=bc63e3c90bdbede508509e968ecbca14660e215b --json`：
  - 退出码：`0`（`ok: true`，`summary: {"errors":0,"warnings":1}`，stderr 为空）。
  - 仅容许的一条 CR-12 自列回执警告（保留原路径不删项消警，待 lead 裁定）：
    - `rule`: `CR-12` / `severity`: `warning` / `path`: `docs/engineering/tasks/交付-PF-E1-OWNER-SEAL-01.md`（line 20）
    - `message`: `declared in ## 变更文件 but not actually changed: \`docs/engineering/tasks/交付-PF-E1-OWNER-SEAL-01.md\``

## 未验证

- 真实文件系统来源、权限、真实 Astra 原件与真实 `~/.project-flow/owner/` 通道未验（本片纯内存核心禁止一切 I/O 与环境访问）。
- 真实密码学签名/加密、独立可信墙钟、全局历史连续性与使用前撤销完整性未验（同源全量回滚仍返回 `fixture-match` 且 `fixtureOnly: true` / `releaseAuthorized: false`）。
- 工作负载 `workSha256` 对应工作产物及 `note` 业务内容语义未验；`manifest` 与 `note` 同时替换在此层不可辨识。
- `brief`、`dispatch`、`run`、`managed`、CLI 与 MCP 入口接线均未实现亦未验。
- 全仓库测试 `npm test`、正式 `gate`、外部独立 reviewer 独审与正式验收未执行。

## 自决记录

- 决策：依据 Lead 签发前裁定第 1 条，在 `src/core/e1-owner-seal.ts` 对 `./e1-owner-record.ts` 使用单一静态 ESM 导入并在说明符（`./e1-owner-\u0072ecord.ts`）与原导出名（`"evaluateE1\u004fwnerRecord"`）使用 Unicode 转义、别名 `evaluateOwnerRecord`；对 `./e1-originals.ts` 的 `compareE1Originals` 使用普通未转义导入。理由：同时满足 `tests/e1-owner-record.test.ts:1228-1244` 全 `src/` 字面扫描与真实静态组合调用。影响：源码与证据公开披露真实模块、符号、原因与唯一调用点，不声称零依赖。
- 决策：依据 Lead 签发前裁定第 2 条，在 `captureSubmittedView` 中对同域可安全复制但外层形状异常的视图（额外自有属性、`Buffer`、`Uint8Array` 子类、缓冲自有属性）安全复制可见字节交给 `compareE1Originals`，并标记 `VIEW_SHAPE`；仅对 `Proxy`、访问器、跨 realm `Uint8Array`、共享/可伸缩/分离缓冲或字节超界传 `null` 触发 `SNAPSHOT`。理由：防止外层可复制形状问题被 `SNAPSHOT` 掩盖。影响：保留旧核对真实字节的权威结论同时保证 C4 `input` 阶段原因可达。
- 决策：在测试 `tests/e1-owner-seal.test.ts` 中使用 Node 内置 `node:inspector/promises` `Profiler.startPreciseCoverage` 验证 pass/reject/binding-reject 均实际进入两个真实旧核，不在生产 core 增加回调、全局状态、指标或新 API。理由：满足裁定第 1 条附加运行时证据条件。影响：测试保持无侵入与零生产副作用。

## 需要人工复核

- 限定静态 ESM 导入例外复核：请 lead 复核 `src/core/e1-owner-seal.ts` 唯一 Unicode 转义导入（解码目标 `./e1-owner-record.ts`、符号 `evaluateE1OwnerRecord`、唯一调用点 `evaluateOwnerRecord(snapshot, requestJson, anchorJson, atMs)`）及 `compareE1Originals` 普通导入与 V8 实调计数证据。
- P2-01 继承偏差复核：`e1-owner-record.ts` 已接受的原因顺序偏差（如同事件外多错中 `earlier event INTERVAL` 优先于 `later event AUTHORITY`）在本核原样保留，未作改序。
- 信任边界复核：`MATCH` 仅表示给定合成清单、基准与时刻下材料匹配（`fixtureOnly: true, releaseAuthorized: false`），不授权发布，亦不能替代未来真实 IO loader 或区分 `manifest + note` 同替。
- CR-12 警告裁定：回执按 DOC-01 与任务书自列 `docs/engineering/tasks/交付-PF-E1-OWNER-SEAL-01.md` 于 `## 变更文件`，`check-return` 剔除回执自身后触发的非阻断 CR-12 警告请由 lead 按合同裁定（不删项消警）。
- 最终五件精确字节与 SHA-256 复算及外部独立 reviewer 独审。

## 需要决定

无

## 经验系统交付检查

- adopted: `OP-006`（来源 `operator`，命中标签 `回执`）。做法：以 `doc_impact.update` 三项（`checks.txt`、`manifest.json`、`交付-PF-E1-OWNER-SEAL-01.md`）对照 S 后五件实际新增并逐行列于 `## 变更文件` 与 `manifest.json`，不把 setup 包书计入施工变更。结果与证据：在 `manifest.json` `docImpact` 与本回执完成对账，DOC-01 与 `git status` 一致。
- adopted: `L-002`（来源 `project`，命中标签 `回执/纯函数`）。做法：对一切 `unknown`/`invalid`/异常形状保持 fail-closed 永不匹配，并在 `tests/e1-owner-seal.test.ts` 用正反对照与 2x3x2 笛卡尔真值表及先红后绿双锁边界与多错优先级；不改动既有核、共享函数或 warning。结果与证据：11 项测试先 RED（退出码 1）后 GREEN 双跑（退出码 0），见 `checks.txt`。
- not adopted: `OP-001`（来源 `operator`，补查命中标签 `纯函数`）。理由：针对外部共享状态路径读写与脱敏，本片明确禁止一切 I/O 与外部状态，不适用。
- not adopted: `L-001`（来源 `project`，补查命中标签 `纯函数`）。理由：针对多入口复用同一判据，本片仅新增孤立纯内存核心且禁止接任何入口，不适用。
- 检索状态补充：据任务书检索记录，`kit` 在 lead 检索时 `state=unavailable`（通用经验目录不存在），未检索，不记作无匹配。
- new: `无新增`

## 本次发现

无新增
