# PF-GATE-01B · 无 formal 旧路径与全量回归（C5）

| 项目 | 值 |
|---|---|
| 基线 A | `f64d604f199c19391e5c41e3f59bc24aa446bccd`（setup 提交；其父 `7cb971f808f5cbd2a61f136711d313342d576f2a`） |
| 对照代码 | `git archive A` 解到 `.scratch/gate01b/regression/base-A`，与交付工作树使用同一隔离夹具 |
| 复算脚本 | `regression-probe.sh`（`./docs/engineering/evidence/PF-GATE-01B/regression-probe.sh f64d604...`，exit 0） |
| 原始记录 | `regression-baseline-compare.txt` |

## 1. 旧入口字节对照（无 formal）

同一夹具：两步（写仓外 trace）+ `environment`（一个 `pre` 检查、`recheckBeforeEachStep=true`），无 `formal` 块；两版 CLI 使用同一 `FLOW_RUN_ID=deadbeef`、同一目录、同一宿主环境。比对原始文本，不是重新序列化 JSON。

| 输出 | 结果 |
|---|---|
| 退出码（human / json / dry-run） | base/new 均 `0 / 0 / 0` |
| stderr 字节 | 三种模式均 `IDENTICAL` |
| human stdout | `IDENTICAL` |
| dry-run JSON stdout | `IDENTICAL`（含 `configPath/reportPath/steps/environment` 的固定字节） |
| `--json` stdout | 仅替换 `runId`、`ranAt`、`durationMs` 后 `IDENTICAL` |
| 落盘 `gate-latest.json` | 仅替换上述动态值后 `IDENTICAL` |
| `runs.jsonl` | 仅替换 `ts`、`durationMs` 后 `IDENTICAL` |
| `formal` 字段 | 两份报告均无；dry-run 也无 |

动态字段处理：报告与 `--json` 行只替换 `"runId"`、`"ranAt"`、`"durationMs"`（含环境检查）；run log 只替换 `"ts"`、`"durationMs"`。逐字节比较后差异为空；差异范围仅这些已列明动态值，没有键序、空值、换行或退出码变化。没有出现新增 `formal:null` / `formal:false`。

## 2. 定向测试

| 命令 | 结果 |
|---|---|
| `node --test tests/gate-formal.test.ts` | exit 0，23 tests / 23 pass / 0 fail |
| `node --test tests/gate.test.ts tests/gate-environment.test.ts tests/doctor-gate.test.ts tests/run-log.test.ts` | exit 0，35 tests / 35 pass / 0 fail |
| 其中 `gate-environment`（01A 矩阵） | 10/10 通过；`pre` 先于步骤、`before:second` 漂移使第二步及后续 `skipped`、步骤仍为 `passed,skipped,skipped` |

## 3. 全量质量命令

| 命令 | 退出码 | 计数/关键输出 |
|---|---|---|
| `npm run check`（typecheck + 全部测试） | 0 | 1152 tests / 1152 pass / 0 fail |
| `npm run docs:check` | 0 | 文档校验通过（启动包 v4.6，工具 0.1.0） |
| `git diff --check` | 0 | 无空白错误 |
| `git diff --cached --check` | 0 | 无空白错误 |
| `git diff --check A HEAD` | 0 | 差异范围仅 `allowed_paths` |

## 4. 红先绿

实现前先用同一 `tests/gate-formal.test.ts` 对基线代码运行：exit 1，`tests 18 / pass 2 / fail 16`；失败包括 `Unknown option '--formal'`、写不出报告、`reconcileFormalCases` 不存在等具体未满足行为（原始输出见 `red-before-green.txt`）。实现后同一选择器 23/23 通过。

## 5. 差异范围

交付提交相对 A 的路径全部在任务包 `allowed_paths` 内：`src/cli.ts`、`src/commands/gate.ts`、`src/core/gate.ts`、`tests/gate-formal.test.ts`、`docs/DESIGN.md`、本包证据目录和回执；没有改动 `gate.json`、`package.json`、`package-lock.json`、`models*.json`、`.flow.json`、任务包/任务书、冻结计划、旧测试或旧证据。`npm run check` 的 typecheck 覆盖 `src` 与 `tests`。

## 6. 限制

- 未在 Windows/Linux 宿主重复全量命令；本节只覆盖本机 macOS arm64、Node v24.14.1。
- 旧字节对照使用一个受控夹具，不覆盖所有历史 `gate.json` 形状；结论限于“无 `formal` 时报告/预览/退出码未变”。
- `npm run check` 的总数包含本包新增 23 个测试；旧裁决的测试计数没有挪作本包计数。
