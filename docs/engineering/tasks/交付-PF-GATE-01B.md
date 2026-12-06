---
title: 交付记录 · PF-GATE-01B
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder-dsh
last_verified: 2026-12-06
verified_against: 4ddff18fb9eda8c7a0c45442a59d9815c789f610
---

# 交付记录 · PF-GATE-01B 复用 flow gate 签发和核验正式运行凭据

## 一句话结果

在既有 `flow gate` 上增加显式 `--formal --approval=<path>` 签发与只读 `--verify=<credential.json>`：预检在任何环境命令前绑定仓外审批、干净 HEAD、配置/对象字节和完整 case 映射；运行按批准顺序逐项核对真实退出码（允许预期非零）；成功时排他建档并向哈希链索引追加，失败/重放/覆盖/落盘失败均不产生可用凭据。无 `formal` 的旧入口保持原字节与行为；本仓库 `gate.json` 未启用正式块，真实仓外正式运行仍待 lead/独立 ops。

## 变更文件

- `docs/DESIGN.md`
- `docs/engineering/evidence/PF-GATE-01B/boundary-probe.txt`
- `docs/engineering/evidence/PF-GATE-01B/boundary.md`
- `docs/engineering/evidence/PF-GATE-01B/mapping.md`
- `docs/engineering/evidence/PF-GATE-01B/observations.json`
- `docs/engineering/evidence/PF-GATE-01B/produce-observations.mjs`
- `docs/engineering/evidence/PF-GATE-01B/red-before-green.txt`
- `docs/engineering/evidence/PF-GATE-01B/regression-baseline-compare.txt`
- `docs/engineering/evidence/PF-GATE-01B/regression-probe.sh`
- `docs/engineering/evidence/PF-GATE-01B/regression.md`
- `docs/engineering/evidence/PF-GATE-01B/samples/README.md`
- `docs/engineering/evidence/PF-GATE-01B/samples/env-fail-fixture/report.json`
- `docs/engineering/evidence/PF-GATE-01B/samples/success-fixture/approval.json`
- `docs/engineering/evidence/PF-GATE-01B/samples/success-fixture/credential.json`
- `docs/engineering/evidence/PF-GATE-01B/samples/success-fixture/index.jsonl`
- `docs/engineering/evidence/PF-GATE-01B/samples/success-fixture/report.json`
- `docs/engineering/evidence/PF-GATE-01B/samples/wrong-exit-fixture/report.json`
- `docs/engineering/experience/GEN-PF-GATE-01B.md`
- `docs/engineering/tasks/交付-PF-GATE-01B.md`
- `src/cli.ts`
- `src/commands/gate.ts`
- `src/core/gate.ts`
- `tests/gate-formal.test.ts`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 通过（待独立复核）：`--formal --approval` 在构造净化环境、执行检查/步骤、写报告/日志/凭据之前完成真实路径、字段、席位、环境 ID、同序 case、config 字节、完整 HEAD、干净工作树、批准对象当前字节与批准提交 blob、报告路径和 runId 占用检查。`SHORT-CASES`、HEAD/config/object/in-repo/symlink/stale/drift 负例均在首个环境命令前 exit 2；哨兵、报告、日志、归档均零新增。 | `docs/engineering/evidence/PF-GATE-01B/observations.json` |
| C2 | 通过（待独立复核）：复用 01A 的同一净化环境与 `executeGateWithEnvironment`，从 `executeStep` 的实际结果取 `steps[].id/status/exitCode`；预期非零正例通过并继续，`WRONG-EXIT` exit 1 且第二步 `failed@0`、第三步 `skipped`、无凭据；`SHORT-RUN`/`EXTRA-RUN` 由同一对账函数分别点名缺失/额外行；超时 `exitCode=null` exit 1；环境失败 exit 1 且无步骤哨兵。 | `docs/engineering/evidence/PF-GATE-01B/observations.json` |
| C3 | 通过（待独立复核）：`archiveDir/<runId>/` 排他创建，写入审批字节副本、`report.json`、`credential.json`，再向 `index.jsonl` 追加 `{prevHash,entryHash}` 链；成功样本按 runId 可重复 verify 0；报告/配置/审批/凭据/对象/case/索引任一不符或重放、覆盖、索引追加失败均 exit 1/2 并点名，且 verify 不写任何文件。 | `docs/engineering/evidence/PF-GATE-01B/observations.json` |
| C4 | 通过（builder 侧，待独立见证）：真实 `workspace-write` builder 在工作区内排他创建正对照成功；仓外审批/归档位置同 UID、0700 但实际 `EPERM`；缺父目录的 `ENOENT` 明确不作为拒写证据；CLI 对仓内审批和符号链接回仓均 exit 2。DESIGN §5.9.2 写明同 UID 可重写整链、受测进程权限、远端保护和发布授权限制及停发条件。 | `docs/engineering/evidence/PF-GATE-01B/boundary.md`、`docs/DESIGN.md` |
| C5 | 通过：无 `formal` 时基线 A 与交付的 human/JSON/dry-run stdout、stderr、退出码、落盘报告和 run log 在仅替换 `runId/ranAt/durationMs/ts` 后逐字节相同，无新增 `formal` 字段；01A 10/10、既有 gate/doctor/run-log 35/35、专项 23/23、全量 `npm run check` 1152/1152、`docs:check` 与 diff 检查均 exit 0。 | `docs/engineering/evidence/PF-GATE-01B/regression.md` |

## 验证证据

### 先红（实现前）

```text
$ node --test tests/gate-formal.test.ts          # 基线源码
exit 1
ℹ tests 18
ℹ pass 2
ℹ fail 16
```

失败包含 `Unknown option '--formal'`、无报告/凭据、`reconcileFormalCases` 不可用等具体未满足行为；原始输出见 `red-before-green.txt`。

### 先红（当前完整专项文件对基线 A 源码）

```text
$ cd .scratch/gate01b/regression/base-A && node --test tests/gate-formal.test.ts
exit 1 (red)
ℹ tests 23
ℹ pass 3
ℹ fail 20
```

### 后绿（实现后）

```text
$ node --test tests/gate-formal.test.ts
exit 0
ℹ tests 23
ℹ pass 23
ℹ fail 0

$ node --test tests/gate.test.ts tests/gate-environment.test.ts tests/doctor-gate.test.ts tests/run-log.test.ts
exit 0
ℹ tests 35
ℹ pass 35
ℹ fail 0

$ npm run check
exit 0
ℹ tests 1152
ℹ pass 1152
ℹ fail 0

$ npm run docs:check
exit 0（文档校验通过，启动包 v4.6）

$ git diff --check && git diff --cached --check
exit 0
$ git diff --check f64d604f199c19391e5c41e3f59bc24aa446bccd HEAD
exit 0（差异范围仅 allowed_paths）
```

### 关键负例（内层 CLI 真实退出）

```text
SHORT-CASES            exit 2  formal.cases has 1 row(s) ... missing step(s): second
HEAD-MISMATCH          exit 2  approval.head does not match the current HEAD
CONFIG-MISMATCH        exit 2  approval.configHash does not match the current config bytes
IN-REPO-APPROVAL       exit 2  approval file must be outside the repository
OBJECT-MISMATCH        exit 2  approved object "guard.txt" current bytes are ... not approved
STALE-RUN              exit 2  runId "f15df2b3" already has an archive target
MID-RUN-DRIFT          exit 2  approved object "guard.txt" changed during the run
WRONG-EXIT             exit 1  steps: passed, failed(exit 0), skipped; no credential
TIMEOUT                exit 1  steps: failed(exit null), skipped; no credential
ENV-FAIL               exit 1  environment failed; steps skipped, skipped; no credential
CREDENTIAL-EXISTS      exit 2  run target exists; pre-existing bytes unchanged
TAMPERED-REPORT        exit 1  verify issues: ["reportSha256"]
TAMPERED-CREDENTIAL    exit 1  verify issues: ["credentialSha256","case-0"]
TAMPERED-APPROVAL      exit 1  verify issues: ["approvalSha256","approval-executor"]
BROKEN-INDEX           exit 1  verify issues: ["index"]
```

### 阶段 check-return（delivery.checkReturn=false）

```text
$ node src/cli.ts check-return --repo=. --task=docs/engineering/tasks/PF-GATE-01B.task.json \
    --receipt=docs/engineering/tasks/交付-PF-GATE-01B.md --base=f64d604... --json
exit 1
errors 7 / warnings 1
```

七项 error 为预期的阶段状态：六项 `pending_review`（CR-15，待独立审计/见证）和 `CR-17` 来源清单不可用（独立来源尚未建立）；warning 为 CR-12 对回执自身声明的提示。阶段回执不冒充最终签字，最终 `check-return --base=A` 由 lead 在独立复核后执行。

### 旧字节对照与真实边界

```text
$ ./docs/engineering/evidence/PF-GATE-01B/regression-probe.sh f64d604...
human/json/dry exit 0/0/0
human stdout: IDENTICAL; dry-run JSON: IDENTICAL; report/JSON/run log (masked): IDENTICAL
formal field: absent in both baseline and delivery reports
result=PASS (exit 0)

$ cat docs/engineering/evidence/PF-GATE-01B/boundary-probe.txt
in_repo_positive_control: RESULT=created ... cleanup=removed
out_of_repo_approvals: RESULT=denied code=EPERM
out_of_repo_archive: RESULT=denied code=EPERM
missing_parent_control: RESULT=denied code=ENOENT   # explicitly not proof of denial
approvals_entries=0; archive_entries=0
```

## 交付事实

```json
{
  "base": "f64d604f199c19391e5c41e3f59bc24aa446bccd",
  "head": "4ddff18fb9eda8c7a0c45442a59d9815c789f610",
  "changedCount": 22,
  "commands": [
    { "command": "cd .scratch/gate01b/regression/base-A && node --test tests/gate-formal.test.ts", "exitCode": 1, "total": 23, "passed": 3, "failed": 20 },
    { "command": "node --test tests/gate-formal.test.ts", "exitCode": 0, "total": 23, "passed": 23, "failed": 0 },
    { "command": "node --test tests/gate.test.ts tests/gate-environment.test.ts tests/doctor-gate.test.ts tests/run-log.test.ts", "exitCode": 0, "total": 35, "passed": 35, "failed": 0 },
    { "command": "npm run check", "exitCode": 0, "total": 1152, "passed": 1152, "failed": 0 },
    { "command": "npm run docs:check", "exitCode": 0 },
    { "command": "docs/engineering/evidence/PF-GATE-01B/regression-probe.sh f64d604f199c19391e5c41e3f59bc24aa446bccd", "exitCode": 0 },
    { "command": "git diff --check && git diff --cached --check", "exitCode": 0 },
    { "command": "git diff --check f64d604f199c19391e5c41e3f59bc24aa446bccd HEAD", "exitCode": 0 }
  ],
  "evidence": [
    { "path": "docs/engineering/evidence/PF-GATE-01B/observations.json", "blob": "8034182c9efceb3b1a46ed800db4f3b399ee2ad6" },
    { "path": "docs/engineering/evidence/PF-GATE-01B/boundary.md", "blob": "add4e26f28f85488c75fa1132e30d7a4b8a24bb5" },
    { "path": "docs/engineering/evidence/PF-GATE-01B/regression.md", "blob": "1876ba45809d6db1774ec4e926c33f41cc760ec6" },
    { "path": "docs/engineering/evidence/PF-GATE-01B/mapping.md", "blob": "55eda140a45b1e2b93bade67226185b223674099" },
    { "path": "docs/engineering/evidence/PF-GATE-01B/red-before-green.txt", "blob": "0c8fb28b0db634ad901f6ac655d1b4e6ea15f4d1" },
    { "path": "docs/engineering/evidence/PF-GATE-01B/regression-baseline-compare.txt", "blob": "984e7ab9a50fa7aa7ccd21bc6a29e82f16ac4b58" },
    { "path": "docs/engineering/evidence/PF-GATE-01B/boundary-probe.txt", "blob": "11dc9e70976d508734931167674356abd19ece70" },
    { "path": "docs/DESIGN.md", "blob": "784dba86bf5df51b9a3a2f9ee4609c4ccfbc493c" }
  ]
}
```

## 检查结果

```json
{
  "schemaVersion": 1,
  "taskId": "PF-GATE-01B",
  "planVersion": 2,
  "objectVersion": "4ddff18fb9eda8c7a0c45442a59d9815c789f610",
  "results": [
    {
      "checkId": "APPROVAL-BINDING",
      "criterionId": "C1",
      "state": "pending_review",
      "outcome": "unverified",
      "evidencePath": "docs/engineering/evidence/PF-GATE-01B/observations.json",
      "reason": "builder 已交内层 CLI 真实退出与零副作用观察；尚待独立审计在同一 D 上复核预检顺序和反例。"
    },
    {
      "checkId": "CASE-EXECUTION",
      "criterionId": "C2",
      "state": "pending_review",
      "outcome": "unverified",
      "evidencePath": "docs/engineering/evidence/PF-GATE-01B/observations.json",
      "reason": "builder 已交预期非零正例、WRONG-EXIT、超时、环境失败和函数级 SHORT/EXTRA-RUN 观察；尚待独立复核。"
    },
    {
      "checkId": "ARCHIVE-VERIFY",
      "criterionId": "C3",
      "state": "pending_review",
      "outcome": "unverified",
      "evidencePath": "docs/engineering/evidence/PF-GATE-01B/observations.json",
      "reason": "builder 已交成功 verify 0、重复 verify 0 和四类篡改/覆盖/断链 verify 1；尚待独立复核原件与索引。"
    },
    {
      "checkId": "BUILDER-BOUNDARY",
      "criterionId": "C4",
      "state": "pending_review",
      "outcome": "unverified",
      "evidencePath": "docs/engineering/evidence/PF-GATE-01B/boundary.md",
      "reason": "builder 侧已有真实 EPERM/正对照记录；独立保管人对两个仓外目录的无新增核查仍待执行。"
    },
    {
      "checkId": "TRUST-LIMIT",
      "criterionId": "C4",
      "state": "pending_review",
      "outcome": "unverified",
      "evidencePath": "docs/DESIGN.md",
      "reason": "DESIGN §5.9.2 已写限制；尚待独立文档复核确认没有防篡改或发布授权表述。"
    },
    {
      "checkId": "LEGACY-REGRESSION",
      "criterionId": "C5",
      "state": "pending_review",
      "outcome": "unverified",
      "evidencePath": "docs/engineering/evidence/PF-GATE-01B/regression.md",
      "reason": "builder 已交基线/交付逐字节对照与全量命令；尚待独立复核掩码范围和测试计数。"
    }
  ]
}
```

## 派单预算

- 生效分钟：360；可延长：120；来源：package；置信度：medium。
- 依据：在一条既有执行路径内完成审批绑定、逐项对账、文件归档、只读核验、负例及回归。
- 主执行器：dsh-deepseek；备选：codex-sol、codebuddy-hy4。
- Agent / model / effort：unknown / unknown / null；调用数/tokens：unknown / unknown。
- requireCommit：true；checkReturn：false；delivery.base：HEAD（实际基线 `f64d604f199c19391e5c41e3f59bc24aa446bccd`）。

## 未验证

- C4 的**独立保管人**核查尚未执行：本次只记录 builder 侧对 `~/.project-flow/formal-gate/project-flow-618be4ea66ffff2f/approvals|archive` 的真实 `EPERM` 与仓内正对照；两个目录的“无新增”需由独立 ops/lead 复核后进入 `executed/pass/independent`。
- 未在真实业务 Compose/DB 目标上运行正式 gate；成功/失败样本均来自隔离 Git 夹具，环境断言只证明顺序、净化和失败边界。
- 未在真实仓外 custody 环境完成一次完整签发/verify（builder 沙箱不能写仓外审批/归档）；这是实际发布前的 lead/ops 动作，不由本包夹具替代。
- 未验证 Windows/Linux 宿主的命令引用、路径分隔符和符号链接行为；仅在 macOS arm64、Node v24.14.1 运行全量命令。
- 未做长期归档重放演练：HEAD 移动后 verify 按设计返回 1（点名 HEAD），旧凭据仍保留在归档中；该“旧记录只追溯、不验收新版本”的长期读取策略未另做演练。
- 独立审计/复核尚未发生；本回执不声明已通过独立审查。阶段 `check-return` 按预期因六项 `pending_review` 和 CR-17 来源清单缺失返回 1，最终通过由 lead 在独审后取得。

## 自决记录

- 决定 / 理由 / 影响：verify 要求当前 HEAD 等于凭据 HEAD、记录的工作树必须干净，但不要求 verify 时工作树仍干净。理由：正式步骤可能产生测试产物，若强求当前干净会让“同一原件重复核验”在刚运行后失败；对象/报告/配置/审批仍有字节级校验。影响：签发后只改工作树未改对象时 verify 仍可成功；提交新 HEAD 后 verify 返回 1。
- 决定 / 理由 / 影响：正式运行要求 `--dir` 就是 Git 顶层。理由：subdirectory 下 porcelain 路径可能漏排除报告/日志，HEAD 绑定也不清晰。影响：`--dir` 指向子目录时 exit 2，提示改用仓根。
- 决定 / 理由 / 影响：审批摘要按原始字节计算，报告/凭据副本按实际写入字节计算；索引不存凭据自哈希，只存 `credentialSha256`。理由：避免自哈希循环并让任何字节改动可定位。影响：JSON 重序列化或换行变化都会使 verify 失败。
- 决定 / 理由 / 影响：`--report` 保护范围包含 approval、config、run log、整个归档树和已批准对象。理由：普通报告可覆盖，若指向受保护输入会破坏原件。影响：这些路径作为 `--report` 时 exit 2，且发生在任何检查之前。
- 决定 / 理由 / 影响：输入/预检/落盘失败统一 exit 2，运行中的 case/环境失败和 verify 不符 exit 1。理由：保持既有 gate 的 0/1/2 语义并让调用方区分“没开跑/没签成”与“跑了但没通过”。影响：签发现场 drift 也按 exit 2 处理，但报告已保留。
- 决定 / 理由 / 影响：测试夹具清除继承的 `FLOW_RUN_ID`，只有显式注入时才要求等于 approval.runId。理由：宿主可能为 attempt 追踪导出该变量；夹具应复现“未显式传入”的路径，显式不一致另有契约要求。影响：正式运行时若环境已导出不同的 `FLOW_RUN_ID`，会按契约 exit 2。

## 需要人工复核

- C4：请独立 ops/lead 在两个真实仓外目录复核“探测前后无新增”，并确认本次 builder 的 `EPERM` 记录可定位到真实执行器和 attempt；若无法取得独立条件，对应检查行保持 `unverified`。
- 正式环境：请在获准的隔离 Compose/DB 目标上跑一次正式样本，核对 `environmentId`、实际步骤退出码和 verify；夹具样本不能替代这一动作。
- 是否以及何时在本仓库 `gate.json` 启用 `formal` 块、由谁签发审批和保管归档，仍由负责人决定；本包未改 `gate.json`。
- 请复核 DESIGN §5.9.2 的信任边界措辞，确认没有把本地凭据解释为远端放行或发布授权。

## 经验系统交付检查

- 三源检索记录：operator ledger 可读、7 条，仅 `OP-007`（Vite HMR 与浏览器 profile）；project ledger 无命中；generic library 可读、17 条，无命中。
- 采用：无。`OP-007` 与 CLI 审批/归档/凭据核验无关，明确拒绝，不作为本包依据。
- 新增：1 条已写入 `docs/engineering/experience/GEN-PF-GATE-01B.md`（脱敏通用提案：用实际写探测区分 `EPERM/EACCES` 与 `ENOENT`，不要用同 UID/0700 证明隔离）；未自动提升、未改 `docs/kit`。

## 本次发现

- 触发信号: 单用户、同 UID 的本地环境把 `0700` 目录名或权限位当作“执行器不可写”的隔离证据。
- 一句话结论: 权限位不能证明隔离；必须用实际执行器做全新名称的排他写探测，只有 `EPERM`/`EACCES` 算拒写，`ENOENT` 只说明父目录不存在。
- 证据: 同一 `workspace-write` builder 在仓内正对照创建成功；两个同 UID、0700 的仓外目录返回 `EPERM`；缺父目录的仓内路径返回 `ENOENT`，不能计入拒写。
- 适用范围: 本地单用户审批/归档/凭据 custody、CI 或沙箱外受保护目录，以及“夹具在仓外”不等于“执行器不可写”的测试设计。
- 失效条件: 执行器无文件系统访问能力、受保护位置由远端或独立主机强制、或已有可验证的 OS/容器写隔离证明；同 UID 取得归档写权后仍可重建整链，不能据此声称防篡改。
- 复核日期: 2027-03-06

## 需要决定

- needs: lead
- blocking: false
- question: 是否批准在真实仓外 custody 环境执行一次正式样本，并由独立 ops 复核 C4 拒写与“目标处无新增”，还是暂以本包夹具和 builder 侧边界记录进入审计？
- options: (A) 由 lead 指定真实审批/归档位置与执行器，完成一次正式样本和独立见证后收口；(B) 先按本包夹具备案，C4 复核行保持 `unverified`，待真实环境就绪再补。
- recommendation: (B) 先完成独立审计；真实正式运行作为 lead/ops 的后续动作单独批准，避免把夹具结果写成真实目标证据。
- consequence: 选 B 时本包可作为“正式入口实现完成、真实边界待独立复核”的阶段交付；选 A 需要额外真实目标、审批字节和独立保管人时间，且本包 `gate.json` 仍不启用。
