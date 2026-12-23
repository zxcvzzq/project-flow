# 审计 C4 · 原 C3 有界状态机与一次收件→独审→退修闭环

## 源码转移表（D `src/core/cli-loop.ts:432-503`）

| 当前态 | 显式事件 | 下一态 | 证据/限制（独立实跑） |
|---|---|---|---|
| 任意（非终态） | process_exit（一次） | 不变 | 只 facts；S3/S5/S6 在 awaiting_delivery、awaiting_mechanical、awaiting_review、awaiting_requester_receipt 记录后阶段均不变，不增 dispatch |
| awaiting_delivery | delivery_received | awaiting_mechanical | 仅此阶段接受；乱序前送其他 kind -> out_of_order（S7） |
| awaiting_mechanical | mechanical_check(pass) | awaiting_review | 恰加 `loopId:review:1`；pass 后同 kind 重复 -> duplicate_kind（S3/S7） |
| awaiting_mechanical | mechanical_check(fail) | blocked（终态） | 不发 review；dispatches=[]、reason.code=mechanical_check_failed（S4） |
| awaiting_review | review_opinion(accepted) | awaiting_requester_receipt | 不 closed；reason.code 缺 process_exit 时为 missing_process_exit；无 addedDispatch（S3） |
| awaiting_review | review_opinion(changes_requested) | returned_for_revision（终态） | 恰加 `loopId:rework:1`；仅此一次（S5） |
| awaiting_requester_receipt | requester_receipt 且 process_exit 已 present | closed（终态） | 否则 `missing_process_exit` exit2 不写；允许先补 exit 再 requester（S3/S6/S11） |

终态集合为 `blocked|returned_for_revision|closed`；`applyRecordedEvent` 先拒绝终态的新事件（terminal_state），再拒重复 kind、乱序与非法 review；同 eventId 同内容由 `planLoopRecord` 先判 idempotent（不写、不新增 dispatch）。`computeReason` 输出稳定 `reason.code` 与固定顺序 `missingFields`；dispatch id 在 `dispatchFor` 由 loopId 确定性生成。所有状态由 journal replay，status 只展示已有 dispatch。

## 独立实跑（原始命令/cwd/exit/stdout/stderr/bytes 见 `cli-scenarios.log`）

- **完整 accepted 路径（S3；逐次独立 OS 进程）**：init(`loop-accepted`) → awaiting_delivery／五槽缺失；delivery(e-delivery) → awaiting_mechanical、missingFields `[process_exit,mechanical_check,review_opinion,requester_receipt]`、dispatches=0；mechanical pass(e-mech-pass) → awaiting_review、恰一 dispatch `{dispatchId:'loop-accepted:review:1',kind:'review',triggerEventId:'e-mech-pass'}`；review accepted(e-review-accepted) → awaiting_requester_receipt、reason.code=`missing_process_exit`、missingFields `[process_exit,requester_receipt]`、dispatches 仍 1。命令 `loop record --journal=loop.jsonl --event=e-requester-too-early.json --json` → exit2、error.code=`missing_process_exit`、stderr 空、无 stack，journal sha256/字节与目录不变；status 仍 awaiting_requester_receipt、missingFields 两项、requester absent。随后 `process_exit exitCode:null` → 阶段仍 awaiting_requester_receipt、reason.code 改 awaiting_requester_receipt、missingFields `[requester_receipt]`、exit slot present true/value null；再显式 `requester_receipt` → closed、reason closed、missingFields []、eventCount5、五 eventId 互异、一 dispatch。终态新增 fresh delivery → exit2 `terminal_state` 字节/目录不变；对已记录 accepted 事件原内容重放 → exit0 `action:idempotent`、addedDispatch null、字节不变（合乎 C4 幂等例外）。
- **终态拒绝（S4/S5）**：mechanical fail → blocked，reason `mechanical_check_failed`、dispatches=[]；其后新 review/exit/delivery 均 exit2 `terminal_state` 且 bytes 不变。changes_requested → returned_for_revision，dispatches 精确 `[loop-rework:review:1, loop-rework:rework:1]`、reason `changes_requested`；终态新 review/requester/process_exit 均 exit2 `terminal_state`，三次 status 后 bytes sha256 仍 `c368f9b3…62be0`、dispatches=2；重放同 review → idempotent、不新增 rework。
- **process_exit 任意非终态（S6）**：四个独立 journal 分别在 `awaiting_delivery`、`awaiting_mechanical`、`awaiting_review`、`awaiting_requester_receipt` 记录 exitCode:null；四例阶段均保持原态，dispatch 数分别 0/0/1/1，未跨类填值；最后阶段再 requester 能 closed。
- **乱序/重复/非法 review（S7）**：init 后直接送 mechanical/review/requester 均 exit2 `out_of_order`，bytes 不变；有效 exit 后 duplicate process_exit、有效 delivery 后 duplicate delivery、pass 后 duplicate mechanical 均 `duplicate_kind`，bytes 不变；错误 reviewer -> `reviewer_mismatch`、非法 opinion -> `invalid_event`，bytes 不变。
- **status 不造 dispatch**：S5 三次 status、S3/S8 关闭/幂等后 status 均只读，dispatches 保持实发数（1 或 2）且 bytes 相同；`record`/`status` 的 JSON 与文本均回显同一 `reason`/`missingFields`。不存在仅凭 accepted/exitCode/时间推断 closed 的路径（源码 only requester_receipt + exit present；实跑 S3 先拒后补再 closed）。

结论：met（原 C3）。