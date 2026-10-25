---
title: 交付记录 IMPROVE-P0-01
doc_type: record
status: READY_FOR_REVIEW
owner: 施工 agent（DeepSeek）
last_verified: 2026-10-26
verified_against: 1461d9a + 工作区（P0 未提交）
risk: L2
---

# 交付记录：IMPROVE-P0-01 审计改进 P0

## 一句话结果

补齐审计改进 P0 的六件事：gate 运行台账与 runId、lesson/evidence 共用文件锁、evidence verify 与 --force 回滚、可演练的备份恢复、最小 CI 与依赖检查、文档漂移修复与 docs:check；新增 17 条测试，全量 356/356 通过。

## 变更文件

- `.gitignore`
- `.nvmrc`
- `.github/workflows/ci.yml`
- `package.json`
- `src/version.ts`
- `src/core/lock.ts`
- `src/core/run-log.ts`
- `src/core/gate.ts`
- `src/commands/run-log.ts`
- `src/commands/gate.ts`
- `src/commands/evidence.ts`
- `src/commands/lesson.ts`
- `src/commands/handoff.ts`
- `src/cli.ts`
- `tests/lock.test.ts`
- `tests/run-log.test.ts`
- `tests/evidence-verify.test.ts`
- `tests/evidence.test.ts`
- `tests/json-contract.test.ts`
- `scripts/check-docs.mjs`
- `scripts/deps-check.mjs`
- `scripts/backup.mjs`
- `scripts/restore-drill.mjs`
- `docs/DESIGN.md`
- `docs/engineering/README.md`
- `docs/engineering/evidence/index.json`
- `docs/engineering/evidence/restore-drill-2026-10-26.log`
- `docs/engineering/tasks/IMPROVE-P0-01.task.json`
- `docs/engineering/tasks/任务书-IMPROVE-P0-01.md`
- `docs/engineering/audit/改进方案-project-flow-2026-10-26.md`

## 逐条判据结论

| 判据 | 结论 | 证据 |
|---|---|---|
| IP0-1 | 通过 | gate 每次运行追加 `docs/engineering/evidence/runs.jsonl`；`log --stats --json` 读到 2 次 gate，含 runId/actor/HEAD/configHash/步骤/耗时 |
| IP0-2 | 通过 | `src/core/lock.ts` 被 lesson 与 evidence 共用；并发 add 用例 2 个子进程均 exit 0、索引 2 条；陈旧锁默认不删，`--break-lock` 可恢复 |
| IP0-3 | 通过 | `--force` 覆盖前备份、索引失败恢复旧文件；`evidence verify` 报缺失/大小/sha256/孤儿，`--fix` 只丢缺失项与补登孤儿，不洗白哈希 |
| IP0-4 | 通过 | `npm run backup` 产出 bundle + 工作区 tar + manifest；`npm run restore:drill` 在临时目录恢复并 PASS（doctor/audit check/HEAD 一致，444ms） |
| IP0-5 | 通过 | `.github/workflows/ci.yml`、`.nvmrc=24`、`npm run deps:check` 就位；CI 只读、不跑 gate、不注入密钥 |
| IP0-6 | 通过 | DESIGN 去掉行数表/修正 run 段落；README 改为引用 `.flow.json`；`npm run docs:check` 通过 |
| IP0-7 | 通过 | `npm run check` exit 0，356/356；新增 17 条覆盖运行台账、锁、evidence verify、并发 add |

## 验证证据

### 先红（实现前/首次演练）

- `npm run docs:check` → exit 1：脚本尚不存在；同时 `docs/engineering/README.md` 写启动包 v4.4，`.flow.json` 是 v4.5。
- `node src/cli.ts log --json` → exit 2：`{"schemaVersion":1,"ok":false,"error":{"code":"usage","message":"未知命令：log"}}`。
- `node src/cli.ts evidence verify` → exit 2：`未知 evidence 子命令：verify`。
- 首次 `npm run restore:drill` → exit 1：恢复后 `doctor` D4 报缺少 `docs/engineering/ledger`（git 不跟踪空目录）；脚本补 `doctor --fix` 创建空目录后通过。

### 后绿（实现后）

- `npm run check` → exit 0；356 条测试全通过（原 339 + 新增 17）。
- `node --test tests/lock.test.ts tests/run-log.test.ts tests/evidence-verify.test.ts` → exit 0；17/17。
- `node src/cli.ts gate --json` → exit 0；`ok:true`，runId `a282b10b`；报告写 `docs/engineering/evidence/gate-latest.json`，台账追加一行。
- `node src/cli.ts log --stats --json` → exit 0；`{"command":"gate","total":2,"ok":2,"successRate":100,"p50Ms":25015,"p95Ms":26054}`。
- `node src/cli.ts evidence verify --json` → exit 0；`entries=2, issues=[], fixed=false`。
- `npm run docs:check` → exit 0；`文档校验通过（启动包 v4.5，工具 0.0.1）`。
- `npm run deps:check` → exit 0；`found 0 vulnerabilities`。
- `npm run backup` → exit 0；生成 `.backups/project-flow-2026-10-25-16-58-03-806.bundle`、工作区 tar 与 manifest（31 个工作区文件）。
- `npm run restore:drill` → exit 0；`结果：PASS`，HEAD 一致，doctor/audit check 均 exit 0，耗时 444ms；日志已登记为 `restore-drill-2026-10-26.log`。
- 并发用例 `P0 evidence 并发：两个 add 同时写不丢条目` 通过：两个子进程均 exit 0，索引按 name 升序为两条。
- `--force` 失败回滚用例通过：索引写失败后旧文件恢复为“第一版”，索引未改，无 `.bak-*` 残留。

## 未验证

- **CI 未实际运行**：`.github/workflows/ci.yml` 只做本地审阅；需 push 后才能看 GitHub Actions 结果。本任务未 push。
- **未在 Linux/Windows 验证**：锁的 pid/host 判断、tar 恢复、CI runner 行为未实测；仅在 macOS arm64 + Node 24.14.1 验证。
- **未做长期并发压测**：并发用例只覆盖两个 `evidence add` 子进程，不是高并发/长时间。
- **分支保护未开启**：需要 GitHub 仓库设置，本任务不做。
- **`npm audit` 在 CI 网络下的结果未验证**：本地 0 漏洞。
- **恢复演练仅本机**：未换机器、未换 Node 版本；演练用 `doctor --fix` 补齐 git 不跟踪的空目录，未验证“完全无脚手架的新机”流程。
- **运行台账未做加密防篡改**：本地 append-only + git 历史，单用户可改；对外发布时再考虑签名。

## 本次发现

- 触发信号：审计报告指出“无运行留痕 / evidence 无锁 / --force 覆盖不可恢复”；核对代码后确认 gate 报告每次覆盖、锁只在 lesson、`--force` 覆盖后索引失败会丢旧文件。
- 一句话结论：这三处不是“缺文档”，是真实的数据与审计缺口；运行台账、通用锁、verify+回滚分别把“事后知道”“并发不丢”“写坏能查/能退”补上。
- 证据：`src/core/run-log.ts`、`src/core/lock.ts`、`src/commands/evidence.ts` 与新增测试。
- 适用范围：所有使用 gate/evidence/lesson 的项目。
- 失效条件：台账字段/锁协议变更时，旧台账与旧锁文件需保留兼容读取；本次已兼容旧版纯 PID 锁。
- 复核日期：2026-11-26。

## 建议

P1 继续做性能基线、覆盖率阈值、列表上限、RUNBOOK、版本 build-info 与 doctor D7；P2 再做 audit mark/status 与 20 条适用性改判。

## 经验系统交付检查

- 适用经验：`lesson suggest` 未命中 P0 相关路径；无直接可复用条目。
- 采用/未采用：未采用（无命中）。
- 新增经验/知识/规则候选：备份必须包含工作区改动且至少演练一次；git 不跟踪空目录，恢复后需 `doctor --fix` 补齐；锁必须带陈旧检测，否则一次崩溃会永久挡住写入。
