---
title: "PF-E1-OWNER-RECORD-01 交付回执"
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder
last_verified: 2026-12-21
verified_against: 763bce4559de1d9a811d3e63a7947229bb1d12e1
---

## 一句话结果

已完成纯内存合成核验核心 `src/core/e1-owner-record.ts`（导出 `evaluateE1OwnerRecord` 与只读 v1 类型）及对应测试与证据包，固定返回 `fixtureOnly: true` 与 `releaseAuthorized: false`，定向、类型检查、三项 E1 回归与文档校验均已实跑通过，止步于孤立纯函数交付待 lead 复核与外部独审。

## 变更文件

- `src/core/e1-owner-record.ts`
- `tests/e1-owner-record.test.ts`
- `docs/engineering/evidence/PF-E1-OWNER-RECORD-01/checks.txt`
- `docs/engineering/evidence/PF-E1-OWNER-RECORD-01/manifest.json`
- `docs/engineering/tasks/交付-PF-E1-OWNER-RECORD-01.md`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 已完成合成核验 | [checks.txt](docs/engineering/evidence/PF-E1-OWNER-RECORD-01/checks.txt)（`[C1]` 段，`node --test --test-name-pattern='^C1 ' tests/e1-owner-record.test.ts` 9/9 通过，退出码 0）。导出唯一运行时函数 `evaluateE1OwnerRecord` 与只读 v1 类型；实测 0/1/262144/262145 快照字节、0/1/128/129 事件数量、0/1/4096/4097 请求字节、基准长度、容器深度 4/5、安全整数与词法边界、BOM/非 ASCII/UTF-8 编码、严格键序/重复键/转义别名/假放行字段、标识正则与 SHA-256 边界。缺口：无真实文件字节读取。 |
| C2 | 已完成合成核验 | [checks.txt](docs/engineering/evidence/PF-E1-OWNER-RECORD-01/checks.txt)（`[C2]` 段，`node --test --test-name-pattern='^C2 ' tests/e1-owner-record.test.ts` 4/4 通过，退出码 0）。实测 `issue`/`change`/`revoke` 链校验、独立 `ownerId`/`authorityRef`/`actor` 核验、连续序号、严格递增 `recordedMs`、`prevSha256` 整事件规范字节摘要、单字段变异、重放、断链、并发分叉、过期后 `change`、多解禁止猜选、`revoke` 复述及撤销后追加拒绝。缺口：不核真实签发来源。 |
| C3 | 已完成合成核验 | [checks.txt](docs/engineering/evidence/PF-E1-OWNER-RECORD-01/checks.txt)（`[C3]` 段，`node --test --test-name-pattern='^C3 ' tests/e1-owner-record.test.ts` 2/2 通过，退出码 0）。实测外部基准 `asOfMs`/`lastSeq`/`snapshotSha256` 对旧前缀与同长替换拒绝（`STALE_ANCHOR`）、`FUTURE_EVENT`、任务书参考时刻表（99/100/101/199/200/201、150/159/160 变更与 `[149,160]` 跨界、149/150/151 撤销与 `[149,151]` 跨界）、旧序号 `SUPERSEDED` 及全量同源回滚局限展示。缺口：无独立可信墙钟与真实撤销完整性保证。 |
| C4 | 已完成合成核验 | [checks.txt](docs/engineering/evidence/PF-E1-OWNER-RECORD-01/checks.txt)（`[C4]` 段，`node --test --test-name-pattern='^C4 ' tests/e1-owner-record.test.ts` 3/3 通过，退出码 0）。逐例断言四键结构与 `fixtureOnly: true`、`releaseAuthorized: false`；验证 9 行优先级及行内顺序；实测 Proxy/已撤 Proxy/SharedArrayBuffer/可伸缩 ArrayBuffer/分离 ArrayBuffer/Buffer/子类/跨 realm `Uint8Array`/自属性 throwing getter/循环对象/`toPrimitive`/敏感哨兵值均不抛错、不触发钩子、不回显；静态检查零 I/O、零可变全局状态、零旧 E1 导入及零入口引用。 |
| C5 | 已完成合成核验 | [manifest.json](docs/engineering/evidence/PF-E1-OWNER-RECORD-01/manifest.json) 与 [checks.txt](docs/engineering/evidence/PF-E1-OWNER-RECORD-01/checks.txt)（`[RED]`、`[GREEN]`、`[C5]`、`[STATIC-AND-REGRESSIONS]`）。完成同摘要测试先 RED（退出码 1，19 项 2 通过 17 失败）后 GREEN 双跑（两次退出码 0，19/19 通过）；独立 SHA-256 与生命周期重放通过；`typecheck`、三项 E1 回归（312/312）与 `docs:check` 通过；已复算核心、测试、`checks.txt` 与 `manifest.json` 字节数及 SHA-256。 |

## 验证证据

### 1. 先红（RED）与后绿（GREEN）对比

- RED 测试文件锁：与 GREEN 相同 `tests/e1-owner-record.test.ts`（SHA-256 `f9a05e7b82ffc9188ff80f28c2867fbcfdb903eaf3aa895b6256f0e7cf767224`），最小无业务骨架 `src/core/e1-owner-record.ts`（SHA-256 `a247dc53162c80d403dbde83a426da3d3f7c10f913ff47fc545645b4bd6d2607`）。
- RED 执行命令：`node --test tests/e1-owner-record.test.ts`
  - 退出码：`1`
  - 关键输出：`ℹ tests 19` / `ℹ pass 2` / `ℹ fail 17` / `ℹ skipped 0`（实际返回 `'UNREADABLE'`，预期 `'TIME_UNKNOWN'`、`'SNAPSHOT_UNREADABLE'`、`'MATCH'` 等真实行为断言失败；完整原始日志见仓外 `/private/tmp/pf-e1-root-slice.LSxwx4/impl/logs/red-test.log` 与 `checks.txt` `[RED]` 段）。
- GREEN Run 1 命令：`node --test tests/e1-owner-record.test.ts`
  - 退出码：`0`
  - 关键输出：`ℹ tests 19` / `ℹ pass 19` / `ℹ fail 0` / `ℹ skipped 0`
- GREEN Run 2 命令：`node --test tests/e1-owner-record.test.ts`
  - 退出码：`0`
  - 关键输出：`ℹ tests 19` / `ℹ pass 19` / `ℹ fail 0` / `ℹ skipped 0`

### 2. 分组、类型检查、回归与文档校验

- `node --test --test-name-pattern='^C1 ' tests/e1-owner-record.test.ts`：退出码 `0`（9/9 通过）
- `node --test --test-name-pattern='^C2 ' tests/e1-owner-record.test.ts`：退出码 `0`（4/4 通过）
- `node --test --test-name-pattern='^C3 ' tests/e1-owner-record.test.ts`：退出码 `0`（2/2 通过）
- `node --test --test-name-pattern='^C4 ' tests/e1-owner-record.test.ts`：退出码 `0`（3/3 通过）
- `node --test --test-name-pattern='^C5 ' tests/e1-owner-record.test.ts`：退出码 `0`（1/1 通过）
- `npm run typecheck`（`tsc --noEmit` Version 7.0.2）：退出码 `0`
- `node --test tests/e1-originals.test.ts tests/e1-projection.test.ts tests/e1-preflight.test.ts`：退出码 `0`（312/312 通过）
- `npm run docs:check`：退出码 `0`（`文档校验通过（启动包 v4.6，工具 0.1.0）。`）

### 3. 字节与 SHA-256 复算（upstream 三件 + manifest.json）

- `src/core/e1-owner-record.ts`: `35071` bytes, sha256 `a17d731b8da1c6904c4577777314af0f57568df6c7ba1863bfb6718f5218d5ff`
- `tests/e1-owner-record.test.ts`: `59099` bytes, sha256 `f9a05e7b82ffc9188ff80f28c2867fbcfdb903eaf3aa895b6256f0e7cf767224`
- `docs/engineering/evidence/PF-E1-OWNER-RECORD-01/checks.txt`: `52187` bytes, sha256 `f42eda092df751be76c688cac0acb301c2fc8aef3b6fbab86dae61591ea19d65`
- `docs/engineering/evidence/PF-E1-OWNER-RECORD-01/manifest.json`: `3554` bytes, sha256 `ce951aa51116fb516472083f28e9ee5decf2c05b01c4c07decb12644d6319f4a`

### 4. 差异、状态、空白与 check-return 终检

- `git rev-parse HEAD`：`763bce4559de1d9a811d3e63a7947229bb1d12e1`（等于 setup OID `S`）
- `git diff --name-status --no-renames 763bce4559de1d9a811d3e63a7947229bb1d12e1`：空（无已跟踪文件被修改或删除）
- `git diff --check 763bce4559de1d9a811d3e63a7947229bb1d12e1`：退出码 `0`
- `git -c core.quotePath=false status --porcelain=v1 --untracked-files=all --ignored`：仅上述五件新增未跟踪普通文件（另加预先存在的忽略目录 `!! node_modules`）
- 五件新增文件直接空白检查：退出码 `0`（`whitespace_check_issues=0`，全部为普通文件、无符号链接、无 CRLF、无行尾空白、均以 LF 结尾）。
- `node src/cli.ts check-return --task=docs/engineering/tasks/PF-E1-OWNER-RECORD-01.task.json --receipt=docs/engineering/tasks/交付-PF-E1-OWNER-RECORD-01.md --base=763bce4559de1d9a811d3e63a7947229bb1d12e1 --json`：
  - 首次终检退出码：`0`（`ok: true`，`errors: 0`，`warnings: 1`，stderr 为空）。
  - 仅出现 CR-12 回执自列提醒（按合同保留 `docs/engineering/tasks/交付-PF-E1-OWNER-RECORD-01.md` 路径，不删项消警，交 lead 裁定）：
    - `rule`: `CR-12`
    - `severity`: `warning`
    - `path`: `docs/engineering/tasks/交付-PF-E1-OWNER-RECORD-01.md`（line 20）
    - `message`: `declared in ## 变更文件 but not actually changed: \`docs/engineering/tasks/交付-PF-E1-OWNER-RECORD-01.md\``

## 未验证

- 真实私有渠道 `~/.project-flow/owner/` 读写、来源固定、文件归属与权限、唯一原件与存在性未验（本片纯内存核心禁止任何 I/O 与环境访问）。
- 真实密码学签名/加密、独立可信墙钟、全局历史连续性与使用前撤销完整性未验（若历史、基准与时刻同源全量回滚，纯函数仍返回 `MATCH` 且 `fixtureOnly: true` / `releaseAuthorized: false`）。
- `brief`、`dispatch`、`run`、`managed`、`cli` 与 MCP 入口接线均未实现且未验。
- 全仓库测试 `npm test`（非 E1 用例）、`gate`、外部独立 reviewer 独审与正式验收未执行。

## 自决记录

- 决策：使用 `node:util` 的 `types`（`isProxy`、`isUint8Array`、`isArrayBuffer`、`isSharedArrayBuffer`）配合模块加载时缓存的 `TypedArray`/`ArrayBuffer` 内建 getter 采样 `snapshot`，并同时校验 `Object.getPrototypeOf(snapshot) === Uint8Array.prototype` 与 `detached`/`resizable`。理由：避免访问用户输入对象属性或触发 Proxy 陷阱，同时显式封闭 `Buffer`、`Uint8Array` 子类、跨 realm `Uint8Array`、可伸缩/分离/共享缓冲区。影响：仅依赖 `node:crypto` 与 `node:util` 纯内存类型判定，无任何 I/O 或外部状态。
- 决策：在 Row 3（`LIMIT`/`ENCODING`/`VERSION`/`FORMAT`）同时解析并比对 `snapshot` 与 `requestJson` 的最高优先级错误，在事件遍历时对整链 1..128 项按行内最高优先级汇总 Row 3 错、再按数组顺序在 Row 5 检查 `AUTHORITY` -> `CHAIN` -> `INTERVAL`。理由：确保行 3 优先于 `STALE_ANCHOR` 及语义错误，且符合 `FORMAT` 先于语义及行内顺次取码合同。影响：多错并存时优先级完全确定且可复现。

## 需要人工复核

- 若 `check-return` 对 `## 变更文件` 自列回执路径输出非阻断 CR-12 警告，请由 lead 按合同裁定（本回执按合同保留五件完整路径）。
- 信任边界复核：`MATCH` 仅代表给定合成输入与外部基准下的一致性核验，`fixtureOnly: true`、`releaseAuthorized: false`，绝不能替代未来 loader 对真实来源、权限、时间、独立撤销及 `doc_impact` / `agent-runs` 的正式门禁。
- 待 lead 只读复核最终五件字节与 SHA-256，并交外部独立 reviewer 在独立副本重算复验。

## 需要决定

无

## 经验系统交付检查

- adopted: `OP-006`（来源 `operator`，命中标签 `回执`）。做法：将 `doc_impact.update` 的 `checks.txt` 与 `manifest.json` 纳入声明与实际新增路径逐项对账，不把 lead 的 setup 文件计入施工变更，回执显式列出五件新增。结果与证据：在 `manifest.json` 的 `docImpact` 与本回执 `## 变更文件` 完成对账；`check-return` DOC-01 与 `git status` 核验无偏差。
- adopted: `L-002`（来源 `project`，命中标签 `回执`）。做法：明确区分 `unknown`、`invalid`、`fixture-match` 三类结果，在 `tests/e1-owner-record.test.ts` 用正反用例与先 RED 后 GREEN 双锁边界与失败优先级；遵循约束不接多入口、不修改既有 warning。结果与证据：19 个顶层测试先 RED（退出码 1）后 GREEN 双跑（退出码 0），见 `checks.txt`。
- not adopted: `OP-001`（来源 `operator`，补查命中）。理由：针对外部共享状态路径读写与来源合并，本片明确禁止一切外部状态与 I/O，不适用。
- not adopted: `L-001`（来源 `project`，补查命中）。理由：前提为多入口共享同一判定函数，本片明确禁止接入任何入口，不适用。
- 检索状态补充：据任务书检索记录，`kit` 在 lead 检索时 `state=unavailable`（指定目录不存在），未检索，不记作无匹配。
- new: `无新增`

## 本次发现

无新增
