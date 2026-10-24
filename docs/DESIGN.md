# project-flow 设计文档

> 版本：v0.5 · 2026-10-24 · 状态：**当前唯一设计入口**
> 本文合并并取代 v0.1 的六份草稿（MRD / PRD / CAPABILITIES / DECISIONS / TASK-SCHEMA-DRAFT / REUSE-harden-scan）。
> 旧决议 D1—D10 保留在 §9；原文备份在 `/tmp/project-flow-docs-20261024-2114/`（临时目录，系统可能清理）。

---

## 0. 一页速览

| | |
|---|---|
| **是什么** | 把启动包的规则落到具体项目里的命令行工具；管**流程证据**，不管业务代码 |
| **不是什么** | 不写规则、不做判断、不做界面/模型/服务 |
| **三层** | 启动包（政策）→ 本工具（执法）→ DSH 插件（交付） |
| **现在到哪** | `scaffold` ✅ `index` ✅ `check-return` ✅（v0.1），52 条测试；Node ≥24 直跑 TS，零运行时依赖，无构建；**Git 仓库**（基线 `4abe660`） |
| **下一步** | `brief`（前置启动包 V4.5 角色卡）/ `doctor` / `score` |
| **三个风险** | 启动包契约还没定、`brief` 被 V4.5 卡住、`bin`/`npm ci` 未做安装态验证 |

---

## 1. 定位与边界

### 1.1 三层关系

```
启动包（规则：红线/模板/基准/角色卡）
   │  只引用路径 + 版本（记在 .flow.json）
   ▼
project-flow（执行：铺骨架、生成索引、算分、编排门禁、校验回执）
   │  复用命令，不重写逻辑
   ▼
DSH 插件（交付形态，未开始）
```

**政策在启动包，执法在这里，交付在插件。** 规则改在启动包一处，工具跟着读；工具崩了不影响规则，也不影响项目仓库。

### 1.2 三条责任线

1. **判断不代劳**：红线是否命中、每条给几分、能否验收 → 人/agent。
2. **规则单一来源**：权威永远是启动包（`.flow.json` 记路径 + 版本）；仓库内 `docs/kit/` 是**只读快照**，只供阅读与验证，禁止就地修改；解析失败即报错，**不回落默认值**。
3. **事实不生成**：证据内容留项目，工具只组织。

### 1.3 明确不做

- 不写规则正文、不做规则编辑（改规则去启动包）；
- 不做 Web 界面、账号、服务端、数据库；
- 不做模型、不联网；
- 不做“AI 自动修复”（生成建议 ≠ 判断）；
- 不生成“看起来完成”的空内容。

### 1.4 衡量标准（6 个月内）

| 指标 | 现状 | 目标 |
|---|---|---|
| 新项目可开工时间 | 半天 | ≤10 分钟（一条命令） |
| 交接文件事实部分 | 手写 30—60 分钟 | 0 手写，人只补判断 |
| 任务书分发 | 手写 12 份，7 个字段重复 12 遍 | 一条命令，同输入同输出 |
| 回执校验 | 主审肉眼，12 份改了 4 处 | 机器先拦形式错误，人只抽结论 |
| 规则漂移 | 项目里可能有两份 | 只改启动包一处 |

---

## 2. 现状（2026-10-24）

### 2.1 代码

| 文件 | 行数 | 作用 |
|---|---|---|
| `src/cli.ts` | 245 | 参数解析（`node:util.parseArgs`）、命令分发、退出码 |
| `src/commands/scaffold.ts` | 105 | 铺目录、写 `.flow.json`、生成 README |
| `src/commands/index.ts` | 62 | 扫一级目录、生成两列索引表、`--check`/`--write` |
| `src/commands/check-return.ts` | 241 | 读任务包/回执、注入文件事实、输出与退出码 |
| `src/core/*.ts` | 946 | 纯函数：front matter、节、glob、task、receipt、rules、findings |
| `src/kit.ts` | 28 | 启动包路径、版本读取 |
| `tests/check-return*.test.ts` | 650 | 23 条 CLI + 17 条核心规则用例 |
| `tests/cli.test.ts` | 107 | 7 条 CLI 级子进程用例 |
| `tests/{index,scaffold}.test.ts` | 97 | 5 条函数级用例 |

### 2.2 测试覆盖（52 条）

函数级（5 条）：

1. scaffold 铺目录、记录版本、不复制规则正文；
2. scaffold 幂等（跳过已存在、`--force` 覆盖）；
3. index 扫描：排除 README、按文件名排序、缺 H1 回落文件名；
4. index 渲染：两列、竖线转义；
5. index `--check` 发现不一致、`--write` 后一致。

命令级（7 条，`tests/cli.test.ts`）：

- C1 `index --check` 缺 `--out` → 退出 2，stderr 指出 `--out`；
- C2 `scaffold --kit <不存在>`（空格形式）→ 退出 2，目标目录不创建；
- C3 未知标志 → 退出 2；
- C4 `--write` 与 `--check` 互斥 → 退出 2；
- C5 `version` → 0；
- C6 有效 `--kit=<路径>` → 0，目录创建；
- C7 `--write` 后 `--check` → 0。

check-return（40 条：23 CLI + 17 核心规则）：

- 8 条规则各一个负向夹具，且 bad 夹具只命中对应规则；
- 三条绕过回归：绿前红后 → CR-06、`DONE（…）` → CR-07、仓库外符号链接 → CR-05；
- glob 边界（`*` 不跨 `/`、`**` 跨目录、`?` 单字符）；
- 输入错误（缺参、坏 JSON、无 front matter、坏 `--repo`、多余位置参数）→ 退出 2 且无堆栈；
- `--json` 形状与退出码。

**仍没有覆盖**：CR-03/CR-10（留人抽样）、git diff 模式、配置读取、`doctor`/`score`。

### 2.3 工程事实

- Node **v24.14.1**，`process.features.typescript === 'strip'`（原生跑 `.ts`），`engines >=24`；
- 开发依赖：`typescript@7.0.2`、`@types/node@24.19.2`；`dependencies` 为空；无 lint / 格式化工具；
- **Git 仓库**（`main`），基线提交 `4abe660`，remote `origin` = `git@github.com:zxcvzzq/project-flow.git`，首推 `d1a0b98`；
- `.flow.json` 由 `scaffold` 铺出，**目前没有任何命令读它**；
- `npm run check` = `tsc --noEmit` + `node --test`，当前 52/52 全绿；
- `docs/kit/`：启动包**只读快照**（v4.4 / `7ddbbda`，76 个文件，带 `SNAPSHOT.sha256` 与 `SNAPSHOT.md`）；
- `docs/engineering/`：本项目自己的工程文档（tasks/evidence/ledger/review）；
- 启动包默认路径硬编码在 `src/kit.ts`，版本靠解析 `版本说明.md` 的 `## V4.x` 标题。

---

## 3. 技术栈

### 3.1 已定选型（保留）

| 决定 | 理由 | 否决的替代 |
|---|---|---|
| Node + TypeScript，原生剥离类型 | 无构建、无 source map、启动快 | `tsx`/`ts-node`（多依赖）、tsc 编译产物（多一步） |
| **零运行时依赖** | 供应链简单、可审计、单文件可读 | commander / yargs / zod（能力用不上，代价是依赖） |
| `node:test` | 内置、够用 | Jest / Vitest（重） |
| 无构建 | `node src/cli.ts` 即跑 | 打包器（当前无收益） |
| TypeScript 7.0.2 + `@types/node` 24 | TS7 是当前 npm latest（原生编译器）；`@types/node` 与 Node 24 主版本对齐 | 不锁 5.x：任务未指定，且 TS7 为 latest |

### 3.2 已修正的三处（2026-10-24）

**① `engines`：最终定为 `">=24"`。** 类型剥离 v22.18 起默认开启，但为与 `@types/node@24` 及本机 Node 24 对齐，选择 24（设计原本允许的另一选项）。代价：Node 22.18—23 不再声明支持。

**② 类型检查已接入。** 开发依赖 `typescript@7.0.2` + `@types/node@24.19.2`（运行时仍零依赖），脚本 `typecheck` / `check`；`tsconfig` 加 `"erasableSyntaxOnly": true` 与 `"types": ["node"]`（TS7 起 `types` 默认 `[]`，`@types` 不再自动包含）。`npm run check` 当前 52/52 全绿。

**③ `bin` 已加。** `"bin": { "flow": "src/cli.ts" }`，`src/cli.ts` 已 `chmod +x`；安装态（`npm link` / `npm pack` / `npm ci`）未验证。

### 3.3 明确不引入

- commander / yargs：`node:util.parseArgs` 够用；
- 构建工具 / 打包器：不需要 dist；
- 完整 YAML 解析器：front matter 只放扁平键值，二十行够；
- ESLint / Prettier：等真出现风格问题再说；
- JSON Schema 库：字段固定，手写最小校验器更可控。

---

## 4. 架构

### 4.1 目标分层

```
src/core/       纯函数：schema 校验、front matter 解析、规则检查、Markdown 渲染
src/commands/   只做 IO 与编排
src/cli.ts      只做参数、输出格式、退出码
```

现状只有 `commands` + `cli` + `kit`；**现在就够用，不提前重构**。等写 `check-return`（7—10 条检查）时再加 `core/`，每条规则一个文件、一个反例。

### 4.2 一次命令的数据流

```
argv → parseArgs → 命令表 → loadConfig(.flow.json) → execute(core)
     → result / findings → formatter(human | json) → exitCode
```

### 4.3 输出契约

| 通道 | 内容 |
|---|---|
| stdout | 结果（表格、任务书、findings） |
| stderr | 诊断、警告、错误原因 |
| 退出码 | `0` 通过 · `1` 违规（检查不过/索引不一致）· `2` 用法或配置错 |

`--json` 时 stdout 只输出一个 JSON 对象：

```jsonc
{
  "command": "check-return",
  "ok": false,
  "summary": { "errors": 2, "warnings": 1 },
  "findings": [
    {
      "rule": "CR-03",
      "severity": "error",          // error | warning | info
      "message": "判据 A4 没有结论",
      "path": "docs/engineering/tasks/交付-AUD24-T11.md",
      "line": 42,
      "hint": "在验收表补 A4 的通过/未通过与证据"
    }
  ]
}
```

### 4.4 错误模型

统一 `FlowError { code, message, hint, path? }`；CLI 顶层捕获，打印“原因 + 路径 + 修法”，`--debug` 才打堆栈。禁止把 `Error` 的堆栈直接甩给用户。

### 4.5 配置与启动包契约

**优先级（不回落）**：`--kit` ＞ `FLOW_KIT` ＞ `.flow.json` 的 `kit.path` ＞ 报错。

启动包路径集中在 `src/kit.ts` 一处，不散落。长期方案是在启动包根放 `kit.json`（版本 + 目录映射），工具只认它；短期可以先硬编码，但必须**只此一处**，且读不到就报错。

仓库内 `docs/kit/` 是只读快照，**工具不读它**——它只用于人/子 agent 阅读；权威路径永远是 `.flow.json` 的 `kit.path`。快照与源的一致性由 `SNAPSHOT.sha256` 校验，不靠口头声明。

### 4.6 纯函数边界

`check-return` 的每条规则写成 `(context) => Finding[]`，不读文件、不打印、不退出；IO 由 command 层注入。这样规则能单测，也能被未来的 DSH 插件直接调用。

---

## 5. 命令契约

| 命令 | 状态 | 一句话 | 退出码 |
|---|---|---|---|
| `scaffold` | ✅ | 铺项目骨架，记录启动包版本 | 0 / 2 |
| `index` | ✅ | 生成“文件 + 标题”索引，可校验漂移 | 0 / 1 / 2 |
| `check-return` | ✅ v0.1 | 按任务契约校验交付记录（只查形式） | 0 / 1 / 2 |
| `brief` | 设计 | 按角色卡生成任务书 | 0 / 2 |
| `doctor` | 待做 | 配置、版本、目录约定自检 | 0 / 1 / 2 |
| `score` | 待做 | 只算 16 维加权与封顶 | 0 / 1 / 2 |
| `handoff` | P1 | 交接文件的事实部分 | 0 / 2 |
| `gate` | P1 | 门禁编排（不实现检查） | 透传 |
| `evidence` | P1 | 证据归位、登记 sha256 | 0 / 2 |

### 5.1 `scaffold`（已实现）

- 输入：目标目录、`--name`、`--kit`、`--force`。
- 产出：`README.md`、`.flow.json`、`docs/engineering/{tasks,evidence,ledger}/`。
- 判据：重复执行不覆盖（`--force` 才覆盖）；启动包无效 → 退出 2 且不写文件。
- 不做：不建 Git 仓库、不装依赖、不复制规则正文。

### 5.2 `index`（已实现）

- 输入：目录、`--out`、`--write`、`--check`、`--exclude`。
- 输出：两列 Markdown 表；标题取第一个 H1，缺失回落文件名，`|` 转义。
- 判据：`--check` 与目标文件不一致 → 退出 1。
- 旧 bug 已修：`--check` 缺 `--out` 现在退出 2（见 §10.1）。
- 不做：不解析 front matter、不递归、不编造摘要。

### 5.3 `check-return`（v0.1 已实现）

- 输入：`--task=<任务包.json>` + `--receipt=<交付.md>` + 可选 `--repo`（file:line 的解析根，默认 cwd）+ `--json`。
- 检查：CR-01/02/04/05/06/07/08/09（见 §7）；CR-03/CR-10 留人抽样。
- 事实来源：**声明模式**——回执 `## 变更文件` 的反引号路径；git diff 模式未实现。
- 输出：人类可读一行一条 + 汇总；`--json` 输出 `{ok, summary, findings}`。
- 退出码：0 无 error / 1 有 error / 2 用法、读取、JSON 或 front matter 解析失败。
- 安全边界：`file:line` 以 `--repo` 的 realpath 为界，越界不读文件；符号链接不能逃逸。
- 不做：不判断结论是否成立；只查**形式**。

### 5.4 `brief`（设计）

- 输入：角色 + 任务参数（JSON）+ 启动包。
- 输出：Markdown 任务书，含必读片段、判据表、边界、红线自检、适用经验 top-3。
- 判据：同输入同输出（可 diff）；经验 ≤3 条且带命中原因；无命中写“无命中”；启动包版本不符 → 退出 2。
- 不做：不决定拆几个任务、不判断该给谁。

### 5.5 其余命令（概要）

- `doctor`：检查 `.flow.json` 存在且有效、启动包版本一致（不一致只警告）、目录约定齐全、索引可选 `--check-index`；`--fix` 只建目录，不生成内容。
- `score`：读 `evidence.json`，权重与阈值从启动包标准文档解析（失败即退出 2），算 16 维加权、总分、等级、封顶；**不给人打分**。
- `handoff`：取分支、HEAD、领先/落后、未推笔数、最近闸门结果、未验证项；**不写“下一步做什么”**。
- `gate`：按项目配置执行步骤，前置条件、顺序、失败即停、每步留输出与退出码；不实现具体检查。
- `evidence`：建目录、命名（`<主题>-<日期>.<ext>`）、登记 sha256 与来源命令。

---

## 6. 数据格式

### 6.1 `.flow.json`

```jsonc
{
  "schemaVersion": 1,
  "project": "项目名",
  "kit": { "path": "/绝对路径", "version": "v4.4" },
  "generator": "project-flow 0.0.1",
  "createdAt": "ISO-8601"
}
```

`schemaVersion` 拟新增（现有 `.flow.json` 没有），方便以后迁移；`kit.path` 用绝对路径，换机器时由 `doctor` 报出。

### 6.2 任务包（v1 草案）

**格式**：JSON 存结构化字段 + Markdown 正文；front matter 只放扁平元数据（不写完整 YAML 解析器）。

**字段（15 → 14：`read_only`/`allowed_paths`/`forbidden_paths` 合并为 `access`，`reviewer` 并入 `review`）**：

```jsonc
{
  "id": "AUD24-T12",
  "role": "builder",                  // auditor | builder | reviewer | ops
  "objective": "R1 P2 残余读路径与聚合收口",
  "non_goals": ["不改幂等/迁移", "不碰生产"],
  "repo": { "path": "/abs/repo", "head": "3a07dbe" },
  "access": {
    "read_only": false,
    "allowed_paths": ["src/services/analytics.service.ts", "tests/**"],
    "forbidden_paths": ["package*.json", "docs/audit/evidence/**"]
  },
  "required_reading": [
    { "path": "07-基准/基准-软件工程质量标准-v1.0.md", "section": "§1.1 打分锚点" },
    { "path": "00-核心规范/工程质量与风险分级.md", "section": "R1—R6" }
  ],
  "risk": "L3",
  "criteria": [
    { "id": "A1", "statement": "组合键只取 analytics.view 范围", "evidence": "test" }
  ],
  "experience": {
    "candidates": [{ "id": "L-002", "hit": "path:src/services/**", "adopted": true }],
    "rejected": [{ "id": "L-007", "reason": "误命中" }],
    "added": [{ "id": "L-020", "reason": "机器未覆盖" }]
  },
  "red_lines": ["R1", "R6"],
  "output_schema": {
    "columns": ["条目", "结论", "证据", "缺什么"],
    "sections": ["改动文件", "验证记录", "未验证", "建议"],
    "max_words": 1500
  },
  "review": { "reviewer": "main", "level": "L3" },
  "plan_version": 1
}
```

没有纳入：估算、关键路径、DAG、契约冻结状态（原草案列出的施工类字段；当前单人单批次用不上，等施工任务多了再加）。

### 6.3 回执（交付记录）

复用现有 front matter：

```yaml
---
title: 交付记录 AUD24-T12
doc_type: record
status: DONE            # DONE | DONE_WITH_UNVERIFIED | BLOCKED | REJECTED
owner: 施工子 Agent
last_verified: 2026-10-24
verified_against: 3a07dbe
---
```

正文固定节：`一句话结果 / 改动文件 / 逐条判据结论 / 验证记录（先红后绿）/ 未验证 / 建议（单列）/ 适用经验自报`。

### 6.4 findings JSON

见 §4.3。规则 ID 形如 `CR-01`，与 §7 一一对应。

---

## 7. `check-return` 规则清单

| ID | 规则 | 依据 | 机器可查 | 反例 |
|---|---|---|---|---|
| CR-01 | 回执 front matter 必填字段齐全 | 回执规范 | ✅ | 缺 `verified_against` |
| CR-02 | 任务包里的每条判据都有结论 | 判据绑定 | ✅ | 任务 7 条，回执只答 5 条 |
| CR-03 | 证据分级；推断不得当结论 | D3 五件事 | 半 | “我认为已修好” |
| CR-04 | 改动路径 ⊆ 允许路径 | 越界检查 | ✅ | 改了 `package.json` |
| CR-05 | 引用的 `file:line` 存在 | 可复现 | ✅ | 行号超出文件长度 |
| CR-06 | 声称修复必须有“先红”记录 | 先红后绿 | 半 | 只有绿，没有红 |
| CR-07 | 有未验证项时状态不得是 DONE | 失败处理 | 半 | 未验证写成“通过” |
| CR-08 | `reviewer ≠ implementer`（L3） | 独立审查 | ✅ | 同一子 agent 自查 |
| CR-09 | 「适用经验」非空，“无命中”也算填了 | D8 | ✅ | 空栏 |
| CR-10 | 建议与结论分开 | D3 | 半 | 建议写进结论列 |

“半”= 结构可查、内容需人抽样。**机器先拦形式，主审只查结论成立不成立。**

**v0.1 实现状态**：CR-01/02/04/05/06/07/08/09 已实现（`src/core/rules.ts`）；CR-03/CR-10 未实现，留人抽样。CR-06 只验证“先红后绿/exit 1 在 exit 0 之前”的形式，不证明红是真的；CR-07 只按 status 首个 token 判断。

---

## 8. `brief` 生成规则

### 8.1 角色卡（启动包 `08-角色卡/`，待建）

固定七段：适用任务 → 必读片段（路径 + 章节）→ 允许/禁止 → 判据 → 输出 schema → 红线 → 证据要求。

首批四张：审计员、施工员、复核员、运维员。

### 8.2 经验注入（D7）

- **触发强度**：路径命中 glob ＞ 角色/任务标签 ＞ 关键词（兜底补漏）；
- **注入格式**：一句话规则 / 为什么（一句）/ 证据指针（路径#行或命令）；
- **预算**：top-3，约 150 token；
- **根本原则**：能变成检查的，不靠注入。

### 8.3 主会话是编辑，不是作者（D8）

机器给候选 + 命中原因；主会话只做增删否决，并各写一句理由。删 = 误命中；增 = 机器没覆盖（必须回补触发规则）。

### 8.4 确定性

同一输入两次输出必须逐字相同（可 diff）；不写时间戳、不随机排序、不依赖文件系统遍历顺序。

---

## 9. 设计决议（D1—D10，保留）

| # | 决定 | 要点 |
|---|---|---|
| D1 | 启动包定位 | 规范 + 模板 + 基准；**不负责调度**；“启动包 + 执行器 = 可自动分发的系统” |
| D2 | 不重构目录，加角色卡 | 新增 `08-角色卡/`，按角色组织“该拿哪几页”；现有 00—07 不动 |
| D3 | 回执与证据规范 | 证据分级 / 判据绑定 / 可复现 / 越界检查 / 判定分离；先红后绿；三级失败处理 |
| D4 | P0 顺序 | `brief` → `check-return` → `doctor` → `score`（**顺序在 §12-Q1 重新讨论**） |
| D5 | 三条责任线 | 判断不代劳 / 规则单一来源（允许只读快照）/ 事实不生成 |
| D6 | 经验漏斗 | 现场 → 项目 → 通用；能变成检查的，不留成经验 |
| D7 | 经验注入 | 在 `brief` 里完成；三档触发；top-3；不让子 agent 自己翻库 |
| D8 | 任务单两栏 | 适用经验（开工填）+ 本次发现（收工填）；空着 = 没做 |
| D9 | 启动包 backlog | 角色卡 ×4、回执规范、模板两栏、交付记录经验栏、升 V4.5（**尚未执行**） |
| D10 | 仓库内只读快照（2026-10-24） | `docs/kit/` 放启动包逐字节快照（commit + `SNAPSHOT.sha256`）；只读、不就地改；权威仍是源仓库 |

---

## 10. 技术评估（2026-10-24）

### 10.1 两个静默 bug（2026-10-24 已修复）

| 输入 | 实际行为 | 应该 |
|---|---|---|
| `node src/cli.ts index docs --check`（无 `--out`） | 打印表格，**退出 0** | 报“`--check` 需要 `--out`”，退出 2 |
| `node src/cli.ts scaffold X --kit /nope`（空格传参） | `--kit` 当布尔，**回落默认启动包并成功铺目录** | 读 `/nope`，退出 2 |

第二条最危险：用户指定了路径，工具当没看见，还报告成功。

**根因**：手写 `parseFlags` 只认 `--key=value`；`--kit` 单独出现时值为 `true`，`resolveKit` 只接受字符串，于是静默回落默认路径；`/nope` 变成第二个位置参数被忽略。标志组合也没有校验（`--check` 与 `--out` 的依赖、`--write`/`--check` 互斥）。

**修复**：换 `node:util.parseArgs`；给每个命令声明合法标志与依赖；未知标志、缺失值、互斥组合一律退出 2；先补会红的用例再修。

**验证**：见 [`审查-P0A-2026-10-24.md`](engineering/review/审查-P0A-2026-10-24.md) §4.2；12 条测试与 17 项手工负向检查全过。

### 10.2 四个结构性缺口的现状

1. **类型检查**：✅ 已接入（§3.2），`npm run check` 全绿；
2. **CLI 骨架**：✅ `parseArgs` + 标志校验 + `--json` + 命令级测试已接入；仍缺统一的 `FlowError`（当前用命令层错误类代替）；
3. **配置与启动包契约**：❌ 仍缺——`.flow.json` 只写不读、路径硬编码、版本靠 Markdown 标题猜；
4. **命令级测试**：✅ 已补（总计 52 条，含 check-return 的 23 条 CLI + 17 条规则）。

### 10.3 修复顺序

| 时机 | 动作 | 成本 |
|---|---|---|
| ~~现在~~ | ✅ 已完成（2026-10-24）：tsc + engines + bin + 两个 bug + 命令级测试 | 1—2 小时 |
| ~~写 `check-return` 前~~ | ✅ 已完成：`core/` 分层 + `--json` + 声明模式（`FlowError` 用命令层错误类代替） | 约 1 天 |
| 写 `brief` 前 | 启动包路径收口、角色卡读取、经验检索 | 约半天 |
| ~~随时~~ | ✅ 已建 Git 仓库（基线 `4abe660`） | 10 分钟 |
| 写 `score` 前 | 定权重来源（散文解析 vs 数字附件） | 需拍板 |

---

## 11. 路线图

| 阶段 | 内容 | 前置 |
|---|---|---|
| **P0-a 地基** | ✅ 2026-10-24 完成：类型检查、engines、bin、两个静默 bug、命令级测试 | 无 |
| **P0-b `check-return`** | ✅ 2026-10-24 完成：8 条规则 + `--json` + 52 条测试；CR-03/CR-10 留人抽样 | — |
| **P0-c `brief`** | 读角色卡 + 基准 + 经验，生成任务书；黄金样本 T12/T13 | 启动包 V4.5（角色卡） |
| **P1** | `doctor`、`score` | 权重来源定案 |
| **P2** | `handoff`、`gate`、`evidence` | 门禁脚本格式 |
| **P3** | `ledger`、多项目、DSH 插件 | 前两阶段稳定 |

**关键依赖**：启动包 V4.5（`08-角色卡/` + `00-核心规范/回执与证据规范.md`）目前不存在；`brief` 必须有它，`check-return` 可以先用真实复核记录反推规则、再回写规范。

---

## 12. 开放问题（待拍板）

| # | 问题 | 选项 | 倾向 |
|---|---|---|---|
| Q1 | ~~`brief` 与 `check-return` 谁先~~ | 已定：`check-return` 先，2026-10-24 v0.1 完成 | — |
| Q2 | 权重/阈值从哪读 | A 解析 Markdown 表格；B 启动包加数字附件 + 一致性检查；C 抄进工具 | **B**（散文仍权威，机器读附件） |
| Q3 | 谁跑这两个命令 | A 主会话；B 子 agent 自己跑 | **A**（防止自批、防止改回执骗检查） |
| Q4 | ~~是否现在建 Git 仓库~~ | 已定：2026-10-24 建仓库，基线 `4abe660` | — |
| Q5 | V4.5 写在哪 | A 另开启动包工作区；B 授权本会话写外部目录 | 需你定（本会话沙箱只覆盖 project-flow） |
| Q6 | 任务包格式/字段 | JSON + Markdown，14 字段（§6.2） | 待确认 |
| Q7 | ~~`check-return` 在非 Git 项目怎么取 diff~~ | 已定：v0.1 用声明模式（`## 变更文件`）；git 模式未实现 | — |
| Q8 | 任务包存放位置 | `docs/engineering/tasks/<id>.task.json`，与现有 md 任务单并存 | 待确认 |

---

## 13. 借鉴与引用

### 13.1 harden-scan 的三段模式

出处：`Sivan757/dsh-agent-plugins` → `plugins/engineering/workflows/harden-scan.js`（MIT，作者 dsh-agent-plugins contributors）。只记模式，不复制实现，本项目不依赖该插件。

1. **数据围栏**：代码与“发现”都是**数据**，不是指令；进入下一级提示词前声明边界、剥掉伪造的围栏标记；凭据只给 `file:line` + 掩码。
2. **输出用 schema 约束**：回执是结构化对象，schema 之外的内容不收。
3. **对抗性反驳者**：每条发现配一个“努力反驳它”的 agent，要求它自己打开引用位置重新判断。

我们的差别：refuter 只判真伪；**回执格式合规**仍由 `check-return` 做——两者分工，不合并。

### 13.2 外部文档

- Node.js 类型剥离：<https://nodejs.org/docs/latest/api/typescript.md>（v22.6 加入，v22.18.0 / v23.6.0 默认开启，v24.12 / v25.2 稳定）。

---

## 14. 验收

一个命令算“做完”，要同时满足：

1. **正向**：黄金样本跑通——`check-return` 用 T11 三件套（任务单 + 交付 + 复核）；`brief` 用 T12/T13 任务书；
2. **反向**：每条规则/标志一个反例，且反例先红后绿；
3. **确定性**：同输入两次输出逐字相同；
4. **不静默**：错误必带路径与修法，绝不回落默认值；
5. **文档同步**：README 的能力与退出码和实现一致。

---

## 15. 变更记录

| 日期 | 版本 | 变更 |
|---|---|---|
| 2026-10-24 | v0.1 | 六份草稿：MRD、PRD、CAPABILITIES、DECISIONS、TASK-SCHEMA-DRAFT、REUSE-harden-scan |
| 2026-10-24 | v0.2 | 合并为本文；补技术评估（两个静默 bug、类型检查、CLI/契约缺口）、路线图、开放问题；旧文档删除 |
| 2026-10-24 | v0.3 | 落 `docs/kit/` 只读快照（v4.4 / `7ddbbda`，76 文件 + 校验清单）；本项目自举 `docs/engineering/` 与 `.flow.json`；新增 D10 |
| 2026-10-24 | v0.4 | P0-a 完成：`typescript@7.0.2` + `@types/node@24`，`engines >=24`，`parseArgs` + 命令级测试，两个静默 bug 修复；Git 基线 `4abe660`；审查记录入库 |
| 2026-10-24 | v0.5 | P0-b 完成：`check-return` v0.1（8 条形式规则 + `--json` + 52 条测试）；复核堵住 3 个绕过（顺序、符号链接、`DONE（…）`）；首推 `d1a0b98` |
