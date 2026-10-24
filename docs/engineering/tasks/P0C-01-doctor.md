---
title: P0C-01 doctor（配置与契约自检）
doc_type: task
status: READY
owner: 施工子 Agent D
reviewer: 主会话
last_verified: 2026-10-24
verified_against: f807d5d
risk: L1
---

# 任务单 · P0C-01 doctor

## 基本信息

- 标题：实现 `doctor`——检查 `.flow.json`、启动包路径/版本、目录约定、可选索引漂移
- 主责 Agent：施工子 Agent D
- 审查人：主会话（非实现者）
- 状态：READY
- 验证等级：L1（只读检查 + 可选建目录）
- 需求 ID：DESIGN §5.5、§4.5；D5「不静默」
- 来源施工目标 / 总计划 ID：P0-c
- 依赖：P0A/P0B 已完成（HEAD `f807d5d`）
- 允许修改路径：`src/core/config.ts`（新建）、`src/commands/doctor.ts`（新建）、`src/cli.ts`（只加命令接线与帮助）、`tests/**`、`docs/engineering/tasks/交付-P0C-01-doctor.md`
- 禁止修改路径：`src/commands/{scaffold,index,check-return}.ts`、`src/core/{rules,receipt,frontmatter,sections,glob,task,findings}.ts`、`src/kit.ts`、`package.json`、`package-lock.json`、`tsconfig.json`、`docs/kit/**`、`docs/DESIGN.md`、`README.md`、已有任务书与交付记录
- 共享资源与隔离方式：单任务，无并行写者
- 预计工作量：0.5—1 天

## 施工自检（开工前必答，5 行）

- 权限与范围：不适用——本地 CLI，无鉴权入口；只读配置与目录，`--fix` 只建目录。
- 事务与副作用：默认零写入；`--fix` 只 `mkdir` 缺失目录，不写文件内容。
- 幂等与并发：重复执行结果一致；`--fix` 幂等；不依赖时间。
- 拒绝路径：配置缺失/JSON 坏/启动包不存在/目录不是目录 → 对应 fail 或 exit 2；`--check-index` 指向非法组合 → exit 2。
- 红线自检：R1—R6 均不适用（无账号/数据/生产/备份/事务/发布）。

## 目标与非目标

- 目标：把「配置与启动包版本漂了」变成一条可定期跑的命令。
- 非目标：不自动修版本、不自动生成索引、不改启动包、不做评分。
- 背景：`.flow.json` 目前只写不读；启动包版本靠猜；目录缺失只能等命令崩。

## 工作项

### 1. 配置读取（契约，后续 brief/score 复用）

新建 `src/core/config.ts`：

```ts
export interface FlowConfig {
  project: string;
  kit: { path: string; version: string };
  generator?: string;
  createdAt?: string;
}
export class ConfigError extends Error { readonly path: string; }
export function loadFlowConfig(dir: string): FlowConfig;
```

- 从 `dir/.flow.json` 读取；不存在、JSON 坏、`project`/`kit.path`/`kit.version` 缺失或类型不对 → 抛 `ConfigError`（带路径）。
- 不解析/不修改其他字段；不回落默认值。

### 2. CLI 契约

```bash
node src/cli.ts doctor [--dir=<项目目录>] [--check-index=<目录>:<文件>] [--fix] [--json]
```

- `--dir` 默认 cwd；所有相对路径相对 `--dir`。
- `--check-index=<目录>:<文件>`：用 `syncIndex` 比对（目录相对 `--dir`，文件也相对 `--dir`）；只在给出时检查。
- `--fix`：只创建缺失的 `docs/engineering/{tasks,evidence,ledger}`。
- `--json`：stdout 只输出一个 JSON 对象。
- 退出码：0 全部 pass/warn；1 有 fail；2 用法/读取/解析错误（不打印堆栈）。

### 3. 检查项

| ID | 检查 | 失败级别 |
|---|---|---|
| D1 | `.flow.json` 存在且可解析、必填字段齐全 | fail |
| D2 | 启动包目录存在、`版本说明.md` 可读 | fail |
| D3 | 启动包版本与 `.flow.json` 记录一致 | **warn**（只警告，不自动改） |
| D4 | `docs/engineering/{tasks,evidence,ledger}` 三个目录存在 | fail |
| D5 | `docs/engineering/review` 存在 | warn |
| D6 | `--check-index` 给出时，索引与目标文件一致 | fail |

- 每项输出 `[ok|warn|fail] D1 ...`；末尾 `ok=N warn=N fail=N`。
- `--fix` 在 D4 失败时创建目录并标 ok；D5 不自动建（只警告）。
- 人类可读与 `--json` 结果一致；JSON 形状：

```jsonc
{
  "ok": true,
  "checks": [
    { "id": "D1", "status": "ok", "message": "配置可读", "path": "/abs/.flow.json" }
  ],
  "summary": { "ok": 5, "warn": 1, "fail": 0 }
}
```

## 验收判据

| ID | 可观察结果 | 验证方法 | 通过条件 |
|---|---|---|---|
| C1 | 合法项目全过 | 临时项目 + 假启动包 | exit 0，无 fail |
| C2 | 缺 `.flow.json` | 临时目录 | exit 1，D1 fail，提示路径 |
| C3 | 配置 JSON 坏/缺字段 | 夹具 | exit 2，stderr 有路径与修法，无堆栈 |
| C4 | 启动包目录不存在 | 配置指向不存在路径 | exit 1，D2 fail |
| C5 | 版本不一致 | 假启动包版本不同 | exit 0，D3 warn（不自动改） |
| C6 | 缺工程目录 | 删 tasks | exit 1，D4 fail |
| C7 | `--fix` 只建目录 | 删三个目录后跑 | exit 0，目录出现，文件未新增 |
| C8 | `--check-index` 不一致 | 写旧索引 | exit 1，D6 fail |
| C9 | `--json` | 合法/失败各一次 | JSON.parse 成功，summary 计数正确 |
| C10 | 非法参数 | 未知标志、坏 `--check-index`、`--dir` 不存在 | exit 2，无堆栈 |
| C11 | 全量闸门 | `npm run check` | exit 0，既有 52 条 + 新增全绿 |
| C12 | 边界 | `git status --short` | 只出现允许路径 |

## 风险与兼容性

- 权限/隐私/安全风险：只读本地文件；不联网、不执行被检查内容。
- 数据迁移/事务/副作用：`--fix` 只建空目录。
- 兼容性：新增命令，不改既有行为；`src/cli.ts` 只加接线与帮助。
- 回滚：删除新命令文件与 CLI 分支即可。
- 红线：R1—R6 均不适用。

## 文档影响

| 阶段 | 影响判断 | 责任人 |
|---|---|---|
| 计划前 | README/DESIGN 的命令表要加 `doctor` | 主会话验收后同步 |
| 实现后 | 帮助文本含新命令 | D |
| 交付 | 交付记录 | D |

## 验证计划

- 静态：`npm run typecheck`
- 单元/集成：临时目录夹具 + CLI 子进程
- 负向：C2/C3/C4/C6/C8/C10
- 未验证：其他操作系统、安装态

## 交付方式

- 交付记录：`docs/engineering/tasks/交付-P0C-01-doctor.md`（按模板 + front matter，`verified_against: f807d5d`）
- 交给主会话审查
- **不要 `git add` / `commit` / `push`**

## 经验与知识检索

- 相关：DESIGN §4.5/§5.5；D5；L-001（不静默）、L-002（先红后绿）
- 采用：配置解析失败必须显式报错；版本不一致只警告，不自动改。
- 需要验证：无

## 交付与恢复

- 失败尝试记录：如有
- 当前 HEAD：`f807d5d`
- 无新增则写“无新增”。
