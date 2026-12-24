# C3 · 独立只读探针全边界复跑（含空格绝对路径、标点、相对路径与防 ReDoS）

- 探针脚本：`scripts/c3-independent-probe.mjs`（auditor 自写，未复制 builder 测试）。
- 运行对象：干净 D_REWORK 树 `.worktrees/pf-task-panel-v2-01-rework-01-aud/dsh-pf-route-config/src/progress-service.js` 的真实 `projectProgressForPanel` 与 `createProgressService`（Node v24.14.1）。
- 命令：`node scripts/c3-independent-probe.mjs`；**exit 0**，35 项断言全部 PASS；完整输出 `logs/C3-probe-output.log`。

## 判据逐项实测

| C3 项 | 实测输入 → 输出（均来自 `logs/C3-probe-output.log`） |
|---|---|
| ① F-01 原句 | `（/Applications/DSH NEXT.app/Contents/Resources/app.asar）` → `（[path]）`（严格相等；`NEXT.app` / `app.asar` 0 残留；序列化后同样不含） |
| ② 标点 + 末段含空格 | 半角括号 `(/Applications/DSH NEXT.app/Contents/MacOS/DSH NEXT)` → `([path])`；双引号 → `\"[path]\"`；单引号 `'/Users/alice/My Projects/App V2/index.js'` → `'[path]'`；反引号 `` `/Users/alice/Application Support/DSH NEXT/cfg.json` `` → `` `[path]` ``；全角括号末段空格 → `（[path]）` |
| ③ 无引号句中 | `failed at /Applications/DSH NEXT.app/Contents/Resources/app.asar, retry` → `failed at [path], retry`；`修复 /Users/alice/My App/src/cli.ts 与 src/core/scheduler.ts` → `修复 [path] 与 src/core/scheduler.ts`；`see /Users/alice/My Folder/file.ts and src/core/scheduler.ts` → `see [path] and src/core/scheduler.ts`；另测 `路径 /Users/alice/My Projects/app/src/cli.ts。请检查` → `路径 [path]。请检查`、`entry=/Users/alice/My App/src/cli.ts ok` → `entry=[path] ok` |
| ④ 相对路径零误伤 | `src/core/scheduler.ts`、`dsh-pf-route-config/client.js`、`docs/engineering/tasks/T1.task.json` 原样返回；`see /Users/secret/file.ts and src/core/scheduler.ts` → `see [path] and src/core/scheduler.ts`；`JSON` 中无 `src[path]` |
| ④ Windows 盘符 | `C:\Users\secret\a.ts and src/core/scheduler.ts` → `[path] and src/core/scheduler.ts` |
| ④ 防 ReDoS | 7 个 10,000 字符病理串（纯 `/`、纯空格、`/a`+9998 空格、` /`×5000、`/a`+2000 空格+`x;`+`/a `×2665+`x`、`a `+`/a `×3332+`bb`、`/a`+` a`×4998+`xy`），各 3 次经 `projectProgressForPanel`，最大耗时分别 0.026 / 0.098 / 0.171 / 0.095 / 0.091 / 0.055 / 0.053 ms，全部 < 50 ms |
| 标题/审核标题/诊断 | current.title、displayTitle、reviews.recent.title/displayTitle 同规则脱敏；序列化 view 不含 `DSH NEXT.app`、`/Users/alice` |
| `createProgressService`（系统 tmpdir 夹具） | 注入只读 `_execRunner` 返回含 F-01 原句的合法报告：`res.ok=true/status=200`，投影诊断 = `（[path]）`；args 含 `progress --dir= --review-scope=plan --review-limit=5 --now=… --json`；实际 env keys = `ELECTRON_RUN_AS_NODE,GIT_OPTIONAL_LOCKS,GIT_TERMINAL_PROMPT,HOME,LANG,PATH`（⊆ 7 键白名单，`ELECTRON_RUN_AS_NODE=1`）；runner 抛错含 `My App` 空格路径时，错误消息为 `flow progress could not be executed: runner failed at [path] and src/core/scheduler.ts`（相对路径保留） |

- 夹具目录 `fs.mkdtempSync(path.join(os.tmpdir(),'pf-aud-c3-'))` → `/var/folders/.../T/pf-aud-c3-…`，探针 finally 中 `rmSync` 清理；不写仓库。
- `logs/C3-probe-output.log` 亦含一次 `OBSERVE service env keys` 与 `OBSERVE service args` 原文。

## 残余边界观测（非验收项，如实保留；不阻断 C3 判据）

见 `logs/C3-residual-observations.log`（独立观测脚本 `scripts/c3-residual-observations.mjs`）：

- 无引号路径**末段**含空格且后面是逗号/句点/文本结尾：`failed at .../DSH NEXT, retry` → `failed at [path] NEXT, retry`；`修复 /Users/alice/My App` → `修复 [path] App`（续接启发式仅认可 `/` 或闭合定界符，普通英文词在空格处截止）。
- 绝对路径后紧跟含 `/` 的正文词会被并入：`see /Users/alice/My Folder/file.ts and/or src/core/scheduler.ts` → `see [path]`（无连接词的紧邻相对路径同理会并入）。
- Windows 盘符路径含空格段仍为旧行为的部分脱敏：`C:\Users\alice\My Folder\app.ts` → `[path] Folder\app.ts`（S_REWORK 同口径，非本轮回归）。
- URL `https://example.com/a/b` → `https:[path]`。
- ASCII `!`/`?` 尾部会并入路径（如 `.../file.ts!` → `[path]`）。

以上均不改变任务书 ①–④ 枚举输入的通过结果；属「含空格路径延续」启发式的边界取舍（builder 回执「需要人工复核」第 1 条已提示）。列入 Findings P2 与「需要人工复核」供 lead 决定。

## 结论

**met**：任务书 C3 ①②③④ 全部独立实测通过；`projectProgressForPanel` 与 `createProgressService` 均验证；病理串最大 < 0.2 ms（< 50 ms）。