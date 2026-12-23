---
title: 交付-PF-ROLEVIEW-WIRING-01 · role-view 普通 CLI/dispatch/run 接线
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder-roleview-wiring-01
last_verified: 2026-12-23
verified_against: 17cee0b17958ed4e477fb8ae44dafb932cbd3807
---

# 交付-PF-ROLEVIEW-WIRING-01

## 一句话结果

已把已验收的 role-view 纯核心接入普通 `flow role-view compile|check`、`flow dispatch` 与 `flow run` 的可选提示模式，默认 full 与无新参数路径逐字节保持，离线测试与独占全量检查通过；结论 READY_FOR_REVIEW（待 lead 独立审阅）。

## 变更文件

- `src/cli.ts`
- `src/commands/role-view.ts`
- `src/commands/dispatch.ts`
- `src/commands/run.ts`
- `tests/role-view-wiring.test.ts`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/C1-entry-scope.md`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/C2-role-view-cli.md`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/C3-dispatch-binding.md`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/C4-run-use.md`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/C5-tests.md`
- `docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/C6-scope-delivery.md`
- `docs/engineering/tasks/交付-PF-ROLEVIEW-WIRING-01.md`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | met（待 lead 审） | 普通 `flow role-view compile/check` 入口与 dispatch/run 的 `--prompt-format=role-view --exec-contract=<file>` 已接线；help 可发现；未改 core/tool/旧文档/旧任务。证据 C1-entry-scope.md 与 tests/role-view-wiring.test.ts。 |
| C2 | met（待 lead 审） | flow role-view 调用已验收 compileRoleView/checkRoleView；compile 写 core view 原字节，check 重算并比对完整字节拒篡改；exit 0/1/2 语义、原子写、无 force 拒覆盖、失败不留 out、JSON 字段与无栈错误均有测试。证据 C2-role-view-cli.md。 |
| C3 | met（待 lead 审） | dispatch 默认 full 逐字节不变（基线 sha256 a5bca770…0628e3 复验）；role-view 校验 mode/contract 配对、先编译再按 task 原始字节 hash+byteLength、book 捕获字节 hash+byteLength、id/plan_version/role 绑定，通过后以 view 原字节作为 stdout 与 --out；任何错误 exit2 且不改 out。证据 C3-dispatch-binding.md。 |
| C4 | met（待 lead 审） | run 经同一 buildDispatchPrompt 校验，view 原字节经既有 stdin 发送（fake executor 捕获字节相等）；坏模式/缺合同/绑定或编译失败/managed 均在执行器与 ledgers 前 exit2；dry-run 校验并输出 role-view 标记+预览、零启动零账；默认 run 与显式 full 复验基线 sha256 0dbb9585…76c4。证据 C4-run-use.md。 |
| C5 | met（待 lead 审） | 新增离线 tests/role-view-wiring.test.ts，真先红 exit1（tests 11/pass 3/fail 8/duration_ms 6217.255958）→ 后绿 exit0（11/11/duration_ms 9417.1635）；定向 117/117 exit0；typecheck、docs:check、独占 npm run check（2470/2470，exit0，duration_ms 377855.2265）通过。证据 C5-tests.md。 |
| C6 | met（待 lead 审） | 相对 17cee0b 的写集仅限 allowed_paths 的 12 个文件（无依赖/二进制/符号链接，未改核心/旧证据/配置）；task validate、receipt-helper、check-return 与本地交付提交见验证证据及 C6-scope-delivery.md。证据 C6-scope-delivery.md。 |

## 验证证据

- 先红（实现前，真实运行；cwd=/Applications/My_everything/dsh/project-flow/.worktrees/pf-roleview-wiring-01）：`node --test tests/role-view-wiring.test.ts` → exit 1；output：`ℹ tests 11`、`ℹ pass 3`、`ℹ fail 8`、`ℹ cancelled 0`、`ℹ skipped 0`、`ℹ todo 0`、`ℹ duration_ms 6217.255958`；失败含 help 不可发现 role-view、未知命令/flag、dispatch 新 flag 被拒等。
- 后绿（同一命令、实现后）：exit 0；`ℹ tests 11`、`ℹ pass 11`、`ℹ fail 0`、`ℹ cancelled 0`、`ℹ skipped 0`、`ℹ todo 0`、`ℹ duration_ms 9417.1635`。
- 定向回归：`node --test tests/role-view-wiring.test.ts tests/role-view.test.ts tests/dispatch.test.ts tests/run.test.ts` → exit 0；tests 117，pass 117，fail 0，cancelled 0，skipped 0，todo 0；duration_ms 19643.717666；cwd=worktree。
- `npm run typecheck` → exit 0（tsc --noEmit 无输出错误）。
- `npm run docs:check` → exit 0（文档校验通过，启动包 v4.6，工具 0.1.0）。
- 独占全量：运行前进程采样无其他 PF `npm run check`/`node --test`/`tsc --noEmit`；`npm run check` cwd=worktree → exit 0；tests 2470，pass 2470，fail 0，cancelled 0，skipped 0，todo 0；duration_ms 377855.2265（2026-12-23T17:28:08+0800→17:34:27+0800，wall 6m19.055s）；运行后采样无本仓库 check/test 进程（同机仅见无关仓库 vitest run 进程）。
- 中途诊断：一次全量发现 `tests/e1-four-entry.test.ts` 源检查禁止 dispatch/run 源出现字面 flag 名，已把命令模块错误文案改为“exec contract option”（CLI 层仍用真 flag 名）；一次全量中 `tests/eval-matrix.test.ts` timeout 用例受负载波动 7!==8，单跑通过（1/1），重跑全量 2470/2470 通过；未改验收测试/任务包。
- 基线复验：改动前 `flow dispatch --task=tests/fixtures/brief/valid.json`（cwd=repo root）prompt sha256=a5bca7704ad35483731430af02e0072e892bb73d8fbf0b46afa488111c0628e3（10122 bytes）；改动后默认与显式 full 复验同一 hash。改动前 `flow run --task=tests/fixtures/brief/valid.json --models=… --profile=probe --dry-run` sha256=0dbb9585854a16dcc621736b1463f61897d53879f095cdabcc3f9dd5a9cc76c4；改动后默认与显式 full 复验同一 hash。
- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-ROLEVIEW-WIRING-01.task.json --json` → exit 0；ok:true，errors:[]，warnings:[]，base=17cee0b17958ed4e477fb8ae44dafb932cbd3807。
- `node src/tools/receipt-helper.ts check --task=docs/engineering/tasks/PF-ROLEVIEW-WIRING-01.task.json --receipt=docs/engineering/tasks/交付-PF-ROLEVIEW-WIRING-01.md --json` → exit 0；ok:true，findings:[]。
- `node src/cli.ts check-return --task=docs/engineering/tasks/PF-ROLEVIEW-WIRING-01.task.json --receipt=docs/engineering/tasks/交付-PF-ROLEVIEW-WIRING-01.md --base=17cee0b17958ed4e477fb8ae44dafb932cbd3807 --json` → exit 0；ok:true，summary.errors=0，summary.warnings=1（唯一 CR-12：回执自指路径在 base 对比中未计入变更的 warning，无 error）。
- 全部测试离线：临时目录 + fake executor，无真实模型/网络/宿主；证据文件 C1–C6 位于 docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/。

## 未验证

- 真实模型/网络/宿主调用按 non-goals 不执行，未验证 role-view 的节省 token/费用或正确率提升；不声称有任何质量/费用优势。
- `--managed` 的 role-view 提示模式按任务书暂不支持，已在接收 job 前 exit2 拒绝；未实现其支持。
- 仅在本机 macOS 离线环境验证；其他 OS/PowerShell 或真实外部 executor 的 CLI 兼容未验证（fake executor 仅覆盖 node 行内脚本）。

## 自决记录

- 决策：role-view dispatch 带 `--out` 时 stdout 仍输出同一 view 字节。理由：C3 要求 stdout 与 --out 字节相同；仅 opt-in 模式，full 的 Wrote 摘要行为不变。影响：role-view 批处理可直接取 stdout。
- 决策：`--managed` 对任何显式 `--prompt-format` 或 `--exec-contract`（含 full）在 acceptManagedRun 前 exit2。理由：C4 暂不支持这两种参数且须在接收 job 前明确说明。影响：managed 行为完全保持；错误文案明确 no managed job was accepted。
- 决策：dispatch/run 命令模块内部错误文案使用“exec contract option”而非带连字符 flag 字面量，用户参数校验仍在 cli.ts 使用真实 flag 名。理由：既有 `tests/e1-four-entry.test.ts` 源检查禁止命令模块出现该字面量且该测试属 forbidden_paths 不可改；未放宽任何行为或校验。影响：仅 opt-in 的内部错误文案措辞，CLI 输入错仍由 cli.ts 报出真实 flag 名。
- 决策：full 模式不在 RunResult/DispatchResult 增加 promptFormat/roleView 字段（条件展开省略），role-view 才增加。理由：保持默认报告与 JSON 逐字节不变。影响：默认 run dry-run sha256 基线复验一致。
- 决策：role-view 绑定比较使用 E1 snapshot 的 task/book 原始字节 hash+byteLength；无捕获 book 的旧任务直接拒绝。理由：C3 要求绑定当前任务/书原字节且旧任务不能进入 role-view。影响：任务书改动或旧任务均 fail-closed exit2。
- 决策：按 lead 派工与 delivery.requireCommit=true 在分支 `pf-roleview-wiring-01` 本地提交全部代码/测试/证据/回执，不 push、不 gate、不改任务包；已把临时文件/测试运行产生的 FLOW_HOME 隔离开。影响：工作树保持 clean，交付 D 可被 lead 审阅。

## 需要人工复核

- 请 lead 复核为兼容既有源检查而把 dispatch/run 内部错误文案写作“exec contract option”的处理（行为与 CLI flag 未变，见自决记录与 C5 诊断）。

## 需要决定

无

## 经验系统交付检查

- 检索记录（任务包给定）：operator.state=ok，命中 OP-002/OP-008/L-001；project 无其它命中；kit.state=unavailable（通用经验目录不存在，未检索，不称无匹配；按任务书不视为无候选）。
- 采纳 L-001：新增测试针对同一合同输入验证 dispatch 与 role-view run 的提示字节/错误一致；采纳 OP-002：不新增默认 full warning/stderr，保留旧字节与 stderr 回归；采纳 OP-008：独占全量检查前/后采样进程，失败先核对并发再归因；OP-012 按任务书拒绝（本任务不涉及预算 ledger）。
- 经验交付：无新增经验；`## 本次发现` 写无新增。

## 本次发现

无新增。
