# Card & detail format mapping (project-status.v1 → dsh-ui Markdown)

The A4V static preview (`docs/engineering/plans/PF-OBS-01A4V/`) froze these panels against the
real projection; this file is the live-field mapping the host uses. Columns: card region →
envelope field → card render → detail render.

| Card region | Envelope source | Card render (summary) | Detail render |
|---|---|---|---|
| Header | `schema`, `asOf`, `snapshotId`, `scan.roots/truncated`, `nextCursor` | fixed header line, `snapshotId` short | breadcrumb repeats the **same** `snapshotId`; `snapshotStale` badge if the detail entry reports one |
| Projects | `projects[].projectId,name,worktrees[].head/ref/observedAt` | one row per project; worktree chips keep per-tree HEAD | same rows + `path` stays hidden (opaque ids only) |
| Stages | `stages[].id,plannedCount/deliveredCount/acceptedCount` | "n 已交付 / m 已排" only if `plannedCount.state=known` | full table with per-cell fact badges |
| Batches | `batches[]` + `currentBatchIds` | filter select seeded with `currentBatchIds` (never max-number/mtime) | batch table (tasks/roles/evidence chips) |
| Runs | `runs[].taskId,attempt,role,modelAlias,exitCode,delivered,ok,receiptPresence` | badges; legacy rows show what the ledger really has | full table incl. requested/served facts |
| Budget | `budget[].softMinutes,hardMinutes,actualMinutes,…` | mark over-soft; unknown units stay "未知" | full table + unit policy line |
| Blockers | `blockers[].source,needs,blocking,items,locator` | count + top items | full table, locator rows |
| Receipts / verdicts | `latestReceipts[]`, `latestDecisions[]` (own `verifiedAgainst`) | status + version chips | both versions side by side (delivery vs verdict) |
| Documents (A3) | `documents[].docId,category,title,freshness,reason,locator` | freshness counts per state (`current/expired/unknown`) with one-line reasons | one row per (path, version); "打开详情" only here (see SKILL.md §2) |
| Evidence | `evidence[].id,kind,docId,revision,locator` | chip lists | chips open metadata only; `evidence` kind never serves a body |
| Diagnostics | `diagnostics[].code,count,reason` | footer counter | full table |

## Fact badges (identical semantics on CLI, card and detail — L-001)

| state | badge | render rule |
|---|---|---|
| known | `known` | value; for `0`/`[]` append "（枚举完整）" — only complete enumerations may show zero |
| partial | `partial` | value + reason; never extrapolate the rest |
| unknown | `unknown` | "未知" + reason; value is null by contract — never 0 |
| conflict | `conflict` | "冲突" + both candidates |
| envelope error (`ok:false`) | — | error banner + localized data area; header/filters stay usable |

## Retention keys (the "back to the card" contract)

`observatory-detail.v1 → retained` carries four keys — never `snapshotId`:

| retained key | source | meaning |
|---|---|---|
| `projectId` | request `project_id` / resolved project | the detail's project; content never crosses projects |
| `batch` | request `batch` if given, else the document's `batchId`, else `null` | filter context; echoed, not guessed |
| `snapshotIdRequested` | request `snapshot_id`, else `null` | the snapshot of the card the detail was opened from |
| `locator` | resolved indexed locator (the requested locator in a refusal's `retained`) | index anchor the body was resolved against |

The current scan's snapshot is the **top-level** `snapshotId`; `snapshotStale` is true only when
`snapshotIdRequested` differs from it (false when `snapshot_id` was omitted). A detail view that
keeps these values restores the original card and filter context only — when the snapshot changed,
the old card is marked stale and content from the two snapshots is never merged. On a refusal
envelope use only keys actually present: do not fill missing `retained` or error fields with
guesses. Nothing else is remembered across entries (no hidden session state).

## What replaced the A4V placeholder

A4V shipped "文档有效性（A3）: 未实现 — fixed unknown placeholder". Since A3/A3-FIX are accepted,
the live `documents[]` + `freshness` band replaces it; the placeholder panel and the
`fixtures.json → a3Placeholder` note are historical. The non-ASCII dirty-file repair (A3-FIX F1)
is re-verified for this batch in `docs/engineering/evidence/PF-OBS-01A4/M1.md`.

<a id="genui-panel"></a>
## Native GenUI session panel (dsh-genui 0.18.2, observed environment)

The summary above can be shown as a native GenUI session panel (an interactive card docked in the
session panel area) when the user asks for a status panel. This section fixes only the static
shape of the panel spec; the host procedure and the refresh/detail events live in
[SKILL.md refresh rules](SKILL.md#genui-refresh) and [SKILL.md detail steps](SKILL.md#genui-detail).

Observed host convention — dsh-genui 0.18.2 only; do not assume the same for other versions or
profiles (re-read that skill if the installed host differs). A panel spec is the same JSON object
on both delivery channels: pass the object as `spec` to `render_ui` when that tool is available,
or put the identical object inside a `dsh-ui` fenced block in the reply body. The spec must carry
`panel: true` at its top level: the host renders it in the session panel dock, and every later
`panel: true` reply replaces the whole panel (整面替换) — it is not an append (不追加): no
`append: true`, no `append` field at all. After handling a matched action, answer with a
`panel: true` fence. The host's 200-node / 200-append limits are render limits only and say
nothing about whether a PF scan was complete; PF coverage comes from the envelope.

The only control in these examples is a button with `"action": "refresh-pf-status"`, preceded by
the whole-replacement marker and followed by this notice:

> 点击会向模型发送刷新请求，可能产生推理费用，刷新结果以返回的快照为准。

The button is not a local direct read and not free. When clicked, the host sends `[genui-action]`
as a user message back to the model, which may start a model turn and tool calls, may incur
inference fees, may transmit data outside the machine, and may be lost if the session is busy
or ended. Never describe the click as local, free, or zero-egress; only a message that actually
reaches the model in the matching context may trigger the single same-root PF re-read described
in [SKILL.md refresh rules](SKILL.md#genui-refresh). Every value in the panel comes from one
`project-status.v1` envelope: keep the §"Fact badges" rules, show each `partial`/`unknown` reason,
never turn `unknown` into 0, and show `scan.truncated` / `nextCursor` separately from the
diagnostics actually returned.

<a id="synthetic-a"></a>
### A · 合成示例 A — 单任务合成快照（合成示例，全部值由真实 `buildProjectStatus` 投影合成输入得到）

**合成示例 A**（离线静态对照与测试用，不是真实项目、真实路径或真实快照；无占位符）。完整可复制的 `dsh-ui` 对象：顶层只有 `title`、`panel: true`、`items`。

```dsh-ui
{
  "title": "合成示例 A · PF 状态原生 GenUI 面板（单任务合成快照）",
  "panel": true,
  "items": [
    {
      "type": "text",
      "content": "合成示例 A — 合成数据，经真实 buildProjectStatus 投影；不是真实项目或真实快照。"
    },
    {
      "type": "text",
      "content": "schema: project-status.v1"
    },
    {
      "type": "text",
      "content": "asOf: 2026-12-20T10:00:00.000Z"
    },
    {
      "type": "text",
      "content": "snapshotId: 184e8441e23a52be"
    },
    {
      "type": "text",
      "content": "projectId: prj-7ed7178f90"
    },
    {
      "type": "text",
      "content": "项目名: synth-observatory"
    },
    {
      "type": "text",
      "content": "HEAD 前八位: 1a2b3c4d"
    },
    {
      "type": "text",
      "content": "授权根数量: 1"
    },
    {
      "type": "text",
      "content": "截尾: 否（truncated=false）"
    },
    {
      "type": "text",
      "content": "后页游标: null"
    },
    {
      "type": "text",
      "content": "阶段 unassigned 计划: known 1"
    },
    {
      "type": "text",
      "content": "阶段 unassigned 交付: known 0（枚举完整）"
    },
    {
      "type": "text",
      "content": "阶段 unassigned 接受: partial 0 — no verdict token found for: T-OBS-A; counted 0 there without claiming unadjudicated"
    },
    {
      "type": "text",
      "content": "批次: unknown — no batch_id declared in any readable task package; a project may run tasks without batches — not a zero-batch claim"
    },
    {
      "type": "text",
      "content": "运行: unknown — dispatch ledger missing in 1 of 1 worktree(s); missing ledger means unknown, never zero runs"
    },
    {
      "type": "callout",
      "tone": "warning",
      "content": "诊断（仅限本次响应返回的诊断命中：不代表所有扫描类别已完整枚举，也不能由 nextCursor=null 推断全库枚举完整）: ledger-missing × 1 — no dispatch ledger found in any worktree; run absence is unknown, not zero"
    },
    {
      "type": "text",
      "content": "刷新面板: 整面替换（不追加）"
    },
    {
      "type": "button",
      "label": "刷新 PF 状态",
      "action": "refresh-pf-status"
    },
    {
      "type": "callout",
      "tone": "warning",
      "content": "点击会向模型发送刷新请求，可能产生推理费用，刷新结果以返回的快照为准。点击由宿主把 [genui-action] 作为用户消息交给模型，可能触发模型推理、数据外发和费用；会话忙碌或结束时动作可能丢失，点击不等于读取成功或通知。"
    }
  ]
}
```

合成输入摘要（示例专有）：项目 `synth-observatory`、一个工作树、完整合成 HEAD `1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d`、一份无 `batch_id` 且无回执的任务包 `T-OBS-A`，账本缺失。计划 known 1（任务目录完整）、交付 known 0、接受 partial 0（缺裁决原因按原文显示）；批次与运行均为 unknown，`ledger-missing` 是唯一返回的诊断。`nextCursor` 为 null 不代表全库或所有扫描类别完整。

<a id="synthetic-b"></a>
### B · 合成示例 B — 双任务 + 截尾诊断（合成示例，全部值由真实 `buildProjectStatus` 投影合成输入得到）

**合成示例 B**（离线静态对照与测试用，不是真实项目、真实路径或真实快照；无占位符）。与 A 同结构：新增任务包 `T-OBS-B`、另一合成 HEAD 与时间、`truncated: true`，并带合成诊断 `scan-doc-cap × 3`。

```dsh-ui
{
  "title": "合成示例 B · PF 状态原生 GenUI 面板（双任务 + 截尾诊断）",
  "panel": true,
  "items": [
    {
      "type": "text",
      "content": "合成示例 B — 合成数据，经真实 buildProjectStatus 投影；不是真实项目或真实快照。"
    },
    {
      "type": "text",
      "content": "schema: project-status.v1"
    },
    {
      "type": "text",
      "content": "asOf: 2026-12-20T12:45:00.000Z"
    },
    {
      "type": "text",
      "content": "snapshotId: 05dfad7c5ec99c1d"
    },
    {
      "type": "text",
      "content": "projectId: prj-7ed7178f90"
    },
    {
      "type": "text",
      "content": "项目名: synth-observatory"
    },
    {
      "type": "text",
      "content": "HEAD 前八位: 9f8e7d6c"
    },
    {
      "type": "text",
      "content": "授权根数量: 1"
    },
    {
      "type": "text",
      "content": "截尾: 是（truncated=true）"
    },
    {
      "type": "text",
      "content": "后页游标: null"
    },
    {
      "type": "text",
      "content": "阶段 unassigned 计划: known 2"
    },
    {
      "type": "text",
      "content": "阶段 unassigned 交付: known 0（枚举完整）"
    },
    {
      "type": "text",
      "content": "阶段 unassigned 接受: partial 0 — no verdict token found for: T-OBS-A, T-OBS-B; counted 0 there without claiming unadjudicated"
    },
    {
      "type": "text",
      "content": "批次: unknown — no batch_id declared in any readable task package; a project may run tasks without batches — not a zero-batch claim"
    },
    {
      "type": "text",
      "content": "运行: unknown — dispatch ledger missing in 1 of 1 worktree(s); missing ledger means unknown, never zero runs"
    },
    {
      "type": "callout",
      "tone": "warning",
      "content": "诊断（仅限本次响应返回的诊断命中：不代表所有扫描类别已完整枚举，也不能由 nextCursor=null 推断全库枚举完整）: ledger-missing × 1 — no dispatch ledger found in any worktree; run absence is unknown, not zero；scan-doc-cap × 3 — synthetic scan-doc-cap: 3 synthetic documents beyond the doc category cap were not enumerated; only this diagnostic is reported"
    },
    {
      "type": "text",
      "content": "刷新面板: 整面替换（不追加）"
    },
    {
      "type": "button",
      "label": "刷新 PF 状态",
      "action": "refresh-pf-status"
    },
    {
      "type": "callout",
      "tone": "warning",
      "content": "点击会向模型发送刷新请求，可能产生推理费用，刷新结果以返回的快照为准。点击由宿主把 [genui-action] 作为用户消息交给模型，可能触发模型推理、数据外发和费用；会话忙碌或结束时动作可能丢失，点击不等于读取成功或通知。"
    }
  ]
}
```

`scan-doc-cap × 3` 只是这条返回诊断自己声明的命中；不要由它推断其他扫描类别也已达限，也不要由 `nextCursor=null` 推断全库枚举完整。B 的计划 known 2 与 `truncated=true` 并列，因为任务目录枚举完整。
