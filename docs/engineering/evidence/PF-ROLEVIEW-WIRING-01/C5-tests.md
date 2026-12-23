# C5 · 离线回归、红绿与静态门

- 新增 `tests/role-view-wiring.test.ts`（node:test/assert；全部临时目录 + fake executor；无网络/模型/真实宿主；FLOW_HOME 隔离为临时目录）。覆盖：help 可发现、role-view compile/check 成功/语义失败/参数错/JSON 字段/篡改 view/覆盖拒绝/失败不留 out；dispatch full 基线 hash、role-view bytes、绑定不匹配拒、full+contract 拒、非法/空 prompt-format 拒；run fake stdin 字节、缺合同/不匹配无 attempt/无 ledger、dry-run 零启动零账、managed 拒且无 job；默认 run 与 full 基线。
- 先红（实现前，真实运行；`node --test tests/role-view-wiring.test.ts`，cwd=worktree）：
  - exit=1；tests=11，pass=3，fail=8，cancelled=0，skipped=0，todo=0；duration_ms=6217.255958。失败项包括 help 不可发现、role-view 未知命令、dispatch 新 flag 未知、run role-view 失败等。
- 后绿（实现后同一命令）：
  - exit=0；tests=11，pass=11，fail=0，cancelled=0，skipped=0，todo=0；duration_ms=9417.1635。
- 定向回归（最终实现）：`node --test tests/role-view-wiring.test.ts tests/role-view.test.ts tests/dispatch.test.ts tests/run.test.ts`，cwd=worktree；exit=0；tests=117，pass=117，fail=0，cancelled=0，skipped=0，todo=0；duration_ms=19643.717666。
- `npm run typecheck`：exit=0（tsc --noEmit）。
- `npm run docs:check`：exit=0（文档校验通过，启动包 v4.6，工具 0.1.0）。
- 独占全量检查（OP-008）：运行前进程采样无其他 `npm run check`/`node --test`/`tsc --noEmit`；`npm run check`（cwd=worktree）exit=0；tests=2470，pass=2470，fail=0，cancelled=0，skipped=0，todo=0；duration_ms=377855.2265（wall 6m19.055s）；运行后采样无本仓库 check/test 进程（同机仅见无关仓库 `vitest run` 进程）。
- 中途一次全量检查发现 `tests/e1-four-entry.test.ts` 源检查禁止 dispatch 源出现字面 flag 名，已在命令模块改为不含该字面量的错误文案（CLI 层仍保留用户 flag 名）；另一次全量中 `tests/eval-matrix.test.ts` 的 timeout 用例受负载波动 7!==8，单跑通过（1/1），重跑全量 2470/2470 绿。均如实记录，未改验收测试/任务包。
- 改动前基线（实现前记录）：dispatch prompt sha256=a5bca7704ad35483731430af02e0072e892bb73d8fbf0b46afa488111c0628e3；run dry-run sha256=0dbb9585854a16dcc621736b1463f61897d53879f095cdabcc3f9dd5a9cc76c4。
