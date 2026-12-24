# C2 · 含空格绝对路径全边界与相对路径/正文零误伤证据

- Task: `PF-TASK-PANEL-V2-01-REWORK-01`
- 新增测试位于 `dsh-pf-route-config/test/progress-service.test.mjs` 的 4 个 `V2/F-01` 用例（仅追加，未删减或弱化任何既有断言）。

## 覆盖矩阵

| 判据要求 | 新测试断言 | 结果 |
|---|---|---|
| ① 全角括号含空格末段：`（/Applications/DSH NEXT.app/Contents/Resources/app.asar）` | 完整输出 `（[path]）`，不含 `NEXT.app` / `app.asar` | PASS |
| ① 半角括号末段含空格：`(/Applications/DSH NEXT.app/Contents/MacOS/DSH NEXT)` | `([path])` | PASS |
| ① 双引号：`"/Applications/DSH NEXT.app/Contents/MacOS/DSH NEXT"` | `"[path]"` | PASS |
| ① 单引号：`'/Users/alice/My Projects/App V2/index.js'` | `'[path]'` | PASS |
| ① 反引号：`` `/Users/alice/Application Support/DSH NEXT/cfg.json` `` | `` `[path]` `` | PASS |
| ② 无引号句中逗号：`failed at /Applications/DSH NEXT.app/Contents/Resources/app.asar, retry` | `failed at [path], retry` | PASS |
| ② 中文标点：`路径 /Users/alice/My Projects/app/src/cli.ts。请检查` | `路径 [path]。请检查` | PASS |
| ② 中文正文+后续相对路径：`修复 /Users/alice/My App/src/cli.ts 与 src/core/scheduler.ts` | `修复 [path] 与 src/core/scheduler.ts` | PASS |
| ② 英文正文+后续相对路径：`see /Users/alice/My Folder/file.ts and src/core/scheduler.ts` | `see [path] and src/core/scheduler.ts` | PASS |
| ② 防贪婪：`see /Users/secret/file.ts and src/core/scheduler.ts` | `see [path] and src/core/scheduler.ts` | PASS |
| ② 既有截断形状：绝对路径 + 40 个 `x` 尾随 | `failed at [path] xxxx…` 保留尾随正文（另有既有 688 行 400 个 `x` 测试持续通过） | PASS |
| ③ Windows 盘符：`C:\Users\secret\a.ts and src/core/scheduler.ts` | `[path] and src/core/scheduler.ts` | PASS |
| ③ 相对路径：`src/core/scheduler.ts`、`dsh-pf-route-config/client.js`、`docs/engineering/tasks/T1.task.json` | 原样保留，绝无 `src[path]` | PASS |
| ④ 标题/显示标题/审核标题/未采纳审计标题/诊断消息 | `title` / `displayTitle` / `reviews.recent[]` / `reviews.unadoptedAuditReceipts[]` / `diagnostics[].message` 字段全部断言为 `[path]` 且保留外层标点；整份序列化视图不含 `DSH NEXT.app` / `/Users/alice` / `My Projects` / `app.asar` | PASS |
| ④ 病理输入：`'see /a' + ' '.repeat(4000) + … '/a '.repeat(4000) + … '/'.repeat(4000)` | `projectProgressForPanel` 单次耗时断言 `< 50ms`（实测该用例 0.35ms）且输出以 `see [path]` 开头、不含 `/a` | PASS |

## 命令与退出码

- Command: `node --test --test-name-pattern='V2/F-01' dsh-pf-route-config/test/progress-service.test.mjs`
- Exit code: **0**
- 汇总：`ℹ tests 4` / `ℹ pass 4` / `ℹ fail 0` / `ℹ cancelled 0` / `ℹ skipped 0` / `duration_ms 71.726125`
- Raw log: `docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01/C2-f01-focused-tests.log`（696 字节 / 15 行）。
- 全文件同跑（含既有 33 项）: `C1-green-fixed-implementation.log`（37/37 pass，exit 0）；既有 `stderr` 截断（`createProgressService: CLI non-zero exit … truncated`）与既有 Windows/相对路径测试均在其中通过，未改动既有断言。

## C2 结论

PASS：①–④ 全部由新增 `V2/F-01` 用例断言并通过，既有回归无删减弱化。