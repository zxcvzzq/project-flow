---
title: P0C-03 score（16 维加权与封顶）
doc_type: task
status: READY
owner: 施工子 Agent F
reviewer: 主会话
last_verified: 2026-10-24
verified_against: f807d5d
risk: L2
---

# 任务单 · P0C-03 score

## 基本信息

- 标题：实现 `score`——读证据 JSON，按启动包标准算 16 维加权与封顶
- 主责 Agent：施工子 Agent F
- 审查人：主会话（非实现者）
- 状态：READY
- 验证等级：L2（算术 + 标准文档解析）
- 需求 ID：DESIGN §5.5、§4.3；PRD F4；D5「不静默」
- 来源：P0-c
- 依赖：P0C-01 的 `src/core/config.ts`（只读复用）
- 允许修改路径：`src/core/standard.ts`（新建）、`src/core/score.ts`（新建）、`src/commands/score.ts`（新建）、`src/cli.ts`（只加命令接线与帮助）、`tests/**`、`docs/engineering/tasks/交付-P0C-03-score.md`
- 禁止修改路径：`src/commands/{scaffold,index,check-return,doctor,brief}.ts`、`src/core/{config,rules,receipt,frontmatter,sections,glob,task,findings,brief}.ts`、`src/kit.ts`、`package.json`、`package-lock.json`、`tsconfig.json`、`docs/kit/**`、`docs/DESIGN.md`、`README.md`、已有任务书/交付记录
- 共享资源：单任务；只读 config/kit
- 预计工作量：1 天

## 施工自检（开工前必答，5 行）

- 权限与范围：不适用——本地 CLI，无鉴权入口；只读证据与标准。
- 事务与副作用：无写入；不生成报告文件（只 stdout / `--json`）。
- 幂等与并发：纯计算；同输入同输出；不依赖时间。
- 拒绝路径：证据非法（N/A 无理由、分数越界、未知维度、缺维度）→ 退出 1；标准解析失败/参数错 → 退出 2。
- 红线自检：R1—R6 均不适用。

## 目标与非目标

- 目标：**同证据同分数，可复算**；只算数，不判定。
- 非目标：不给条目打分、不写建议、不判断红线是否命中（只读 `gates[].hit`）、不改标准。
- 背景：16 维、权重、封顶、等级现在靠人算（DESIGN §5.5）。

## 工作项

### 1. CLI 契约

```bash
node src/cli.ts score --evidence=<证据.json> [--standard=<标准.md>] [--json]
```

- `--evidence` 必填；`--standard` 可选，默认从 `.flow.json` 的 `kit.path` 取 `07-基准/基准-软件工程质量标准-v1.0.md`；读不到 → exit 2。
- 退出码：0 计算成功；1 证据非法；2 用法/读取/标准解析失败（不打印堆栈）。
- `--json`：stdout 只输出一个 JSON 对象。

### 2. 标准解析（`src/core/standard.ts`）

从 Markdown 解析，不回落默认值：

1. **版本**：首个 `# ... vX.Y` 取 `vX.Y`。
2. **权重**：`### 1.3 权重（合计 100）` 后的表格，首列形如 `G 安全`，取字母与整数权重；必须 **16 个维度（A—P）** 且 **权重和 = 100**，否则抛错。
3. **等级**：`### 1.4 等级` 表格；支持 `95—100`、`88—94`、`78—87`、`68—77`、`< 68`；等级取首列第二格去掉 `**` 与后续说明（`A+ 满分档` → `A+`）。
4. **封顶**：正文 `总分封顶 69` 取数字；取不到即解析失败。

### 3. 证据 JSON（输入）

```jsonc
{
  "standard": { "version": "v1.0" },        // 可选，不一致只警告
  "items": {
    "G1": { "score": 3, "evidence": "permission.middleware.ts:11" },
    "G2": { "score": 4 },
    "K1": { "na": true, "reason": "无多端" }
  },
  "dimensions": {
    "K": { "na": true, "reason": "无多端" }   // 可选：整维 N/A
  },
  "gates": [
    { "id": "R1", "hit": false, "evidence": "docs/audit/..." }
  ]
}
```

校验（任一不满足 → 退出 1，并指出条目）：

- `items` 必须是非空对象；键首字母必须是 A—P 之一。
- 每项二选一：`score` 为 0—4 的整数，或 `na: true` + 非空 `reason`；不能同时有。
- 每个维度 A—P 必须“有至少一个条目”或 `dimensions.<X>.na=true` + 非空 `reason`；两者同时出现 → 非法。
- `gates[].hit` 必须是布尔；`hit=true` 的条目要在输出里列出。
- `standard.version` 与解析版本不一致 → warning（不影响退出码）。

### 4. 计算与输出

- 维度分：`sum(score) / ((条目数 - N/A 数) * 4) * 100`。
- 某维度 N/A 数 > 条目数 / 3 → 该维度“不评”（剔除权重）。
- 加权分：`维度分 * 权重 / 100`；总分 = `sum(加权分) / sum(参与计算维度的权重) * 100`（无剔除时即加权分之和）。
- 命中任一 `gates[].hit=true` → 总分封顶到标准里的封顶值，并写明命中的 gate ID。
- 等级按标准表：`>=95 A+`、`>=88 A`、`>=78 B`、`>=68 C`、否则 `D`（以解析出的表为准）。
- 分数保留 1 位小数；总分与等级基于**封顶后**的分数。
- 人类可读：16 行表（维度/权重/条目/N-A/实得/维度分/加权分/状态），末尾总分/等级/封顶说明/警告。
- `--json`：

```jsonc
{
  "standardVersion": "v1.0",
  "total": 50.7,
  "grade": "D",
  "capped": false,
  "capValue": 69,
  "hitGates": [],
  "dimensions": [
    { "id": "G", "weight": 20, "items": 15, "na": 0, "gained": 45, "score": 75.0, "weighted": 15.0, "status": "scored" }
  ],
  "warnings": []
}
```

- 不做：不给建议、不改证据、不判断 gate 是否真的命中。

## 验收判据

| ID | 可观察结果 | 验证方法 | 通过条件 |
|---|---|---|---|
| F1 | 16 维正常计算 | 夹具 16 维 | 总分/维度分/加权分与手算一致 |
| F2 | N/A 剔除与 1/3 规则 | 夹具 | N/A 从分母剔除；>1/3 该维“不评”并归一 |
| F3 | 整维 N/A | `dimensions.K.na` | K 不参与，权重归一 |
| F4 | N/A 无理由 | 夹具 | exit 1，指出条目 |
| F5 | 分数越界/非整数 | 夹具 | exit 1 |
| F6 | 未知维度/缺维度 | 夹具 | exit 1 |
| F7 | 封顶 | gates 命中 | 总分 = min(原分, 69)，列出 gate ID |
| F8 | 等级边界 | 95/88/78/68 | 等级按表 |
| F9 | 标准解析失败 | 改坏权重和/删表 | exit 2，指出原因 |
| F10 | `--json` | 正常/封顶 | 形状与数值 |
| F11 | 全量闸门 | `npm run check` | 52 + 新增全绿 |
| F12 | 边界 | `git status` | 只允许路径 |

## 风险与兼容性

- 权限/隐私/安全风险：只读本地；不联网。
- 副作用：无。
- 兼容性：新增命令；`src/cli.ts` 只接线。
- 回滚：删文件与 CLI 分支。
- 红线：不适用。

## 文档影响

README/DESIGN 由主会话验收后同步；帮助文本由 F 更新。

## 验证计划

- 静态：`npm run typecheck`
- 单元/集成：标准解析、计算、CLI、JSON
- 负向：F4/F5/F6/F9
- 未验证：其他 OS、安装态

## 交付方式

- 交付记录：`docs/engineering/tasks/交付-P0C-03-score.md`（front matter，`verified_against: f807d5d`）
- 交给主会话审查；**不要 git add/commit/push**

## 经验与知识检索

- 相关：DESIGN §5.5；D5；L-001/L-002
- 采用：解析失败必须报错，不回落默认权重；N/A 必须有理由。
- 需要验证：标准表解析对全角破折号/加粗的兼容性

## 交付与恢复

- 失败尝试记录：如有
- 当前 HEAD：`f807d5d`
- 无新增写“无新增”。

## 复核修订（2026-10-24，主会话）

- **F13 等级区间校验**：标准等级表原来只存 `min`，不校验连续/覆盖；`88—94` 改成 `90—94` 造空洞仍静默出分。现保存 `min`/`max`，校验「最低 0、相邻 +1、最高 100」，坏表 exit 2。
- 封顶 69 的等级冲突（§1.4 表 C vs §1.5 括注 D）维持按表 C，交付记录已注明，待启动包修正。
- 审查记录见 [`../review/审查-P0C-2026-10-24.md`](../review/审查-P0C-2026-10-24.md)。
