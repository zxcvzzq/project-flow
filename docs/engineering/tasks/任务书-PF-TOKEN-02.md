---
title: "PF-TOKEN-02 · 从执行合同确定性生成无损角色视图"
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
  output_ref: astra-01/PF-TOKEN-02/v1
  content_sha256: b54ea601a9e188316cc3219a3b5bf341ed1c5b1d78143821d6fec5b0818934ec
---

# PF-TOKEN-02 · 从执行合同确定性生成无损角色视图

> 状态：Astra 第二批预备草案；**未审签、未派工、未落 tracked**，不得据此开工。lead 复核后另行 setup 并签发。本文件按 lead 派工先写 `.scratch/next-phase-20261222/astra/wave-02/`；作者不实施、不审计自己的包。

## 1. 定位、基线与依赖

- 作者观察 H：`128c63bcb475ac3f60a39f9a5426a53a6c8bfaa4`（tree `96cdc056b565c9fa64d6a49949adb0f1d5eb4432`，main）。H 只是观察事实，真实施工基线以 lead 冻结 setup 的完整 S（PF_SETUP_OID）为准；`delivery.base: HEAD` 只由执行入口派工时解析。
- 本包以 `PF-STAGE-AUD-02` 已接受、三包首批验收后已合入的主线 `128c63bcb475ac3f60a39f9a5426a53a6c8bfaa4` 为作者观察基线；`PF-EXEC-BRIEF-01` 的实现/接口（合并源交付头 `db8466a02b59d7fe80b857d6cbc60bda63cb289a`）现已由验收记录 ACCEPTED 并合入该基线（见 docs/engineering/review/审查-PF-FIRSTWAVE-01-2026-12-22.md）。仍需按派工实际 setup 的 `src/core/exec-contract.ts`/测试为准；不存在或形状不符就停报 lead。
- 唯一事实来源是 `PF-EXEC-BRIEF-01` 编译出的 `project-flow-exec-contract`（完整 JSON 文本含 `task`、`criteria`、路径、经验、`stopping_rules`、`receipt_obligations`、`sources`、`authoring`、`runtime`）。不把任务书、lead 摘要、对话或旧 planning-only 摘要替代该合同。
- 本包全部离线：不调用真实模型、无网络/密钥/新依赖，无新的费用授权。`estimate` 仅是人工时间估算。

## 2. 必须实现的行为（给 builder）

1. 新增 `src/core/role-view.ts` 纯核心与 `src/tools/role-view.ts` 独立 CLI；不得修改 `exec-contract` 或任何现有入口。
2. `compileRoleView(contractRaw, role)` 先按当前合同 shape 验完整性（含 sources.integrity：`digest_function` 必须是 `canonicalAuthoringTaskBookDigest`，`joint_digest === declared_digest === authoring.content_sha256`，两个 planning-only 布尔必须为 false），再返回不可变的完整合同 `contract` 及 `contractSha256`、`contractByteLength`、角色 `role`、明确非权威的 `roleGuidance`。不得把视图当作新的合同、认证、授权或预算；输出需明示上游合同真伪仍由上游验证。
3. 四种角色完整支持；合同内容对四者严格相同，只允许 `role`/非权威 guidance/展示顺序不同。guidance 的 writer/read-only 表达要符合角色事实，不得加入合同没有的权限或放宽条件。只可以展示去重；**任何**去重都不得从 view 删除原值，需保留可回指原合同位置的依据。
4. `checkRoleView` 从原合同与 role 重新生成并逐字节比较，不以 view 自报 hash 自证；差异给稳定 finding。
5. CLI 的 compile/check 参数、退出码、原子写和无 `--force` 防覆盖按 C4；一次失败不得留下半成品。不写时钟、cwd、uid、随机值进 view。
6. 先在证据中记录先红/后绿（真实测试输出）、实际测试计数和命令；不要以“测试会过”代替实跑。

## 3. 写集与禁止范围

- allowed_paths（只有这些可写）：`src/core/role-view.ts`、`src/tools/role-view.ts`、`tests/role-view.test.ts`、`docs/engineering/evidence/PF-TOKEN-02/**`、`docs/engineering/tasks/交付-PF-TOKEN-02.md`。
- 其余全部只读；特别禁止改 `src/cli.ts`、`src/commands/**`、`src/core/exec-contract.ts`、既有测试/规则/任务包/任务书/证据/文档/配置。不外扩写集。
- 若需要改 view 以外的名称/数据形状与当前合同不同，先停报 lead；不得修改上游合同或任务包来适配。

## 4. 判据（C1–C6，与 task JSON 同文）

- **C1** 纯核心与无损合同视图。新增 `src/core/role-view.ts`，导出纯函数 `compileRoleView(contractRaw, role)` 与 `checkRoleView(contractRaw, role, viewRaw)`。输入是 PF-EXEC-BRIEF-01 已验收的 `project-flow-exec-contract` 原始文本（`schemaVersion:1`、`contractKind:'project-flow-exec-contract'`）和 `builder|auditor|reviewer|ops` 之一。成功 view 必须是 JSON 对象，含 `schemaVersion:1`、`kind:'project-flow-role-view'`、`role`、`contractSha256`（`sha256(contractRaw 原 UTF-8 字节)`）、`contractByteLength`、`contract`、非空且声明为“非权威、不得覆盖合同”的 `roleGuidance`；`contract` 与解析后的源合同逐值 `deepEqual`，完整保留全部顶层/嵌套字段（含 objective、全部 criteria 对象、allowed/forbidden、non_goals、red_lines、experience、stopping_rules、receipt_obligations、output_schema、delivery、authoring、runtime、sources 的 task/book/integrity 哈希等），不得只留摘要。至少用分别覆盖 objective、一条判据、allowed、forbidden、experience、一条 stopping rule、一条回执义务、`sources.integrity` 的哨兵值做比对，证明一条不丢不改。证据 `docs/engineering/evidence/PF-TOKEN-02/C1.md`。

- **C2** 角色差异只在叠层。四种角色均可从同一 contract 成功编译；四个 view 的 `contract` JSON 值、`contractSha256`、`contractByteLength` 必须完全一致。只有 `role`、非权威的 `roleGuidance` 或展示顺序可不同：每种角色的 guidance 非空，并准确说明该角色能否写（builder/ops 按合同写，auditor/reviewer 只读）以及“不得用视图改变合同、权限或证据要求”。`checkRoleView` 必须从源合同与 role 重新编译并进行整份逐字节比较，任一合同字段被删改、增加条件、role 不符、guidance 被改或 source hash 伪造都返回 `ok:false` 并给出稳定 `ROLE_VIEW_DRIFT`（至少一种明确码），不得信任 view 自报 hash。测试对四角色逐一比较合同值，并分别篡改上述字段确认拒绝。证据 `docs/engineering/evidence/PF-TOKEN-02/C2.md`。

- **C3** 来源完整性与旧摘要拒绝。compile/check 只接受 `contractKind='project-flow-exec-contract'`、`schemaVersion:1` 且必填形状完整、无未展开 `{{...}}` 占位的合同；坏 JSON、缺字段、未知 role、空输入须失败且不产生 out。必须核对 `sources.integrity.digest_function==='canonicalAuthoringTaskBookDigest'`、`joint_digest===declared_digest===authoring.content_sha256`、`planning_only_authority===false`、`legacy_planning_only_accepted===false`；仅 `planning_digest` 相等或联合/声明不符时明确 `LEGACY_PLANNING_DIGEST` / `AUTHORING_DIGEST_MISMATCH` 失败且不出成功 view，不得把旧 planning-only 摘要当联合权威。成功 view 原样带所有源 hash；本包只消费上游已验合同，不重算/不独立认证 task/book 原字节，这一限制须写入 `roleGuidance` 或结果说明。测试需有上述每种反例及“错误不产 out”。证据 `docs/engineering/evidence/PF-TOKEN-02/C3.md`。

- **C4** 确定性与独立 CLI。`node src/tools/role-view.ts compile --contract=<file> --role=<role> --out=<file> [--force] [--json]` 与 `check --contract=<file> --role=<role> --view=<file> [--json]`：成功 exit 0，语义拒绝 exit 1，参数/IO 错误 exit 2（或等价明确分级，但须在帮助/证据中锁住）。同 contract+role 重跑输出字节一致，不写时钟、cwd、uid、随机数或环境默认值。compile 无 `--force` 拒绝覆盖已有 out，失败不得留下半成品；写文件用同目录临时文件后 rename 的原子方式。成功 JSON 摘要含 role、contractSha256、viewSha256、ok。check 不写仓库文件，任何 view 字节改动（含仅空白/尾换行）都必须失败。命令必须可脱离 runner 单独运行。证据 `docs/engineering/evidence/PF-TOKEN-02/C4.md`。

- **C5** 测试与全量自检。新增 `tests/role-view.test.ts`（Node 内置 node:test/assert，临时目录，不依赖网络、当前时间或用户目录），至少覆盖：四角色合同同值、各类哨兵不丢、只 planning 摘要拒绝、malformed/缺字段/占位/未知 role 拒绝、check 对 view 改一字节/改角色/删或加条件/改 hash 均拒绝、确定性、覆盖保护、失败不留 out 和 CLI 退出码；不得只断言自报摘要。cwd 为仓库根：`node --test tests/role-view.test.ts` exit 0（至少 18 个测试，记录实际 tests/pass/fail/skip/todo），`npm run typecheck`、`npm run docs:check`、`npm run check` exit 0；既有 `tests/exec-contract.test.ts` 及全量套件保持通过。若沙箱导致全量无法完成（如 /bin/ps 权限），原样记录错误和退出码并写未验证，交 lead 复核，不得绕沙箱或把旧结果当新结果。证据 `docs/engineering/evidence/PF-TOKEN-02/C5.md`。

- **C6** 范围、交付门与只读输入。相对 lead 派工中冻结的 setup S，`git -c core.quotePath=false diff --name-status --no-renames S` 与 `git diff --check S` 只显示 allowed_paths 内的普通文件：新增 `src/core/role-view.ts`、`src/tools/role-view.ts`、`tests/role-view.test.ts`、本任务证据与回执；不得修改 `src/cli.ts`、`src/commands/**`、`src/core/exec-contract.ts`、既有测试/规则/任务包/任务书/证据/文档/配置，无新依赖、无符号链接。`node src/cli.ts task validate --task=docs/engineering/tasks/PF-TOKEN-02.task.json --json` exit 0。按 delivery 合同形成本地受测提交 D 和十节完整回执（逐条 C1–C6、真实命令/退出码/证据、未验证、自决记录、需要人工复核、需要决定、经验检查、本次发现）；不 push、不 gate；若派工未给本地提交授权、前置依赖未验收或基线不一致就停报 lead。证据 `docs/engineering/evidence/PF-TOKEN-02/C6.md`。

## 5. 必须读取的来源（`required_reading`）

- `AGENTS.md` — 角色、路径、交付与硬线
- `skills/project-flow/SKILL.md` — PF 流程与交接
- `skills/project-flow-builder/SKILL.md` — builder 操作与回执
- `docs/engineering/tasks/任务书-PF-TOKEN-02.md` — 本任务书（派工冻结版）
- `docs/engineering/tasks/PF-EXEC-BRIEF-01.task.json` — 被依赖的完整执行合同任务（正式验收版）
- `docs/engineering/tasks/任务书-PF-EXEC-BRIEF-01.md` — 唯一合同来源与验收边界
- `docs/engineering/tasks/交付-PF-EXEC-BRIEF-01.md` — 合同/退出码/回执习惯
- `src/core/exec-contract.ts` — compileExecContract/checkExecContract 与 contract JSON/source hashes（只读）
- `src/tools/exec-contract.ts` — CLI 参数、原子写、退出码先例（只读）
- `tests/exec-contract.test.ts` — 合同形状与哈希/篡改回归
- `src/core/authoring-source-evidence.ts` — canonicalAuthoringTaskBookDigest 与 planning-only 摘要区别
- `src/core/task-package.ts` — role/authoring/allowed_paths 类型与校验
- `docs/DESIGN.md` — 现有命令、输出契约和只读边界（以现行源码为准）

## 6. 停止点与红线

- 合同形状/来源哈希/旧摘要判定不成立、role 未知、合同无完整 `contractKind` 或所需字段不可读 → 停，写未验证，不产出成功 view。
- 前置（PF-STAGE-AUD-02 接受、PF-EXEC-BRIEF-01 验收或 setup 基线）未完成、写集/角色校验冲突、无本地提交授权 → 停报 lead。
- 如果有人要求删条件/改语义以获得更短 view、要求把 planning digest 当联合权威、要求声称 token/费用节省、或要求真实模型测量 → 停，记录未验证。
- 不得绕沙箱、不得静默忽略测试失败、不得把旧全量/旧哈希或他人的运行冒称本包结果。

## 7. 经验、文档影响与交付

2026-12-22 在本仓 cwd 实际运行只读三源检索：`node src/cli.ts lesson suggest --include-kit --role=builder --tag=纯函数 --limit=8 --json` 命中 OP-001、L-001、L-002；`--tag=测试 --limit=8 --json` 命中 OP-003、L-001；`--tag=校验 --limit=8 --json` 命中 OP-002、OP-006。operator=ok（7 条），project 返回 L-001/L-002，kit=unavailable（通用经验目录不存在，未检索，不能写“无匹配”）。注入 L-001、L-002；其他 rejected。未改账本/kit，added=[]。

- 采纳 L-001（project; tag 纯函数）：角色视图的纯净核心 compile/check 与独立 CLI 必须给同一拒绝/成功结果；测试用同输入锁共享判定。
- 采纳 L-002（project; tag 纯函数）：合同/字段缺失、未知 role 和冲突摘要必须统一 fail-closed，不能因为展示层而把未知默认成 success；正反用例同时锁。

- OP-001：针对用户级共享状态的合并/脱敏；本任务只读一份合同并写显式输出，无共享状态合并。
- OP-002：本任务不新增非阻断 warning，无 stderr 消费者兼容问题。
- OP-003：不安装 git hook，也不涉及 linked worktree hook 路径。
- OP-006：doc_impact 声明↔实际文件的机制已由现有 check-return 管；本包只有 note，不改该机制。

- `added: []`；不改 operator/project 账本、docs/kit 或历史证据。
- doc_impact：本包只新增内部角色视图核心、独立工具、测试、证据与回执；不改 docs/DESIGN.md、AGENTS.md、skills 或既有文档，帮助与四入口接线留给后续任务，所以无必须更新的既有文档。
- 回执：`docs/engineering/tasks/交付-PF-TOKEN-02.md`，带十节（与 task JSON `output_schema.sections` 同序）：一句话结果、变更文件、逐条判据结论、验证证据、未验证、自决记录、需要人工复核、需要决定、经验系统交付检查、本次发现。每条判据都要给实跑命令、退出码、关键输出和证据路径；未验证写清楚。
- delivery：requireCommit=true，checkReturn=true，base=HEAD（由执行入口派工时解析为固定 S；手工复核用完整 S）。只做本地提交，不 push、不 gate。
- estimate：120 分钟 primary + 60 分钟 extension，confidence=medium；calls=null、tokens=null。只是起草估算，不是调用或花费授权。

## 8. 自检命令（cwd=仓库根）

- `node --test tests/role-view.test.ts`
- `npm run typecheck`
- `npm run docs:check`
- `npm run check`
- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-TOKEN-02.task.json --json`
- `git diff --check "${PF_SETUP_OID:?}"`
- `git -c core.quotePath=false diff --name-status --no-renames "${PF_SETUP_OID:?}"`
- `git status --short`
