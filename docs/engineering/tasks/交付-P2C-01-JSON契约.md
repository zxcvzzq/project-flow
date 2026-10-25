---
title: 交付记录 · P2C-01 JSON/错误契约冻结
doc_type: record
status: READY_FOR_REVIEW
owner: 施工子 Agent S
last_verified: 2026-10-25
verified_against: 63392e1
---

# 交付记录：P2C-01 JSON/错误契约冻结（RV-15）

- 任务状态：READY_FOR_REVIEW（待主会话审查与验收）
- 实现 Agent：施工子 Agent S
- 审查 Agent：主会话（非实现者）
- 关联需求 / 设计：DESIGN §17.3、RV-15；任务书 `docs/engineering/tasks/P2C-01-JSON契约.md`
- 风险等级：L2（跨命令输出契约；数组包装为有意的破坏性变更）
- 验证环境：macOS 26.6.2（Darwin arm64）；Node v24.14.1；npm 11.11.0；HEAD `63392e1`；验证时点 2026-10-25 CST
- 工作区说明：开工时 `git status --short` 只有任务书 `docs/engineering/tasks/P2C-01-JSON契约.md` 未跟踪；本任务未执行 `git add / commit / push`。

## 变更文件

- `src/cli.ts`（`JSON_SCHEMA_VERSION` / `JSON_MODE` / `withSchema` / `emitJsonError`；`fail()` 与全部 `report*Error`/internal 分支接入错误信封；doctor/check-return/score/handoff/gate 对象型成功输出加 `schemaVersion`；evidence add/list 包装；帮助补充 JSON 契约）
- `src/core/lesson.ts`（`ledgerJson` 返回 `{schemaVersion,entries}`；`lessonSuggestJson` 加 `schemaVersion`；新增 `LessonConflictError` 子类用于 `conflict` 错误码）
- `src/commands/lesson.ts`（重复收录改抛 `LessonConflictError`；缺台账的 `lesson list --json` 从字面量 `'[]'` 改为 `ledgerJson([])`）
- `tests/json-contract.test.ts`（新增 16 条：成功形状、usage/input/config/evidence/conflict/internal 错误、两份报告、帮助、人类模式回归）
- `tests/check-return.test.ts`、`tests/check-return-diff.test.ts`、`tests/doctor.test.ts`、`tests/e2e-flow.test.ts`、`tests/evidence.test.ts`、`tests/gate.test.ts`、`tests/handoff.test.ts`、`tests/lesson.test.ts`、`tests/lesson-core.test.ts`、`tests/lesson-suggest.test.ts`、`tests/lesson-suggest-core.test.ts`、`tests/score.test.ts`、`tests/task-package.test.ts`（更新既有 JSON 断言/parse helper）
- `docs/engineering/tasks/交付-P2C-01-JSON契约.md`（本文件）

范围：未修改 `package.json`、`package-lock.json`、`tsconfig.json`、`docs/kit/**`、`docs/DESIGN.md`、`README.md`、已有任务书/交付记录；未引入依赖；未改业务逻辑与人类输出（帮助文案按任务书 D 更新）。

## 实现摘要

### A. 成功 JSON 契约（schemaVersion=1）

所有 `--json` 成功输出顶层 `schemaVersion: 1`，命令内部对象/数组形状只在命令层包装：

| 命令 | 成功形状 | 变化 |
|---|---|---|
| check-return / doctor / score / handoff / gate | 原对象 + 顶层 `schemaVersion:1` | 只增字段 |
| lesson list | `{schemaVersion:1, entries:[{id,status,conclusion,source,date,hash}]}` | 数组 → 对象（破坏性，按 v1 读） |
| lesson suggest | `{schemaVersion:1, entries:[{id,conclusion,scope,hit,score}], limit}` | 加字段 |
| evidence add | `{schemaVersion:1, entry:{name,sha256,size,source,command?,date}}` | 单条 → 对象 |
| evidence list | `{schemaVersion:1, entries:[…]}` | 数组 → 对象（破坏性，按 v1 读） |

- 原字段名/类型不变；对象型用 `{schemaVersion:1, ...原对象}`（`schemaVersion` 在首位，不影响字段名）。
- `gate` 写盘的报告（`gate-latest.json`）保持原结构，**不加** `schemaVersion`；只有 stdout 的 `--json` 输出加。

### B. 错误 JSON 契约

`JSON_MODE = process.argv.includes('--json')`（无值旗标，任意位置）。失败时：

```json
{"schemaVersion":1,"ok":false,"error":{"code":"input","message":"…","hint":"…","path":"…"}}
```

- stdout 恰好一个对象；`stderr` 为空；退出码保持原来的 1/2；`hint`/`path` 无值时不输出。
- 错误源 → code 映射：

| 错误源 | code | 退出码 |
|---|---|---|
| `fail()`（缺参、未知选项/命令/子命令、非法组合、parseArgs 错误） | usage | 2 |
| check-return/brief/doctor/handoff/score 输入读取错误 | input | 2 |
| doctor 的 `ConfigError`（`.flow.json` 不可用） | config | 2 |
| gate 的 `GateInputError`（配置缺失/坏 JSON/目录、报告读写） | config | 2 |
| score 的 `EvidenceError`（证据非法/版本不兼容） | evidence | 1 |
| evidence add 同名已存在 | conflict | 1 |
| lesson 重复内容哈希（`LessonConflictError`） | conflict | 1 |
| lesson 缺节/缺字段/ID 不存在（`LessonContentError`） | input | 1 |
| 各命令未预期异常（internal 兜底） | internal | 2 |

### C. 报告与错误分离

- `check-return` 跑完但有 findings：仍是 `{schemaVersion,ok:false,summary,findings}` 报告对象，exit 1；不出现 `error`。
- `gate` 有失败步骤：仍是 `{schemaVersion,ok:false,…,steps}` 报告对象，exit 1。
- `doctor` 有 fail：仍是报告对象，exit 1。
- 只有输入/读取/解析失败、`score` 证据非法、`lesson` 内容不合规才走错误信封。

### D. 帮助与测试

- 顶层帮助新增「JSON 契约（--json）」段：成功形状、错误信封、code 取值、报告与错误分离；各命令段补充 `schemaVersion=1` 与数组/单条包装说明。
- 既有 13 份测试文件的 JSON 断言全部更新（含 `parseJson` helper 断言 schemaVersion）；新增 `tests/json-contract.test.ts` 16 条。

## 先红（实现前）

新增契约测试在 HEAD `63392e1` 源码上先跑：

```console
$ node --test tests/json-contract.test.ts
✖ 成功契约 · check-return 对象加顶层 schemaVersion，原字段不变
✖ 成功契约 · score 对象加顶层 schemaVersion，报告字段保留
✖ 成功契约 · lesson list 包装为 {schemaVersion,entries}
✖ 成功契约 · lesson suggest 在 {entries,limit} 上加 schemaVersion
✖ 成功契约 · evidence add 包装为 {schemaVersion,entry}，list 包装为 {schemaVersion,entries}
✖ 错误契约 · usage：check-return 缺 --task
✖ 错误契约 · usage：未知选项也不落回人类文案
✖ 错误契约 · input：check-return 任务包不存在（带 path 与 hint）
✖ 错误契约 · config：doctor 读到坏 .flow.json
✖ 错误契约 · evidence：score 证据非法（exit 1，不是报告）
✖ 错误契约 · conflict：evidence add 同名已存在（exit 1）
✖ 错误契约 · internal：读不到当前目录时仍是错误 JSON
✖ 报告契约 · check-return findings：报告对象加 schemaVersion，不是错误信封
✖ 报告契约 · gate failed：报告对象加 schemaVersion，不是错误信封
✖ 帮助契约 · 说明 schemaVersion=1 与错误 JSON
✔ 人类模式不变 · 同样缺 --task 时仍只写 stderr、stdout 为空
ℹ tests 16
ℹ pass 1
ℹ fail 15
$ echo $?
1
```

说明：唯一先绿的是 S4 人类模式回归（旧实现已满足），其余 15 条按预期红。实现完成后、更新既有断言前，全量套件跑出 19 条预期红（13 份既有测试的 JSON 形状断言 + `lesson list` 缺台账字面量 `'[]'`），确认既有测试确实覆盖到形状变化；随后逐一更新为 v1 断言。

## 后绿（实现后）

```console
$ npm run check
> project-flow@0.0.1 typecheck
> tsc --noEmit
> project-flow@0.0.1 test
> node --test tests/*.test.ts
ℹ tests 326
ℹ suites 0
ℹ pass 326
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
$ echo $?
0
```

326 = 基线 310 + 新增 16；既有 310 条全部通过（其中 13 份文件的 JSON 断言已按 v1 更新，未删用例）。

## 验收证据（S1—S7）

| ID | 可观察结果 | 命令/方式 | 结果 |
|---|---|---|---|
| S1 | 对象型成功 | `doctor --json`、check-return good、score、handoff、gate 成功 | 顶层 `schemaVersion:1`，原字段齐全（手工 + `json-contract.test.ts` + 各命令既有测试） |
| S2 | 数组/单条/检索 | `lesson list`、`evidence list`、`evidence add`、`lesson suggest` | `{schemaVersion,entries}` / `{schemaVersion,entry}` / `{schemaVersion,entries,limit}`（手工 + 契约测试） |
| S3 | 错误 JSON | 6 类 code 代表命令 | stdout 仅错误对象、stderr 空、exit 1/2（契约测试 7 条 + 手工） |
| S4 | 人类模式不变 | 不带 `--json` 的缺参/坏输入 | 现有文本/退出码不回归；全量既有测试绿 |
| S5 | 成功但 ok=false | check-return bad-04、gate 失败步骤 | 报告对象带 schemaVersion、`ok:false`、无 `error` 字段，exit 1 |
| S6 | 全量闸门 | `npm run check` | exit 0；326/326 |
| S7 | 边界 | `git status --porcelain` | 仅允许路径（见下） |

### 契约样例（手工实跑摘录，长输出截断）

```console
# S1 对象型
$ node src/cli.ts check-return --task=tests/fixtures/check-return/good/task.json \
    --receipt=tests/fixtures/check-return/good/receipt.md --json
{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}
EXIT=0

$ node src/cli.ts doctor --json
{"schemaVersion":1,"ok":true,"checks":[{"id":"D1","status":"ok",…}],"summary":{"ok":5,"warn":0,"fail":0}}
EXIT=0

$ node src/cli.ts handoff --json
{"schemaVersion":1,"dir":"/…/project-flow","branch":"main","head":"63392e1",…,"gate":{…}}
EXIT=0

$ node src/cli.ts gate --dir="$TMP" --json
{"schemaVersion":1,"head":null,…,"ok":true,"steps":[{"id":"ok","status":"passed",…}]}
EXIT=0

# S2 数组/单条/检索
$ node src/cli.ts lesson list --ledger=tests/fixtures/lesson/ledger-two.md --json
{"schemaVersion":1,"entries":[{"id":"L-001",…},{"id":"L-002",…}]}
EXIT=0

$ node src/cli.ts lesson suggest --tag=结论 --dir="$TMP" --json
{"schemaVersion":1,"entries":[{"id":"L-001",…,"score":1},…],"limit":3}
EXIT=0

$ node src/cli.ts evidence add --from="$TMP/build.log" --topic=构建日志 --date=2026-10-25 --dir="$TMP" --json
{"schemaVersion":1,"entry":{"name":"构建日志-2026-10-25.log","sha256":"9dfe77b0…","size":13,…}}
EXIT=0

$ node src/cli.ts evidence list --dir="$TMP" --json
{"schemaVersion":1,"entries":[{"name":"构建日志-2026-10-25.log",…}]}
EXIT=0

# S3 错误信封（stderr 均为空）
$ node src/cli.ts check-return --json
{"schemaVersion":1,"ok":false,"error":{"code":"usage","message":"缺少 --task（任务包 JSON 路径）。","hint":"修正参数后重试；运行 flow help 查看完整用法。"}}
EXIT=2

$ node src/cli.ts doctor --dir="$TMP" --json      # .flow.json 坏 JSON
{"schemaVersion":1,"ok":false,"error":{"code":"config","message":".flow.json 不是合法 JSON：…","hint":"…","path":"…/.flow.json"}}
EXIT=2

$ node src/cli.ts score --evidence=tests/fixtures/score/bad/evidence-not-string.json \
    --standard=tests/fixtures/score/standard.md --checklist=tests/fixtures/score/checklist.md --json
{"schemaVersion":1,"ok":false,"error":{"code":"evidence","message":"…items.A1.evidence 必须是非空字符串…","hint":"…","path":"items.A1"}}
EXIT=1

$ node src/cli.ts evidence add --from="$TMP/build.log" --topic=构建日志 --date=2026-10-25 --dir="$TMP" --json
{"schemaVersion":1,"ok":false,"error":{"code":"conflict","message":"同名证据已存在。","hint":"…","path":"…/构建日志-2026-10-25.log"}}
EXIT=1

$ node src/cli.ts lesson suggest --role=builder --dir="$TMP/bad" --json   # 坏台账
{"schemaVersion":1,"ok":false,"error":{"code":"input","message":"台账损坏：…","hint":"…","path":"…/经验台账.md"}}
EXIT=2

# internal：cwd 被删除（未预期异常）
$ sh -c 'cd "$D" && rmdir "$D" && exec node src/cli.ts doctor --json'
{"schemaVersion":1,"ok":false,"error":{"code":"internal","message":"ENOENT: process.cwd failed …","hint":"请把这段输出反馈给维护者；doctor 不修改文件（--fix 只创建目录）。"}}
EXIT=2

# S5 报告不是错误
$ node src/cli.ts check-return --task=…/bad-04/task.json --receipt=…/bad-04/receipt.md --json
{"schemaVersion":1,"ok":false,"summary":{"errors":1,"warnings":0},"findings":[{"rule":"CR-05",…}]}
EXIT=1

$ node src/cli.ts gate --dir="$TMP" --json       # 一个通过 + 一个失败
{"schemaVersion":1,…,"ok":false,"steps":[{"id":"ok","status":"passed"},{"id":"fail","status":"failed","exitCode":3}]}
EXIT=1

# S4 人类模式
$ node src/cli.ts check-return
(stderr) 缺少 --task（任务包 JSON 路径）。
(stderr) 用法：flow check-return --task=… [--json]
(stderr) 修法：修正参数后重试；运行 flow help 查看完整用法。
EXIT=2；stdout 为空
```

### S7 边界

```console
$ git status --porcelain
 M src/cli.ts
 M src/commands/lesson.ts
 M src/core/lesson.ts
 M tests/check-return-diff.test.ts
 M tests/check-return.test.ts
 M tests/doctor.test.ts
 M tests/e2e-flow.test.ts
 M tests/evidence.test.ts
 M tests/gate.test.ts
 M tests/handoff.test.ts
 M tests/lesson-core.test.ts
 M tests/lesson-suggest-core.test.ts
 M tests/lesson-suggest.test.ts
 M tests/lesson.test.ts
 M tests/score.test.ts
 M tests/task-package.test.ts
?? docs/engineering/tasks/P2C-01-JSON契约.md   # 开工前已在的未跟踪任务书
?? docs/engineering/tasks/交付-P2C-01-JSON契约.md
?? tests/json-contract.test.ts
```

全部落在允许路径：`src/cli.ts`、`src/commands/lesson.ts`、`src/core/lesson.ts`、`tests/**`、交付记录。未改禁止路径。

## 兼容说明（冻结 v1）

- **字段只增不改**：对象型命令原字段名/类型/顺序保持；插件可按旧字段读，忽略 `schemaVersion`。
- **数组包装是有意的破坏性变更**：`lesson list`、`evidence list` 从裸数组改为 `{schemaVersion,entries}`；`evidence add` 从裸条目改为 `{schemaVersion,entry}`。这是任务书 A 冻结的形状，旧读取方必须按 v1 读 `entries`/`entry`。
- **错误 JSON 是新增能力**：不带 `--json` 的人类错误文本、stderr 用法、退出码全部不变；`--json` 失败不再把人类文案写 stderr。
- **报告与错误分开**：`ok:false` 不能作为判断“是否错误信封”的依据——看是否存在 `error` 字段；check-return findings / gate failed / doctor fail 仍是报告。
- **错误码语义**：`usage`（参数/用法）、`input`（输入读取或内容不合规）、`config`（.flow.json 或 gate 配置/报告读写）、`evidence`（score 证据非法）、`conflict`（同名证据/重复经验）、`internal`（未预期异常）。退出码仍由原命令决定（1 校验/内容失败，2 用法/读取/解析失败，internal 统一 2）。
- **hint/path 可选**：没有值时键不出现；插件应把两者都当可选。
- **文件不动**：`gate-latest.json`、`index.json`、台账等落盘格式不加 `schemaVersion`，避免把 CLI 输出契约扩散到数据文件。

## 未验证

- 只验证 macOS arm64 + Node v24.14.1；Windows/Linux 的路径分隔、`/bin/sh`（internal 用例）未实测。
- 没有真实插件消费者；兼容性只由契约测试证明，未做“旧版读取方遇到新形状”的跨版本回放。
- `lesson add` / `lesson promote` / `scaffold` / `index` / `brief` 的选项表没有 `--json`：正常传 `--json` 会先被 `parseArgs` 判未知选项，走 `usage` 信封（exit 2）。因此任务书 B 提到的「lesson add 重复/缺字段 → input/conflict」映射虽已在 `reportLessonContentError` 实现（含 `LessonConflictError`），当前只能在该子命令未声明 `--json` 的边界下存在；若主会话要求 `lesson add` 也接受 `--json`，需要另行冻结其成功 JSON 形状（本任务 A 未定义，故未新增旗标）。
- `flow help --json` / `flow version --json` 仍输出人类文本（不是 JSON 命令，未在本任务 A 清单内）。
- 成功但带警告时 stderr 仍非空（如 check-return 未给 `--base` 的范围受限提示、任务包迁移警告）；契约 B 只要求“失败时 stderr 为空”，未改变成功路径的警告行为。
- 未做 JSON schema 机器校验/版本协商；只有 `schemaVersion=1` 常量，未来加字段靠只增不改。
- 未测并发/超长 JSON 的 stdout 写入完整性；实现沿用原 `process.stdout.write` + `process.exit` 路径，短输出由全量测试覆盖。

## 偏离

1. **新增 `LessonConflictError`（core/lesson.ts）**：为避免在 CLI 按错误文案猜 `input`/`conflict`，用子类承载冲突语义（仍是 `LessonContentError`，exit 1、人类输出不变）。属错误映射所必需的类型扩展。
2. **gate 的 `GateInputError` 统一映射为 `config`**：该类同时覆盖配置缺失/解析、项目目录与报告读写；任务书只给 code 清单未细分，选择最接近的 `config`，与 gate 帮助“配置、读取或写入错误”一致。
3. **全局 `JSON_MODE` 而非各命令 `values.json`**：按任务书 C 建议用 `process.argv.includes('--json')`，因此未声明 `--json` 的命令在参数错误时也会走 usage 信封（如 `brief ... --json`、`scaffold ... --json`）。这是 B「argv 出现 `--json` 即 JSON 错误出口」的直接结果，人类模式不受影响。
4. **`lesson list` 缺台账的内部 JSON 字面量从 `'[]'` 改为 `ledgerJson([])`**：包装后必须与其他路径同形状；命令层仅一行改动，未改语义。
5. **帮助文案改动多于“一句话”**：为使 D 可验收，顶层新增「JSON 契约」段并逐命令标注 schemaVersion/包装形状；未改命令行为。

## 本次发现

- 触发信号：给一批命令统一加 JSON 错误信封时，命令层错误类只区分“输入错误 / 内容错误”，CLI 无法仅凭退出码决定 `input` 还是 `conflict`，容易在出口处按文案猜。
- 一句话结论：错误码必须由命令层错误类型携带（必要时加最小子类），不能让统一出口根据文案/退出码猜；同时必须把 `ok:false` 的报告与错误信封用 `error` 字段显式分开。
- 证据：`src/core/lesson.ts` 的 `LessonConflictError`、`src/cli.ts` 的 `emitJsonError` 映射表；`tests/json-contract.test.ts` 6 类 code 与 2 条报告用例；`npm run check` exit 0（326/326）。
- 适用范围：任何需要把内部错误映射为稳定对外错误码的 CLI/API 边界。
- 失效条件：错误码改由运行时异常框架或统一 Result 类型携带，CLI 不再需要错误类分支时。
- 复核日期：2026-10-25。

## 经验系统交付检查

- 检索的相关经验/规则：`docs/engineering/ledger/` 无既有条目；按任务书、DESIGN §17.3 与既有 JSON 测试约定执行。
- 采用：RV-15“先冻结 schemaVersion/错误 JSON/兼容策略”的边界——只改输出形态与错误出口，不动业务逻辑与人类输出。
- 新增经验/知识/规则候选：1 条（见“本次发现”）；未写入台账，由主会话决定是否 `lesson add`。
- 新增正式经验/知识/规则 ID：无。
- 自动化固化：`tests/json-contract.test.ts` 16 条 + 13 份既有测试的 JSON 断言更新，随 `npm run check` 执行。
