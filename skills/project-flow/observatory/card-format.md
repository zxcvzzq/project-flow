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

`retained = { projectId, batch, snapshotId }` — the detail entry echoes them verbatim
(`observatory-detail.v1 → retained`) and binds content to the scan's **current** `snapshotId`
plus `snapshotStale`. A detail view that keeps these three returns to the identical card state;
nothing else is remembered across entries (no hidden session state).

## What replaced the A4V placeholder

A4V shipped "文档有效性（A3）: 未实现 — fixed unknown placeholder". Since A3/A3-FIX are accepted,
the live `documents[]` + `freshness` band replaces it; the placeholder panel and the
`fixtures.json → a3Placeholder` note are historical. The non-ASCII dirty-file repair (A3-FIX F1)
is re-verified for this batch in `docs/engineering/evidence/PF-OBS-01A4/M1.md`.
