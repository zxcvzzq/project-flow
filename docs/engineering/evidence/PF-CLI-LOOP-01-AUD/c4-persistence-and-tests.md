# 审计 C5 · 原 C4–C5 的持久化、幂等、重启与实际测试

## 源码核验（D）

- `src/commands/cli-loop.ts:116-141` init 只用 `writeFileSync(..., {flag:'wx'})`，EEXIST -> `journal_exists`；`:144-181` record 先读一个显式 event JSON、校验/整 journal 重放得到 plan，仅 `action:'recorded'` 才 `appendFileSync`，同 eventId 同内容不写；`:183-198` status 仅 read+replay；`:85-94` 错误 exit2，无 stack（JSON 或两行文本）。
- `src/core/cli-loop.ts:518-565` 对 journal 严格 JSONL：必须非空、尾换行、无空行、init 行合法、每个 event 合法、eventId/kind 不重复且可重放，否则 `invalid_journal`；不修复/截断/重写。`:567-590` `planLoopRecord` 先 `validateEvent`，同 id 已存在则 canonical JSON 相等才 idempotent（`addedDispatch:null,line:null`），不等 `event_conflict`；`:379-385` 排序键 canonicalization；`:432-440` 确定性 dispatch id，`:442-503` 从 journal 重放状态/dispatches，`:493-500` 对已记录证据/各状态约束。

## 独立字节级实跑（S2/S3/S5/S8/S9/S10；原始命令/exit/SHA 见 `cli-scenarios.log`，脚本 `verify-cli-loop.mjs`）

- **append-only**：S8 init(130B) -> delivery(299B) -> mechanical pass(432B) -> exit -> review；每一步当前字节都以前一阶段完整 bytes 为前缀、长度严格增加、恰多 1 个尾换行 JSON 行（`journalGuard`/`subarray` 断言）；init 后只有 `loop.jsonl`，record 仅追加显式 event 的标准化行；event 文件由审计在现场写入 /private/tmp 的唯一目录，未预置成品状态。
- **幂等/重启**：S8 独立 Node 进程 `loop record` 同 id+同内容（含键顺序不同）-> exit0、`action:'idempotent'`、`addedDispatch:null`、eventCount 不变、dispatches 不变、当前 bytes 与 sha256 `49926850…aa06081` 相同；两次 status 后仍相同。相同 eventId 不同 receiptRef -> exit2 `event_conflict`，bytes 不变。有效 mechanical pass -> `loop-idem:review:1` 只一次，重放同事件 -> idempotent、addedDispatch:null、sha256 `d26fc8f5…e9e62` 与 bytes 不变；其后非触发 process_exit 不增 dispatch；changes_requested -> 第二次且仅第二次 dispatch `loop-idem:rework:1`；review 重放仍 idempotent、dispatches 2、bytes 不变；最终 status 仍 state=returned_for_revision、dispatches=2、sha256 `82b42644…ec88ad8`，lines=5。S3/S5 的终态/多次 status 也不增发 dispatch。
- **只读 status / 坏输入**：S2 两次 status 后 sha256 `6b076a2d…99677f` 不变且目录不变；S3/S5/S8 同。S10：8 种坏 journal（空、缺尾换行、坏 JSON、空行、重复 eventId、重复 kind、乱序、坏 header）在 status 和 record 下均 exit2 `invalid_journal`，bytes/目录不变，无 replay 修复、无替身；init 在已有 journal 上 exit2 `journal_exists` 原字节不变（S9）。S10 实操 chmod 444 的 journal 上 record 有效 mechanical 事件 -> exit2 `journal_write_failed`（EACCES, uid=501），bytes/目录不变，无 stack。
- **终态/冲突/乱序**：S4/S5/S7 的所有终态新事件、重复 kind、乱序、reviewer_mismatch、非法 opinion 均 exit2 且 sha256/字节/目录未变（重要值如 S3 accepted sha256 `a184e402…fbfbde2`、S5 terminal `c368f9b3…62be0`，详见 raw log）。S2 init 的 status/read/JSON 快照与 init JSON 深等。

## 测试与检查（实际实跑；均在 D worktree，cwd=`/Applications/My_everything/dsh/project-flow/.worktrees/pf-cli-loop-01`，node v24.14.1/npm 11.11.0）

- **定向** `node --test tests/cli-loop.test.ts`：exit **0**；tests **21** / suites 0 / pass **21** / fail **0** / cancelled 0 / skipped 0 / todo 0 / duration_ms **75255.520459**；start_utc 2026-12-23T06:40:18Z，end_utc 06:41:34Z（`tests-cli-loop.log`，21 个用例全列出）。原 D 文件声明 21 个 `test(`，实际 ≥18。
- **typecheck** `npm run typecheck`：exit **0**、`tsc --noEmit` 无诊断（`typecheck.log`，06:42:10–06:42:11Z）。**docs:check** `npm run docs:check`：exit **0**、`文档校验通过（启动包 v4.6，工具 0.1.0）。`（`docs-check.log`，06:42:11Z）。
- **full check（OP-008，三次尝试的完整正反对照）**：
  - attempt1 06:42:32Z–06:51:44Z，exit **0**，tests **2431** / pass **2431** / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms **550009.172791**，cwd=D；原日志 `full-check-attempt1-overlapped.log`。但 06:51:54Z 的后检扫描见另一条 `npm run check` 链（pid 54011 等）从 06:45:08Z 并发（B4 R2 T3），故按 OP-008 不能算独占；采样见 `full-check-attempt1-processes.log`。
  - attempt2 07:06:42Z–07:16:01Z（在 17081 刚退出后的启动前扫描为空），exit **1**，tests **2431** / pass **2430** / fail **1** / cancelled 0 / skipped 0 / todo 0 / duration_ms **557906.908083**；唯一失败是既有（不在 D diff）`tests/run-evidence-runner.test.ts:777` timeout test（line 786: elapsed 断言 <2800ms 实际 3064ms）。尝试期采样与后检见另一条 R2 ops 交付自检链（pid 26123→26315 等）从 07:11:28Z 并发；lead 确认是调度重叠并要求不按代码缺陷计。本审保留该失败 counterexample 和原始日志（`full-check-attempt2-overlapped-failed.log`、`full-check-attempt2-output.log`、`full-check-attempt2-processes.log`），不将重叠尝试用作独占验收依据。
  - attempt3：等 B4 R2 整轮与 ops 链退出后、07:19:53Z pre-scan 无匹配；cwd=D，node v24.14.1/npm 11.11.0；`npm run check` 07:19:53Z–07:26:43Z → exit **0**，tests **2431** / suites 0 / pass **2431** / fail **0** / cancelled **0** / skipped **0** / todo **0** / duration_ms **409028.319708**。`full-check-processes.log` 的 28 个采样（07:19:53Z–07:26:40Z，15s 间隔）全程只有一条链：pid 50031 `npm run check`(ppid 50022) → pid 50116 `npm test` → pid 50146 `node --test tests/adjudicate.test.ts …`；唯一 (pid,ppid,args) 对恰 3 个，post-scan 空，未再出现竞争链。`full-check.log`、`full-check-output.log` 与 `full-check-processes.log` 为本审 adopted 的独占证据；失败重叠日志一并保留。

## 红→绿与 builder 自报交叉核对（只读原 D 证据）

- `red-before-green.log`（sha256 `c08f4f7a…3a8132`，605 行，builder 在实现前保留的历史日志）：command=`node --test tests/cli-loop.test.ts`，cwd=D；summary `tests 21 / pass 0 / fail 21 / cancelled 0 / skipped 0 / todo 0 / duration_ms 4375.510291`，末行 `EXIT_CODE:1`。错误分布在 17 个直接 `Unknown command: loop` / `usage` 与 4 个因此不满足 loop help/usage/错误码断言的内容（日志 line 335-407 等），与当时 cli 尚无 loop 分支一致。
- `green-after-implementation.log`（sha256 `2b7df28a…055cad`）：同 command/cwd，exit **0**、tests 21 / pass 21 / fail 0 / duration_ms 31123.048583。本审独立定向实跑同样 21 pass、0 fail、exit0（duration 75255.520459，机器负载不同，不能要求相同耗时）。
- builder receipt C5 自报 21/21、typecheck/docs:check/full check 与日志相符；D 的 `tests/cli-loop.test.ts` 确有 21 个 `test(`，覆盖 full path/closed/accepted no-invent、rework/blocked、process_exit 独立/null、五类证据、observedAt、乱序/重复、幂等/冲突、重启、status 只读、坏 journal、init 不覆盖、invalid args、help、append-only、reviewer label。历史红日志无法在本审重放当时未提交状态，记录为只读历史证据；测试行号在 red log 与最终文件有版本偏移（builder 自决第78行承认实现期改过 2 处夹具），不改变红绿结论。

结论：met（原 C4–C5）；独占 attempt3 full check exit0（2431/2431），两次重叠尝试（一次 exit0、一次 exit1）已保留并依 OP-008 排除。