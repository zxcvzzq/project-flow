# 审计 C2 · 原 C1 的真实行为、CLI 契约与无副作用边界

## 源码边界（D）

- 注册：`src/cli.ts:3` 增 `import { runLoop } from './commands/cli-loop.ts'`；`src/cli.ts:349-354` 增 help 行/三条 usage/五类 kind/dispatch id；`src/cli.ts:3652-3653` 为 `case 'loop': return runLoop(rest)`。`git diff S D -- src/cli.ts` 仅这些新增，既有命令分支无改。
- 新命令 `src/commands/cli-loop.ts:18-42` 公开全部用法/合同；`:44-79` 手写 `--flag=value` 解析与缺失/未知/重复 flag 校验；`:85-94` 统一 exit2 错误（JSON 或两行文本，不打印 stack）；`:116-141` init；`:144-181` record；`:183-198` status；`:200-220` 分派与 catch。只 import `node:fs` 的 `appendFileSync/readFileSync/writeFileSync` 和本地 `core/cli-loop.ts`。
- 纯 core `src/core/cli-loop.ts` 无 import、无环境读取、无子进程/worker/网络/模型/时钟/随机调用；命令模块也无 `child_process|spawn|exec|fetch|http|net|worker` 代码，除状态注释/usage 字符串。`runLoop` 的可达调用图仅 core 的校验/重放与 fs 读写，未调用 run.ts、managed-job、job-supervisor、预算、run-evidence、run-continue、admission 等。`src/cli.ts` 在 S 已有其它命令的 static imports；loop 分支不调用它们，本改动未改其行为。
- `status` 仅 `readFileSync`+replay；`record` 只对显式 journal `appendFileSync`；`init` 只 `writeFileSync(flag:'wx')` 显式 journal；没有其它输出路径/替身。

## 实际命令（D 工作树 CLI；cwd 为 /private/tmp 场景目录）

- 原始详细日志：`cli-scenarios.log`（S1–S11，1463 个断言，failures=0；脚本 `verify-cli-loop.mjs` 可复跑）。
- `node <D>/src/cli.ts help` → exit0；stdout 含 `loop Explicit offline event journal`、三条 `flow loop ... --journal=<file>`、五类 kind、`<loopId>:review:1` 与 `<loopId>:rework:1`（S1）。`loop --help` 与 `loop help` → exit0 同一 usage；裸 `loop` → exit2、stderr 首行 `Usage: flow loop init ...`、目录仍空；`loop nope --json` → exit2 `invalid_arguments` 单行 JSON。
- 新临时目录先为空，`loop init --journal=loop.jsonl --loop-id=aud-loop --task-id=aud-task --builder=builder-label --reviewer=reviewer-label --json` → exit0；只创建 `loop.jsonl`（130 B、单 header 行+尾换行、sha256 `6b076a2d…677f`）；JSON `schemaVersion:1/ok:true/state:awaiting_delivery/reason.code:awaiting_delivery/reason.missingFields:[五类]/eventCount:0/dispatches:[]`，`loop.identity=caller-supplied-labels-not-authenticated`，非身份认证（S2）。两次 `status --json` 与 init 快照深等，sha256 仍 `6b076a2d…677f`、目录仍仅该 journal；文本 status 亦 exit0 回显状态（S2）。
- `record` 只读一个 `--event=<file>` 并仅追加该显式事件（见 C2/C4 证据与 S3/S8）；事件文件由审计在各自临时目录写入，不是 builder 预置成品状态。

## 拒绝输入（实际 exit/stdout/stderr/无写）

- S9：missing reviewer、unknown `--bogus=1`、空 loop-id、相同 builder/reviewer 等 -> 所有 `--json` 调用 exit2、stdout 恰单行 `{schemaVersion:1,ok:false,error:{code,message}}`、stderr 空、无堆栈；失败前后目录为空或 journal bytes 相同、未创建同名替身。缺失必填/未知 flag 等为 `invalid_arguments`；不存在父目录的 init -> `journal_write_failed` 且父目录未创建。人类模式缺 reviewer -> exit2、stderr `loop: ...`/`Code: invalid_arguments`、无堆栈、无文件（S9）。
- 缺失 journal 的 status -> exit2 `journal_missing` 且不创建文件；缺失 event 文件 -> `event_unreadable`；坏事件 JSON -> `invalid_json`；坏 schema/空 eventId/sourceRef、未知 kind/field、非整数/缺失 exitCode、缺 receiptRef、机械 outcome/reason 非法、reviewer/opinion 非法、缺 confirmationRef、非法/无时区 observedAt、bad note 等 -> 对应 `invalid_event|reviewer_mismatch`；每次 exit2、stderr 空、无堆栈、journal bytes 与目录列表不变（S9、`cli-scenarios.log` 中每个 CASE 的 exit/stdout/stderr）。init 对已存在文件 -> exit2 `journal_exists`，原字节不变（S9/S10）。
- 非法 journal（空、缺尾换行、坏 JSON、空行、重复 eventId、重复 kind、乱序、坏 header）在 status/record 均 exit2 `invalid_journal`，bytes 与目录不变；append 权限失败（uid=501，chmod 444 journal 后 record）exit2 `journal_write_failed`，原字节不变（S10）。失败输入没有 0 退出冒充语义通过。

## 边界与限制

- 审计只从静态可达图和实际临时目录副作用验证：新模块只 import fs/core，无网络/spawn/时钟 API；实际 init/record/status 操作未创建显式 journal 之外的文件或目录（S2/S3/S8/S9，raw log 记录 listing 比较）。未做 packet capture/syscall tracing，因此“无任何隐藏系统副作用”不是系统级绝对证明；这是范围外验证限制。

结论：met（原 C1）。