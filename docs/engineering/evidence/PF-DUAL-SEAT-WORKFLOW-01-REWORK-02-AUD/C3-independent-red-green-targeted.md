# C3 · 独立复跑 fixed-layout 先红后绿、custody 与定向回归

全部命令由审计者在本会话用 `raw/audit-runner.mjs` 亲自执行（spawnSync 记录 argv/cwd/起止 UTC/耗时/exit；stdout/stderr 原样落 `raw/<label>.*.log`；元数据 `raw/<label>.meta.json`，汇总 `raw/audit-commands-manifest.json`）。Node v24.14.1，macOS 27.2.1。

| 序 | 标签 | 命令（cwd） | exit | 计数（tests/pass/fail/cancelled/skipped/todo） | duration_ms（node 自报 / wall） |
|---|---|---|---|---|---|
| 红 | `c3-red-fixed-layout-d2` | `node --test tests/fixed-layout.test.ts`（D2 worktree，HEAD=85be212…，clean） | **1** | 9 / 8 / **1** / 0 / 0 / 0 | 4658.4815 / 4707 |
| 绿 | `c3-green-fixed-layout-d3` | 同命令（D3 worktree，HEAD=9d6c7d3…，clean） | **0** | 9 / 9 / 0 / 0 / 0 / 0 | 12148.848125 / 12187 |
| 绿 | `c3-green-custody-d3` | `node --test tests/fixed-layout-custody.test.ts`（D3） | **0** | 27 / 27 / 0 / 0 / 0 / 0 | 5357.905333 / 5396 |
| 绿 | `c3-targeted-6-files-d3` | `node --test tests/dual-seat.test.ts tests/run.test.ts tests/dispatch.test.ts tests/role-view-wiring.test.ts tests/model-routing.test.ts tests/routing-shadow.test.ts`（D3） | **0** | 148 / 148 / 0 / 0 / 0 / 0 | 33519.014875 / 33555 |
| 绿 | `c3-typecheck-d3` | `npm run typecheck`（D3） | **0** | —（tsc --noEmit 无错误） | — / 741 |
| 绿 | `c3-docs-check-d3` | `npm run docs:check`（D3） | **0** | —（文档校验通过，启动包 v4.6，工具 0.1.0） | — / 157 |

## 红态细节（D2 未修，旧 64MiB）

- 起始 13:39:30.355Z，结束 13:39:35.062Z。`tests 9 / pass 8 / fail 1`，唯一失败 `✖ C7 independent temp restore: removing only this slice leaves baseline S byte-identical`（tests/fixed-layout.test.ts:824），报 `Error: spawnSync git ENOBUFS`（errno -55），栈指向 `tests/fixed-layout.test.ts:935:19`，spawnargs `git --no-optional-locks -C <D2W> archive --format=tar 85be21205762f76eb71fdd2bffac849f0b568ff2`；stdout 3639 B sha256 `9d5e06bdbefa88dd48fd9f8258f51dfe1ecf17ea08136b0dfe495c08c72e9c40`，stderr 0 B。
- 运行前（13:39:30Z）`ps` 过滤无其他 `node --test` / `npm run check` / `npm test` 进程（raw/c3-pre-red-processes.log）。

## 绿态细节（D3）

- fixed-layout：13:39:37.376Z→13:39:49.563Z，`✔ C7 …`（6463.954625ms），9/9 全过；stdout 1139 B sha256 `1525e41325e2194c398db44b4985e3f91ab308589a5e34ee64ac357c41ef407e`。
- custody：13:39:52.797Z→13:39:58.193Z，27/27；`assert.equal(currentSha, MIGRATED_TEST_SHA256[item.name], 'migrated digest mismatch/drift …')` 的 :917/:1132 摘要断言随全部测试通过；stdout 45321 B sha256 `993cc1325e290eea79a55dbc7af75154744d36a001f967a4e72f1cad5b009a73`。
- 6 文件定向：13:39:58.240Z→13:40:31.795Z，148/148，0 fail/cancel/skip/todo；stdout 15149 B sha256 `f9acf18d85a125948084ded0bd26349e616f98eb71bdece156e3b420efd8b14c`。
- typecheck：13:40:31.840Z→13:40:32.581Z exit 0；stdout `> project-flow@0.1.0 typecheck / > tsc --noEmit`；docs:check：13:40:32.658Z→13:40:32.815Z exit 0，stdout `文档校验通过（启动包 v4.6，工具 0.1.0）。`。
- 跑后 D2 worktree（HEAD 85be212…）与 D3 worktree（HEAD 9d6c7d3…）`git status --porcelain=v1` 均 0 行（raw/c6-final-state-and-scope.txt）。

## 证据文件

- `raw/c3-red-fixed-layout-d2.{stdout,stderr}.log` + `.meta.json`；`raw/c3-pre-red-processes.log`
- `raw/c3-green-fixed-layout-d3.*`；`raw/c3-green-custody-d3.*`；`raw/c3-targeted-6-files-d3.*`；`raw/c3-typecheck-d3.*`；`raw/c3-docs-check-d3.*`

