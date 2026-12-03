# project-flow

A command-line tool that lands the **starter kit**'s rules in a **concrete project**.

- **Starter kit** (`../多Agent动态并行工程启动包`): policy and standards — red lines, templates, audit checklist, quality standard.
- **This tool**: the enforcement layer — scaffolds a project, generates indexes, checks receipts, computes scores, orchestrates gates.
- **Future plugin**: the delivery form — exposes the same commands as DSH tools/cards.

In one line: **policy lives in the starter kit, enforcement lives here, delivery lives in the plugin.**

> Rule source: the starter kit repository (`.flow.json` records its path and version); the in-repo [`docs/kit/`](docs/kit/SNAPSHOT.md) is a **read-only snapshot** — change rules in the source repository.
> This project's own engineering documents: `docs/engineering/` (task books, evidence, ledgers).

> Current design and all decisions: [`docs/DESIGN.md`](docs/DESIGN.md) (the single design entry point).
> The old drafts (MRD/PRD/CAPABILITIES/DECISIONS/SCHEMA/REUSE) were merged into that document on 2026-10-24.

## What runs today

```bash
# Scaffold a project (records the starter kit version; existing files are not overwritten, only --force overwrites)
# .gitignore exception: maintain one append-only managed block (only the two local gate artifacts);
# --force does not overwrite it either
# The starter kit must be explicit: --kit or FLOW_KIT (no built-in personal path)
node src/cli.ts scaffold <target dir> --name=<project name> (--kit <starter kit path> | FLOW_KIT=<starter kit path>) [--force]

# Generate a "file + title" index
node src/cli.ts index <dir>                       # print
node src/cli.ts index <dir> --out=index.md --write  # write back
node src/cli.ts index <dir> --out=index.md --check  # exit 1 on mismatch

# Check a delivery receipt (form only; --json for machines; a missing search record/doc_impact,
# non-six-field findings, or missing self-decision and needs-human-review sections only warn on stderr)
# Documents declared in task package doc_impact.update must appear in the receipt's ## 变更文件 (DOC-01);
# missing -> exit 1
node src/cli.ts check-return --task=<task package.json> --receipt=<delivery.md> [--repo=<dir>] [--base=<ref>] [--json]

# Self-check config / starter kit / directories (--fix only creates directories)
node src/cli.ts doctor [--dir=<project dir>] [--check-index=<dir>:<file>] [--fix] [--json]

# Generate a task book (top-3 lessons; role card optional; a missing experience search record/doc_impact
# warns on stderr and the task book is still emitted)
# Task package optional doc_impact: {"update":["docs/DESIGN.md"],"note":"explanation when no update is needed"}
# (at least one of the two)
# brief always renders ## Document impact: update lists each path, note is shown; undeclared prints "not declared"
node src/cli.ts brief --task=<task package.json> [--role-card=<role card.md>] [--out=<file>] [--force]

# Dispatch prompt: task book + role boundary + role procedure + receipt hard checks, ready to paste into
# codex / mimo / copilot / a human executor. Read-only: does not dispatch, does not start processes,
# does not write receipts. auditor/reviewer automatically get the read-only boundary and load the auditor
# procedure (not the builder procedure); the receipt path does not fork by role — every role writes
# docs/engineering/tasks/交付-<task ID>.md.
node src/cli.ts dispatch --task=<task package.json> [--role-card=<role card.md>] [--executor=<name>] [--out=<file>] [--force]

# Dispatch by task package role: read models.json roles mapping (default: a profile with the same name
# as the role) to pick a model and call the executor; --profile overrides explicitly. On a quota signal
# switch to the next candidate; on a login/key signal stop immediately.
# Every attempt appends docs/engineering/evidence/quota.jsonl and agent-runs.jsonl (who did what on which task).
# Does not probe quota and does not switch back automatically: rerun the same command after quota recovers.
# --dry-run shows dispatch order, scores, weighted first-choice shares, and commands without running them.
node src/cli.ts run --task=<task package.json> [--profile=<model group>] [--models=<file>] [--dir=<dir>] [--dry-run] [--json]

Task packages may declare `estimate` (minutes/basis/confidence/fallback identities) and `delivery`
(`requireCommit`, `checkReturn`, `base`). `run --dry-run --json` shows the effective estimate, frozen
candidate chain and resolved base; a real run reports `delivered` separately from process `ok`.
Exit 0 is not delivery success without an attempt-owned valid receipt; new delivery contracts also
require commit/check-return evidence as configured. Legacy packages (no `estimate`/`delivery` block)
still parse and keep profile selection, but since PF-ROUTING-02A-FIX2 they obey the same delivered
verdict: exit 0 with no receipt (empty output or chat text without receipt front matter) is
`missing_receipt`, and an unchanged pre-existing receipt is `invalid_receipt` — both
`delivered=false`/`ok=false` with CLI exit 1; a valid legacy receipt produced by the attempt still
delivers. `estimate.fallback` aliases resolve like the primary: an unknown alias exits 2, and for
role `auditor`/`reviewer` every frozen candidate (primary and each fallback) must point at a
read-only executor — a writable fallback exits 2 before any process starts; builder chains may
keep writable fallbacks.
Delivery states (02A contract): exit 0 with a valid receipt, a required commit containing the exact
receipt and passing check-return → `delivered=true`/`ok=true`; missing/empty/stale/wrong-task/
symlink-escape receipts → `false`/`false` (`missing_receipt`/`invalid_receipt`); a required commit
that is absent or whose receipt blob differs → `false`/`false` (`missing_commit`/`invalid_commit`);
valid artifacts but failing check-return → `true`/`false` (`verification_failed`, an unavailable
checker is `infrastructure_failed`); a failed attempt seals the artifacts it already produced and
records `delivered` per fact while `ok` stays false. Each non-dry-run attempt writes its own
`delivered`/`ok` projection to `agent-runs.jsonl` with the real process exit code; the CLI exits
nonzero unless `ok`.

# Read-only query of the dispatch ledger: who executed, who reviewed, whether it was the same model
# (default reverse chronological, 20; filter with --task/--role)
# A missing ledger is an empty result with exit 0; bad lines count as invalid and warn without blocking.
# Writes no ledger, starts no process.
node src/cli.ts runs [--dir=<project dir>] [--task=<task ID>] [--role=<role>] [--limit=20] [--json]

# Record the outcome after reviewing a successful dispatch. Use its runId from flow runs.
node src/cli.ts model-feedback --run=<runId> --outcome=accepted --reason="Receipt and test results verified" [--dir=<project dir>] [--json]

# Audit automation (based on the starter kit audit checklist and quality standard)
node src/cli.ts audit init --dir=<project dir> [--scope=<scope>] [--force] [--json]
node src/cli.ts audit brief --dimension=G [--out=<file>] [--force] [--json]
node src/cli.ts audit check [--strict] [--json]
node src/cli.ts audit score [--json]

# Follow the starter kit order to see status / advance one step (gate needs --yes)
node src/cli.ts auto status [--task=<task package.json>] [--dir=<project dir>] [--base=<ref>] [--json]
node src/cli.ts auto next [--task=<task package.json>] [--dir=<project dir>] [--base=<ref>] [--yes] [--json]
node src/cli.ts auto run  [--task=<task package.json>] [--dir=<project dir>] [--base=<ref>] [--yes] [--max-steps=10] [--json]

# Recompute the 16-dimension weighted score and cap (metric standard v1.1; the denominator comes from the audit checklist)
node src/cli.ts score --evidence=<evidence.json> [--standard=<standard.md>] [--checklist=<checklist.md>] [--json]

# Lesson feedback and capture (default: operator ledger $FLOW_HOME/experience/ledger.md; --to=project or an explicit --ledger writes the project ledger)
node src/cli.ts lesson add --from=<delivery.md> [--to=operator|project] [--allow-unsafe] [--dir=<project dir>]
node src/cli.ts lesson list [--source=operator|project|all] [--dir=<project dir>] [--json]
node src/cli.ts lesson promote --id=<OP-001|L-001> [--out=<proposal.md>]
node src/cli.ts lesson suggest [--role=<role>] [--path=<path>] [--tag=<text>] [--limit=3] [--include-kit] [--json]
node src/cli.ts lesson suggest --role=builder --include-kit --json   # operator ledger + project ledger + starter kit 06-通用经验

# Version (--json carries schemaVersion)
node src/cli.ts version [--json]

# Handoff facts (judgement and next steps left blank; Markdown appends the delivery-record self-decisions and
# needs-human-review section; old records only sum counts)
node src/cli.ts handoff [--dir=<project dir>] [--out=<file>] [--gate-report=<file>] [--json]

# Change-batch review pack (receipts of a batch of tasks aggregated: self-decisions / needs human review / unverified / gate facts; next steps left blank)
node src/cli.ts review --tasks=<ID[,ID]> [--dir=<project dir>] [--out=<file>] [--force] [--json]

# PF observation (project-status.v1, read-only; A1 batch): discover .flow.json projects inside explicit
# authorized roots only (--root repeatable; or comma-separated FLOW_PROJECT_STATUS_ROOTS). Never defaults
# to cwd, never follows symlinks, opens only .flow.json / task packages / receipts / agent-runs.jsonl,
# writes nothing. Every derived value is a fact {value,state,reason,evidenceIds}: state=known/unknown/
# partial/conflict; unknown/conflict carry value=null; a missing ledger or truncated scan is unknown, never 0.
node src/cli.ts project-status --root=<dir> [--root=<dir>]... [--limit=20] [--cursor=<opaque>] [--json]

# Scorecard (scorecard.v1, read-only; PF-OBS-01B1): bounded scan of real receipts / verdicts / run ledger
# inside host-injected authorized roots (FLOW_SCORECARD_ROOTS=id=path,…). --root takes opaque ids only —
# paths, URLs and extra parameters are rejected and the scan never defaults to cwd. Model cards come from
# src/core/scorecard-model.ts and lead batch rows from src/core/scorecard-lead.ts; unknown is never 0;
# no scores, no rankings, no routing weights; writes nothing. Rollback switch: FLOW_SCORECARD_DISABLE=1
# disables only the scorecard entries (the A2 project-status entry keeps working).
node src/cli.ts scorecard [--root=<authorized-id>]... [--role=<role>] [--from=<ISO>] [--to=<ISO>] [--as-of=<ISO>] [--cursor=<opaque>] [--json]

# Default push guardrail: install/check pre-push (idempotent; an existing different hook needs --force and a backup first). Never installs automatically.
node src/cli.ts guard install [--force] [--dir=<project dir>] [--json]
node src/cli.ts guard status [--dir=<project dir>] [--json]

# Push under the default guardrail: clean worktree + gate applicable to current HEAD + review pack as_of
# (or --now --reason recorded). Arguments after -- are passed to git push unchanged; git's exit code is
# returned unchanged; --dry-run only validates, writes no token, does not push.
node src/cli.ts push (--review=<review pack.md> | --now --reason="reason") [--dry-run] [--dir=<project dir>] [--json] [-- <git push args...>]

# Gate orchestration (reads gate.json; stops on first failure, writes a report)
node src/cli.ts gate [--config=<gate.json>] [--dir=<project dir>] [--report=<file>] [--json]

# Safely preview gate steps (read-only: runs no command, writes no report/ledger; --json for machines)
node src/cli.ts gate --dry-run [--config=<gate.json>] [--dir=<project dir>] [--json]

# Document system minimal version: init idempotently scaffolds the docs skeleton; check validates metadata/replacement
# targets/local links in the managed list (v1 does not check sections)
node src/cli.ts doc init [--dir=<project dir>] [--json]
node src/cli.ts doc check [--dir=<project dir>] [--json]

# Evidence capture (copy + sha256 + index) and listing
node src/cli.ts evidence add --from=<file> --topic=<topic> [--date=YYYY-MM-DD] [--command="…"] [--json]
node src/cli.ts evidence list [--dir=<project dir>] [--json]
```

> `models.json` is local machine config (executor paths, model names, quota fallback order) and **is not
> committed**; copy [`models.example.json`](models.example.json) and set your local values. `profiles` decides
> "which model tier does what work"; `roles` maps task-package roles (builder / auditor / reviewer / ops) to
> profiles; when `roles` is absent, a profile with the same name is used.
> auditor/reviewer should use a read-only executor (e.g. `codex -s read-only`), builder/ops a writable executor;
> a read-only slot can add `-o {receipt}`, or `receiptVia: "stdout"` for CLIs without a receipt-file flag, so the
> host writes the last message into the receipt without the model touching the repository. `retry.maxAttempts`
> limits how many models one dispatch tries. Most agent CLIs enforce permissions at the CLI layer, not with an OS
> sandbox; DSH headless, Codex and Grok read-only apply OS-level enforcement.
> For test runs use the `smoke` profile in `models.example.json` (only the cheapest `xiaomi/mimo-v2.6-flash`).
> The copilot executor must be logged in first (`/login` inside `copilot` or configure `GH_TOKEN`); when it is not
> logged in it stops as an auth failure instead of switching models.

Tech stack: Node **≥24** runs `.ts` directly, **zero runtime dependencies**; no build in development, the release
package is compiled to `dist/` by `prepack`; tests use `node:test`.
Dev dependencies are only `typescript` and `@types/node`. `npm run check` = typecheck + all tests.

### Model profiles and routing weights

A profile groups eligible model aliases for one purpose. Each alias resolves to an exact Agent,
provider model ID and configured reasoning effort. An executor can declare a stable
`executors.<id>.agent` shared by multiple adapters. The executor ID is the default Agent ID.

| Purpose | Profile | Model preference in the sample | Routing |
| --- | --- | --- | --- |
| Implementation | `builder` | CodeBuddy hy4std → Claude Code qwen3.8-flash → Grok Build Fast → DSH → Codex Sol → MiMo Flash | Weighted over tasks |
| Operations | `ops` | Codex Sol high → Astra high → MiMo Flash | Ranked from observations |
| Planning | `planner` | Astra xhigh → MiMo Pro | Fixed, selected with `--profile=planner` |
| Independent audit | `auditor` | CodeBuddy → Claude Code qwen3.8 → Grok → DSH, all read-only slots | Fixed |
| Independent review | `reviewer` | Claude Code qwen3.8 → CodeBuddy → Grok → DSH, all read-only slots | Fixed |
| Low-cost smoke test | `smoke` | MiMo Flash | Fixed, selected with `--profile=smoke` |

Set `"adaptive": true` for score-based ranking, or add `"strategy": "weighted"` to distribute
first attempts across tasks. Weighted routing reserves 15% of the total share equally across
distinct candidates and distributes the remaining 85% by score. Repeated aliases for the same
Agent, model and reasoning setting get one share. With no matching history, the example
implementation shares depend on the recorded scores; the 15% exploration reserve is split
equally across distinct candidates. The actual first choice is drawn consistently for the same
role, profile, task ID and history.
The remaining candidates follow score order and enter execution only after quota failures.
Static profiles follow their configured order. Audit and review require static profiles with
read-only executors.

Scores start at `0, -2, -4, …` in preference order. Each identity can use its latest eligible
attempt from each of the five most recent distinct tasks in the last 30 days. A successful
execution contributes `+1`, an unclassified execution failure contributes `-1`, and quota and
authentication failures contribute no sample. After reviewing a successful delivery, use
`flow model-feedback` to record `accepted` for another `+4` or `changes-requested` for `-4`.

History is scoped to project, role, profile, Agent, model and reasoning effort. An alias rename
can retain matching history. A different Agent or reasoning setting has separate history.
Older rows with a model ID use their recorded executor as the Agent ID. When reasoning is
unset, PF records the configured executor or provider default. Use `flow run --dry-run --json`
to see the primary, complete fallback order, identity, first-choice chances and sample IDs.

[Multi-model decision design for a future release](docs/engineering/plans/PF模型选型与多模型讨论决议.md)

## Status

- ✅ Twenty-three commands: `scaffold`, `index`, `check-return` v0.1, `doctor` (including D7 gate freshness), `brief`, `score` (v1.1 standard, checklist denominator, evidence coverage), `lesson` (operator home + three-source search, sanitization, list source filter, OP promotion), `handoff`, `review` (change-batch review pack), `project-status` (PF observation v1: read-only multi-project discovery inside authorized roots and stage/batch/run/budget/blocker/receipt/verdict projection with fact values), `scorecard` (scorecard.v1: read-only CLI/MCP dual entry over the frozen contract, bounded scan of real receipts/verdicts/run ledger inside opaque authorized roots; model cards via scorecard-model, lead batch rows via scorecard-lead), `guard` (install/check the default pre-push push guardrail), `push` (clean worktree + applicable gate + review pack/`--now` trail, token and run log), `gate` (report bound to HEAD + run log; `--dry-run` previews without executing), `evidence` (add/list/verify), `log` (run log/statistics), `auto` (status/next/run state machine), `audit` (187-item plan/dimension task book/evidence check), `doc` (document system v1: `doc init` / `doc check`; 9 metadata items, `deprecated` replacement, local Markdown links; **does not check sections**, full rules still follow the starter kit checker), `dispatch` (task book + role boundary + role procedure composed into a dispatch prompt; auditor roles use the auditor procedure), `run` (dispatch by task-package role profile, automatic fallback on quota failure, writes both the quota and agent-runs ledgers), `runs` (read-only query of the agent-runs dispatch ledger: task/role filtering, invalid-line count, human and `--json` output, writes no ledger), `model-feedback` (records a reviewer-confirmed delivery outcome for adaptive routing) (full suite passes `npm run check`)
- ✅ P0-a foundation (2026-10-24): typecheck, CLI argument parsing, two silent bugs, command-level tests
- ✅ P0-b `check-return` v0.1: 10 CR form checks (CR-11 findings, CR-12 actual diff) + DOC-01 doc impact; when a task package lacks `experience.candidates`/`note` / `doc_impact`, stderr appends a search-record/doc-impact warning; when `## 本次发现` is not `无`/`无新增`/`无新增经验` and not the six-field `- field: value` format, stderr appends a format warning (hinting that `lesson add` will fail); when a receipt lacks `## 自决记录` / `## 需要人工复核` or those sections are empty, stderr appends a warning (writing `无` counts as answered; `none` is also treated as empty); none of the four warnings is an error, findings/summary/exit codes are unchanged, old receipts keep working; CR-03/CR-10 remain for human sampling
- ✅ Doc-impact loop (DOCSYS-02): the task package gained an optional `doc_impact`, shape `{update?: string[], note?: string}` — `update` entries must be non-empty repository-relative paths (absolute paths and `..` segments are rejected), `note` is a non-empty string, at least one of the two is required; the field exists but is empty/wrong type -> task package parsing exits 2, and old task packages without the field behave the same. `brief` always renders `## Document impact` (update listed one by one, note shown as an explanation; undeclared prints "not declared" and warns on stderr, exit code unchanged, byte-identical for the same input). `check-return` adds DOC-01: every path in `doc_impact.update` must appear in the receipt's `## 变更文件` (exact comparison after posix normalization); a missing one is an error naming the path, exit 1; note-only produces no finding; an undeclared `doc_impact` only gives a stderr warning (does not change findings/summary/exit code), and existing CR rules are unchanged. Parsing/type validation lives in one place, `src/core/task-package.ts`, and `brief` and `check-return` share the same result; **does not check sections, does no handoff aggregation, adds no MCP tool**
- ✅ Change-batch review pack: `flow review --tasks=<ID[,ID]>` aggregates the receipts of a batch of tasks (one-line result/self-decisions/needs human review/unverified) and the latest gate facts (`ok/head/ranAt` + current / stale / unknown against HEAD), and ends with only the "suggested next step (needs human judgement)" heading; a missing task package/receipt exits 2 and names it, does not fabricate judgement, writes no current time (byte-identical for the same input). `flow handoff`'s Markdown appends "delivery-record self-decisions and needs human review" (only lists delivery records with at least one non-empty section; old records missing both are omitted and counted at the end; the `--json` contract is unchanged)
- ✅ PF observation A1 (PF-OBS-01A1): `flow project-status --root=<dir> --json` returns the frozen `project-status.v1` envelope (`asOf/snapshotId/projects/evidence/diagnostics/nextCursor`). Discovery is bounded (depth/project/entry/doc/file caps; a hit cap reports `scan.truncated` + diagnostics, never silent); same-name projects get distinct ids; worktrees of one repo (matched via the realpath of `git --no-optional-locks rev-parse --git-common-dir`) merge into one project keeping per-tree HEADs; identical task/receipt/ledger blobs across worktrees count once. Reads are an allowlist (`.flow.json`, `*.task.json`, `交付-*.md`, `agent-runs.jsonl`) — symlinks are skipped and never followed, `.env*`/`.local`/credential paths are never opened, nothing is written (verified: workspace digests, git index and status identical). All derived values are facts (`known/unknown/partial/conflict`): a missing ledger is unknown (never 0 runs), exit 0 without a delivered field is unknown delivery, only a fully enumerated empty collection is `known []`; verdicts are located by token scan with `file:line` evidence, receipts and verdicts bind their own `verified_against`. `snapshotId` excludes wall-clock fields so `--limit/--cursor` pages stay bound to content; a stale cursor fails whole (exit 2). Document freshness, GenUI cards and the standalone detail page are still out of scope (A3/A4)
- ✅ PF observation A2 (PF-OBS-01A2): the MCP server registers the read-only tool `flow_project_status`, which transposes to the same `flow project-status --json` — no second copy of any judgement lives in `plugin/mcp-server.mjs`. Input accepts only `root`/`limit`/`cursor` (unknown keys or wrong types return JSON-RPC `-32602` before any process starts; roots never default to the server cwd). Over one fixed content snapshot the MCP envelope deep-equals the CLI envelope (only the wall-clock `asOf`/per-worktree `observedAt` may differ), with byte-identical `snapshotId` and `nextCursor` and the same paging behavior; a bad root or cursor returns the CLI error envelope (`isError`, single block, no stack); the scan leaves the project file digests, `git status` and the git index unchanged, and out-of-root symlinks stay unseen (tests cover both entries)
- ✅ PF observation A4 (PF-OBS-01A4): the standalone-detail adapter `plugin/observatory-detail.mjs` (zero deps, CLI-shaped, never imported at server start) serves document bodies **only** for `(docId, revision, locator)` triples that the live `project-status.v1` index carries over explicit authorized roots: admitted categories plans/tasks/review/architecture (`.md`/`.json`), evidence stays metadata-only (`evidence_metadata_only`), sensitive names are refused (`sensitive_path`), out-of-index ids (`not_indexed`), tampered triples (`docid_mismatch`/`locator_mismatch`) and unlocatable old revisions (`revision_unlocatable`, bounded 25-probe git history lookup) return structured `{ok:false,error}` envelopes with exit 1/2 and no stack. The envelope is clock-free (`observatory-detail.v1`: snapshotId/snapshotStale/retained keys/document/section/body/activeContent) so both entries deep-equal; bodies are returned verbatim with an `inert` render hint (active/external content is flagged, never rewritten or fetched). The MCP server adds the 16th read-only tool `flow_document_body` (lazy spawn of the adapter only on call; a broken adapter localizes to `isError` and other tools keep working), and `skills/project-flow/observatory/` documents the card → lazy detail → retained-keys procedure. **Host GUI acceptance is not in this batch**: no isolated DSH session window was authorized (real credentials/cloud/ports 8787/8812 are red-lined here), and the installed DSH NEXT 2.0.24-next exposes no third-party standalone-detail extension without a host-side bundle install — see `docs/engineering/evidence/PF-OBS-01A4/M4.md` (BLOCKED)
- ✅ scaffold ignores local artifacts + first-task baseline hint (SCAFFOLD-02): `flow scaffold` maintains an append-only managed `.gitignore` block in the target project — with no `.gitignore` it creates one (comment marker + exactly two entries `docs/engineering/evidence/gate-latest.json`, `docs/engineering/evidence/runs.jsonl`; no `.scratch/`, `dist/` or other project-specific paths), and with an existing file it only appends missing entries without overwriting or reordering; when both entries are present (with or without the marker) it changes not a byte; results go into the returned `created` / `appended`, and human output adds one line "append .gitignore (managed block)" when appending (creation is still covered by "create .gitignore", and idempotent runs add no line); running scaffold twice leaves `.gitignore` untouched the second time; `--force` has no effect on it, and the force semantics of README.md/`.flow.json` are unchanged. The generated `docs/engineering/README.md` gains three "before dispatch / close-out" hints: commit the baseline first (`.flow.json` + `docs/engineering/` + task packages/task books) and then let `check-return` use it as `--base`; write the review pack to an ignored directory or outside the repository (committing it makes `as_of` expire); gate artifacts are already excluded by the managed block, so do not delete artifacts to get a clean worktree. Does not change the default gate report/run-log paths and does not commit automatically
- ✅ Default push guardrail (PUSH-01): `flow guard install` writes the built-in POSIX sh hook into the hooks directory git actually reads (0755, idempotent; an existing different hook needs `--force`, backing up `pre-push.bak` first; non-git exits 2), `flow guard status --json` reports installed/outdated/missing/not-git (schemaVersion=1); `flow push` validation order is non-git->2, dirty worktree->1, gate missing/failed/not applicable->1, `--review` and `--now` given together->2, neither->1, `--now` with an empty reason->2, review pack as_of not matching HEAD->1. Before a real push it writes a 0600 token (`<HEAD> <epoch>`, TTL 300s), and after success or failure it removes the token and appends a `command=push` run-log entry. **The default guardrail is not a hard guarantee**: `--no-verify`, an uninstalled hook, `core.hooksPath` and other worktrees can all bypass it; a hard guarantee must come from remote protection or human approval
- ✅ P0-c (2026-10-24): config self-check, task book generation, 16-dimension scoring, lesson feedback and capture
- ✅ P1 (2026-10-25): handoff facts, gate orchestration, evidence capture; the project's own `gate.json` runs end to end
- ✅ P0-d review fixes: single task-package model, score denominator from the checklist, gate report bound to HEAD
- ✅ P1 tool side: evidence coverage/version hash/atomic write/explicit starter kit path/git diff comparison/a real end-to-end run
- ✅ P2 (partial): experience retrieval (`lesson suggest`); RV-11/13/18 contracts and process written into DESIGN §17; **RV-15 JSON contract v1 is frozen** (schemaVersion/error envelope); ledger/multi-project/plugin postponed
- ✅ Starter kit V4.5: role cards ×4, receipt and evidence standard, two-column templates; `docs/kit` synced to `9c7d0d5` (82 files, the checksum list was regenerated); tag `v4.5-2026-10-25` created
- ✅ Starter kit V4.6: generic lessons 015—017 promoted to ACTIVE; `docs/kit` snapshot synced to `2f9877b` (86 files), project config upgraded to v4.6
- ✅ Install mode: after `npm pack` + `npm install` into a temporary project, `flow version --json` runs (Node 24 does not allow stripping TS inside node_modules, so the release package goes through `dist/`)
- ✅ PF observation B1 (PF-OBS-01B1): `flow scorecard --json` and the read-only MCP tool `flow_scorecard` expose the frozen `scorecard.v1` envelope over real scanned material — receipts (`交付-*.md`, audit receipts), lead/audit verdicts (`docs/engineering/review/审查*.md`), the run ledger (`agent-runs.jsonl`, old and new row shapes) and task packages, inside host-injected authorized roots only (`FLOW_SCORECARD_ROOTS=id=path,…`; `--root`/`roots` take opaque ids, paths and extra parameters exit 2 / `-32602` without a stack, never the cwd). Both entries share one implementation (`src/core/scorecard.ts` + `src/commands/scorecard.ts` delegating to the accepted `scorecard-model`/`scorecard-lead` projections): under a fixed `asOf` the MCP output deep-equals the CLI output, and over the frozen events material the complete envelope deep-equals the FIX gold sample (byte-stable `snapshotId`). A project's `docs/engineering/scorecard/events.json`, when present, is its canonical frozen input; otherwise the entries are scanned. Ingestion guards close the M/L audit P3 checklist before data reaches the frozen modules (runId+attempt dedup, managed-only timeout, estimated-cost isolation from actuals, canonical UTC window times, first-verdict flags aligned to earliest-at, unattributed-batch fit reviews kept visible); counts without a machine-readable source stay unknown, never 0. The scan writes nothing (verified by before/after tree digests); `FLOW_SCORECARD_DISABLE=1` withdraws only the scorecard entries and keeps the A2 `flow_project_status` path working (rollback point of the 56 plan)
- ✅ DSH integration: `plugin/mcp-server.mjs` provides 17 read-only + 4 safe-write MCP tools (writes preview first, then execute after `confirm`); `flow_lesson_suggest` merges operator + project by default, `include_kit` (equivalent to CLI `--include-kit`) also searches the generic library, `flow_check_return` / `flow_brief` pass CLI stderr warnings through as a second content block (the first block is still the parseable JSON report / task book Markdown), `flow_project_status` returns the same `project-status.v1` projection as `flow project-status --json` (explicit roots only, read-only), `flow_document_body` (PF-OBS-01A4) lazily spawns `plugin/observatory-detail.mjs` for indexed-triple document bodies only, and `flow_scorecard` forwards to `flow scorecard --json` with the §二 request surface (roots/role/window/asOf/cursor only, opaque root ids, read-only); `skills/project-flow/SKILL.md` documents the process and `skills/project-flow/observatory/` the card/detail procedure. Configuration in `plugin/README.md` (that file lists 17 read-only tools)
- ⚠️ DSH page: the `dsh-plugin/` page plugin code was deleted on 2026-10-26 (it once broke `ui-conversation` web boot); do not reintroduce it — DSH integration goes only through MCP + skill
- ⏳ Next: `auto run` (full one-shot flow); write operations still confirmed by an agent/terminal; real scenarios for `ledger`/multi-project

## Build and install

```bash
npm run check        # development: typecheck + tests running from source
npm run build        # release package: tsc compiles to dist/
npm pack             # prepack builds automatically; the artifact contains only dist/
```

Development still runs `node src/cli.ts` directly; in install mode the bin points to `dist/cli.js`.

## Experience loop

Field discovery (delivery record `## 本次发现`, six fields `- field: value`) -> `lesson add` captures it into the experience ledger -> `lesson suggest` offers candidates by role/path/tag -> `lesson promote` generates a starter kit promotion proposal (does not write the starter kit) -> the next task's `brief` injects candidates (the main session adds/removes them).

- **Operator home**: `FLOW_HOME` takes precedence explicitly (leading `~` is expanded); when unset, `~/.project-flow` is used; it must be an absolute path — an empty value/relative path exits 2 and names the variable. The operator experience ledger is fixed at `$FLOW_HOME/experience/ledger.md`, IDs start at `OP-001`; `lesson add` writes there by default, and the directory and header are created on first capture.
- **Three-source experience domain**: `operator` (cross-project operator ledger), `project` (project ledger `L-xxx`), `kit` (starter kit `06-通用经验`). `lesson suggest` merges operator + project by default, and `--include-kit` adds the starter kit; entries carry `source=operator|project|kit`, merged by score (ties: operator -> project -> kit), `--limit` applies after merging, and a missing operator ledger is not an error (JSON carries `operator` status); a corrupt/unreadable operator ledger exits 2 as a read error (same as the project ledger). `lesson list --source=operator|project|all` (default all) labels each entry's source; `lesson promote --id=OP-001` marks the proposal "operator experience ledger/cross-project evidence", and `--id=L-001` still reads the project ledger.
- **Operator capture sanitization**: before writing to the operator ledger by default, scan the six receipt fields for absolute paths, Windows drive-letter paths, IPv4 (except 127.0.0.1), emails, non-localhost URLs, and 16+ character hex/UUID; hits are listed one by one and exit 1, and `--allow-unsafe` overrides explicitly and prints "unsanitized, needs review". `--to=project` keeps the old behavior and does no scan.
- **Generic library retrieval**: `lesson suggest --include-kit` also searches the `.flow.json` `kit.path/06-通用经验/README.md` entry table; entries carry `source=kit`, and three-source candidates merge by score. When the generic library is unconfigured/the directory/README is missing or no entry parses, stderr warns and `--json` carries `kit.state/reason`, never silently "no matches".
- **Search record**: the task package `experience` may add `note` to record the three-source search conclusion; `brief` first renders `### Search record` under `## Experience`, then lists candidates/rejected. With no candidates but a `note`, it writes "no candidates injected" rather than only "no matches".
- **Shared criterion**: whether the task package `experience` has a record (`candidates`/`rejected`/`added` any non-empty array, or `note` non-blank) is decided by `hasExperienceRecord` in `src/core/experience.ts`; `brief` passes the parsed object and `check-return` the raw JSON, and there is only one criterion. `brief` before dispatch and `check-return` at receipt time each append a stderr warning for a wholly empty record; still exit 0 and the task book is emitted as usual, and the warning is not written into the Markdown; exit codes, findings and summary are unchanged.
- **Findings six fields**: `check-return` adds a format hint for `## 本次发现` — when the content is not `无`/`无新增`/`无新增经验` and not the six fields `- field: value` (`触发信号` / `一句话结论` / `证据` / `适用范围` / `失效条件` / `复核日期`, one per line, either colon accepted), stderr appends a warning hinting that `lesson add` will fail; findings/summary/exit codes are still unchanged. `lesson add` only captures six-field lines; a numbered list, a missing field or an empty value exits 1.
- **MCP equivalents**: `flow_lesson_suggest` with `include_kit:true` equals CLI `--include-kit` (the first JSON content block carries `includeKit/kit` and `source`); the CLI stderr warning from `flow_check_return` is in the second content block while the first is always the JSON report; likewise for `flow_brief`, whose first block is the task book Markdown and second block the raw warning; `flow_project_status` takes only `root`/`limit`/`cursor`, spawns the same `flow project-status --json`, and deep-equals the CLI envelope over one content snapshot (only the wall-clock `asOf`/`observedAt` may differ; `snapshotId`/`nextCursor` byte-identical), never defaulting to the server cwd.

## Fixed (2026-10-24)

- `index <dir> --check` without `--out` no longer passes silently — it exits 2 and names what is missing;
- the space-separated form `--kit <path>` now works; an invalid path no longer silently falls back to the default starter kit;
- `tsc --noEmit` is wired in, and illegal CLI arguments uniformly exit 2 without printing a stack trace.

## Tests

```bash
npm run check                    # typecheck + all tests
node --test tests/*.test.ts      # tests only
```
