---
title: 交付记录 · PF-GATE-01B-AUD
doc_type: delivery_receipt
status: AUDITED
owner: independent-auditor (DSH session session-0cd4e3ba-75f9-46b6-ae45-d3d3c561f5cb)
last_verified: 2026-12-06
verified_against: 4ddff18fb9eda8c7a0c45442a59d9815c789f610
---

# 交付记录 · PF-GATE-01B-AUD 独立审计

## Review conclusion

CHANGES_REQUESTED — C1 的“输入错误零副作用”声明有一个可复现的 P1 反例：把 `--report` 指向已存在目录或普通文件下的子路径时，预检未拒绝，环境检查和全部受测步骤已经执行，直到 `src/commands/gate.ts:1417` 的写报告阶段才 exit 2（`src/commands/gate.ts:475`/`:485`）；此外 DESIGN §6.7.1 的哈希链方向文字写反。C2/C3 行为、C5 质量/旧字节、C4 双执行器边界与 TRUST-LIMIT、C6 对象/来源复算均已独立重建；C4 的独立保管人腿和 C6 的 V/lead 收口仍待 lead。

## 一句话结果

独立重建 67 个 C1/C2/C3 观察（65 通过、2 个为零副作用缺陷），在真实干净 D Git checkout 复跑 23/23、35/35、1152/1152 与 typecheck/build/docs/diff 全绿，A/D 无 formal 的 7 组输出逐字节一致，R 的 8 个 D 证据 blob、对象父链和阶段 check-return（7 errors/1 warning）均可复算；结论为 CHANGES_REQUESTED，阻断项是 `--report` 类型错误在受测步骤执行后才被拒绝，以及一条链方向文档错误。

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 APPROVAL-BINDING | **Not met**：34 个预检负例中 32 个与 CONTROL 配对且零副作用；`C1-REPORT-IS-DIR`、`C1-REPORT-PARENT-FILE` 虽 exit 2，但环境哨兵和两个步骤轨迹已产生（F-01）。`SHORT-CASES`、重复/多项/悬空/重排/错挂、席位/环境/HEAD/config/对象、仓内/symlink、旧 runId、porcelain、MID-RUN-DRIFT 均命中目标。 | `docs/engineering/evidence/PF-GATE-01B-AUD/checks.md`；`raw/formal-probe.json`（67 条，before/after 全量）；`raw/formal-probe.log` |
| C2 CASE-EXECUTION | **Met**：预期非零 `passed@1` 后可继续；`WRONG-EXIT` 为 exit 1、第二步 `failed@0`、第三步 `skipped`、无凭据；超时 `exitCode:null`；`pre` 失败零步骤哨兵，`before:second` 失败保留第一步并跳过第二步；同一 `reconcileFormalCases` 的漏跑/多跑/重排/错身份分别返回 `missing/extra/identity`。函数返回、探针进程退出与内层 CLI 退出分列。 | `checks.md` C2；`raw/formal-probe.json` 记录 `C2-*` |
| C3 ARCHIVE-VERIFY | **Met（行为）**：成功样本独立复算 approval/report/credential/config 与 entryHash；两次 verify 均 0 且归档只读；报告/凭据/审批/缺原件分别 1 并点名；断链、改行、移除成员、重复成员分别 1；索引追加失败/归档目录失败 exit 2 且无可验收凭据；同一 runId 并发至多一份有效签发。**文档 F-02**：DESIGN §6.7.1 把链方向写反。 | `docs/engineering/evidence/PF-GATE-01B-AUD/archive.md`；`raw/formal-probe.json` 记录 `C3-*`；`raw/design-lines.txt` |
| C4 BUILDER-BOUNDARY | **部分满足**：builder 与 auditor 两次独立执行器探测均为仓内正对照创建/清理成功、两个仓外路径 `EPERM`、`ENOENT` 不计入；审计侧前后清单均 0 条目。独立保管人“无新增”确认不在 R 中，未制造。 | `docs/engineering/evidence/PF-GATE-01B-AUD/boundary.md`；`raw/boundary-probe.json`；builder `boundary.md`/`boundary-probe.txt` |
| C4 TRUST-LIMIT | **Met**：同 UID 重写报告+credential+index 后 verify 仍 0，实际证明 tamper-evident 非 tamper-proof；D 的 DESIGN §5.9.2:435-438 逐项写明同 UID、受测进程权限、远端保护/发布授权与停发条件，未作防篡改或发布授权声明。 | `boundary.md`；`raw/same-uid-rewrite.json`；`raw/design-lines.txt:435-438` |
| C5 LEGACY-REGRESSION | **Met**：A/D 在同一夹具路径/配置/环境/确定性 HEAD 下，normal human/json、dry-run、step-fail、pre-fail、before-drift、bad-config 共 7 组 stdout/stderr/exit/报告/日志/哨兵一致（仅掩码 runId/ranAt/ts/durationMs 与 checkout 前缀）；比较器能发现注入 `formal:null`。真实 D Git checkout 上 23/23、35/35、1152/1152、typecheck、build、docs:check、npm run check、三个 diff --check 全 0。 | `docs/engineering/evidence/PF-GATE-01B-AUD/quality.md`；`raw/legacy-records.json`；`raw/c5-real-*.log`；`raw/quality-summary.json` |
| C6 PROVENANCE / 来源 | **部分满足（到审计边界）**：D^=A、R^=D、U^=D；D..R 仅回执、D..U 仅审计 setup；R 回执 blob `557290ca…`；R 的 8 个 D 证据 blob/字节 SHA-256 全部一致；D 证据树 16 文件；DESIGN blob `784dba86…`；R 上 check-return 复现 7 errors/1 warning；builder/auditor 为两个不同原生 DSH session，`flow runs` 对两任务均为 0 行（未补造）。V 提交、lead 在 V 上的最终 check-return、builder 最终收口未执行。 | `docs/engineering/evidence/PF-GATE-01B-AUD/provenance.md`；`raw/provenance.json`；`raw/c6-stage-checkreturn-R.json` |

### 六项 builder 检查

| checkId | 独立结论 | 依据 |
|---|---|---|
| APPROVAL-BINDING | **Not met**（F-01，P1） | C1 表 34 个预检负例；2 个 `--report` 类型错误在步骤后拒绝 |
| CASE-EXECUTION | **Met** | C2 表；函数/进程/CLI 三层分列 |
| ARCHIVE-VERIFY | **Met**（F-02 文档 P2） | C3 表；独立摘要、链、篡改、存储、并发 |
| BUILDER-BOUNDARY | **部分满足** | 双执行器 EPERM 与正对照；独立保管人腿未闭合 |
| TRUST-LIMIT | **Met** | 同 UID 全链重写 verify 仍 0；DESIGN 限制逐条核对 |
| LEGACY-REGRESSION | **Met** | A/D 7 组一致；真实 D 质量全绿；路径/回执范围一致 |

## 变更文件

- `docs/engineering/evidence/PF-GATE-01B-AUD/archive.md`
- `docs/engineering/evidence/PF-GATE-01B-AUD/boundary.md`
- `docs/engineering/evidence/PF-GATE-01B-AUD/checks.md`
- `docs/engineering/evidence/PF-GATE-01B-AUD/fixtures/probe-boundary.mjs`
- `docs/engineering/evidence/PF-GATE-01B-AUD/fixtures/probe-formal.mjs`
- `docs/engineering/evidence/PF-GATE-01B-AUD/fixtures/probe-legacy.mjs`
- `docs/engineering/evidence/PF-GATE-01B-AUD/fixtures/probe-provenance.mjs`
- `docs/engineering/evidence/PF-GATE-01B-AUD/fixtures/probe-rewrite.mjs`
- `docs/engineering/evidence/PF-GATE-01B-AUD/provenance.md`
- `docs/engineering/evidence/PF-GATE-01B-AUD/quality.md`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/boundary-probe.json`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/boundary-probe.txt`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c5-npmtest.exit`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c5-npmtest.log`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c5-range-diff-check.exit`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c5-range-diff-check.log`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c5-real-build.exit`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c5-real-build.log`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c5-real-docscheck.exit`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c5-real-docscheck.log`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c5-real-gate-formal.exit`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c5-real-gate-formal.log`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c5-real-gate-targeted.exit`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c5-real-gate-targeted.log`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c5-real-npmcheck.exit`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c5-real-npmcheck.log`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c5-real-npmtest.exit`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c5-real-npmtest.log`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c5-real-typecheck.exit`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c5-real-typecheck.log`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c5-red-D-tests-on-A.exit`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c5-red-D-tests-on-A.log`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c5-repo-diff-cached-check.exit`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c5-repo-diff-cached-check.log`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c5-repo-diff-check.exit`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c5-repo-diff-check.log`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c6-stage-checkreturn-R-with-node_modules.exit`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c6-stage-checkreturn-R-with-node_modules.json`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c6-stage-checkreturn-R-with-node_modules.stderr`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c6-stage-checkreturn-R.exit`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c6-stage-checkreturn-R.json`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c6-stage-checkreturn-R.stderr`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c6-self-checkreturn.exit`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c6-self-checkreturn.json`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c6-self-checkreturn.stderr`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c6-self-checkreturn-final.exit`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c6-self-checkreturn-final.json`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/c6-self-checkreturn-final.stderr`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/design-lines.txt`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/formal-probe.json`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/formal-probe.log`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/legacy-records.json`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/paths-A-D.txt`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/paths-D-R.txt`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/paths-D-U.txt`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/provenance.json`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/quality-summary.json`
- `docs/engineering/evidence/PF-GATE-01B-AUD/raw/same-uid-rewrite.json`
- `docs/engineering/experience/GEN-PF-GATE-01B-AUD.md`
- `docs/engineering/tasks/交付-PF-GATE-01B-AUD.md`

## 验证证据

### 红-绿配对（真实原始输出）

先红：把 D 的 `tests/gate-formal.test.ts` 放到 A 源码上运行。

```text
$ node --test tests/gate-formal.test.ts        # A source / D test file
exit 1
ℹ tests 23  ℹ pass 3  ℹ fail 20
first failure: Unknown option '--formal'
raw: docs/engineering/evidence/PF-GATE-01B-AUD/raw/c5-red-D-tests-on-A.log
```

后绿：同一测试文件在真实 D clone 上运行。

```text
$ node --test tests/gate-formal.test.ts        # D source
exit 0
ℹ tests 23  ℹ pass 23  ℹ fail 0
raw: docs/engineering/evidence/PF-GATE-01B-AUD/raw/c5-real-gate-formal.log
```

### 关键命令与退出码

| 命令 | 退出码 | 关键输出/原件 |
|---|---:|---|
| `node docs/engineering/evidence/PF-GATE-01B-AUD/fixtures/probe-formal.mjs` | 0 | 67 条；65 pass、2 个 P1 零副作用缺陷；`raw/formal-probe.log` |
| `node .../fixtures/probe-boundary.mjs` | 0 | 仓内 created/removed；approvals/archive EPERM；前后 0 条目；`raw/boundary-probe.txt` |
| `node .../fixtures/probe-rewrite.mjs` | 0 | 重写前后两次 verify 均 0；`raw/same-uid-rewrite.json` |
| `node .../fixtures/probe-legacy.mjs` | 0 | 7/7 一致；comparator 检测到 `formal:null`；`raw/legacy-records.json` |
| `node .../fixtures/probe-provenance.mjs` | 0 | 父链、8 个 blob、16 文件树、session 元数据；`raw/provenance.json` |
| `node --test tests/gate-formal.test.ts`（D） | 0 | 23/23；`raw/c5-real-gate-formal.log` |
| `node --test tests/gate.test.ts tests/gate-environment.test.ts tests/doctor-gate.test.ts tests/run-log.test.ts`（D） | 0 | 35/35；`raw/c5-real-gate-targeted.log` |
| `npm run typecheck` / `npm run build`（D） | 0 / 0 | `raw/c5-real-typecheck.log`、`raw/c5-real-build.log` |
| `npm test`（D） | 0 | 1152/1152；`raw/c5-real-npmtest.log` |
| `npm run docs:check`（D） | 0 | 启动包 v4.6；`raw/c5-real-docscheck.log` |
| `npm run check`（D） | 0 | 1152/1152；`raw/c5-real-npmcheck.log` |
| `git diff --check` / `--cached` / `A D` | 0 / 0 / 0 | `raw/c5-*-diff-check.log` |
| R 上 `check-return --base=A --json` | 1 | 7 errors / 1 warning；`raw/c6-stage-checkreturn-R.json` |
| 本包预提交 `check-return --base=U --json` | 0 | errors=0、warnings=1（CR-12 仅提示回执自身）；`raw/c6-self-checkreturn-final.json` |

### F-01 复现（最短路径）

```text
$ node <D>/src/cli.ts gate --dir <fixture>/repo --config <fixture>/repo/gate.json \
    --json --formal --approval <fixture>/custody/approval.json --report <fixture>/repo/docs
exit 2
{"ok":false,"error":{"code":"config","message":"Report path is a directory, not a file.",...}}
after: check.sentinel exists; trace.txt = "first\nsecond\n"; report absent
```

`--report <fixture>/repo/fixture.txt/child.json` 同样 exit 2 `Failed to create the report directory`，且 `check.sentinel`/`trace.txt` 已存在。两条完整记录在 `raw/formal-probe.json` 的 `C1-REPORT-IS-DIR`、`C1-REPORT-PARENT-FILE`。

### 证据层级

- **函数返回**：`C2-RECONCILE-FUNCTION` 的 `{ok,mismatches}`，与 CLI 退出分列。
- **探针进程**：每例 `spawnSync` 的真实 `status`/`signal`/stdout/stderr；未用外层测试 exit 0 代替。
- **内层 CLI**：`node src/cli.ts gate ...` 的真实退出；`C2-WRONG-EXIT`、`C3-*` 均取自该层。
- **人工/文档**：DESIGN/plan 行号与 `raw/design-lines.txt`；不作为自动通过依据。

## 本次发现

- 触发信号: 签发式命令宣称“输入错误零副作用”，但输出路径类型错误在环境检查和受测步骤执行后才暴露。
- 一句话结论: 把输出目标的存在类型和父路径类型纳入第一个受测命令之前的预检；写入阶段才报的类型错误不属于预检。
- 证据: 有效审批下 `--report` 指向已存在目录、或普通文件下的子路径，均 exit 2，但环境哨兵与两个步骤轨迹已产生、报告未写；同一夹具改合法报告路径后行为符合预期。
- 适用范围: 本地门禁、签发凭据、生成审计/质量报告、导出证据包的 CLI，以及任何承诺“输入错误不执行受测命令”的隔离设计。
- 失效条件: 输出目标由不可写受控层生成且失败必然发生在任何受测命令之前；或产品明确不承诺输入错误零副作用并把写失败列为运行后错误。
- 复核日期: 2027-03-06

## Findings

### F-01 (P1) · 无效 `--report` 路径在受测步骤执行后才被拒绝

- Location: `src/commands/gate.ts:1005-1030`（预检只做受保护路径比较，未校验报告路径是普通文件/父路径是目录）；`src/commands/gate.ts:1386` 执行环境与步骤；`src/commands/gate.ts:1417` 才调用 `writeReportText`；`:475`/`:485` 才报目录/父路径错误。
- Fact: `C1-REPORT-IS-DIR`、`C1-REPORT-PARENT-FILE` 都 exit 2，但运行后 `check.sentinel` 存在、`stepTrace="first\nsecond\n"`，报告未写。其余 32 个零副作用预检例均保持所有哨兵/字节不变。
- Impact: 违背 C1 的“输入错误 exit 2，环境检查、步骤、报告、运行日志和凭据均零新增或改写”和 DESIGN `:426` 的 “writes no environment call, step …”；一个 `--report` 笔误即可执行全部已批准命令而没有普通报告。
- Reproduction: `raw/formal-probe.json` 两条记录；命令与输出见上。
- Recommendation: 在 `prepareFormalRun` 中拒绝“已存在但不是普通文件”的报告路径和“已存在但不是目录”的父路径，再进入 `buildGateEnvironment`；在 `tests/gate-formal.test.ts` 增加两例。写入时的权限失败仍可作为存储错误，但类型错误属于可预检输入。

### F-02 (P2) · DESIGN §6.7.1 的哈希链方向写反

- Location: `docs/DESIGN.md:1083`（D blob `784dba86…`）：“The first row's `entryHash` therefore commits every later link transitively.”
- Fact: 两行成功链中 row2 `prevHash == row1 entryHash`，row2 自身 `entryHash` 不同；实际是后行提交前行、末行传递提交整链。§5.9.1 `:429` 的方向描述是正确的。
- Impact: 读者可能按“首行提交后续行”实现/核验，截断尾部时漏检；任务 C3 明确要求按实算复核该文字。
- Recommendation: 改为“each later row's `entryHash` commits the previous row; the last row transitively commits the whole chain”。

## 未验证

- **C4 独立保管人确认**：builder 与 auditor 两次探测均只证明各自执行器的 `EPERM` 和探测前后 0 条目；R 中没有独立 ops/lead 的“目标处无新增”原件。责任：lead/独立 ops。
- **真实正式环境**：未在真实业务 Compose/DB、真实仓外 custody 或本仓 `gate.json` 上运行正式签发；所有成功/失败样本均为隔离 Git 夹具。责任：lead/ops 在正式发布前执行。
- **远端保护与发布授权**：未探测分支保护、CI 必需检查或真实发布权限；verify 0 不作这些声明。责任：lead/负责人。
- **跨平台**：只在 macOS 27.2.1 arm64、Node v24.14.1 上运行；Windows/Linux 的命令引用、路径分隔符和符号链接行为未验证。
- **V 与最终收口**：审计交付提交 V 未创建；lead 在 V 上对 `PF-GATE-01B-AUD` 运行的最终 `check-return`（应 exit 0、summary.errors=0）未执行；builder 包仍在 R=`ca68843`、`status: READY_FOR_REVIEW`，其阶段 check-return 仍为 7 errors/1 warning。责任：lead/交付层。
- **独立性人工裁决**：本审计 session 的 DSH root name 为 `lead`，owner 为 `independent-auditor`；session id/cwd 与 builder 不同、model 同为 `deepseek-flash`、非盲。是否满足 L3 独立性由 lead/人工确认（见 `provenance.md`）。
- **历史先红第一段**：builder `red-before-green.txt` 的 18 测试阶段未复跑；独立复跑的是当前 23 测试阶段（3 pass/20 fail）。该历史分母不作为本审计通过依据。

## 自决记录

- 决定 / 理由 / 影响：把“`--report` 指向目录/普通文件子路径”归入 C1 的路径绑定错误，而不是普通写失败。理由：任务 C1 明确要求输入错误零副作用；影响：F-01 成为阻断项，若 lead 认为该路径不属于 C1，结论可降为仅 C2/C3/C5 通过并另立文档项。
- 决定 / 理由 / 影响：所有 C1/C2/C3 观察使用审计自写驱动和独立夹具，未复用 builder `observations.json` 作为通过依据。理由：任务红线禁止用观察生成器代替实测；影响：67 条记录可按 `raw/formal-probe.json` 逐条重放。
- 决定 / 理由 / 影响：A/D 旧字节对照只掩码 checkout 前缀及 `runId/ranAt/ts/durationMs`。理由：这些确为路径/动态值；影响：7 组其余字节完全一致，比较器单独对 `formal:null` 敏感。
- 决定 / 理由 / 影响：第一次 `npm test` 在无 `.git` 的 git-archive 导出中失败（1151/1152，`audit status.drift=null`），保留原件后在真实 D Git clone 复跑 1152/1152。理由：测试入口依赖 Git HEAD；影响：失败与成功分母均保留，未删除首败。
- 决定 / 理由 / 影响：不 commit、不 push、不运行 `flow gate`；V 和最终 check-return 留给交付层/lead。理由：任务包 read_only 和任务书 §四；影响：本回执的 commit 绑定与最终机械通过仍为未验证。
- 决定 / 理由 / 影响：如实记录审计 session 的 root name `lead` 与同模型事实，不把它写成“已证明独立”。理由：别名/预算不能证明身份；影响：独立性交由 lead 人工裁决。

## 需要人工复核

- 是否因 F-01（P1）要求先修复 `--report` 预检再接收 PF-GATE-01B；修复范围应包含报告路径类型/父路径类型与对应测试。
- F-02（P2）DESIGN 链方向文字是否作为同批文档修复，还是另行记录。
- C4 独立保管人对两个真实仓外目录的“无新增”双端见证；以及真实 builder 执行器/attempt 与本次 auditor session 的独立性（含同模型、非盲、root name `lead`）。
- 真实隔离 Compose/DB、真实 custody 签发、远端保护/发布权限；本审计不代替这些负责人的决定。
- 在最终 V 上执行 `check-return --task=docs/engineering/tasks/PF-GATE-01B-AUD.task.json --receipt=docs/engineering/tasks/交付-PF-GATE-01B-AUD.md --base=U --json`，记录实际 exit、summary.errors、warnings；并单独记录 builder 包在 R 后的最终收口状态。

## 经验系统交付检查

- 三源检索：任务包记录 operator 库 7 条（OP-006、OP-007）、项目库无命中、通用库 17 条无命中；两条均因与本包 CLI/归档范围不符被拒绝。本次未新增检索结论。
- 采用：无。
- 新增：1 条通用提案，已写入 `docs/engineering/experience/GEN-PF-GATE-01B-AUD.md`（“输出路径类型错误必须进入预检，不能留到写报告时”）；未提升、未改 `docs/kit`，待 lead 复核。

## 需要决定

- needs: lead
- blocking: true
- question: 是否将 F-01（`--report` 类型错误在步骤后拒绝）作为 PF-GATE-01B 的必修复阻断项，并要求 C4 独立保管人腿与 V 最终 check-return 完成后才收口？
- options: (A) 要求修复 F-01 与 F-02 后重交审计；(B) 只把 F-02 作为文档跟进，接受 F-01 为已知限制并另立修复包；(C) 退回补证（独立保管人、V/check-return）后再裁定。
- recommendation: (A) 先修复 F-01（critical 检查的零副作用声明被实测推翻）并修正 F-02，再在 V 上完成 lead check-return；C4 保管人腿作为同批收口条件。
- consequence: 选 A 需要一次实现/测试改动和复审；选 B 会把 P1 带入阶段交付，需在接收记录中明示例外；选 C 不解决已复现的 P1，只延后裁定。
