---
title: "PF-RUN-EVIDENCE-01 · 一次写入的隔离运行原始证据包与范围核验"
doc_type: task
status: PREPARED_AWAITING_LEAD
preparation_status: prepared
author: Astra
role: builder
owner: builder
reviewer: lead
risk: L2
review_level: L2
read_only: false
plan_version: 1
last_verified: 2026-12-22
verified_against: 128c63bcb475ac3f60a39f9a5426a53a6c8bfaa4
authoring:
  seat: Astra
  output_ref: astra-01/PF-RUN-EVIDENCE-01/v1
  content_sha256: 797354fbbcfd91c081a4a25e64549a703e625b11ccbf6ecf922f1eef25836bfa
---

# PF-RUN-EVIDENCE-01 · 一次写入的隔离运行原始证据包与范围核验

> 状态：Astra 第二批预备草案；**未审签、未派工、未落 tracked**，不得据此开工。lead 复核后另行 setup 并签发。作者不实施、不审计自己的包。

## 1. 定位、基线与边界

- 作者观察 H：`128c63bcb475ac3f60a39f9a5426a53a6c8bfaa4`（tree `96cdc056b565c9fa64d6a49949adb0f1d5eb4432`，main）；真实施工基线以 lead 派工冻结的完整 S（PF_SETUP_OID）为准，`delivery.base: HEAD` 由执行入口派工时解析。
- 现状：`src/commands/run.ts` 是现有 runner 调用/attempt/usage/timeout 的入口之一，`src/core/run-usage.ts` 的 RunUsage 各 token 字段允许 null，`src/core/evidence.ts`/`src/commands/evidence.ts` 已有另一套人工证据索引。本包不改它们，新增独立 `run-evidence`；不得把注册或引用 evidence index 当成本包的写入或覆盖授权。
- 本包不是安全沙箱：无 OS 强制隔离时只能声称观察到的文件/进程证据为 observation-only，不能声称安全证明或供应商强制限额。

## 2. 必须实现的行为（给 builder）

1. 新增 `src/core/run-evidence.ts`（核心）与 `src/tools/run-evidence.ts`（独立 CLI）。请求的最小标签参数按 C1；不得接 runner。
2. 两阶段：`begin` 先独占占用 root+label，校验 task/workspace/baseline/session 并写不可覆盖 claim（含 invocationId）；`seal` 接收 capture 目录，写入原始文件和 manifest（最后一次写完成）；`verify` 只读重验。重复 begin/seal 必须失败且不改旧字节。
3. capture 目录至少有固定 role 的七类原件：`request`、`stdout`、`stderr`、`final`、`budget-before`、`budget-after`、`session-trace`。用 `capture.json` 给出这些 role 到相对文件的映射（缺失写 null+reason）、exitCode、completion、output、usage（明确/未知）、tempWrites、tempAllowlist、toolPermissions、isolation（observation-only）。具体字段名可在实现说明中定，但 C1–C4 语义必须可验。
4. manifest 按 C2 给 byteLength/sha256 和 id/session 信息；禁止用 claim 的摘要替代原件哈希验证。verify 逐字节复算并检测 missing/extra/alter/path-traversal。不要对原始字节规范化（CRLF/尾换行保留）。
5. 用 git 实际读取 workspace 的 baseline 祖先、干净、真实 diff（含新文件、删除、未跟踪，--no-renames）；用当前 `matchPathDeclaration/matchesAny` 检查 task 的 allowed/forbidden，禁止另写一套模式匹配。capture 的 temp/toolPermissions 是声明或观察，不是 OS 证明。
6. classification 必须从验证结果与原始字段推导：完整且 exit0+complete+output完整+usage有读数+无范围违规 → success；证据完整但失败或违规 → failure；缺必需证据/字段/unknown/清单坏 → unknown。不得读 capture 里自报 success。分析为派生件，不能回写原件。
7. 证据记先红/后绿、真实命令、退出码、tests/pass/fail/skip/todo；未验证写明。

## 3. 写集与禁止范围

- allowed_paths（只有这些可写）：`src/core/run-evidence.ts`、`src/tools/run-evidence.ts`、`tests/run-evidence.test.ts`、`docs/engineering/evidence/PF-RUN-EVIDENCE-01/**`、`docs/engineering/tasks/交付-PF-RUN-EVIDENCE-01.md`。
- 其余全部只读；特别禁止改 `src/cli.ts`、`src/commands/**`（含 run.ts/evidence.ts）、`src/core/run-usage.ts`、`src/core/task-package.ts`、`src/core/glob.ts`、现有台账/规则/任务包/书/证据/文档/配置。

## 4. 判据（C1–C6，与 task JSON 同文）

- **C1** 标签一次性与原始写一次。新增 `src/core/run-evidence.ts` 与 `src/tools/run-evidence.ts`，至少提供独立 CLI：`begin --root=<dir> --label=<id> --workspace=<clean-copy> --task=<task.json> --baseline=<oid> --session=<id> [--json]`、`seal --pack=<root>/<label> --capture=<dir> [--json]`、`verify --pack=<dir> [--json]`。begin 必须在启动任何 invocation 前以独占创建占用 root+label（第二次或将路径复用作 label 必须失败且不破坏原 claim）；并发 begin 只能一个成功。claim 绑定唯一 invocationId、sessionId、workspace 绝对路径、baseline 与 task sha256。seal 对同一 claim 至多成功一次：封存后再次 seal 或任何重写尝试必须拒绝且原字节不变；无 claim、无 manifest 的残包或 label 路径逃逸不得当成功。证据 `docs/engineering/evidence/PF-RUN-EVIDENCE-01/C1.md`。

- **C2** 完整原始证据与可重验清单。封存后的 manifest 必须逐项列出（至少）request、stdout、stderr、final、budget-before、budget-after、session-trace 这七种原始角色的相对路径、byteLength、sha256；缺失角色可显式 missing 并带原因，不得静默略过。保存的是原始字节（不做换行/编码归一化；无效 UTF-8 也按字节复制），并带 label、invocationId、sessionId、exitCode、completion 与 manifest 摘要。verify 必须从磁盘原件重算全部长度、sha256 和文件集合，缺失、多出未列文件、改一字节、路径逃逸或 manifest 与原件不一致都 exit 非 0；不能信任 manifest 自报 hash/状态而不复算。分析输出是派生件（标明 derived 及其 manifest sha256），不得写回或成为原始件。测试对 stdout 改一字节、增删文件、删 manifest、改 manifest 哈希、换行/编码字节差异逐一验拒。证据 `docs/engineering/evidence/PF-RUN-EVIDENCE-01/C2.md`。

- **C3** 真实 diff、写范围与隔离诚实。begin 必须用 git 只读事实核对 workspace 是独立 checkout（realpath 与 task.repo.path 不同）、HEAD==baseline 且 status 干净；seal/verify 用实际 git diff（含 committed/staged/untracked，--no-renames）计算变更路径，并用当前 `src/core/glob.ts` 的路径匹配语义对照 task 的 allowed_paths/forbidden_paths（forbidden 优先），不符必须显式列出出界路径，不能采信“本次只改了…”自报。capture 元数据必须分开给出 tempWrites、tempAllowlist、toolPermissions：任何 tempWrites 不在 allowlist 记为违规，缺失/未知写 unknown/unverified；工具权限声明不能冒充 OS 证明。没有 OS 强制证据只能标 `observation-only`（enforced:false），不得写安全证明。测试覆盖 allowed 内通过、allowed 外新增/修改/删除、forbidden 命中、temp 未列、toolPermissions 缺失与未知。证据 `docs/engineering/evidence/PF-RUN-EVIDENCE-01/C3.md`。

- **C4** 状态分类与派生分析。seal/verify 的 `classification` 只能是 `success|failure|unknown` 且从原件重算，不读取 capture 自报的 claimedSuccess。只有 manifest 与必需原件完整且哈希通过、exitCode 为零、completion 等于 complete、输出完整、usage/关键指标有明确读数且无范围违规才是 success；非零退出、明确 incomplete 或写范围违规但证据完整是 failure；缺必需角色、缺/非法 exitCode/completion/usage、清单不一致或证据不足一律 unknown，绝不从缺失数据推成功（缺 usage 不得当 0）。summary 至少含 classification、verification、scope、isolation（observation-only）、reasons、manifestSha256；`verify` 不改原件，若用 `--out` 产出分析则标 derived、引用 manifestSha256 且不得覆盖原包。success 只说明这次被观察运行的成功，不是 task acceptance。证据 `docs/engineering/evidence/PF-RUN-EVIDENCE-01/C4.md`。

- **C5** 离线 fake harness 测试与全量自检。新增 `tests/run-evidence.test.ts`（node:test/assert、临时目录，不依赖网络/真实模型/凭据/当前时间）；用临时 git 仓库/干净副本与假本地 harness 覆盖 begin→seal→verify 全流程、label 重复与并发、缺/多/篡改/字节保留、路径范围（含删除/新增/forbidden）、temp/toolPermissions 的已知/未知、success/failure/unknown 分类边界、失败也保留不可覆盖、分析不改原件、退出码和 --out 覆盖保护；至少 20 个测试。cwd 仓库根：`node --test tests/run-evidence.test.ts` exit 0，`npm run typecheck`、`npm run docs:check`、`npm run check` exit 0。若沙箱限制全量，原样记退出/错误为未验证，交 lead；不得绕过。证据 `docs/engineering/evidence/PF-RUN-EVIDENCE-01/C5.md`。

- **C6** 范围、交付门与只读输入。相对 lead 派工中冻结的 setup S，`git -c core.quotePath=false diff --name-status --no-renames S` 与 `git diff --check S` 只显示 allowed_paths 内的普通文件：新增 `src/core/run-evidence.ts`、`src/tools/run-evidence.ts`、`tests/run-evidence.test.ts`、本任务证据与回执；不得修改 `src/cli.ts`、`src/commands/**`、`src/core/run-usage.ts`、`src/core/task-package.ts`、`src/core/glob.ts`、既有测试/规则/任务包/任务书/证据/文档/配置，无新依赖、无符号链接。`node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-EVIDENCE-01.task.json --json` exit 0。按 delivery 合同形成本地受测提交 D 和十节完整回执；不 push、不 gate；若派工未给本地提交授权、前置依赖未验收或基线不一致就停报 lead。证据 `docs/engineering/evidence/PF-RUN-EVIDENCE-01/C6.md`。

## 5. 必须读取的来源（`required_reading`）

- `AGENTS.md` — 角色、路径、交付与硬线
- `skills/project-flow/SKILL.md` — PF 流程与交接
- `skills/project-flow-builder/SKILL.md` — builder 操作与回执
- `docs/engineering/tasks/任务书-PF-RUN-EVIDENCE-01.md` — 本任务书（派工冻结版）
- `src/commands/run.ts` — 现有 runner 的真实调用/usage/timeout/台账边界（只读，不改）
- `src/core/run-usage.ts` — RunUsage 的 nullable 字段与未知语义（只读）
- `src/core/run-log.ts` — 现有运行台账字段与只读边界（只读）
- `src/commands/evidence.ts` — 已有 evidence add/verify 的索引先例（只读，不复用其状态）
- `src/core/evidence.ts` — 已有证据索引纯函数（只读）
- `src/core/task-package.ts` — allowed_paths/forbidden_paths 与任务身份类型
- `src/core/glob.ts` — matchPathDeclaration/matchesAny 语义，必须复用不得另写
- `docs/DESIGN.md` — 现有命令、输出契约和边界（以现行源码为准）

## 6. 停止点与红线

- 标签已被占用、原件缺失/被覆写、manifest 与原件不一致、路径逃逸、无法证明实际 diff、基线/任务/写集不符 → 停或 failure/unknown；不得自动修账、删除旧证据或重试覆盖。
- 需要 OS 隔离/真实沙箱/真实模型才能验证的内容不在本包；无证据不得声称 enforced。
- 依赖未验收、基线/权限/写集冲突、缺本地提交授权 → 停报 lead。
- 不得把缺失证据、claimedSuccess、假 harness 成功或分析结果写成 task acceptance。

## 7. 经验、文档影响与交付

2026-12-22 在本仓 cwd 实际运行只读三源检索：`node src/cli.ts lesson suggest --include-kit --role=builder --tag=写入 --limit=8 --json` 命中 OP-001、OP-007；`--tag=证据 --limit=8 --json` 命中 OP-006；`--tag=纯函数 --limit=8 --json` 命中 OP-001、L-001、L-002；`--tag=测试 --limit=8 --json` 命中 OP-003、L-001；另逐标签查 `隔离` 无命中。operator=ok（7 条），project 返回 L-001/L-002，kit=unavailable（通用经验目录不存在，未检索，不能写“无匹配”）。注入 OP-001、L-001、L-002，其余 rejected。未改账本/kit，added=[]。

- 采纳 OP-001（operator; tag 写入）：证据包是跨次运行持久化的共享状态：采用显式路径限制、verify 纯读不改、原字节域与写边界分离；不以未声明路径可写为默认。
- 采纳 L-001（project; tag 纯函数）：seal/verify 的核心分类和 CLI 必须同源；用同一输入比较纯函数与 CLI 的同意/拒绝和 scope 结果。
- 采纳 L-002（project; tag 纯函数）：缺 usage/完成标记/范围信息必须是 unknown 而非 success；集中分类函数、正反测试一起锁。

- OP-007：dev-server HMR 忽略策略与证据包无关。
- OP-006：doc_impact 核对由现有 check-return 管；本包仅有 note，不改该机制。
- OP-003：不安装 git hook、不涉及 worktree hook 路径。

- `added: []`；不改 operator/project 账本、docs/kit 或历史证据。
- doc_impact：本包只新增内部 run evidence 核心、独立 CLI、测试、证据与回执；不改 docs/DESIGN.md、AGENTS.md、skills 或既有文档，帮助/四入口接线留给后续任务，所以无必须更新的既有文档。
- 回执：`docs/engineering/tasks/交付-PF-RUN-EVIDENCE-01.md`，十节（顺序同 task JSON output_schema.sections），逐条给命令/退出码/关键输出/证据路径；未验证逐项写明。
- delivery：requireCommit=true，checkReturn=true，base=HEAD（入口解析为固定 S；手工 check-return 用完整 S）；只做本地提交、不 push、不 gate。
- estimate：135 分钟 primary + 75 分钟 extension，confidence=medium；calls=null、tokens=null。只是起草估算，不是调用/花费授权。

## 8. 自检命令（cwd=仓库根）

- `node --test tests/run-evidence.test.ts`
- `npm run typecheck`
- `npm run docs:check`
- `npm run check`
- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-EVIDENCE-01.task.json --json`
- `git diff --check "${PF_SETUP_OID:?}"`
- `git -c core.quotePath=false diff --name-status --no-renames "${PF_SETUP_OID:?}"`
- `git status --short`
