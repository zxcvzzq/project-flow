---
title: P0C-02 brief（任务书生成 + 经验注入）
doc_type: task
status: READY
owner: 施工子 Agent E
reviewer: 主会话
last_verified: 2026-10-24
verified_against: f807d5d
risk: L2
---

# 任务单 · P0C-02 brief

## 基本信息

- 标题：实现 `brief`——按任务包生成子 agent 任务书，注入角色卡与经验 top-3
- 主责 Agent：施工子 Agent E
- 审查人：主会话（非实现者）
- 状态：READY
- 验证等级：L2（生成文档 + 输入解析）
- 需求 ID：DESIGN §5.4、§8、§6.2；D7/D8
- 来源：P0-c
- 依赖：P0C-01 的 `src/core/config.ts`（只读复用；若 D 尚未交付，先按任务书契约实现/等待）
- 允许修改路径：`src/core/brief.ts`（新建）、`src/commands/brief.ts`（新建）、`src/cli.ts`（只加命令接线与帮助）、`tests/**`、`docs/engineering/tasks/交付-P0C-02-brief.md`、`docs/engineering/role-cards/**`（可选过渡草稿）
- 禁止修改路径：`src/commands/{scaffold,index,check-return,doctor}.ts`、`src/core/{config,rules,receipt,frontmatter,sections,glob,task,findings}.ts`、`src/kit.ts`、`package.json`、`package-lock.json`、`tsconfig.json`、`docs/kit/**`、`docs/DESIGN.md`、`README.md`、已有任务书/交付记录
- 共享资源：单任务；只读 `src/core/config.ts`
- 预计工作量：1 天

## 施工自检（开工前必答，5 行）

- 权限与范围：不适用——本地 CLI，无鉴权入口；只读输入，写 `--out` 指定文件。
- 事务与副作用：默认只输出 stdout；`--out` 写文件，已存在时需 `--force`。
- 幂等与并发：同输入同输出（逐字一致）；不写时间戳、不随机排序。
- 拒绝路径：任务包 JSON 坏/必填缺失 → 2；`--out` 已存在且无 `--force` → 2；`--role-card` 指向不存在文件 → 2；未知标志 → 2。
- 红线自检：R1—R6 均不适用。

## 目标与非目标

- 目标：把「手写 40 行任务书 × N 遍」变成一条命令；同输入同输出。
- 非目标：不拆任务、不决定派给谁、不自动检索经验库（v0.1 由任务包给候选）、不写启动包。
- 背景：12 份审计任务书同构，7 个字段重复 12 遍（DESIGN §5.4/§8）。

## 工作项

### 1. CLI 契约

```bash
node src/cli.ts brief --task=<任务包.json> [--role-card=<角色卡.md>] [--out=<文件>] [--force]
```

- `--task` 必填；`--role-card` 可选：缺省时尝试 `<kit>/08-角色卡/<role>.md`（从 `.flow.json` 读 kit；读不到不报错，只警告“无角色卡”）。
- `--out` 可选：给则写文件（已存在需 `--force`），否则写 stdout。
- 退出码：0 成功；2 用法/读取/解析错误（不打印堆栈）。

### 2. 任务包 v0.1（输入）

```jsonc
{
  "id": "P0A-01",
  "title": "工具链与类型检查",
  "role": "builder",                       // auditor | builder | reviewer | ops
  "objective": "接入类型检查并修正 engines/bin",
  "non_goals": ["不修类型错误", "不引入 lint"],
  "repo": { "path": "/abs/repo", "head": "f807d5d" },
  "access": {
    "read_only": false,
    "allowed_paths": ["package.json", "tsconfig.json"],
    "forbidden_paths": ["src/commands/**"]
  },
  "required_reading": [
    { "path": "07-基准/基准-软件工程质量标准-v1.0.md", "section": "§1.1 打分锚点" }
  ],
  "risk": "L2",
  "criteria": [
    { "id": "A1", "statement": "运行时依赖为空", "evidence": "npm pkg get dependencies" }
  ],
  "red_lines": ["R1", "R6"],
  "output_schema": {
    "columns": ["判据", "结论", "证据"],
    "sections": ["改动文件", "验证证据", "未验证", "经验系统交付检查"],
    "max_words": 1500
  },
  "review": { "reviewer": "主会话", "level": "L2" },
  "experience": {
    "candidates": [
      { "id": "L-001", "hit": "role=builder", "rule": "静默回落等于事故", "why": "两次参数 bug 都源于静默", "evidence": "DESIGN §10.1" }
    ],
    "rejected": [{ "id": "L-007", "reason": "误命中" }],
    "added": [{ "id": "L-020", "reason": "机器未覆盖" }]
  },
  "plan_version": 1
}
```

- 必填：`id`、`role`、`objective`、`criteria`（非空，每条 `id`）。
- `experience.candidates` 超过 3 条时只取前 3 条，并在警告里说明“截断到 top-3”。
- `experience.candidates` 为空时，输出必须写“无命中”，不能留空。

### 3. 输出（Markdown）

固定顺序，逐字可复现：

1. front matter：`title: 任务单 · <id>`、`doc_type: task`、`status: READY`、`owner: 待分配`、`reviewer`（任务包或“待指定”）、`verified_against`（`repo.head` 或“待填”）、`risk`；
2. `# 任务单 · <id> <title>`；
3. 基本信息（角色/审查人/仓库与 HEAD/允许与禁止路径）；
4. 目标与非目标；
5. 工作项（`criteria` 逐条展开为可执行项，或留模板）；
6. 验收判据表（`ID | 可观察结果 | 证据`）；
7. 施工自检 5 行（模板，留空待填）；
8. 经验注入：`candidates` top-3，每条三行——一句话规则 / 为什么 / 证据；`rejected` / `added` 若有；为空写“无命中”；
9. 角色卡（若提供）：整段原样放在 `## 角色卡（<path>）` 下；
10. 红线自检、输出 schema、验证计划、交付方式。

- 不写当前时间；`verified_against` 只来自任务包。
- 同一输入两次输出必须逐字一致。

### 4. 角色卡

- 只做**整段引用**，不解析其内部结构（v0.1）。
- `--role-card` 指向不存在文件 → exit 2；缺省且 kit 里没有 → warning，不失败。
- 目录 `docs/engineering/role-cards/` 仅用于过渡草稿；`brief` 不默认读它（保持单一来源）。

## 验收判据

| ID | 可观察结果 | 验证方法 | 通过条件 |
|---|---|---|---|
| E1 | 合法任务包生成完整任务书 | 夹具 + stdout | 含 front matter 与 10 个固定节 |
| E2 | 同输入同输出 | 连跑两次 diff | 逐字一致 |
| E3 | 经验 top-3 | 夹具 4 条候选 | 只出前 3 条 + 截断警告 |
| E4 | 无经验 | 候选为空 | 输出“无命中” |
| E5 | 角色卡引用 | `--role-card` 夹具 | 整段出现在输出 |
| E6 | 角色卡缺失 | 指向不存在文件 | exit 2，路径与修法 |
| E7 | `--out` 写文件 | 新文件 | 文件内容 = stdout |
| E8 | `--out` 已存在无 `--force` | 已存在文件 | exit 2，原文件不变 |
| E9 | 非法任务包 | 缺 id/criteria/坏 JSON | exit 2，无堆栈 |
| E10 | 全量闸门 | `npm run check` | 52 + 新增全绿 |
| E11 | 边界 | `git status --short` | 只允许路径 |

## 风险与兼容性

- 权限/隐私/安全风险：只读本地文件；不联网。
- 副作用：只写 `--out` 指定文件。
- 兼容性：新增命令；`src/cli.ts` 只接线。
- 回滚：删文件与 CLI 分支。
- 红线：不适用。

## 文档影响

README/DESIGN 命令表由主会话验收后同步；帮助文本由 E 更新。

## 验证计划

- 静态：`npm run typecheck`
- 单元/集成：夹具 + CLI 子进程
- 负向：E6/E8/E9
- 未验证：其他 OS、安装态

## 交付方式

- 交付记录：`docs/engineering/tasks/交付-P0C-02-brief.md`（front matter，`verified_against: f807d5d`）
- 交给主会话审查；**不要 git add/commit/push**

## 经验与知识检索

- 相关：DESIGN §5.4/§8；D7/D8；L-001/L-002
- 采用：经验为空必须写“无命中”；同输入同输出。
- 需要验证：无

## 交付与恢复

- 失败尝试记录：如有
- 当前 HEAD：`f807d5d`
- 无新增写“无新增”。

## 复核修订（2026-10-24，主会话）

- 未发现阻断；`brief` 未实现“启动包版本不符 exit 2”（DESIGN §5.4）。v0.1 由 `doctor` 负责版本漂移，`brief` 在缺省角色卡缺失时只警告。
- 角色卡仍以启动包 `08-角色卡/` 为唯一来源；本机不存在，真实运行告警并生成无角色卡的任务书。
- 审查记录见 [`../review/审查-P0C-2026-10-24.md`](../review/审查-P0C-2026-10-24.md)。
