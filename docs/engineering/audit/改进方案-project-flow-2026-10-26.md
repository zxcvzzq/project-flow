---
title: 审计改进方案 · project-flow（基于 2026-10-26 审计）
doc_type: plan
status: PROPOSED
owner: 主会话
last_verified: 2026-10-26
verified_against: 1461d9a（工作区）+ 报告-project-flow-2026-10-26.md + evidence.json
risk: L1
---

# 审计改进方案：project-flow

## 一句话结论

**43.6 / D 里约一半是“口径”不是“缺陷”**：24 条未验证中 20 条对本地 CLI 属于结构性 N/A；另有 F1（`doctor` 已是自检探针）、N9（文档已漂移）两处评分与证据不一致。真正的工程短板只有三条主线：

1. **没有运行留痕**：`gate-latest.json` 每次覆盖写，没有历史、没有操作者、没有 runId；
2. **没有并发/崩溃一致性**：`evidence` 无锁，`--force` 覆盖后索引写失败不可恢复；
3. **没有 CI 与发布追溯**：无 `.github/`，版本停在 `0.0.1`，`dist` 不跟踪。

按 P0→P2 三批共 18 项、先做 P0/P1，**不改判预估 58—62（D 上沿）**；连同适用性复核、4 条补证并重审，**68—72（C 门槛上下）**。不建议为分数造服务型机制。

## 0. 怎么读这份方案

- 每条按「报告说法 → 复核事实 → 办法（文件/命令）→ 验收」组织；三类处置：**补**（做）、**改判**（N/A）、**接受**（写理由，不投入）。
- `P0/P1/P2` 是实施批次，不是审计等级；P0 是“不做就会继续产生坏证据”的项。
- 预估分是排优先级用的粗算，**重审前不算审计结论**。

## 1. 对审计结果的复核

### 1.1 站得住的结论

| 报告结论 | 复核 | 处置 |
|---|---|---|
| D 代码 78.8、A 契约 72.2、B 架构 75.0、M 测试 69.2 是强项 | 与代码一致：strict + 统一错误入口 + 原子写 + 339 条测试 + 契约测试 | **不动**，不在强项上折腾 |
| F 可观测 25.0、G 安全 26.6 是最大短板 | 成立；权重也最大（10 / 20） | 优先，但按“CLI 等价物”做，不搬服务端方案 |
| H 9.1 / I 20.5 没有闭环 | 成立：无性能基线、无并发测试、evidence 无锁 | 做基线与锁，不追求压测平台 |
| L 35.0 / P 46.9 流程缺口 | 成立：无 CI、无缺陷/复盘/风险/债务台账 | 做最小闭环，不建系统 |
| C 53.6 依赖原子写 | 成立：`src/core/atomic.ts` 是核心控制；缺备份/恢复演练 | 补“可验证的恢复”，不是补数据库 |
| 封顶未命中 | 成立：本地工具无生产环境；六条封顶多数不适用 | 保持；未来对外发布时重新核对 |

### 1.2 需要修正的五处

| # | 位置 | 报告写法 | 复核事实 | 建议 |
|---|---|---|---|---|
| 1 | F1 | 1 分，“无独立探针/健康检查” | `src/commands/doctor.ts` 就是只读自检：`--json`、非 0 退出、覆盖配置/启动包/目录/索引，有 `tests/doctor.test.ts` | 按“CLI 无 liveness、有 readiness”记 3；不改成 N/A |
| 2 | N9 | 3 分，“DESIGN v0.24 与实现同步” | DESIGN 已漂移：`docs/DESIGN.md:18` 仍写“`run` 未做”（实际已有）；`:70` 写 `cli.ts 1288`（实际 1530）；`:83-86` 行数表多行过期且有一行多一列；`docs/engineering/README.md:3` 写启动包 v4.4（`.flow.json` 是 v4.5） | 当前应记 2；修完并加检查后记 4 |
| 3 | 24 条未验证 | 统一写“代码级审计未覆盖” | 20 条对本地 CLI 是结构性 N/A（详见 §3），仅 G16/I1/I6/I11 需要补证 | 改判 20 条、补证 4 条，而不是留 24 个 0 |
| 4 | 报告建议 1 | “给 gate 加命令白名单/超时/审计留痕” | 超时已有（默认 120s，`gate.json` 设 180s）；`configHash`/HEAD/工作区哈希/退出码也已有；缺的是**历史 + 操作者 + runId** | 调整建议：不做白名单/沙箱，做 append-only 运行台账 |
| 5 | B5 / E10 | 各 2 分 | B5 是“DB/缓存/队列/对象存储”单点清单；E10 是“乱序回调/重复投递/时钟漂移”。本项目两者都没有 | 改判 N/A，而不是给 2 分 |

### 1.3 分数结构：先修哪里

| 维度 | 权重 | 当前 | 失分 × 权重 | 备注 |
|---|---:|---:|---:|---|
| G 安全 | 20 | 26.6 | 14.7 | 单项最大杠杆；9 条未验证按 0 计（另有 G14 也是 0） |
| F 可观测 | 10 | 25.0 | 7.5 | F3/F5/F7/F8 全是 0 |
| C 数据 | 15 | 53.6 | 7.0 | 备份/恢复是主缺口 |
| E 稳定 | 15 | 62.5 | 5.6 | 锁与重试策略 |
| I 并发 | 7 | 20.5 | 5.6 | 7 条未验证按 0 计 |
| H 性能 | 5 | 9.1 | 4.5 | 无基线、无上限 |
| L 部署 | 2 | 35.0 | 1.3 | CI/制品 |
| M 测试 | 3 | 69.2 | 0.9 | 覆盖率口径 |
| P 流程 | 1 | 46.9 | 0.5 | 台账类 |
| N 文档 | 1 | 61.1 | 0.4 | 文档漂移 |
| A / B / D | 4 / 4 / 3 | 72.2 / 75.0 / 78.8 | 2.7 | 强项，保持 |

> 合计失分约 56.4。**G + F 占 39%**，但 P0 里最便宜的 CI/台账/锁/备份并不都在 G/F——先做“会持续产生坏证据”的项，再补分数杠杆。

### 1.4 三条原则

1. **不造服务型机制**：本地 CLI 没有采集端，不装 Prometheus/OTel/APM，不做登录、告警值班、SLO 看板；用运行台账、`doctor`、性能预算、CI 作为等价控制。
2. **N/A 不是橡皮**：只有“审计范围内确实不存在该能力”才可改判；每条必须写理由，并加复核日期（建议 180 天）。不能用 N/A 跳过没做的活。
3. **先事实后分数**：没有台账/报告/演练记录之前，不先改分数；重审时以事实为准。

## 2. 逐点对策

### 2.1 可观测性（F 25.0，权重 10）

| 条目 | 现状 | 办法 | 验收 | 批次 |
|---|---|---|---|---|
| F1 探针分离 | 1 分；`doctor` 未被认作探针 | 把 `doctor` 定为 readiness：只读、`--json`、非 0 退出；CI 必跑；DESIGN 写明“无 liveness（无长驻进程）” | `doctor --json` 在 CI 与本地均成功；失败时退出 1 | P1 |
| F3 指标 | 0 分；无 metrics | 运行台账 + `flow log --stats`：按命令统计次数、成功率、P50/P95 耗时、最近失败 | `log --stats --json` 输出四项；跑 3 次 gate 后数字变化 | P0 |
| F4 可追踪 | 2 分；错误只有 path/hint | 每次 CLI 运行生成 8 位 `runId`；写入错误信封（可选字段，v1 允许加字段）、gate 报告、运行台账 | 失败 JSON 含 `runId`；台账能按 runId 找到同一跑 | P0 |
| F5 告警 | 0 分；无告警 | **等价物**：CI 必跑 + 分支保护（人工开启）+ gate 失败 stderr 带复跑命令；不建告警平台 | CI 红即 GitHub 通知；gate 失败样例含命令 | P1 |
| F7 SLO | 0 分；无 SLO | **等价物**：性能预算——`doctor` p95 ≤ 1.5s、`auto status` p95 ≤ 1s、全量测试 ≤ 60s；`npm run bench` 超阈 warn，稳定后 fail | 预算写进 bench；连续 3 次绿后转 fail | P1 |
| F8 容量 | 0 分；无容量规划 | 数据量阈值：evidence ≤ 2000 条、lesson ≤ 500 条、runs ≤ 500 条；`doctor` 超阈 warn；`flow log prune` 清理 | 大夹具测试触发 warn；prune 后回阈值内 | P2 |
| F9 发布可观测 | 2 分；只有 gate-latest | 运行台账保留历史；`gate-latest.json` 继续做“最新快照”；`doctor` 显示最近一次 gate 的 HEAD/结果 | `log --limit=5` 能看历史；doctor 显示一致性 | P0 |
| F10 依赖健康 | 1 分；无巡检 | `npm run deps:check` = `npm audit --omit=dev --audit-level=high` + `npm outdated`；CI 必跑；Dependabot 周更（可选） | 本地 exit 0；CI 有该 step | P0 |
| F11 观测链可信度 | 1 分；报告绑定 HEAD 但无历史 | 台账 + `doctor` 新增 D7：“最近 gate 的 HEAD/工作区是否等于当前”；不一致 warn（不 fail） | stale 报告能被 doctor 指出 | P1 |
| F2 优雅停机 | 2 分 | **接受**：无长驻进程，SIGINT 默认退出；写进 DESIGN | — | 接受 |
| F6 值班与手册 | 2 分 | 见 N3 的 `docs/RUNBOOK.md` | 同 N3 | P1 |

**运行台账（中心设计，P0）**

- 文件：`docs/engineering/evidence/runs.jsonl`，append-only，一行一次运行；与 `gate-latest.json` 同目录，便于一起归档。
- 字段：`schemaVersion`、`runId`、`ts`、`command`、`argv`、`cwd`、`actor`（`USER`/CI actor）、`ci`、`head`、`worktreeHash`、`worktreeDirty`、`configHash`、`ok`、`durationMs`、`steps[]`（id/name/status/exitCode/durationMs）、`toolVersion`。
- 写入点：先接 `gate`（最高价值），随后接 `evidence add`、`lesson add`、`audit score`（写操作都留痕）。
- 保留：500 条或 365 天；`flow log prune --keep=500`；`doctor` 超限 warn。
- 查询：`flow log [--limit=20] [--since=] [--actor=] [--command=] [--stats] [--json]`。
- 防篡改的边界：本地单用户做不到加密防篡改；靠 append-only 约定 + 文件在 git 历史里 + 只读查询。对外发布时再考虑签名，不在本轮。
- **不做**：不引入 Prometheus/OTel/APM；不把日志发到网络。

### 2.2 安全与执行面（G 26.6，权重 20）

| 条目 | 现状 | 办法 | 验收 | 批次 |
|---|---|---|---|---|
| G14 审计日志 | 0 分；无留痕 | 运行台账（见 2.1）：谁（actor）、何时（ts）、对什么（command/argv）、结果（ok/exit）、保留期（500 条/365 天）；可 `--actor/--since` 查 | 台账有 5 类字段；连续 3 次 gate 可查 | P0 |
| G8 执行面 | 2 分；gate 用 shell 执行配置命令 | `gate --dry-run`：只打印将执行的步骤与命令，不执行；DESIGN 写“`gate.json` 是受信配置，变更走 review”；**不做**命令白名单/沙箱（本地工具、配置在仓库内） | `gate --dry-run` 退出 0 且无副作用 | P1 |
| G11 供应链 | 2 分；有 lockfile，无扫描 | CI：`npm ci`（锁文件一致）+ `npm audit --omit=dev --audit-level=high`；Dependabot 周更；只有 devDependencies、无运行时依赖的事实写进 DESIGN | CI 绿；审计 0 漏洞（当前本地已是 0） | P0 |
| G4 注入 | 3 分；shell 执行受信配置 | 补 `--dry-run` + 台账 + 文档；CI **不在 PR 上跑 gate**（PR 可改 `gate.json`）；CI 不注入密钥 | CI 配置只读 `contents: read`；PR 不执行 gate | P1 |
| G1/G2/G3/G5/G6/G7/G12/G15 | 8 条未验证 | 改判 N/A（理由见 §3）；G16 补证 | `audit check --strict` 不再把这些算缺失 | P2 |
| G16 导出与内容安全 | 未验证 | 补证：`handoff`/`brief`/`audit` 导出的 Markdown 不含 token/密钥；证据名不允许路径分隔/`..`；`--force` 有备份与回滚 | 新增安全用例全绿 | P2 |

> 安全上的诚实结论：这个工具**没有认证/授权面**，因为这些能力确实不存在；正确的动作是“声明 N/A + 保留理由”，不是“补一套登录”。真正要盯的是**执行面**（`gate` 的 shell）和**供应链**（CI 构建链）。

### 2.3 性能与并发（H 9.1 / I 20.5，权重 5 / 7）

| 条目 | 现状 | 办法 | 验收 | 批次 |
|---|---|---|---|---|
| H1 基线 | 1 分；无基线 | `scripts/bench.mjs`：`doctor --json`、`auto status --json` 各冷启动 20 次，取 P50/P95，写 `docs/engineering/evidence/perf-<date>.json` | 基线文件入库；改前后可比 | P1 |
| H4 大结果集 | 1 分；列表无上限 | `evidence list` / `lesson list` 加 `--limit`（默认 100）/`--all`；JSON 增加 `total`/`truncated`（v1 允许加字段） | 200 条夹具默认截断且 `total=200`；`--all` 全出 | P1 |
| H8 冷启动 | 2 分；未测量 | 同上 bench；目标 P95 ≤ 1.5s | 连续 3 次在预算内 | P1 |
| H10 优化闭环 | 0 分；无闭环 | 基线 + 预算告警 + `docs/TECH-DEBT.md` 登记慢点/负责人/复核日；3 分需要一次真实优化记录 | 台账有慢点；一次优化前后对比 | P2 |
| H2/H3/H5/H6/H7/H9/H11 | 7 条未验证 | 改判 N/A（无 DB/查询计划/缓存/批处理/前端/连接池/长驻负载） | §3 | P2 |
| I2 并发写 | 2 分；锁只在 lesson | 抽 `src/core/lock.ts`：锁文件内容 `{pid,host,startedAt,command}`；默认等待 2s、陈旧 10min、`--break-lock`；`lesson` 与 `evidence` 共用 | 两进程同时 `evidence add` 不丢条目 | P0 |
| I3 先查后写 | 2 分；先读后写 | 锁 + 原子 upsert；`--force` 先备份旧文件；失败回滚 | 失败注入测试恢复原状 | P0 |
| I6 双写 | 未验证 | `flow evidence verify [--fix]`：查索引↔文件 sha256/size、孤儿文件、缺失；`--fix` 只重建索引不删文件 | verify 对 1 条正常证据通过；删文件后能报出 | P0 |
| I10 时钟 | 2 分；系统时钟 | 统一 UTC ISO 存储（`ranAt`），本地 `date` 只用于文件命名；DESIGN 写策略 | `TZ=UTC` 与 `TZ=Asia/Shanghai` 跑测试结果一致 | P2 |
| I1 非法转移 | 未验证 | `auto` 状态是纯函数派生；补“非法输入/跳步不推进”用例 | `tests/auto.test.ts` 新增拒绝路径 | P2 |
| I11 长任务所有权 | 未验证 | gate 步骤已有 `timeoutMs`；在运行台账记录发起者/开始时间作为所有权证据；补“超时杀进程”用例 | 超时用例断言子进程被终止；台账有发起者 | P2 |
| E11 长事务与锁 | 2 分；无陈旧锁清理 | 同 I2：等待 + 陈旧检测 + `--break-lock`；锁等待写进运行台账 | 陈旧锁可一键恢复 | P0 |
| E2 重试 | 1 分；无重试 | **明确不重试**：确定性文件操作重试只会拖长错误。DESIGN 写策略；`gate` 可选 `retries`（默认 0，仅显式开启，最多 2，带退避） | 默认 0 的测试；显式 1 的重试用例 | P2 |
| E10 顺序与时间假设 | 2 分 | 改判 N/A：无回调/队列/乱序投递；不按 `new Date()` 排事件 | §3 | P2 |

**锁与崩溃一致性（P0 细节）**

- `src/core/lock.ts`：`acquire(path, {waitMs=2000, staleMs=10min, breakStale=false})`；`wx` 创建；已存在时读内容：同 host 且 pid 存活 → 等到 `waitMs`；否则视为陈旧。`finally unlink`；错误信息带锁路径和 `--break-lock` 提示。
- `evidence add`：`--force` 时先把旧文件 `rename` 成 `<name>.bak-<runId>`，索引写成功后再删；索引失败则恢复旧文件。新文件失败路径保留现有“删掉新文件”的回滚。
- `evidence verify`：只读检查，`--fix` 只重建索引；不删除任何证据文件，避免“修复”变成二次破坏。
- 并发测试：两个子进程同时 `add` 同名/不同名证据，断言索引条数 = 2 或冲突退出 2，绝不丢条目。

### 2.4 发布与流程（L 35.0 / P 46.9，权重 2 / 1）

| 条目 | 现状 | 办法 | 验收 | 批次 |
|---|---|---|---|---|
| L11 CI 信任边界 | 0 分；无 `.github/` | `.github/workflows/ci.yml`：push main + PR；`npm ci` → `typecheck` → `test` → `build` → `npm audit`；Node 24；`permissions: contents: read`；不在 PR 上跑 gate | 首次 push 后 Actions 绿（需 push，见“未验证”） | P0 |
| L12 制品追溯 | 1 分；版本 0.0.1 | `package.json` → `0.1.0`；`npm run build` 写 `dist/build-info.json`（version/commit/dirty/builtAt/node）；`flow version --json` 带 build 信息；`CHANGELOG.md` + tag | `version --json` 有 commit；`npm pack --dry-run` 含 build-info | P1 |
| L1 环境一致 | 1 分；无生产 | `.nvmrc` = 24；README 写 Node ≥ 24；CI 固定 24；`engines` 已有 | 三处一致；CI 用 24 | P0 |
| L10 变更管理 | 2 分；无正式审批 | **接受**：本地工具，回执 + 台账 + tag 已够；把“无审批”写进 DESIGN 风险 | — | 接受 |
| P4 缺陷跟踪 | 1 分；无 issue | `.github/ISSUE_TEMPLATE/bug.yml` + 用 issue 记录缺陷；不建系统 | 模板存在；首个审计发现登记 | P2 |
| P5 事故复盘 | 0 分；无记录 | `docs/engineering/review/复盘-模板.md`；用本次“审计证据复核”做第一篇（不虚构事故） | 有记录、有行动项 | P2 |
| P6 技术债 | 2 分；无台账 | `docs/TECH-DEBT.md`：只登记本次“接受不修”的项（D12、L10、N7、E10 等）+ 来源审计 ID + 季度复核 | 5—8 条，均有来源与复核日 | P2 |
| P7 风险例外 | 1 分；无登记 | `docs/engineering/risk-exceptions.md`：ID/风险/理由/补偿控制/到期/复核人；先登 3 条（gate 执行面、单人维护、无异地/离线备份） | 3 条均有到期日 | P2 |
| P8 审计闭环 | 2 分；刚建立 | `flow audit status`：上次报告 HEAD vs 当前、下次复核日、过期提醒；AGENTS 写季度节奏 | `audit status --json` 输出 drift | P2 |

> CI 的安全注意：CI **不跑 gate**，因为 `gate.json` 在 PR 里可改，等于让 PR 执行任意命令；CI 也不注入任何密钥。等有发布流水线时再单独设计。

### 2.5 数据可靠性（C 53.6，权重 15）

| 条目 | 现状 | 办法 | 验收 | 批次 |
|---|---|---|---|---|
| C10 备份 | 2 分；只有 git 历史 | `npm run backup`：`git bundle --all` + 未跟踪文件 tar + sha256 + manifest，输出到 `.backups/`（gitignored）；每月/每次 tag | 产出 bundle 与 manifest；`git bundle verify` 通过 | P0 |
| C16 完整恢复链 | 1 分；无演练 | `npm run restore:drill`：bundle 克隆到临时目录 + `doctor --json` + `audit check --strict` + 可选 `npm test`；记录耗时（实际 RTO） | 演练日志入库；第二次演练后考虑 3 分 | P0 |
| C4 并发写 | 2 分；evidence 无锁 | 见 I2 | 并发用例 | P0 |
| C13 时区 | 2 分；本地时区 | 策略：`ranAt` 用 UTC ISO；`date` 只做本地文件命名；跨零点行为写进 DESIGN + 测试 | `TZ` 两值测试一致 | P1 |
| C1 约束兜底 | 2 分；无 DB | 文件即数据库：所有落盘 JSON 写入前过现有校验器（task/receipt/evidence/config），读入时也校验；补“坏 JSON 被拒”用例 | 注入坏 JSON 被拒且不落盘 | P1 |
| C3 / C9 | 3 分 | **保持**：原子写 + 单一模型 + 契约测试 | — | 保持 |

**备份/恢复的硬规则**（来自项目经验）：**“备份恢复不回来 = 等于没有备份”**。只写备份脚本不算完成；必须有至少一次真实恢复演练，并把演练耗时、校验结果写进 `docs/engineering/evidence/`。

### 2.6 测试与文档（M 69.2 / N 61.1，权重 3 / 1）

| 条目 | 现状 | 办法 | 验收 | 批次 |
|---|---|---|---|---|
| M13 覆盖口径 | 1 分；无覆盖率 | `npm run test:coverage`（Node 24 原生，无新依赖）；已实测基线 **行 90.17 / 分支 71.94 / 函数 96.20**；阈值先设 88/70/94（略低于基线）；CI 跑 | `test:coverage` 通过；低于阈值 exit 1 | P1 |
| M8 性能与安全测试 | 1 分；无专项 | `tests/security.test.ts`：topic 注入 `..`/`:`/超长、证据名边界、gate 配置类型、JSON 注入；`tests/perf.test.ts`：2000 条索引 list 截断、`audit score` 时限 | 新用例全绿；不引入 flaky 计时 | P1 |
| M10 手工证据 | 1 分；无清单 | `docs/engineering/evidence/手工验收清单-模板.md`：场景/步骤/期望/证据/结论；交付记录引用 | 模板 + 一份实例 | P2 |
| N3 运维手册 | 1 分；无手册 | `docs/RUNBOOK.md`：安装/升级/回滚、锁卡住、索引损坏、gate 超时、备份恢复、审计重跑 | 命令可复制执行 | P1 |
| N9 文档现行性 | 3 分；实际有漂移 | 修 DESIGN（`run` 段落、行数表、坏表格行）、README（kit v4.4 → 引用 `.flow.json`）；行数表改为“见源码”或由脚本校验；`scripts/check-docs.mjs` 校验 kit 版本三处一致；CI 跑 | `npm run docs:check` 通过 | P0 |
| N7 知识单点 | 2 分；单人维护 | **接受**：用 RUNBOOK + DESIGN + AGENTS 降单点；不虚构第二人 | — | 接受 |
| D6 死代码 | 2 分；无扫描 | 开 `noUnusedLocals/noUnusedParameters`（先修警告）；删除 `src/core/task.ts` 兼容层，调用点迁到 `task-package.ts` | `typecheck` 0 警告；测试全绿 | P2 |
| D8 日志 | 1 分；只有 stdout/stderr | 运行台账即结构化日志；可选 `FLOW_LOG=jsonl` 输出到 stderr；默认不刷屏 | 日志含 runId/命令/耗时 | P0 |
| D12 复杂度热点 | 2 分；`cli.ts` 1530 行 | **接受 2 分**：标准明确“<2 万行可只到 2”，不为指标拆文件；把这条写进 `TECH-DEBT.md` | — | 接受 |
| A7 列表语义 | 2 分；无分页 | 同 H4：`--limit/--all` + `total/truncated` | 同 H4 | P1 |
| A8 时间字段 | 2 分；无约定 | 同 C13：字段语义表（UTC/本地、是否可排序）写进 DESIGN | 文档 + 测试 | P1 |

### 2.7 明确不做（避免“为分数造机制”）

| 不做 | 理由 |
|---|---|
| Prometheus / OTel / APM / SLO 看板 | 本地 CLI 没有常驻采集端；运行台账 + bench 足够覆盖 F3/F7/F8 的等价控制 |
| 登录 / 角色 / 多租户 | 能力不存在，正确动作是 N/A + 理由；补一套假认证只会增加攻击面 |
| 拆 `src/cli.ts` | D12 在 <2 万行项目可记 2 分（标准原文）；拆了只多维护成本 |
| 自动重试 | 确定性文件操作重试会拖长错误；仅 `gate` 步骤可选、默认 0 |
| 提交 `dist/` | 现有发布方式是 `prepack` 构建；改为 build-info + tag 追溯，不回退到提交产物 |
| `ledger` 命令 | DESIGN §17.5 已暂缓；先用 Markdown 登记（风险/债务/缺陷），有真实状态机需求再启动 |
| 为 N9 写“文档自动生成” | 只校验稳定的版本不变式；行数等易漂信息从 DESIGN 移除 |

## 3. 24 条未验证：逐条处置

| 条目 | 主题 | 处置 | 依据 / 补证动作 |
|---|---|---|---|
| G1 | 认证 | **N/A** | 本地单用户 CLI，无登录、无网络入口 |
| G2 | 授权 | **N/A** | 无多用户/角色/资源授权模型 |
| G3 | 权限时效 | **N/A** | 无会话/令牌，故无时效 |
| G5 | XSS | **N/A** | 无 HTML/前端渲染；输出为终端与 Markdown |
| G6 | CSRF/CORS | **N/A** | 无 HTTP 服务、无 Cookie/Session |
| G7 | 上传与 SSRF | **N/A** | 无上传、无出站请求；gate 只执行本地命令 |
| G12 | 滥用防护 | **N/A** | 无网络入口/租户；本地边界由 OS 权限决定 |
| G15 | 越权用例化 | **N/A** | 无越权面；用例无处落地 |
| G16 | 导出与内容安全 | **补证** | 检查 handoff/brief/audit 导出内容、证据名边界、`--force` 备份 |
| H2 | N+1 | **N/A** | 无 SQL/远程查询；文件读取单次 O(n) |
| H3 | 查询计划 | **N/A** | 无数据库 |
| H5 | 缓存 | **N/A** | 无缓存层；每次读文件 |
| H6 | 批处理 | **N/A** | 无批量作业/队列；命令逐条处理 |
| H7 | 前端性能 | **N/A** | 无前端（J 维整维 N/A） |
| H9 | 连接数 | **N/A** | 无连接池/网络连接 |
| H11 | 持续负载 | **N/A** | 无长驻服务 |
| I1 | 非法转移 | **补证** | `auto` 状态为纯函数派生；补非法输入/跳步用例 → 3 |
| I5 | 消息语义 | **N/A** | 无消息队列/投递语义 |
| I6 | 双写 | **补证** | evidence 文件+索引双写；verify/回滚/并发用例 → 2—3 |
| I7 | 统计漂移 | **N/A** | 无缓存统计；分数每次从证据重算 |
| I8 | 定时任务重叠 | **N/A** | 无定时任务；CI 由平台调度 |
| I9 | 跨服务事务 | **N/A** | 无服务/远程调用 |
| I11 | 长任务所有权 | **补证** | gate 步骤有 timeout；运行台账记录发起者可作所有权证据；补超时杀进程用例 → 2 |
| N8 | 凭证交接 | **N/A** | 无凭证；`git grep` 证明无 `.env`/key/token |

> 结论：**20 条 N/A + 4 条补证**，不是“24 条都没做”。改判不是提分捷径：只改判不改工程，总分约 53（仍 D）；见 §5.1。

## 4. 实施顺序

### P0（先做：停止产生坏证据）

1. **CI 骨架**：`.github/workflows/ci.yml` + `.nvmrc` + `deps:check`。
2. **文档止血**：修 DESIGN/README 漂移 + `scripts/check-docs.mjs`。
3. **运行台账**：`runs.jsonl` + `runId` + `flow log`（含 `--stats`）+ gate 接入。
4. **锁**：`src/core/lock.ts`，lesson/evidence 共用，陈旧锁与 `--break-lock`。
5. **证据一致性**：`--force` 备份/回滚 + `flow evidence verify`。
6. **备份恢复**：`npm run backup` + `npm run restore:drill`，实际跑一次并归档。

**P0 退出标准**：`npm run check` 绿；连续两次 gate 在 `runs.jsonl` 有记录；两个并发 `evidence add` 不丢条目；恢复演练日志存在；`docs:check` 绿；CI 文件就位（远端运行待 push 验证）。

### P1（让状态可见、可复现）

7. **性能基线 + 预算**：`scripts/bench.mjs` + `docs/engineering/evidence/perf-*.json`。
8. **覆盖率**：`npm run test:coverage` + 阈值 + CI。
9. **安全/性能测试**：`tests/security.test.ts`、`tests/perf.test.ts`。
10. **列表上限**：evidence/lesson `--limit/--all` + `total/truncated`。
11. **RUNBOOK**：安装/升级/回滚/锁/索引/gate/恢复/审计。
12. **版本与制品**：0.1.0 + `dist/build-info.json` + CHANGELOG + `version --json`。
13. **doctor D7**：最近 gate 与当前 HEAD 一致性；时区/时间字段策略。

**P1 退出标准**：bench 基线可重复；覆盖率过阈值；200 条夹具 list 正确截断；`version --json` 有 commit；RUNBOOK 命令实际执行过。

### P2（补证、复核、治理）

14. **审计工具**：`flow audit mark`（写 evidence，校验 id/reason/score）、`audit brief --missing`、`audit status`（drift + 复核日）。
15. **适用性复核**：按 §3 改判 20 条、补证 4 条；重跑 `audit check --strict` / `audit score`。
16. **治理台账**：风险例外、技术债、issue 模板、复盘模板（+ 一篇真实复盘）。
17. **小清理**：`noUnusedLocals`、删 `task.ts` 兼容层、可选 gate `retries`。
18. **重审**：更新审计报告 `verified_against` 与分数，状态从 PROVISIONAL 改为 FINAL。

**P2 退出标准**：`audit check --strict` 0 缺失；`audit score` 重新计算并写报告；四类台账各有第一条记录；重审结论经人复核。

## 5. 汇总

### 5.1 预估分数（粗算，需重审）

| 场景 | 动作 | 预估总分 | 等级 |
|---|---|---:|---|
| 现状 | — | **43.6** | D |
| 只改判 | 20 条 N/A 改判，不做工程 | ~53 | D |
| P0 + P1 + 4 条补证 | 台账/锁/CI/备份/指标/覆盖/手册，不改判 | ~58—62 | D 上沿 |
| P0 + P1 + P2 + 重审 | 再加适用性复核、审计工具、治理台账并重审 | **~68—72** | C 门槛上下 |

- 关键事实：**不改判时，24 条未验证的 0 分一直在分母里**，G/H/I 很难上 40，总分天花板约 62；改判 + 补证才可能摸到 C（68）。
- 这不是分数游戏：N/A 必须有理由和复核日期；4 条补证必须真做；否则重审不会认。
- 六条封顶本轮不命中；若未来对外发布（npm/GitHub Release），R6 类“发布无记录”会开始适用，届时用 build-info + tag + CI 证据覆盖。

### 5.2 成本与收益

| 批次 | 内容 | 粗估 | 真实收益 |
|---|---|---:|---|
| P0 | 6 项 | 3—4 人日 | 失败可追溯、并发不丢数据、备份可恢复、CI 兜底 |
| P1 | 7 项 | 3 人日 | 性能/覆盖有基线，列表有上限，升级有手册 |
| P2 | 5 项 | 2—3 人日 | 审计可复核、N/A 有依据、治理有台账 |
| 重审 | 1 次 | 0.5—1 人日 | 报告从 PROVISIONAL 到 FINAL |

> Agent 执行可压缩墙钟时间，但**恢复演练、重审判断、N/A 口径确认**不能省。

### 5.3 风险与对策

| 风险 | 对策 |
|---|---|
| 锁改动改变 lesson 现有行为（原本立即 exit 2） | 默认等待 2s，保留 `--no-wait` 旧行为；补行为测试与 RUNBOOK |
| 运行台账含命令/路径，可能带敏感信息 | 不记录环境变量；DESIGN 写明“不要把密钥写进 `gate.json`”；台账在 git 中可审 |
| CI 跑 gate 会执行 PR 改的配置 | CI 不跑 gate；`permissions: contents: read`；不注入密钥 |
| JSON 加字段被插件误读 | 只增不改；DESIGN §17.3 记录新增字段；契约测试覆盖 |
| `docs:check` 误报 | 只校验版本等稳定不变式；行数等易漂信息从文档移除 |
| N/A 改判被质疑“刷分” | 每条写理由 + 180 天复核日；`audit mark` 强制 reason；重审由人确认 |
| 备份脚本成功但恢复失败 | 强制 `restore:drill` 才算完成；记录实际 RTO；两次演练后再提高评分 |

### 5.4 需要你拍板的 3 件事

| # | 选择 | 选项 | 建议 |
|---|---|---|---|
| 1 | 20 条 N/A 是否改判 | A 接受并写入理由（推荐） / B 不改判、只补 4 条（分数上限 ~62） / C 整维 N/A（反对） | **A**：这是范围声明，不是提分；每条带理由与复核日 |
| 2 | CI 与分支保护 | A 只加 CI 文件 / B CI + 开启 main 分支保护（推荐） / C 暂不做 | **B**：CI 绿了才有“失败有人知道”；分支保护在 GitHub 设置里人工开 |
| 3 | 版本号 | A 0.1.0（推荐） / B 1.0.0 / C 保持 0.0.1 | **A**：有 JSON 契约和 339 条测试，够 0.1；1.0 等发布流程稳定 |

### 5.5 agent 自决（不占用你的决策）

- 锁等待 2s、陈旧 10min、`--break-lock` 的文案与退出码。
- `runs.jsonl` 字段名、保留 500 条/365 天、`flow log prune` 的默认值。
- 列表默认上限 100、`total/truncated` 的 JSON 字段名。
- 覆盖率阈值 88/70/94、bench 的采样次数与 P95 目标。
- N/A 的 180 天复核日期、风险/债务台账的字段与编号前缀。
- 文档检查只覆盖 kit/package 版本一致性，不追求全文解析。

## 6. 未验证

- **CI 未实际运行**：文件可以本地审阅，但要 push 后才知道 GitHub Actions 是否绿；本方案不 push。
- **恢复演练未执行**：P0 内完成；在演练前，C10/C16 仍是计划状态，不算已完成。
- **预估分未重审**：§5.1 是按条目假设的粗算，不是 `audit score` 的输出。
- **未在 Linux/Windows 验证**：与审计同一限制；锁、路径、CI 的跨平台行为未测。
- **N/A 口径未与你确认**：§3 是建议，改判需你或复审人确认；确认前报告仍是 PROVISIONAL。
- **`npm audit` 在 CI 网络下的行为未验证**：本地已跑出 0 漏洞。
- **未做真实多进程压测**：并发测试只覆盖两个 `evidence add`，不是长期并发。

## 附录 A：报告“建议的修复顺序”对照

| 报告建议 | 本方案 | 调整 |
|---|---|---|
| 1. 给 gate 加白名单/超时/审计留痕 | 2.1/2.2：运行台账 + runId + `--dry-run` | 超时已有；白名单/沙箱不做（本地受信配置）；补“历史 + 操作者” |
| 2. 加最小 CI | 2.4 L11 | 采纳；CI 不跑 gate、不带密钥 |
| 3. evidence 索引加锁 | 2.3 I2/E11 | 采纳；并抽出通用锁、补陈旧锁 |
| 4. 列表分页/上限 | 2.3 H4 + A7 | 采纳；默认 100 + `--all` |
| 5. 缺陷与复盘入口 | 2.4 P4/P5 | 采纳；补 P6 技术债、P7 风险例外、P8 审计闭环 |

## 附录 B：验收命令清单（改造后）

```bash
npm run check                 # typecheck + 339 条测试
npm run test:coverage         # 覆盖率过阈值
npm run deps:check            # npm audit + outdated
npm run docs:check            # kit/package 版本一致
npm run bench                 # 性能基线在预算内
node src/cli.ts doctor --json # doctor 含 D7（gate vs HEAD）
node src/cli.ts gate --dry-run
node src/cli.ts log --stats --json
node src/cli.ts evidence verify
node src/cli.ts version --json   # 含 build-info
npm run backup && npm run restore:drill
node src/cli.ts audit check --strict
node src/cli.ts audit score --json
node src/cli.ts audit status --json
```
