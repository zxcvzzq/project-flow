---
title: project-flow 设计文档
doc_type: design
maintenance_mode: manual
status: active
owner: 维护者
audience: 开发者 + agent
source_of_truth: 本文件（设计与决议）；实现以 src/ 与测试为准
last_verified: 2026-11-01
verified_against: not-version-bound
---

# project-flow 设计文档

> 版本：v0.35 · 2026-11-01 · 状态：**当前唯一设计入口**
> 本文合并并取代 v0.1 的六份草稿（MRD / PRD / CAPABILITIES / DECISIONS / TASK-SCHEMA-DRAFT / REUSE-harden-scan）。
> 旧决议 D1—D10 保留在 §9；原文备份在 `/tmp/project-flow-docs-20261024-2114/`（临时目录，系统可能清理）。

---

## 0. 一页速览

| | |
|---|---|
| **是什么** | 把启动包的规则落到具体项目里的命令行工具；管**流程证据**，不管业务代码 |
| **不是什么** | 不写规则、不做判断、不做界面/模型/服务 |
| **三层** | 启动包（政策）→ 本工具（执法）→ DSH 插件（交付） |
| **现在到哪** | 十七个命令 ✅（scaffold/index/check-return/doctor/brief/score/lesson/handoff/review/guard/push/gate/evidence/log/auto/audit/doc），全量测试通过（`npm run check`）；V4.5 已打 tag，V4.6 快照已同步；JSON 契约 v1 已冻结；真实 dogfood 走通；发布包 prepack dist 且安装态已验证；DSH MCP（14 只读 + 4 安全写；`flow_lesson_suggest` 支持 `include_kit`、`flow_check_return`/`flow_brief` 透传 warning）与 `project-flow` skill 可用，**页面插件仍停止**；Node ≥24 直跑 TS；**Git 仓库**（`main`） |
| **下一步** | `auto run`（一条龙）与写工具确认；`ledger`/多项目/页面插件等有真实场景再定 |
| **三个风险** | ① 跨平台/真实大仓库未验证；② DSH 页面插件与当前 `ui-conversation` 不兼容，已停止；③ `auto run` 已能在本机连续推进，但无人值守/失败恢复仍未验证 |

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

> 行数以源码为准：不在文档里抄行数（曾因 `cli.ts` 从 1288 涨到 1530 而失真）。`npm run docs:check` 校验版本等稳定不变式。

| 文件 | 作用 |
|---|---|
| `src/cli.ts` | 参数解析、命令分发、JSON 契约、退出码 |
| `src/version.ts` | 工具版本单一来源（与 `package.json` 同步） |
| `src/commands/scaffold.ts` | 铺目录、写 `.flow.json`、生成 README、追加 managed `.gitignore` 块 |
| `src/commands/index.ts` | 扫一级目录、生成两列索引表 |
| `src/commands/check-return.ts` | 读任务包/回执、实际 diff、注入文件事实 |
| `src/commands/doctor.ts` | 配置/启动包/目录/索引自检 |
| `src/commands/brief.ts` | 任务包/角色卡读取、`--out` |
| `src/commands/score.ts` | 证据/标准/清单读取、哈希、默认路径 |
| `src/commands/lesson.ts` | add/list/suggest/promote、锁、原子写 |
| `src/commands/handoff.ts` | git/项目事实、`--out`；扫交付记录两节（只进 Markdown） |
| `src/commands/review.ts` | 读任务包/回执、聚合闸门事实、`--out` |
| `src/commands/doc.ts` | `doc init` 幂等铺骨架；`doc check` 读纳管清单并校验元数据/替代/链接 |
| `src/core/doc-system.ts` | 文档系统纯函数：配置解析、front matter、9 项元数据、本地链接提取 |
| `src/commands/gate.ts` | 配置执行、失败即停、报告与运行台账绑定 |
| `src/commands/evidence.ts` | add/list/verify、sha256、索引原子写、覆盖回滚 |
| `src/commands/run-log.ts` | 运行台账 IO：追加、读取、裁剪 |
| `src/commands/agent-runs.ts` | 派单台账只读查询：解析/投影、坏行计数、过滤、倒序、人读渲染 |
| `src/commands/auto.ts` | 状态机：config/task/brief/receipt/check-return/gate/evidence/handoff |
| `src/core/audit.ts` | 清单条目、187 条计划、证据校验、任务书 |
| `src/commands/audit.ts` | init/brief/check/score 的 IO 与编排 |
| `src/core/lock.ts` | 通用文件锁：等待、陈旧检测、token 释放 |
| `src/core/run-log.ts` | 运行记录、解析、过滤、统计、裁剪（纯函数） |
| `src/core/*.ts` | 纯函数：config/task-package/checklist/atomic/frontmatter/sections/glob/task/receipt/rules/findings/brief/standard/score/lesson/handoff/review/gate/evidence/lock/run-log/doc-system |
| `src/kit.ts` | 启动包路径（FLOW_KIT）、版本读取 |
| `scripts/*.mjs` | 文档校验、依赖检查、备份、恢复演练 |
| `tests/*.test.ts` | 单元 + CLI + e2e；`npm run test:coverage` 看覆盖率 |

### 2.2 时间与构建口径

- 时间：`ranAt` / 运行台账 `ts` 用 ISO-8601 UTC；证据文件名的 `date` 是本机时区 `YYYY-MM-DD`，只用于命名，不用于跨节点排序。
- 版本：`src/version.ts` 是唯一来源，`package.json` 必须一致（`npm run docs:check` 校验）；`npm run build` 写 `dist/build-info.json`，`version --json` 在存在时返回 `build`。
- 台账：`docs/engineering/evidence/runs.jsonl` append-only，默认保留 500 条；`flow log prune` 手动裁剪。

### 2.3 测试覆盖（以 `npm test` 为准）

函数级（12 条）：

1. scaffold 铺目录、记录版本、不复制规则正文；
2. scaffold 幂等（跳过已存在、`--force` 覆盖）；
3. scaffold 目标没有 `.gitignore`：新建 managed 块，恰两条门禁产物；
4. scaffold 已有 `.gitignore`：只追加缺失项，原内容逐字保留在最前；
5. scaffold 已有标记块但缺一条：只补缺的那条，不重复已有项与标记；
6. scaffold 两条都在（无标记）：原文件逐字不变；
7. scaffold 连续两次：第二次不再改动 `.gitignore`；
8. scaffold `--force`：`.gitignore` 仍 append-only，README 照旧覆盖；
9. scaffold 生成的工程 README 含“派单前 / 收口”三条提示；
10. index 扫描：排除 README、按文件名排序、缺 H1 回落文件名；
11. index 渲染：两列、竖线转义；
12. index `--check` 发现不一致、`--write` 后一致。

命令级（8 条，`tests/cli.test.ts`）：

- C1 `index --check` 缺 `--out` → 退出 2，stderr 指出 `--out`；
- C2 `scaffold --kit <不存在>`（空格形式）→ 退出 2，目标目录不创建；
- C3 未知标志 → 退出 2；
- C4 `--write` 与 `--check` 互斥 → 退出 2；
- C5 `version` → 0；
- C6 有效 `--kit=<路径>` → 0，目录创建；
- C7 `--write` 后 `--check` → 0；
- C13 `scaffold` 往已有 `.gitignore` 追加：打印“追加 .gitignore（managed 块）”；幂等时不打印；新建时不误报追加。

check-return（CLI + 核心规则）：

- 10 条 CR 各一个负向夹具，且 bad 夹具只命中对应规则；DOC-01 另有缺失/归一化/note-only/旧任务包/glob 反例；
- 三条绕过回归：绿前红后 → CR-06、`DONE（…）` → CR-07、仓库外符号链接 → CR-05；
- CR-11：缺 `## 本次发现` / 空节 → error，“无/无新增…” → 通过；
- CR-12（`--base`）：实际改动 ⊆ 声明；漏报 → error，声明多余 → warning；
- glob 边界（`*` 不跨 `/`、`**` 跨目录、`?` 单字符）；
- 输入错误（缺参、坏 JSON、无 front matter、坏 `--repo`、多余位置参数）→ 退出 2 且无堆栈；
- `--json` 形状与退出码。

P0C（130 条）：

- **doctor 29**：`config` 契约 + D1—D6、`--fix`、`--json`、退出码；
- **brief 29**：任务包解析/渲染、确定性、经验 top-3、角色卡、`--out`/`--force`；
- **score 81**：标准解析（v1.1 四种等级写法、区间连续、小数封顶；v1.0 兼容）、清单解析/分母固定、清单外 ID、缺条目、N/A、证据指针与覆盖率、版本阻断、标准/清单哈希、封顶、等级边界、坏证据；
- **lesson 30**：「本次发现」六字段、去重/ID、`list --json`、`promote`、`--out`。
- **P1 27**：handoff 9（事实/未验证/非 git/`--out`/`--json`）、gate 9（全过/失败即停/配置错误/报告）、evidence 9（add/同名/force/日期/索引损坏）。
- **P0-1 12**：共享任务包解析 6（扁平/旧嵌套/冲突/类型错误）、命令级 6（同一 task.json 跑 brief + check-return）。
- **P0-3 8**：报告绑定 HEAD/工作区哈希/配置哈希/版本/时间；handoff current/stale/unknown；自指排除。
- **P1B 18**：原子写/锁/无 kit 不建目录/env 与 flag 优先级。
- **P2A 14**：lesson suggest 查询词拆分/命中原因/limit/无命中/台账损坏/只读。
- **P2C 16**：JSON 成功 schemaVersion/数组与单条包装/失败错误信封/人类模式回归。
- **DOGFOOD 1**：`version --json` 成功形状；真实七步案例见 `docs/engineering/tasks/DOGFOOD-01.task.json` 与交付记录。
- **AUTO 5**：status 发现任务/brief 待办；next 生成任务书后转等回执；缺回执停下不编造；非法任务包错误信封；run 连续推进到缺回执停下。
- **AUDIT 5**：init 187 条/16 维与未取证骨架；brief G 维；check 未知 ID/非法分数/有分无证据；strict 缺失退出 1；score 复用现有评分。
- **PLUGIN 2**：MCP 协议 initialize/tools/list（只读工具集）；tools/call flow_version。

- **DOCSYS 38**：配置缺失/非法/空清单/越界/缺失/非 `.md`；9 项元数据缺失与空值、三组枚举、日期、active current-state/contract 占位、deprecated 替代目标；fenced/inline code 与外部链接忽略、相对路径按文件目录解析、空目标与图片；`--json` 形状/退出码/同输入逐字一致；`init` 幂等/跳过/不纳管已有文档；本仓库 6 篇狗粮；`gate --dry-run` 两步。
- **DOCSYS-02 22**：`doc_impact` 合法（update/note/两者）、旧任务包不变、空对象/空数组/坏类型/空白项、绝对路径/盘符/UNC/`..` 段、解析确定性；`brief` 渲染 update/note、note-only、未声明与缺省 warning、同输入逐字一致、坏字段 exit 2；DOC-01 缺失逐条点名、posix 归一化、note-only、旧任务包、glob 不顶替；`--json` 形状/summary/退出码不变；brief 与 check-return 共用同一 task.json 的跨入口用例。

**仍没有覆盖**：CR-03/CR-10（留人抽样）、Windows/Linux、真实大仓库 dogfood、长期并发压测。

### 2.4 工程事实

- Node **v24.14.1**，`process.features.typescript === 'strip'`（原生跑 `.ts`），`engines >=24`；
- 开发依赖：`typescript@7.0.2`、`@types/node@24.19.2`；`dependencies` 为空；无 lint / 格式化工具；
- **Git 仓库**（`main`），HEAD `a4df2c2`；工作区含 DOCSYS-01 + DOCSYS-02 未提交批次改动；
- `.flow.json` 由 `scaffold` 铺出；`doctor`（必读）、`brief`（找角色卡）、`score`（找标准）会读它；
- `npm run check` = `tsc --noEmit` + `node --test`，当前 558/558 全绿；`npm run test:coverage` 阈值 88/68/94（CI Linux 会跳过 2 条 macOS 用例，分支阈值留 2pt 余量）；
- `docs/kit/`：启动包**只读快照**已重同步到 `2f9877b`（v4.6：通用经验 015—017、第三批提案；内容含度量基准 v1.1；86 个文件，`SNAPSHOT.sha256` 已重生成）；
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

**② 类型检查已接入。** 开发依赖 `typescript@7.0.2` + `@types/node@24.19.2`（运行时仍零依赖），脚本 `typecheck` / `check`；`tsconfig` 加 `"erasableSyntaxOnly": true` 与 `"types": ["node"]`（TS7 起 `types` 默认 `[]`，`@types` 不再自动包含）。`npm run check` 当前 182/182 全绿。

**③ `bin` 已加并验证。** 开发态 `"flow": "src/cli.ts"`；发布包 `"bin": { "flow": "dist/cli.js" }`，`prepack` 用 `tsc -p tsconfig.build.json` 编译（`rewriteRelativeImportExtensions`），`files` 只含 `dist`。`npm pack` + 临时项目 `npm install` 后 `flow version --json` 已验证；Node 24 不允许在 `node_modules` 直接剥离 `.ts`，这是发布包必须走 `dist/` 的原因。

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
| `brief` | ✅ v0.1 | 按任务包生成任务书（角色卡/经验可选） | 0 / 2 |
| `doctor` | ✅ v0.1 | 配置、启动包版本、目录约定、索引自检 | 0 / 1 / 2 |
| `score` | ✅ v0.1 | 只算 16 维加权与封顶 | 0 / 1 / 2 |
| `lesson` | ✅ v0.1 | 经验反馈、收录与晋级提案 | 0 / 1 / 2 |
| `handoff` | ✅ v0.1 | 交接文件的事实部分（Markdown 追加回执两节） | 0 / 2 |
| `review` | ✅ 新增 | 变更批次复核包：一批任务的回执 + 闸门事实聚合 | 0 / 2 |
| `guard` | ✅ 新增 | 安装/检查本地 pre-push 默认护栏（不是硬保证） | 0 / 1 / 2 |
| `push` | ✅ 新增 | 默认护栏下的推送：干净工作区 + gate 适用 + review/`--now` 留痕 | 0 / 1 / 2 / git 退出码 |
| `gate` | ✅ v0.1 | 门禁编排（不实现检查） | 0 / 1 / 2 |
| `evidence` | ✅ v0.1 | 证据归位、登记 sha256 | 0 / 1 / 2 |
| `doc` | ✅ 新增 v1 | 文档系统最小版：`init` 铺骨架；`check` 校验 9 项元数据、替代目标与本地链接（不查章节） | 0 / 1 / 2 |
| `dispatch` | ✅ 新增 | 任务书 + 角色边界 + 执行者规程拼成可粘贴的派单 prompt | 0 / 2 |
| `run` | ✅ 新增 | 按任务 `role` 选 profile 调用执行器；额度失败降级，写 quota/agent-runs 台账 | 0 / 1 / 2 |
| `runs` | ✅ 新增 | 只读查询派单台账 `agent-runs.jsonl`：过滤、坏行计数、人读/JSON | 0 / 2 |

### 5.1 `scaffold`（已实现）

- 输入：目标目录、`--name`、`--kit` 或 `FLOW_KIT`（二选一，**没有内置个人路径**）、`--force`。
- 产出：`README.md`、`docs/engineering/README.md`、`.flow.json`、`docs/engineering/{tasks,evidence,ledger}/`、`.gitignore` 的 managed 块。
- `.gitignore`（**append-only，`--force` 不覆盖**）：没有文件时新建一个 managed 块（注释标记 + 恰好两条 `docs/engineering/evidence/gate-latest.json`、`docs/engineering/evidence/runs.jsonl`；不写 `.scratch/`、`dist/` 等项目特定路径）；已有文件时只追加缺失项，不覆盖、不重排原内容；两条都已存在（无论是否带标记）时一个字节都不改；只缺一条时只追加缺的那条，不重复已有项，已有注释标记时也不再重复标记。连续两次 scaffold，第二次不再改动 `.gitignore`。
- 返回：`created`（本次新建，含新建的 `.gitignore`）、`appended`（本次追加过缺失项的 `.gitignore`）、`skipped`（已存在未改动；`.gitignore` 不进这里，因为它不受 `--force` 影响）。
- 人类输出：新建打印“新建 <文件>”；往已有 `.gitignore` 追加 managed 块时打印一行“追加 .gitignore（managed 块）”；两条已在、未改动时不打印追加行（`src/cli.ts` 只加这一行）。
- 生成的 `docs/engineering/README.md` 带“派单前 / 收口”三条提示：先提交 baseline（`.flow.json` + `docs/engineering/` + 任务包/任务书），`check-return` 用它作 `--base`（setup 未提交时不要用 `--base=HEAD`）；复核包写到被忽略目录或仓库外（提交会让 `as_of` 过期）；gate 产物已由 `.gitignore` managed 块排除，不要靠删除产物凑干净工作区。
- 判据：重复执行不覆盖（`--force` 才覆盖；`.gitignore` 例外，永远 append-only）；启动包无效/未指定 → 退出 2 且不创建目标目录。
- 不做：不建 Git 仓库、不装依赖、不复制规则正文、不改 gate 报告/运行台账的默认路径。

### 5.2 `index`（已实现）

- 输入：目录、`--out`、`--write`、`--check`、`--exclude`。
- 输出：两列 Markdown 表；标题取第一个 H1，缺失回落文件名，`|` 转义。
- 判据：`--check` 与目标文件不一致 → 退出 1。
- 旧 bug 已修：`--check` 缺 `--out` 现在退出 2（见 §10.1）。
- 不做：不解析 front matter、不递归、不编造摘要。

### 5.3 `check-return`（v0.1 已实现）

- 输入：`--task=<任务包.json>` + `--receipt=<交付.md>` + 可选 `--repo`（file:line 的解析根，默认 cwd）+ 可选 `--base=<ref>`（实际 diff 对照）+ `--json`。
- 任务包：**顶层扁平模型**（见 §6.2）；旧 `access`/`review` 仍可读，但 stderr 给迁移警告，顶层优先。
- 检查：CR-01/02/04/05/06/07/08/09/11（见 §7）；`--base` 时加 CR-12；另加 DOC-01（`doc_impact` 文档影响）；CR-03/CR-10 留人抽样。
- 文档影响（DOC-01）：任务包 `doc_impact.update` 的每个路径必须出现在回执 `## 变更文件`，两边都做 posix 归一化后**精确**比较（声明写 `docs/**` 不能顶替具体文档）；缺失逐条报 `rule=DOC-01` error 并点名路径，退出 1；`note-only` 与未写 `doc_impact` 不产生 finding（后者另给一条 stderr warning：DOC-01 没有清单可核对）。`doc_impact` 的解析/类型校验只在 `src/core/task-package.ts`（见 §6.2），`brief` 与 `check-return` 共用同一解析结果，不各写一份。
- 经验检索记录：任务包的 `experience` 记录为空——`candidates`/`rejected`/`added` 都缺失或空数组、`note` 缺失或空白——时，stderr 追加一条 warning；任一字段非空即算查过库（候选全被 rejected 也算），不警告。判据只在 `src/core/experience.ts` 的 `hasExperienceRecord` 维护：`brief` 传解析后对象、`check-return` 传原始 JSON，两个入口共用同一份判断。它不是 CR 规则，不改 findings/summary、不改退出码。
- 本次发现格式：`## 本次发现` 内容不是“无/无新增…”且不满足六字段 `- 字段：值`（触发信号/一句话结论/证据/适用范围/失效条件/复核日期；每字段一行、中英文冒号均可）时，stderr 追加一条 warning，提示 `lesson add` 会失败，并给出“没有新增写无新增”的出口。该提醒同样不进 `findings`、不改 `summary` 与退出码，与 CR-11（只查节存在且非空）互补。
- 自查两节：回执缺 `## 自决记录` / `## 需要人工复核`，或该节为空（只有空行/子标题/占位符）时，各追加一条 stderr warning；内容是“无/无新增…”算已回答，不警告。判据收敛在 `src/core/receipt.ts` 的 `extractReviewSections`，`review` 与 `handoff` 共用同一份；旧回执不因此变成 error，`findings`/`summary`/退出码不变。
- 不做 diff 时（无 `--base`）stderr 明确警告“范围受限”，不假装已核对实际改动。
- 事实来源：**声明模式**——回执 `## 变更文件` 的反引号路径；git diff 模式未实现。
- 输出：人类可读一行一条 + 汇总；`--json` 输出 `{ok, summary, findings}`。
- 退出码：0 无 error / 1 有 error / 2 用法、读取、JSON 或 front matter 解析失败。
- 安全边界：`file:line` 以 `--repo` 的 realpath 为界，越界不读文件；符号链接不能逃逸。
- 不做：不判断结论是否成立；只查**形式**。

### 5.4 `brief`（v0.1 已实现）

- 输入：`--task=<任务包.json>`；`--role-card` 可选（缺省按 `role` 找 `<kit>/08-角色卡/<role>.md`，找不到只警告）；`--out`（已存在需 `--force`）。
- 任务包：与 `check-return` 共用顶层扁平模型（§6.2）；旧嵌套给迁移警告，不转换。
- 输出：Markdown 任务书，固定顺序（front matter → 基本信息 → 目标/非目标 → 工作项 → 验收判据 → 施工自检 → 经验 → 文档影响 → 角色卡 → 红线 → 输出 schema → 验证计划 → 交付方式）。
- 文档影响：任务包 `doc_impact` 有 `update` 时逐条渲染 ``- 需更新：`path` ``，有 `note` 时渲染 `- 说明：…`；未声明时正文写 `未声明`，并在 stderr 追加一条 warning（任务书照常生成、exit 0、同输入逐字一致；warning 不写进 Markdown）。它和 `check-return` 的 DOC-01 共用 `src/core/task-package.ts` 的解析结果。
- 经验：任务包给 `experience.note` 检索记录与候选，最多 3 条（超出截断并警告）；有 note 时先渲染 `### 检索记录`，再列候选；没有候选但有 note 时写“未注入候选。”，只有两者都没有时才写“无命中”。`experience` 的 `candidates`/`rejected`/`added` 都为空数组、`note` 缺失或空白时，stderr 追加一条“缺检索记录”warning（派单前提醒）；仍 exit 0、任务书照常生成，warning 不写进 Markdown。
- 判据：同输入逐字同输出；不写当前时间；`verified_against` 只来自任务包。
- 不做：不拆任务、不决定派给谁、不自动检索经验库（检索由主会话跑 `lesson suggest`）；启动包版本不符的 exit 2 由 `doctor` 负责，本命令未做。

### 5.5 `doctor`（v0.1 已实现）

- 输入：`--dir`（默认 cwd）、`--check-index=<目录>:<文件>`（可选）、`--fix`、`--json`。
- 检查：D1 配置可读；D2 启动包目录/版本说明可读；D3 版本一致（**只警告**）；D4 三个工程目录；D5 review 目录（warn）；D6 索引一致（可选）；D8 操作者 home/经验库（库缺失只 warn，不创建目录）。
- `--fix`：只创建 `docs/engineering/{tasks,evidence,ledger}`，不写文件、不建 review。
- 退出码：0 无 fail / 1 有 fail / 2 用法、配置解析、读取错误。
- 不做：不自动修版本、不自动生成索引。

### 5.6 `score`（v1.1 已适配，分母来自清单）

- 输入：`--evidence=<证据.json>`；`--standard` 可选（默认 `.flow.json` 的 kit 标准）；`--checklist` 可选（默认 kit 的 `07-基准/基准-软件工程审计清单-v1.0.md`）；`--json`。
- 标准：从 Markdown 解析版本、16 维权重（和=100）、等级表（v1.1 的 `95 ≤ 分数 ≤ 100` / `88 ≤ 分数 < 95` / `分数 < 68`，必须连续覆盖 0—100）、封顶值（支持小数，如 67.9）；失败 → exit 2，不回落默认。
- 清单：配对审计清单解析 16 维条目 ID 与条数（v1.1 共 187 条）；缺失/坏清单 → exit 2，**不回落证据条数**。
- 计算：分母 = 清单条数 − 条目 N/A；证据没给的清单条目记 `missing`（0 分、计入分母）；维度分 = 实得 ÷ ((清单条数 − N/A) × 4) × 100；N/A 只从分母剔除；只有整维 N/A 才剔除权重。
- 证据 ID：必须在清单内；清单外 ID → exit 1。缺条目/显式未验证 → `provisional=true`。
- 覆盖：`coverage` = 有 score 且 `evidence` 非空的条目 / (清单条数 − 条目 N/A)；有 score 无证据 → `evidenceMissing`，不计覆盖并标暂定。
- 版本：证据 `standard.version` 与标准文件版本不一致 → exit 1（不警告放行）。
- 哈希：报告带 `standardHash`/`checklistHash`（原文 sha256），用于复现与“规则是否换过”的核对。
- 判级：按**未取整**原始总分（封顶后按封顶值）；展示保留 1 位小数。命中 gate → 封顶（v1.1 为 67.9，D）。
- 退出码：0 成功 / 1 证据非法（含清单外条目）/ 2 用法、读取、标准/清单解析失败。
- 兼容：可读 v1.0 旧标准格式与对应清单（`95—100`、`< 68`、整数封顶 69）；N/A 语义统一按 v1.1。
- 不做：不给条目打分、不判断 gate 是否真的命中。

### 5.7 `lesson`（v0.1 已实现）

- `lesson add --from=<交付.md> [--to=operator|project] [--allow-unsafe] [--ledger] [--dir]`：读 `## 本次发现` 六字段，默认追加到操作者库 `$FLOW_HOME/experience/ledger.md`（`OP-xxx`）；`--to=project` 写项目台账（`L-xxx`）。六个字段必须每个一行、以 `-` 开头（中英文冒号均可）、值非空，否则收录失败（缺字段/编号列表/空值 → 1）；`无/无新增…` 不收录；缺节/缺字段/重复哈希 → 1；读/写 → 2。
  - 操作者收录前扫描六字段中的绝对路径、Windows 盘符路径、IPv4（127.0.0.1 除外）、邮箱、非 localhost URL、16 位以上 hex/UUID；命中逐条列出并退出 1，`--allow-unsafe` 覆盖并打印「未脱敏，待复核」；`--to=project` 不扫描。
  - 显式 `--ledger` 且未给 `--to` 时按项目台账处理（保留旧用法）；`--to=operator` 与 `--ledger` 同时出现退出 2。`FLOW_HOME` 为空/相对路径退出 2 并点名变量。`check-return` 会按同一格式提前给 warning（见 §5.3/§7）。
- `lesson list [--source=operator|project|all] [--json]`：缺省 all，合并操作者库与项目台账，逐条带 `[operator]`/`[project]`；`--json` 条目带 `sourceDomain`。缺库人类模式提示，`--json` 输出空 `entries`。
- `lesson suggest [--role] [--path] [--tag] [--limit] [--include-kit] [--json]`：只读检索候选；词命中 1 分，按分降序、ID 升序；输出命中原因；不改台账、不自动采用。
  - 默认合并操作者 + 项目两源；条目带 `source=operator|project`，hit 以经验域开头。操作者库缺失不是错误：`--json` 带 `operator{state,path,entries}`，不静默当命中；操作者库损坏/不可读按读取/解析错误 → 2（与项目台账一致）。
  - `--include-kit`：再读 `<--dir>/.flow.json` 的 `kit.path/06-通用经验/README.md` 条目表（ID/主题/使用时机/成熟度/作用域），三源候选按分数合并（同分 operator → project → kit）、按 `source:id` 去重、最后统一 `limit`；条目带 `source=operator|project|kit`，通用条 `hit` 以 `kit/06-通用经验` 开头。
  - 通用库未配置/目录/README 缺失或 README 解析不到条目：stderr 给可见警告，`--json` 追加 `includeKit`、`kit{state,path,readme,entries,reason}` 与 `warnings`；项目台账/操作者库结果仍返回。
  - 只读：不改项目台账/操作者库、不写启动包、不把项目信息写进通用库。
  - MCP `flow_lesson_suggest` 传 `include_kit:true` 等价本旗标（见 §18.1）；默认不传时同样合并操作者 + 项目两源。
- `lesson promote --id=<OP-001|L-001> [--out] [--force]`：生成启动包晋级提案（E1/GLOBAL/PROPOSED），**不写启动包、不改台账**；`OP-` 读操作者库并标「操作者经验库/跨项目证据」，`L-` 读项目台账。
- 台账：项目 `docs/engineering/ledger/经验台账.md`（`L-001` 递增）；操作者 `$FLOW_HOME/experience/ledger.md`（`OP-001` 递增，首次 add 才建目录与表头）。内容哈希 = 触发信号+结论+证据 的 sha256 前 12 位；收录日期只取回执 `last_verified`；解析器按 `L-`/`OP-` 前缀区分，共享同一份解析/递增/检索纯函数。
- 写盘：台账原子写；`add` 用 `<ledger>.lock` 加简易锁（已存在 → exit 2，提示确认后删锁），锁覆盖“读台账—判重—写”。
- 不做：不自动晋级、不合并同主题、不把现有 L-xxx 自动迁移到操作者库。

### 5.8 `handoff`（v0.1 已实现）

- 输入：`--dir`（默认 cwd）、`--out`（已存在需 `--force`）、`--gate-report`（默认 `<dir>/docs/engineering/evidence/gate-latest.json`）、`--json`。
- 事实：分支/HEAD/最近提交、origin 与 ahead/behind、工作区改动数、`.flow.json` 的 project/kit 版本、最近闸门（passed/failed/步骤数/失败步骤 + **报告 HEAD/适用性**）、未验证项（扫 `交付-*.md` 的 `## 未验证`，实质内容才列）。
- 适用性：报告 `head` + `worktreeHash` 与当前一致 → `current`；任一不同 → `stale`；旧报告缺字段 → `unknown`。过期报告不能当“当前通过”。
- 输出：Markdown 事实各节 + `## 交付记录自决与待复核` + `## 判断（留空）` + `## 下一步（留空）`；**不写建议**。
- 自决与待复核：扫 `交付-*.md` 的 `## 自决记录` / `## 需要人工复核`，只展开至少一节为 present 的交付记录（有节逐条列出、显式“无”写“无”、空节写“（空）”、缺节写“未提供”）；两节都缺/空的旧记录不展开，节尾汇总「另有 N 份旧交付记录未提供两节，已省略」。只进 Markdown，`--json` 的事实对象不新增字段。
- 非 git / git 读取失败 → exit 2；坏闸门报告只记 unreadable/invalid，不阻断。

### 5.9 `gate`（v0.1 已实现）

- 输入：`--config`（默认 `<dir>/gate.json`）、`--dir`、`--report`（默认 `docs/engineering/evidence/gate-latest.json`）、`--dry-run`、`--json`。
- 配置：`steps[]`，每步 `id/name/command` 必填，`timeoutMs` 可选（默认 120s）。
- 执行：按顺序 `spawnSync`（shell，cwd=项目根），捕获 stdout/stderr 尾部，失败即停，后续 `skipped`。
- 报告：`{head, worktreeHash, worktreeDirty, configHash, standardVersion, kitVersion, ranAt, ok, steps:[{id,name,command,status,exitCode,durationMs,stdoutTail,stderrTail}]}`；`head`/`worktreeHash` 非 git 为 null；`worktreeHash` 排除报告文件自身。
- 预览（`--dry-run`）：只读配置并输出 `{dryRun:true, configPath, reportPath, steps:[{id,name,command,timeoutMs}]}`；**不执行命令、不写报告、不追加运行台账**；配置错误仍 exit 2（与正常执行共用解析路径，不因预览放宽）；人类输出首尾都标明“只是预览”。不带该旗标时行为完全不变。
- 退出码：0 全过 / 1 有失败 / 2 配置或读写错误。
- 安全：命令来自本地配置，视为可信；不联网、不重试、不自动修。

### 5.10 `evidence`（v0.1 已实现）

- `evidence add --from --topic [--date] [--command] [--dir] [--force] [--json]`：复制源文件到 `docs/engineering/evidence/<topic>-<date>.<ext>`，计算 sha256/size，更新 `index.json`。
- `evidence list [--dir] [--json]`：按 name 升序输出。
- 同名默认 exit 1（`--force` 覆盖并替换索引条目）；日期严格 `YYYY-MM-DD`；无扩展名源 → 2。
- 索引：数组 `{name,sha256,size,source,command?,date}`；损坏 → exit 2；索引用临时文件 + rename 原子写。

### 5.11 `review`（新增：变更批次复核包）

- 输入：`--tasks=<ID[,ID]>`（必填；ID 只允许字母/数字/下划线/短横线，挡住 `../` 路径穿越）、`--dir`（默认 cwd）、`--out`（已存在需 `--force`）、`--json`。
- 读取：`<dir>/docs/engineering/tasks/<ID>.task.json` 与 `交付-<ID>.md`；缺任一个、任务包坏 JSON、回执 front matter 坏 → 退出 2 并点名路径。任务包没写 `title` 时显示“（任务包未写 title）”，不编造。
- 输出（Markdown）：批次信息（`as_of` = 当前 git HEAD 短 SHA 或 `unknown`；任务数 + 任务列表）→ 逐任务（一句话结果 / 自决记录 / 需要人工复核 / 未验证）→ 闸门事实 → `## 建议下一步（待人工判断）`（留白）。
- 闸门事实：读 `<dir>/docs/engineering/evidence/gate-latest.json`，给 `ok/head/ranAt` 与对当前 HEAD 的 `current|stale|unknown`；判定直接复用 `src/core/handoff.ts` 的 `parseGateReportFact`（报告 HEAD + 工作区哈希口径一致），不另造一套。缺报告/坏报告只记 `unknown`，不让复核包失败。
- `--json`：`{schemaVersion:1, ok, asOf, tasks[], gate{state,head,ranAt,ok}}`；`tasks[]` 带 `id/title/taskPath/receiptPath/oneLineResult/selfDecisions/reviewItems/unverified`，两节与未验证是 `{title,state,content,noChange,items}`（`state` 区分 `missing/empty/present`）。与 `--out` 同用时 JSON 走 stdout、Markdown 写文件。
- 判据：不编造判断、不写当前时间（同输入逐字一致）；默认只写 stdout，`--out` 才写文件；退出 0 成功 / 2 输入读取或 `--out` 冲突。
- 不做：不判断回执结论是否成立、不替人决定“下一步”、不写审查结论、不引入阶段/phase 状态机（阶段总结等边界稳定后再说）。

### 5.12 `guard`（新增：默认推送护栏）

- `guard install [--force] [--dir] [--json]`：把内置 **POSIX sh** pre-push hook 写到 git **实际读取**的 hooks 目录，权限 0755。普通仓库是 `<absolute-git-dir>/hooks/pre-push`；linked worktree 里 git 读 common hooks（`git rev-parse --git-path hooks`），所以不能用某个 worktree 的 git-dir 拼路径——那里写了 git 不会执行。
  - 幂等：内容与内置一致时不重写、不备份，只补 0755；
  - 冲突：已有不同 hook 且没 `--force` → 退出 1，不动旧文件；`--force` 先把旧内容写到同目录 `pre-push.bak` 再覆盖；
  - 非 git 仓库 → 退出 2；读/写失败 → 退出 2。
- `guard status [--dir] [--json]`：`installed`（内容与内置一致）/ `outdated`（存在但不同或不可读）/ `missing` / `not-git`；`--json` 为 `{schemaVersion:1, status, gitDir, hookPath, executable}`。状态本身是报告，missing/outdated 仍退出 0；用法/读取错误才退出 2。
- hook 契约：读 `<git-dir>/flow-push-token`（一行 `<HEAD> <epoch>`）；当前 HEAD 完全一致且未过期 → 放行；缺失/不可读/格式非法/HEAD 不匹配/过期 → 退出 1，并提示“默认护栏，可被 `--no-verify` 绕过”。hook 不依赖 Node，不读 stdin、不区分远端。
- **不是硬保证**：`--no-verify`、未安装 hook、`core.hooksPath`、其他工作树、远端无保护都能绕开；硬保证只能来自远端保护或人工审批。
- 不做：不自动安装（安装由人或流程显式执行）、不改 `core.hooksPath`、不配置远端保护、不模拟 `--no-verify`。

### 5.13 `push`（新增：默认护栏下的推送）

- 输入：`--review=<复核包.md>` 或 `--now --reason="理由"`（二选一）；`--dry-run`、`--dir`、`--json`；`--` 之后的参数原样传给 `git push`。
- 校验顺序与退出码（顺序固定，环境先于参数）：
  1. 非 git / 读不到 HEAD / 读不到工作区状态 → 2；
  2. 工作区不干净 → 1（与 gate 同口径排除本地产物 `gate-latest.json`、`runs.jsonl` 后再判）；
  3. 最近闸门报告（`docs/engineering/evidence/gate-latest.json`）缺失/不可读/无法解析/未通过/对当前 HEAD + 工作区哈希不是 `current` → 1，并提示先重跑 gate；
  4. `--review` 与 `--now` 同给 → 2；
  5. 两者都没给 → 1；
  6. `--now` 的 `--reason` 为空（或 `--reason` 没配 `--now`）→ 2；
  7. `--review` 文件不存在/不可读 → 2；没有 `- as_of：` 行、或 as_of 不是当前 HEAD 的完整 SHA/前缀 → 1。
- 闸门判定复用 `parseGateReportFact` + `worktreeSnapshot`（handoff/review 同一口径），不另写一套；旧报告缺绑定字段按 `unknown` 拒绝。
- 复核包 `as_of` 由 `flow review` 写成短 SHA，按前缀匹配；**复核包建议写到 `.scratch/` 等被 `.gitignore` 忽略的路径**——提交它会改变 HEAD，让 as_of 立即过期。
- 执行：写 `<git-dir>/flow-push-token`（0600，`<HEAD> <epoch>`，TTL 300s）→ `git push`（`--` 之后原样透传）→ 无论成败 finally 删令牌；git 退出码原样返回。令牌在 git-dir 内且按 worktree 分开，linked worktree 各用各的。
- `--dry-run`：只做全部校验并打印将执行的 `git push` 命令（含 cwd），不写令牌、不推送、不追加运行台账；退出 0。
- 真实推送（不带 `--dry-run`）成功后追加一条 `runs.jsonl`：`command=push`，含 `runId/ts/argv/head/worktreeHash/ok/durationMs`；`--now --reason` 的理由原样进 `argv`，可用 `flow log --command=push` 读到。不写命令输出正文。台账写失败只警告，不改变 git 退出码。
- 调用 git 时设 `GIT_TERMINAL_PROMPT=0`（非交互：缺凭证直接失败，不卡在提示符）；`--dir` 应是仓库根——与 gate 一样，指向子目录时 `git status` 的路径可能与排除项对不上。
- `--json`：成功/失败都是单对象（`ok` 反映 git 是否成功，非 0 时退出码仍是 git 的），字段 `{schemaVersion, ok, dryRun, mode, head, gitDir, tokenPath, token, argv, command, cwd, runId, durationMs, gitExitCode, runLog, reviewAsOf?, reason?, stdoutTail?, stderrTail?}`；校验拒绝走错误信封，退出 1/2。
- **不是硬保证**：`--no-verify` 可绕过 hook；本命令只做默认护栏，不宣称“不可能推错”。
- 不做：不自动 commit、不自动 push、不配置远端保护、不实现 phase/autonomy；`doc check` 是独立命令（见 §5.15），不在 push 里内联。

### 5.14 其余（P2 概要）

- `ledger`：缺陷/风险 ID 分配与状态机校验。
- 多项目索引、DSH 插件（复用命令，不重写逻辑）。

### 5.15 `doc`（新增 v1：文档系统最小版）

- 输入：`doc init [--dir] [--json]`、`doc check [--dir] [--json]`；`--dir` 是项目根目录，配置文件固定在 `<dir>/docs/.doc-system.json`。
- 配置契约（沿用启动包模板字段，未知字段忽略）：
  - `format_version` 必须为 `1`；`project` 非空字符串；
  - `allow_empty_managed_docs` 布尔（缺省 false）；
  - `managed_docs` 是相对 `docs/` 的字符串数组；空数组且未显式 `allow_empty_managed_docs: true` → 退出 2；
  - 缺配置/坏 JSON/字段类型错 → 退出 2，提示 `flow doc init`。
- 配置是**唯一纳管来源**：`init`、`check`、gate 不各自维护清单；`init` 不会把已存在的 DESIGN 等自动塞进 `managed_docs`。`init` 的 `project` 取目标目录 basename，不读 `.flow.json`（初始化不依赖流程配置）。
- `doc init`：幂等创建 `docs/README.md`、`docs/summaries/README.md`、`docs/design/` 与 `.doc-system.json`；已存在文件跳过、不覆盖；`managed_docs` 只含生成的 `README.md` 与 `summaries/README.md`；人类输出逐项列“新建/跳过”，`--json` 返回 `{schemaVersion,ok,docsDir,created,skipped}`。
- `doc check`（v1 子集，**不检查**章节结构）：
  - 9 项必需元数据缺失/空：`title`、`doc_type`、`maintenance_mode`、`status`、`owner`、`audience`、`source_of_truth`、`last_verified`、`verified_against`；
  - 枚举：`doc_type` 9 类、`maintenance_mode` 3 类、`status` 4 类；`last_verified` 必须是 `YYYY-MM-DD`；
  - `status: active` 的 `current-state`/`contract`：`verified_against` 不得是 `not-version-bound`/`unknown`/`pending`/`tbd`（大小写不敏感）；
  - `status: deprecated`：`replaced_by` 非空，本地目标必须存在（http(s) 允许；多个目标用逗号/分号/空白分隔）；
  - 正文本地 Markdown 链接（含图片）必须可达：忽略 http(s)/mailto/#/data，忽略 fenced code 与行内代码示例；相对路径按文件所在目录解析；空目标报错；
  - 纳管项必须是 docs 内存在的 `.md`；越界/缺失/非 `.md` 记为 error（退出 1），不是输入错误；
  - **明确不检查**：doc_type 必需章节、`generated` 三节、legacy LESSON 例外、外部链接可达、reference-style 链接；完整规则仍以启动包 `check-doc-system.py` 为准。
- 输出：
  - 人类模式逐条列出 `[error] <path>：<message>`，末尾 `checked=N errors=M`；
  - `--json` 固定 `{schemaVersion:1, ok, docsDir, checked, errors:[{path,message}]}`；`docsDir` 是绝对路径，`errors[].path` 相对项目根（`--dir`）；同输入两次逐字一致；有 error 仍是报告对象（`ok:false`），不是错误信封；
  - 退出码：0 无 error / 1 有 error / 2 输入或配置错误；不打印堆栈。
- 本仓库狗粮：`.doc-system.json` 纳管 6 篇（`docs/README.md`、`summaries/README.md`、`DESIGN.md`、`RUNBOOK.md`、`TECH-DEBT.md`、`design/协作模型-v1-2026-10-28.md`）；`gate.json` 的第二步 `doc-check` 跑 `node src/cli.ts doc check --json`（timeout 30000），失败即停语义不变。
- `docs/engineering/` 与 `docs/kit/` 不纳入 v1 清单：前者由任务/回执的 CR 规则管，后者是启动包只读快照；`doc_impact` 只核对任务包声明，不改变纳管清单。
- 不做：不实现 doc_type 章节检查、`generated` 三节、legacy LESSON 例外、不生成摘要、不新增 MCP 工具、不做与启动包检查器的一致性测试；`doc_impact` 闭环见 §5.3/§5.4/§6.2/§7（DOCSYS-02）。

### 5.16 `dispatch`（新增：角色感知的派单 prompt）

- 输入：`--task=<任务包.json>`、可选 `--role-card`、`--executor`（抬头标签）、`--out`（已存在需 `--force`）。只读：不派单、不起进程、不写回执；唯一写操作是 `--out`。
- 角色：任务包 `role` 必填（`auditor` / `builder` / `reviewer` / `ops`）。`auditor`/`reviewer` 的 prompt 在角色规程前插入 `## 零、角色边界（优先于角色规程）`：独立审核者、不是实现者；本任务只读；与角色规程冲突以本节为准；结论必须是 `ACCEPTED` / `CHANGES_REQUESTED` / `BLOCKED` 并给可复核证据；不替主会话写 gate 结论、不改任务包。
- 回执路径统一为 `docs/engineering/tasks/交付-<任务ID>.md`：角色只影响 prompt 边界与权限，不影响回执位置。`check-return` / `review` / `auto` / `handoff` 都按这一处路径读回执，避免审核角色写到 `review/` 后链路找不到。调用方必须把同一路径传给 `check-return --receipt`。
- prompt 组成：抬头（执行器/任务 ID/任务包/回执/角色）→ 审核角色边界（仅审核角色）→ 角色规程（builder/ops 用 `skills/project-flow-builder/SKILL.md`；auditor/reviewer 用 `skills/project-flow-auditor/SKILL.md`；均去 front matter）→ `flow brief` 任务书 → 交付前硬性检查（front matter 六字段、判据 ID、变更文件、未验证、经验交付检查、自决/复核两节、check-return 自检）→ 边界（允许/禁止路径、只读、不 push/不 gate/不改任务包）→ 结束语。
- 审核角色的 `read_only` 在 prompt 中强制为真；任务包没写 `allowed_paths` 且不是只读时仍给 warning（不阻断）。
- 判据：同输入同输出；不写当前时间；`--out` 原子/冲突保护与 `brief` 一致；任务包坏、规程缺失、输出不可写 → 退出 2 并点名。
- 不做：不自动检索经验、不判断任务该派给谁、不校验 `--executor` 是否真的可用、不拆任务、不启动调度器。

### 5.17 `run`（新增：按角色派单并调用执行器）

- 输入：`--task`（必填）、可选 `--profile`、`--models`（默认 `./models.json`）、`--dir`（执行器工作目录与台账根，默认当前目录）、`--role-card`、`--dry-run`、`--json`。
- 角色到 profile：显式 `--profile` 优先；否则读 `models.json` 的 `roles[role]`；再否则用与 `role` 同名的 profile；都没有 → 退出 2，错误点名 role、已声明 roles 与 profiles。
- 候选：`profiles.<profile>.prefer` 的顺序；最多尝试 `retry.maxAttempts` 个。每个候选用 `executors.<executor>.command` 拼 argv（占位符 `{dir}`/`{model}`/`{effort}`/`{prompt}`/`{receipt}`；prompt 默认 stdin，`promptVia=arg` 或显式 `{prompt}` 才进参数；`{receipt}` 解析为本次回执的绝对路径，命令用到但没有回执路径时退出 2）。
- 失败分类：只看执行器输出（stdout + stderr + spawn error）。先匹配 `quotaPatterns` → `quota`，换下一个候选；再匹配 `authPatterns` → `auth`，立即停并提示先修登录；其余 → `other`，停。额度不主动探测，也不自动切回。
- 台账（均在 `<--dir>/docs/engineering/evidence/`）：
  - `quota.jsonl`：每次尝试一行，保留既有字段并增加 `runId/taskId/role/profile/receiptPath`；记录 `failure/signal/durationMs`。
  - `agent-runs.jsonl`：每次尝试一行，`{schemaVersion:1, at, runId, taskId, role, reviewer?, profile, model, executor, attempt, exitCode, failure, signal, durationMs, receiptPath}`；同一 run 的多次尝试共享 `runId`。用于回答“谁在哪个任务上、用什么模型/执行器做了什么”，也是独立审计判断独立性的旁路证据。
  - 台账写失败静默，不阻断派单；`--dry-run` 不启动进程、不写台账。
- 结果：`ok` 表示至少一次非 dry-run 尝试成功；`exhausted` 表示全部候选失败；`authBlocked` 表示因登录问题停止。人类输出列候选顺序、失败原因与回执路径；`--json` 单对象（`schemaVersion:1` + `RunResult`）。
- 退出码：0 成功 / 1 全部候选失败或登录阻断 / 2 用法、任务包、models 配置、profile 解析错误。
- 安全边界：执行器权限由 models.json 的命令决定；审核角色应使用只读命令（如 codex `-s read-only`），并配 `-o {receipt}` 让 CLI 在宿主侧把最后消息写进回执，模型本身不改仓库；审核 prompt 的结束语要求“完整回执作为最后一条消息”，否则 `-o` 只会拿到三句摘要。`run` 不自动 commit/push/gate，不修改任务包，不替执行者写回执。
- 不做：不做常驻调度器/自动 DAG、不做文件锁或并行安全调度、不做主动额度探测、不自动切回、不校验回执内容（另由 `check-return` 做）。

### 5.18 `runs`（新增：只读查询派单台账）

- 输入：可选 `--task=<任务ID>`、`--role=<角色>`、`--limit=<正整数>`（默认 20）、`--dir=<项目目录>`（默认当前目录）、`--json`。`--task` / `--role` 为空值、`--limit` 非正整数 → 退出 2 并给 `flow runs` 用法。
- 读取：`<--dir>/docs/engineering/evidence/agent-runs.jsonl`（路径复用 `AGENT_RUN_LOG_RELATIVE`）。台账不存在时返回空结果、退出 0，stderr 说明“未找到派单台账”并给路径；目录不存在或不可读 → 退出 2。空行跳过；非 JSON、缺 `schemaVersion`、字段类型不符计入 `invalid` 并在 stderr 提示，不阻断有效记录。
- 投影：有效行只保留 `AgentRunEntry` 字段（`schemaVersion/at/runId/taskId/role/reviewer?/profile/model/executor/attempt/exitCode/failure/signal/durationMs/receiptPath`），额外字段丢弃；`reviewer` 仅在存在时带出。不把坏行静默当有效。
- 排序与过滤：先按 `at` 降序；同一 `at` 保持文件顺序反转。`--task` / `--role` 精确匹配、可组合；未命中同样退出 0。
- 输出：人读每行含 `runId/taskId/role/profile/model/executor/attempt/exitCode`，`failure` 非 `none` 与 `reviewer` 存在时一并显示；超过 `--limit` 时提示“另有 N 条”。`--json` 为单对象 `{schemaVersion:1,ok:true,path,total,invalid,records}`：`total` 是过滤后命中数（截断前），`records` 是截断后的投影。
- 退出码：0（读到或空结果）/ 2（用法、目录或读取错误）。
- 不做：不写台账、不启动执行器、不改任务包、不做跨项目聚合、不改 `agent-runs.jsonl` 字段定义。

---

## 6. 数据格式

### 6.1 `.flow.json`

```jsonc
{
  "schemaVersion": 1,
  "project": "项目名",
  "kit": { "path": "/绝对路径", "version": "v4.6" },
  "generator": "project-flow 0.0.1",
  "createdAt": "ISO-8601"
}
```

`schemaVersion` 拟新增（现有 `.flow.json` 没有），方便以后迁移；`kit.path` 用绝对路径，换机器时由 `doctor` 报出。

### 6.2 任务包（v1，顶层扁平）

**格式**：JSON 存结构化字段；**顶层扁平是唯一规范模型**，`brief` 与 `check-return` 共用同一解析器，同一份 `task.json` 全程不转换。

**旧格式迁移**：旧 `access.*` / `review.*` 仍可读，但 stderr 会给逐字段迁移警告；顶层与嵌套冲突时**顶层优先**并告警。新任务包不要再写嵌套。

```jsonc
{
  "id": "AUD24-T12",
  "title": "R1 P2 残余读路径与聚合收口",
  "role": "builder",                  // auditor | builder | reviewer | ops
  "objective": "R1 P2 残余读路径与聚合收口",
  "non_goals": ["不改幂等/迁移", "不碰生产"],
  "repo": { "path": "/abs/repo", "head": "3a07dbe" },
  "read_only": false,
  "allowed_paths": ["src/services/analytics.service.ts", "tests/**"],
  "forbidden_paths": ["package*.json", "docs/audit/evidence/**"],
  "required_reading": [
    { "path": "07-基准/基准-软件工程质量标准-v1.0.md", "section": "§1.1 打分锚点" },
    { "path": "00-核心规范/工程质量与风险分级.md", "section": "R1—R6" }
  ],
  "risk": "L3",
  "criteria": [
    { "id": "A1", "statement": "组合键只取 analytics.view 范围", "evidence": "test" }
  ],
  "experience": {
    "note": "项目库 lesson suggest 无命中；通用库 06-通用经验 命中 LESSON-GEN-013。",
    "candidates": [
      { "id": "L-002", "hit": "role=builder", "rule": "静默回落等于事故", "why": "两次参数 bug 都源于静默", "evidence": "DESIGN §10.1" }
    ],
    "rejected": [{ "id": "L-007", "reason": "误命中" }],
    "added": [{ "id": "L-020", "reason": "机器未覆盖" }]
  },
  "doc_impact": {
    "update": ["docs/DESIGN.md", "README.md"],   // 仓库相对路径；拒绝绝对路径与 .. 段
    "note": "不需要更新文档时写说明；update 与 note 至少一个"
  },
  "red_lines": ["R1", "R6"],
  "output_schema": {
    "columns": ["条目", "结论", "证据", "缺什么"],
    "sections": ["改动文件", "验证记录", "未验证", "建议"],
    "max_words": 1500
  },
  "reviewer": "main",
  "review_level": "L3",
  "plan_version": 1
}
```

没有纳入：估算、关键路径、DAG、契约冻结状态（原草案列出的施工类字段；当前单人单批次用不上，等施工任务多了再加）。

**`doc_impact`（可选，DOCSYS-02）**：`update` 是非空字符串数组，每条被 trim 并归一为仓库相对 posix 路径（`./`、反斜杠、重复 `/` 折叠；绝对路径、Windows 盘符/UNC 与任何 `..` 段直接报错）；`note` 是非空字符串；两者至少要有一个。字段存在但为空（`{}`、`update: []`、空白 `note`）或类型错 → 任务包解析失败、命令层退出 2 并点名字段；**不写该字段的旧任务包行为不变**。解析/类型校验只在 `src/core/task-package.ts` 一处，`brief` 渲染 `## 文档影响` 与 `check-return` 的 DOC-01 读同一份 `TaskPackageCommon.docImpact`；两个入口对“未声明”的判断共用 `hasDocImpactDeclaration`，不各写一份。

### 6.3 回执（交付记录）

复用现有 front matter：

```yaml
---
title: 交付记录 AUD24-T12
doc_type: record
status: DONE            # DONE | DONE_WITH_UNVERIFIED | READY_FOR_REVIEW | BLOCKED | REJECTED
owner: 施工子 Agent
last_verified: 2026-10-24
verified_against: 3a07dbe
---
```

正文固定节：`一句话结果 / 变更文件 / 逐条判据结论 / 验证证据（先红后绿）/ 未验证 / 自决记录 / 需要人工复核 / 本次发现 / 建议（单列）/ 经验系统交付检查`。

- `## 变更文件`：用反引号逐条列出改动路径（CR-04 的声明模式依据）。
- `## 自决记录` / `## 需要人工复核`：自由文本（列表或表格均可）。没有内容就写“无/无新增…”；缺节或空节时 `check-return` 只给 stderr warning（旧回执仍可用）；`review` 与 `handoff` 用同一判据把两节聚合给人读。
- `## 本次发现`：六个字段——触发信号 / 一句话结论 / 证据 / 适用范围 / 失效条件 / 复核日期；没有就写“无新增…”。`lesson add` 从这里收录。
- P0A 的旧交付记录没有这两节，按新格式会被 CR-04、`lesson add` 拦下；属格式升级，不是回归。

### 6.4 证据 JSON（`score` 输入）

```jsonc
{
  "standard": { "version": "v1.1" },          // 必须与标准文件版本一致，否则 exit 1
  "items": {
    "G1": { "score": 3, "evidence": "permission.middleware.ts:11" },
    "G2": { "score": 4 },
    "G3": { "unverified": true, "reason": "缺少最近一次渗透测试记录", "next": "补录 2026-10 报告" },
    "K1": { "na": true, "reason": "无多端" }
  },
  "dimensions": { "K": { "na": true, "reason": "无多端" } },
  "gates": [{ "id": "R1", "hit": false, "evidence": "docs/audit/..." }]
}
```

- 每个维度 A—P 必须有至少一个条目，或 `dimensions.<X>.na=true` + 非空理由；两者同时出现 → 非法。
- 条目键必须是审计清单里存在的 ID（如 `G1`）；清单外 ID → exit 1。
- 每项三选一：`score`（0—4 整数，可带 `evidence` 非空字符串）、`na:true` + 非空 `reason`、`unverified:true` + 非空 `reason`（`next` 可选）。
- 清单有、证据没给 → `missing`（0 分、计入分母）；有缺条目或显式未验证 → `provisional=true`。
- `coverage` = 有 score 且 `evidence` 非空 / (清单条数 − N/A)；有 score 无 evidence → `evidenceMissing`，不计覆盖。
- `standard.version` 必须与标准文件版本一致，否则 exit 1。
- 任一 `gates[].hit=true` → 总分封顶到标准里的值（v1.1 为 67.9，D）；`hitGates` 始终保留。

### 6.5 经验台账（`lesson` 输出）

项目台账默认路径 `docs/engineering/ledger/经验台账.md`，由 `lesson add --to=project` 追加；操作者库固定 `$FLOW_HOME/experience/ledger.md`，由默认 `lesson add` 追加，表头为 `# 操作者经验台账`、ID 为 `OP-xxx`。

```markdown
## L-001 · <一句话结论>
- 状态：CANDIDATE
- 来源：<回执路径> @ <verified_against>
- 收录日期：<回执 last_verified>
- 触发信号：...
- 一句话结论：...
- 证据：...
- 适用范围：...
- 失效条件：...
- 复核日期：...
- 内容哈希：<sha256 前 12 位>
```

- ID 从 `L-001` 递增；同内容哈希拒绝重复收录。
- `lesson promote` 只生成启动包晋级提案（E1/GLOBAL/PROPOSED），不写启动包、不改台账。

### 6.6 findings JSON

见 §4.3。规则 ID 形如 `CR-01`，与 §7 一一对应。

### 6.7 门禁报告（`gate` 输出）

默认 `docs/engineering/evidence/gate-latest.json`：

```jsonc
{
  "head": "完整 commit SHA 或 null",
  "worktreeHash": "git status --porcelain（排除报告文件）的 sha256 或 null",
  "worktreeDirty": true,
  "configHash": "gate.json 原文 sha256",
  "standardVersion": "v1.1",        // 配对标准文档标题版本；不可读 null
  "kitVersion": "v4.6",             // .flow.json kit.version；不可读 null
  "ranAt": "ISO-8601",
  "ok": false,
  "steps": [
    { "id": "check", "name": "类型检查 + 全部测试", "command": "npm run check",
      "status": "failed", "exitCode": 1, "durationMs": 1234,
      "stdoutTail": "…", "stderrTail": "…" }
  ]
}
```

- `status`：`passed` / `failed` / `skipped`；`exitCode` 被信号/超时终止时为 `null`。
- `worktreeHash` 排除报告文件自身，避免“写报告导致自己过期”；已跟踪脏文件的内容变化不改变 porcelain 哈希（已知限制）。
- `handoff` 用 `head` + `worktreeHash` 判 `current` / `stale` / `unknown`；旧报告缺字段 → `unknown`。
- stdout/stderr 只留尾部（4000 字符）；`handoff` 读这份报告作为“最近闸门”。
- **不提交到 Git**：`gate-latest.json` 是本地生成的绑定快照（含 HEAD/工作区哈希/时间），已加入 `.gitignore`；提交它会在下次 commit 后立刻过期。
- `--dry-run` **不写这份报告**、不追加 `runs.jsonl`；它只输出预览对象（见 §5.9 / §17.3），不是门禁报告。

### 6.8 证据索引（`evidence` 输出）

`docs/engineering/evidence/index.json` 是数组，按 `name` 升序：

```jsonc
[
  { "name": "生产日志-2026-10-25.log", "sha256": "…64 位…", "size": 12345,
    "source": "/tmp/prod.log", "command": "journalctl -u api", "date": "2026-10-25" }
]
```

- 同名证据默认拒绝；`--force` 覆盖文件并替换同 name 条目（不产生重复）。
- 索引损坏 → exit 2，不回落空数组。

### 6.9 推送令牌（`flow-push-token`）

`flow push` 在真实推送前写到 `<absolute-git-dir>/flow-push-token`，纯文本一行：

```text
<完整 HEAD> <过期 epoch 秒>
```

- 权限 0600；默认 TTL 300s；`flow push` 在 finally 中删除（成功、失败、git 被信号终止都删）。
- 只给 pre-push hook 读；不进入工作区、不提交、不同步。
- 按 worktree 分开（各 worktree 的 git-dir 不同），hook 是 common hooks 里同一份。
- 遗留情形：进程被 SIGKILL 时令牌可能留到过期（最多 300s），期间手动 push 也会被放行——这是“默认护栏不是硬保证”的一部分。
- 运行台账只记录 `command=push` 的元数据与 argv，不记录令牌内容与命令输出正文。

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
| CR-09 | 任务单「适用经验」/交付记录「经验系统交付检查」非空，“无命中/无新增”也算填了 | D8 | ✅ | 空栏 |
| CR-10 | 建议与结论分开 | D3 | 半 | 建议写进结论列 |
| CR-11 | 回执必须写「本次发现」；没有就写“无” | D8 | ✅ | 缺节/空节 |
| CR-12 | 实际改动 ⊆ 回执 `## 变更文件` 声明（`--base` 时） | RV-10 | ✅ | 实际多改未声明 |
| DOC-01 | 任务包 `doc_impact.update` 的文档必须出现在回执 `## 变更文件`（posix 归一化、精确匹配） | DOCSYS-02 | ✅ | 声明更新 `docs/DESIGN.md` 但回执没列 |

“半”= 结构可查、内容需人抽样。**机器先拦形式，主审只查结论成立不成立。**

**当前实现状态**：CR-01/02/04/05/06/07/08/09/11/12 与 DOC-01 已实现（`src/core/rules.ts`）；CR-03/CR-10 未实现，留人抽样。CR-06 只验证“先红后绿/exit 1 在 exit 0 之前”的形式，不证明红是真的；CR-07 只按 status 首个 token 判断；CR-11 只要求非空，“无”也算回答；CR-12 只在提供 `--base` 时执行，无 `--base` 明确警告范围受限；DOC-01 只比对“声明要更新的文档是否出现在回执”，不判断文档内容是否真的更新（那要人抽样）。

**文档影响 warning（非 CR 规则）**：任务包没有 `doc_impact` 时，`check-return` 在 stderr 追加一条 warning（DOC-01 没有清单可核对），`brief` 也在 stderr 提醒且任务书正文写“未声明”。判据共用 `src/core/task-package.ts` 的 `hasDocImpactDeclaration`；warning 不进 `findings`、不改 `summary`、不改退出码，旧任务包继续可用。

**经验检索记录 warning（非 CR 规则）**：任务包 `experience` 的 `candidates`、`rejected`、`added` 都缺失或空数组，且 `note` 缺失或空白时，`check-return` 在 stderr 追加一条 warning，提示先跑 `lesson suggest` 与读启动包 `06-通用经验`。任一字段非空即算查过库（候选全被 rejected 也算），不出现 warning。判据由 `src/core/experience.ts` 的 `hasExperienceRecord` 统一提供，`brief` 共用同一份判断。它不进 `findings`、不改 `summary`、不改退出码；旧嵌套任务包已同时有迁移警告，仍按同一规则追加。

**本次发现六字段 warning（非 CR 规则）**：回执 `## 本次发现` 内容不是“无/无新增…”且不满足 `lesson add` 的六字段格式（触发信号/一句话结论/证据/适用范围/失效条件/复核日期，每字段一行且以 `-` 开头、值非空、允许中英文冒号）时，`check-return` 在 stderr 追加一条 warning，提示 `lesson add` 会失败并要求改成一条六字段经验（没有新增写“无新增”）。格式判定由 `src/core/experience.ts` 的 `isNoDiscoveryContent` / `missingDiscoveryFields` 提供；warning 不进 `findings`、不改 `summary`、不改退出码，且与 CR-11 只查“节存在且非空”互补。

---

## 8. `brief` 生成规则

### 8.1 角色卡（启动包 `08-角色卡/`，待建）

固定七段：适用任务 → 必读片段（路径 + 章节）→ 允许/禁止 → 判据 → 输出 schema → 红线 → 证据要求。

首批四张：审计员、施工员、复核员、运维员。

**v0.1 现状**：启动包 V4.5 已建立 `08-角色卡/`（审计员/施工员/复核员/运维员四张）。`brief` 支持 `--role-card=<path>` 显式引用；缺省按 `role` 找 `<kit>/08-角色卡/<role>.md`，找不到只警告并生成不带角色卡的任务书；不读项目内草稿，保持单一来源。

### 8.2 经验注入（D7）

- **触发强度**：路径命中 glob ＞ 角色/任务标签 ＞ 关键词（兜底补漏）；
- **注入格式**：一句话规则 / 为什么（一句）/ 证据指针（路径#行或命令）；
- **预算**：top-3，约 150 token；
- **根本原则**：能变成检查的，不靠注入。

**v0.1 现状**：候选由主会话写进任务包 `experience.candidates`，`brief` 只渲染前 3 条并对截断警告；检索由 `lesson suggest` 提供，`brief` 仍不自动检索、不自动注入。
**2026-10-25 补充**：新增 `lesson suggest --role/--path/--tag` 做机器候选检索（命中原因可见）；主会话仍负责挑选与写入任务包，不自动注入 `brief`。

**2026-10-26 补充**：四步经验回路写入 `AGENTS.md` 与 `project-flow` skill：主会话 `lesson suggest` 选候选写任务包 `experience` → 子会话在回执写采用/未采用/新增 → 所有新经验进 `## 本次发现` 六字段，通用经验再另写 `docs/engineering/experience/GEN-<任务ID>.md` 提案（**重写脱敏，不复制项目原文**）→ 主会话复核并 `lesson add` / `lesson promote`；`promote` 输出含项目来源，不能直接当通用条目。派单前必须强制查操作者库、项目库与启动包 `06-通用经验` 三源（见 §21），检索结果写进任务包 `experience`；派单 prompt 必须显式提醒子会话交经验；操作者库、项目台账与启动包 `06-通用经验` 分域，项目侧不改 `docs/kit`。工具仍不自动注入或晋级。

**2026-10-26 工具化补充**：① `lesson suggest --include-kit` 把“多源检索”落成一条命令（当时为两库），合并后仍受 `--limit` 约束，来源状态显式（见 §5.7）；② 任务包 `experience.note` 记录检索结论，`brief` 先渲染 `### 检索记录` 再列候选（见 §5.4）；③ `brief` 在派单前、`check-return` 在回执时对全空 experience 记录在 stderr 追加 warning，不进 findings/退出码（见 §5.3/§5.4/§7）；④ DSH MCP 等价入口：`flow_lesson_suggest` 的 `include_kit` 透传 CLI `--include-kit`，`flow_check_return`/`flow_brief` 把 stderr warning 作为第二个 content 块（第一块分别是可解析 JSON/任务书 Markdown），工具数仍 18（见 §18.1）；⑤ 经验判据收敛到 `src/core/experience.ts` 的纯函数，`check-return` 另对 `## 本次发现` 非“无/无新增”且非六字段时追加 warning（提示 `lesson add` 会失败，不改 findings/退出码）。自动晋级与自动注入仍未做。

### 8.3 主会话是编辑，不是作者（D8）

机器给候选 + 命中原因；主会话只做增删否决，并各写一句理由。删 = 误命中；增 = 机器没覆盖（必须回补触发规则）。

### 8.4 确定性

同一输入两次输出必须逐字相同（可 diff）；不写时间戳、不随机排序、不依赖文件系统遍历顺序。

### 8.5 文档影响（DOCSYS-02）

任务包可选 `doc_impact`（见 §6.2），`brief` 在 `## 经验` 之后固定渲染 `## 文档影响`：`update` 逐条 ``- 需更新：`path` ``，`note` 渲染 `- 说明：…`；未声明时只写 `未声明`。`check-return` 用同一份解析结果执行 DOC-01（见 §5.3/§7）。渲染只依赖任务包，同输入逐字一致；warning 只走 stderr，不改变任务书正文/退出码。**没有做的**：不检查文档章节内容、不把 `doc_impact` 接入 `handoff`/`auto`、不反向生成回执的文档段落。

---

## 9. 设计决议（D1—D10，保留）

| # | 决定 | 要点 |
|---|---|---|
| D1 | 启动包定位 | 规范 + 模板 + 基准；**不负责调度**；“启动包 + 执行器 = 可自动分发的系统” |
| D2 | 不重构目录，加角色卡 | 新增 `08-角色卡/`，按角色组织“该拿哪几页”；现有 00—07 不动 |
| D3 | 回执与证据规范 | 证据分级 / 判据绑定 / 可复现 / 越界检查 / 判定分离；先红后绿；三级失败处理 |
| D4 | P0 顺序 | 原定 `brief` → `check-return` → `doctor` → `score`；**实际按证据调整为 `check-return` → `doctor` → `brief` → `score` → `lesson`** |
| D5 | 三条责任线 | 判断不代劳 / 规则单一来源（允许只读快照）/ 事实不生成 |
| D6 | 经验漏斗 | 现场 → 项目 → 通用；能变成检查的，不留成经验 |
| D7 | 经验注入 | 在 `brief` 里完成；三档触发；top-3；不让子 agent 自己翻库 |
| D8 | 任务单两栏 | 适用经验（开工填）+ 本次发现（收工填）；空着 = 没做 |
| D9 | 启动包 backlog | 角色卡 ×4、回执规范、模板两栏、交付记录经验栏、升 V4.5（**包侧仍未执行；工具侧已支持**） |
| D10 | 仓库内只读快照（2026-10-24） | `docs/kit/` 放启动包逐字节快照（commit + `SNAPSHOT.sha256`）；只读、不就地改；权威仍是源仓库 |

**实现状态**：D6 的“现场 → 项目”由 `lesson add` 落地，“项目 → 通用”由 `lesson promote` 生成提案；D7/D8 由 `brief` 渲染任务包里的经验候选（自动检索未做）；CR-11 已实现（回执强制写“本次发现”）。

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
3. **配置与启动包契约**：✅ `.flow.json` 已由 `doctor`/`brief`/`score` 读取；✅ 启动包路径改为 `--kit`/`FLOW_KIT` 显式指定（无个人默认）；❌ 版本仍解析 Markdown 标题，`kit.json` 清单未做；
4. **命令级测试**：✅ 总计 289 条（含 CLI、规则、标准解析、清单、原子写与命令层）。

### 10.3 修复顺序

| 时机 | 动作 | 成本 |
|---|---|---|
| ~~现在~~ | ✅ 已完成（2026-10-24）：tsc + engines + bin + 两个 bug + 命令级测试 | 1—2 小时 |
| ~~写 `check-return` 前~~ | ✅ 已完成：`core/` 分层 + `--json` + 声明模式（`FlowError` 用命令层错误类代替） | 约 1 天 |
| ~~写 `brief` 前~~ | ✅ 已完成：配置读取、角色卡可选、经验候选渲染（自动检索未做） | 约半天 |
| ~~随时~~ | ✅ 已建 Git 仓库（基线 `4abe660`） | 10 分钟 |
| ~~写 `score` 前~~ | ✅ 已完成：按标准 Markdown 解析（数字附件未做） | 需拍板 |

### 10.4 P0C 后的新风险

1. `score` 依赖标准 Markdown 表格格式；v1.1 的等级写法/封顶/覆盖率已适配，但表结构再变仍会 exit 2（有意，需要稳定的“数字附件”备选）。
2. `lesson` 的台账写已加锁 + 原子写；崩溃残留的 `.lock` 需要人工确认后删除（没有超时自动清理）。
3. `brief` 不校验启动包版本；角色卡已随 V4.5 建立（`08-角色卡/` 四张），但缺卡仍只告警。
4. 回执模板与 `check-return` 不同步：P0A 旧记录缺 `## 变更文件` / `## 本次发现`，新格式尚未进启动包模板。
5. `docs/kit` 快照已重同步到启动包 `2f9877b`（v4.6）；启动包 V4.5 已推远端，V4.6 快照待推，`brief`/`doctor` 读到的版本信息为 v4.6。
6. `gate` 用 `shell: true` 执行配置命令，超时只保证主进程被终止，子进程树可能残留；命令来自本地配置，视为可信。
7. `evidence` 的索引已原子写；`--force` 覆盖旧文件时若索引写失败无法恢复旧内容，只能提示重建索引；并发 add 仍可能后写覆盖。
8. `handoff` 未覆盖 detached HEAD、worktree/submodule、空仓库等 git 边界，失败时按 exit 2 处理。

---

## 11. 路线图

> 2026-10-25 按外部评审重排：先把“会让工具说谎”的三项修掉，再收 P1 评审项与 P2。

| 阶段 | 内容 | 前置 |
|---|---|---|
| **P0-a 地基** | ✅ 2026-10-24：类型检查、engines、bin、两个静默 bug、命令级测试 | — |
| **P0-b `check-return`** | ✅ 2026-10-24：9 条规则（含 CR-11）；CR-03/CR-10 留人抽样 | — |
| **P0-c 工具链** | ✅ 2026-10-24：`doctor`/`brief`/`score`/`lesson`；`score` 适配度量基准 v1.1 | — |
| **P0-d 评审修复** | ✅ **P0-1 任务包单一模型**、**P0-2 评分分母来自清单**、**P0-3 门禁报告绑定 HEAD** 全部完成 | — |
| **P1 评审项** | ✅ RV-04/05/09/10/16/17；✅ RV-06 模板同步（V4.5 角色卡/回执规范/模板两栏，已推远端）；RV-08 gate 说明已收口 | P0-d |
| **P2 评审项** | ✅ RV-14 经验检索；✅ RV-11/13/15/18 契约与流程（§17）；`ledger`/多项目/DSH 插件暂缓（见 §17.5） | P1 |

**关键依赖**：
- 启动包 V4.5（`08-角色卡/` + `00-核心规范/回执与证据规范.md` + 模板两栏）已落地，提交 `9c7d0d5` 并推远端；`docs/kit` 快照已同步。
- 度量基准 v1.1（187 条）在快照与活启动包里均就绪。

---

## 12. 开放问题（待拍板）

| # | 问题 | 选项 | 倾向 |
|---|---|---|---|
| Q1 | ~~`brief` 与 `check-return` 谁先~~ | 已定：`check-return` 先，2026-10-24 v0.1 完成 | — |
| Q2 | 权重/阈值从哪读 | 已定 v0.1：A 解析 Markdown 表格；B（数字附件）待启动包加 | — |
| Q3 | 谁跑这两个命令 | 已定：主会话跑；子 agent 只读任务书 | — |
| Q4 | ~~是否现在建 Git 仓库~~ | 已定：2026-10-24 建仓库，基线 `4abe660` | — |
| Q5 | V4.5 写在哪 | A 另开启动包工作区；B 授权本会话写外部目录 | 需你定（本会话沙箱只覆盖 project-flow） |
| Q6 | 任务包格式/字段 | 已定：JSON + Markdown（`brief`/`check-return` 已实现，字段见 §6.2） | — |
| Q7 | ~~`check-return` 在非 Git 项目怎么取 diff~~ | 已定：v0.1 用声明模式（`## 变更文件`）；git 模式未实现 | — |
| Q8 | 任务包存放位置 | `docs/engineering/tasks/<id>.task.json`，与现有 md 任务单并存 | 待确认 |
| Q9 | ~~是否加 CR-11（回执必须写“本次发现”）~~ | 已定：2026-10-25 加，check-return 9 条规则 | — |
| Q10 | ~~标准封顶 69 的等级~~ | 已由 v1.1 解决：封顶 67.9（D）；`score` 按 v1.1 输出 | — |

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
5. **文档同步**：README 的能力与退出码和实现一致；
6. **真实案例**：至少一个真实改动走通 `brief → 实现 → check-return --base → evidence → gate → handoff`；2026-10-25 的 `version --json` 为第一例（`DOGFOOD-01`，证据与回执已入库）。

---

## 15. 外部设计评审采纳（2026-10-25）

- 来源：`docs/engineering/review/评审-project-flow-规划-2026-10-25.md`（GPT-6，19 条）
- 结论：**全部采纳**。其中 3 条定为 P0（不修则工具会“说谎”），8 条 P1，5 条 P2，3 条为管理/保持项。
- 判定原则：凡“少填/漏报/过期结果能让检查放过”的，一律 P0；“能用但不可靠”的 P1；“安装/接口/指标”的 P2。

### 15.1 分级与处置

| # | 评审意见（摘要） | 级别 | 核实情况 | 处置 |
|---|---|---|---|---|
| RV-02 | 任务包契约不一致：`brief` 读嵌套 `access`/`review`，`check-return` 读顶层 | **P0** | **已核实**：`src/core/brief.ts:206`（`access.read_only`）vs `src/core/task.ts:6-16`（`allowedPaths`/`reviewer`） | 统一为一份 `TaskPackage`；加“生成→校验”贯通用例 |
| RV-03 | 评分只要求每维≥1 条，未对照标准完整条目清单 | **P0** | **已核实**：`src/core/standard.ts` 无条目数解析；`src/core/score.ts:256-270` 分母来自 `evidence.items` | 标准解析每维条目数；缺项记“未验证”，少填不得放大分数 |
| RV-07 | `gate-latest.json` 未绑定 HEAD/工作区/配置哈希，`handoff` 直接引用 | **P0** | **已核实**：`src/core/gate.ts` 无 head/commit/hash 字段 | 报告补 `head`/`worktreeHash`/`configHash`/`ranAt`；引用时标适用性 |
| RV-04 | 证据覆盖率口径：填报即计入，未要求证据指针 | P1 | 采信（未逐行核） | 区分“填报完整率/证据覆盖率”；计入前校验引用存在 |
| RV-05 | 规则版本仅警告、内容可变；旧标准套新 N/A 语义 | P1 | 采信 | 固定启动包提交或内容哈希；不兼容版本正式阻断 |
| RV-06 | CR-11 已实现、模板仍未升级；文档同时写“已实现/等 V4.5” | P1 | **已修复**：V4.5 新增角色卡、回执与证据规范、模板两栏 | 模板/检查器/示例同批交付；旧回执兼容范围已写进规范 |
| RV-08 | `gate` 被描述为只读，实际执行 shell 命令 | P1 | 已核实（`core/gate.ts` 执行配置命令） | 修正能力与风险描述；明确信任来源/执行目录/超时/子进程终止 |
| RV-09 | `lesson` 无并发锁；`evidence` 先复制后写索引，可能不一致 | P1 | **部分核实**：`core/lesson.ts` 无锁；`core/evidence.ts` 未见临时文件+rename | 加锁/冲突检测；索引写用临时文件原子替换 + 一致性检查 |
| RV-10 | 越界检查只核对回执声明的路径，漏报可绕过 | P1 | **已核实**：`src/core/rules.ts:119-181` 只解析 `## 变更文件` | Git 项目用实际 diff 对照声明；非 Git 项目明确“范围受限” |
| RV-16 | 默认启动包路径绑死本机，安装态与跨平台未验证 | P1 | **已核实**：`src/kit.ts:6` 硬编码 `/Applications/...` | 去个人路径默认值；显式初始化 + 路径重绑定；干净环境验收 |
| RV-17 | 验收主要看测试数量，缺真实项目全流程案例 | P1 | 采信 | 加“初始化→任务书→回执校验→门禁→证据→交接”真实案例 |
| RV-01 | 产品定位清晰，建议先验证闭环、暂缓多项目与插件 | 保持 | — | 与 P2 排序一致，不再展开 |
| RV-11 | 规则单一来源：部分检查逻辑/标准路径固化在代码 | P2 | 采信 | 启动包提供机器可读清单；工具声明支持的规则版本 |
| RV-12 | 路线图与优先级：基础缺口未闭合就收 P1 | 管理 | — | 本文 §11 按 P0→P1 重排（见下） |
| RV-13 | 人工复核闭环未定抽样比例与必审条件 | P2 | 采信 | 按风险定抽样；高风险必审并记录审查人/证据/代码版本 |
| RV-14 | 经验候选仍由主会话手写，与“只做编辑”目标有差距 | P2 | 已实现 | 2026-10-25 `lesson suggest` 按角色/路径/标签检索；2026-10-26 `--include-kit` 合并启动包通用库，任务包 `experience.note` 留检索记录；仍由主会话人工选取 |
| RV-15 | JSON 输出形态不一，插件前需冻结输出与错误契约 | P2 | 采信 | 插件开发前冻结各命令输出+错误模型+版本字段 |
| RV-18 | 成效指标缺基线采集与复测方式 | P2 | 采信 | 固定计时起止；记录人工耗时/返工/漏检 |
| RV-19 | 规划文档一致性（旧描述混排） | 管理 | — | 用 §16 变更记录与“已验收/开发中/待规划”三态维护 |

### 15.2 P0 三项的验收判据

**P0-1 任务包单一模型**
- 一份 `TaskPackage`（建议 YAML/JSON 同构），`brief` 与 `check-return` 共用同一解析器；
- 用例：同一 `task.json` 走 `brief` 生成任务书 → 回执 → `check-return`，全程不转换、不报字段缺失；
- 反例：旧嵌套 `access.*` 必须给出明确迁移提示，不能静默按空处理。

**P0-2 评分分母来自标准**
- 从标准文档解析每维条目数（标准缺条目数则报错，不回落默认值）；
- 证据 JSON 缺条目 → 记“未验证”并计入分母；**分母不得由输入决定**；
- 反例：只填 3 条高分的证据，分数必须显著低于填满 187 条的同一份证据质量。
- **实现口径（2026-10-25）**：质量标准本身只给权重/等级/封顶，每维条数在配对的《审计清单 v1.1》（187 条）；`score` 默认读 `<kit>/07-基准/基准-软件工程审计清单-v1.0.md`，`--checklist` 可覆盖；缺清单/坏清单 exit 2。

**P0-3 门禁报告可溯源**
- 报告含 `head`、`worktreeHash`（或 dirty 标记）、`configHash`、`standardVersion`、`ranAt`；
- `handoff`/`score` 引用 gate 结果时输出“是否仍适用于当前 HEAD”；
- 反例：改一行代码后引用旧报告，必须被标为“过期”。

### 15.3 对既有章节的影响

- §4.3 输出契约、§4.5 配置与启动包契约：补 `configHash`/版本阻断语义（P0-3、RV-05）。
- §5.3 `check-return`、§5.6 `score`、§5.9 `gate`：按 §16.2 改契约。
- §6.2 任务包、§6.4 证据 JSON、§6.7 门禁报告：字段以本文 §15 为准，旧格式给出迁移说明。
- §11 路线图：P0 三项前置，P1 评审项紧随，P2 顺延。

---

## 16. 变更记录

| 日期 | 版本 | 变更 |
|---|---|---|
| 2026-10-24 | v0.1 | 六份草稿：MRD、PRD、CAPABILITIES、DECISIONS、TASK-SCHEMA-DRAFT、REUSE-harden-scan |
| 2026-10-24 | v0.2 | 合并为本文；补技术评估（两个静默 bug、类型检查、CLI/契约缺口）、路线图、开放问题；旧文档删除 |
| 2026-10-24 | v0.3 | 落 `docs/kit/` 只读快照（v4.4 / `7ddbbda`，76 文件 + 校验清单）；本项目自举 `docs/engineering/` 与 `.flow.json`；新增 D10 |
| 2026-10-24 | v0.4 | P0-a 完成：`typescript@7.0.2` + `@types/node@24`，`engines >=24`，`parseArgs` + 命令级测试，两个静默 bug 修复；Git 基线 `4abe660`；审查记录入库 |
| 2026-10-24 | v0.5 | P0-b 完成：`check-return` v0.1（8 条形式规则 + `--json` + 52 条测试）；复核堵住 3 个绕过（顺序、符号链接、`DONE（…）`）；首推 `d1a0b98` |
| 2026-10-24 | v0.6 | P0-c 完成：`doctor`/`brief`/`score`/`lesson`（182 条测试）；score 等级区间校验、lesson 经验闭环；批次审查记录入库 |
| 2026-10-25 | v0.7 | 适配启动包度量基准 v1.1：等级表四种写法、封顶 67.9（D）、未取整判级、N/A 不再 1/3 整维不评、未验证/覆盖率/暂定（197 条测试）；快照仍 v1.0 待重同步 |
| 2026-10-25 | v0.8 | `check-return` 增加 CR-11（回执必须写“本次发现”，没有写“无”）；规则 9 条，200 条测试 |
| 2026-10-25 | v0.9 | P1 完成：`handoff`（交接事实）、`gate`（门禁编排 + 报告）、`evidence`（归位 + sha256 + 索引）；227 条测试；项目 `gate.json` 已跑通 |
| 2026-10-25 | v0.10 | 采纳外部设计评审 19 条（新增 §15）：P0 三项（任务包单一模型 / score 分母来自标准 / gate 报告绑定 HEAD）、P1 八项、P2 五项；§0 风险与下一步同步更新 |
| 2026-10-25 | v0.11 | P0 三项完成；P1 RV-04 覆盖率/证据指针、RV-05 版本哈希、RV-09 原子写/锁、RV-16 显式启动包路径完成；289 条测试 |
| 2026-10-25 | v0.12 | P1 RV-10 实际 diff 对照（CR-12）与 RV-17 全流程案例完成；296 条测试 |
| 2026-10-25 | v0.13 | P2 RV-14 经验检索完成（lesson suggest：角色/路径/标签 + 命中原因）；310 条测试 |
| 2026-10-25 | v0.14 | P2 RV-11/13/15/18 契约与流程写入 §17；ledger/多项目/插件明确暂缓；10 条命令、310 条测试 |
| 2026-10-25 | v0.15 | 启动包 v1.1 在包侧提交为 `6840c51`；`docs/kit` 快照整体重同步（77 文件、v1.1 基准），`SNAPSHOT.sha256` 重生成 |
| 2026-10-25 | v0.16 | 启动包 V4.5 落地并推送：角色卡 ×4、回执与证据规范、任务单/交付记录模板两栏；`.flow.json` 升 v4.5，`docs/kit` 快照同步到 `9c7d0d5`（82 文件） |
| 2026-10-25 | v0.17 | RV-15 JSON 契约 v1 冻结：成功 schemaVersion/数组与单条包装、失败错误信封（usage/input/config/evidence/conflict/internal）、兼容策略；326 条测试 |
| 2026-10-25 | v0.18 | 真实 dogfood：`flow version --json` 一个真实改动走通 brief→check-return --base→evidence→gate→handoff；327 条测试；任务包/回执/证据入库 |
| 2026-10-25 | v0.19 | 启动包打 `v4.5-2026-10-25` tag；发布包 `prepack` 编译 `dist/`（Node 24 禁止 node_modules 内剥 TS），`npm pack`+临时安装验证 `flow version --json` 通过 |
| 2026-10-25 | v0.20 | DSH 只读 MCP 插件落地：7 工具、零依赖 stdio server、DSH 热加载并在本会话实测；329 条测试 |
| 2026-10-25 | v0.21 | DSH Project Flow 页面：host API + settings 槽位页（版本/doctor/gate/HEAD/交接）；装入 desktop profile，需重启载入 bundle |
| 2026-10-26 | v0.22 | 新增 `flow auto status/next` 状态机 + `AGENTS.md`；DSH 页面插件因 `ui-conversation` boot 失败移除；333 条测试 |
| 2026-10-26 | v0.23 | 新增 `flow auto run`（连续推进到人工步骤）；334 条测试 |
| 2026-10-26 | v0.24 | 新增 `flow audit init/brief/check/score`：187 条计划、维度任务书、证据校验、复用 score；339 条测试 |
| 2026-10-26 | v0.25 | 审计改进 P0/P1：运行台账/`flow log`、通用锁、`evidence verify`、备份恢复演练、CI、覆盖率阈值、列表上限、RUNBOOK、0.1.0 + build-info、doctor D7；364 条测试 |
| 2026-10-26 | v0.26 | 审计改进 P2：`audit mark/brief --missing/status`、20 条 N/A 改判 + 4 条补证、治理台账与复盘、删除 task.ts 兼容层；重审 71.2/C，367 条测试 |
| 2026-10-26 | v0.27 | DSH 集成：MCP 14 只读 + 4 安全写（预览/confirm），`project-flow` skill 上线；371 条测试 |
| 2026-10-26 | v0.28 | 经验回路工具化：`lesson suggest --include-kit` 两库合并检索（source/limit/kit 状态）、任务包 `experience.note` 与 brief 检索记录、`check-return` 缺失检索记录 warning；392 条测试 |
| 2026-10-26 | v0.29 | 经验判据抽到 `src/core/experience.ts` 纯函数（`brief`/`check-return` 共用同一份）；`check-return` 对 `## 本次发现` 非“无/无新增”且非六字段时追加 warning（提示 `lesson add` 会失败，不改 findings/summary/退出码）；410 条测试 |
| 2026-10-26 | v0.30 | 启动包 V4.6：通用经验 015—017 升 ACTIVE、第三批提案 ACCEPTED；`docs/kit` 快照同步到 `2f9877b`（86 文件）；`.flow.json` 升 v4.6；CR-09 澄清任务单「适用经验」/交付记录「经验系统交付检查」 |
| 2026-10-28 | v0.31 | 回执新增「## 自决记录」「## 需要人工复核」两节：`check-return` 对缺节/空节只给 stderr warning（“无/无新增”算已回答，旧回执仍可用），判据收敛在 `src/core/receipt.ts`；新增 `flow review --tasks`「变更批次复核包」（逐任务两节/未验证/一句话结果 + 闸门 current/stale/unknown + 建议下一步留白，不写当前时间）；`handoff` Markdown 追加「交付记录自决与待复核」（只展开有内容的记录、旧记录汇总条数；`--json` 不变）。阶段/phase 状态机与 push guard 仍未实现 |
| 2026-10-28 | v0.32 | 新增默认推送护栏：`flow guard install/status`（POSIX sh pre-push、0755、幂等、`--force` 备份、worktree 装到 common hooks）与 `flow push`（干净工作区 + gate 对当前 HEAD 有效 + `--review` as_of 匹配或 `--now --reason` 留痕；写 TTL 300s 的 0600 令牌后调用 git push，成败都清令牌，追加 `command=push` 运行台账；`--dry-run` 只校验）。默认护栏不是硬保证，`--no-verify` 可绕开；phase/autonomy/doc check 仍未实现 |
| 2026-10-29 | v0.33 | scaffold 在目标项目追加幂等 managed `.gitignore` 块（只含 `docs/engineering/evidence/gate-latest.json`、`runs.jsonl`；无文件新建、有内容只补缺失项、两条都在不改、连续两次幂等、`--force` 也不覆盖，append-only）；返回新增 `appended`，人类输出在追加时打印“追加 .gitignore（managed 块）”（新建仍由“新建 .gitignore”覆盖、幂等无追加行）；生成的工程 README 增加“派单前 / 收口”三条提示（先提交 baseline 再 `--base`、复核包放忽略目录或仓库外、不靠删除 gate 产物凑干净工作区）；498 条测试 |
| 2026-11-01 | v0.34 | 文档系统最小版（DOCSYS-01）：新增 `flow doc init`（幂等创建 `docs/README.md`、`docs/summaries/README.md`、`docs/design/` 与 `docs/.doc-system.json`；已存在跳过、不覆盖、不扫描已有文档）与 `flow doc check`（配置缺失/非法/空清单 → 2；9 项元数据、枚举/日期、active current-state/contract 的 `verified_against`、deprecated `replaced_by`、本地 Markdown 链接 → error；**不查章节**、不查 generated 三节、不做 legacy LESSON 例外）；`--json` 为 `{schemaVersion,ok,docsDir,checked,errors}`，退出 0/1/2；本仓库 6 篇狗粮文档接入，`gate.json` 增加 `doc-check` 步骤（timeout 30000）；38 条 doc-system 测试 |
| 2026-11-01 | v0.35 | 文档影响闭环（DOCSYS-02）：任务包新增可选 `doc_impact`（`update` 仓库相对路径数组 / `note` 说明，至少一个；空/类型错/绝对路径/`..` 段 → 解析 exit 2，旧任务包行为不变）；`brief` 固定渲染 `## 文档影响`（未声明写“未声明”并 stderr 提醒，同输入逐字一致）；`check-return` 新增 DOC-01（`doc_impact.update` 必须出现在回执 `## 变更文件`，posix 归一化精确比较，缺失逐条 error 并点名、退出 1；note-only 无 finding；未声明只 warning），现有 CR 规则与 `--json` 契约不变；解析/校验只在 `src/core/task-package.ts` 一处，两个入口共用；测试覆盖合法/空/坏类型/绝对路径/`..`、渲染与缺省 warning、DOC-01 正反例/note-only/旧任务包 |
| 2026-12-02 | v0.37 | 新增只读 `flow runs`：查询 `docs/engineering/evidence/agent-runs.jsonl`，默认按 `at` 倒序（同一时间反转文件顺序）、`--limit` 默认 20，`--task`/`--role` 精确过滤；台账缺失按空结果 exit 0，坏行（非 JSON/缺 schemaVersion/字段类型不符）计入 `invalid` 并 stderr 提示、不阻断；有效行按 `AgentRunEntry` 投影；`--json` 为 `{schemaVersion:1,ok:true,path,total,invalid,records}`，退出 0/2；不写台账、不启动执行器、不改字段定义 |
| 2026-12-02 | v0.36 | 团队化派单：新增 `flow dispatch`（角色感知 prompt；auditor/reviewer 前置只读边界并加载 `skills/project-flow-auditor/SKILL.md`，builder/ops 加载 `skills/project-flow-builder/SKILL.md`；所有角色回执统一写 `docs/engineering/tasks/交付-<任务ID>.md`）与 `flow run`（`--profile` 可省略，按 `models.json` 的 `roles[role]` 或同名 profile 解析；每次尝试写 `quota.jsonl` 与 `agent-runs.jsonl`，记录 runId/taskId/role/reviewer/profile/model/executor/attempt/failure/receiptPath）；`models.json` 新增可选 `roles` 映射、`codex-ro`/`copilot` 执行器与 `{receipt}` 占位符（只读审核位用 `-o {receipt}` 落回执，要求完整回执作为最后消息）；审核角色不得改仓库，实施者不得自批 |

---

## 17. P2 契约与流程（2026-10-25）

> P2 的代码项已做 RV-14；RV-11/13/15/18 是契约/流程，先写死口径，避免插件开发前再漂移；`ledger`/多项目/插件暂不无 spec 开工。

### 17.1 RV-11 规则单一来源

- 当前规则实现集中在 `src/core/rules.ts`；`IMPLEMENTED_RULE_IDS` 是工具**声明**的支持范围（CR-01/02/04/05/06/07/08/09/11/12）。
- 规划：启动包提供机器可读 `rules.json`（规则 ID、标题、依据、版本）；工具只声明「支持 project-flow.rules/v1」，不把规则正文抄进代码。
- 在清单就绪前，`doctor` 不校验规则清单；`check-return` 帮助里的 CR 规则数以 `IMPLEMENTED_RULE_IDS` 为准（另有独立文档影响规则 DOC-01，不在 CR 编号内）。

### 17.2 RV-13 人工复核抽样

| 风险/级别 | 最低人工复核 | 说明 |
|---|---|---|
| L1 | 每批 1 条 | 可由主会话抽 |
| L2 | 每批至少 2 条或 20% | 取较大者 |
| L3 / R1 / R6 / S1 / S2 | **必审，不得只靠机器** | 高风险结论必须有人签字 |
| CR-03 / CR-10 | 必审 | 机器只判结构 |

抽样记录至少写：审查人、证据、适用代码版本（`verified_against` 或 HEAD）、结论、日期。未记录 = 未复核。

### 17.3 RV-15 JSON 输出/错误契约（v1，已冻结）

**适用范围**：所有声明了 `--json` 的命令（check-return、doctor、score、lesson list/suggest、handoff、gate、evidence add/list、runs、version）。`scaffold/index/brief/lesson add/promote` 暂未声明 `--json`；传了会按未知参数走 `usage` 错误信封（exit 2）。

**成功**：stdout 恰好一个 JSON 对象，顶层 `schemaVersion: 1`。

| 形态 | 命令 | 形状 |
|---|---|---|
| 对象型 | check-return / doctor / score / handoff / gate / runs | 原字段 + `schemaVersion:1` |
| 数组型 | lesson list、evidence list | `{schemaVersion:1, entries:[...]}` |
| 单条型 | evidence add | `{schemaVersion:1, entry:{...}}` |
| 检索型 | lesson suggest | `{schemaVersion:1, entries:[...], limit}`；`--include-kit` 时追加 `includeKit/kit/warnings`，entries 可带 `source` |

- `gate --dry-run --json` 也是对象型：`{schemaVersion:1, dryRun:true, configPath, reportPath, steps:[{id,name,command,timeoutMs}]}`；预览不写报告与台账，退出 0。
- 成功但 `ok:false` 的报告（check-return findings、doctor fail、gate failed）仍是报告对象，**不是**错误信封；退出码 1。
- 成功时 stderr 仍可能有迁移/范围受限/经验检索记录 warning（JSON 只保证 stdout 单对象；check-return 的 warning 不计入 `summary.warnings`）。MCP 的 `flow_check_return` 会把这类 warning 作为第二个 content 文本块透传，第一块仍是 stdout JSON（见 §18.1）。

**失败**：`--json` 下 stdout 恰好一个错误信封，stderr 为空，退出码 1/2 不变。

```json
{"schemaVersion":1,"ok":false,"runId":"a1b2c3d4","error":{"code":"input","message":"…","hint":"…","path":"…"}}
```

- v1 增量字段：`runId`（8 位十六进制）只加在错误信封与 `gate` 报告；旧客户端可忽略。
- `flow log --json` 为 `{schemaVersion:1,entries:[...],total,truncated,invalid}`；`--stats` 为 `{schemaVersion:1,stats:[...],total,invalid}`。
- `flow runs --json` 为 `{schemaVersion:1,ok:true,path,total,invalid,records}`；`total` 是过滤后命中数（截断前），`records` 是 `--limit` 截断后的 `AgentRunEntry` 投影。

`code`：`usage` / `input` / `config` / `evidence` / `conflict` / `internal`；`hint`/`path` 无值不输出。

**兼容策略**：
- `schemaVersion=1` 内只增字段、不改名/类型；数组/单条包装是 v1 的固定形态。
- 破坏性变更（改字段含义、去字段、改数组为对象）必须升 `schemaVersion=2`，并在帮助与本文档写迁移说明。
- 插件只按 `schemaVersion` 分支；不依赖 stderr 文本。
- 未提供机器 schema 校验/版本协商；插件侧自行校验 `schemaVersion`。

### 17.4 RV-18 成效指标

- 固定计时起止：从「主会话收到任务」到「任务书可开工」= 开工耗时；从「子 agent 交付」到「主会话验收结论」= 验收耗时。
- 每次记录：人工耗时、返工次数、漏检数（验收后发现的）、被工具拦下的问题数。
- 基线未采集；连续 3 个项目后再谈“≤10 分钟”是否成立。禁止只报测试数量当成效。

### 17.5 暂不启动

- `ledger`（缺陷/风险 ID 与状态机）：字段、ID 前缀、状态图未定；等有真实使用场景再定。
- 多项目索引：先验证单项目闭环。
- DSH 的 **Web 卡片**：页面插件仍停止（§18.2）；写操作已用“预览 + confirm”放到 MCP（§18.1），gate/auto run 仍只在终端（`gate --dry-run` 可只读预览，见 §5.9）。

---

## 18. DSH 集成（MCP + skill，2026-10-26）

### 18.1 MCP 工具（14 只读 + 4 安全写）

`plugin/mcp-server.mjs` 是零依赖 MCP stdio server。只读工具直接调用；写工具走“预览 → confirm”两步，`confirm:false` 只返回 `wouldRun`，不执行。

| 类别 | 工具 |
|---|---|
| 只读 | `flow_version`、`flow_doctor`、`flow_auto_status`、`flow_brief`、`flow_check_return`、`flow_score`、`flow_audit_check`、`flow_audit_score`、`flow_audit_status`、`flow_audit_brief`、`flow_log`、`flow_evidence_verify`、`flow_handoff`、`flow_lesson_suggest` |
| 安全写（confirm） | `flow_evidence_add`、`flow_lesson_add`、`flow_audit_mark`、`flow_evidence_repair` |

- **不暴露**：`gate`（执行任意 gate.json 命令）、`auto run`、`scaffold`、`audit init`、`index --write`、`brief --out`、`lesson promote --out`；这些用终端 CLI，且需用户明确同意。执行前可先用只读的 `gate --dry-run [--json]` 预览步骤（不执行、不写报告/台账），本轮不为它新增 MCP 工具。
- **三源检索（MCP）**：`flow_lesson_suggest` 默认透传普通 `suggest`（操作者 + 项目）；`include_kit`（boolean，默认 false）为 true 时 argv 追加 `--include-kit`，JSON 第一个 content 块带 `includeKit`、`kit` 状态与 `source=operator|project|kit` 条目。工具总数不变（18）。
- **warning 透传（MCP）**：`flow_check_return`/`flow_brief` 的第一个 content 块始终是 CLI stdout 原文（前者是 JSON 报告、可 `JSON.parse`；后者是任务书 Markdown）。CLI stderr 非空（迁移/范围受限/缺经验检索记录等 warning）时追加第二个 `{type:'text', text: stderr}` 块。无 warning 仍只有一块；exit 2 输入错误维持单块 + `isError`，退出码语义与 CLI 一致。不改 CLI。只读第一个 content 块的客户端仍能拿到完整产物，warning 被忽略但不影响解析。
- **skill**：`skills/project-flow/SKILL.md` 说明何时用、完整流程、读写工具映射与安全边界；用 `@deepseek-ai/dsh-skill-filesystem` 的 `bundledSkillDir` 挂到 DSH。
- DSH 装载：`~/.dsh/cordis.patch.yml` 里 `@deepseek-ai/dsh-mcp-client`（`serverName: project_flow`，stdio，cwd 项目根）与 `dsh-skill-filesystem`（skill 目录）；样例见 `plugin/README.md`。
- 默认 cwd 是 project-flow；处理其他项目时每个工具都要传 `dir` 或绝对路径。
- 限制：单次 CLI 120s；`flow_brief` 只输出不写文件；MCP 写工具的 `confirm` 是流程约束，最终判断仍在人。

### 18.2 Web 页面（已停止并删除）

`dsh-plugin/` 是本地 DSH bundle 的尝试，**不作为交付，源码已于 2026-10-26 删除**（git 历史仍可查）：

- host：`/api/project-flow/status` 与 `/handoff` 曾正常加载（日志 `routes ready`）。
- client：`client-ready` 也执行了；但注册后 DSH web boot 报 `@deepseek-ai/dsh-client-ui-conversation: failed`，其余 12 个 UI 全部 pending，聊天界面起不来。
- 处理：已从 desktop profile 移除依赖、bundle、目录；DSH 恢复正常启动。
- 结论：当前 DSH Next 0.2.1 线上，这个页面的客户端注册与 `ui-conversation` 不兼容；**代码已删除，不要恢复 `dsh-project-flow`**。MCP + skill 是唯一接入方式。
- MCP 只读工具不受影响（§18.1）。

### 18.3 下一步

不做 DSH 页面；MCP 保留只读工具，安全写只走“预览 + confirm”。gate/auto run 等执行类操作继续在终端，由人确认后跑；执行前可用只读的 `gate --dry-run` 预览步骤（不执行、不写报告/台账）。

---

## 19. `flow auto`（状态机，2026-10-26）

`flow auto` 把现有命令按启动包顺序串起来，模型只调一个入口：

```text
config → task → brief → receipt → check-return → gate → evidence → handoff
```

### 19.1 两个动作

| 动作 | 行为 |
|---|---|
| `auto status` | 只读列出每一步 `done/todo/blocked/warn/ready`，给出下一步 |
| `auto next` | 只推进一个安全步骤；遇到人工步骤停下 |
| `auto run` | 连续执行安全步骤，直到完成/需确认/失败；默认最多 10 步 |

`next` 可自动做：

- 生成任务书（`brief`，写 `任务书-<ID>.md`）；
- 跑 `check-return`（只读；有 `--base` 时对照实际 diff）；
- 生成交接（`handoff`，只输出）。

`next` 停下：

- 缺交付记录 → `receipt` blocked，不编造；
- `check-return` 不通过 → 返回 findings，等修；
- `gate` → 需 `--yes`（会执行 `gate.json` 命令；正式执行前可先跑 `gate --dry-run` 只读预览）；
- 证据 → 需 `evidence add`，不猜主题；
- config/task 缺失 → blocked。

### 19.2 参数

```bash
flow auto status [--task=<json>] [--dir=<项目>] [--base=<ref>] [--json]
flow auto next   [--task=<json>] [--dir=<项目>] [--base=<ref>] [--yes] [--json]
flow auto run    [--task=<json>] [--dir=<项目>] [--base=<ref>] [--yes] [--max-steps=10] [--json]
```

- 缺省任务包取 `docs/engineering/tasks/` 下最新的 `*.task.json`；
- 缺省目录为当前目录；
- `--json` 成功顶层 `schemaVersion:1`，输入错误走错误信封。

### 19.3 边界

- 不改代码、不写回执/证据、不 commit/push；
- `gate` 必须显式 `--yes`（`gate --dry-run` 只读预览，不需要 `--yes`）；
- 结果仍由现有 `check-return`/`gate` 规则判定，`auto` 不另造一套；
- `run` 只做安全步骤的连续执行；遇到 gate 仍需 `--yes`，回执/证据缺失仍停。

---

## 20. `flow audit`（审计自动化，2026-10-26）

依据启动包的两份基准：

- `07-基准/基准-软件工程审计清单-v1.0.md`（内容 v1.1，16 维 187 条）；
- `07-基准/基准-软件工程质量标准-v1.0.md`（内容 v1.1，权重/等级/封顶）。

### 20.1 命令

| 命令 | 作用 |
|---|---|
| `audit init` | 读取 `.flow.json` 的 kit，生成 `docs/engineering/audit/plan.json`（187 条、16 维、标准/清单哈希）与 `evidence.json`（187 条 `unverified` 骨架） |
| `audit brief --dimension=G` | 输出该维逐条任务书（带清单原文、取证要求、187 分母） |
| `audit check [--strict]` | 校验证据：未知 ID、分数越界、有分无证据；报告覆盖率；`--strict` 缺失退出 1 |
| `audit score` | 复用现有 `score`，用同一标准/清单/证据算分 |

### 20.2 边界

- 不替人做 187 条判断；不联网取证；不改启动包正文。
- `evidence.json` 初始全部 `unverified`，不能把“未取证”算成通过。
- `audit score` 对未取证骨架给 0 分/0 覆盖率，不伪造分数。
- 机械探针尚未实现；当前自动化的是“分母、任务书、证据校验、评分”。

### 20.3 下一步

可按维度生成审计任务包子 agent 并行审，或增加只读探针（密钥扫描、依赖审计、CI 检查）；结论仍需人复核。

---

## 21. 操作者 home 与三源经验库（2026-10-28）

### 21.1 操作者 home

- `FLOW_HOME` 显式优先，支持开头 `~/` 展开；未设置时用 `os.homedir()/.project-flow`。
- 解析是纯函数（`src/core/home.ts`）：只算路径，不建目录、不读文件、不写文件。
- `FLOW_HOME` 为空、相对路径或无法展开的 `~user` → 命令层退出 2 并点名变量；doctor 同样退出 2 并给修法，不回落默认值。
- 操作者经验库固定 `$FLOW_HOME/experience/ledger.md`，动作目录由 `lesson add` 首次收录时按需创建；读路径与 doctor 只读。

### 21.2 三源经验域

| 来源 | 位置 | ID | 写入方式 | 用途 |
|---|---|---|---|---|
| `operator` | `$FLOW_HOME/experience/ledger.md` | `OP-xxx` | `lesson add`（默认） | 跨项目复用的操作者经验 |
| `project` | `<项目>/docs/engineering/ledger/经验台账.md` | `L-xxx` | `lesson add --to=project` | 单项目证据 |
| `kit` | `.flow.json` 的 `kit.path/06-通用经验/README.md` | `LESSON-GEN-xxx` | 只读检索；晋级提案由启动包 owner 评审 | 启动包通用经验 |

- `lesson suggest` 默认合并 `operator + project`；`--include-kit` 再加 `kit`。每条候选带 `source`；同分顺序 `operator → project → kit`，`--limit` 在合并后生效。
- `lesson list` 缺省 `--source=all`，逐条带经验域；`--source=operator|project` 只读单源。
- `lesson promote --id=OP-xxx` 生成的提案标明「操作者经验库/跨项目证据」；`--id=L-xxx` 仍按项目证据处理。
- 操作者库缺失不是错误：`lesson suggest --json` 的 `operator` 字段给出 `state/path/entries`；库损坏/不可读按读取/解析错误退出 2（与项目台账一致）。

### 21.3 边界

- 项目经验与操作者经验的收录判据、哈希、六字段格式、锁与原子写共用同一套纯函数；两者只有存储位置和 ID 前缀不同。
- 操作者库在仓库外，不随项目备份；备份/恢复项目时不会自动带走 `~/.project-flow`。确需迁移时人工复制并复核。
- 操作者收录默认做脱敏扫描（绝对路径、Windows 盘符路径、IPv4、邮箱、非本地 URL、长 hex/UUID）；命中退出 1，`--allow-unsafe` 只做显式覆盖，不改内容、不代表已脱敏。
- 启动包 `docs/kit` 仍是只读快照；`promote` 只出提案，不写 `docs/kit`、不改台账状态。
- 不把现有 `L-xxx` 自动迁移到操作者库，也不做多机同步/并发协议。
