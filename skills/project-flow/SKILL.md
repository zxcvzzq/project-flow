---
name: project-flow
description: "Use when a repository has .flow.json or docs/engineering/ and the user asks about task packages, task books, delivery receipts, check-return, gate, evidence, the experience ledger, audit scoring/status, handoff, or a change-batch review pack (flow review). The main session is a review-only orchestrator: it splits and assigns tasks, injects and reviews experience, audits, and reports to the user, and never implements changes itself; all implementation goes to delegated builder subagents. It closes the four-step experience loop: the main session injects candidates, the builder adopts/rejects and proposes, and the main session reviews and records."
license: MIT
metadata:
  version: "0.9.0"
---

# project-flow

project-flow manages **process evidence**, not business code. It applies the starter kit's rules inside a project: task package → task book → implementation → delivery receipt → check-return → gate → evidence → handoff; audits use the 187-item checklist and 0–4 evidence scoring.

## Check applicability first

- The repository root has `.flow.json`, or `docs/engineering/{tasks,evidence,audit}/`: applicable.
- No such directories, and the user is just writing ordinary code: do not introduce project-flow on your own.
- If unsure, run `flow_doctor` (read-only) first.

## Role decision (default: main session = reviewer / orchestrator, assigns but does not implement)

**The session the user talks to directly is the main session, whose default identity is reviewer / orchestrator. The main session only orchestrates, reviews, audits and reports; it must not implement code directly.**

- **Main session (reviewer / orchestrator)**: splits tasks, writes task packages, dispatches to sub-sessions, reviews delivery receipts and evidence, runs gate, performs audits, reports to the user. It may write task packages/task books/review records/audit reports; it **does not change implementation code, does not write receipt conclusions for a sub-session, and does not supplement evidence for the implementer**.
- **Delegated sub-sessions**: work by the task package `role` (builder / auditor / ops); implementation and evidence collection are done by the sub-session.
- **The role is fixed within a session**: once the main session loads this skill its identity is reviewer / orchestrator, and it does not switch to builder because of one "please change this" request; if implementation is needed, open/dispatch a sub-session. To change roles, open a new session and specify the role explicitly.
- **The main session must not implement on the grounds that "the user told me to change it"**; even if no sub-session capability is available, stop and explain, and let the user decide whether to switch sessions/add capability — do not downgrade to builder.
- **User visibility**: task breakdown, dispatch targets and acceptance/audit conclusions must return to the main session and be reported to the user; do not leave the key process only in a sub-session.

### Role boundaries

| Role | May do | Must not do |
|---|---|---|
| reviewer / main session | Split tasks, dispatch tasks, read-only checks, rerun tests, spot-check evidence, request more evidence, write review/audit documents | Change implementation code, write receipts for a sub-session, fabricate evidence/scores |
| builder / sub-session | Change code inside allowed_paths, write delivery receipts, run tests/collect evidence | Describe self-review as independent review; change forbidden_paths |
| auditor / sub-session | Collect evidence/score against the 187 items, write audit evidence/reports | Fabricate scores/evidence; treat N/A as a skip |
| ops / sub-session | Backup/restore/deploy/rollback, record RTO | Change business code; skip user confirmation |

reviewer output uses only `ACCEPTED / CHANGES_REQUESTED / BLOCKED`; a red-line hit or fabricated evidence → `BLOCKED`.

### Hard rules for independent review

- The main session is independent of the sub-session's implementation by default, so it can act as reviewer; once the main session takes part in implementation, it is no longer an independent review (which should not happen by rule).
- CR-08 only compares the receipt `owner` with the task package `reviewer` string; it is **not identity authentication**; do not use it to prove "I am an independent reviewer".
- When independent review is needed, say explicitly "another session/person must review this", or ask the user to appoint another reviewer.
- If the main session finds that "I have to change it myself", stop and dispatch first; do not bypass the "assign, don't implement" rule with self-review.
- Not reminding about experience hand-in at dispatch = the main session missed an item; if a review finds the experience section or GEN file missing, send it back to the sub-session — do not fill it in yourself.

### Author role book

- The Astra author seat loads `skills/project-flow-author/SKILL.md` when drafting or checking task packages and task books, and works through `skills/project-flow-author/references/author-checklist.md`. That role book is a work method only: it does not add or change any role permission in the table above, does not replace lead review/sign-off, independent audit or gate, and does not implement changes. Current `authoring` validation (PF-AUTHOR-01A) checks declaration shape and package-internal binding only; PF-AUTHOR-01B and automatic provenance enforcement are still unimplemented.

## Path rules

The MCP server's default cwd is the project-flow repository itself. **When working on another project, pass `dir` explicitly to every tool, or pass absolute paths for `task`/`receipt`/`evidence`.** Do not assume cwd is the user's current project.

## Starter kit compatibility mapping (V4.6)

This skill **covers only the process-evidence, experience and audit execution chain**; it does not replace the whole starter kit. Use the mapping below and do not assume project-flow generates/checks every starter kit file.

| Starter kit | project-flow equivalent | Notes |
|---|---|---|
| `01-模板/任务单.md`「适用经验（开工填）」 | Task package `experience` (`note`/`candidates`/`rejected`/`added`) | Write the search record before dispatch; `brief` renders it into `## Experience` |
| `01-模板/交付记录.md`「经验系统交付检查」「本次发现」 | The same receipt sections + `check-return` CR-09/CR-11 | CR-09's「适用经验」refers to the task sheet side; the receipt side is always called「经验系统交付检查」 |
| `02-工程模板/工程经验库目录模板.md` (`engineering-knowledge/lessons`) | `docs/engineering/ledger/经验台账.md`; cross-project experience lives in `$FLOW_HOME/experience/ledger.md` | Project experience uses the Markdown experience ledger (`L-xxx`); operator experience lives outside the repository (`OP-xxx`, default `~/.project-flow`); the JSON format of `03-脚本/knowledge-record.*` is outside project-flow's scope |
| `06-通用经验/` | `lesson suggest --include-kit` + `docs/engineering/experience/GEN-*.md` | Generic candidates are proposals only; never edit `docs/kit` directly; the starter kit owner sets the final version |
| `00-核心规范/动态调度与并行策略.md` and `02-工程模板/目标分解施工计划模板.md` | The main session splits tasks and dispatches sub-sessions manually | **No automatic DAG/scheduler**; parallel work only dispatches tasks with non-overlapping files and frozen contracts; one writer per file |
| `00-核心规范/工程质量与风险分级.md` R1—R6 | Task package `risk` + reviewer manual red-line self-check | gate/check-return do not judge R1—R6 automatically; a hit stops work and must not be marked N/A |
| `03-脚本/check-package.py`, `check-doc-system.py`, `check-template-sync.py` | The project's own gate / `npm run docs:check` | These are starter kit/target project tools; project-flow's `docs:check` only verifies the starter kit snapshot and tool version |
| `01-模板/ADR`, `事故复盘`, `接口契约`, `失败尝试`, `问题记录`, `项目知识条目` | Maintained by the project itself | project-flow does not generate these templates; write them from the starter kit template when needed |
| `目标输入.md` / automatic decomposition from a goal alone | No automatic implementation | The main session still has to break the goal into task packages; do not claim `auto` performs goal decomposition |

**Boundary**: `engineering-knowledge/` in `02-工程模板/工程经验库目录模板.md` is a suggested directory, not a hard constraint; this project maps it to `docs/engineering/`. Of CR-01—CR-12 in `00-核心规范/回执与证据规范.md`, project-flow implements 10 by machine and leaves CR-03/CR-10 to humans; DOC-01 (`doc_impact` document impact, not a CR number) is also implemented.

## Read-only tools (use directly)

| MCP tool | CLI equivalent | Purpose |
|---|---|---|
| `flow_version` | `version --json` | Version + build commit |
| `flow_doctor` | `doctor --json` | Config/starter kit/directories/D7 |
| `flow_auto_status` | `auto status --json` | Which step the task has reached |
| `flow_brief` | `brief` | Task package → task book (writes no file); stderr warnings appear in the second content block |
| `flow_check_return` | `check-return --json [--base]` | Machine checks for the 10 receipt CRs + DOC-01 (CR-03/CR-10 stay manual); stderr warnings in the second content block |
| `flow_score` | `score --json` | 16-dimension weighting/cap/coverage |
| `flow_audit_check` | `audit check --json [--strict]` | Evidence format/missing items |
| `flow_audit_score` | `audit score --json` | Audit total score |
| `flow_audit_status` | `audit status --json` | Report HEAD drift/review date |
| `flow_audit_brief` | `audit brief --json [--missing]` | Dimension task book/evidence gap list |
| `flow_log` | `log --json [--stats]` | Run ledger |
| `flow_evidence_verify` | `evidence verify --json` | Index↔file consistency |
| `flow_handoff` | `handoff --json` | Handoff facts |
| `flow_lesson_suggest` | `lesson suggest --json [--include-kit]` | Experience candidates; merges operator + project by default, `include_kit:true` adds the generic library |
| `flow_project_status` | `project-status --json --root=<dir>...` | PF observation envelope `project-status.v1`; accepts only `root`/`limit`/`cursor`, same projection as the CLI, explicit roots only (never the server cwd) |
| `flow_document_body` | `node plugin/observatory-detail.mjs get …` (no CLI subcommand) | PF observation standalone detail (lazy): body only for the indexed `(docId, revision, locator)` triple; evidence metadata-only, sensitive/out-of-index refused, no stack; envelope `observatory-detail.v1` with snapshotStale + retained keys + inert render hint. Procedure: `skills/project-flow/observatory/SKILL.md` |

`flow_check_return` and `flow_brief` return one or two content blocks: the first is always the raw CLI stdout (the former is a JSON report you can `JSON.parse` directly; the latter is task book Markdown); the second (only when CLI stderr has warnings) is the raw warnings (migration/limited scope/missing experience search record/findings not in six-field form, etc.); parse/read only the first block, do not treat the second as the report or task book. `flow_lesson_suggest` merges operator + project by default; pass `include_kit:true` to match CLI `--include-kit`; only the first content block then carries `includeKit/kit`, and entries always carry `source=operator|project` (plus `kit` when the generic library is included). `flow_project_status` accepts only `root` (non-empty array of explicit authorized roots; never defaults to the server cwd), `limit` (positive integer) and `cursor` (the opaque `nextCursor` of the previous page); unknown keys or wrong types are JSON-RPC `-32602` before anything runs. Its single content block is the parseable `project-status.v1` JSON — the exact same projection as `flow project-status --json` over one content snapshot (only the wall-clock `asOf`/`observedAt` may differ), read-only, bounded, symlinks never followed; a bad root/cursor returns the CLI error envelope with `isError` (no stack).

Also, **the gate preview, the change-batch review pack and the PF observation command are read-only operations** (since batch PF-OBS-01A2 the observation is also exposed as the MCP tool `flow_project_status`; the gate preview and review pack stay terminal-only):

- `node src/cli.ts gate --dry-run [--json]`: only lists the steps/commands/timeouts that would run; it does not execute, does not write reports/ledger, and can directly replace "reading `gate.json` by hand".
- `node src/cli.ts review --tasks=<ID[,ID]> [--dir=<project dir>] [--out=<file>] [--force] [--json]`: reads `docs/engineering/tasks/<ID>.task.json` and `交付-<ID>.md` and aggregates them into a human-readable "change batch review pack". Fixed content: batch information (`as_of` = git HEAD or `unknown`), per-task "one-line result / self-decisions / needs human review / unverified", and latest gate facts (`ok/head/ranAt` + `current|stale|unknown` against the current HEAD), ending with only `## Suggested next step (human judgement)`. Missing task package/receipt or invalid ID → exit 2 and name it; writes stdout by default, `--out` writes a file. **The review pack does not say pass/fail, gives no next-step advice, and writes no current time**; phase/autonomy are still unimplemented; `doc check` is a separate command (metadata/links, no section checks); the `doc_impact` task-package loop is implemented (brief always renders `## Document impact`, check-return uses DOC-01 to verify update paths appear in the receipt `## 变更文件`), but it **does not check document section content and is not wired into handoff/auto** — do not overstate it.

- `node src/cli.ts project-status --root=<dir> [--root=<dir>]... [--limit=20] [--cursor=<opaque>] [--json]`: the frozen `project-status.v1` envelope (asOf/snapshotId/projects/evidence/diagnostics/nextCursor). Roots only come from explicit `--root` or `FLOW_PROJECT_STATUS_ROOTS` — never the current directory; the scan is bounded (depth/project/entry/doc/file caps) and a hit cap reports `scan.truncated` plus diagnostics. Reads are an allowlist (`.flow.json`, `*.task.json`, `交付-*.md`, `agent-runs.jsonl`); symlinks and `.env*`/`.local`/credential paths are never opened or followed and nothing is written. Every derived value is a fact `{value,state,reason,evidenceIds}`: unknown/conflict carry `value=null`, a missing ledger means unknown (never 0 runs), only a fully enumerated empty collection is `known []`; current batches come only from explicit `batch_id` (never from numbering/mtime). The MCP entry `flow_project_status` landed in batch PF-OBS-01A2 (same projection, deep-equal envelope over one content snapshot, explicit roots only); document freshness landed with A3/A3-FIX (dirty non-ASCII files report `unknown`, never `current`); the A4 standalone-detail entry `flow_document_body` (lazy adapter `plugin/observatory-detail.mjs`, indexed-triple reads only) and the card/detail procedure (`skills/project-flow/observatory/`) landed in this batch — but real DSH host GUI rendering (clicks, cold start, screenshots) is **not yet machine-verified**: no isolated logged-in host window was authorized and the frozen host exposes no third-party standalone-detail page without a host-side bundle install (see PF-OBS-01A4 M4, BLOCKED). Do not claim host UI acceptance from this batch.

## Write tools (two steps: preview, then confirm)

Rule: **first call `confirm:false` (or omit it) to get a preview, and tell the user the target/command/impact; only after the user explicitly agrees, call `confirm:true` to execute.** Do not treat `confirm:true` as the default.

| MCP tool | Purpose | Key parameters |
|---|---|---|
| `flow_evidence_add` | Copy files into `docs/engineering/evidence` and register sha256 | `from`, `topic`, `dir`, `confirm`; `force` overwrites (backup first) |
| `flow_lesson_add` | Capture the delivery receipt's「本次发现」into the experience ledger | `from`, `dir`, `confirm` |
| `flow_audit_mark` | Write one audit evidence item: `na` / `unverified` / `score`, one of three | `id`, `reason` (use the matching field for na/unverified), `score`+`evidence`, `review_by`, `confirm` |
| `flow_evidence_repair` | `evidence verify --fix`: drop missing index entries, register parseable orphans, delete no files | `dir`, `confirm` |

A preview returns `{dryRun:true, wouldRun:[...]}`; after confirmation it returns the CLI's JSON or error text. If a write fails, do not retry until it "looks successful"; read the error first.

## Write operations that run only in the terminal

These are not exposed as MCP write tools because they execute/overwrite more dangerously; they need an explicit user request, and you must first show the command that would run:

- `node src/cli.ts gate --json`: executes the commands in `gate.json`; stops on failure, later steps are skipped. Before running, preview with `node src/cli.ts gate --dry-run --json` (read-only; no execution, no report/ledger writes).
- `node src/cli.ts guard install`: writes `pre-push` into the git hooks directory (an existing different hook needs `--force`, which backs up `pre-push.bak` first). Check the current state with `guard status --json` first; **do not install automatically** — the user decides.
- `node src/cli.ts push`: a real push under the default push guardrail. First preview with `push --dry-run ...` to see the validation result and the command that would run; remove `--dry-run` only after the user explicitly agrees. **Never push automatically**; bypassing the hook with `--no-verify` must be explicitly requested by the user.
- `node src/cli.ts auto next|run`: advances the flow; `run` may trigger gate and needs `--yes`.
- `node src/cli.ts scaffold`, `index --write`, `audit init`: create/overwrite project files.
- `node src/cli.ts brief --out`, `lesson promote --out`: write files.
- `node src/cli.ts audit mark` can also run in the terminal; the MCP tool only wraps preview/confirmation.

**gate never runs automatically**: first run `node src/cli.ts gate --dry-run --json` to preview the steps/commands/timeouts (read-only, no execution) and tell the user; execute only after the user says "run the gate". On failure, read `stderrTail` first; do not attribute it to a "flaky" run.

## Standard flow

> **Batch baseline (first onboarding / before each batch dispatch)**: first commit the `.flow.json`, `docs/engineering/`, task packages and task books generated by `scaffold`/`brief` as one setup commit; `check-return` uses that commit as `--base`; do not use `--base=HEAD` while the setup is uncommitted. Close-out order: commit code + ledger + review records → generate the review pack (ignored directory or outside the repository) → then push. One acceptance record per batch, not necessarily one per task.

1. **Check status**: `flow_doctor` → `flow_auto_status` (and `flow_audit_status` when auditing).
2. **Task**: task package JSON → `flow_brief`; before dispatch, confirm `experience` has a search record — when the record is empty, CLI `brief` warns on stderr (MCP second content block) and still generates the task book, so check the three sources and complete the record before dispatching. The task package may declare `doc_impact` (`update` array of repository-relative paths / `note` explanation, at least one; empty/wrong type/absolute path/`..` segment → parse exit 2): declare the documents to sync; `flow_brief` always renders `## Document impact` (one `- Needs update: <path>` line per update path, one `- Note: <text>` line for a note, or `not declared`) and warns when undeclared. It may also declare `estimate` and `delivery`; brief/preview freeze the effective budget and identities, and receipt validation distinguishes `delivered` (this attempt produced a valid, attempt-owned receipt, plus the contracted commit when required) from process `ok` (delivered and the configured commit/check-return verification passed); a failed attempt records `delivered` per fact while `ok` stays false. Since PF-ROUTING-02A-FIX2 this verdict applies to every package, including legacy ones without `estimate`/`delivery` (exit 0 with no attempt-owned receipt is `missing_receipt`/`invalid_receipt`, CLI exit 1), and every `estimate.fallback` alias resolves like the primary: unknown or (for auditor/reviewer) writable fallbacks exit 2 before any process. During construction change only `allowed_paths`; never touch `forbidden_paths`; write `交付-<task-id>.md`.
3. **Receipt**: `flow_check_return` (add `base` when there is a real diff); fix CR errors first; do not skip them. The receipt has two fixed sections, `## 自决记录` (autonomous decisions made mid-task by the sub-session) and `## 需要人工复核` (points a human must decide): free text; write `无` / `无新增` when empty; when a section is missing or empty the CLI adds a stderr warning (MCP puts it in the second content block). When the task package `experience` record is empty (candidates/rejected/added all empty and note blank) the CLI adds a stderr warning, placed in the second MCP content block; non-empty rejected/added also count as a lookup — complete the search record before reviewing. When `## 本次发现` is not "无/无新增" and not the six-field `- field: value` form, stderr adds another warning (hinting that `lesson add` will fail); these warnings are not errors and do not change findings/summary/exit code, but complete the record and format before review.
4. **Gate**: run `gate --dry-run` first to preview and tell the user; after explicit consent, run `gate` in the terminal; stop on failure and fix.
5. **Evidence**: `flow_evidence_verify` first; `flow_evidence_add` preview → user consent → confirm; verify again.
6. **Experience**: `flow_lesson_add` (preview/confirm); before capture, read the second `flow_check_return` content block — `## 本次发现` not in six-field form warns and `lesson add` will fail; if there is no new finding, do not force one.
7. **Audit**: `flow_audit_check` → `flow_audit_brief --missing` → `flow_audit_mark` one item at a time; N/A needs a reason and `review_by`; recompute with `flow_audit_score`; finally `flow_audit_status` for drift.
8. **Handoff**: `flow_handoff`; the Markdown appends `## Delivery self-decisions and review items` (scans the two sections of `交付-*.md`: expands only records with at least one non-empty section, writes "not provided" for a missing section, and old records with both sections empty only sum counts at the end; the `--json` contract is unchanged); judgement and next steps stay with a human.
9. **Review pack**: at the end of a batch, first commit code + ledger + review records, then run `node src/cli.ts review --tasks=<ID[,ID]> --json` (or `--out=review-pack.md`) on the final HEAD, putting the self-decisions/review items/unverified items/gate facts a human needs on one page; the review pack is a snapshot — once HEAD moves, regenerate it; committing it makes `as_of` expire. One acceptance record per batch (conclusion + review pack path + exceptions) is enough, not necessarily one per task. When gate shows "stale/unknown", rerun gate first; do not treat it as a current pass.
10. **Push (default guardrail)**: push only after gate passes. With a review pack, run `node src/cli.ts push --review=.scratch/review-pack.md -- origin main`; place the review pack on a `.gitignore`-ignored path (such as `.scratch/`); `as_of` must be the full SHA of the current HEAD or a prefix — committing the review pack expires it immediately. Without a review pack, use `--now --reason="reason"` to skip explicitly and leave a trail (the reason goes into `runs.jsonl` and can be read with `flow log --command=push`). Preview with `--dry-run` and show the validation result and command to the user. **The default guardrail is not a hard guarantee**: `--no-verify`, an uninstalled hook, `core.hooksPath` and other worktrees can bypass it; this repository does not install the hook automatically.

## Experience loop (four steps, must close)

Experience is not "write it if you have it" but a four-step closed loop; the main session is an editor, not an author.

### 0. Mandatory three-source lookup before dispatch (main session)

**Look up before creating any sub-session; do not rely on memory and do not skip.** Check three experience domains:

1. **Operator ledger + project ledger**: `flow_lesson_suggest` (MCP) or `flow lesson suggest --role=<role> --path=<path> --tag=<tag> --json`. Merges both sources by default; entries carry `source=operator|project`; when the operator ledger is missing the JSON reports an `operator` status (not an error).
2. **Generic library**: the same command with `include_kit:true` (MCP) or `--include-kit` (CLI), then read the entry table in `.flow.json`'s `kit.path/06-通用经验/README.md`. Entries carry `source=operator|project|kit`; the three sources merge by score (ties operator → project → kit) and `--limit` applies after the merge; when the generic library is unconfigured, its directory/README is missing, or no entries parse, stderr warns and the JSON carries `kit.state/reason` — **do not silently treat that as "no match"**. `.flow.json`'s `kit.path` points to the source package; `docs/kit` is only a read-only snapshot, the source package is authoritative.

Results go into the task package `experience`:

- First write `experience.note` with the lookup conclusion (e.g. "project ledger: no match; generic library: hit LESSON-GEN-001/013"), then the candidates.
- Project candidates: `L-xxx`; generic candidates: `LESSON-GEN-xxx`, with `hit` written as `kit/06-通用经验:<topic>`.
- For ones not adopted, write `experience.rejected` + reason.
- **When both libraries have no match**, still write "project ledger: no match; generic library: no match" in the dispatch prompt; never skip silently.

No search record, no dispatch: `brief` warns on stderr before dispatch (MCP `flow_brief` puts it in the second content block), and `check-return` warns again at review; any non-empty candidates/rejected/added/note in `experience` counts as a record — even if every candidate was rejected, the lookup happened. At review, check the task book `## Experience` and the dispatch prompt.

### 0. Remind at dispatch (main session)

When creating a sub-session, the dispatch prompt must include the following block **verbatim**; without the reminder, the sub-session will not hand in experience by default.

```text
[Experience hand-in]
- Read the task book section `## Experience`; for each item write adopted / not adopted (reason).
- In the receipt section `## 经验系统交付检查` write: adopted / not adopted (reason) / new.
- For all new experience (project/generic), first write the six fields under `## 本次发现` (触发信号/一句话结论/证据/适用范围/失效条件/复核日期).
- Generic experience also goes to docs/engineering/experience/GEN-<task-id>.md; **the generic version is a rewrite, not a copy of the project receipt text**; follow the 06-通用经验 entry format; proposal only, do not change docs/kit.
- If there is nothing new, write "无新增经验/知识/规则".
```

- The task package `allowed_paths` must include `docs/engineering/experience/**` (when a generic experience proposal may be produced).
- The dispatch prompt must also state this lookup's conclusion: project ledger hit/no-hit, generic library hit/no-hit.
- At review, a missing `## 经验系统交付检查` or a missing GEN file → `CHANGES_REQUESTED`; failing to remind is the main session's omission, not the sub-session's fault; a missing search record is also sent back.

### 1. Main session supplies experience (before dispatch)

- Use `flow_lesson_suggest` (MCP; pass `include_kit:true` to query all three sources) or `flow lesson suggest --role=<role> --path=<path> --tag=<tag> --json` (CLI) to get operator + project candidates; add the generic library with CLI `flow lesson suggest ... --include-kit --json`.
- suggest returns only id / conclusion / scope / hit / score (plus source with `--include-kit`); `rule` takes the one-line conclusion, `why` takes the scope + hit reason, `evidence` is filled from the corresponding ledger entry (if it cannot be completed, do not inject it — never invent).
- Pick only **0–3 items** for the task package `experience.candidates`; write unselected ones to `experience.rejected` + a one-line reason; write a clear note when there are no hits, and put the lookup conclusion in `experience.note`.
- `flow_brief` renders `experience` into the task book's `## Experience` section: first `### Search record` (note), then candidates/not adopted/new this time; with no candidates but a note it writes "no candidates injected", not merely "no match".

Task package example:

```json
"experience": {
  "note": "Operator ledger hit OP-002; project ledger no match; generic library 06-通用经验 hits LESSON-GEN-001/013.",
  "candidates": [
    {
      "id": "L-002",
      "hit": "role=builder + path=src/commands/gate.ts",
      "rule": "Silent fallback is an incident",
      "why": "Both parameter bugs came from silence",
      "evidence": "docs/engineering/ledger/经验台账.md#L-002"
    }
  ],
  "rejected": [{ "id": "L-007", "reason": "Wrong hit: unrelated to this task's paths" }]
}
```

### 2. Sub-session adopts experience

- The task book `## Experience` is required reading; decide "adopted / not adopted" for each item; do not skip.
- The receipt `## 经验系统交付检查` must have three lines:

```markdown
- Adopted: L-002 (used for ...); L-005 (used for ...)
- Not adopted: L-007 (reason: ...)
- New: see item 1 under ## 本次发现 / 无新增
```

- Adoption must land somewhere: which code changed, which test was added, which pitfall was avoided; do not just write "read".

### 3. Sub-session proposes experience

- **All new experience**: first put it under the receipt `## 本次发现` with all six fields: 触发信号 / 一句话结论 / 证据 / 适用范围 / 失效条件 / 复核日期. One field per line starting with `-` (`- field: value`; Chinese or English colon both work; values must not be empty); a numbered list, a missing field or an empty value makes `lesson add` fail and `check-return` warns on stderr in advance. When nothing is new, write `无新增`.
- **Generic experience**: additionally write `docs/engineering/experience/GEN-<task-id>.md`. **The generic version must be rewritten in technical language, not copied from the project receipt**; follow the starter kit `06-通用经验` entry format; proposal only, do not change `docs/kit`.
  - Remove: project/client/product/system names; repository names, absolute/relative paths; hosts, IPs, ports; database/table/interface paths; ticket numbers, commit numbers; business-specific terms and real data.
  - Keep: technical trigger conditions, practice, applicable boundaries, counterexamples, abstract evidence, review conditions.
  - **Title, one-line conclusion, six fields and source pointer must all be rewritten for the generic version**; use `SRC-xxx` or "internal project (sanitized)" as the source; do not name the project in the entry.
  - Self-check: show the GEN to someone from another project; if they can use it without knowing the source project, it is generic enough; otherwise it is not yet generic experience.
- Do not write "be careful next time"; do not propose anything without evidence, applicable boundaries or reuse value.
- When nothing is new, state 无新增经验/知识/规则 explicitly; do not force it.

### 4. Main session reviews and records

- Check whether the adopt/not-adopt reasons match the actual diff, tests and evidence; if something should have been used but was not → `CHANGES_REQUESTED`.
- First capture receipt candidates with `flow lesson add --from=交付-<task-id>.md` (writes the operator ledger `OP-xxx` by default; a sanitization scan runs before writing; a hit exits 1, add `--allow-unsafe` only when you confirm it is public; duplicate content exits 1). Use `--to=project` for single-project experience, writing the project ledger.
- Cross-project experience stays in the operator ledger; for project/operator candidates, check whether `docs/engineering/experience/GEN-<task-id>.md` is sanitized, then run `flow lesson promote --id=OP-xxx|L-xxx --out=generic-lesson-proposal-YYYY-MM-DD.md`.
- **`lesson promote` output carries project sources/paths and cannot be used directly as a `06-通用经验` entry**; the main session must write a separate generic summary, or sanitize the promote output sentence by sentence. The project ledger keeps the project original; the generic version keeps only the method.
- The starter kit owner decides whether it goes into `06-通用经验`; **the project side never edits `docs/kit` directly**.
- Write the "adopt/reject/new/promotion proposal" decision into the review record or receipt; report to the user.

### Hard rules

- Candidates can only come from `lesson suggest` or a human; the main session does not fabricate experience.
- A sub-session must not silently ignore a candidate; every item needs an adopt or reject reason.
- Write `无新增` when nothing is new; do not score by quantity.
- Experience scope defaults to TASK/MODULE; cross-project/organizational scope must go through promote and be approved by a human.

## Hard rules

- Do not fabricate evidence, scores or pass conclusions; when evidence is unavailable write `## 未验证` plus the conditions for collecting evidence.
- Do not write "not found" as "ruled out".
- Use N/A only when the capability truly does not exist, and give a reason; do not use N/A to skip work that was not done.
- Do not change `docs/kit/**` (the starter kit is a read-only snapshot).
- Do not auto commit/push; commit only when the user explicitly asks, using `-F` for the message file; push through `flow push` (gate + review pack, or `--now --reason` with a trail), never `git push` directly.
- Do not mark R1—R6 red lines N/A or treat "unverified = passed"; a hit stops work.
- No automatic DAG/scheduler: parallel tasks must have non-overlapping files, frozen contracts and a single writer per file; otherwise serialize.
- Whether the work succeeds or fails, leave reviewable commands, exit codes and key output.

## Quick examples

- "Check this project's status" → `flow_doctor {dir}`, then `flow_auto_status {dir}`.
- "Write a task book for AUDIT-01" → `flow_brief {task: ".../AUDIT-01.task.json"}`. Before dispatch run `flow_lesson_suggest` and put candidates into the task package `experience`; if `flow_brief` returns a second warning block, first check whether the search record or `doc_impact` is missing (the task book's `## Document impact` will say "not declared"), complete it, then dispatch.
- "Register this log as evidence" → `flow_evidence_add {from, topic, dir, confirm:false}` → user agrees → `confirm:true`.
- "This one really does not apply" → `flow_audit_mark {id, na, review_by, confirm:false}` → agree → confirm.
- "Run the gate" → first run `node src/cli.ts gate --dry-run --json` and show the steps to the user (read-only preview); after consent, run `node src/cli.ts gate --json` in bash.
- "Review this batch of tasks" → `node src/cli.ts review --tasks=ID1,ID2 --json`; inspect `selfDecisions`/`reviewItems`/`gate.state` one by one; judgement and next steps still belong to the user.
