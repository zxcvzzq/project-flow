# PF-SLICE-01 Recovery 正例证据（Builder 自检）

> 性质：**新 Builder 恢复轮次的 Builder 自检**，不是独立复核；独立复验未执行，不声称整体包已接受。旧 session、旧 sandbox 与旧提交对象在重启后不可用；本轮不是旧提交的重放，也不声称任何旧 SHA 等于本候选。
> 基线：`1a682b60a2e49841a7cb8d91f397b1dea0b154f6`（本候选为它的单一直接子提交，提交 OID 见最终报告 `git rev-parse HEAD`，不自引用写入文件）。
> 证据范围：只包含本轮重建的行为切片模板、退修复验模板、`tests/slice-template.test.ts`、可恢复的冻结 R2 fixture/矩阵及本 `recovery/` 目录的 fresh Builder 自检证据。

## 1. 对象（本轮本地计算）

| 对象 | SHA-256 |
|---|---|
| `docs/engineering/templates/行为切片.md` | `d1ffc53d99043c5d6534541e43c9084db0e614aab378f975cb574e89645e5524` |
| `docs/engineering/templates/退修复验.md` | `0cef270767d430f05cb8bc249ae7f0c651d8c6a904d7cbb5d9cd164df47643ed` |
| `tests/slice-template.test.ts` | `5f9b897d2bd06fcc9b3ba6ecb94f21a840f634307e920924b0e7b2fedaf0cb75` |
| `docs/engineering/evidence/PF-SLICE-01/r2/workflow-cases.json`（历史冻结 fixture） | `150121eebc4702d87e442331646886f0e70940210737f972aee05cbfbf4bd158` |
| `docs/engineering/evidence/PF-SLICE-01/r2/workflow-matrix.mjs`（历史冻结矩阵入口） | `73a36065f0f4eba51c938beb8fd6fe81807f8b2593a41b929360eba801c5f159` |
| `docs/engineering/evidence/PF-SLICE-01/recovery/observations.json` | `e3bf728947fdf85e34478d5bcc32735d7daef4859ec99124fb2c52b4293bc212` |

## 2. 重建行为与 F01–F06 对应

- **F01（当前操作条款作用域）**：`checkRepairTemplateText` 仅解析 `## 4. 复验边界与结论` 下 `硬约束（违反任一条即退回）：` 之后的当前连续编号硬约束；围栏代码块、blockquote、HTML 注释、行内引号/反引号引用及带“已废止/历史引文/示例”等标记的退休内容不能作为当前规则；重复编号被拒绝且不作为当前规则证据。健康模板与带退休引文示例的正确文档通过。
- **F02（外部冻结依赖与查询延后）**：外部已冻结前置依赖视为已满足且不进入本地环图；依赖批内写者（直接或传递）的只读查询必须延后，不得列为可并行查询；写者按依赖顺序而非字典序串行。
- **F03（结构化执行记录与受控观测）**：修复前/后执行记录为 JSON，绑定 `snapshot`、`command`、`exit`、`output`；`new-format` 另需 `observation_id` 并匹配受控运行观测的 `fixture_kind`、`snapshot`、`command`、`exit`、`output`。本 `recovery/observations.json` 记录本轮实际合成运行输出。
- **F04（逐 finding 一一对应）**：Finding 清单与逐 finding 小节一一对应，缺失、重复、未声明小节均被拒绝；两 finding 正例通过。
- **F05（影响面证据与精确检查）**：已执行影响面必须给出精确命名影响面的结构化执行记录；`new-format` 绑定 `observation_id` 与 `output_sha256`，并匹配精确命名检查观测；纯文本成功或其他检查输出不能冒充完成证据；未执行保持 `未执行：待验`。
- **F06（新格式与历史矩阵分离）**：`historical-r2` 仅用于冻结 R2 矩阵原样重放；新声明必须使用 `new-format`。冻结 R2 fixture 与矩阵保持独立，未改写其输入或输出语义。

## 3. 本轮实际受控合成观测（fresh）

命令：`node docs/engineering/evidence/PF-SLICE-01/recovery/workflow-observation.mjs` → exit `0`（原件 `logs/observations-run.log`）。观测由本地临时 git fixture 与普通合成 `check.mjs` 产生，无网络、无业务模块。

| observation_id | fixture_kind | snapshot | command | exit | output |
|---|---|---|---|---|---|
| `rec-obs-publish-19e0a7302a28-1` | publish | `19e0a7302a281195425095ad7a48dbf7bd283018:workflow.json` | `node check.mjs publish workflow.json` | 1 | `PUBLISH_REJECT draft` |
| `rec-obs-publish-962fbeed053e-0` | publish | `962fbeed053e8d01631b9ee88112e8f5d39bb7c9:workflow.json` | `node check.mjs publish workflow.json` | 0 | `PUBLISH_OK queued` |
| `rec-obs-catalog-962fbeed053e-0` | catalog | `962fbeed053e8d01631b9ee88112e8f5d39bb7c9:workflow.json` | `node check.mjs catalog workflow.json` | 0 | `CATALOG_OK metadata-read localization=UNRUN` |
| `rec-obs-localization-962fbeed053e-0` | localization | `962fbeed053e8d01631b9ee88112e8f5d39bb7c9:directory.json` | `node check.mjs localization directory.json` | 0 | `LOCALIZATION_OK r2` |

`observations.json` 的 `impact_records` 只引用精确命名的 `发布前置检查` 与 `目录本地化检查` 观测，带各自 `observation_id`、`command`、`exit`、`outcome: passed`、`output_sha256`；`catalog` 观测不冒充其他检查的影响面完成证据。

## 4. 命令与退出码（fresh Builder 自检）

| 命令 | 退出码 | 实际输出摘要 | 原件 |
|---|---|---|---|
| `node --test tests/slice-template.test.ts` | `0` | `tests 21 / pass 21 / fail 0 / skipped 0` | `logs/targeted.log` |
| `node docs/engineering/evidence/PF-SLICE-01/r2/workflow-matrix.mjs` | `0` | `cases 17 / accepted_as_expected 17 / all_accepted_as_expected true` | `logs/r2-matrix.log` |
| `node docs/engineering/evidence/PF-SLICE-01/recovery/workflow-observation.mjs` | `0` | 4 条 fresh 受控观测写入 `observations.json` | `logs/observations-run.log` |
| `npm run typecheck` | `0` | `tsc --noEmit` 无错误 | `logs/typecheck.log` |
| `npm run docs:check` | `0` | `文档校验通过（启动包 v4.6，工具 0.1.0）。` | `logs/docs-check.log` |
| `TMPDIR=/tmp/... npm test` | `0` | `tests 1235 / pass 1235 / fail 0 / skipped 0` | `logs/npm-test.log` |

- 环境排障记录（fresh，如实保留）：首次普通 `npm test` 在会话 `TMPDIR=.../scratch` 下挂起于基线 `tests/gate.test.ts` / `tests/gate-environment.test.ts`（`logs/npm-test-interrupted.log`）；排除两文件后仍有 36 个基线非本切片用例失败（`logs/npm-test-excluding-hung-gate.log`），定位为会话 `TMPDIR` 位于祖先 git 工作树 `/Users/zhuzhaoqi` 下造成的临时“非 git 目录”环境差异。将 `TMPDIR` 指到普通临时目录后，两 gate 文件 `27/27` 通过（`logs/gate-tmp.log`），完整 `npm test` `1235/1235` 通过（`logs/npm-test.log`）；本切片相关 targeted/矩阵结果不受该环境影响。

## 5. 未验证 / 限制

- **独立复验未执行**：以上全部为 Builder 自检，独立复核/签审/状态设置由 Sol/Dot 决定；不得把本文件或回执视为整体包已接受。
- **旧历史证据不冒充当前**：R1/R2/R3/R4a/R4b 的历史日志与历史审计证据未重新生成，也不作为本轮当前证据；仅按记录写回可恢复的 R2 冻结 fixture/矩阵和文档并明确标为历史冻结输入，新格式证据单独位于 `recovery/`。
- **旧提交对象不可用**：不声称任何旧提交 SHA 存在、可达或等于本候选；本候选只绑定基线 `1a682b60...` 与最终 `git rev-parse HEAD`。
- 真实 Planner 调度、多进程并发、真实业务模块与真实目录本地化回归未执行，保持 `未执行：待验`。
- 条款解析覆盖约定的 Markdown 小节/连续编号/引用/退休/fence/重复编号形式；未验证其他非标准 Markdown 方言或异常排版绕过。
- 仅本地普通合成工作流检查；无网络、外部服务、凭据读取、报告命令任意执行、安全复现、gate/approval/merge/push/sign/release 或权限变更。
