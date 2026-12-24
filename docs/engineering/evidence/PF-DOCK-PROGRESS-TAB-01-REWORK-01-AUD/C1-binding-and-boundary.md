# C1 — 派审对象绑定、血缘链与受保护文件零改动（独立只读核验）

- 任务：`PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD`；角色：独立只读 auditor，未参与返修实现、未改任何被审文件。
- 绑定来源：lead 派工补充给出的字面绑定（见下）。本会话环境未导出 `PF_REWORK_*` 变量（`env | grep -E '^PF_REWORK_'` 输出为空），因此按补充声明直接使用字面量，并与 git 对象逐项对照；全部可核对，不存在缺失绑定。
- 被审 D_REWORK：`ca2aaa34b2ac8589c7527dc52d3a5ce825363017`；已绑定 tree：`6ccf1298d62b417af0ac5b2dcf965396901fc4a0`。
- 绑定 S_REWORK：`b82064285cbe692f8e46b635f4a7bf4a5e12240c`。
- 绑定工作树：`/Applications/My_everything/dsh/project-flow/.worktrees/pf-dock-progress-tab-01-rework-01`（分支 `pf-dock-progress-tab-01-rework-01`）。
- 审计 setup/base：`9e3c6346245bec38f0c134473cbb74cd91a10a4a`（main HEAD）。

## 独立实跑结果

| 检查项 | 实跑命令（只读） | 结果 |
|---|---|---|
| main HEAD 与 base | `git rev-parse HEAD` / `git rev-parse HEAD^{tree}` | `9e3c6346245bec38f0c134473cbb74cd91a10a4a` / `1533d056996030c38a9b3ee998e37dff10140263`；分支 `main` |
| 工作树 HEAD | `git -C "$WT" rev-parse HEAD`、`git -C "$WT" rev-parse HEAD^{tree}` | `ca2aaa34b2ac8589c7527dc52d3a5ce825363017`、`6ccf1298d62b417af0ac5b2dcf965396901fc4a0`；与 D_REWORK、D_TREE 完全一致 |
| D 的父提交 | `git -C "$WT" rev-parse ca2aaa34b2ac8589c7527dc52d3a5ce825363017^`、`git rev-list --count S..D` | `b82064285cbe692f8e46b635f4a7bf4a5e12240c`，S..D 计数 1 |
| 祖先关系 | `git -C "$WT" merge-base --is-ancestor S D` | exit 0；S 是 D 的祖先 |
| D 尚未合入 main | `git merge-base --is-ancestor D main`、`git branch -a --contains D` | exit 1（不是 main 祖先）；包含 D 的分支只有 `pf-dock-progress-tab-01-rework-01` |
| 工作树 clean | `git -C "$WT" status --porcelain=v1` | 前后均为 0 行；C3/C4/C5 复跑后 HEAD 仍为 D、tree 仍为绑定值、状态仍 0 行 |
| 受保护文件零改动 | `git -C "$WT" diff --stat S D -- dsh-pf-route-config/client.js dsh-pf-route-config/index.js dsh-pf-route-config/src/service.js dsh-pf-route-config/src/routing.js dsh-pf-route-config/package.json dsh-pf-route-config/cordis.patch.yml dsh-pf-route-config/test/bundle.test.mjs dsh-pf-route-config/test/routing.test.mjs dsh-pf-route-config/test/service.test.mjs dsh-pf-route-config/test/host-progress-endpoint.test.mjs src/ tests/ package.json` | stdout 0 字节，exit 0 |

## 结论

D_REWORK 的 HEAD、tree、parent 与 lead 绑定值一致；S 是 D 的祖先；D 只在返修工作树分支上、不在 main；工作树起始 clean，审计期间每次测试与探针后复核仍 clean；受保护路径 diff 为空。**C1 met。**
