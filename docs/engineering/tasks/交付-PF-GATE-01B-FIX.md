---
title: 交付记录 · PF-GATE-01B-FIX 正式 gate 报告路径预检与归档说明勘误
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder-dsh
last_verified: 2026-12-06
verified_against: 6d7cc6d448ce73882f8959c9187216d5dc38332d
---

# 交付记录 · PF-GATE-01B-FIX

## 一句话结果

`prepareFormalRun` 现在会在 `buildGateEnvironment` 之前拒绝“已存在但不是普通文件”的报告目标和“已存在但不是目录”的报告父路径，两个真实 CLI 反例均 exit 2 且环境哨兵、步骤轨迹、报告、运行日志、归档索引和凭据零新增或改写；`docs/DESIGN.md` §6.7.1 的哈希链方向已按 §5.9.1 与两行索引实证改正，七组无 formal 旧入口对照全部一致。

## 变更文件

- `src/commands/gate.ts`
- `tests/gate-formal.test.ts`
- `docs/DESIGN.md`
- `docs/engineering/evidence/PF-GATE-01B-FIX/observations.json`
- `docs/engineering/evidence/PF-GATE-01B-FIX/regression.md`
- `docs/engineering/evidence/PF-GATE-01B-FIX/raw/build.exit`
- `docs/engineering/evidence/PF-GATE-01B-FIX/raw/build.log`
- `docs/engineering/evidence/PF-GATE-01B-FIX/raw/docs-check.exit`
- `docs/engineering/evidence/PF-GATE-01B-FIX/raw/docs-check.log`
- `docs/engineering/evidence/PF-GATE-01B-FIX/raw/formal.exit`
- `docs/engineering/evidence/PF-GATE-01B-FIX/raw/formal.log`
- `docs/engineering/evidence/PF-GATE-01B-FIX/raw/full-check.exit`
- `docs/engineering/evidence/PF-GATE-01B-FIX/raw/full-check.log`
- `docs/engineering/evidence/PF-GATE-01B-FIX/raw/green.exit`
- `docs/engineering/evidence/PF-GATE-01B-FIX/raw/green.log`
- `docs/engineering/evidence/PF-GATE-01B-FIX/raw/legacy-bytes.exit`
- `docs/engineering/evidence/PF-GATE-01B-FIX/raw/legacy-bytes.log`
- `docs/engineering/evidence/PF-GATE-01B-FIX/raw/legacy-bytes.taskbook-env.exit`
- `docs/engineering/evidence/PF-GATE-01B-FIX/raw/legacy-bytes.taskbook-env.log`
- `docs/engineering/evidence/PF-GATE-01B-FIX/raw/legacy-records.json`
- `docs/engineering/evidence/PF-GATE-01B-FIX/raw/legacy-targeted.exit`
- `docs/engineering/evidence/PF-GATE-01B-FIX/raw/legacy-targeted.log`
- `docs/engineering/evidence/PF-GATE-01B-FIX/raw/legacy-targeted.taskbook-env.exit`
- `docs/engineering/evidence/PF-GATE-01B-FIX/raw/legacy-targeted.taskbook-env.log`
- `docs/engineering/evidence/PF-GATE-01B-FIX/raw/red.exit`
- `docs/engineering/evidence/PF-GATE-01B-FIX/raw/red.log`
- `docs/engineering/experience/GEN-PF-GATE-01B-FIX.md`

共 27 个路径（D_FIX 的实现、测试、设计勘误、证据与经验提案）；R_FIX 的本回执单独提交，不计入该列表。

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| F-01 | 通过（独立复审） | `prepareFormalRun` 在 `buildGateEnvironment` 前完成类型判定；两个真实 CLI 反例 exit 2 且零副作用；两个合法对照 exit 0 并签发。见 `observations.json`、`raw/red.log`、`raw/green.log`。 |
| F-02 | 通过（独立复审） | §6.7.1 已改为后行提交前行、末行传递提交整链；DESIGN blob 与两行索引哈希可核对；七组旧入口 7/7 一致；定向/全量质量命令均 exit 0。见 `regression.md`、`raw/legacy-records.json`。 |

## 验证证据

### 先红后绿（同一具名测试选择器）

红例在 `D` 的实现上运行（`src/commands/gate.ts` 相对 `D` 无改动），两条测试都执行并失败；两个内层 CLI 均为 exit 2，但环境哨兵与两行步骤轨迹已经生成：

```text
$ node --test --test-reporter=tap --test-name-pattern='^FORMAL FIX C1-REPORT-(IS-DIR|PARENT-FILE)$' tests/gate-formal.test.ts
exit 1
not ok 1 - FORMAL FIX C1-REPORT-IS-DIR
not ok 2 - FORMAL FIX C1-REPORT-PARENT-FILE
# pass 0
# fail 2

FIX-OBS REPORT-IS-DIR NEGATIVE:   status=2  error.message="Report path is a directory, not a file."
                                  after.sentinel.exists=true  after.trace.exists=true  (trace size 13 = "first\nsecond\n")
FIX-OBS REPORT-PARENT-FILE NEGATIVE: status=2 error.message="Failed to create the report directory."
                                  after.sentinel.exists=true  after.trace.exists=true  (trace size 13 = "first\nsecond\n")
```

绿例在修复后运行同一选择器，两条负例在零副作用断言上转绿，两个合法对照签发成功：

```text
$ node --test --test-reporter=tap --test-name-pattern='^FORMAL FIX C1-REPORT-(IS-DIR|PARENT-FILE)$' tests/gate-formal.test.ts
exit 0
ok 1 - FORMAL FIX C1-REPORT-IS-DIR
ok 2 - FORMAL FIX C1-REPORT-PARENT-FILE
# pass 2
# fail 0

FIX-OBS REPORT-IS-DIR CONTROL:        status=0  sentinel.exists=true  trace="first\nsecond\n"  reportSha256=7a5855bb…  credential written
FIX-OBS REPORT-IS-DIR NEGATIVE:       status=2  error.message="--report path is not a regular file: <repo>/docs"
                                      error.path=<repo>/docs  before==after  sentinel.exists=false  trace.exists=false
FIX-OBS REPORT-PARENT-FILE CONTROL:   status=0  sentinel.exists=true  trace="first\nsecond\n"  reportSha256=82e07f89…  credential written
FIX-OBS REPORT-PARENT-FILE NEGATIVE:  status=2  error.message="--report parent path is not a directory: <repo>/fixture.txt"
                                      error.path=<repo>/fixture.txt/child.json  before==after  parent bytes unchanged  child absent
```

### 质量命令

| Command | Exit | Key result | Original |
|---|---:|---|---|
| `node --test tests/gate-formal.test.ts` | 0 | 25/25 pass | `raw/formal.log` |
| `node --test tests/gate.test.ts tests/gate-environment.test.ts tests/doctor-gate.test.ts tests/run-log.test.ts`（TMPDIR 在仓外） | 0 | 35/35 pass | `raw/legacy-targeted.log` |
| 同一命令（任务书默认 TMPDIR 在 `.scratch` 内） | 1 | 34/35；`P0H-3 non-git` 因夹具位于仓内而读到父仓 HEAD，属环境布置问题，失败原件保留 | `raw/legacy-targeted.taskbook-env.log` |
| V 的 `probe-legacy.mjs` 七组无 formal 对照（夹具在仓外） | 0 | cases=7 pass=7 fail=0；`comparator.verdict=detected` | `raw/legacy-records.json` |
| 同一比较器（任务书默认夹具在候选检出内） | 1 | 0/7 伪差异，仅路径前缀遮蔽不同；原件保留 | `raw/legacy-bytes.taskbook-env.log` |
| `npm run build` | 0 | `tsc` 与 build-info 成功 | `raw/build.log` |
| `npm run docs:check` | 0 | 版本不变式通过 | `raw/docs-check.log` |
| `npm run check` | 0 | 1154/1154 pass（typecheck + 全量套件） | `raw/full-check.log` |
| `git diff --check` / `git diff --cached --check` | 0 | 无空白错误 | `raw/` 与提交记录 |
| `git diff --check A_FIX D_FIX` | 0 | 交付差异无空白错误 | `D_FIX` 提交 |

### DESIGN 与哈希链实证

- `docs/DESIGN.md:429`（§5.9.1）保持正确规则；`docs/DESIGN.md:1083`（§6.7.1）已改为 “Each later row's `entryHash` commits the previous row; the last row transitively commits the whole chain.”
- D blob `784dba86bf5df51b9a3a2f9ee4609c4ccfbc493c` → FIX blob `76386ab33244c414fcba29af90d3766baeb488be`，仅该句变化。
- V 的 `C3-CHAIN-TWO-RUNS` 原件：row1 `entryHash` = row2 `prevHash` = `6bda133f8f73a0874bb1ce9bebd5d3edbd3f843b9e9f4f390eaad33dcd2e471a`；row2 自身 `entryHash` = `2c7ee3ca806f3262bc3432580e412899ce5eeba18e4146b8bc457ab87dbb8f37`。详见 `regression.md`。

## 交付事实

```json
{
  "base": "6c863dd5791a71621b3365f28ead7b32b29428e9",
  "head": "6d7cc6d448ce73882f8959c9187216d5dc38332d",
  "changedCount": 27,
  "commands": [
    {
      "command": "node --test tests/gate-formal.test.ts",
      "exitCode": 0,
      "total": 25,
      "passed": 25,
      "failed": 0
    },
    {
      "command": "node --test tests/gate.test.ts tests/gate-environment.test.ts tests/doctor-gate.test.ts tests/run-log.test.ts",
      "exitCode": 0,
      "total": 35,
      "passed": 35,
      "failed": 0
    },
    {
      "command": "node .scratch/<temp>/legacy.mjs",
      "exitCode": 0,
      "total": 7,
      "passed": 7,
      "failed": 0
    },
    {
      "command": "npm run build",
      "exitCode": 0
    },
    {
      "command": "npm run docs:check",
      "exitCode": 0
    },
    {
      "command": "npm run check",
      "exitCode": 0,
      "total": 1154,
      "passed": 1154,
      "failed": 0
    },
    {
      "command": "git diff --check A_FIX D_FIX",
      "exitCode": 0
    }
  ],
  "evidence": [
    {
      "path": "docs/DESIGN.md",
      "blob": "76386ab33244c414fcba29af90d3766baeb488be"
    },
    {
      "path": "docs/engineering/evidence/PF-GATE-01B-FIX/observations.json",
      "blob": "384be44de39605c529809b53b909fe9efa4a5908"
    },
    {
      "path": "docs/engineering/evidence/PF-GATE-01B-FIX/regression.md",
      "blob": "1e558e1db3fcbdd10806cdac7089904a8de58d17"
    },
    {
      "path": "docs/engineering/evidence/PF-GATE-01B-FIX/raw/red.log",
      "blob": "aaf120f2632d2c971ea5adc47a69e242b57fca12"
    },
    {
      "path": "docs/engineering/evidence/PF-GATE-01B-FIX/raw/green.log",
      "blob": "633237740873c737166431866b97aa9e690cda86"
    },
    {
      "path": "docs/engineering/evidence/PF-GATE-01B-FIX/raw/formal.log",
      "blob": "9272acb9489eb8cc446265f289f8cf2273ebeb37"
    },
    {
      "path": "docs/engineering/evidence/PF-GATE-01B-FIX/raw/legacy-targeted.log",
      "blob": "ec31a72d890bf95f030a631ab6eefb3319ae283f"
    },
    {
      "path": "docs/engineering/evidence/PF-GATE-01B-FIX/raw/legacy-records.json",
      "blob": "05c917625559029ca0359d624fba48011c152032"
    },
    {
      "path": "docs/engineering/evidence/PF-GATE-01B-FIX/raw/full-check.log",
      "blob": "906c1b774759700d32b94c160bdf7eea055c268b"
    },
    {
      "path": "docs/engineering/evidence/PF-GATE-01B-FIX/raw/build.log",
      "blob": "d7580f3a6d9351952a145c40bda5273cd886b884"
    },
    {
      "path": "docs/engineering/evidence/PF-GATE-01B-FIX/raw/docs-check.log",
      "blob": "565910bf39506b8f0f1db02576cdb8ae9def0ef6"
    },
    {
      "path": "docs/engineering/experience/GEN-PF-GATE-01B-FIX.md",
      "blob": "b1ed78e47a05a0c2e75746cef4adcaba5f3711ce"
    }
  ]
}
```

`D_FIX` 的完整值为 `6d7cc6d448ce73882f8959c9187216d5dc38332d`，其直接父提交为 `A_FIX=6c863dd5791a71621b3365f28ead7b32b29428e9`，`A_FIX` 的直接父提交为 `D=4ddff18fb9eda8c7a0c45442a59d9815c789f610`。`R_FIX` 是包含本回执的下一提交，仅含本文件。

## 独立复审

- 执行审计：dsh-audit DSH session session-fa2edeef-141e-4926-b3a1-83eb290ac36b，审计交付 V=f29a5282be5e907f794320b292a7089dfc0aebd7，结论 ACCEPTED，无 P0/P1/P2。审计在干净 D_FIX 检出上重跑具名 2/2、专项 25/25、定向 35/35、npm test 1154/1154、npm run check 1154/1154、build/docs:check/diff 全 0，并独立重建两版夹具证明 D 上旧缺陷、D_FIX 上零副作用。证据见 docs/engineering/evidence/PF-GATE-01B-FIX-AUD/。
- 独立复核：grok-47-ro（grok-4.7）只读 session grok:pf-gate01b-fix:review-20261206T1405+08 对 A_FIX..D_FIX、审计原件和合同逐项复核，三项均 confirm；grok 未执行 CLI，只核对代码、原始 JSON 与日志。
- 限制：审计执行器与 builder 同属 deepseek 模型族且非盲，审计无 agent-runs 台账行；grok 复核为只读文档/代码复核，不替代执行。上述限制不改变三项检查的实测结论，但独立性的最终接受由 lead 记录；原 GATE-01B 的 C4 独立保管人双端见证仍不由本 FIX 关闭。

## 检查结果

```json
{
  "schemaVersion": 1,
  "taskId": "PF-GATE-01B-FIX",
  "planVersion": 1,
  "objectVersion": "6d7cc6d448ce73882f8959c9187216d5dc38332d",
  "results": [
    {
      "criterionId": "F-01",
      "checkId": "REPORT-PATH-PREFLIGHT",
      "evidencePath": "docs/engineering/evidence/PF-GATE-01B-FIX/observations.json",
      "state": "executed",
      "outcome": "pass",
      "reviewRef": "grok-pf-gate01b-fix-REPORT-PATH-PREFLIGHT",
      "executedBy": "builder-dsh-pf-gate01b-fix"
    },
    {
      "criterionId": "F-01",
      "checkId": "NO-SIDE-EFFECT",
      "evidencePath": "docs/engineering/evidence/PF-GATE-01B-FIX/observations.json",
      "state": "executed",
      "outcome": "pass",
      "reviewRef": "grok-pf-gate01b-fix-NO-SIDE-EFFECT",
      "executedBy": "builder-dsh-pf-gate01b-fix"
    },
    {
      "criterionId": "F-02",
      "checkId": "LEGACY-REGRESSION",
      "evidencePath": "docs/engineering/evidence/PF-GATE-01B-FIX/regression.md",
      "state": "executed",
      "outcome": "pass",
      "reviewRef": "grok-pf-gate01b-fix-LEGACY-REGRESSION",
      "executedBy": "builder-dsh-pf-gate01b-fix"
    }
  ]
}
```

三行均为 executed / pass；independence 由 reviewRef 与 provenance manifest 推导，审计执行证据与限制见上一节。本包不写 gate 或审计分数。

## 派单预算

- 执行器：`dsh-deepseek`（external executor；Agent 名称 `lead`，模型 `deepseek-flash`，effort 未声明）
- 预算：120 分钟；可延长 60 分钟；实际约 12 分钟（工具时间戳 05:23–05:32 UTC，不含派单前阅读），未延期、未换席
- 调用/令牌：未统计（unknown）
- 备注：主要工时用于两条反例的先红后绿、文件快照、七组旧入口重放和两阶段交件。

## 未验证

1. 原 GATE-01B 的 C4 独立保管人双端见证仍缺。两个真实仓外目录（approvals / archive）的“无新增”前后清单必须由独立 ops/lead 提供；本 FIX 不闭合该项。
2. 真实正式保管环境未演练。两条反例与正对照都使用合成夹具；真实 custodian 权限、跨平台和长期归档重放仍属未验证。
3. FIX 的最终 check-return 由 lead 在提交本回执后运行并记录退出码；本回执不自称最终通过。
4. 审计与 builder 同属 deepseek 模型族且非盲；grok 复核为只读，不替代执行。独立性的最终接受由 lead 记录。

## 自决记录

- 决定：把类型检查放在既有“受保护路径/归档边界”校验之后。理由：保留原有诊断次序与消息；类型检查仍在 `buildGateEnvironment` 之前。影响：受保护目录报告路径会先得到“may not point at a protected formal input”，普通目录得到新的类型诊断。
- 决定：给 `makeFixture` 增加可选 `extraFiles`，在基线提交前写入 `docs/README.md`。理由：负例需要一个已提交、未受保护的 `docs` 目录，而审批 `head` 在基线提交时固定；若提交后再改 `head` 会使样本因 HEAD 不匹配而提前退出。影响：仅测试 helper 增加一个可选字段，不影响其他用例。
- 决定：定向套件和旧入口比较器使用仓外 `TMPDIR`/夹具重跑，同时保留任务书默认布置的失败原件。理由：夹具位于候选检出内时，`P0H-3 non-git` 会读到父仓 HEAD，路径归一化也只遮蔽一侧前缀；两者均为夹具位置伪差异。影响：`raw/*.taskbook-env.*` 保留失败状态，`regression.md` 写明原因；没有删除或改写失败记录。
- 决定：`raw/*.log` 只去除行尾空白后提交。理由：捕获的 TAP 输出含行尾空格，会使 `git diff --check` 失败；去除的只有空白，非空白字节和 `raw/*.exit`、`legacy-records.json` 均未改动。影响：`regression.md` 已注明。
- 决定：未新增 `tests/fixtures/gate-formal/` 文件。理由：现有 `makeFixture` 加一个可选字段即可承载负例；优先复用既有 helper。影响：交付差异不含新夹具文件。

## 需要人工复核

- 独立复审 D_FIX 已由 dsh-audit 执行、grok-47-ro 只读复核；同模型族、非盲的独立性接受仍由 lead 记录。
- C4 独立保管人双端见证：由 ops/lead 在两个真实仓外目录提供与探测窗口对应的前后清单、真实路径、时间与席别。
- lead 在本回执提交后运行最终 check-return（task 与 receipt 同路径，base=6c863dd5791a71621b3365f28ead7b32b29428e9），要求 errors=0。
- 确认任务书默认 `TMPDIR` 在 `.scratch` 内造成的两条环境伪差异是否接受；若不接受，需调整任务书布置而非实现。
- 确认回执 `## 变更文件` 列入本回执自身（28 个路径）符合本包 CR-12 口径。

## 经验系统交付检查

- **采纳**：`GEN-PF-GATE-01B-AUD`（把可判定的输出路径类型错误放在首个受测命令前，用合法对照验证负例中的哨兵有效）。结果：两条负例都在 `buildGateEnvironment` 前拒绝，正对照证明哨兵和轨迹确实会写入，负例的前后快照证明零副作用。
- **拒绝**：`OP-007`（Vite HMR 与浏览器 profile），与本次正式 CLI 文件路径预检无关。
- **项目台账**：无匹配（`lesson suggest --role=builder --path=src/commands/gate.ts --tag=gate --include-kit --limit=3 --json` 仅返回 OP-007）。
- **通用库**：无匹配（仅注入的 GEN-PF-GATE-01B-AUD）。
- **新增**：`docs/engineering/experience/GEN-PF-GATE-01B-FIX.md`（嵌套临时夹具不得放在候选检出目录内），提案仅记录，未改 `docs/kit`。

## 本次发现

- 触发信号: 行为对照测试把临时夹具、基线或临时根放在候选代码检出内部，导致“非 Git 目录”用例读到父仓库 HEAD，或两版路径归一化只遮蔽一侧前缀。
- 一句话结论: 夹具、基线与临时根应放在候选检出之外；比较器必须对两侧使用同一组根前缀，否则退出码/哨兵/轨迹相同也会出现路径伪差异。
- 证据: 同一套代码在临时根位于检出内时定向套件 34/35、比较器 0/7；移到检出外后 35/35、7/7，且失败字段只是 stdout/report/runLog 的路径前缀。
- 适用范围: 命令行工具行为对照、版本对比探针、以空/非仓库目录为前提的负向用例、两版检出逐字节比较器。
- 失效条件: 被测逻辑显式隔离父仓库发现并使用独立路径根，或产品明确要求夹具位于检出内并声明该前提。
- 复核日期: 2027-03-06

## 需要决定

无
