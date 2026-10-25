---
title: 审计报告 · project-flow（2026-10-26，重审）
doc_type: audit_report
status: FINAL
owner: 主会话
last_verified: 2026-10-26
verified_against: 1461d9a + 工作区（P0/P1/P2 提交前）+ 重审证据
---

# 审计报告：project-flow

## 一句话结论

**71.2 分 / C 档，覆盖率 100%（105/105 个适用条目），未命中封顶。**
这是同一天的**重审结果**：P0/P1 工程改动 + 20 条结构性 N/A 改判 + 4 条补证 + F1/N9/B5/E10 口径修正。审计时的 43.6/D 保留在“重审前”记录里，不覆盖历史。

## 范围与方法

- 对象：`/Applications/My_everything/dsh/project-flow`（本地 CLI 工具，非生产服务）。
- 基准：启动包审计清单 v1.1（16 维 187 条）+ 质量标准 v1.1，分母/权重未变。
- 方法：代码/测试/配置/文档逐项取证；先做适用性判定（N/A 必须写理由与复核日），再给 0—4 分；拿不到证据的记未验证，不把“没发现”写成“已排除”。
- 重审依据：`docs/engineering/audit/evidence.json`（逐条证据）、P0/P1 交付记录、`runs.jsonl`、CI/bench/覆盖率输出、恢复演练日志、`flow audit check --strict` 与 `flow audit score`。
- 结果文件：`plan.json`、`evidence.json`、本报告。

## 总分与维度

| 维度 | 得分 | 加权 | 状态 |
|---|---:|---:|---|
| A 需求与契约 | 77.8 | 3.1 | 已评 |
| B 架构 | 80.0 | 3.2 | 已评 |
| C 数据 | 71.4 | 10.7 | 已评 |
| D 代码 | 84.6 | 2.5 | 已评 |
| E 稳定 | 67.9 | 10.2 | 已评 |
| F 可观测 | 61.4 | 6.1 | 已评 |
| G 安全 | 75.0 | 15.0 | 已评 |
| H 性能 | 68.8 | 3.4 | 已评 |
| I 并发 | 67.9 | 4.8 | 已评 |
| J 前端 | — | — | N/A：CLI 无界面 |
| K 多端 | — | — | N/A：无小程序/移动端 |
| L 部署 | 65.0 | 1.3 | 已评 |
| M 测试 | 75.0 | 2.3 | 已评 |
| N 文档 | 78.1 | 0.8 | 已评 |
| O 合规 | — | — | N/A：无客户/PII/生产数据 |
| P 流程 | 71.9 | 0.7 | 已评 |

**总计 71.2 / C；封顶未命中；证据覆盖 100%（105/105）；0 条未验证；N/A 82 条（条目 49 + 整维 33）。**

## 重审说明（2026-10-26）

### 1. 改判（范围声明，不是提分）

- 20 条未验证条目按“本地 CLI 不存在该能力”改判 N/A：G1/G2/G3/G5/G6/G7/G12/G15（认证/授权/权限时效/XSS/CSRF/SSRF/滥用/越权用例）、H2/H3/H5/H6/H7/H9/H11（N+1/查询计划/缓存/批处理/前端/连接池/持续负载）、I5/I7/I8/I9（消息/统计漂移/定时任务/跨服务事务）、N8（凭证交接）。
- 另外修正两条口径：B5（无 DB/缓存/队列/对象存储依赖）、E10（无回调/乱序投递）。
- 每条 N/A 都带理由和 `reviewBy=2027-04-26`；`audit mark` 强制 reason，不能空写。

### 2. 补证（4 条）

| 条目 | 分数 | 证据 |
|---|---:|---|
| G16 导出与内容安全 | 3 | handoff/brief 导出 Markdown；证据名去斜杠；`--force` 先备份后回滚（tests/evidence.test.ts） |
| I1 非法转移 | 3 | auto 状态由 `buildAutoStatus` 纯函数派生，无持久状态；tests/auto.test.ts 覆盖缺回执/非法任务包 |
| I6 双写 | 3 | evidence 文件+索引双写；verify 查缺失/孤儿/sha256；`--force` 索引失败恢复旧文件；tests/evidence-verify.test.ts |
| I11 长任务所有权 | 2 | gate 步骤有 timeoutMs；运行台账记录发起者；超时由 spawnSync 终止 |

### 3. 证据修正（2 条）

- **F1 1→3**：`doctor` 就是只读自检（`--json`、非 0 退出、覆盖配置/启动包/目录/索引），不是“无探针”。
- **N9 3→4**：DESIGN 去掉易漂行数、修正 `run` 段落与坏表格行；README 引用 `.flow.json`；`npm run docs:check` 进 CI。

### 4. 工程改动（P0/P1）

- 运行留痕：gate 追加 `runs.jsonl`，新增 `flow log`（列表/`--stats`/`prune`）、runId、doctor D7。
- 并发/一致性：通用文件锁（等待/陈旧/`--break-lock`）、`evidence add --force` 备份回滚、`evidence verify [--fix]`。
- 恢复：`npm run backup`（bundle + 工作区 tar + manifest）与 `npm run restore:drill`（已 PASS）。
- 发布/测试：CI、覆盖率阈值、bench 基线、列表上限、RUNBOOK、0.1.0 + build-info。

## 先说强项

- **D 代码 84.6**：strict + erasableSyntaxOnly；统一错误入口；原子写；开启 noUnusedLocals/Parameters；删除兼容层。
- **A 契约 77.8 / B 架构 80.0**：JSON `schemaVersion=1` + runId 增量字段；core 纯函数 / commands IO / cli 编排；任务包单一模型。
- **G 安全 75.0**：无网络/登录面；gate 执行面有台账与失败即停；供应链 audit 进 CI；9 条不适用的安全能力已带理由 N/A。
- **M 测试 75.0**：367 条测试；覆盖率行 89.41 / 分支 71.04 / 函数 95.71；安全/性能/D7/并发/证据校验各有专项用例。

## 主要发现（审计时 43.6/D；P0/P1 已处置）

> 以下是审计当时的发现与分数，保留用于对照；重审分数见上表。未关闭项见“建议的修复顺序”与 `docs/TECH-DEBT.md`。

### 1. 可观测性几乎为空（当时 F 25.0）

- 当时 F3/F5/F7/F8 全 0；F1 无探针；F4 无 trace id。
- 已做：运行台账 + `log --stats`、runId、bench 预算、CI 告警等价物、doctor D7。
- 未做：容量阈值（F8=0）、正式告警升级链（F5=2）。

### 2. 安全与执行面偏弱（当时 G 26.6）

- 当时 G14 审计日志 0、G11 供应链 2、G8 执行面 2，9 条未验证。
- 已做：append-only 运行台账（actor/时间/命令/结果/保留 500 条）、依赖 audit 进 CI、8 条 N/A + G16 补证。
- 未做：gate `--dry-run`（G8=2）、命令白名单/沙箱（接受：受信本地配置）。

### 3. 性能与并发没有闭环（当时 H 9.1 / I 20.5）

- 已做：bench 冷启动基线（doctor p95 147ms、auto status p95 235ms）、列表上限、通用锁、并发 add 用例、UTC 口径。
- 未做：容量增长计划（F8）、长期并发压测。

### 4. 发布与流程缺口（当时 L 35.0 / P 46.9）

- 已做：CI、0.1.0 + build-info、RUNBOOK、issue 模板、复盘模板与一篇真实复盘、风险例外、技术债台账、audit status。
- 未做：分支保护（需 GitHub 设置）、正式变更审批（L10=2，本地工具接受）。

### 5. 数据可靠性依赖文件原子写（当时 C 53.6）

- 已做：锁、verify、备份、恢复演练、时区策略；C10/C16 从 2/1 到 3/3。
- 边界：没有异地/加密备份（RX-003），本地单机工具接受。

## 未验证与 N/A

- **未验证：0 条**（`flow audit check --strict` 0 缺失；coverage 100%）。
- 整维 N/A：J 前端、K 多端、O 合规（理由见 `evidence.json` 的 `dimensions`）。
- 条目 N/A：49 条（原 27 + 重审判定 22），每条有理由与 2027-04-26 复核日。
- N/A 合计 82 / 187；适用 105 条。
- **未验证 0 不等于无风险**：见 `docs/engineering/risk-exceptions.md`（gate 执行面、单人维护、无异地备份）。

## 建议的修复顺序（2026-10-26 状态）

1. **F/G**：gate 台账/runId/doctor D7 已完成；白名单/沙箱不做；F8 容量阈值仍缺。
2. **CI**：已完成（`.github/workflows/ci.yml`，只读、不跑 gate）；分支保护待人工开启。
3. **evidence 锁**：已完成（通用锁 + 并发用例 + 陈旧锁恢复）。
4. **H4 上限**：已完成（evidence/lesson 默认 100、`--all`、total/truncated）。
5. **P4/P5**：已完成最小闭环；M10 手工验收清单、gate dry-run、容量阈值留在 `docs/TECH-DEBT.md`。

## 限制

- 本次是**代码级重审**：没有运行时压测、没有异地恢复、没有 Windows/Linux 取证；71.2 是代码/文档/本地演练证据分。
- 20 条 N/A 是范围声明，不代表“能力已实现”；到期需按 `reviewBy` 复核。
- 评分判断仍由人/模型给出；工具只固定 187 分母、证据格式与加权计算，不替代判断。
- 关键项未验证为 0，不等于可以跳过发布/评审；技术债与风险例外仍按各自复核日管理。

## 复核记录

- 2026-10-26：P0/P1 完成后重审；`audit check --strict` 0 缺失；`audit score` 71.2/C；逐条证据更新在 `evidence.json`。
- 抽样复核：F/G/H/I/C/L 各抽代表条目核对代码/测试/命令输出；P4/P5/P8 核对模板与 `audit status` 输出。
- 下次复核：2027-04-24（`flow audit status` 按 last_verified + 180 天计算）。
