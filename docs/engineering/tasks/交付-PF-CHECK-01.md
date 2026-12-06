---
title: 交付记录 · PF-CHECK-01
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder-dsh (external-executor)
last_verified: 2026-12-06
verified_against: 907f9ec29892046ba874f83509ac45f09a16aae2
---

# 交付记录 · PF-CHECK-01

## 一句话结果

在既有半成品上完成正式 `check_contract` 的严格解析、brief 呈现、回执映射、逐项证据、独立来源与两阶段回执实现；实现与仓内证据已提交为 D `907f9ec`，本回执为待独审的阶段版，九项检查均保持 `pending_review/unverified`。

## 变更文件

- `src/core/check-contract.ts`
- `src/core/check-provenance.ts`
- `src/core/task-package.ts`
- `src/core/receipt.ts`
- `src/commands/check-return.ts`
- `src/core/brief.ts`
- `tests/check-contract.test.ts`
- `tests/check-provenance.test.ts`
- `tests/receipt.test.ts`
- `docs/DESIGN.md`
- `docs/engineering/evidence/PF-CHECK-01/observations.json`
- `docs/engineering/evidence/PF-CHECK-01/matrix.md`
- `docs/engineering/evidence/PF-CHECK-01/quality.md`
- `docs/engineering/evidence/PF-CHECK-01/fixtures/bad-mode-probe.sh`
- `docs/engineering/evidence/PF-CHECK-01/fixtures/cal-correct.json`
- `docs/engineering/evidence/PF-CHECK-01/fixtures/cal-mixed.json`
- `docs/engineering/tasks/交付-PF-CHECK-01.md`

## 逐条判据结论

| 判据 / checkId | 结论 | 证据与说明 |
| --- | --- | --- |
| C1 / INPUT-GUARD | 施工验证通过，待独立确认 | `bad-mode-probe.sh` 对 `dispatch --out` 与本地哨兵 `run` 均退出 2、点名 `evidenceMode`、stdout 为空、无提示词/输出文件/执行器哨兵/台账；`C1 cross-entry consistency` 还覆盖 brief、managed 接受路径与 check-return；合法合同 brief 按合同顺序确定性输出。 |
| C1 / LEGACY-BYTES | 施工验证通过，待独立确认 | `G01` 对无合同历史包与仅有 `dispatch_contract` 的包断言退出 0、JSON 顶层键恰为 `findings/ok/schemaVersion/summary`、无 `checkCoverage`；注入空 `checkCoverage` 被严格键集比较拒绝。未改动的历史 `check-return` 套件 41 项继续通过。 |
| C2 / RESULT-MAP | 施工验证通过，待独立确认 | `B04`/`B05`/`B14` 覆盖缺行、重复、未知、错挂与对象/计划/封本重放，均退出 1 / CR-14 并点名检查 ID；`G02` 证明一条款两检查可按 `checkId` 独立完成。合法行按 `checkId` 而非数组下标匹配。 |
| C3 / OBJECT-EVIDENCE | 施工验证通过，待独立确认 | `G02` 证明同一已提交 blob 可承载分开寻址的 CONTROL 与合同反例；`B06`/`B07`/`B08` 证明外层套件绿色但缺具名观察、缺合同反例、路径无观察或 blob 不符时分别命中 CR-15 / FACT-05，相关项不得计完成。 |
| C3 / REVIEW-RECORD | 施工验证通过，待独立确认 | `G04` 证明文档项由独立人核对 blob、段落与反证时通过；`B09`/`B10` 证明只有 builder 自述或缺原件为 CR-16 `unverified`，独审记录给出 `reject` 时回执行仍写 `pass` 被 CR-16 拒绝。 |
| C3 / ATTEMPT-SCOPE | 施工验证通过，待独立确认 | `B11`/`B12`/`B13` 覆盖换 taskId/owner/profile 复用实现会话、失败 builder 的后代/间接上下文、漏重试行、同键冲突、仅模型别名、同模型缺盲包来源；分别输出 CR-17 `conflict` 或 `unverified` 并保留失败尝试。`G05`/`G06` 证明失败尝试保留与 `kind:session`。 |
| C4 / MATRIX-CALIBRATION | 矩阵已交付，待文档独审 | `docs/engineering/evidence/PF-CHECK-01/matrix.md` 逐例记录 B01–B16、G01–G06 的输入变化、可重跑选择器、内层退出/规则/ID 和实际测试结果；PF-EFF-07 六例以原 scorer 复算，正确重放 `tp=3/fn=0/tn=3/fp=0`，混合重放 `tp=2/fn=1/tn=2/fp=1`、FP=`CAL-05`、FN=`CAL-06`，保留 small-n 与盲态限制。 |
| C5 / RECEIPT-CHAIN | 临时仓库演练通过，正式回执仍待独审 | `C5 RECEIPT-CHAIN` 在临时 Git 仓库用真实 CLI 验证：阶段回执退出 1；独立来源齐备且只改回执的提交退出 0、`errors=0`；D 后夹带 `src/extra.ts` 触发 FACT-03、退出 1。真实交付沿用同一顺序，本阶段回执保留 `pending_review`。 |
| C6 / QUALITY-SCOPE | 必跑命令通过，待文档独审 | `npm run typecheck`、全量 `npm test`（1098/1098）、`npm run docs:check`、`npm run check` 与 `git diff --check` 均退出 0；`quality.md` 记录三个必跑命令、真实计数、DESIGN §6.2.1/§6.3.1/§7/§16 与 S..D 的 16 条路径。 |

## 验证证据

- 先红。`C5 RECEIPT-CHAIN` 在临时仓库提交阶段回执后运行真实 `check-return --base=S --json`，退出 **1**；两行保持 `pending_review/unverified`，并产生 CR-15/CR-16 finding。
- 后绿。同一临时仓库在闭合独审清单与评阅记录齐备、且只改回执并提交后，同一命令退出 **0**，`summary.errors=0`，两行均为 `pass/independent`；随后非回执提交 `src/extra.ts` 再运行退出 **1**，FACT-03 点名 `src/extra.ts`。
- 定向测试：`node --test tests/check-contract.test.ts tests/check-provenance.test.ts tests/receipt.test.ts tests/check-return.test.ts` 退出 0，`tests 73 / pass 73 / fail 0`；`node --test tests/task-package-core.test.ts tests/task-package.test.ts tests/dispatch.test.ts tests/run.test.ts` 退出 0，`tests 84 / pass 84 / fail 0`。
- 全量：`npm test` 退出 0，`tests 1098 / pass 1098 / fail 0 / cancelled 0 / skipped 0 / todo 0`；`npm run check` 退出 0，typecheck 通过且全量 1098 项通过；`npm run docs:check` 退出 0（启动包 v4.6，工具 0.1.0）。
- 零副作用探针：`PF_ROOT="$PWD" bash docs/engineering/evidence/PF-CHECK-01/fixtures/bad-mode-probe.sh` 退出 0，打印 `dispatch exit=2`、`run exit=2` 与 `BAD-MODE: no prompt, output file, executor sentinel or runner ledger`。
- 校准：`score.mjs --findings=.../cal-correct.json` 退出 0（FP/FN 均空）；`--findings=.../cal-mixed.json` 退出 1（FP=`CAL-05`、FN=`CAL-06`），与历史 PF-EFF-07 C2 原数一致。
- 范围：`git diff --check` 退出 0；`git diff --check 5c7d3127f288110f6073771117db932a000651d9` 退出 0；`git diff --name-status 5c7d3127f288110f6073771117db932a000651d9..907f9ec29892046ba874f83509ac45f09a16aae2` 恰为上述 16 条实现/证据路径，均在 `allowed_paths` 内；回执随后单独提交，FACT-03 允许的仅回执后续提交。
- 真实阶段核验：`node src/cli.ts check-return --repo=. --task=docs/engineering/tasks/PF-CHECK-01.task.json --receipt=docs/engineering/tasks/交付-PF-CHECK-01.md --base=5c7d3127f288110f6073771117db932a000651d9 --json` 退出 **1**，`summary.errors=15`、`warnings=1`；15 个 error 恰为 9 个 CR-15 `pending_review` 与 6 个 CR-17 缺清单/台账未列项，没有 CR-14 结构错误或 FACT 错误；唯一 warning 是回执自身出现在 `## 变更文件` 的已知 CR-12 非阻塞提示。这正是两阶段设计中阶段回执应有的红。

## 交付事实

```json
{
  "base": "5c7d3127f288110f6073771117db932a000651d9",
  "head": "907f9ec29892046ba874f83509ac45f09a16aae2",
  "changedCount": 16,
  "commands": [
    { "command": "node --test tests/check-contract.test.ts tests/check-provenance.test.ts tests/receipt.test.ts tests/check-return.test.ts", "exitCode": 0, "total": 73, "passed": 73, "failed": 0 },
    { "command": "node --test tests/task-package-core.test.ts tests/task-package.test.ts tests/dispatch.test.ts tests/run.test.ts", "exitCode": 0, "total": 84, "passed": 84, "failed": 0 },
    { "command": "npm run typecheck", "exitCode": 0 },
    { "command": "npm test", "exitCode": 0, "total": 1098, "passed": 1098, "failed": 0 },
    { "command": "npm run docs:check", "exitCode": 0 },
    { "command": "npm run check", "exitCode": 0, "total": 1098, "passed": 1098, "failed": 0 },
    { "command": "git diff --check", "exitCode": 0 },
    { "command": "PF_ROOT=$PWD bash docs/engineering/evidence/PF-CHECK-01/fixtures/bad-mode-probe.sh", "exitCode": 0 },
    { "command": "node tests/fixtures/pf-eff-calibration/score.mjs --findings=docs/engineering/evidence/PF-CHECK-01/fixtures/cal-correct.json --pretty", "exitCode": 0 },
    { "command": "node tests/fixtures/pf-eff-calibration/score.mjs --findings=docs/engineering/evidence/PF-CHECK-01/fixtures/cal-mixed.json --pretty", "exitCode": 1 }
  ],
  "evidence": [
    { "path": "docs/engineering/evidence/PF-CHECK-01/observations.json", "blob": "bbc2118daaa9b760aa96b9ee8e223e0dd9e0cc65" },
    { "path": "docs/engineering/evidence/PF-CHECK-01/matrix.md", "blob": "50463a87d34c1b38bd4ffeff9d80b692ee919851" },
    { "path": "docs/engineering/evidence/PF-CHECK-01/quality.md", "blob": "c45478e53264a3bc58ddd3050659cd96466feada" }
  ]
}
```

## 检查结果

```json
{
  "schemaVersion": 1,
  "taskId": "PF-CHECK-01",
  "planVersion": 1,
  "objectVersion": "907f9ec29892046ba874f83509ac45f09a16aae2",
  "results": [
    { "checkId": "INPUT-GUARD", "criterionId": "C1", "state": "pending_review", "outcome": "unverified", "reason": "builder probe and tests pass; independent review record and provenance source pending" },
    { "checkId": "LEGACY-BYTES", "criterionId": "C1", "state": "pending_review", "outcome": "unverified", "reason": "G01 exact-shape assertions pass; independent review record pending" },
    { "checkId": "RESULT-MAP", "criterionId": "C2", "state": "pending_review", "outcome": "unverified", "reason": "B04/B05/B14 pass; independent review record pending" },
    { "checkId": "OBJECT-EVIDENCE", "criterionId": "C3", "state": "pending_review", "outcome": "unverified", "reason": "G02/B06/B07/B08 pass; independent review record pending" },
    { "checkId": "REVIEW-RECORD", "criterionId": "C3", "state": "pending_review", "outcome": "unverified", "reason": "G04/B09/B10 pass; independent review record pending" },
    { "checkId": "ATTEMPT-SCOPE", "criterionId": "C3", "state": "pending_review", "outcome": "unverified", "reason": "B11/B12/B13/G05/G06 pass; independent source inventory pending" },
    { "checkId": "MATRIX-CALIBRATION", "criterionId": "C4", "state": "pending_review", "outcome": "unverified", "reason": "matrix.md committed; independent document review and blind calibration pass pending" },
    { "checkId": "RECEIPT-CHAIN", "criterionId": "C5", "state": "pending_review", "outcome": "unverified", "reason": "temporary-repo chain passes; the real stage receipt itself remains pending independent review" },
    { "checkId": "QUALITY-SCOPE", "criterionId": "C6", "state": "pending_review", "outcome": "unverified", "reason": "quality.md committed; independent document review pending" }
  ]
}
```

## 未验证

- 九项检查的独立确认全部待办：尚无 `dsh-audit` / `grok-47-ro` 的评阅原件，也无回执行可解的 `executedBy` / `reviewRef`。因此本阶段回执的正式 `check-return` 预期退出 1。
- 独立来源清单未产生：lead 或独立取证席需在仓外受控根写入 `<objectVersion>.json`（本仓库无封本；本次 `check-return` 实际解析为 `/Users/zhuzhaoqi/.project-flow/provenance/projects/project-flow-618be4ea66ffff2f/907f9ec29892046ba874f83509ac45f09a16aae2.json`，根目录不存在），包含 `schemaVersion/taskId/setupSha/planVersion/objectVersion/inventoryRef/closed`、`relatedTaskIds`、`attempts[]`、`reviews[]`、`sources[]`。在该文件出现前，CR-16/CR-17 只能给 `unverified`。
- PF-EFF-07 六例的独立盲读未执行；本次仅做 scorer 侧正确/混合重放，且明确保留“非盲、合成、small-n”限制。
- 最终 `check-return --repo=. --task=... --base=5c7d312... --json` 应由 lead 在独审并完成仅回执提交后运行；builder 未把阶段回执写成最终通过。
- 平台仅为 macOS / Node v24.14.1；未在 Windows/Linux 实机复跑。未运行产品 gate、未推送、未接触生产/KIE。

## 自决记录

- 采用 `delivery.base` 固定的 `5c7d312` 作为 setup S，而不是任务包 `repo.head` 的起草基线 `d13e5e4`；`5c7d312` 是包含已签任务书和当前任务包的获准 setup，FACT-03/04 与 `--base` 需要同一提交。
- 回执 owner 采用实际执行席 `builder-dsh`；任务书早期写的 `builder-agy-hydrogen` 已被 2026-12-06 的改派记录取代，实际实现与测试均由本次 dsh 会话完成。
- 阶段回执把九项全部写成 `pending_review/unverified`，即使 builder 已有测试和矩阵；按冻结设计，自动、人工、文档三种模式都须独立确认，builder 自述不能签成 `executed/pass`。
- `observations.json` 的 `command` 记录产生内层断言的测试命令，`observed` 明确写出内层 CLI 退出码与规则；这是仓内可重跑观察，不冒充独立探针。
- PF-EFF-07 只做 scorer 侧复算并保留 FP/FN 原数，未把历史裁决或本矩阵当作盲包；独立盲审留给 lead 按任务书发放。
- 未新增 `GEN-*` 文件：本轮没有超出既有 L-001/L-002 与冻结设计的通用经验。

## 建议

- 由 `dsh-audit` 在独立副本复跑定向命令、全量 `npm test` 和 C5 临时仓库演练，由 `grok-47-ro` 核对 `matrix.md`/`quality.md` 的文档证据与反证；两席材料置于 builder 无写权的仓外受控根。
- 独审后由 lead 只在回执中填入真实 `executedBy`/`reviewRef` 与 `evidencePath`，保持 `facts.head=907f9ec`，再运行最终 `check-return`；若需修实现，形成新的 D 并重新取证。

## 需要人工复核

- 请 lead 核验独立席来源、关联任务全集与 `attempts[]` 闭合性，尤其是任务书中未预授任何独审结论；缺件保持 `unverified`，查实自审记 `conflict`。
- 请 lead 确认 `$FLOW_HOME` 的仓外受控根符合“builder 无写权”的要求；本回执不自行指定信任根。
- 请 lead 决定是否接受本包按两阶段交件：阶段回执退出 1 是预期，不应被当作实现失败；最终完成须待独审原件齐备。

## 经验系统交付检查

- 采用 L-001：先写同一坏合同的跨入口一致性测试（brief/dispatch/run/managed/check-return），再共享解析判定；落点为 `C1 cross-entry consistency` 与 `bad-mode-probe.sh`。
- 采用 L-002：共享纯函数接收 `unknown`，用合法合同、缺省旧包、显式无效合同和回执 finding 的正反用例同时锁定判据；落点为 `parseCheckContract` 及 `B01–B03/B16`。
- 未采用 OP-006：本包文档同步已由 `doc_impact` 与 DOC-01 覆盖，不另造一套声明机制。
- 本次新增：无新增（未写 `GEN-PF-CHECK-01.md`）。

## 本次发现

无新增

## 需要决定

无
