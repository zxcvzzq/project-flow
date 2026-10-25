---
title: 交付记录 IMPROVE-P2-01
doc_type: record
status: READY_FOR_REVIEW
owner: 施工 agent（DeepSeek）
last_verified: 2026-10-26
verified_against: 1461d9a + 工作区（P0/P1/P2 未提交）
risk: L2
---

# 交付记录：IMPROVE-P2-01 审计改进 P2

## 一句话结果

补齐审计工具与治理闭环：`audit mark` / `brief --missing` / `status` 可用；20 条结构性 N/A 改判、4 条补证、B5/E10/F1/N9 口径修正完成；重审 71.2/C（覆盖率 100%、0 缺失、封顶未命中）；风险/技术债/issue/复盘台账建立；删除 task.ts 兼容层并开启未使用符号检查，367/367 通过。

## 变更文件

- `.gitignore`
- `.nvmrc`
- `.github/workflows/ci.yml`
- `.github/ISSUE_TEMPLATE/bug.yml`
- `README.md`
- `CHANGELOG.md`
- `package.json`
- `package-lock.json`
- `tsconfig.json`
- `docs/DESIGN.md`
- `docs/RUNBOOK.md`
- `docs/TECH-DEBT.md`
- `docs/engineering/README.md`
- `docs/engineering/risk-exceptions.md`
- `docs/engineering/audit/evidence.json`
- `docs/engineering/audit/报告-project-flow-2026-10-26.md`
- `docs/engineering/audit/改进方案-project-flow-2026-10-26.md`
- `docs/engineering/evidence/index.json`
- `docs/engineering/evidence/perf-baseline-2026-10-26.json`
- `docs/engineering/evidence/restore-drill-2026-10-26.log`
- `docs/engineering/review/复盘-模板.md`
- `docs/engineering/review/复盘-2026-10-26-审计证据与文档漂移.md`
- `docs/engineering/tasks/IMPROVE-P0-01.task.json`
- `docs/engineering/tasks/IMPROVE-P1-01.task.json`
- `docs/engineering/tasks/IMPROVE-P2-01.task.json`
- `docs/engineering/tasks/任务书-IMPROVE-P0-01.md`
- `docs/engineering/tasks/任务书-IMPROVE-P1-01.md`
- `docs/engineering/tasks/任务书-IMPROVE-P2-01.md`
- `docs/engineering/tasks/交付-IMPROVE-P0-01.md`
- `docs/engineering/tasks/交付-IMPROVE-P1-01.md`
- `scripts/bench.mjs`
- `scripts/backup.mjs`
- `scripts/build-info.mjs`
- `scripts/check-docs.mjs`
- `scripts/deps-check.mjs`
- `scripts/restore-drill.mjs`
- `src/version.ts`
- `src/core/lock.ts`
- `src/core/run-log.ts`
- `src/core/gate.ts`
- `src/core/audit.ts`
- `src/core/lesson.ts`
- `src/core/rules.ts`
- `src/core/task.ts`（删除）
- `src/commands/run-log.ts`
- `src/commands/gate.ts`
- `src/commands/evidence.ts`
- `src/commands/lesson.ts`
- `src/commands/doctor.ts`
- `src/commands/audit.ts`
- `src/commands/handoff.ts`
- `src/cli.ts`
- `tests/audit.test.ts`
- `tests/check-return-core.test.ts`
- `tests/doctor-gate.test.ts`
- `tests/evidence.test.ts`
- `tests/evidence-verify.test.ts`
- `tests/fixtures/task-package/conflict/receipt.md`
- `tests/handoff.test.ts`
- `tests/json-contract.test.ts`
- `tests/lesson.test.ts`
- `tests/lock.test.ts`
- `tests/perf.test.ts`
- `tests/run-log.test.ts`
- `tests/security.test.ts`
- `tests/task-package-core.test.ts`

## 逐条判据结论

| 判据 | 结论 | 证据 |
|---|---|---|
| IP2-1 | 通过 | `flow audit mark` 支持 `--na/--unverified/--score`；未知 id、分值越界、三模式同给、有分无据均 exit 2；写入前用同一校验器自检并原子写 |
| IP2-2 | 通过 | `flow audit brief --missing` 输出补证清单（清单原文+原因）；改判前列 24 条，改判后输出“无缺失”；测试断言 N/A 与已评分不出现 |
| IP2-3 | 通过 | `flow audit status --json`：改判前 drift=true/exit 1；报告更新后 reportHead=1461d9a、drift=false/exit 0；nextReview=2027-04-24 |
| IP2-4 | 通过 | 20 条 N/A + G16/I1/I6/I11 补证 + B5/E10/F1/N9 口径修正；`audit check --strict` total=105/provided=105/missing=0/coverage=1 |
| IP2-5 | 通过 | 风险例外 3 条、技术债 7 条、issue 模板、复盘模板 + 一篇“审计证据与文档漂移”复盘；无虚构事故 |
| IP2-6 | 通过 | `noUnusedLocals/noUnusedParameters` 开启；`src/core/task.ts` 删除并迁移引用；`npm run check` 367/367 |
| IP2-7 | 通过 | `npm run check` exit 0；`audit score` 71.2/C（coverage 1、provisional false、capped false）；报告 status=FINAL；docs:check 通过 |

## 验证证据

### 先红（改判/补证前）

- `node src/cli.ts audit check --strict` → exit 1：仍有 24 条缺失（G/H/I/N 的未验证条目）。
- `node src/cli.ts audit status --json` → exit 1：报告 `verified_against=1789409`，当前 HEAD `1461d9a`，drift=true。
- `node src/cli.ts audit mark --id=G1 --score=5 --evidence=x` → exit 2：`--score 必须是 0—4 的整数`（拒绝路径）。

### 后绿（改判/补证/重审后）

- `node src/cli.ts audit check --strict --json` → exit 0；`total=105, provided=105, missing=[], coverage=1`。
- `node src/cli.ts audit score --json` → exit 0；`total=71.2, grade=C, coverage=1, provisional=false, capped=false`。
- `node src/cli.ts audit status --json` → exit 0；`reportHead=1461d9a`、`currentHead=1461d9a…`、`drift=false`、`nextReview=2027-04-24`。
- `node src/cli.ts audit brief --missing --json` → exit 0；补证清单显示“无缺失”。
- `node --test tests/audit.test.ts` → exit 0；8/8（mark 校验、brief missing、status 无报告/非 git）。
- `npm run check` → exit 0；367/367。
- `npm run test:coverage` → exit 0；367/367，行 89.37 / 分支 70.09 / 函数 95.98（阈值 88/70/94）。
- `npm run docs:check` → exit 0；启动包 v4.5、工具 0.1.0。
- `npm run build` → exit 0；`dist/build-info.json` 生成。
- `npm run deps:check` → exit 0（P1 证据，0 漏洞）。
- 治理文件存在：`docs/engineering/risk-exceptions.md`、`docs/TECH-DEBT.md`、`.github/ISSUE_TEMPLATE/bug.yml`、复盘模板与复盘记录。
- 清理：`src/core/task.ts` 已删除，`src/core/rules.ts` 与相关测试改从 `task-package.ts` 导入；`npm run typecheck` 无未使用符号错误。

## 未验证

- **重审仍是代码级**：没有运行时压测、异地恢复、Windows/Linux 取证；71.2 是代码/文档/本地演练证据分。
- **20 条 N/A 是范围声明**：不代表能力已实现；`reviewBy=2027-04-26` 到期需复核；`audit score` 尚未对过期 N/A 告警（TD-007）。
- **audit status 只比较 HEAD**：不比较工作区哈希；脏工作区下可能显示 drift=false，需配合 doctor D7。
- **分支保护未开启**：GitHub 仓库设置未动。
- **CI 未实际运行**：工作流文件未 push；覆盖率步骤在 GitHub runner 上的行为未验证。
- **手工验收清单未做**（M10=1）；容量阈值未做（F8=0）；gate dry-run 未做（G8=2）；这些已登记技术债/风险例外。
- **复盘不是生产事故**：是审计证据与文档漂移的内部复盘，不夸大为事故。

## 本次发现

- 触发信号：审计报告 24 条未验证、F1/N9/B5/E10 证据与代码不一致；审计工具缺“按条写证据/看漂移”的入口。
- 一句话结论：审计质量的一半在“适用范围声明”和“证据可复核”，不在分数；`audit mark`/`brief --missing`/`status` 把这三件事固定成流程。
- 证据：`src/commands/audit.ts`、`src/core/audit.ts`、`tests/audit.test.ts`、`docs/engineering/audit/evidence.json`。
- 适用范围：所有按启动包 187 条清单做审计的项目。
- 失效条件：清单/证据 schema 变更时，`audit mark` 与 `brief --missing` 需同步；N/A 复核日期需人工维护。
- 复核日期：2027-04-26。

## 建议

下一轮不再追分：优先补 F8 容量阈值、M10 手工验收清单、G8 dry-run；把 `audit status` 纳入 `auto status` 或 CI 定期任务，防止 N/A 永久化。

## 经验系统交付检查

- 适用经验：`lesson suggest` 未命中 P2 路径；无直接可复用条目。
- 采用/未采用：未采用（无命中）。
- 新增经验/知识/规则候选：审计先做适用性判定再给分；N/A 必须带理由与复核日；报告与证据不一致时先修证据再改分数。
