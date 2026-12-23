---
title: "Wave 3 整批统一独立只读审计 · 本期 5 项 CLI 自动化合并候选验收（delivery/preflight/manifest/contract/receipt）"
doc_type: task
status: PREPARED_AWAITING_LEAD
preparation_status: prepared
author: agy neon xhigh
role: auditor
owner: auditor-cli-auto-batch-01
reviewer: lead
risk: L3
review_level: L3
read_only: true
plan_version: 1
last_verified: 2026-12-23
verified_against: 0f67955c48917bf89e4b323fcb3cb0d5cb1a165a
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-CLI-AUTO-BATCH-AUD/v1
  content_sha256: 2fa01bc72aeef7602fd23040fd653e1902af7daad662881201d20ba5ced8af7b
  waiver:
    approval_ref: "owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)"
    reason: "负责人 2026-12-23 在会话中明确指示：『之后planner 没有astra了，用agy的neon xhigh做planner吧』。本任务包与任务书由 agy neon xhigh 实际起草，不冒充 Astra，亦不替代 lead 审签、独立审计或 gate。"
    substitute: agy neon xhigh
---

# Task book · PF-CLI-AUTO-BATCH-AUD Wave 3 整批统一独立只读审计 · 本期 5 项 CLI 自动化合并候选验收（delivery/preflight/manifest/contract/receipt）

> 整批唯一独立只读验收任务，与 5 个 builder 任务同批起草、同批审签，不为每个功能拆写多份 AUD。被审 `D_BATCH`、`S_BATCH`、`S_W2`、Wave 1 四提交、只读工作树与 `AUDIT_SETUP_BASE` 均须在派审前由 lead 显式绑定；绝不编造 SHA，绝不采信 builder 自报替代独立复跑。三选一结论仅供 lead 裁决，不自动 gate/merge/push。

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L3
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: 0f67955c48917bf89e4b323fcb3cb0d5cb1a165a
- Read-only: yes
- Allowed paths: docs/engineering/tasks/交付-PF-CLI-AUTO-BATCH-AUD.md, docs/engineering/evidence/PF-CLI-AUTO-BATCH-AUD/**
- Forbidden paths: .git/**, .worktrees/**, src/**, tests/**, skills/**, scripts/**, plugin/**, package.json, package-lock.json, tsconfig.json, tsconfig.build.json, .flow.json, gate.json, models.json, models.example.json, README.md, docs/DESIGN.md, docs/kit/**, docs/engineering/plans/**, docs/engineering/review/**, docs/engineering/ledger/**, docs/engineering/experience/**, docs/engineering/audit/**, 全部 5 个 builder 任务包/任务书/回执/证据目录, 本审计任务包/任务书, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/evidence/runs.jsonl, docs/engineering/evidence/index.json, docs/engineering/evidence/gate-latest.json
- Risk: L3

### Required reading

- AGENTS.md (角色权限、独立只读审计边界、经验闭环与硬规则)
- skills/project-flow-auditor/SKILL.md (独立只读审计取证、三选一结论与回执格式)
- docs/engineering/plans/next-phase-20261223/PLAN.md (本期 5 项范围、并行切分矩阵、统一验收与明确不做)
- docs/engineering/plans/next-phase-20261223/CLI-CONTRACT.md (全部 5 个新入口的冻结导出符号、语法、退出码与 JSON 契约)
- docs/engineering/tasks/PF-CLI-AUTO-DELIVERY-01.task.json (Wave 1A delivery check 原合同与 allowed_paths，只读)
- docs/engineering/tasks/PF-CLI-AUTO-PREFLIGHT-01.task.json (Wave 1B task preflight 原合同与 allowed_paths，只读)
- docs/engineering/tasks/PF-CLI-AUTO-MANIFEST-01.task.json (Wave 1C evidence manifest 原合同与 allowed_paths，只读)
- docs/engineering/tasks/PF-CLI-AUTO-ADAPTERS-01.task.json (Wave 1D contract/receipt 适配层原合同与 allowed_paths，只读)
- docs/engineering/tasks/PF-CLI-AUTO-WIRING-01.task.json (Wave 2 src/cli.ts 单写者接线原合同与 allowed_paths，只读)

## Lead pre-dispatch binding checklist (派审前由 lead 绑定，不得留空)

| 绑定变量 | 派审前绑定内容（未绑定不得开工，缺项即 `BLOCKED`） |
|---|---|
| `PF_BATCH_D_OID` | Wave 2 完成后的整批合并候选提交 `D_BATCH` 完整 40 位 OID（待 lead 派审前绑定） |
| `PF_BATCH_D_TREE` | `git rev-parse ${PF_BATCH_D_OID:?}^{tree}` 完整 40 位 OID（待 lead 派审前绑定） |
| `PF_BATCH_S_OID` | 本批次原始冻结 setup 提交 `S_BATCH` 完整 40 位 OID（待 lead 派审前绑定） |
| `PF_W2_SETUP_OID` | Wave 1 四包合入后的 Wave 2 集成基线 `S_W2` 完整 40 位 OID（待 lead 派审前绑定） |
| `PF_W1_DELIVERY_OID` / `PF_W1_PREFLIGHT_OID` / `PF_W1_MANIFEST_OID` / `PF_W1_ADAPTERS_OID` | Wave 1 四个并行 builder 的本地交付提交 OID（待 lead 派审前绑定） |
| `PF_BATCH_WORKTREE` | 干净只读 `D_BATCH` 工作树绝对路径（待 lead 派审前绑定） |
| `PF_BATCH_AUD_SETUP_OID` | 本审计任务包/书的审计自检基线 OID（待 lead 派审前绑定） |

## Goals and non-goals

### Goal

对本期 CLI 自动化整批 5 项能力（① `flow delivery check`、② `flow task preflight` 含冻结只读脚本哈希核对、③ `flow evidence manifest`、④ `flow contract`、⑤ `flow receipt`）在 Wave 1 四路并行实现与 Wave 2 统一接线合并后的最终候选提交 `D_BATCH` 执行唯一一次整批独立只读审计。审计者须在干净 `D_BATCH` 树上亲自实跑全部 5 个真实 `node src/cli.ts` 入口的正反例与跨命令闭环链、核对跨入口一致性（L-001）与只读无副作用、核验既有命令与守卫回归、核对全部 5 包写集与回执机械校验及先红后绿原件、按 OP-008 独立独占实跑最终干净 `D_BATCH` 树完整 `npm run check`（必须真实 exit 0），向 lead 出具严格三选一结论（`ACCEPTED_WITH_LIMITATION` / `CHANGES_REQUESTED` / `BLOCKED`）。

### Non-goals

- 不修改任何源码、测试、任务包、任务书、builder 回执/证据或历史记录；绝不获取 builder 写集权限。
- 不要求实现或复审上一期大头（B4/C6/C3/C5 真实评估、`managed-run` 只读缺口、自动续跑、OS 沙箱、多轮评测汇总器）。
- 不调用真实模型/网络/宿主/凭据，不替 lead 采纳结论，不运行 `gate`，不 `commit`/`merge`/`push`。

## Work items

### C1. 整批基线绑定、合并拓扑、CLI 发现与只读边界核验

核对 lead 绑定的 `D_BATCH`/`D_BATCH^{tree}`/`S_BATCH`/`S_W2`/Wave 1 四提交血缘、未合入 `main`、工作树 clean；在 `D_BATCH` 上亲自跑 `flow help` 与各子命令 help 验证 5 项新能力可发现。缺任一绑定立即 `BLOCKED`。

- Evidence: `docs/engineering/evidence/PF-CLI-AUTO-BATCH-AUD/C1-binding-topology-help.md`

### C2. ① `flow delivery check` 与 ⑤ `flow receipt` 独立实跑复验

读源码确认真实复用无规则复制；在 `/private/tmp` 临时 git 仓实跑 `flow receipt skeleton/check` 与 `flow delivery check` 正反例、与原 tool 字节对比、git diff --check 命中映 exit 1、旧包无 `output_schema` 记 `skipped`（带 `--stdout` exit 2）、frontmatter 损坏 exit 1、warning 透传与零写入副作用。

- Evidence: `docs/engineering/evidence/PF-CLI-AUTO-BATCH-AUD/C2-delivery-and-receipt.md`

### C3. ② `flow task preflight` 与 ④ `flow contract` 独立实跑复验

读源码确认无 `runtime.json` 依赖且复用既有 core；在 `/private/tmp` 实跑 `flow task preflight`（authoring+waiver、联合摘要、planning-only 拒绝、v1 对 v3、占位、旧任务 ID 残留不误杀历史引用、冻结只读脚本正反例与符号链接/可写集拒绝）与 `flow contract compile/check`（与原 tool 字节一致、篡改/漂移拒绝及端到端串接 `flow role-view` 与 `flow dispatch --prompt-format=role-view`）。

- Evidence: `docs/engineering/evidence/PF-CLI-AUTO-BATCH-AUD/C3-preflight-and-contract.md`

### C4. ③ `flow evidence manifest` 独立实跑复验

读源码并在 `/private/tmp` 实跑 `flow evidence manifest create/verify`：确定性两次同字节、自排除与显式 `--exclude`、点文件保留、符号链接 fail-closed（`create` exit 2 / `verify` exit 1）、无 `--force` exit 2、`verify` 检出 5 类偏差且零写入副作用。

- Evidence: `docs/engineering/evidence/PF-CLI-AUTO-BATCH-AUD/C4-evidence-manifest.md`

### C5. 既有命令零回归、守卫测试与统一错误契约复验

核对既有命令输出/stderr/退出码零退化（`OP-002`），验证 5 项新命令 exit 2 无 stack 且 `--json` 空 stderr，独立跑通 `cli`、`json-contract`、`e1-four-entry`、`run-evidence-runner`、`run-budget-evidence-runner`、`fixed-layout`、`fixed-layout-custody` 全部守卫与回归测试。

- Evidence: `docs/engineering/evidence/PF-CLI-AUTO-BATCH-AUD/C5-regression-and-guards.md`

### C6. 全批新测试先红后绿原件核查、定向复跑与最终合并树独立独占 `npm run check`（OP-008）

核查 5 个 builder 的先红后绿原日志不抄自报；在干净 `D_BATCH` 树上独立复跑 6 个新测试文件、`typecheck`、`docs:check`；按 OP-008 先采样 `ps` 确认 0 并发后在干净 `D_BATCH` 树上亲自独占跑通完整 `npm run check`（必须真实 exit 0）。

- Evidence: `docs/engineering/evidence/PF-CLI-AUTO-BATCH-AUD/C6-tests-and-exclusive-full-check.md`

### C7. 整批 5 任务写集核验、回执机械校验、审计自检与严格三选一结论

核对 `S_BATCH..D_BATCH` 总 diff 及 5 包分片 diff 零越界、`git diff --check` exit 0、无新依赖/符号链接/二进制；核对 5 份交付回执机械校验与 `READY_FOR_REVIEW`；对本 AUD 14 节回执跑 `check-return --base=${PF_BATCH_AUD_SETUP_OID:?}`；按严格三选一规则出具结论。

- Evidence: `docs/engineering/evidence/PF-CLI-AUTO-BATCH-AUD/C7-scope-receipts-verdict.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | lead 绑定完整有效、合并拓扑与祖先链属实、`D_BATCH` 未合入 `main` 且 clean、5 项新命令 help 均可发现、审计只读边界守住 | docs/engineering/evidence/PF-CLI-AUTO-BATCH-AUD/C1-binding-topology-help.md |
| C2 | `flow delivery check` 与 `flow receipt` 真实复用、正反例/字节对齐/退出码映射/legacy `skipped`/warning 透传/零写盘全部独立实证 | docs/engineering/evidence/PF-CLI-AUTO-BATCH-AUD/C2-delivery-and-receipt.md |
| C3 | `flow task preflight`（含冻结只读脚本正反例）与 `flow contract`（含 `role-view`/`dispatch` 串接）全部独立实证且无 `runtime.json` 污染 | docs/engineering/evidence/PF-CLI-AUTO-BATCH-AUD/C3-preflight-and-contract.md |
| C4 | `flow evidence manifest create/verify` 确定性、显式排除/自排除、符号链接 fail-closed、5 类篡改检出与只读零写盘全部独立实证 | docs/engineering/evidence/PF-CLI-AUTO-BATCH-AUD/C4-evidence-manifest.md |
| C5 | 既有命令与 7 个既有守卫/回归测试文件全绿，5 项新入口 exit 2 无 stack 且 `--json` 空 stderr | docs/engineering/evidence/PF-CLI-AUTO-BATCH-AUD/C5-regression-and-guards.md |
| C6 | 5 包红绿原件核验无矛盾，6 个新测试文件 + `typecheck` + `docs:check` + 干净 `D_BATCH` 树 OP-008 独立独占 `npm run check` 真实 exit 0 | docs/engineering/evidence/PF-CLI-AUTO-BATCH-AUD/C6-tests-and-exclusive-full-check.md |
| C7 | 整批写集零越界、5 份回执机械通过、本 AUD 14 节回执自检通过、严格三选一结论与限制/退修/阻塞口径完全一致 | docs/engineering/evidence/PF-CLI-AUTO-BATCH-AUD/C7-scope-receipts-verdict.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 仅写 `docs/engineering/tasks/交付-PF-CLI-AUTO-BATCH-AUD.md` 与 `docs/engineering/evidence/PF-CLI-AUTO-BATCH-AUD/**`；对 `D_BATCH`、Wave 1/2 提交、`main`、源码、测试与旧证据一律只读。
- Transactions and side effects: 临时复现夹具仅建于 `/private/tmp` 自建唯一目录；审计前后 `D_BATCH` 工作树 `HEAD` 与 `git status --porcelain=v1` 均须保持 clean 且无改动。
- Idempotency and concurrency: 所有只读查验可重复运行；最终 `D_BATCH` 树独占 `npm run check` 按 OP-008 先采证 0 并发进程并全程采样，失败或中断记录原样保留。
- Rejection paths: 缺任一 lead 绑定、对象不可读、血缘不符或无法执行必须只读复现 → `BLOCKED`；任一 C1–C6 缺陷、P0/P1 Finding、规则漂移、越界、守卫破坏或全量失败 → `CHANGES_REQUESTED`；仅 C1–C7 全 met 且独占全量 exit 0 → `ACCEPTED_WITH_LIMITATION`。
- Red lines: 不采信 builder 自报、不用 `main` 替 `D_BATCH`、不改实现或旧证据、不写无条件 `ACCEPTED`、不跑 `gate`/`merge`/`push`。

## Experience

### Search record

2026-12-23 在项目 cwd 只读执行 `lesson suggest --include-kit`（role=auditor，tag=测试/门禁/证据，exit 0）：operator.state=ok（entries=12），project 命中 L-001，kit.state=unavailable（06-通用经验 目录不存在，未检索，不称无匹配）。选入 OP-008、L-001、OP-002；拒绝 OP-003、OP-009、OP-012。

### OP-008 (hit: operator; tag 测试)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: 整批统一审计必须在最终干净 `D_BATCH` 树上亲自采样确认无并发并独占实跑 `npm run check`，不采信提交前快照或并发日志。
- Evidence: operator ledger OP-008；2026-12-23 `lesson suggest --include-kit --role=auditor --tag=测试 --limit=5 --json`

### L-001 (hit: project; tag 测试)

- Rule: 跨入口复用判定时，先加“同一份无记录输入分别跑两个入口”的一致性测试，再考虑抽共享纯函数；只复制条件分支必须可见、可测、可回收。
- Why: 审计必须用同一临时夹具双向对比 `flow delivery`/`preflight`/`contract`/`receipt` 与原命令及 `src/tools/*.ts` 的输出与退出码，抓住任何规则复制漂移。
- Evidence: project ledger L-001；2026-12-23 `lesson suggest --include-kit --role=auditor --tag=测试 --limit=5 --json`

### OP-002 (hit: operator; tag 兼容)

- Rule: 新增非阻断 warning 前先枚举 stderr 消费者（透传层、“无警告”夹具、空 stderr 断言），给夹具补“显式无”内容再落实现；不要把“不改退出码”当成“无兼容成本”。
- Why: 审计需重点复核 `src/cli.ts` 接线后旧命令 stderr/USAGE 断言及新命令 `--json` 空 stderr 契约是否零退化。
- Evidence: operator ledger OP-002；2026-12-23 `lesson suggest --include-kit --role=builder --path=src/commands --tag=兼容 --limit=5 --json`

### Rejected

- OP-003: linked worktree hooks 安装路径规则；本批次不改动 git hooks。
- OP-009: 临时锁与封存清单顺序已作为 C4 对 `evidence manifest` 的具体被审点，不作为审计自身写操作前提。
- OP-012: 预算 reserve/begin 生命周期；本批次无预算改动。

## Document impact

- Note: 仅新增本整批独立只读审计的证据目录与 14 节审计回执，不修改源码、测试、任务包、任务书、builder 回执/证据、评审、计划或账本。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 只写本 AUD 的 allowed_paths 两项（AUD 回执与 AUD `evidence/**`）；对 `D_BATCH`、Wave 1/2 提交、`main`、旧证据一律只读。
- [ ] 必须亲自在最终干净 `D_BATCH` 树上运行全部 5 个新 CLI 入口正反例、全部新测试、既有守卫与按 OP-008 独占实跑完整 `npm run check`，绝不抄 builder 自报替代独立复跑。
- [ ] `D_BATCH`/`S_BATCH`/工作树/`AUDIT_SETUP_BASE` 缺任一 lead 绑定、对象不可读或工作树非 clean 立即报 `BLOCKED`，绝不得用 `main` 或未合并分支替代。
- [ ] 结论严格三选一，绝不写无条件 `ACCEPTED`；任何 P0/P1 缺陷、越界改动、守卫破坏、全量失败或非独占运行均不得给 `ACCEPTED_WITH_LIMITATION`。
- [ ] 临时复现目录仅建于 `/private/tmp` 唯一目录，绝不污染 `D_BATCH` 或 `main`；不调用真实模型/网络/宿主，不跑 `gate`/`merge`/`push`。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: Review conclusion, 一句话结果, 逐条判据结论, 变更文件, 验证证据, Findings, 派单预算, 未验证, 自决记录, 需要人工复核, 经验系统交付检查, 本次发现, 需要决定, 独立性记录
- Word limit: 4000

## Verification plan

- Static checks: 只读核对 `git rev-parse`、`merge-base`、`diff --name-status`、`diff --check`、`npm run typecheck`、`npm run docs:check`、对 5 份交付回执跑 `task validate`/`receipt-helper check`/`check-return`，在主仓对本 AUD 回执跑 `check-return --base=${PF_BATCH_AUD_SETUP_OID:?}`。
- Unit/integration: 在 `/private/tmp` 独立实跑全部 5 个新 `node src/cli.ts` 入口的正反例与两条跨命令闭环链；在 `D_BATCH` 树上独立复跑 6 个新测试文件与 7 个既有守卫/回归测试文件；在干净 `D_BATCH` 树上按 OP-008 独立独占运行完整 `npm run check`（必须真实 exit 0）。
- Negative cases: 逐项复现 `delivery check` 4 项负例与 `git diff --check` 映射、`task preflight` 摘要/planning-only/占位/旧 ID/冻结脚本负例、`evidence manifest` 5 类偏差与符号链接、`contract`/`receipt` 篡改与覆盖拒绝、5 项统一 exit 2 无 stack 与空 stderr。
- Unverified: 真实模型、网络、外部宿主、OS 沙箱、跨平台、超大仓库性能、未跟踪文件空白扫描、PF-AUTHOR-01B 外部签名与上期大头（B4/C6/C3/C5/`managed-run` 只读加固/自动续跑/多轮评测汇总器）均不在本批次范围，如实保留在 `## 未验证`。

## 派单预算

- Effective minutes: 120
- Extension minutes: 60
- Source: package
- Confidence: medium
- Basis: 整批统一只读验收 5 项新 CLI 能力（8 新模块 + `src/cli.ts` + 6 新测试文件 + 5 份交付回执）：亲自读源码与 diff、在 `/private/tmp` 实跑 5 项正反例与跨命令闭环、核对 5 包写集与红绿日志、跑既有守卫与独占一次最终 `D_BATCH` 树完整 `npm run check`；全离线无真实模型。
- Primary: role/profile default
- Fallback identities: none
- Agent / model / effort: unknown / unknown / null
- Calls / tokens: unknown / unknown
- requireCommit: false
- checkReturn: true
- delivery.base: HEAD

## 需要决定

- needs: lead
- blocking: true
- question: 是否与 5 个 builder 任务同批签收本整批统一独立审计任务，并在 Wave 2 交付 `D_BATCH` 后由 lead 绑定全部 OID 与工作树再派审？
- options: A（同批签收，待 Wave 1+2 合并生成 `D_BATCH` 并绑定 OID 后派独立只读审计）/ B（调整整批审计判据或分项口径）
- recommendation: A：贯彻用户“最大并行开发 + 最后统一验收”指示，一份完整只读审计覆盖全部 5 项、跨命令联调、写集边界与最终干净树独占全量 check。
- consequence: 本审计只输出独立证据与三选一建议供 lead 裁决，不自动合入 `main`、不跑 `gate`、不 `push`；即使 `ACCEPTED_WITH_LIMITATION` 也仅限离线 CLI 自动化边界。

待你决定（0 项）

## 起草来源与 Waiver 边界声明

- 本任务包与本任务书由 `agy neon xhigh` 实际起草，**不是 Astra 起草**。依据负责人 2026-12-23 会话明确指示（『之后planner 没有astra了，用agy的neon xhigh做planner吧』），`authoring.waiver` 记录 `approval_ref`、`reason` 与 `substitute: "agy neon xhigh"`（与 `authoring.seat` 逐字一致）。
- **当前能力边界（PF-AUTHOR-01A）**：现行 `validateAuthoring` 仅校验声明形状与包内绑定，不读取外部导出原件、不证明外部身份；本对任务包与任务书的 `content_sha256` 为 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 联合摘要，已通过 E1-A 准入一致性核验；`PF-AUTHOR-01B` 生产来源自动强制仍未实现。

## 逐条判据执行路线（C1–C7）与冻结长输入记录

### C1 执行路线（基线绑定、血缘拓扑与 CLI 发现）

- 判据：C1
- 执行角色：auditor（只读，仅写本 AUD 回执与 `evidence/**`）
- 工具：`git`、`node src/cli.ts`
- 工作目录：主仓库 `/Applications/My_everything/dsh/project-flow` 与只读访问 `${PF_BATCH_WORKTREE:?}`
- 输入：lead 绑定的 `PF_BATCH_D_OID`、`PF_BATCH_D_TREE`、`PF_BATCH_S_OID`、`PF_W2_SETUP_OID`、Wave 1 四提交 OID、`PF_BATCH_WORKTREE`、`PF_BATCH_AUD_SETUP_OID`
- 精确命令或发现方法：`git -C ${PF_BATCH_WORKTREE:?} rev-parse HEAD HEAD^{tree} && git -C ${PF_BATCH_WORKTREE:?} status --porcelain=v1`；核对 `git merge-base --is-ancestor` 全部祖先链与 `git merge-base --is-ancestor ${PF_BATCH_D_OID:?} main`（预期 exit 1）；在 `${PF_BATCH_WORKTREE:?}` 跑 `node src/cli.ts help` 与 5 个新命令 help
- 预期退出码：绑定与帮助均 exit 0；`is-ancestor D_BATCH main` 预期 exit 1
- 关键输出：`D_BATCH` 完整血缘、clean 工作树、5 项新入口 help 可发现
- 证据路径：`docs/engineering/evidence/PF-CLI-AUTO-BATCH-AUD/C1-binding-topology-help.md`
- 失败时如何记/停：缺任一绑定或工作树非 clean 立即报 `BLOCKED`

### C2 执行路线（`flow delivery check` 与 `flow receipt` 独立实跑）

- 判据：C2
- 执行角色：auditor（只读，临时夹具仅写 `/private/tmp` 唯一目录）
- 工具：`node src/cli.ts`、`node src/tools/receipt-helper.ts`、`git`
- 工作目录：`${PF_BATCH_WORKTREE:?}`（针对 `/private/tmp` 临时仓）
- 输入：`D_BATCH` 源码与自建临时 git 夹具
- 精确命令或发现方法：在 `/private/tmp` 临时仓依次复现 `flow receipt skeleton`/`check`、原 tool 字节对照、`flow delivery check --base` 正向/逐项负例/`git diff --check` 映射/旧包 `skipped` 与 `--stdout` 拒绝/warning 透传及前后快照对比
- 预期退出码：正向 0、机械失败 1、输入/覆盖错 2，无 stack
- 关键输出：逐项退出码、JSON 关键字段、快照 0 diff
- 证据路径：`docs/engineering/evidence/PF-CLI-AUTO-BATCH-AUD/C2-delivery-and-receipt.md`
- 失败时如何记/停：发现任一规则复制漂移、误报 `passed`、错映 exit 码或写盘副作用即记 P0/P1 Finding 并导向 `CHANGES_REQUESTED`

### C3 执行路线（`flow task preflight` 与 `flow contract` 独立实跑）

- 判据：C3
- 执行角色：auditor（只读，临时夹具仅写 `/private/tmp`）
- 工具：`node src/cli.ts`、`node src/tools/exec-contract.ts`、`git`
- 工作目录：`${PF_BATCH_WORKTREE:?}`（针对 `/private/tmp` 临时仓）
- 输入：`D_BATCH` 源码与自建 authoring/waiver/冻结脚本/合同夹具
- 精确命令或发现方法：在 `/private/tmp` 复现 `flow task preflight` 正反例（无 `runtime.json`、planning-only 拒绝、旧任务 ID 残留与历史引用放行、冻结脚本存在/哈希/符号链接/可写集拒绝）与 `flow contract compile/check → flow role-view compile → flow dispatch --prompt-format=role-view --exec-contract` 全链
- 预期退出码：正向 0、语义失败 1、输入/覆盖错 2
- 关键输出：各稳定 error code、编译产物与原 tool 逐字节一致、dispatch prompt 字节等于 role-view 原字节
- 证据路径：`docs/engineering/evidence/PF-CLI-AUTO-BATCH-AUD/C3-preflight-and-contract.md`
- 失败时如何记/停：发现放行 planning-only 摘要、跟随符号链接或串接失败即记 Finding 导向 `CHANGES_REQUESTED`

### C4 执行路线（`flow evidence manifest` 独立实跑）

- 判据：C4
- 执行角色：auditor（只读，临时夹具仅写 `/private/tmp`）
- 工具：`node src/cli.ts`
- 工作目录：`${PF_BATCH_WORKTREE:?}`（针对 `/private/tmp` 临时目录）
- 输入：自建多级嵌套目录、点文件、符号链接、合法/非法 `--exclude` 与篡改变异夹具
- 精确命令或发现方法：实跑两次 `create` 核字节相等、核 `selfExcluded`、点文件、覆盖拒 2、符号链接拒 2/1、`verify` 检出全部 5 类偏差及前后 0 diff
- 预期退出码：正常 0、偏差 1、输入/符号链接创建/覆盖错 2
- 关键输出：`Buffer.equals === true`、各 finding code 与 `verify` 零写入证明
- 证据路径：`docs/engineering/evidence/PF-CLI-AUTO-BATCH-AUD/C4-evidence-manifest.md`
- 失败时如何记/停：发现静默忽略文件、跟随符号链接或漏检篡改即记 Finding 导向 `CHANGES_REQUESTED`

### C5 执行路线（旧命令零回归、守卫测试与统一错误契约）

- 判据：C5
- 执行角色：auditor（只读）
- 工具：`node --test`、`node src/cli.ts`
- 工作目录：`${PF_BATCH_WORKTREE:?}`
- 输入：既有 7 个守卫/回归测试文件与既有命令样例
- 精确命令或发现方法：运行 `node --test tests/cli.test.ts tests/json-contract.test.ts tests/e1-four-entry.test.ts tests/run-evidence-runner.test.ts tests/run-budget-evidence-runner.test.ts tests/fixed-layout.test.ts tests/fixed-layout-custody.test.ts` 与 5 项新入口的 exit 2 `--json` 空 stderr 检查
- 预期退出码：测试全 exit 0；新入口坏输入全 exit 2 且 stderr 空
- 关键输出：7 文件 0 fail，5 入口无 stack、stderr 为空
- 证据路径：`docs/engineering/evidence/PF-CLI-AUTO-BATCH-AUD/C5-regression-and-guards.md`
- 失败时如何记/停：任一旧守卫或旧命令回归即记 P0/P1 Finding 导向 `CHANGES_REQUESTED`

### C6 执行路线（红绿原件核查、定向复跑与干净 `D_BATCH` 独占全量 `npm run check`）

- 判据：C6
- 执行角色：auditor（只读执行，原始日志仅写入本 AUD `evidence/raw/`）
- 工具：`node --test`、`npm`、`ps`、`git`、`shasum`
- 工作目录：`${PF_BATCH_WORKTREE:?}`
- 输入：5 个 builder 的红绿证据日志与干净 `D_BATCH` 树
- 精确命令或发现方法：核查 5 包红绿日志后，在 `${PF_BATCH_WORKTREE:?}` 运行 `node --test tests/delivery-check.test.ts tests/task-preflight.test.ts tests/evidence-manifest.test.ts tests/exec-contract-cli.test.ts tests/receipt-cli.test.ts tests/cli-automation-wiring.test.ts && npm run typecheck && npm run docs:check`；随后按 OP-008 先采证 `ps -eo pid,ppid,etime,command | grep -E "node --test|npm run check|npm test" | grep -v grep`（须 0 并发），期间每 ~3s 采样，独占运行 `npm run check` 并分别落盘 stdout/stderr/exit，结束后核对 `git status --porcelain=v1` 为空
- 预期退出码：全部必须真实 **exit 0**
- 关键输出：6 新测试文件通过数、完整 `npm run check` 总数/通过数/0 fail/0 skipped/duration_ms 与 0 并发采样日志
- 证据路径：`docs/engineering/evidence/PF-CLI-AUTO-BATCH-AUD/C6-tests-and-exclusive-full-check.md`
- 失败时如何记/停：任何全量失败或并发干扰原样保留，绝不给 `ACCEPTED_WITH_LIMITATION`

### C7 执行路线（整批写集核验、回执机械自检与三选一结论）

- 判据：C7
- 执行角色：auditor（只读核验 `D_BATCH`，写本 AUD 14 节回执与证据）
- 工具：`git`、`node src/cli.ts`、`node src/tools/receipt-helper.ts`
- 工作目录：核验 `D_BATCH` 在 `${PF_BATCH_WORKTREE:?}`；本 AUD 自检在 `/Applications/My_everything/dsh/project-flow`
- 输入：5 个 builder 交付与本 AUD 14 节回执
- 精确命令或发现方法：在 `${PF_BATCH_WORKTREE:?}` 跑 `git -c core.quotePath=false diff --name-status --no-renames ${PF_BATCH_S_OID:?} ${PF_BATCH_D_OID:?}`、`git diff --check ${PF_BATCH_S_OID:?} ${PF_BATCH_D_OID:?}` 与各分片写集核验；对 5 份 builder 回执跑 `task validate`/`receipt-helper check`/`check-return`；在主仓对本 AUD 回执跑 `task validate`、`receipt-helper check`、`check-return --base=${PF_BATCH_AUD_SETUP_OID:?}` 与 `git status --porcelain=v1`
- 预期退出码：机械校验与 `diff --check` 均 exit 0
- 关键输出：整批仅允许路径并集、0 越界、0 新依赖、14 节审计回执首行明确三选一结论与完整限制清单、独立性与只读前后证明
- 证据路径：`docs/engineering/evidence/PF-CLI-AUTO-BATCH-AUD/C7-scope-receipts-verdict.md`
- 失败时如何记/停：按三选一硬规则给 `CHANGES_REQUESTED` 或 `BLOCKED`，绝不软化结论

### 冻结长输入记录

无（共享契约 `docs/engineering/plans/next-phase-20261223/CLI-CONTRACT.md` 为仓库规划文档，无超过 20 行的外部验证脚本；全部审计复核均使用仓库既有 CLI、git、ps、shasum 与 `node --test` 标准命令）。

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-CLI-AUTO-BATCH-AUD.md
- Hand off: leave audit evidence and delivery receipt uncommitted for lead review (`requireCommit=false`); do not run gate, merge or push
- Check return: run and require a passing `check-return` against the lead-bound `${PF_BATCH_AUD_SETUP_OID:?}`
- Report back: three-way conclusion, findings list, commands and real exit codes, unverified limitations, independence record
