# C2 · 夹具修复最小性与零语义断言弱化逐行审查

## 改动逐行读（S_REWORK → D_REWORK）

- 唯一代码文件改动：`tests/eval-matrix.test.ts`，`git diff --numstat` = **25 insertions / 7 deletions**。
- 完整 diff 原件：`logs/C2-diff-and-assertions.log`（git diff S D -- tests/eval-matrix.test.ts，全文）；统计与断言核查：`logs/C2-assertion-and-source-audit.log`。

### 改动内容（D 行号）

1. `FAKE_EXECUTOR_SOURCE`（`tests/eval-matrix.test.ts:69-124`）仅在模块顶层预先定义 `markerDir`/`id`/`markerPath`/`startedAt` 与 `writeMarkerAtomic`（`:73-81`：同目录 `.tmp` 同步写 + `renameSync` 覆盖，`renameSync` 原子替换）。
2. `:82-90`：仅当 `process.env.FAKE_EAGER_MARKER === '1'` 时，在 stdin 监听前原子写一个完整可解析 JSON 的初始 marker（`stdinBytes:0`、空输入 sha256、`stdinDump:null`，其余字段完整）。这是为消除“Node v24 冷启动 + stdin end 后才同步写盘”与 120ms 超时的竞态所需的 marker 写同步点，不是空改动。
3. `:93-105`：stdin `end` 后仍按原逻辑 `Buffer.concat`、写 stdin dump、组装完整 marker，并用同一 `writeMarkerAtomic` 更新同一 `markerPath`；`:118-120` 仍在请求循环后更新 `endedAt` 并写 marker/摘要。`stdinBytes`/`stdinSha256`/`stdinDump`/`envHasLeak`/`statuses` 等字段与 stdout 摘要协议均保留。
4. `:720`：timeout 测试唯一参数改动：`timeoutMs: 120 → 5000`，`FAKE_SLEEP_MS: 5000 → 60000`，并仅此处设置 `FAKE_EAGER_MARKER: '1'`（全文件该 env 仅两处出现：`:82` 门控与 `:720` 设置）。其余测试不设该 env，仍只走 stdin end 写一个 marker（`readMarkers` 只匹配 `marker-*.json`，`.tmp` 不匹配，见 `:321-326`）。

### 语义断言逐条保留（未被弱化）

- `assert` 行数：S **203** = D **203**；`git diff -U0 S D -- tests/eval-matrix.test.ts` 中含 `assert.` 的新增/删除行数为 **0**（`logs/C2-assertion-and-source-audit.log`）。
- timeout 测试（D `:713` 起）：`:721` `timeoutRun.result.globalStop === null`；`:722` `readMarkers(timeoutRun.markerDir).length === 8`；`:724` `arm.status === 'executor_timeout'`；`:725` `arm.executor?.timedOut === true`；`:726` `EXECUTOR_TIMEOUT`；`:727` `arm.budget?.armSettledU === 0`——逐字未改（diff 中无这些断言行）。
- `exitRun` 全部断言原样：`:729-740` 的 `globalStop === null`、8 个 marker、`executor_failed`、`exitCode === 3`、`EXECUTOR_EXIT_NONZERO`、`runEvidence` 的 `verified/failure/verifyExitCode 0`、`:740` 的 ledger `spent === 8*OK_CHARGE`。
- 仍真实 spawn 8 个 arm 并由 harness 的 5000ms 定时器 SIGKILL → `executor_timeout`；不是跳过/改为成功/只靠重跑。

### 其他用例不受影响

- 其他 marker/stdin 断言（如 `:561-568` 的 `stdinSha256/stdinBytes/stdinDump/envHasLeak/HOME/DSH_HOME`、`:576-577` 的 `startedAt`/`endedAt` 与 mtime 顺序）仍保留；仅 timeout 测试设置 eager env，其他测试行为不变（默认分支不写初始 marker）。
- 修改未引入任何 stdout/stderr 输出（初始 marker 只写文件），不改变行协议/文件名/字段名。

### 写集/产品零改动

- `git diff --name-only 9594fc4d309aee813862b298e656c163a2f81bc0 D_REWORK -- src tests/progress.test.ts` → **0 行**；`git diff S D -- src tests/progress.test.ts` → **0 行**（独立命令输出见 `C2-assertion-and-source-audit.log`）。
- 除 `tests/eval-matrix.test.ts` 外无其它测试文件改动（0 行）。

## 结论

C2 **met**：修复仅限 timeout 夹具与其 marker 写同步；原语义断言 203/203 逐字保留且未弱化，其他测试 marker/stdout 契约未动；`src/**` 与 `tests/progress.test.ts` 零 diff。eager marker 初始占位字段是 REWORK C2 明确允许的同步方案，且仅 timeout 测试启用。

## 证据

- `logs/C2-diff-and-assertions.log`（完整 diff + oldD→D src/progress 零 diff）
- `logs/C2-assertion-and-source-audit.log`（numstat、assert 203=203、±assert 行 0、eager env 出现点、关键断言行与最终文件行号）
- `logs/C6-scope-and-diff.log`
