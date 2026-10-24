---
title: P0B-01 check-return v0.1（形式校验）
doc_type: task
status: READY
owner: 施工子 Agent C
reviewer: 主会话
last_verified: 2026-10-24
verified_against: d1a0b98
risk: L2
---

# 任务单 · P0B-01 check-return v0.1

## 基本信息

- 标题：实现 `check-return`——按任务契约校验交付记录（只查形式）
- 主责 Agent：施工子 Agent C
- 审查人：主会话（非实现者）
- 验收人：主会话
- 状态：READY
- 验证等级：L2（新增命令与输入解析，涉及不可信 Markdown 输入）
- 需求 ID：DESIGN §5.3、§7；D3；D5「不静默」
- 来源施工目标 / 总计划 ID：P0-b
- 本任务对应的 Outcome ID：P0-b
- 依赖任务 / 契约：P0A-01/02 已完成（HEAD `d1a0b98`）；无并行任务
- 允许修改路径：`src/core/**`（新建）、`src/commands/check-return.ts`（新建）、`src/cli.ts`（只加命令接线与帮助文本）、`tests/**`、`docs/engineering/tasks/交付-P0B-01-check-return.md`
- 禁止修改路径：`src/commands/scaffold.ts`、`src/commands/index.ts`、`src/kit.ts`、`package.json`、`package-lock.json`、`tsconfig.json`、`docs/kit/**`、`docs/DESIGN.md`、`README.md`、已有的 P0A 任务书与交付记录
- 共享资源与隔离方式：单任务，无并行写者
- 预计工作量与关键路径影响：1—1.5 天；P0-b 的唯一实现任务

## 施工自检（开工前必答，5 行）

- 权限与范围：不适用——本地 CLI，无鉴权入口；本命令只读文件，不写业务数据。
- 事务与副作用：无写入；不修改被检查的仓库。
- 幂等与并发：纯读；同一输入重复执行结果一致；不依赖时间。
- 拒绝路径：非法参数/读不到任务包/回执不是 Markdown/JSON 解析失败 → 退出 2，给出路径与修法；检查不过 → 退出 1。
- 红线自检：R1—R6 均不适用（无账号/数据/生产/备份/事务/发布），理由见「风险与兼容性」。

## 目标与非目标

- 目标（一句话）：把「回执交回来能不能收」里**机器能查的部分**变成一条命令。
- 非目标：不判断结论是否成立、不判断证据真假、不自动修文件、不写 `--json` 以外的输出格式、不实现 `brief`。
- 背景：DESIGN §7 定了 10 条规则；v0.1 先做 8 条机械可查项，CR-03（证据分级）与 CR-10（建议与结论分离）留给人抽样，文档里写明。

## 工作项

### 1. CLI 契约

```bash
node src/cli.ts check-return --task=<task.json> --receipt=<交付.md> [--repo=<目录>] [--json]
```

- `--task` 必填，JSON；`--receipt` 必填，Markdown；`--repo` 默认当前目录。
- 退出码：`0` 无 error（warning 不影响）· `1` 有 error · `2` 用法/读取/解析错误。
- `--json`：stdout 只输出一个 JSON 对象；人类可读模式下结果写 stdout、诊断写 stderr。
- 非法参数、未知标志、缺值、文件不存在、JSON 解析失败：退出 2，不打印堆栈。

### 2. 任务包 v0.1（输入 A）

```jsonc
{
  "id": "P0A-01",
  "title": "工具链与类型检查",
  "criteria": [
    { "id": "A1", "statement": "运行时依赖为空" }
  ],
  "allowed_paths": ["package.json", "docs/engineering/**"],
  "forbidden_paths": ["src/commands/**"],
  "reviewer": "主会话"
}
```

- `id`、`criteria[].id` 必填；`criteria` 不得为空。
- `allowed_paths` / `forbidden_paths` 用最小 glob：`*` 不跨 `/`，`**` 跨目录，`?` 单字符；精确路径按精确匹配。
- 校验失败（缺字段、类型不对、criteria 空）→ 退出 2，指出字段名。

### 3. 回执解析（输入 B）

Markdown，要求：

1. **front matter**（`---` 包裹）至少含：`title`、`doc_type`、`status`、`owner`、`last_verified`、`verified_against`。
2. 正文按 `^## ` 切节；至少要有 `变更文件`、`验证证据`、`未验证`、`经验系统交付检查` 四节（标题可带前缀/后缀，按包含匹配）。
3. `## 变更文件` 里用反引号列出改动路径（如 `` `src/cli.ts` ``），每行一个或多个。
4. 判据引用：正文里出现任务包的判据 ID（词边界匹配，如 `A1`）。
5. `file:line` 引用：反引号内形如 `path/to/file.ts:42`。
6. 先红后绿：正文同时出现“先红”与“后绿”（或 `exit 1` 与 `exit 0` 各至少一次）。

### 4. 检查规则（v0.1）

| ID | 检查 | 级别 |
|---|---|---|
| CR-01 | front matter 六个必填字段齐全且非空 | error |
| CR-02 | 任务包每条判据 ID 在回执正文出现 | error |
| CR-04 | `## 变更文件` 的路径 ⊆ `allowed_paths`，且不命中 `forbidden_paths` | error |
| CR-05 | 每个 `file:line` 的文件存在、行号在文件行数内 | error |
| CR-06 | 有“先红后绿”记录 | error |
| CR-07 | `未验证` 节有实质内容时，`status` 不得是 `DONE` / `ACCEPTED` / `MERGED` | error |
| CR-08 | `reviewer` ≠ 回执 front matter 的 `owner`（实现者） | error |
| CR-09 | `经验系统交付检查` 节存在且非空（“无新增”也算） | error |

- CR-03（证据分级）与 CR-10（建议单列）**不实现**，在帮助文本与输出摘要里注明“留给人抽样”。
- Findings 结构：`{ rule, severity, message, path?, line?, hint }`；`severity` 为 `error` / `warning`。
- 人类可读输出：每条一行 `[error] CR-04 路径越界：...（修法：...）`，末尾汇总 `errors=N warnings=M`。

### 5. 架构与边界

- 新建 `src/core/`：`frontmatter.ts`、`sections.ts`、`glob.ts`、`findings.ts`、`receipt.ts`、`task.ts`——纯函数，不读 argv、不打印、不退出。
- `src/commands/check-return.ts` 只做 IO 与编排；`src/cli.ts` 只加命令接线与帮助。
- 不引入任何运行时依赖；不引入 YAML 解析库（front matter 只解析扁平 `key: value`）。
- 不修改已有命令行为。

## 验收判据

| ID | 可观察结果 | 验证方法 | 通过条件 | 证据位置 |
|---|---|---|---|---|
| B1 | 正常回执通过 | 夹具 good | 退出 0，errors=0 | 测试 + 交付记录 |
| B2 | 缺 front matter 字段 | 夹具 bad-01 | 退出 1，含 CR-01 | 测试 |
| B3 | 判据未覆盖 | 夹具 bad-02 | 退出 1，含 CR-02 与缺失的判据 ID | 测试 |
| B4 | 路径越界/命中禁止路径 | 夹具 bad-03 | 退出 1，含 CR-04，指出具体路径 | 测试 |
| B5 | `file:line` 不存在/超行 | 夹具 bad-04 | 退出 1，含 CR-05 | 测试 |
| B6 | 无先红后绿 | 夹具 bad-05 | 退出 1，含 CR-06 | 测试 |
| B7 | 有未验证项但 status=DONE | 夹具 bad-06 | 退出 1，含 CR-07 | 测试 |
| B8 | 审查人=实现者 | 夹具 bad-07 | 退出 1，含 CR-08 | 测试 |
| B9 | 经验节缺失/空 | 夹具 bad-08 | 退出 1，含 CR-09 | 测试 |
| B10 | `--json` 输出可解析、字段齐全 | 夹具 good + `--json` | JSON.parse 成功；有 `ok/summary/findings`；退出码符合 | 测试 |
| B11 | 用法/读取/解析错误 | 缺 `--task`、任务 JSON 损坏、回执不存在 | 均退出 2，stderr 含路径与修法，无堆栈 | 测试 |
| B12 | glob 与解析边界 | 单测 | `*` 不跨 `/`、`**` 跨目录、`?` 单字符；CRLF front matter 可解析 | 测试 |
| B13 | 全量闸门 | `npm run check` | 退出 0，既有 12 条 + 新增全绿 | 交付记录 |
| B14 | 无越界改动 | `git status --short` | 只出现允许路径 | 交付记录 |

## 风险与兼容性

- 权限/隐私/安全风险：读取本地文件；不联网、不执行被检查内容。
- 数据迁移/事务/副作用：无。
- API/配置兼容性：新增命令，不改既有命令；`src/cli.ts` 的 USAGE 增加一行。
- 回滚或前向修复方案：删除新命令文件与 CLI 分支即可。
- 红线逐条：R1 无越权面；R2 不引入密钥；R3 无备份；R4 无凭证；R5 无事务写入；R6 无生产环境。

## 文档影响（必填）

| 阶段 | 影响判断 / 需更新文档 | 权威来源 | 责任人 | 完成证据或无需更新理由 |
|---|---|---|---|---|
| 计划前 | README/DESIGN 的命令表要加 `check-return` | DESIGN §5 | 主会话 | 本任务不改 README/DESIGN；验收后由主会话同步 |
| 实现后 | 帮助文本 | `src/cli.ts` | C | USAGE 含新命令 |
| 验证前 | 无生成物 | — | — | — |
| 评审/交付 | 交付记录 | 本任务书 | C | 交付记录文件 |

## 验证计划

- 静态检查：`npm run typecheck`
- 单元测试：`node --test tests/*.test.ts`
- 集成：CLI 子进程跑夹具，断言退出码/stdout/stderr/`--json`
- 负向测试：B2—B9、B11
- 环境限制及未验证项：CR-03/CR-10 不在 v0.1；真实 P0A 交付记录未加 `## 变更文件` 节，暂不作为夹具

## 交付方式

- 分支 / worktree：无，直接改工作区
- 交付记录路径：`docs/engineering/tasks/交付-P0B-01-check-return.md`
- 交给谁审查与验收：主会话
- **不要 `git add` / `git commit` / `git push`**

## 经验与知识检索

- 开工前检索关键词/模块/风险：front matter、glob、退出码、不可信输入
- 相关规则、决策、经验 ID：DESIGN §4.3（输出契约）、§5.3、§7；D3；D5
- 采用或不适用的理由：
  - L-001「静默回落 = 事故」：解析失败必须显式退出 2，不得跳过检查后报“通过”。
  - L-002「先红后绿」：先写 8 个失败夹具测试，再实现。
  - L-003「负向用例必须证明路径真的通到目标行为」：每个 bad 夹具只破坏一条规则，good 夹具必须真的通过全部 8 条（不能靠缺文件跳过）。
- 需要验证的旧知识：无

## 交付与恢复

- 失败尝试记录：如有，记录命令与输出
- 当前状态快照/交接位置：工作区 HEAD `d1a0b98`
- 新增问题/经验/知识/规则 ID：无新增（或如实登记）
- 若无新增，明确写“无新增”。

## 复核修订（2026-10-24，主会话）

- **F1 CR-06 顺序**：改为比较首次出现位置（`先红` < `后绿`，或 `exit 1` < `exit 0`）；绿前红后现在判错。
- **F2 CR-05 符号链接逃逸**：以 `--repo` realpath 为边界，引用先 `realpathSync` 再判界；越界不读文件，内部链接放行。
- **F3 CR-07 状态带括号**：取 status 首个 token（按空白/括号/分号/逗号切分）再判断；`DONE（…）` 与 `DONE` 同判，`DONE_WITH_UNVERIFIED` 放行。
- 复核后测试 52 条全绿；审查记录见 [`../review/审查-P0B-2026-10-24.md`](../review/审查-P0B-2026-10-24.md)。
