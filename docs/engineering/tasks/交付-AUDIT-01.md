---
title: 交付记录 AUDIT-01
doc_type: record
status: READY_FOR_REVIEW
owner: 主会话（兼施工）
last_verified: 2026-10-26
verified_against: 9f1b83f + worktree
---

# 交付记录：AUDIT-01 审计自动化 MVP

## 一句话结果

新增 `flow audit init/brief/check/score`：按审计清单生成 187 条计划、按维度出任务书、校验证据 JSON，并复用现有 `score` 算分；判断与取证仍由人/模型完成。

## 变更文件

- `src/core/audit.ts`
- `src/commands/audit.ts`
- `src/cli.ts`
- `tests/audit.test.ts`
- `AGENTS.md`
- `README.md`
- `docs/DESIGN.md`
- `docs/engineering/tasks/AUDIT-01.task.json`
- `docs/engineering/tasks/任务书-AUDIT-01.md`
- `docs/engineering/tasks/AUDIT-01.task.json`
- `docs/engineering/tasks/任务书-AUDIT-01.md`

## 逐条判据结论

| 判据 | 结论 | 证据 |
|---|---|---|
| AU1 | 通过 | `audit init --json` 生成 plan.json：187 条、16 维、标准 v1.1、标准/清单 sha256；evidence.json 含 187 条 `unverified` 骨架 |
| AU2 | 通过 | `audit brief --dimension=G --json` 输出 G 维任务书，含 G1……G16、187 分母与取证要求 |
| AU3 | 通过 | `audit check` 拒绝未知 ID（Z99）、分数 9、有分无证据；`--strict` 在 187 条缺失时退出 1 |
| AU4 | 通过 | `audit score` 复用 `score`；未取证骨架输出 total 0、coverage 0、grade D，不伪造分数 |
| AU5 | 通过 | `npm run check` exit 0，339/339；`audit` JSON 均带 schemaVersion=1 |

## 验证证据

- `node --test tests/audit.test.ts`：exit 0，5/5（init/brief/check/strict/score）。
- `node src/cli.ts audit init --dir=/tmp/... --scope=smoke --json`：exit 0，totalItems=187，dimensions=16。
- `node src/cli.ts audit brief --dir=/tmp/... --dimension=G --json`：exit 0，markdown 含 `G1 认证`、`187 条`、`安全`。
- `node src/cli.ts audit check --dir=/tmp/... --json`：exit 0，provided=0，missing=187；`--strict` exit 1。
- `node src/cli.ts audit score --dir=/tmp/... --json`：exit 0，total=0，coverage=0，grade=D。
- 先红：`node src/cli.ts audit check --strict` exit 1（187 条缺失）。后绿：`node src/cli.ts audit check` exit 0（格式通过，缺条目不计错误）。
- `npm run check`：exit 0，339/339。

## 未验证

- 未对真实项目完成 187 条逐条取证；本次只验证工作流与格式约束，不声称审计结论。
- 未做自动代码探针（如密钥扫描、依赖审计）；当前只提供计划、任务书、校验与评分。
- 未在 Windows/Linux 验证。

## 本次发现

- 触发信号：模型要按启动包做审计，但只有 `score`，缺“按 187 条组织取证”的入口。
- 一句话结论：审计自动化的第一步不是替人打分，而是把 187 条分母、证据指针和未验证状态固定下来。
- 证据：`src/core/audit.ts` 的 `validateAuditEvidence` 与 `tests/audit.test.ts`。
- 适用范围：所有按启动包审计清单做审计的项目。
- 失效条件：清单条目格式或评分证据契约变更时需同步。
- 复核日期：2026-11-01。

## 建议

下一步可做“按维度自动生成审计任务包并交给子 agent”，但仍需人复核；机械探针只覆盖可重复项，不替代判断。

## 经验系统交付检查

- 适用经验：无命中。
- 采用/未采用：无。
- 新增经验/知识/规则候选：审计自动化先固定分母与证据，再谈分数。
