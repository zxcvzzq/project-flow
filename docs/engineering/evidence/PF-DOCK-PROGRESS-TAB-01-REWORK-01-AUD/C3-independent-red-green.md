# C3 — 独立先红后绿复现与 builder 原始日志落仓核验

## 独立构造的先红夹具

首次实验的临时目录已不在（测试 after 钩子/清理后不可用），故在本审计中重新从 git 对象构造并重跑，不沿用旧日志。新临时目录：`/tmp/pf-dock-rework-aud.69vMsv`（见 `raw/C3-tempdir.txt`）。

构造步骤（只读对象导出到系统临时目录，不写 D worktree）：
1. `TMP=$(mktemp -d /tmp/pf-dock-rework-aud.XXXXXX)`；`git archive S_REWORK | tar -x -C "$TMP"`。
2. `git show D_REWORK:dsh-pf-route-config/test/progress-service.test.mjs > "$TMP/dsh-pf-route-config/test/progress-service.test.mjs"`。
3. 以 `diff -rq` 对比 S 的归档树与夹具树：唯一差异是 `dsh-pf-route-config/test/progress-service.test.mjs`（`TREES_DIFF_EXIT=1`，见 `raw/C3-provenance-verify.txt`）。

哈希（`raw/C3-provenance-verify.txt`）：
- S 与夹具的 `progress-service.js` 同为 `96313ace36ddff4efd82e8efcc7c32ab92364b47bf0de9044bcf744c23babd1f`（旧实现）。
- S 的测试为 `57cf3f2e08f7ed751b8ed647beded08843501925b57fb96ee19c57fc136b18cf`；D 的测试与夹具测试同为 `a87a8eed103ec938765e3b7b13c8ab3a1964dcc927b3322059c809678f604e33`。
- 运行前父进程 `ELECTRON_RUN_AS_NODE=<unset>`。

## 先红（直接运行在 S 源码 + D 测试）

命令：`( cd /tmp/pf-dock-rework-aud.69vMsv && node --test dsh-pf-route-config/test/progress-service.test.mjs )`。
结果：**exit 1**；`tests 27 / pass 24 / fail 3 / cancelled 0 / skipped 0 / todo 0`（`raw/C3-red-S-plus-D-tests.exit`、`raw/C3-red-S-plus-D-tests.log`）。

三条失败测试：
- `createProgressService: default execFile args, timeout, maxBuffer and explicit env are exact` — env 断言 `undefined !== '1'`。
- `createProgressService: runner receives ELECTRON_RUN_AS_NODE=1 and a closed child-only env` — 捕获的 `opts.env.ELECTRON_RUN_AS_NODE` 为 `undefined`。
- `createProgressService: real default execFile runner enables Electron Node mode and leaks no host sentinel` — 模拟 Electron 门控因子进程 stdout 非 JSON，真实默认 runner 返回 502 `PROGRESS_INVALID_OUTPUT`。

这证明 D 的回归测试在旧实现上确实失败并抓到了缺失的 `ELECTRON_RUN_AS_NODE=1`，而非仅靠 builder 自述。

## 后绿（直接运行在干净 D_REWORK 工作树）

命令：`cd "$WT" && node --test dsh-pf-route-config/test/progress-service.test.mjs`（$WT = 绑定工作树，HEAD=D_REWORK）。
结果：**exit 0**；`tests 27 / pass 27 / fail 0 / cancelled 0 / skipped 0 / todo 0`（`raw/C3-green-D-tests.exit`、`raw/C3-green-D-tests.log`）。运行后 `git status --porcelain` 0 行。

## builder 原始日志真实落仓于 D 提交树

用 `git ls-tree -r --name-only D_REWORK docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01` 与 `git show D_REWORK:<path>` 读取提交对象（不是 `/tmp` 引用）：
- 该目录在 D_REWORK 树内共 **43** 个文件。
- `C1-red-initial.exit` = `1`；`C1-green-after-fix.exit` = `0`。
- `C1-red-initial.log`：`ℹ tests 27 / pass 24 / fail 3 / cancelled 0 / skipped 0 / todo 0`。
- `C1-green-after-fix.log`：`ℹ tests 27 / pass 27 / fail 0 / cancelled 0 / skipped 0 / todo 0`。
（核对输出见 `raw/C3-provenance-verify.txt`；整个 D 提交还用 C6 的范围与 clean 核验确认祖先/工作树未变。）

## 结论

同命令在 S+D测试夹具上**先红（exit 1）**、在 D_REWORK 上**后绿（exit 0）**，且 builder 的原始红绿日志实际存在于 D 提交树中。**C3 met。**
