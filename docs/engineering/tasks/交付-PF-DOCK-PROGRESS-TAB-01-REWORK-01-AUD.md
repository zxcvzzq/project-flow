---
title: 独立只读审计回执 · PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD Electron 宿主进度子进程环境返修
doc_type: delivery_receipt
status: AUDITED
owner: auditor-dock-rework-01
last_verified: 2026-12-24
verified_against: 9e3c6346245bec38f0c134473cbb74cd91a10a4a
---

# PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD 独立只读审计回执

## Review conclusion

ACCEPTED_WITH_LIMITATION —— C1–C6 全部达成：D_REWORK 绑定、血缘与受保护文件，单行 env 最小修复与零额外白名单，独立先红后绿，真实打包 Electron 只读 Node 模式探针，插件 66/66、typecheck/docs:check，OP-008 独占完整 `npm run check` 2695/2695 exit 0，以及 builder 与本审计双侧机械自检均通过；未发现 P0/P1/P2。限制：真实 DSH 宿主重启与浏览器点击「进度」Tab 由 lead 在合并后另验，本审计未重启 DSH 亦未点 UI。

## 一句话结果

ACCEPTED_WITH_LIMITATION：本审计独立核验 `S_REWORK=b82064285cbe692f8e46b635f4a7bf4a5e12240c` → `D_REWORK=ca2aaa34b2ac8589c7527dc52d3a5ce825363017` 的极窄返修，源码唯一改动是 `buildChildEnv()` 新增子进程 `ELECTRON_RUN_AS_NODE: '1'`；离线测试、真实打包 Electron 只读探针与干净 D 树完整全量均真实通过，仅留真实宿主重启/浏览器 UI 点击由 lead 在合并后另验。

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | met | `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD/C1-binding-and-boundary.md` |
| C2 | met | `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD/C2-diff-and-env-audit.md` |
| C3 | met | `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD/C3-independent-red-green.md` |
| C4 | met | `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD/C4-electron-probe-and-regression.md` |
| C5 | met | `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD/C5-exclusive-full-check.md` |
| C6 | met | `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD/C6-scope-receipts-verdict.md` |

## 变更文件

- `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD/**`
- `docs/engineering/tasks/交付-PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD.md`

仅以上两项；均在任务允许写集内。审计未修改插件源码、测试、计划文档、任务包、builder 回执或 builder 证据，也未在 D_REWORK 工作树写入任何文件。

## 验证证据

- **C1 绑定/血缘/边界（独立 git）**：AUD setup/main HEAD=`9e3c6346245bec38f0c134473cbb74cd91a10a4a`。D 工作树分支 `pf-dock-progress-tab-01-rework-01`，HEAD=`ca2aaa34b2ac8589c7527dc52d3a5ce825363017`、HEAD tree=`6ccf1298d62b417af0ac5b2dcf965396901fc4a0`（与绑定 D_TREE 一致）；D 的 parent=`b82064285cbe692f8e46b635f4a7bf4a5e12240c`（S）；`merge-base --is-ancestor S D` exit 0，`merge-base --is-ancestor D main` exit 1，`git branch -a --contains D` 仅 `pf-dock-progress-tab-01-rework-01`。审计前后及每次运行后 `git -C "$WT" status --porcelain=v1` 为 0 行。受保护路径（`dsh-pf-route-config/client.js`、`index.js`、`src/service.js`、`src/routing.js`、`package.json`、`cordis.patch.yml`、`test/bundle.test.mjs`、`test/routing.test.mjs`、`test/service.test.mjs`、`test/host-progress-endpoint.test.mjs`、`src/`、`tests/`、根 `package.json`）的 `git diff --stat S D` stdout 0 字节。
- **C2 最小修复/白名单/文档（独立逐行审查）**：`progress-service.js` 相对 S 仅 1 行变化：D 402 行 `buildChildEnv()` 局部对象新增 `ELECTRON_RUN_AS_NODE: '1'`；405–407 行仍仅透传宿主 `PATH/HOME/LANG/LC_ALL`，初值另含 `GIT_OPTIONAL_LOCKS:'0'`、`GIT_TERMINAL_PROMPT:'0'`；无 `process.env` 写入，无其它宿主变量。`defaultExecRunner` 的 `shell:false`（378 行）、timeout/maxBuffer（379–380）、`runProgress` 传参（473–481）与 `redactAbsolutePaths`（149–152、409–410）未改。测试 diff +84/−1，唯一改动的既有块是在既有 `allowedKeys` 中加入固定 `ELECTRON_RUN_AS_NODE` 并新增值断言（470–471 行），无既有断言删除/放宽；新增 2 个测试（479、524 行）在 `try/finally` 中恢复宿主环境并验证哨兵不外泄、宿主 env 不被改写；永久测试无 `/Applications` 或 `/Users/` 路径、无新 import/依赖/网络。设计文档 D 111 行 env 示例加 1 行、122 行 §2.1 加 1 条约束说明，无其它设计重写（diff 2 insertions / 0 deletions）。
- **C3 独立复现先红后绿**：`/tmp/pf-dock-rework-aud.69vMsv` 由 `git archive S_REWORK` 导出、仅覆盖为 D 的 `progress-service.test.mjs`；哈希核对旧源码与 S 一致、测试与 D 一致，`diff -rq` 两树唯一差异是该测试文件。命令 `node --test dsh-pf-route-config/test/progress-service.test.mjs` 在夹具上**先红 exit 1**（tests 27 / pass 24 / fail 3；三条失败为 env 断言 `undefined !== '1'`、runner env 缺 `ELECTRON_RUN_AS_NODE`、默认 runner 遇模拟 Electron 门控报 `PROGRESS_INVALID_OUTPUT`），在干净 D_REWORK 上**后绿 exit 0**（27/27，0 fail/cancelled/skipped/todo），运行后 D 仍 clean。builder 提交树（`git ls-tree D` 43 个证据文件 + `git show D:<path>`）确实含 `C1-red-initial.exit=1`（27/24/3）与 `C1-green-after-fix.exit=0`（27/27），非仅 `/tmp` 引用。原始见 `...AUD/raw/C3-red-S-plus-D-tests.log`、`C3-green-D-tests.log`、`C3-provenance-verify.txt`。
- **C4 真实 Electron 只读探针**：在 D 工作树以 `env ELECTRON_RUN_AS_NODE=1 GIT_OPTIONAL_LOCKS=0 GIT_TERMINAL_PROMPT=0 "/Applications/DSH NEXT.app/Contents/MacOS/DSH NEXT" src/cli.ts progress --dir=. --review-scope=all --review-limit=1 --json` 实跑（外层 `/usr/bin/time -p`）；exit **0**，stdout 14315 字节、stderr 0 字节，`JSON.parse` 成功：`schemaVersion:1, ok:true, command:"progress", boundary:"read-only-progress-projection", asOf:"ca2aaa34b2ac8589c7527dc52d3a5ce825363017", tasks:2, waves:2, diagnostics:0`（`raw/C4-electron-probe*`）。**定向回归**：分别 `node --test` 五份测试，bundle 8/8、routing 13/13、service 8/8、progress-service 27/27、host-progress-endpoint 10/10（合计 66/66，全部 exit 0）；5 份插件 JS `node --check` 全 exit 0；`npm run typecheck` exit 0；`npm run docs:check` exit 0（`文档校验通过`）。运行后 D 仍 clean。
- **C5 OP-008 独占完整全量**：在干净 D 工作树先采 pre，再 `/usr/bin/time -p npm run check`，5 秒周期 mid 采样、结束即 post，并复核 D HEAD/tree/status；同机此时无其它全量/测试进程在跑。开始 `2026-12-24T09:06:21+0800`、结束 `09:15:07+0800`、`ELAPSED_SECONDS=526`；真实 **exit 0**，`tests 2695 / pass 2695 / fail 0 / cancelled 0 / skipped 0 / todo 0`，`duration_ms 524751.002667`，`real 525.97 user 1641.68 sys 539.82`。104 个 mid 样本（09:06:21–09:15:06）中 104 次见唯一根进程 `node /usr/local/bin/npm run check`（PID 46618），其子链为 `npm test` → `node --test tests/*.test.ts` → 81 个 worker；其余为同一全量链/worker 的短命 Node 子进程。pre/post test-runner marker 扫描为空；8 个持续外部进程（kie web、3 个 MCP server、rea mcp、pnpm/vite 2 个、setInterval node）是审计前后相同的非测试服务。post 复核 `WT_HEAD=D`、`WT_TREE=6ccf...`、status 0 行。全量原件 `...AUD/raw/C5-full-check.log`、`C5-full-check.exit`、`C5-pre-ps.log`、`C5-mid-ps.log`、`C5-post-ps.log`、`C5-timing.txt`、`C5-op008-analysis.txt`。
- **C6 范围/双侧机械自检**：`git -c core.quotePath=false diff --name-status --no-renames S D` 47 个文件：源码 1、测试 1、设计文档 1、builder 证据 43、builder 回执 1；逐项匹配 builder 5 类 `allowed_paths`，`OUTSIDE=[]`、符号链接 `[]`、非 `100644` 新 mode `[]`、二进制 `[]`，`git diff --check S D` exit 0；审计后 D 仍 clean。builder 四个机械检查独立复跑 exit 0：`task validate`（ok:true, errors/warnings []）、`task preflight`（ok:true）、`receipt check`（ok:true, findings []）、`delivery check --base=S --json`（ok:true, DOC-01 过）、`check-return --base=S --json`（ok:true, errors 0, 仅 1 条 CR-12 warning：默认 `core.quotePath` 转义中文回执名，`-c core.quotePath=false` 证明实际已改，exit 0）。本审计自身机械检查：对 AUD setup base=`9e3c6346245bec38f0c134473cbb74cd91a10a4a` 运行 `task validate` exit 0（ok:true, errors/warnings []）、`receipt check` exit 0（ok:true, findings []）、`check-return --base=9e3c6346245bec38f0c134473cbb74cd91a10a4a --json` exit 0（ok:true, errors 0, 仅 1 条 CR-12 warning 为回执自身被 actual 过滤的声明，符合模板要求列回执自身）；见 `raw/C6-audit-*.log` 与 `C6-scope-receipts-verdict.md`。

## Findings

无。本审计未发现 P0 / P1 / P2 缺陷；仅有一个范围外未验项（真实 DSH 重启/浏览器 UI 点击）列在「未验证」，不阻断本批结论。

## 派单预算

任务包预算：有效 45 分钟 + 可延 30 分钟，来源 package；本审计只做授权内只读审计动作与 allowed 证据落盘，未调用真实模型/网络/新依赖，未请求延期或审批。

## 未验证

- **真实 DSH 宿主重启与浏览器 UI 点击未验证**：真实 DSH 宿主重启与浏览器点击「进度」Tab 由 lead 在合并后另验，本审计未重启 DSH 亦未点 UI。C4 只以 `ELECTRON_RUN_AS_NODE=1` 运行了真实打包 Electron 二进制的 Node CLI 只读探针，未验证 GUI 宿主事件循环中的路由 200 与真实 UI 渲染。
- 仅在本机 macOS Darwin 27.2.0 + Node v24.14.1 + npm 11.11.0 实测；Windows/Linux、其它 Node/Electron 版本、不同 locale/权限环境未验证。
- 完整 `npm run check` 只在本审计干净 D 树独占跑了一次；未做多次重复全量或极端负载测试；OP-008 的 5 秒采样是观测性证据，不能排除两次采样间瞬时启动的外部进程。
- 本审计未执行 gate、commit、merge main、push、审计评分或真实宿主运行；这些留给 lead/主会话。

## 自决记录

- 本会话未导出 `PF_REWORK_*` 环境变量；按 lead 派工补充的字面绑定（S=`b82064285...`、D=`ca2aaa34...`、D_TREE=`6ccf1298...`、setup `9e3c6346...`、工作树路径）执行并逐项与 git 对象核对；没有缺失绑定。
- 通用模板「变更文件仅列回执自身」与任务书 C1–C6 强制审计证据落盘存在冲突；按 lead 补充与任务书，在 `## 变更文件` 列审计证据目录 glob 与本审计回执两项，二者都在 AUD allowed_paths，实际未改任何其它仓库文件。
- C3 首次构造的临时夹具目录已不存在，遂重新由 `git archive S` + `git show D:test` 构造新目录并重跑先红后绿，证据采用新日志；未引用已消失目录的旧结果。
- 模板的 ACCEPTED 三选一不适用于本返修审计；按 lead 补充与任务书使用 `ACCEPTED_WITH_LIMITATION`，并在正文首行明示 limitation。
- 审计证据只写在 main 工作树 allowed 路径；临时夹具仅写 `/tmp`，未向 D 工作树或其它仓库路径写入，未调用 git 写操作。

## 需要人工复核

- 请 lead 复核并接受 `ACCEPTED_WITH_LIMITATION`；合并后另行重启真实 DSH 宿主并从 Dock 点击「进度」Tab 验证真实 UI/HTTP 200 投影（本审计未做）。是否接受本审计结论并进入后续 gate/merge 由 lead 决定，不属本审计权限。

## 经验系统交付检查

- 采纳：OP-008（D 干净树独占完整 `npm run check`，pre/104 次 mid/post 采样、唯一根进程、真实 exit 0）；OP-002（真实探针 stdout 为纯 JSON，stderr 0 字节，未引入新的 warning/兼容成本）。
- 未采纳/不适用：L-001（本审计不做跨入口复用）、OP-003（不操作 git hooks）、OP-006（不改文档字段模型）、OP-009（不涉及封存/临时锁）、OP-012（不涉及预算 reserve/begin）。
- 新增：无新增。任务包已记录三源检索（operator.state=ok、project 命中 L-001、kit.state=unavailable 未检索并不称无匹配）；本审计未发现需新立的经验。

## 本次发现

无新增

## 需要决定

无

## 独立性记录

本会话为 lead 委派的独立只读 auditor `auditor-dock-rework-01`。未参与 PF-DOCK-PROGRESS-TAB-01-REWORK-01 实现、测试编写、S/D 提交或 builder 回执；仅在 main 工作树写允许的审计回执与 `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD/**`，D_REWORK 工作树只读且每轮后 HEAD/tree 未变、status clean。所有结论来自本会话独立运行的只读 git、临时/工作树测试、真实打包 Electron 只读探针和 OP-008 采样；未采信 builder 自述作为唯一依据，未 commit/push/gate/merge。
