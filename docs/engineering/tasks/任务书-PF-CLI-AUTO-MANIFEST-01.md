---
title: "Wave 1 并行 · 通用证据目录清单生成与重验模块（evidence manifest create/verify 核心、命令与测试）"
doc_type: task
status: PREPARED_AWAITING_LEAD
preparation_status: prepared
author: agy neon xhigh
role: builder
owner: builder-cli-auto-manifest-01
reviewer: lead
risk: L2
review_level: L2
read_only: false
plan_version: 1
last_verified: 2026-12-23
verified_against: 0f67955c48917bf89e4b323fcb3cb0d5cb1a165a
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-CLI-AUTO-MANIFEST-01/v1
  content_sha256: 3e2364a1a6f4b328e754738a36225ae75478d4102408fa56c8d98a688c1b5705
  waiver:
    approval_ref: "owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)"
    reason: "负责人 2026-12-23 在会话中明确指示：『之后planner 没有astra了，用agy的neon xhigh做planner吧』。本任务包与任务书由 agy neon xhigh 实际起草，不冒充 Astra，亦不替代 lead 审签、独立审计或 gate。"
    substitute: agy neon xhigh
---

# Task book · PF-CLI-AUTO-MANIFEST-01 Wave 1 并行 · 通用证据目录清单生成与重验模块（evidence manifest create/verify 核心、命令与测试）

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: 0f67955c48917bf89e4b323fcb3cb0d5cb1a165a
- Read-only: no
- Allowed paths: src/core/evidence-manifest.ts, src/commands/evidence-manifest.ts, tests/evidence-manifest.test.ts, docs/engineering/evidence/PF-CLI-AUTO-MANIFEST-01/**, docs/engineering/tasks/交付-PF-CLI-AUTO-MANIFEST-01.md
- Forbidden paths: .git/**, .worktrees/**, src/cli.ts, src/tools/**, src/commands/task.ts, src/commands/check-return.ts, src/commands/evidence.ts, src/commands/brief.ts, src/commands/dispatch.ts, src/commands/run.ts, src/commands/managed-job.ts, src/commands/role-view.ts, src/commands/dual-seat.ts, src/commands/delivery-check.ts, src/commands/task-preflight.ts, src/commands/exec-contract.ts, src/commands/receipt.ts, src/core/task-package.ts, src/core/rules.ts, src/core/receipt.ts, src/core/receipt-helper.ts, src/core/exec-contract.ts, src/core/authoring.ts, src/core/authoring-source-evidence.ts, src/core/evidence.ts, src/core/atomic.ts, src/core/glob.ts, src/core/delivery-check.ts, src/core/task-preflight.ts, tests/delivery-check.test.ts, tests/task-preflight.test.ts, tests/exec-contract-cli.test.ts, tests/receipt-cli.test.ts, tests/cli-automation-wiring.test.ts, tests/e1-four-entry.test.ts, tests/fixed-layout.test.ts, tests/fixed-layout-custody.test.ts, tests/evidence.test.ts, tests/cli.test.ts, tests/json-contract.test.ts, plugin/**, skills/**, scripts/**, docs/kit/**, docs/DESIGN.md, README.md, docs/engineering/plans/**, docs/engineering/review/**, docs/engineering/ledger/**, docs/engineering/experience/**, docs/engineering/audit/**, 本批次全部 task.json/任务书及其他并行包回执与证据, package.json, package-lock.json, tsconfig.json, tsconfig.build.json, .flow.json, gate.json, models.json, models.example.json
- Risk: L2

### Required reading

- AGENTS.md (角色边界、写集、经验闭环、批次基线与硬规则)
- skills/project-flow-builder/SKILL.md (builder 施工、证据、十节回执与自检流程)
- docs/engineering/plans/next-phase-20261223/PLAN.md (本期范围、Wave 1/2/3 并行拓扑与明确不做)
- docs/engineering/plans/next-phase-20261223/CLI-CONTRACT.md (§1 通用规则、§2 冻结导出符号表、§3.3 flow evidence manifest 契约)
- src/core/atomic.ts (writeFileAtomic 原子落盘与无 --force 保护，直接复用只读不改)
- src/core/glob.ts (normalizePath、classifyPathDeclaration、matchesAny 显式排除模式校验与匹配，直接复用只读不改)
- src/commands/evidence.ts (既有 evidence add/list/verify 口径对照，只读不改)
- src/commands/role-view.ts (独立命令模块导出 *_USAGE 与 run*(argv): number 的风格与错误处理参照)

## Goals and non-goals

### Goal

按冻结接口合同 `docs/engineering/plans/next-phase-20261223/CLI-CONTRACT.md` §3.3，在独立新文件中实现 `flow evidence manifest`（`create` 与 `verify`）的纯核心（`src/core/evidence-manifest.ts`）、命令模块（`src/commands/evidence-manifest.ts`，导出 `EVIDENCE_MANIFEST_USAGE` 与 `runEvidenceManifest`）及离线测试套件（`tests/evidence-manifest.test.ts`）。提供确定性、可重验的通用证据目录 `bytes+sha256` 清单工具：递归扫描普通文件、POSIX 相对路径规范排序、无壁钟时间/宿主机绝对路径、显式 `--exclude` 与清单自排除、拒绝符号链接与非普通文件、原子落盘且无 `--force` 拒绝覆盖、只读重验缺失/多余/大小/哈希/清单自摘要篡改。不改 `src/cli.ts`、`src/commands/evidence.ts` 或 `src/core/evidence.ts`，与 Wave 1 另 3 包写集零重叠。

### Non-goals

- 不修改 `src/cli.ts`、`src/commands/evidence.ts` 或 `src/core/evidence.ts`（CLI 接线由 Wave 2 单写者完成，不改动既有 `index.json` add/list/verify 语义）。
- 不实现多轮真实模型评测汇总分析器（`analyze-final-eval`），不改动 `run-evidence` 封存格式。
- 不把任何文件或目录加入隐式默认忽略名单（除清单文件自身位于 `--root` 内时的显式 `selfExcluded`）。
- 不自动修复或重写被篡改的证据文件，不新增 MCP 工具或外部依赖。

## User-visible CLI contract (frozen)

- 命令行语法（经 Wave 2 接入 `src/cli.ts` 后对外暴露，本包通过 `runEvidenceManifest(argv)` 实现）：
  - `flow evidence manifest create --root=<dir> --out=<manifest.json> [--exclude=<pattern>]... [--force] [--json]`
  - `flow evidence manifest verify --root=<dir> --manifest=<manifest.json> [--json]`
  - `flow evidence manifest --help`
- 冻结导出（供 Wave 2 静态导入）：
  - `export const EVIDENCE_MANIFEST_USAGE: string`
  - `export function runEvidenceManifest(argv: string[]): number`
  - 程序化入口：`export function createEvidenceManifest(options)`、`export function verifyEvidenceManifest(options)`
- 清单 JSON 契约（确定性，无壁钟时间、无宿主机绝对路径）：
  `{ schemaVersion: 1, kind: "project-flow-evidence-manifest", excludes: string[], selfExcluded: string | null, fileCount: number, totalBytes: number, entries: [{ path, bytes, sha256 }], entriesSha256: string }`
- 退出码：
  - `0`：`create` 成功落盘 / `verify` 0 findings；
  - `1`：`verify` 检出至少一项偏差（`MANIFEST_DIGEST_MISMATCH` / `MISSING_FILE` / `EXTRA_FILE` / `SIZE_MISMATCH` / `SHA256_MISMATCH` / `SYMLINK_NOT_ALLOWED` / `NON_REGULAR_FILE`）；
  - `2`：用法/flag 错、非法 `--exclude` 模式、缺失/不可读目录或文件、`create` 遇符号链接/非普通文件、无 `--force` 遇已有 `--out`、坏 JSON 或畸形 manifest schema（无 stack trace；`--json` 时 stderr 为空）。

## Work items

### C1. 冻结导出合同、纯核心分层与参数/帮助契约

新增 `src/core/evidence-manifest.ts`（纯函数无 IO）与 `src/commands/evidence-manifest.ts`，导出 `EVIDENCE_MANIFEST_USAGE`、`runEvidenceManifest`、`createEvidenceManifest`、`verifyEvidenceManifest`；参数/帮助/exit 2 无 stack 合规，不改 `src/cli.ts`、`src/commands/evidence.ts`、`src/core/evidence.ts`。

- Evidence: `docs/engineering/evidence/PF-CLI-AUTO-MANIFEST-01/C1-contract-and-cli.md`

### C2. 确定性清单生成、显式排除、原子写与符号链接 fail-closed

`create` 使用 `lstatSync` 递归扫描并按 codepoint 升序输出 POSIX 相对路径、`bytes`、`sha256`、`entriesSha256`；显式 `--exclude` 与 `selfExcluded` 自排除，不静默忽略点文件；遇符号链接/非普通文件 exit 2 不落盘；`writeFileAtomic` 写盘且无 `--force` 拒覆盖（exit 2）。

- Evidence: `docs/engineering/evidence/PF-CLI-AUTO-MANIFEST-01/C2-create-determinism-and-excludes.md`

### C3. 只读清单重验（verify）与完整异常检出

`verify` 严格只读，校 schema 与 `entriesSha256`，重扫 `--root` 检出缺失、多余、字节数不符、哈希不符、符号链接与非普通文件；前后目录快照证明零写入副作用。

- Evidence: `docs/engineering/evidence/PF-CLI-AUTO-MANIFEST-01/C3-verify-and-readonly.md`

### C4. 离线测试、先红后绿、定向回归与独占全量门禁（OP-008）

新增 `tests/evidence-manifest.test.ts`（>=20 个独立 test），真实记录首红→后绿、定向回归、`typecheck`、`docs:check` 与 `OP-008` 独占 `npm run check`（exit 0 + 进程采样）。

- Evidence: `docs/engineering/evidence/PF-CLI-AUTO-MANIFEST-01/C4-tests-and-full-check.md`

### C5. 窄写集、机械自检、十节回执与本地交付提交

核对相对 `${PF_SETUP_OID:?}` 仅 5 类允许路径，机械自检全绿，十节回执齐全仅标 `READY_FOR_REVIEW`，独立分支本地提交。

- Evidence: `docs/engineering/evidence/PF-CLI-AUTO-MANIFEST-01/C5-scope-and-delivery.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 纯核心 + 命令模块导出冻结符号，支持 `create`/`verify`/`--help`，参数错 exit 2 无 stack，`--json` stderr 空，不改 `src/cli.ts`/`evidence.ts` | docs/engineering/evidence/PF-CLI-AUTO-MANIFEST-01/C1-contract-and-cli.md |
| C2 | `create` 确定性（两次逐字节一致）、显式排除 + 自排除、不静默跳过点文件、符号链接 exit 2 不写文件、原子写无 `--force` exit 2 原文件不变 | docs/engineering/evidence/PF-CLI-AUTO-MANIFEST-01/C2-create-determinism-and-excludes.md |
| C3 | `verify` 严格只读，检出 `MANIFEST_DIGEST_MISMATCH`/`MISSING_FILE`/`EXTRA_FILE`/`SIZE_MISMATCH`/`SHA256_MISMATCH`/`SYMLINK_NOT_ALLOWED`/`NON_REGULAR_FILE`，0/1/2 退出码严格 | docs/engineering/evidence/PF-CLI-AUTO-MANIFEST-01/C3-verify-and-readonly.md |
| C4 | `tests/evidence-manifest.test.ts` >=20 test 覆盖全部正反例，真实先红后绿，定向回归 + `typecheck` + `docs:check` + OP-008 独占 `npm run check` 全 exit 0 | docs/engineering/evidence/PF-CLI-AUTO-MANIFEST-01/C4-tests-and-full-check.md |
| C5 | 写集严格限于 allowed_paths，机械自检全绿，十节回执齐全仅标 `READY_FOR_REVIEW`，独立分支本地提交不碰 main/gate/push | docs/engineering/evidence/PF-CLI-AUTO-MANIFEST-01/C5-scope-and-delivery.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 仅写 allowed_paths 五类路径；不改 `src/cli.ts`、`src/commands/evidence.ts`、`src/core/evidence.ts`、`src/core/atomic.ts`、`src/core/glob.ts` 或其它 Wave 1 包。
- Transactions and side effects: `create` 仅原子写 `--out`（无 `--force` 不覆盖，失败不留残片）；`verify` 严格只读。
- Idempotency and concurrency: 同目录多次 `create` 字节完全相同；`npm run check` 按 OP-008 独占执行。
- Rejection paths: 缺 lead 绑定 `PF_SETUP_OID` 或工作树非 clean 立即停报 BLOCKED；遇合同歧义停报 lead。
- Red lines: 不静默忽略文件、不跟随符号链接、不写壁钟时间/宿主机路径、不留临时锁残片、不自称 `ACCEPTED`。

## Experience

### Search record

2026-12-23 在项目 cwd 只读执行 `lesson suggest --include-kit`（role=builder，分别查 path=src/commands + tag=兼容、path=src/core + tag=测试、tag=证据；均 exit 0）：operator.state=ok（entries=12），project 命中 L-001，kit.state=unavailable（06-通用经验 目录不存在，未检索，不称无匹配）。选入 OP-009、OP-008、OP-002；拒绝 OP-003、OP-012、L-001。

### OP-009 (hit: operator; tag 测试)

- Rule: 临时锁文件必须在写 manifest 之后、读取最终快照/自验之前删除（finally 保留兜底），并用真实封存到 verify 的回归测试固定该顺序。
- Why: `evidence manifest create` 将清单写进 `--root` 目录内部时，必须确保原子写临时文件已彻底 rename/清理，且扫描不包含临时文件或被自排除清单文件污染，并用 `create->verify` 回归测试锁死。
- Evidence: operator ledger OP-009；2026-12-23 `lesson suggest --include-kit --role=builder --path=src/core --tag=测试 --limit=5 --json`

### OP-008 (hit: operator; tag 测试)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: Wave 1 四包并行开发，跑最终 `npm run check` 必须先采样确认本机独占。
- Evidence: operator ledger OP-008；2026-12-23 `lesson suggest --include-kit --role=builder --path=src/core --tag=测试 --limit=5 --json`

### OP-002 (hit: operator; tag 兼容)

- Rule: 新增非阻断 warning 前先枚举 stderr 消费者（透传层、“无警告”夹具、空 stderr 断言），给夹具补“显式无”内容再落实现；不要把“不改退出码”当成“无兼容成本”。
- Why: 确保 manifest create/verify 在 `--json` 模式下 stderr 严格为空，且不影响既有 `evidence add/list/verify` 测试夹具。
- Evidence: operator ledger OP-002；2026-12-23 `lesson suggest --include-kit --role=builder --path=src/commands --tag=兼容 --limit=5 --json`

### Rejected

- OP-003: linked worktree hooks 安装路径经验；本任务不操作 git hooks。
- OP-012: 预算 reserve/begin 生命周期；本任务不涉及预算。
- L-001: 本任务为全新通用目录 manifest 能力（不替换既有 evidence `index.json`），已通过 `create→verify` 往返测试锁定一致性。

## Document impact

- Note: 本包仅新增 evidence manifest 纯核心、命令模块、离线测试与本任务证据/回执；顶层 CLI help 注册由 Wave 2 的 `PF-CLI-AUTO-WIRING-01` 同步，不修改 README、`docs/DESIGN.md`、`AGENTS.md` 或 `skills`。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 严禁修改 allowed_paths 以外任何路径（尤其禁止改 `src/cli.ts`、`src/commands/evidence.ts` 与其他 Wave 1 并行包文件）。
- [ ] 严禁静默忽略未声明文件（含隐藏文件）、严禁跟随符号链接读取目录外内容、严禁向 manifest 写入壁钟时间或宿主机绝对路径。
- [ ] 严禁在无 `--force` 时覆盖已有 `--out`，严禁在 `create` 失败后残留临时文件或半成品，严禁 `verify` 产生任何写盘副作用。
- [ ] 严禁调用真实模型/网络/宿主或新增依赖，仅交付 `READY_FOR_REVIEW` 本地提交，不改 `main`/不自称 `ACCEPTED`/不跑 `gate`/`push`。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: 一句话结果, 变更文件, 逐条判据结论, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现
- Word limit: 3000

## Verification plan

- Static checks: `npm run typecheck`、`npm run docs:check`、`task validate`、`receipt-helper check`、`check-return --base=${PF_SETUP_OID:?}`、`git diff --check ${PF_SETUP_OID:?}`。
- Unit/integration: 先红（实现前 `node --test tests/evidence-manifest.test.ts` exit 1）→ 后绿（exit 0，>=20 tests）；再跑定向 5 文件回归与 OP-008 独占 `npm run check`（exit 0）。
- Negative cases: 非法 `--exclude` 模式、无 `--force` 覆盖、`create` 遇符号链接、畸形清单/缺失目录 → exit 2 无 stack；缺失文件、多余文件、改字节数、同长度篡改、篡改 `entriesSha256`、`verify` 遇符号链接 → exit 1；`verify` 前后零写盘。
- Unverified: 顶层 `flow evidence manifest` 子进程路由（归 Wave 2 与整批审计验证）；跨平台路径大小写/权限差异与超大目录性能未验证。

## 派单预算

- Effective minutes: 90
- Extension minutes: 45
- Source: package
- Confidence: high
- Basis: 新增纯核心 `evidence-manifest`、基于 `writeFileAtomic` 与 `glob` 的 `create`/`verify` 命令模块及 >=20 个离线测试，覆盖确定性、显式排除、自排除、符号链接 fail-closed 与防篡改；全离线无真实模型。
- Primary: role/profile default
- Fallback identities: none
- Agent / model / effort: unknown / unknown / null
- Calls / tokens: unknown / unknown
- requireCommit: true
- checkReturn: true
- delivery.base: HEAD

## 需要决定

- needs: lead
- blocking: true
- question: 是否签收 `PF-CLI-AUTO-MANIFEST-01` 并与其余 3 个 Wave 1 并行包在同一 setup 提交 S 上并行派工？
- options: A（签收并冻结 setup S 后并行派发 Wave 1 四包）/ B（调整清单 schema 或排除口径）
- recommendation: A：通用目录 `bytes+sha256` 清单与重验替代临时脚本，写集与其他并行包完全独立。
- consequence: 签收只授权离线并行实现，不等于已验收或放行合入 `main`；须经 Wave 2 接线与 Wave 3 整批统一审计后由 lead 裁决。

待你决定（0 项）

## 起草来源与 Waiver 边界声明

- 本任务包与本任务书由 `agy neon xhigh` 实际起草，**不是 Astra 起草**。依据负责人 2026-12-23 会话明确指示（『之后planner 没有astra了，用agy的neon xhigh做planner吧』），`authoring.waiver` 记录 `approval_ref`、`reason` 与 `substitute: "agy neon xhigh"`（与 `authoring.seat` 逐字一致）。
- **当前能力边界（PF-AUTHOR-01A）**：现行 `validateAuthoring` 仅校验声明形状与包内绑定，不读取外部导出原件、不证明外部身份；本对任务包与任务书的 `content_sha256` 为 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 联合摘要，已通过 E1-A 准入一致性核验；`PF-AUTHOR-01B` 生产来源自动强制仍未实现。

## 逐条判据执行路线（C1–C5）与冻结长输入记录

### C1 执行路线（冻结导出合同与参数/帮助契约）

- 判据：C1
- 执行角色：builder（可写，仅 `src/core/evidence-manifest.ts` 与 `src/commands/evidence-manifest.ts`）
- 工具：文件编辑、`node`、`npm run typecheck`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`docs/engineering/plans/next-phase-20261223/CLI-CONTRACT.md` §1、§2、§3.3
- 精确命令或发现方法：编写模块后运行 `node --input-type=module -e "import { runEvidenceManifest } from './src/commands/evidence-manifest.ts'; process.exitCode = runEvidenceManifest(['--help']);"` 与缺 `--root` 的 `--json` 负例
- 预期退出码：`--help` exit 0；参数错 exit 2
- 关键输出：`EVIDENCE_MANIFEST_USAGE` 含 `create` / `verify`；错误信封无 stack 且 stderr 为空
- 证据路径：`docs/engineering/evidence/PF-CLI-AUTO-MANIFEST-01/C1-contract-and-cli.md`
- 失败时如何记/停：导出签名不符或需改 `src/cli.ts`/`evidence.ts` 立即停报 lead

### C2 执行路线（create 确定性、显式排除、原子写与符号链接拒绝）

- 判据：C2
- 执行角色：builder
- 工具：`node --test`、临时目录
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`src/core/atomic.ts`、`src/core/glob.ts`
- 精确命令或发现方法：在 `tests/evidence-manifest.test.ts` 验证两次 `create` 字节完全相同、`--out` 在 `--root` 内外 `selfExcluded` 行为、合法/非法 `--exclude`、点文件保留、符号链接 exit 2 不落盘、无 `--force` 拒覆盖；跑 `node --test tests/evidence-manifest.test.ts`
- 预期退出码：测试 exit 0
- 关键输出：两次输出 `Buffer.equals === true`，覆盖冲突 exit 2 且原文件未变
- 证据路径：`docs/engineering/evidence/PF-CLI-AUTO-MANIFEST-01/C2-create-determinism-and-excludes.md`
- 失败时如何记/停：发现临时文件残留或静默忽略文件立即修复重测

### C3 执行路线（verify 只读重验与全部异常检出）

- 判据：C3
- 执行角色：builder
- 工具：`node --test`、临时目录
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`create` 生成的清单及其篡改/缺增/符号链接变异夹具
- 精确命令或发现方法：在 `tests/evidence-manifest.test.ts` 逐项断言 `MISSING_FILE`/`EXTRA_FILE`/`SIZE_MISMATCH`/`SHA256_MISMATCH`/`MANIFEST_DIGEST_MISMATCH`/`SYMLINK_NOT_ALLOWED`（exit 1）、坏 schema（exit 2）以及前后目录快照 0 diff
- 预期退出码：测试 exit 0
- 关键输出：每种变异准确命中对应 code，正常目录 exit 0
- 证据路径：`docs/engineering/evidence/PF-CLI-AUTO-MANIFEST-01/C3-verify-and-readonly.md`
- 失败时如何记/停：发现漏检多余文件或任何写入副作用立即修复

### C4 执行路线（先红后绿、定向回归与独占全量 check）

- 判据：C4
- 执行角色：builder
- 工具：`node --test`、`npm`、`ps`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`tests/evidence-manifest.test.ts` 与既有 4 个回归测试
- 精确命令或发现方法：先跑首红（exit 1）→ 实现后转绿（exit 0，>=20 tests）；跑 `node --test tests/evidence-manifest.test.ts tests/evidence.test.ts tests/glob.test.ts tests/cli.test.ts tests/json-contract.test.ts`、`npm run typecheck`、`npm run docs:check`；按 OP-008 先 `ps` 确认 0 并发后独占跑 `npm run check`
- 预期退出码：首红 exit 1；其余全部 exit 0
- 关键输出：测试总数、通过数、0 fail、duration 与进程采样日志
- 证据路径：`docs/engineering/evidence/PF-CLI-AUTO-MANIFEST-01/C4-tests-and-full-check.md`
- 失败时如何记/停：遇并发等待独占重跑；遇真实回归停修

### C5 执行路线（写集核对、机械自检与本地提交）

- 判据：C5
- 执行角色：builder
- 工具：`git`、`node src/cli.ts`、`node src/tools/receipt-helper.ts`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：lead 绑定的 `${PF_SETUP_OID:?}` 与本任务十节回执
- 精确命令或发现方法：`git diff --check ${PF_SETUP_OID:?}`、`git -c core.quotePath=false diff --name-status --no-renames ${PF_SETUP_OID:?}`、`task validate`、`receipt-helper check`、`check-return --base=${PF_SETUP_OID:?}`；通过后独立分支本地 commit
- 预期退出码：全部 exit 0
- 关键输出：仅 allowed_paths，0 error，回执 `READY_FOR_REVIEW` 与提交 OID
- 证据路径：`docs/engineering/evidence/PF-CLI-AUTO-MANIFEST-01/C5-scope-and-delivery.md`
- 失败时如何记/停：有越界路径或机械自检失败立即修正

### 冻结长输入记录

无（共享合同为仓库规划文件 `docs/engineering/plans/next-phase-20261223/CLI-CONTRACT.md`，在 setup S 中冻结；无额外外部长脚本）。

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-CLI-AUTO-MANIFEST-01.md
- Hand off: commit locally on the delivery branch (`requireCommit=true`), do not merge to main, do not run gate or push; status must be `READY_FOR_REVIEW`
- Check return: run and require a passing `check-return` against the lead-frozen setup baseline `${PF_SETUP_OID:?}`
- Report back: delivery commit OID, changed files, commands and exit codes, unverified items, deviations
