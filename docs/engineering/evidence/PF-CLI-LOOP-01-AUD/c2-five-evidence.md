# 审计 C3 · 原 C2 显式事件合同与五类证据独立

## 公开合同与源码核验（D）

- `LOOP_USAGE`（`src/commands/cli-loop.ts:18-42`）公开三条 usage、五类 kind 及各自必需字段、observedAt 可空、dispatch 格式、幂等/exit2/无 stack。`src/core/cli-loop.ts:297-377` `validateEvent` 强制：`schemaVersion===1`、`eventId` 非空字符串、`kind` 为五类之一、`sourceRef` 非空字符串、未知字段拒绝。`process_exit` 只接受整数或 `null` 的 `exitCode`；`delivery_received` 必须有非空 `receiptRef`；`mechanical_check` 必须有 `outcome=pass|fail` 与非空 `reason`；`review_opinion` 的 `reviewer` 必须等于 init.reviewer（否则 `reviewer_mismatch`）且 `opinion=accepted|changes_requested`；`requester_receipt` 必须有非空 `confirmationRef`。字段名及语义均有 usage + tests。
- `observedAt`：`src/core/cli-loop.ts:258-282,312-315` 只收 `YYYY-MM-DDThh:mm:ss[.fraction](Z|±hh:mm)` 且经日历/闰年/范围/Date.parse 检查，或 `null`；省略时不向事件补值、证据输出 `observedAt:null`，不调用时钟（core/command 无 Date.now/new Date/random）。D 的自决见 receipt L77、C2.md（带时区）与 CLI 错误文案 `valid ISO-8601 date-time with offset`；usage 概括写为 ISO-8601/null，tests 的合法样例为 `+08:00`/null。本审实测无时区值被拒，按 D 已记录的窄化合同记为 `invalid_event`。独立 S3：`observedAt:'2026-12-23T10:00:00+08:00'`、note 原样回显；S11 显式 null；S2/S11 未传时 null；S9 `yesterday`、`2026-02-30T10:00:00Z`、无 offset `2026-12-23T10:00:00` 均 `invalid_event` 且不写。
- 五类事件/证据映射在 `src/core/cli-loop.ts:284-291,387-430`；输出快照 `reason.missingFields` 按固定五类顺序列出未记录项（`:234-235,238-255`）。未见证据槽 `absentEvidence()`（`:185-204`）固定为 `present:false,eventId:null,sourceRef:null,observedAt:null,value:null,missingReason:'not_recorded'`。

| kind | 必需事实 | 见时证据字段/值（D 实测） |
|---|---|---|
| process_exit | exitCode integer\|null | present true；exitCode/value=int 或 null；`missingReason:null`；不推断 delivery（S3/S5/S6/S11） |
| delivery_received | receiptRef | eventId/sourceRef/receiptRef/value=receiptRef；不推断其他四类（S3/S11） |
| mechanical_check | outcome=pass\|fail，reason | outcome/reason/value=outcome；fail 也不生成 review 证据（S3/S4） |
| review_opinion | reviewer（=init reviewer label），opinion=accepted\|changes_requested | reviewer/opinion/value=opinion；accepted 后 requester_receipt 仍 present:false/value:null（S3/S5） |
| requester_receipt | confirmationRef | confirmationRef/value=confirmationRef；只有显式事件才 present true（S3/S11） |

## 独立实跑结论

- `cli-scenarios.log` S2：init 后五槽全 absent；仅 `delivery_received` 记录后只该槽 present，其余仍 `present:false/eventId:null/sourceRef:null/observedAt:null/value:null/missingReason:not_recorded`（S3/S9/S11 逐步断言）。
- S3：`delivery_received` → `mechanical_check(pass)` → `review_opinion(accepted)` 后 `state=awaiting_requester_receipt`、`reason.code=missing_process_exit`、`missingFields=[process_exit,requester_receipt]`，`requester_receipt.present=false`、`process_exit.present=false`、`dispatches.length=1`；accepted 未凭 opinion 推 requester 或 exit。随后显式 `process_exit(exitCode:null)` 才使该槽 present:true、value:null、exitCode:null、missingReason:null；显式 `requester_receipt` 才 closed 且五类 eventId 各不同。
- S11：`process_exit(7)` 先在 awaiting_delivery 记录，五类仍仅该槽 present（`delivery_received` 等 absent）、dispatches=0，且 `awaiting_delivery` 阶段不变；`process_exit` 不合并 receipt 的 eventId/sourceRef/value。S6 四阶段各自 journal 中 process_exit 只增加自身槽；S3 中五类最终 eventCount=5、五个 eventId 互异、`missingFields=[]`。
- 负例（`cli-scenarios.log` S7/S9，各命令 exit/stdout/stderr/bytes 完整在原始日志）：错误 reviewer -> exit2 `reviewer_mismatch`；错误 opinion/缺字段/未知 kind/未知字段/错 exitCode/缺 receiptRef 或 confirmationRef/非法 observedAt -> exit2 且 error.code 非空；每一例 journal sha256/字节/目录均未变。无 stack（raw log 每步 `stack=false`）。

结论：met（原 C2）。