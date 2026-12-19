# PF-LAYOUT-01 / C4–C5 — 真正临时 Git 工作树与显式失败定位

实现：`src/core/fixed-layout.ts` 的 `locateLayoutWorkspace`（第 3357 行起）、`defaultLayoutGitProbe`（第 3153 行起）、`parseWorktreeRecords`（第 3272 行起）。测试：`tests/fixed-layout.test.ts` 的 C4（第 523–595 行）与 C5（第 597–677 行）。执行者 identity 同 `registry.md`。

## C4 真实夹具与四处探测

夹具只在隔离 TMPDIR 下创建真正的非 bare Git 仓库：路径包含空格与非 ASCII（`main 树 root`、`linked 工作树 root`、`子目录 with spaces`）；`git init -b main` 后暂存并做一次本地提交，再 `git worktree add -b linked-branch` 建 linked worktree，并在 linked 子目录写入未跟踪文件。没有 bare 模拟，没有伪造 `.git` 代替真实提交。

从主树根、主树子目录、linked 根、linked 子目录四个起点各重复探测 3 次，共 12 次；每次同时用真实 `git rev-parse` 的 show-toplevel、absolute-git-dir、git-common-dir 结果及夹具已知根交叉断言：

- checkoutRoot：从主树起点等于主树根，从 linked 起点等于 linked 根；子目录向所属 checkout 收敛。
- workspaceRoot：四点全部为主树根。
- gitDir：主树两点为主树 `.git`，linked 两点为 linked 专属 gitDir；共 2 个不同值，linked 与 common 不相等。
- commonDir：四点全部为主树 `.git`，集合大小 1。
- isLinked：主树两点 false，linked 两点 true；结果冻结且每点重复调用 deepEqual。
- `git rev-parse --is-bare-repository` 为 false；`git worktree list --porcelain` 列主树与 linked 两处。

对 linked 子目录调用时注入 `GIT_DIR`、`GIT_WORK_TREE`、`GIT_COMMON_DIR`、`GIT_INDEX_FILE` 及 `GIT_CONFIG_COUNT/core.bare=true` 毒环境；定位结果仍与夹具一致，说明内部清洗环境并验证主树，不信任调用者伪环境。

## 保留现有 API 与身份算法

C4 同时调用未修改的 `runnerLedgerPaths(mainRoot, isolatedOptions)`、`deriveProjectKey(...)`，实际输出：runner 在仓外隔离 FLOW_HOME 的 `runner-ledger/projects/<cloneKey>`，`inWorktree=false`；其 agentRuns/quota 相对路径分别被新登记 `runner`/`quota` 模板分类和生成往返；64 位 projectKey 生成 `projects/<key>/events.jsonl` 并可分类；不同 project 输入产生不同 key。没有修改或复制既有账本身份算法；生成器、分类器与该模块都没有被 CLI/plugin 接线。

## C5 真实失败

每个失败均抛出 `LayoutLocatorError`，结构化 code、stage、reason、非空 message，不返回部分定位结果：

- 真非仓库 → `NOT_A_REPOSITORY`；真 `git init --bare` → `BARE_REPOSITORY`；`.git` 文件指向不存在 gitdir → `NOT_A_REPOSITORY`。
- PATH 中无 git → `GIT_UNAVAILABLE`；起点不存在 → `START_DIRECTORY_UNAVAILABLE`；起点为文件 → `NOT_A_DIRECTORY`；未传/非字符串起点 → `INVALID_START_DIRECTORY`。

## C5 可控探测替身

以真实只读 Git 为基础，通过注入 `probe` 只替换指定调用/输出，避免依赖真实超时等待：

- ETIMEDOUT/killed/SIGTERM → `GIT_TIMEOUT`；退出 128 → `GIT_PROBE_FAILED` 且 reason 保留 128 或 stderr 文本；空输出或多行输出 → `MALFORMED_GIT_OUTPUT`。
- linked 起点验证主树 `--absolute-git-dir` 被替身报错 → `MAIN_WORKTREE_UNPROVABLE`；主树 `--show-toplevel` 与 linked 身份矛盾 → `IDENTITY_CONTRADICTION`。
- 断言消息包含其 `stage`，并实测常量：单次 Git 探测超时 5,000 ms、输出缓冲 1 MiB（有界只读）。
- 移除注入故障后，对同一健康主树调用恢复返回主树根且 workspaceRoot 正确；无缓存毒化。

## 命令与结果

- `node --test tests/fixed-layout.test.ts` → 退出 0；`logs/targeted-green-04.log` 8/8 pass，C4/C5 均通过。真实夹具仅位于隔离 TMPDIR，测试结束后仅删自建夹具（见 isolation.md）。

