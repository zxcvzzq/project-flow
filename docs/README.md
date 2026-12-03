---
title: project-flow 文档入口
doc_type: index
maintenance_mode: manual
status: active
owner: 维护者
audience: 新成员 + agent
source_of_truth: 本文件（文档入口）；权威内容以各链接文档为准
last_verified: 2026-11-01
verified_against: not-version-bound
---

# project-flow 文档入口

> 这是本仓库文档的唯一总入口：说明先读什么、当前状态在哪、权威来源是什么。
> 工具本身的安装与命令说明见根目录 [README.md](../README.md)；设计与决议见 [DESIGN.md](DESIGN.md)。

## 适用范围

- 读者：接手本仓库的开发者、主会话（reviewer）与 builder 子会话。
- 范围：项目设计、运行手册、技术债、协作模型，以及 `docs/engineering/` 下的任务/证据/审查导航。
- 不包含：启动包规则正文（外部启动包仓库；`docs/kit/` 是只读快照）、业务代码文档。

## 快速导航

| 读者目的 | 先读 | 继续读 |
|---|---|---|
| 理解设计 | [DESIGN.md](DESIGN.md) | [design/协作模型-v1-2026-10-28.md](design/协作模型-v1-2026-10-28.md) |
| 日常操作 / 排障 | [RUNBOOK.md](RUNBOOK.md) | `docs/engineering/` 下的任务/证据/审查 |
| 了解已知债务 | [TECH-DEBT.md](TECH-DEBT.md) | 审查记录与审计证据 |
| 交给 agent 执行 | `docs/engineering/README.md` | 任务单、任务书、交付记录 |
| 核对启动包版本 | [kit/SNAPSHOT.md](kit/SNAPSHOT.md) | `.flow.json` |
| 查本机 Agent/模型/价格 | [已装Agent与模型清单-2026-12-03.md](已装Agent与模型清单-2026-12-03.md) | `models.json` |
| 读者摘要 | [summaries/README.md](summaries/README.md) | 各摘要页（当前为空） |

## 当前状态

- 命令共 17 个（本任务新增 `doc`）；JSON 契约 v1 已冻结；`npm run check` 全量测试通过。
- 文档系统 v1 最小版已接入：`flow doc init` / `flow doc check`，`gate.json` 含 `doc-check` 步骤。
- 摘要层目前只是占位说明，尚未生成摘要；生成器不在 v1 范围。

## 权威来源

| 内容 | 权威来源 |
|---|---|
| 设计 / 决议 | [DESIGN.md](DESIGN.md)（唯一设计入口） |
| 操作步骤 | [RUNBOOK.md](RUNBOOK.md) |
| 技术债 | [TECH-DEBT.md](TECH-DEBT.md) |
| 启动包规则 | 外部启动包仓库；`docs/kit/` 是只读快照 |
| 流程证据 | `docs/engineering/`（任务、证据、台账、审查） |

## 文档检查

```bash
node src/cli.ts doc check --dir=.        # 人类可读
node src/cli.ts doc check --dir=. --json # 机器可读
```

- 纳管清单唯一来源：`docs/.doc-system.json`；本仓库纳管 6 篇（本文、摘要层、DESIGN、RUNBOOK、TECH-DEBT、协作模型）。
- v1 只查 9 项元数据、枚举/日期、`deprecated` 替代目标与本地 Markdown 链接；不查 doc_type 必需章节、不查 generated 三节、不做 legacy LESSON 例外。完整规则仍以启动包 `check-doc-system.py` 为准。
