---
title: 交付记录 IMPROVE-P1-01
doc_type: record
status: READY_FOR_REVIEW
owner: 施工 agent（DeepSeek）
last_verified: 2026-10-26
verified_against: 1461d9a + 工作区（P0/P1 未提交）
risk: L2
---

# 交付记录：IMPROVE-P1-01 审计改进 P1

## 一句话结果

补齐 P1 的可验证面：冷启动基线（doctor P95 147ms / auto status P95 235ms）、Node 原生覆盖率阈值（89.41/71.04/95.71）、安全/性能测试、evidence/lesson 列表上限、RUNBOOK、0.1.0 版本与 build-info、doctor D7；全量 364/364，覆盖率与 docs/deps 检查均过。

## 变更文件

> P0 尚未提交，实际 diff 含 P0 文件；下面一并声明，P1 新增/修改项在后面列出。

- `.gitignore`
- `.nvmrc`
- `.github/workflows/ci.yml`
- `README.md`
- `package.json`
- `package-lock.json`
- `CHANGELOG.md`
- `docs/DESIGN.md`
- `docs/RUNBOOK.md`
- `docs/engineering/README.md`
- `docs/engineering/evidence/index.json`
- `docs/engineering/evidence/perf-baseline-2026-10-26.json`
- `docs/engineering/evidence/restore-drill-2026-10-26.log`
- `docs/engineering/tasks/IMPROVE-P0-01.task.json`
- `docs/engineering/tasks/任务书-IMPROVE-P0-01.md`
- `docs/engineering/tasks/交付-IMPROVE-P0-01.md`
- `docs/engineering/tasks/IMPROVE-P1-01.task.json`
- `docs/engineering/tasks/任务书-IMPROVE-P1-01.md`
- `docs/engineering/audit/改进方案-project-flow-2026-10-26.md`
- `scripts/check-docs.mjs`
- `scripts/deps-check.mjs`
- `scripts/backup.mjs`
- `scripts/restore-drill.mjs`
- `scripts/bench.mjs`
- `scripts/build-info.mjs`
- `src/version.ts`
- `src/core/lock.ts`
- `src/core/run-log.ts`
- `src/core/gate.ts`
- `src/commands/run-log.ts`
- `src/commands/gate.ts`
- `src/commands/evidence.ts`
- `src/commands/lesson.ts`
- `src/commands/doctor.ts`
- `src/commands/handoff.ts`
- `src/cli.ts`
- `tests/lock.test.ts`
- `tests/run-log.test.ts`
- `tests/evidence-verify.test.ts`
- `tests/security.test.ts`
- `tests/perf.test.ts`
- `tests/doctor-gate.test.ts`
- `tests/evidence.test.ts`
- `tests/lesson.test.ts`
- `tests/json-contract.test.ts`

## 逐条判据结论

| 判据 | 结论 | 证据 |
|---|---|---|
| IP1-1 | 通过 | `npm run bench` exit 0：doctor p50=134ms/p95=147ms（预算 1500），auto status p50=202ms/p95=235ms（预算 1000）；基线登记为 `perf-baseline-2026-10-26.json` |
| IP1-2 | 通过 | `npm run test:coverage` exit 0：364/364，行 89.41 / 分支 71.04 / 函数 95.71，阈值 88/70/94；CI 已改用该命令 |
| IP1-3 | 通过 | `tests/security.test.ts`（路径/主题注入、gate 配置类型、--dir 指向文件）与 `tests/perf.test.ts`（2000/5000 条索引、2s 粗测）共 6 条全绿；新增测试合计 25 条 |
| IP1-4 | 通过 | evidence/lesson list 支持 `--limit`/`--all`，JSON 带 `total`/`truncated`，默认 100；2000 条夹具默认 100 条、`--all` 全出 |
| IP1-5 | 通过 | `docs/RUNBOOK.md` 覆盖安装/升级/回滚、gate 超时/过期、锁、索引损坏、备份恢复、台账、覆盖率、审计重跑、CI |
| IP1-6 | 通过 | 版本 0.1.0；`npm run build` 写 `dist/build-info.json`；`version --json` 带 commit/dirty/builtAt/node；新增 `CHANGELOG.md` |
| IP1-7 | 通过 | doctor D7 在报告与当前代码一致时 ok、工作区变化后 warn；`tests/doctor-gate.test.ts` 2 条通过；DESIGN 写 UTC/本地日期口径 |
| IP1-8 | 通过 | `npm run check` exit 0，364/364；`npm run docs:check` exit 0；`npm run deps:check` 0 漏洞 |

## 验证证据

### 先红（实现前/首次运行）

- 首次 `npm run test:coverage` → exit 1：2 条“成功契约”用例仍按旧列表形状断言（`lesson list` / `evidence list` 未预期 `total`/`truncated`）；更新契约测试后 exit 0。
- 实现前 `npm run test:coverage`、`npm run bench` 脚本不存在（npm 缺脚本即 exit 1）；`evidence list --limit` 会被当未知参数 exit 2；`version --json` 无 `build`；doctor 无 D7。
- P1 期间 `doctor` 在最新 gate 报告之前会报 D7 warn（报告与 P1 后的工作区不一致），这是预期行为，不是 D7 误报。

### 后绿（实现后）

- `npm run check` → exit 0；364 条测试全通过。
- `npm run test:coverage` → exit 0；`tests 364 / pass 364 / fail 0`；`all files 89.41 / 71.04 / 95.71`（阈值 88/70/94）。
- `node --test tests/security.test.ts tests/perf.test.ts tests/doctor-gate.test.ts tests/lock.test.ts tests/run-log.test.ts tests/evidence-verify.test.ts` → exit 0；25/25。
- `npm run bench` → exit 0；doctor p95=147ms、auto-status p95=235ms，均在预算内；证据已登记 `perf-baseline-2026-10-26.json`。
- `node src/cli.ts version --json` → exit 0；`version=0.1.0`，`build.commit=1461d9a...`、`build.dirty=true`、`build.node=v24.14.1`。
- `npm run build` → exit 0；生成 `dist/build-info.json`（dist 未入库，prepack 会重建）。
- `npm run docs:check` → exit 0；`文档校验通过（启动包 v4.5，工具 0.1.0）`。
- `npm run deps:check` → exit 0；`found 0 vulnerabilities`。
- `node src/cli.ts evidence verify --json` → exit 0；`entries=3, issues=[]`。
- 列表上限证据：`tests/perf.test.ts` 用 2000 条索引断言默认 100 / `--limit=5` / `--all` 三种形态；`tests/json-contract.test.ts` 断言成功 JSON 的 `total`/`truncated`。
- D7 证据：`tests/doctor-gate.test.ts` 第一条断言 D7=ok（HEAD + 空工作区哈希），第二条写脏文件后断言 D7=warn 且 doctor 仍 exit 0。

## 未验证

- **CI 未实际运行**：`.github/workflows/ci.yml` 改了覆盖率步骤，但未 push；GitHub Actions 上的 Node 24 / npm ci / 网络行为待验证。
- **bench 只在本机**：macOS arm64 + Node 24.14.1；预算阈值未在其他机器/CI runner 校准。
- **覆盖率阈值是防回退线**：89/71/95 略低于当前基线；未做逐文件阈值与长期趋势。
- **D7 只在临时 git 仓库与本机验证**：未在跨平台/浅克隆/非 git 目录验证；非 git 时只 warn，不阻断。
- **列表上限未做真实大数据量端到端**：2000/5000 条索引是夹具，不是真实磁盘文件与并发读取。
- **build-info 的 dirty 标记**：本机工作区有未提交改动，dirty=true；干净构建时应为 false，未单独演练。
- **Windows/Linux 未验证**：npm 脚本、tar、路径、Node 覆盖率 flags 未实测。

## 本次发现

- 触发信号：审计报告 H1/H8 无性能基线、M13 无覆盖率口径、H4 列表无上限、L12 版本停在 0.0.1、N9 文档漂移。
- 一句话结论：这些不是“能力缺失”，而是“没有留下可比较的证据”；基线、阈值、上限、build-info 的作用是让回退与漂移可被发现。
- 证据：`scripts/bench.mjs`、`scripts/build-info.mjs`、`tests/perf.test.ts`、`tests/doctor-gate.test.ts`。
- 适用范围：所有需要长期维护、且不希望“慢一点/少一条/版本对不上”悄悄发生的本地工具。
- 失效条件：预算/阈值/Limit 需要随数据规模调整；调整时更新 RUNBOOK 与本记录。
- 复核日期：2026-11-26。

## 建议

P2 继续做 `audit mark` / `audit status`、治理台账（风险/技术债/issue/复盘）与 20 条适用性改判；重审前不要把预估分写进审计报告。

## 经验系统交付检查

- 适用经验：`lesson suggest` 未命中 P1 路径；无直接可复用条目。
- 采用/未采用：未采用（无命中）。
- 新增经验/知识/规则候选：覆盖率阈值应略低于实测基线，否则每次小改动都红；性能预算必须绑定具体命令与采样方式，否则无法比较。
