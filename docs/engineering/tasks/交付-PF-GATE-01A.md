---
title: 交付记录 · PF-GATE-01A
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: external-executor (builder)
last_verified: 2026-12-06
verified_against: 2044ebb2dbe32ea795687593fa8401b21822dd5a
---

# 交付记录 · PF-GATE-01A Assert the approved environment before any gate step

## 一句话结果

为 `flow gate` 增加可选的 `environment` 块：存在时先以净化环境执行只读检查、再按默认
recheck 在后续步骤前重跑，错误 project/端口/卷/数据库身份或期望文本不符会 exit 1 并跳过
受保护步骤；不存在时旧路径、旧报告形状与旧退出码保持不变。本仓库 `gate.json`、CLI 入口、
任务包与冻结计划均未改；真实 Compose/DB 目标未启动，夹具只证明执行顺序、环境净化和失败边界。

## 逐条判据结论（Criteria matrix）

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 通过：无 `environment` 时 `parseGateConfig` 返回 `{steps}`，`runGate` 仍走未改函数体的 `executeGate`（不传 `env`，继承进程环境）；报告的 `environment` 键按条件展开。C1 回归 1/1、既有 gate 17/17 exit 0；手工运行步骤读到宿主 `PF_MARK=kept`，`--json` 与落盘报告均无 `environment` 键。 | `docs/engineering/evidence/PF-GATE-01A/C1.md` |
| C2 | 通过：31 类非法配置逐例 exit 2、`error.code=config`、无堆栈，且检查哨兵/步骤哨兵/报告均不存在；覆盖未知字段、重复/空 check id、空 checks、非字符串 vars、非法 timeout、无 PATH 来源等。 | `docs/engineering/evidence/PF-GATE-01A/C2.md` |
| C3 | 通过：正例中 2 个检查先于步骤执行，报告记录 `environment.id=approved-env`、`status=passed`、逐项 `id/phase/status/exitCode/durationMs/stdoutTail/stderrTail`，步骤顺序 `12`；缺少期望文本与出现禁止文本都使 pre 失败、exit 1、步骤全 skipped。 | `docs/engineering/evidence/PF-GATE-01A/C3.md` |
| C4 | 通过：错 project、错端口、错卷、错数据库名、同名库不同端口 5 个反例均 exit 1；三个步骤哨兵为零、观测文件 SHA-256 前后不变、报告步骤全 skipped 且 `exitCode=null`/`durationMs=0`；身份夹具只读，代码无启动/修复分支。 | `docs/engineering/evidence/PF-GATE-01A/C4.md` |
| C5 | 通过：`recheckBeforeEachStep=true` 时第一步后漂移使 `before:second` 失败，第一步哨兵存在、第二/三步哨兵不存在，phase 为 `['pre','before:second']`，步骤为 `['passed','skipped','skipped']`；`false` 时只跑一次 `pre` 且两步都执行。 | `docs/engineering/evidence/PF-GATE-01A/C5.md` |
| C6 | 通过：项目 `.env`、宿主 `DATABASE_URL=host-bad` 与 `PF_HOST_SECRET=host-leak` 均未进入检查或步骤；`vars.DATABASE_URL=postgres://approved` 与 `inheritEnv` 中显式列出的 `PF_INHERITED_OK=yes` 可见；无批准值时步骤只看到 `DATABASE_URL=`。 | `docs/engineering/evidence/PF-GATE-01A/C6.md` |
| C7 | 通过：基线 `cb4178381369cc891157100ff966855e19351eb0`；`npm run typecheck`、`npm test`（1066/1066）、`npm run docs:check`、`npm run build`、`git diff --check` 全部 exit 0；实现/测试/文档改动均在 `allowed_paths` 内，`forbidden_paths` 零命中；红先（0/8，exit 1）后绿（10/10，exit 0）见证据。 | `docs/engineering/evidence/PF-GATE-01A/C7.md` |

## 变更文件（Changed files）

- `docs/DESIGN.md`
- `docs/engineering/evidence/PF-GATE-01A/C1.md`
- `docs/engineering/evidence/PF-GATE-01A/C2.md`
- `docs/engineering/evidence/PF-GATE-01A/C3.md`
- `docs/engineering/evidence/PF-GATE-01A/C4.md`
- `docs/engineering/evidence/PF-GATE-01A/C5.md`
- `docs/engineering/evidence/PF-GATE-01A/C6.md`
- `docs/engineering/evidence/PF-GATE-01A/C7.md`
- `docs/engineering/experience/GEN-PF-GATE-01A.md`
- `docs/engineering/tasks/交付-PF-GATE-01A.md`
- `src/commands/gate.ts`
- `src/core/environment.ts`
- `src/core/gate.ts`
- `tests/fixtures/gate-environment/identity-check.mjs`
- `tests/gate-environment.test.ts`
- `tests/gate.test.ts`

## 验证证据（Verification evidence）

### 先红（实现前，同一测试文件）

```text
$ node --test tests/gate-environment.test.ts
exit 1
✖ C2 strict environment validation: malformed blocks exit 2 before any check or step
✖ C3 checks run before steps in the sanitized env and the report records every check
✖ C3 expected-text mismatch and forbidden text fail the pre-check with exit 1 and no step
✖ C4 wrong project/port/volume/database identity: exit 1, skipped steps, no sentinel, target untouched
✖ C5 recheck before each later step: drift after step one stops step two
✖ C5 recheckBeforeEachStep false runs the checks only once before the first step
✖ C6 project .env and unlisted host variables are excluded; vars values reach checks and steps
✖ C6 without an approved DATABASE_URL the step sees no value (project .env is not read)
ℹ tests 8
ℹ pass 0
ℹ fail 8
```

红的原因是旧实现把未知 `environment` 块当旧顶层字段忽略：配置错误返回 0 而不是 2，
步骤直接继承宿主变量（实测步骤读到 `DATABASE_URL=postgres://host-bad`）。

### 后绿（实现后）

```text
$ node --test tests/gate-environment.test.ts
exit 0
ℹ tests 10
ℹ pass 10
ℹ fail 0

$ node --test tests/gate.test.ts
exit 0
ℹ tests 17
ℹ pass 17
ℹ fail 0
```

### 完整命令与退出码

```text
$ npm run typecheck   -> exit 0
$ npm test            -> exit 0 (tests 1066 / pass 1066 / fail 0)
$ npm run docs:check  -> exit 0（文档校验通过）
$ npm run build       -> exit 0（build-info：project-flow@0.1.0 cb4178381369）
$ git diff --check    -> exit 0
```

基线与范围见 C7 证据；逐条命令、关键输出与 5 个身份反例的手工 CLI 片段分别见 C1—C7。

## 未验证（Unverified）

- 真实 Docker Compose/PostgreSQL 目标未启动、未连接；C4 的 project/端口/卷/DB 身份来自
  `tests/fixtures/gate-environment/identity-check.mjs` 夹具，不能当作真实目标实测。
- 未在 Windows 上验证 `PATHEXT`/`COMSPEC` 继承；未在真实“宿主无 PATH”进程中断言
  `buildGateEnvironment` 的 exit 2 分支（配置层“无 PATH 来源”已覆盖）。
- 检查/步骤的 shell 行为只在当前 macOS 宿主验证，未做 Linux/Windows shell 差异矩阵。
- 未运行 `flow gate`（任务边界禁止），因此没有本仓库门禁运行报告。
- 未验证真实秘密值的脱敏、运行凭据与受保护归档；属于 PF-GATE-01B 范围。

## 开工前自检

- 范围与权限：只改 `allowed_paths`；`src/cli.ts`、`gate.json`、任务包、冻结计划均未触碰。
- 事务与副作用：失败时只写报告/运行台账；不启动、不修复目标；身份夹具只读。
- 幂等与并发：检查是只读观察；同一配置重复运行结果稳定；无共享可变状态。
- 拒绝路径：配置错误 exit 2 且零检查/零步骤；检查失败 exit 1 且受保护步骤全 skipped。
- 红线：未在 pre 检查失败后执行步骤；未自动启动/修复目标；未读取 `.env`；未改变旧路径；
  未把夹具结果声称为真实 Compose/DB 实测。

## 自决记录（Self-decisions）

- 决定 / 理由 / 影响：身份夹具输出给每个值加引号（`project="..."` 等）。理由：`expectContains`
  是子串匹配，裸值 `volume=kie_pgdata` 会被错卷 `kie_pgdata_other` 前缀命中；加引号后同一
  反例 exit 1。影响：C4 的 5 个身份反例都可靠；未增加新的匹配语义。
- 决定 / 理由 / 影响：`environment.status` 只汇总检查尝试，步骤失败不改变它。理由：报告
  需要区分“环境已核验但业务步骤失败”和“环境本身失败”；`ok` 继续由步骤汇总。影响：新增
  一个可能的组合（environment passed + gate failed），已在 C3 负例/步骤失败语义中说明。
- 决定 / 理由 / 影响：PATH 允许由 `vars` 提供，而不强制 `inheritEnv` 含 PATH。理由：schema
  明确“由 inheritEnv 或 vars 提供”，且便于显式指定获准搜索路径。影响：`buildGateEnvironment`
  在宿主实际取不到 PATH 时仍按配置错误 exit 2。
- 决定 / 理由 / 影响：非 JSON 人类输出在步骤前增加 environment 摘要与逐项检查行，dry-run
  增加检查预览。理由：不改变旧配置输出（无 environment 时不打印），但让新路径可诊断。
  影响：既有 gate 测试只断言步骤行/正则，17/17 保持通过。
- 决定 / 理由 / 影响：净化环境用 null-prototype 对象，避免变量名 `__proto__` 改写原型。
  理由：`vars` 的键名允许任意合法变量名。影响：`spawnSync` 仍收到普通 own-property 环境。

## 需要人工复核（Human review required）

- 真实目标断言：需要 `ops` 在获批的隔离 Compose/PostgreSQL 目标上，用只读探测核对
  project、实际端口、卷身份和 DB 身份；本包只有夹具证据。
- 是否把 `environment` 块写入本仓库 `gate.json`：本包非目标且 `gate.json` 在 forbidden
  paths；上线与否由负责人决定。
- 跨平台：Windows 的 `PATHEXT`/`COMSPEC` 继承与 shell 行为建议在目标平台补一次实测。

## 经验系统交付检查（Experience delivery check）

- 采用：`GEN-PF-CONTRACT-01-AUD`（把校验接到全部入口，而不是只覆盖具名前台路径）。落点：
  environment 检查接到 `pre` 与每个后续步骤的 `before:<stepId>`，并用哨兵证明失败时零步骤
  执行；C2/C4/C5 分别覆盖配置入口、pre 失败和步骤间漂移。
- 检索记录：operator ledger 命中 1 条 `OP-007`（dev-server 监听与 profile 写入导致 HMR），
  与本次 gate 环境断言无关，拒绝采用；project ledger 无匹配；generic library 无匹配。
- 新增：1 条，已写入 `docs/engineering/experience/GEN-PF-GATE-01A.md`，六字段见下。
- 无改动 `docs/kit`；通用经验为提案，未自动提升。

## 本次发现（Findings）

- 触发信号: 用子串包含（includes / expectContains）断言来自只读探针 stdout 的 project、端口、卷、数据库身份值。
- 一句话结论: 给每个参与比较的身份值加引号/分隔符或改用整行精确相等，否则批准值是错误观测值前缀时会假绿。
- 证据: 批准 `volume=kie_pgdata`、观测 `volume=kie_pgdata_other` 时预检曾通过 exit 0；身份夹具改为带引号输出后同一反例 exit 1、步骤全跳过。
- 适用范围: 配置化门禁、烟测、环境身份断言，以及把只读探针 stdout 作为“批准值 vs 实测值”输入的任何流程。
- 失效条件: 匹配器已改为整行/精确相等，或取值空间保证互不为前缀（定长、带类型前缀、结构化逐字段比较）。
- 复核日期: 2027-03-06

## 派单预算

- 生效分钟：180；可延长：60；来源：package；置信度：medium。
- 依据：一个可选配置块、一条净化执行路径、报告字段与错误目标/漂移的夹具矩阵。
- 主执行器：dsh-deepseek；备选：codebuddy-hy4、codex-sol。
- Agent / model / effort：unknown / unknown / null；调用数/tokens：unknown / unknown。
- requireCommit：true；checkReturn：true；delivery.base：HEAD（实际基线
  `cb4178381369cc891157100ff966855e19351eb0`）。

## 需要决定（Decisions required）

无新增
