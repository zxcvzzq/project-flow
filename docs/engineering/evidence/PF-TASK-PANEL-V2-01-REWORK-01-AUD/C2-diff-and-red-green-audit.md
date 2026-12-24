# C2 · 逐行 diff 审查、安全边界不变与独立先红后绿复现

## 1. 逐行 diff 审查（S_REWORK → D_REWORK）

`git diff S_REWORK D_REWORK -- dsh-pf-route-config/src/progress-service.js dsh-pf-route-config/test/progress-service.test.mjs` 已固化在 `logs/C2-source-and-test.diff`（123 行）。

- `dsh-pf-route-config/src/progress-service.js`：`git diff --numstat` = `1 1`，仅第 191 行 `redactAbsolutePaths()` 的 POSIX 正则被替换（`logs/C2-security-and-static.log` unified=0 hunk 原文）。旧正则 `(^|[\s(\uFF08[\{"'`:：=,])((?:\/[A-Za-z0-9._-]+)+)` → 新正则要求 `/` 后至少一个非空白/非定界符字符，并允许后续「空白 + 含 `/` 或紧邻闭合定界符的段」延续；捕获组 1 原样保留为前缀，替换仍为 `$1[path]`。
- `dsh-pf-route-config/test/progress-service.test.mjs`：`numstat = 92 0`；hunk `@@ -883,6 +884,97 @@` 仅新增（`+` 92 行、`-` 0 行，`removed_test_lines=0`）：1 行 `performance` import + 4 个 `V2/F-01` 用例（括号/引号、无引号句中、标题/displayTitle/审核标题/未采纳审计标题/诊断、病理输入 <50ms）。既有 33 个用例零改动，无断言删除或弱化。

## 2. 安全边界不变（静态核验，D 树 `git show` 原文）

| 边界 | D 位置 | 事实 |
|---|---|---|
| 异步 `execFile` | `src/progress-service.js:9,504-516` | `import { execFile } from 'node:child_process'`；`defaultExecRunner` 以 `new Promise` 包裹 `execFile(...)`，非 sync 调用 |
| `shell: false` | `:510` | 保留（未改） |
| `ELECTRON_RUN_AS_NODE=1` | `:534` | 保留 |
| 7 键 env 白名单 | `:533-539` | 固定 3 键 `ELECTRON_RUN_AS_NODE`/`GIT_OPTIONAL_LOCKS`/`GIT_TERMINAL_PROMPT` + 仅透传 `PATH`/`HOME`/`LANG`/`LC_ALL`（7 键，未扩大） |
| 零写盘 | 全文件 grep | `writeFile*/appendFile*/createWriteStream/mkdirSync/renameSync/unlinkSync/rmSync/copyFileSync` 0 命中；`execFileSync/execSync/spawnSync` 0 命中 |
| 零 `ctx.tools` | 全文件 grep | `ctx\.tools` 0 命中 |

因为 source diff 只有这一行，上述边界在 S_REWORK 与 D_REWORK 之间保持同一文本（diff 只有该 hunk）。测试侧 `V2/F-01` 新增 `performance` import 仅用于时长断言，不引入依赖/写盘。

## 3. 独立先红复现（系统 tmpdir）

- 命令：`git archive S_REWORK` 导出到 `mktemp -d /tmp/pf-aud-rw-red.XXXXXX`（实际路径 `/private/tmp/pf-aud-rw-red.Y1u7LW`），只拷入 `git show D_REWORK:dsh-pf-route-config/test/progress-service.test.mjs` 覆盖新测试；旧 `progress-service.js` 未被触碰。
- SHA-256：旧 src `53fb4bea19790b0e4e2e1213e18f6d5aec4aaaf7937045a1c13966204c8a34b8`（等于 S 的 blob 内容）；新 test `0765b1b6e95b04724acd2b3cf1224060b14c6d8e3d9f891e17badf4e69d16169`（等于 D 的 blob 内容）。
- 命令（cwd=temp export）：`node --test dsh-pf-route-config/test/progress-service.test.mjs`。
- **真实 exit 1**；`ℹ tests 37 / ℹ pass 34 / ℹ fail 3 / ℹ cancelled 0 / ℹ skipped 0`。3 个失败均为 `V2/F-01` 新用例，实际输出含 F-01 后缀泄漏：`（[path] NEXT.app/Contents/Resources/app.asar）`、`[path] NEXT.app/Contents/MacOS/DSH NEXT`、`修复 [path] App/src/cli.ts ...`。
- 原始日志：`logs/C2-red-old-impl.log`；绑定/SHA/退出码：`logs/C2-red-green-meta.log`。

## 4. 独立后绿复现（干净 D_REWORK 工作树）

- cwd：`/Applications/My_everything/dsh/project-flow/.worktrees/pf-task-panel-v2-01-rework-01-aud`；运行前 `HEAD=4a769767…`、`tree=42c69988…`、`status --porcelain -uall` 0 行。
- 同命令 `node --test dsh-pf-route-config/test/progress-service.test.mjs`：**真实 exit 0**；`ℹ tests 37 / ℹ pass 37 / ℹ fail 0 / cancelled 0 / skipped 0 / todo 0`。
- 运行后同树 `HEAD/tree` 不变、status 仍 0 行（clean）。原始日志 `logs/C2-green-clean-D.log`；meta 见 `logs/C2-red-green-meta.log`。

## 5. builder 先红后绿原始日志落仓核查（D_REWORK 提交树）

- `C1-red-old-implementation.log`（146 行）：`ℹ tests 37 / pass 34 / fail 3`，尾部 `EXIT_CODE=1`、`__EXIT__=1`；失败即 3 个新 F-01 用例并显示旧实现残留 `（[path] NEXT.app/...`。
- `C1-green-fixed-implementation.log`（49 行）：`ℹ tests 37 / pass 37 / fail 0`，`EXIT_CODE=0`、`__EXIT__=0`。
- 两者均在 D_REWORK 提交树 `docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01/`（见 `logs/C1-binding-and-boundary.log` 的 `name-status`），真实可读。

## 结论

**met**：仅绝对路径脱敏逻辑一行变更、安全边界保留、既有断言零弱化；独立先红 exit 1（34/37）→ 干净 D 后绿 exit 0（37/37）成立，builder 原件落仓。