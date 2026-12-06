# PF-AUTHOR-01A-AUD 质量门

工作目录：`/tmp/pf-author-01a-aud.JhAa8sBx/delivery`。HEAD `c5bf15897989602c8ae9e890906010ae7659a66d`。`git status --porcelain -uall` 在运行前、运行后都为空。`node_modules` 链接见 `isolation.md`。环境：`unset NO_COLOR FORCE_COLOR`，`FLOW_HOME` 与 `TMPDIR` 指向 `$W`。版本见 `raw/versions.txt`：Node v24.14.1，npm 11.11.0，tsc 7.0.2，git 2.34.0，Darwin arm64。

正式日志在 `raw/quality/`。下面的退出码来自这些日志旁的 `*.exit` 文件。

| 命令 | 退出码 | 文件数 | 通过 / 失败 / 跳过 |
|---|---|---|---|
| `npm run typecheck`（`tsc --noEmit`） | 0 | 不适用 | 无测试 |
| `node --test tests/authoring.test.ts` | 0 | 1 | tests 14 / pass 14 / fail 0 / skipped 0 |
| `node --test tests/task-package-core.test.ts tests/brief.test.ts tests/dispatch.test.ts tests/run.test.ts` | 0 | 4 | tests 127 / pass 127 / fail 0 / skipped 0 |
| `npm run check`（typecheck 之后 `node --test tests/*.test.ts`） | 0 | 71 个 `tests/*.test.ts` | tests 1214 / pass 1214 / fail 0 / skipped 0 / cancelled 0 / todo 0；duration_ms 154873.350417 |
| `npm run docs:check` | 0 | 不适用 | 文档校验通过（启动包 v4.6，工具 0.1.0） |
| `git diff --check 86355cf6047f263029885c90751f7a0d10668735 c5bf15897989602c8ae9e890906010ae7659a66d` | 0 | 空输出 | 无空白错误 |
| `git diff --check`（干净工作树，无参数） | 0 | 空输出 | 无空白错误 |

`npm run check` 的摘要在 `raw/quality/npm-check.log` 末尾。定向测试摘要在 `targeted-authoring.log` 与 `targeted-rest.log`。没有首次失败输出，因为正式运行没有失败。

同一次会话里更早的 `npm run check` 曾退出 1。当时执行器环境同时有 `NO_COLOR` 与 `FORCE_COLOR`，Node 往 stderr 打了警告，测试把该警告当成产品 stderr。那次日志已被本次干净重跑覆盖，不作为产品失败。干净重跑才是本页的质量门证据。
