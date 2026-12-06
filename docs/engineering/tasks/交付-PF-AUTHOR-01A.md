---
title: 交付记录 · PF-AUTHOR-01A
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder-dsh-deepseek
last_verified: 2026-12-06
verified_against: 0a4b346b95e024d11869727b43b1ac0b404d5122
---

# 交付记录：PF-AUTHOR-01A 起草来源合同

## 一句话结果

任务包新增可选顶层 `authoring`：共享解析器在 `id` 之后严格校验形状，`src/core/authoring.ts` 承载语义核验（Astra 或逐字相等的 waiver.substitute、三段 `output_ref` 绑定包 id 与正整数 plan_version、`content_sha256` 只核形状）；`brief`、`dispatch`、`run` 在渲染、写 `--out`、解析候选、启动执行器、写台账之前对同一解析快照调用同一个 `assertAuthoringDeclaration`，坏来源一律 exit 2 且无副作用；无 `authoring` 的旧包 stdout/stderr 经改前改后 SHA-256 比对逐字不变。01A 只落合同与校验，不核原件、不重算摘要、不强制缺来源包（属 PF-AUTHOR-01B）。

## 变更文件

- `src/core/authoring.ts`
- `src/core/task-package.ts`
- `src/core/brief.ts`
- `src/commands/brief.ts`
- `src/commands/dispatch.ts`
- `src/commands/run.ts`
- `tests/authoring.test.ts`
- `tests/task-package-core.test.ts`
- `tests/brief.test.ts`
- `tests/dispatch.test.ts`
- `tests/run.test.ts`
- `docs/DESIGN.md`
- `docs/engineering/evidence/PF-AUTHOR-01A/legacy-diff.md`
- `docs/engineering/evidence/PF-AUTHOR-01A/negative-matrix.md`
- `docs/engineering/evidence/PF-AUTHOR-01A/red-before-green.red.log`
- `docs/engineering/evidence/PF-AUTHOR-01A/red-before-green.green.log`
- `docs/engineering/evidence/PF-AUTHOR-01A/targeted-tests.log`
- `docs/engineering/evidence/PF-AUTHOR-01A/typecheck.log`
- `docs/engineering/evidence/PF-AUTHOR-01A/npm-check.log`
- `docs/engineering/evidence/PF-AUTHOR-01A/docs-check.log`
- `docs/engineering/evidence/PF-AUTHOR-01A/check-return.log`

回执自身按仓内惯例与 CR-12 口径不计入本清单。实现与证据提交于 0a4b346b95e024d11869727b43b1ac0b404d5122；本回执随后提交。

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 满足 | `src/core/authoring.ts:92` 的 `parseAuthoringShape` 校验 `authoring`/`seat`/`output_ref`/`content_sha256`/`waiver` 形状，`:153` 的 `assertAuthoringDeclaration` 校验 seat、三段 `output_ref` 与正整数 plan_version 绑定，`:195` 的 `validateAuthoring` 合并两步；`src/core/task-package.ts:517` 起在解析 `id` 之后、`criteria`/`experience`/路径之前调用，错误均由 `TaskPackageError` 点名 `authoring.<field>` 与任务 id。无 `authoring` 的包不写 `planVersion`/`authoring` 字段（解析对象形状不变），无新增警告，渲染/`stderr` 经改前改后哈希比对逐字一致（`legacy-diff.md`）。 |
| C2 | 满足 | `src/commands/brief.ts:267`、`src/commands/dispatch.ts:372`、`src/commands/run.ts:454` 都在各自拿到解析快照后调用同一个 `assertAuthoringDeclaration`：brief 在角色卡/警告/渲染/`--out` 前，dispatch 在路径预检、封本校验、渲染与 `--out` 前，run 在候选解析、执行器启动与 agent-runs/quota 写入前。失败分别抛 `BriefInputError`/`DispatchInputError`/`RunInputError`，CLI exit 2、点名任务与字段、无堆栈；`tests/brief.test.ts`、`tests/dispatch.test.ts`、`tests/run.test.ts` 各有正例与失败例，断言无 prompt、`--out` 不新建、既有哨兵字节不变、假执行器未启动、台账/分区无新增；`run` 的 direct 调用与 dry-run 同型失败。缺 `authoring` 时三入口保持旧行为（`requireDeclaration:false`），`requireDeclaration=true` 的拒绝只在 `tests/authoring.test.ts` 纯函数层验证。 |
| C3 | 满足 | `tests/authoring.test.ts` 覆盖缺失（requireDeclaration=true）、非对象、seat 非 Astra 无 waiver、waiver.substitute 不等于 seat、waiver 缺任一字段/类型、output_ref 段数/绝对路径/`..`/NUL、第二段 id 不符、第三段版本不符、包缺 plan_version、content_sha256 非 64 位小写十六进制；干净对照（Astra 无 waiver、非 Astra 完整 waiver、Astra 附未使用 waiver）通过；坏 authoring + 坏 experience 叠加时先报 authoring。`negative-matrix.md` 另用真实 CLI 记录 15 个坏例（均 exit 2、空 stdout、点名字段）与 3 个干净例（exit 0）。三入口 CLI exit 2 与无副作用断言见 C2。 |
| C4 | 满足 | `git diff --name-only 86355cf..0a4b346` 只含本回执 `## 变更文件` 的实现/测试/文档/证据路径；未改 `gate.json`、`package.json`、`src/cli.ts`、任务包/任务书、计划、台账、模型配置与 MCP 服务，未新增 CLI 命令/参数。`npm run typecheck` exit 0；定向 148/148 pass；`npm run check` 1214/1214 pass；`npm run docs:check` exit 0；`git diff --check` exit 0。既有测试只增不删、未跳过或弱化。 |
| C5 | 满足 | `docs/DESIGN.md:942` 新增 §6.2.2：字段与形状、语义规则、三入口前置校验与 exit 2 无副作用失败语义、旧包逐字兼容、以及 01A 不读原件/不重算摘要/不构成密码学或身份证明的信任边界（强制拒绝、原件核验、摘要重算与来源呈现归 PF-AUTHOR-01B）。回执十节写全；`check-return --base=86355cf` 见下节实际输出。 |

## 验证证据

### 先红后绿（真实失败 → 修复后通过）

先红：把 `tests/task-package-core.test.ts` 中新增的 legacy 断言写成 `assert.equal(task.planVersion, undefined)`，在解析器仍为旧包输出 `planVersion: 1` 时运行：

```bash
node --test tests/task-package-core.test.ts
# exit 1；ℹ tests 18 / pass 17 / fail 1；actual: 1, expected: undefined
```

随后把实现改为“只有声明 `authoring` 时才暴露 `planVersion`”，同一测试恢复原断言并重跑：

```bash
node --test tests/task-package-core.test.ts
# exit 0；ℹ tests 18 / pass 18 / fail 0
```

完整输出：`docs/engineering/evidence/PF-AUTHOR-01A/red-before-green.red.log`（exit 1）与 `red-before-green.green.log`（exit 0）。

### 负例矩阵（真实 CLI）

生成 15 个坏 `authoring` 与 3 个干净对照任务包，逐个运行 `node src/cli.ts brief --task=<generated>`；坏例均 exit 2、stdout 空、`stderr` 点名 `authoring.<field>` 与任务 id 且无堆栈，干净例 exit 0：

```bash
# 结果表（含每例输入类别、退出码与关键错误文本）
docs/engineering/evidence/PF-AUTHOR-01A/negative-matrix.md
```

关键行：`authoring=null` exit 2 `field authoring must be an object`；`seat non-Astra no waiver` exit 2 `authoring.seat must be "Astra" or be covered by authoring.waiver.substitute`；`output_ref version mismatch` exit 2 `third segment "v3" must equal v<plan_version> ("v2")`；`plan_version missing` exit 2 `requires task package plan_version to be a positive integer`。

### 旧包逐字不变

同一 `tests/fixtures/brief/valid.json`（无 `authoring`）在改动前后分别运行 brief 与 dispatch，四个输出流 `diff -u` 均 exit 0，改前/改后 SHA-256 两两相同：

```bash
node src/cli.ts brief --task=tests/fixtures/brief/valid.json > brief.stdout 2> brief.stderr      # exit 0, before/after
node src/cli.ts dispatch --task=tests/fixtures/brief/valid.json > dispatch.stdout 2> dispatch.stderr # exit 0, before/after
diff -u legacy-before/<name> legacy-after/<name>  # 4/4 empty diff, exit 0
# hashes: brief.stdout 3d45f8…79a7, brief.stderr 8c6c80…a7df,
#         dispatch.stdout 145029…ae8a, dispatch.stderr 8c6c80…a7df
```

记录：`docs/engineering/evidence/PF-AUTHOR-01A/legacy-diff.md`。

### 回归与门禁

```bash
npm run typecheck
# exit 0; tsc --noEmit; log: evidence/PF-AUTHOR-01A/typecheck.log

node --test tests/authoring.test.ts tests/task-package-core.test.ts tests/task-package.test.ts tests/brief.test.ts tests/dispatch.test.ts tests/run.test.ts
# exit 0; ℹ tests 148 / pass 148 / fail 0; log: evidence/PF-AUTHOR-01A/targeted-tests.log

npm run check
# exit 0; typecheck + node --test tests/*.test.ts; ℹ tests 1214 / pass 1214 / fail 0
# log: evidence/PF-AUTHOR-01A/npm-check.log

npm run docs:check
# exit 0; 文档校验通过（启动包 v4.6，工具 0.1.0）
# log: evidence/PF-AUTHOR-01A/docs-check.log

git diff --check 86355cf..0a4b346
# exit 0
git diff --name-only 86355cf..0a4b346
# 20 paths: 12 implementation/test/doc files + 8 evidence files, all inside allowed_paths
```

### check-return

```bash
node src/cli.ts check-return --task=docs/engineering/tasks/PF-AUTHOR-01A.task.json --receipt=docs/engineering/tasks/交付-PF-AUTHOR-01A.md --base=86355cf
# 首次（回执自身把提交 sha 写进 ## 变更文件、且 check-return.log 尚未声明）: exit 1
#   CR-04: `0a4b346…` is not in allowed_paths
#   CR-12: actual change not declared: `docs/engineering/evidence/PF-AUTHOR-01A/check-return.log`
# 修正回执后同命令: exit 0; check-return: passed (no formal issues); summary errors=0 warnings=0
```

修正后的命令与输出保留在 `docs/engineering/evidence/PF-AUTHOR-01A/check-return.log`；首次红来自回执自身的写法（sha 被当作路径、日志未声明），已按实际 diff 修正。

## 未验证

- **原件与摘要未验证（按 01A 边界）**：不读取任何原件导出、不重算或比对 `content_sha256`，因此“authoring 通过”不构成来源的密码学或身份证明；原件核验、摘要重算与强制缺来源拒绝属 PF-AUTHOR-01B。
- **命令侧强制未接线**：`requireDeclaration=true` 只在纯函数与测试层验证；01A 的三个命令都传 `false`，缺 `authoring` 的包仍按旧行为通过。
- **真实外部执行器未调用**：`run` 使用本地 node 假执行器与临时目录；未调用真实模型/provider，未验证真实 CLI 的 30 分钟超时、登录、计费与配额。
- **平台未覆盖**：只在 macOS arm64 + Node v24.14.1 实测；Windows/Linux 的路径分隔符、`\` 处理与终端行为未跑。
- **宿主呈现未验证**：01A 明确不在任务书/提示词/台账渲染 authoring，未验证 01B 的来源呈现。

## 自决记录

- 把形状校验放在共享解析器 `id` 之后、其它可选字段之前，以满足“坏来源与其它输入错误叠加时来源错误先返回”；三入口再对同一已解析快照调用同一 `assertAuthoringDeclaration`，同时满足共享与入口级两个要求。
- `TaskPackageCommon.planVersion` 只在声明 `authoring` 时暴露，保持无 `authoring` 旧包的共享解析对象形状逐字不变；`brief` 既有 `planVersion` 渲染路径不受影响。
- `output_ref` 第三段采用 `^v[1-9][0-9]*$`（拒绝 `v0`/`v01`），按“`v<正整数>`”的规范写法解释；第一段额外拒绝 `.`，按“安全单段”处理。
- 未新增 CLI 命令/参数、MCP 工具或台账字段；未改任务包/任务书/计划/模型配置。

## 需要人工复核

- 确认 01A/01B 的分期是否符合计划 57 §2.1 的强制时间表：在 01B 接线前，缺 `authoring` 的任务包仍可通过 brief/dispatch/run。
- 确认 `seat`/`waiver.substitute` 的“逐字相等”（不 trim、不折叠大小写）与 `output_ref` 的严格三段语义符合负责人预期；特别是 `v01` 与 session 段 `.` 的拒绝口径。
- 确认 `verified_against` 应指向实现提交 `0a4b346` 还是回执提交；本回执按“实际代码版本”指向实现提交。

## 经验系统交付检查

- 三源检索：`lesson suggest --include-kit` 的 operator ledger、project ledger 与 kit 06-通用经验均为 no match（记录在任务包 `experience.note`）。
- 采用：无命中，未采用候选。
- 拒绝：无候选可拒绝。
- 新增：无新增经验、知识或规则（`docs/engineering/experience/GEN-PF-AUTHOR-01A.md` 未创建）。

## 本次发现

无新增

## 需要决定

- needs: lead
- blocking: false
- question: 是否接受 01A 只落合同与校验、不把缺 authoring 的强制拒绝接入命令，由 PF-AUTHOR-01B 完成强制与迁移？
- options: A. 接受当前边界并按计划推进 01B；B. 要求 01A 立即强制（会越过本包 non-goals 并需迁移既有任务包/夹具）。
- recommendation: A，接受 01A 的合同/校验范围，01B 再接线强制、原件核验、摘要重算与来源呈现。
- consequence: 01B 完成前，缺 authoring 的旧包继续按原行为通过；这不影响 01A 对已声明来源的 shape/包内一致性校验。
