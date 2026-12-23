# 本期 CLI 自动化执行计划（2026-12-23 · 最大并行切分 + 统一独立验收）

- 状态：**正式起草待 lead 审签（未批准、未 commit、未派工、未跑 gate/push）。**
- 起草席：`agy neon xhigh`（依据负责人 2026-12-23 会话指示改由 `agy neon xhigh` 担任 planner，不再用 Astra；不替代 lead 审签、独立审计或 gate）。
- 仓库与起草观察基线 H：`/Applications/My_everything/dsh/project-flow`，`main` = `origin/main` = `0f67955c48917bf89e4b323fcb3cb0d5cb1a165a`（`tree` = `9ed9a47c3babfa487ab07baacfc4d94d3f5e9c0b`），工作树 clean。此处 H 仅为起草观察基线，**不是**将来 lead 冻结的 setup 提交 S。
- 配套冻结合同：[CLI-CONTRACT.md](CLI-CONTRACT.md)（锁定 5 个新 CLI 入口的导出符号、参数、退出码与 JSON 信封）；批次索引与摘要核对见 [README.md](README.md)。

---

## 1. 本期范围（5 项离线 CLI 自动化）与明确不做

### 1.1 纳入本期的 5 项离线能力

| 序号 | 命令面 | 核心自动化目标 | 归属任务（暂定 ID） |
|---|---|---|---|
| ① | `flow delivery check` | 单任务交付/审计前一键只读机械总检，直接复用 `validateTaskFile` + `receipt-helper` + `checkReturn --base` + 只读 `git diff --check`，消除 4 条命令手敲与漏项 | `PF-CLI-AUTO-DELIVERY-01`（Wave 1）+ `PF-CLI-AUTO-WIRING-01`（Wave 2） |
| ② | `flow task preflight` | 作者/建包前只读预检，**不依赖 `runtime.json`**，覆盖 `task validate`、canonical 联合摘要配对、`output_ref`/版本、占位符、角色/路径、旧任务 ID 残留，以及**可选冻结只读脚本的存在/非符号链接/SHA-256 核对**（冻结脚本哈希不单独立 CLI） | `PF-CLI-AUTO-PREFLIGHT-01`（Wave 1）+ `PF-CLI-AUTO-WIRING-01`（Wave 2） |
| ③ | `flow evidence manifest` | 通用证据目录 `create` / `verify`（确定性 `bytes + sha256` 清单生成与重验），明确显式排除与自排除、缺失/多余/大小/哈希/符号链接报错规则，替代临时 manifest 脚本 | `PF-CLI-AUTO-MANIFEST-01`（Wave 1）+ `PF-CLI-AUTO-WIRING-01`（Wave 2） |
| ④ | `flow contract` | 将已独立验收的 `PF-EXEC-BRIEF-01`（`src/core/exec-contract.ts`）正式接入 `flow contract compile/check`，补齐 `flow role-view` 与 `flow dispatch/run --prompt-format=role-view --exec-contract` 上游断链 | `PF-CLI-AUTO-ADAPTERS-01`（Wave 1）+ `PF-CLI-AUTO-WIRING-01`（Wave 2） |
| ⑤ | `flow receipt` | 将已独立验收的 `PF-RECEIPT-HELPER-01`（`src/core/receipt-helper.ts`）正式接入 `flow receipt skeleton/check`，提供开工 `待填` 骨架生成与独立行号/stdout 预检 | `PF-CLI-AUTO-ADAPTERS-01`（Wave 1）+ `PF-CLI-AUTO-WIRING-01`（Wave 2） |

> 源码核对结论：5 项全部离线可行、零新增依赖、均无需改动既有规则核心或触发 `tests/e1-four-entry.test.ts:354` 与 `tests/fixed-layout-custody.test.ts:748` 守卫，无一删减或隐式合并丢项。其中 ④ 与 ⑤ 同属“对已验收 Wave-1 内部工具做薄 CLI 适配层”（单件体量约其余各项的一半），按并行负载均衡合并为 Wave 1 第 4 个包 `PF-CLI-AUTO-ADAPTERS-01`，使 Wave 1 四个并发包工作量均衡且总关键路径最短。

### 1.2 明确不做（上一期大头全部不管，不写进本期任务）

- **不做上一期真实模型/评估大头**：B4 完整真实对照（R2/R3）、C6 席位评估、C3 真实双席评估、C5 面板真实刷新，全部不作为本期范围或门槛。
- **不做重型运行期与安全大改造**：`flow run --managed` 同型只读缺口加固、同会话自动续跑（`run-continue` 保持现有 advisory）、OS 级沙箱隔离、多轮评测汇总分析器（`analyze-final-eval`）、`flow auto` 状态机改写、`flow dual-seat plan`、新增 MCP 工具或新增任何 npm 运行时依赖。
- **不改既有规则与旧证据**：不改 `src/commands/{task,check-return,evidence,brief,dispatch,run,managed-job,dual-seat,role-view}.ts`、不改 `src/core/{task-package,rules,receipt,receipt-helper,exec-contract,authoring,authoring-source-evidence,evidence}.ts`、不改 `src/tools/**`、不改任何既有测试文件、历史任务、历史证据、审查记录、`docs/kit/**` 或 `package.json`。

---

## 2. 最大并行切分架构与依赖 DAG

### 2.1 为什么不按功能一包一包串行，而按写集边界切两波

经实读 [src/cli.ts](../../../src/cli.ts)，`task`（`runTaskCommand`）、`evidence`（`runEvidence`）以及新顶层命令 `delivery` / `contract` / `receipt` 的分发全部收敛在 `src/cli.ts` 一个共享文件里；同时 5 项新功能各自的业务核心与命令实现都可以写成**完全独立的新文件**（不碰既有 `src/commands/task.ts`、`src/commands/evidence.ts`、`src/commands/check-return.ts`、`src/core/exec-contract.ts`、`src/core/receipt-helper.ts`）。

因此，将 `src/cli.ts` 抽离为**唯一单写者收口包**（Wave 2），并把 5 个命令模块的导出符号与行为契约前置冻结在 [CLI-CONTRACT.md](CLI-CONTRACT.md) 中：

- **Wave 1（4 路真并行，零文件重叠）**：lead 冻结 setup 提交 S 后，4 个 builder 在 4 个独立分支/worktree **同时开工**，各只写自己的新 `src/core/*`、`src/commands/*`、`tests/*`、证据与回执；**谁都不碰 `src/cli.ts`**。
- **Wave 2（1 个单写者集成接线包，串行收口）**：待 Wave 1 四个交付分支合入同一集成基线 `S_W2` 后，由唯一写者 `PF-CLI-AUTO-WIRING-01` 一次性修改 `src/cli.ts` 注册全部 5 个命令与帮助文案，并编写覆盖 5 个真实 `node src/cli.ts ...` 入口、跨命令端到端链与旧命令回归的 `tests/cli-automation-wiring.test.ts`。
- **Wave 3（1 份整批统一独立只读审计）**：不为每个功能拆写 5 份 AUD；由 lead 在 Wave 2 完成后冻结最终合并候选提交 `D_BATCH` 与基线信息，派一份整批只读审计 `PF-CLI-AUTO-BATCH-AUD` 统一验收。

### 2.2 并行拓扑与写集矩阵

| 波次 | 任务 ID（暂定） | 角色 | 可并行性 | 唯一允许写集（`allowed_paths`） | 前置依赖 |
|---|---|---|---|---|---|
| Wave 1 | `PF-CLI-AUTO-DELIVERY-01` | builder | **与 Wave 1 另 3 包完全并行** | `src/core/delivery-check.ts`、`src/commands/delivery-check.ts`、`tests/delivery-check.test.ts`、本任务证据与回执 | lead 冻结 setup 提交 `S` |
| Wave 1 | `PF-CLI-AUTO-PREFLIGHT-01` | builder | **与 Wave 1 另 3 包完全并行** | `src/core/task-preflight.ts`、`src/commands/task-preflight.ts`、`tests/task-preflight.test.ts`、本任务证据与回执 | lead 冻结 setup 提交 `S` |
| Wave 1 | `PF-CLI-AUTO-MANIFEST-01` | builder | **与 Wave 1 另 3 包完全并行** | `src/core/evidence-manifest.ts`、`src/commands/evidence-manifest.ts`、`tests/evidence-manifest.test.ts`、本任务证据与回执 | lead 冻结 setup 提交 `S` |
| Wave 1 | `PF-CLI-AUTO-ADAPTERS-01` | builder | **与 Wave 1 另 3 包完全并行** | `src/commands/exec-contract.ts`、`src/commands/receipt.ts`、`tests/exec-contract-cli.test.ts`、`tests/receipt-cli.test.ts`、本任务证据与回执 | lead 冻结 setup 提交 `S` |
| Wave 2 | `PF-CLI-AUTO-WIRING-01` | builder | **串行（等待 Wave 1 四包合并）** | `src/cli.ts`、`tests/cli-automation-wiring.test.ts`、本任务证据与回执 | Wave 1 四包均已交付并由 lead 合入集成基线 `S_W2` |
| Wave 3 | `PF-CLI-AUTO-BATCH-AUD` | auditor（只读） | **串行（整批统一验收）** | `docs/engineering/tasks/交付-PF-CLI-AUTO-BATCH-AUD.md`、`docs/engineering/evidence/PF-CLI-AUTO-BATCH-AUD/**` | Wave 2 完成交付 `D_BATCH`，且 lead 派审前绑定 `D_BATCH`/`S_BATCH`/各子包提交/`AUDIT_SETUP_BASE` |

### 2.3 哪些阶段不能并行（硬边界）

1. **Wave 1 → Wave 2 不能并行**：Wave 2 的 `src/cli.ts` 静态导入 Wave 1 产出的 5 个命令模块，`tsc --noEmit` 要求 5 个模块已落盘且满足 [CLI-CONTRACT.md](CLI-CONTRACT.md) 导出签名。
2. **`npm run check` 全量门禁不能多进程并行（OP-008）**：Wave 1 四个 builder 的编码、单测、定向测试、`npm run typecheck`、`npm run docs:check` 均可 4 路并行；但执行全量 `npm run check` 时必须先采样 `ps` 确认本机无其它 `node --test`/`npm run check`/`npm test` 进程，分时独占运行。
3. **Wave 2 → Wave 3 不能并行**：统一审计必须在合并完 Wave 1 + Wave 2 的最终候选提交 `D_BATCH` 干净工作树上执行，不可边改边审。

---

## 3. 签收、Setup、合并与统一验收纪律

1. **lead 审签后才 commit 成 setup**：本计划、冻结合同与 6 份任务包/书当前均处于未提交的 `PREPARED_AWAITING_LEAD` 待审态。须由 lead 复核范围、接口合同、写集与判据后，自行提交冻结 setup 提交 `S` 并派工；本规划不冒充已批准。
2. **Wave 1 交付与集成**：Wave 1 四个 builder 在各自基于 `S` 的独立分支/worktree 施工并提交本地交付提交（`D_W1_A`、`D_W1_B`、`D_W1_C`、`D_W1_D`），各回执仅标 `READY_FOR_REVIEW`。lead 核对四包无路径冲突且满足 [CLI-CONTRACT.md](CLI-CONTRACT.md) 后，在独立集成特性分支合并四包形成 Wave 2 基线 `S_W2`（不直接合入 `main`），再派 `PF-CLI-AUTO-WIRING-01` 交付 `D_BATCH`。
3. **统一独立审计前绑定**：派发 `PF-CLI-AUTO-BATCH-AUD` 前，lead 必须显式绑定 `D_BATCH`、`D_BATCH^{tree}`、`S_BATCH`（原始 setup `S`）、Wave 1 四提交与 Wave 2 基线 `S_W2`、只读工作树路径及 `AUDIT_SETUP_BASE`；缺任一绑定审计立即 `BLOCKED`。
4. **收口顺序**：审计给出严格三选一结论（`ACCEPTED_WITH_LIMITATION` / `CHANGES_REQUESTED` / `BLOCKED`）→ lead 裁决采纳并合入 `main` → 在最终 `main` HEAD 跑 `gate` → 于忽略路径生成 `review` pack → 经负责人明确授权后再 `flow push`。全程不调用真实模型、网络或宿主，不自动 `commit`/`gate`/`push`。
