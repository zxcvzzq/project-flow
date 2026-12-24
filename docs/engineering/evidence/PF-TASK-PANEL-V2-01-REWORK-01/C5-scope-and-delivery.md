# C5 · 极窄写集、机械自检、十节回执与 READY_FOR_REVIEW 本地交付

## 1. 写集（相对基线 S_REWORK = `5f1676725415ed9d54f6550181d23e00f00ba1c3`）

`git -c core.quotePath=false diff --name-status --no-renames 5f1676…` 与未跟踪并集，最终 `changed_total=43`：

- `M dsh-pf-route-config/src/progress-service.js`（1 增 1 删，仅 `redactAbsolutePaths` 一行替换）
- `M dsh-pf-route-config/test/progress-service.test.mjs`（+92 / −0，只在文件尾追加 4 个 `V2/F-01` 测试，不删改既有断言）
- `A docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01/**`（40 个文件：C1–C5 证据文档 + C1–C4 原始日志/采样）
- `A docs/engineering/tasks/交付-PF-TASK-PANEL-V2-01-REWORK-01.md`（本回执）

范围校验结果（由只读脚本对 base..工作区含未跟踪文件计算）：`outside_allowed=[]`；`forbidden_changed=[]`（`client.js`、`index.js`、`src/service.js`、`src/routing.js`、`bundle.test.mjs`、`routing.test.mjs`、`service.test.mjs`、`host-progress-endpoint.test.mjs`、`package.json`、`src/**`、`tests/**`、`PANEL-V2-DESIGN.md`、既有任务/回执/证据等零改动）；`symlinks=0`、`binaries=0`；`git diff --check 5f1676…` exit 0（`output_len=0`）；`code_numstat` = `progress-service.js` 1/1、`progress-service.test.mjs` 92/0。

- 全量 `npm run check` 在 clean 候选 D `5864fba233398ce4163024e1bb4d156ff70d57f8` 上按 OP-008 运行 exit 0；之后只追加 C4/C5 证据与更新回执，无任何实现/测试/配置改动。

## 2. 机械自检（全部真实 exit 0）

| 命令 | exit | 结果要点 |
|---|---|---|
| `node src/cli.ts task validate --task=docs/engineering/tasks/PF-TASK-PANEL-V2-01-REWORK-01.task.json --json` | 0 | JSON `ok:true` |
| `node src/cli.ts task preflight --task=docs/engineering/tasks/PF-TASK-PANEL-V2-01-REWORK-01.task.json --json` | 0 | JSON `ok:true` |
| `node src/cli.ts receipt check --task=docs/engineering/tasks/PF-TASK-PANEL-V2-01-REWORK-01.task.json --receipt=docs/engineering/tasks/交付-PF-TASK-PANEL-V2-01-REWORK-01.md --json` | 0 | JSON `ok:true`，`findings:[]` |
| `node src/cli.ts check-return --task docs/engineering/tasks/PF-TASK-PANEL-V2-01-REWORK-01.task.json --receipt docs/engineering/tasks/交付-PF-TASK-PANEL-V2-01-REWORK-01.md --base 5f1676… --json` | 0 | `ok:true`，errors 0 / warnings 1（预期 CR-12，见下） |
| `node src/cli.ts delivery check --task=docs/engineering/tasks/PF-TASK-PANEL-V2-01-REWORK-01.task.json --receipt=docs/engineering/tasks/交付-PF-TASK-PANEL-V2-01-REWORK-01.md --base=5f1676… --json` | 0 | `ok:true`；steps：taskValidate ok / receiptPreflight ok / checkReturn ok / gitDiffCheck passed |

- 以上命令在候选 D = `5864fba233398ce4163024e1bb4d156ff70d57f8`（clean，含更新后的回执/证据前）已实跑全部 exit 0；同一组命令在最终提交的 clean 工作树再次实跑，结果一致（exit 0），完整 JSON 输出随交付回报提交 lead（本回合未另提交机械日志以避免“加日志→重提交→再验证”循环）。
- 唯一 warning 是预期且非阻塞的 CR-12：回执自身按十节格式列在 `## 变更文件`，而 check-return 的实际变更集按约定剔除回执路径，故提示 “declared in ## 变更文件 but not actually changed”；交付仍 `ok:true`、`delivery check` exit 0，receipt blob 与提交内一致（`requireCommit` 满足）。

## 3. 十节回执与状态

- 回执路径：`docs/engineering/tasks/交付-PF-TASK-PANEL-V2-01-REWORK-01.md`；首行 `---`，六字段 front matter 齐全，`doc_type: delivery_receipt`，`status: READY_FOR_REVIEW`，`verified_against: 5f1676725415ed9d54f6550181d23e00f00ba1c3`。
- 十节齐全：一句话结果 / 变更文件 / 逐条判据结论 / 验证证据 / 未验证 / 自决记录 / 需要人工复核 / 需要决定 / 经验系统交付检查 / 本次发现；`## 变更文件` 共 43 项（2 个代码文件 + 40 个证据文件 + 回执自身），与最终 diff 完全一致。
- C1–C5 全部在正文出现并给出真实命令与 exit：C1 先红 exit 1（34/37）→ 后绿 exit 0（37/37）；C2 4 个回归用例 + 病理 `<50ms`；C3 插件 5 套 80/80、根仓定向 60/60、5 份 `node --check`、`typecheck`、`docs:check` 全 0；C4 独占全量 exit 0（2863/2863）；C5 机械自检全 0。
- `## 未验证` 如实保留：真实 DSH 宿主重启与浏览器视觉/点击联调待 lead 合入后实测、独立审计/gate/merge/push 非 builder 职责、仅本机 macOS/Node 验证、全量在候选 D 而非最终文档提交后重跑。
- `## 需要决定` = 无；`## 本次发现` = 无新增；`## 经验系统交付检查` 记录 OP-008 采纳、5 项拒绝理由与三源检索状态。

## 4. 提交与边界

- 候选 D = `5864fba233398ce4163024e1bb4d156ff70d57f8`（tree `738e62ff17c3d93c11d0c48a7a9986ae4dfd7a67`，parent = S_REWORK）承载 C1–C3 与初始证据；C4 在该 clean 候选上独占运行 exit 0；最终本地提交 `D_REWORK` 只追加 C4/C5 证据与更新后的回执（相对候选仅 docs/evidence 变更），父提交为候选 D，分支 `pf-task-panel-v2-01-rework-01`，tree 与 SHA 随交付回报提交 lead。
- 未 merge、未运行 gate、未 push、未触碰 main；未写 `agent-runs.jsonl`；未删改任何既有证据/回执/任务包/任务书。
- 交付状态仅为 `READY_FOR_REVIEW`，不代表独立审计或验收结论。
