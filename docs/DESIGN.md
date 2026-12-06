---
title: project-flow design document
doc_type: design
maintenance_mode: manual
status: active
owner: maintainer
audience: developers + agent
source_of_truth: this file (design and decisions); implementation follows src/ and tests
last_verified: 2026-12-04
verified_against: not-version-bound
---

# project-flow design document

> Version: v0.35 · 2026-11-01 · Status: **the single current design entry point**
> This document merges and replaces the six v0.1 drafts (MRD / PRD / CAPABILITIES / DECISIONS / TASK-SCHEMA-DRAFT / REUSE-harden-scan).
> Old decisions D1—D10 are kept in §9; the original text is backed up in `/tmp/project-flow-docs-20261024-2114/` (a temporary directory the system may clean up).

---

## 0. One-page overview

| | |
|---|---|
| **What it is** | A command-line tool that lands the starter kit's rules in a concrete project; it manages **process evidence**, not business code |
| **What it is not** | It does not write rules, make judgements, or build a UI/model/service |
| **Three layers** | Starter kit (policy) → this tool (enforcement) → DSH plugin (delivery) |
| **Where it stands** | Seventeen commands ✅ (scaffold/index/check-return/doctor/brief/score/lesson/handoff/review/guard/push/gate/evidence/log/auto/audit/doc), full test suite passing (`npm run check`); V4.5 tagged, V4.6 snapshot synced; JSON contract v1 frozen; a real dogfood run completed; the release package prepacks dist and install mode is verified; DSH MCP (17 read-only + 4 safe-write; `flow_lesson_suggest` supports `include_kit`, `flow_check_return`/`flow_brief` pass warnings through, `flow_project_status` and `flow_scorecard` share the CLI projections, `flow_document_body` lazily spawns the indexed-triple detail adapter) and the `project-flow` skill are available, **the page plugin stays stopped**; Node ≥24 runs TS directly; **Git repository** (`main`) |
| **Next** | `auto run` (one-shot flow) and write-tool confirmation; `ledger`/multi-project/page plugin wait for real scenarios |
| **Three risks** | ① Cross-platform/real huge repositories unverified; ② the DSH page plugin is incompatible with the current `ui-conversation` and stays stopped; ③ `auto run` can now advance continuously on this machine, but unattended operation/failure recovery is still unverified |

---

## 1. Positioning and boundaries

### 1.1 Three-layer relationship

```
Starter kit (rules: red lines/templates/standards/role cards)
   │  only path + version are referenced (recorded in .flow.json)
   ▼
project-flow (enforcement: scaffold, generate indexes, score, orchestrate gates, check receipts)
   │  reuses commands, does not rewrite logic
   ▼
DSH plugin (delivery form, not started)
```

**Policy lives in the starter kit, enforcement lives here, delivery lives in the plugin.** Rules change in one place in the starter kit and the tool follows; a tool crash affects neither the rules nor the project repository.

### 1.2 Three lines of responsibility

1. **Judgement is not delegated**: whether a red line is hit, how many points each item gets, whether it can be accepted → human/agent.
2. **Single source of rules**: the authority is always the starter kit (`.flow.json` records path + version); `docs/kit/` in the repository is a **read-only snapshot**, for reading and verification only, and must not be modified in place; a parse failure is an error, **with no fallback to defaults**.
3. **Facts are not generated**: evidence content stays in the project; the tool only organizes it.

### 1.3 Explicitly not done

- Do not write rule text or edit rules (change rules in the starter kit);
- No web UI, accounts, server or database;
- No model, no network;
- No "AI auto-fix" (generating a suggestion ≠ judgement);
- Do not generate empty content that "looks done".

### 1.4 Success measures (within 6 months)

| Metric | Now | Target |
|---|---|---|
| Time for a new project to start | half a day | ≤10 minutes (one command) |
| Factual part of the handoff file | 30—60 minutes of manual writing | 0 manual writing; humans add judgement only |
| Task book distribution | 12 hand-written copies, 7 fields repeated 12 times | one command, same input same output |
| Receipt checking | the main reviewer's eyes; 12 copies with 4 edits | machines catch form errors first; humans sample conclusions |
| Rule drift | possibly two copies in the project | change one place in the starter kit |

---

## 2. Status (2026-10-24)

### 2.1 Code

> Line counts follow the source: do not copy line counts into docs (they once went stale when `cli.ts` grew from 1288 to 1530). `npm run docs:check` validates stable invariants such as the version.

| File | Role |
|---|---|
| `src/cli.ts` | argument parsing, command dispatch, JSON contract, exit codes |
| `src/version.ts` | single source of the tool version (synced with `package.json`) |
| `src/commands/scaffold.ts` | lay out directories, write `.flow.json`, generate README, append the managed `.gitignore` block |
| `src/commands/index.ts` | scan first-level directories, generate a two-column index table |
| `src/commands/check-return.ts` | read task package/receipt, actual diff, inject file facts |
| `src/commands/doctor.ts` | config/starter kit/directory/index self-check |
| `src/commands/brief.ts` | read task package/role card, `--out` |
| `src/commands/score.ts` | read evidence/standard/checklist, hashes, default paths |
| `src/commands/lesson.ts` | add/list/suggest/promote, locks, atomic writes |
| `src/commands/handoff.ts` | git/project facts, `--out`; scans two receipt sections (Markdown only) |
| `src/commands/review.ts` | read task packages/receipts, aggregate gate facts, `--out` |
| `src/commands/doc.ts` | `doc init` idempotently scaffolds the skeleton; `doc check` reads the managed list and validates metadata/replacement/links |
| `src/core/doc-system.ts` | document-system pure functions: config parsing, front matter, 9 metadata items, local link extraction |
| `src/commands/gate.ts` | config execution, stop on failure, report bound to the run log |
| `src/commands/evidence.ts` | add/list/verify, sha256, atomic index write, overwrite rollback |
| `src/commands/run-log.ts` | run-log IO: append, read, prune |
| `src/core/agent-runs.ts` | shared dispatch-ledger parser and reader, including the optional configured model identity |
| `src/commands/agent-runs.ts` | read-only dispatch-ledger query: filter, reverse order, human rendering |
| `src/core/model-routing.ts` | recent task observations and deterministic candidate weights |
| `src/commands/model-feedback.ts` | resolve the successful attempt and publish one review per run |
| `src/commands/auto.ts` | state machine: config/task/brief/receipt/check-return/gate/evidence/handoff |
| `src/core/audit.ts` | checklist items, the 187-item plan, evidence validation, task book |
| `src/commands/audit.ts` | IO and orchestration for init/brief/check/score |
| `src/core/lock.ts` | generic file lock: wait, stale detection, token release |
| `src/core/run-log.ts` | run records, parsing, filtering, statistics, pruning (pure functions) |
| `src/core/*.ts` | pure functions: config/task-package/checklist/atomic/frontmatter/sections/glob/task/receipt/rules/findings/brief/standard/score/lesson/handoff/review/gate/evidence/lock/run-log/doc-system |
| `src/kit.ts` | starter kit path (FLOW_KIT), version reading |
| `scripts/*.mjs` | doc validation, dependency check, backup, restore drill |
| `tests/*.test.ts` | unit + CLI + e2e; see coverage with `npm run test:coverage` |

### 2.2 Time and build conventions

- Time: `ranAt` / run-log `ts` use ISO-8601 UTC; an evidence filename's `date` is local-timezone `YYYY-MM-DD`, used only for naming, not for cross-node ordering.
- Version: `src/version.ts` is the only source and `package.json` must match (`npm run docs:check` validates); `npm run build` writes `dist/build-info.json`, and `version --json` returns `build` when it exists.
- Ledger: `docs/engineering/evidence/runs.jsonl` is append-only and keeps 500 entries by default; `flow log prune` prunes manually.

### 2.3 Test coverage (based on `npm test`)

Function level (12):

1. scaffold lays out directories, records the version, and does not copy rule text;
2. scaffold is idempotent (skips existing files, `--force` overwrites);
3. scaffold target has no `.gitignore`: create a managed block with exactly the two gate artifacts;
4. scaffold with an existing `.gitignore`: append only missing entries, existing content kept byte for byte at the front;
5. scaffold has the marker block but is missing one entry: add only the missing entry, without duplicating existing entries or the marker;
6. scaffold has both entries (no marker): the original file is byte-identical;
7. scaffold twice: the second run does not touch `.gitignore`;
8. scaffold `--force`: `.gitignore` stays append-only, README is overwritten as before;
9. the project README generated by scaffold contains the three "before dispatch / close-out" hints;
10. index scan: excludes README, sorts by filename, falls back to the filename when H1 is missing;
11. index rendering: two columns, pipe escaped;
12. index `--check` finds inconsistency, consistent after `--write`.

Command level (8, `tests/cli.test.ts`):

- C1 `index --check` without `--out` → exit 2, stderr names `--out`;
- C2 `scaffold --kit <nonexistent>` (space form) → exit 2, target directory is not created;
- C3 unknown flag → exit 2;
- C4 `--write` and `--check` are mutually exclusive → exit 2;
- C5 `version` → 0;
- C6 valid `--kit=<path>` → 0, directory created;
- C7 `--check` after `--write` → 0;
- C13 `scaffold` appending to an existing `.gitignore`: prints "append .gitignore (managed block)"; prints nothing when idempotent; does not falsely report an append when creating.

check-return (CLI + core rules):

- Each of the 10 CR rules has a negative fixture, and a bad fixture hits only its own rule; DOC-01 has missing/normalization/note-only/old task package/glob counterexamples;
- three bypass regressions: green-before-red → CR-06, `DONE(...)` → CR-07, symlink outside the repository → CR-05;
- CR-11: missing `## 本次发现` / empty section → error, "无"/"无新增"/"无新增经验" → passes; EXP-01 and CR-11 resolve that section by **exact** level-2 title only (`## Findings` and suffixed headings do not answer for it);
- CR-12 (`--base`): actual changes ⊆ declaration; an omission → error, a surplus declaration → warning;
- glob boundaries (`*` does not cross `/`, `**` crosses directories, `?` matches one character);
- input errors (missing argument, bad JSON, no front matter, bad `--repo`, extra positional argument) → exit 2 without a stack trace;
- `--json` shape and exit codes.

P0C (130):

- **doctor 29**: `config` contract + D1—D6, `--fix`, `--json`, exit codes;
- **brief 29**: task package parsing/rendering, determinism, experience top-3, role card, `--out`/`--force`;
- **score 81**: standard parsing (v1.1's four grade forms, contiguous ranges, decimal cap; v1.0 compatible), checklist parsing/fixed denominator, IDs outside the checklist, missing items, N/A, evidence pointers and coverage, version blocking, standard/checklist hashes, cap, grade boundaries, bad evidence;
- **lesson 30**: "findings" six fields, dedupe/ID, `list --json`, `promote`, `--out`.
- **P1 27**: handoff 9 (facts/unverified/non-git/`--out`/`--json`), gate 9 (all pass/stop on failure/config error/report), evidence 9 (add/same name/force/date/corrupt index).
- **P0-1 12**: shared task-package parsing 6 (flat/old nested/conflict/type error), command level 6 (run brief + check-return on the same task.json).
- **P0-3 8**: report bound to HEAD/worktree hash/config hash/version/time; handoff current/stale/unknown; self-reference exclusion.
- **P1B 18**: atomic write/lock/no kit means no directory created/env and flag precedence.
- **P2A 14**: lesson suggest query-word splitting/hit reason/limit/no hit/corrupt ledger/read-only.
- **P2C 16**: JSON success schemaVersion/array and single-entry wrapping/error envelope/human-mode regression.
- **DOGFOOD 1**: `version --json` success shape; the real seven-step case is in `docs/engineering/tasks/DOGFOOD-01.task.json` and the delivery receipt.
- **AUTO 5**: status finds the task/brief todo; next generates the task book then waits for the receipt; a missing receipt stops without fabricating; invalid task package error envelope; run advances continuously and stops at a missing receipt.
- **AUDIT 5**: init 187 items/16 dimensions and the unverified skeleton; brief dimension G; check unknown ID/invalid score/score without evidence; strict missing exits 1; score reuses the existing scoring.
- **PLUGIN 2**: MCP protocol initialize/tools/list (read-only tool set); tools/call flow_version.

- **DOCSYS 38**: config missing/invalid/empty list/out of bounds/missing/not `.md`; the 9 metadata items missing and empty, three enum groups, dates, active current-state/contract placeholders, deprecated replacement target; fenced/inline code and external links ignored, relative paths resolved against the file's directory, empty target and images; `--json` shape/exit codes/byte-identical for the same input; `init` idempotent/skips/does not manage existing documents; 6 dogfood documents in this repository; `gate --dry-run` two steps.
- **DOCSYS-02 22**: `doc_impact` valid (update/note/both), old task packages unchanged, empty object/empty array/bad type/blank entries, absolute path/drive letter/UNC/`..` segment, parse determinism; `brief` renders update/note, note-only, undeclared and default warning, byte-identical for the same input, bad field exit 2; DOC-01 missing names each item, posix normalization, note-only, old task packages, glob does not stand in; `--json` shape/summary/exit codes unchanged; the cross-entry case running brief and check-return on the same task.json.

**Still uncovered**: CR-03/CR-10 (human sampling), Windows/Linux, a real large-repository dogfood, long-running concurrency stress.

### 2.4 Engineering facts

- Node **v24.14.1**, `process.features.typescript === 'strip'` (runs `.ts` natively), `engines >=24`;
- Dev dependencies: `typescript@7.0.2`, `@types/node@24.19.2`; `dependencies` is empty; no lint/formatting tool;
- **Git repository** (`main`), HEAD `a4df2c2`; the worktree holds the uncommitted DOCSYS-01 + DOCSYS-02 batch changes;
- `.flow.json` is laid out by `scaffold`; `doctor` (required reading), `brief` (finds the role card) and `score` (finds the standard) read it;
- `npm run check` = `tsc --noEmit` + `node --test`, currently 558/558 all green; `npm run test:coverage` thresholds are 88/68/94 (CI on Linux skips 2 macOS cases, leaving 2pt of margin on the branch threshold);
- `docs/kit/`: the starter kit **read-only snapshot** re-synced to `2f9877b` (v4.6: generic lessons 015—017, third proposal batch; content includes metric standard v1.1; 86 files, `SNAPSHOT.sha256` regenerated);
- `docs/engineering/`: this project's own engineering documents (tasks/evidence/ledger/review);
- The starter kit's default path is hard-coded in `src/kit.ts`, and the version comes from parsing the `## V4.x` heading of `版本说明.md`.

---

## 3. Tech stack

### 3.1 Chosen stack (kept)

| Decision | Reason | Rejected alternative |
|---|---|---|
| Node + TypeScript, native type stripping | no build, no source maps, fast startup | `tsx`/`ts-node` (more dependencies), tsc build output (an extra step) |
| **Zero runtime dependencies** | simple supply chain, auditable, a single readable file | commander / yargs / zod (capabilities unused, cost is a dependency) |
| `node:test` | built in, sufficient | Jest / Vitest (heavy) |
| No build | `node src/cli.ts` just runs | bundler (no benefit at present) |
| TypeScript 7.0.2 + `@types/node` 24 | TS7 is the current npm latest (native compiler); `@types/node` matches Node 24's major version | not locking 5.x: the task did not specify it and TS7 is latest |

### 3.2 Three corrections (2026-10-24)

**① `engines`: settled on `">=24"`.** Type stripping is on by default from v22.18, but to align with `@types/node@24` and the local Node 24, 24 was chosen (the other option the design originally allowed). Cost: Node 22.18—23 is no longer declared supported.

**② Type checking is wired in.** Dev dependencies `typescript@7.0.2` + `@types/node@24.19.2` (still zero runtime dependencies), scripts `typecheck` / `check`; `tsconfig` adds `"erasableSyntaxOnly": true` and `"types": ["node"]` (since TS7 `types` defaults to `[]`, so `@types` is no longer included automatically). `npm run check` is currently 182/182 green.

**③ `bin` is added and verified.** Development mode `"flow": "src/cli.ts"`; release package `"bin": { "flow": "dist/cli.js" }`, `prepack` compiles with `tsc -p tsconfig.build.json` (`rewriteRelativeImportExtensions`), and `files` contains only `dist`. `npm pack` + `npm install` into a temporary project then `flow version --json` has been verified; Node 24 does not allow stripping `.ts` directly inside `node_modules`, which is why the release package must go through `dist/`.

### 3.3 Explicitly not introduced

- commander / yargs: `node:util.parseArgs` is enough;
- build tools / bundlers: dist is not needed;
- a full YAML parser: front matter holds flat key-values only, twenty lines are enough;
- ESLint / Prettier: wait until real style problems appear;
- JSON Schema libraries: fields are fixed, a hand-written minimal validator is more controllable.

---

## 4. Architecture

### 4.1 Target layering

```
src/core/       pure functions: schema validation, front matter parsing, rule checks, Markdown rendering
src/commands/   IO and orchestration only
src/cli.ts      arguments, output format, exit codes only
```

At present there are only `commands` + `cli` + `kit`; **that is enough for now, do not refactor early**. Add `core/` when writing `check-return` (7—10 checks): one file and one counterexample per rule.

### 4.2 Data flow of one command

```
argv → parseArgs → command table → loadConfig(.flow.json) → execute(core)
     → result / findings → formatter(human | json) → exitCode
```

### 4.3 Output contract

| Channel | Content |
|---|---|
| stdout | results (tables, task book, findings) |
| stderr | diagnostics, warnings, error reasons |
| Exit code | `0` pass · `1` violation (check failed/index inconsistent) · `2` usage or config error |

With `--json`, stdout emits exactly one JSON object:

```jsonc
{
  "command": "check-return",
  "ok": false,
  "summary": { "errors": 2, "warnings": 1 },
  "findings": [
    {
      "rule": "CR-03",
      "severity": "error",          // error | warning | info
      "message": "criterion A4 has no conclusion",
      "path": "docs/engineering/tasks/交付-AUD24-T11.md",
      "line": 42,
      "hint": "add A4's pass/fail and evidence to the acceptance table"
    }
  ]
}
```

### 4.4 Error model

A uniform `FlowError { code, message, hint, path? }`; the CLI top level catches it and prints "reason + path + fix"; only `--debug` prints a stack trace. Never throw an `Error` stack trace at the user.

### 4.5 Config and starter kit contract

**Priority (no fallback)**: `--kit` > `FLOW_KIT` > `.flow.json`'s `kit.path` > error.

The starter kit path is centralized in one place, `src/kit.ts`, and not scattered. The long-term plan is a `kit.json` at the starter kit root (version + directory mapping) that the tool alone recognizes; for now it can be hard-coded, but it must be **in this one place only**, and an unreadable path is an error.

`docs/kit/` in the repository is a read-only snapshot, **the tool does not read it** — it is only for humans/sub-agents to read; the authoritative path is always `.flow.json`'s `kit.path`. Snapshot-vs-source consistency is checked by `SNAPSHOT.sha256`, not by verbal claims.

### 4.6 Pure-function boundary

Each `check-return` rule is written as `(context) => Finding[]`, does not read files, print or exit; IO is injected by the command layer. This way rules can be unit-tested and later called directly by a DSH plugin.

---

## 5. Command contract

| Command | Status | One line | Exit code |
|---|---|---|---|
| `scaffold` | ✅ | Lay out the project skeleton and record the starter kit version | 0 / 2 |
| `index` | ✅ | Generate a "file + title" index that can be checked for drift | 0 / 1 / 2 |
| `check-return` | ✅ v0.1 | Check a delivery receipt against the task contract (form only) | 0 / 1 / 2 |
| `brief` | ✅ v0.1 | Generate a task book from a task package (role card/lessons optional) | 0 / 2 |
| `doctor` | ✅ v0.1 | Self-check config, starter kit version, directory conventions, index | 0 / 1 / 2 |
| `score` | ✅ v0.1 | Compute only the 16-dimension weights and cap | 0 / 1 / 2 |
| `lesson` | ✅ v0.1 | Experience feedback, capture and promotion proposals | 0 / 1 / 2 |
| `handoff` | ✅ v0.1 | The factual part of the handoff file (Markdown appends two receipt sections) | 0 / 2 |
| `review` | ✅ new | Change-batch review pack: receipts of a batch of tasks + gate facts aggregated | 0 / 2 |
| `guard` | ✅ new | Install/check the local pre-push default guardrail (not a hard guarantee) | 0 / 1 / 2 |
| `push` | ✅ new | Push under the default guardrail: clean worktree + applicable gate + review/`--now` trail | 0 / 1 / 2 / git exit code |
| `gate` | ✅ v0.1 | Gate orchestration (does not implement checks) | 0 / 1 / 2 |
| `evidence` | ✅ v0.1 | File evidence and register sha256 | 0 / 1 / 2 |
| `doc` | ✅ new v1 | Document system minimal version: `init` scaffolds the skeleton; `check` validates 9 metadata items, replacement targets and local links (does not check sections) | 0 / 1 / 2 |
| `dispatch` | ✅ new | Compose task book + role boundary + executor procedure into a pasteable dispatch prompt | 0 / 2 |
| `run` | ✅ new | Pick a profile by task `role` and call the executor; fall back on quota failure, writing the quota/agent-runs ledgers | 0 / 1 / 2 |
| `runs` | ✅ new | Read-only query of the `agent-runs.jsonl` dispatch ledger: filter, invalid-line count, human/JSON | 0 / 2 |
| `model-feedback` | ✅ new | Record one reviewed outcome for a successful dispatch | 0 / 2 |
| `project-status` | ✅ new (PF-OBS-01A1) | Read-only PF observation `project-status.v1`: discover `.flow.json` projects in explicit authorized roots, project stages/batches/runs/budget/blockers/receipts/verdicts as fact values | 0 / 2 |
| `scorecard` | ✅ new (PF-OBS-01B1) | Read-only `scorecard.v1` envelope (CLI/MCP dual entry): bounded scan of real receipts/verdicts/run ledger in opaque authorized roots; model cards + lead batch rows via the accepted M/L projections; unknown never 0; no scores/rankings/weights | 0 / 2 |

### 5.1 `scaffold` (implemented)

- Input: target directory, `--name`, `--kit` or `FLOW_KIT` (one of the two, **no built-in personal path**), `--force`.
- Output: `README.md`, `docs/engineering/README.md`, `.flow.json`, `docs/engineering/{tasks,evidence,ledger}/`, and the managed block in `.gitignore`.
- `.gitignore` (**append-only, `--force` does not overwrite**): when the file does not exist, create a managed block (comment marker + exactly two entries, `docs/engineering/evidence/gate-latest.json` and `docs/engineering/evidence/runs.jsonl`; do not write project-specific paths such as `.scratch/` or `dist/`); when the file exists, only append missing entries without overwriting or reordering existing content; when both entries already exist (with or without the marker) change not a byte; when only one is missing add only that one, without duplicating existing entries, and without adding the marker again if it is present. Run scaffold twice and the second run does not touch `.gitignore`.
- Returns: `created` (created in this run, including a newly created `.gitignore`), `appended` (a `.gitignore` that gained missing entries in this run), `skipped` (existing and unchanged; `.gitignore` does not go here because it is not affected by `--force`).
- Human output: creation prints "create <file>"; appending the managed block to an existing `.gitignore` prints one line "append .gitignore (managed block)"; when both entries exist and nothing changed the append line is not printed (`src/cli.ts` adds only this line).
- The generated `docs/engineering/README.md` carries the three "before dispatch / close-out" hints: commit the baseline first (`.flow.json` + `docs/engineering/` + task packages/task books) and have `check-return` use it as `--base` (do not use `--base=HEAD` before the setup is committed); write the review pack to an ignored directory or outside the repository (committing it makes `as_of` expire); gate artifacts are already excluded by the `.gitignore` managed block, so do not delete artifacts to get a clean worktree.
- Criterion: repeated runs do not overwrite (`--force` overwrites; `.gitignore` is the exception and always append-only); an invalid/unspecified starter kit → exit 2 and the target directory is not created.
- Not done: does not create a Git repository, install dependencies, copy rule text, or change the default paths of the gate report/run log.

### 5.2 `index` (implemented)

- Input: directory, `--out`, `--write`, `--check`, `--exclude`.
- Output: a two-column Markdown table; the title is the first H1, falling back to the filename, with `|` escaped.
- Criterion: `--check` and the target file differ → exit 1.
- Old bug fixed: `--check` without `--out` now exits 2 (see §10.1).
- Not done: does not parse front matter, recurse, or fabricate summaries.

### 5.3 `check-return` (v0.1 implemented)

- Input: `--task=<task package.json>` + `--receipt=<delivery.md>` + optional `--repo` (resolution root for file:line, default cwd) + optional `--base=<ref>` (compare with the actual diff) + `--json`.
- Task package: **top-level flat model** (see §6.2); old `access`/`review` are still readable, but stderr gives a migration warning and the top level wins.
- Checks: CR-01/02/04/05/06/07/08/09/11 (see §7); add CR-12 when `--base` is given; also DOC-01 (`doc_impact` document impact); CR-03/CR-10 stay for human sampling.
- Document impact (DOC-01): every path in the task package `doc_impact.update` must appear in the receipt `## 变更文件`, compared **exactly** after posix normalization on both sides (declaring `docs/**` cannot stand in for a specific document); a missing one reports a `rule=DOC-01` error per item and names the path, exit 1; `note-only` and an absent `doc_impact` produce no finding (the latter also adds a stderr warning: DOC-01 has no list to check). `doc_impact` parsing/type validation lives only in `src/core/task-package.ts` (see §6.2), and `brief` and `check-return` share the same parse result instead of each writing one.
- Experience search record: when the task package `experience` record is empty — `candidates`/`rejected`/`added` all missing or empty arrays and `note` missing or blank — stderr appends one warning; any non-empty field counts as a library lookup (even when all candidates are rejected) and does not warn. The criterion is maintained only in `hasExperienceRecord` in `src/core/experience.ts`: `brief` passes the parsed object and `check-return` the raw JSON, and both entry points share the same judgement. It is not a CR rule and does not change findings/summary or exit codes.
- Findings format: when the exact `## 本次发现` section is not "无"/"无新增"/"无新增经验" and does not satisfy the six fields `- field: value` (`触发信号`/`一句话结论`/`证据`/`适用范围`/`失效条件`/`复核日期`; one field per line, either colon accepted), stderr appends a warning hinting that `lesson add` will fail and offering the "write 无新增 when there is nothing new" exit. This reminder likewise does not go into `findings`, does not change `summary` or the exit code, and complements CR-11 (which only checks that the section exists and is non-empty).
- Two self-check sections: when the receipt lacks `## 自决记录` / `## 需要人工复核`, or the section is empty (only blank lines/subheadings/placeholders), append one stderr warning each; content of "无"/"无新增" counts as answered and does not warn. The criterion converges in `extractReviewSections` in `src/core/receipt.ts`, shared by `review` and `handoff`; old receipts do not become errors because of it, and `findings`/`summary`/exit codes are unchanged.
- When not doing a diff (no `--base`), stderr explicitly warns "scope limited" and does not pretend the actual changes were verified.
- Fact source: **declaration mode** — the backticked paths in the receipt `## 变更文件`; git diff mode is not implemented.
- Output: human-readable, one finding per line + a summary; `--json` outputs `{ok, summary, findings}`.
- Exit codes: 0 no error / 1 errors / 2 usage, read, JSON or front matter parsing failure.
- Safety boundary: `file:line` is bounded by the realpath of `--repo`; files outside are not read; symlinks cannot escape.
- Not done: does not judge whether conclusions hold; checks **form** only.

### 5.4 `brief` (v0.1 implemented)

- Input: `--task=<task package.json>`; `--role-card` optional (default: find `<kit>/08-角色卡/<role>.md` by `role`, warn only when not found); `--out` (overwriting needs `--force`).
- Task package: shares the top-level flat model with `check-return` (§6.2); the old nested form gives a migration warning and is not converted.
- Output: a Markdown task book in a fixed order (front matter → basic info → goals/non-goals → work items → acceptance criteria → pre-work self-check → experience → document impact → role card → red lines → output schema → verification plan → delivery method).
- Document impact: when the task package `doc_impact` has `update`, render `- Needs update: `path`` one by one; when it has `note`, render `- Note: …`; when undeclared, the body says `not declared` and stderr appends a warning (the task book is still generated, exit 0, byte-identical for the same input; the warning is not written into the Markdown). It shares the parse result of `src/core/task-package.ts` with `check-return`'s DOC-01.
- Experience: the task package supplies the `experience.note` search record and candidates, at most 3 (truncated with a warning beyond that); with a note, render `### Search record` first, then list candidates; with no candidates but a note, write "no candidates injected."; only when both are absent write "no match". When `experience`'s `candidates`/`rejected`/`added` are all empty arrays and `note` is missing or blank, stderr appends a "missing search record" warning (a reminder before dispatch); still exit 0, the task book is generated as usual, and the warning is not written into the Markdown.
- Criterion: same input, byte-identical output; no current time written; `verified_against` comes only from the task package.
- Not done: does not split tasks, decide who to dispatch to, or search the experience library automatically (the main session runs `lesson suggest`); the exit 2 for a starter kit version mismatch is `doctor`'s job, not this command's.

### 5.5 `doctor` (v0.1 implemented)

- Input: `--dir` (default cwd), `--check-index=<dir>:<file>` (optional), `--fix`, `--json`.
- Checks: D1 config readable; D2 starter kit directory/version notes readable; D3 version consistent (**warning only**); D4 the three engineering directories; D5 the review directory (warn); D6 index consistent (optional); D8 operator home/experience ledger (a missing ledger only warns, no directory is created).
- `--fix`: only creates `docs/engineering/{tasks,evidence,ledger}`; writes no file and creates no review directory.
- Exit codes: 0 no fail / 1 a fail / 2 usage, config parsing, read errors.
- Not done: does not auto-fix the version or auto-generate the index.

### 5.6 `score` (v1.1 adapted, denominator from the checklist)

- Input: `--evidence=<evidence.json>`; `--standard` optional (default: the kit standard from `.flow.json`); `--checklist` optional (default: the kit's `07-基准/基准-软件工程审计清单-v1.0.md`); `--json`.
- Standard: parse the version, 16 dimension weights (sum = 100), the grade table (v1.1's `95 ≤ score ≤ 100` / `88 ≤ score < 95` / `score < 68`, which must contiguously cover 0—100), and the cap value (decimals supported, e.g. 67.9); failure → exit 2, no fallback to defaults.
- Checklist: the paired audit checklist yields the 16 dimensions' item IDs and counts (187 items in v1.1); missing/bad checklist → exit 2, **no fallback to the evidence item count**.
- Computation: denominator = checklist item count − items that are N/A; checklist items not given by the evidence are recorded as `missing` (0 points, counted in the denominator); dimension score = earned ÷ ((checklist item count − N/A) × 4) × 100; N/A is removed from the denominator only; the weight is removed only when a whole dimension is N/A.
- Evidence IDs: must be in the checklist; an ID outside the checklist → exit 1. A missing item/an explicit unverified → `provisional=true`.
- Coverage: `coverage` = items with a score and non-empty `evidence` / (checklist item count − N/A); a score without evidence → `evidenceMissing`, not counted in coverage and marked provisional.
- Version: the evidence `standard.version` differing from the standard file version → exit 1 (not a warning).
- Hashes: the report carries `standardHash`/`checklistHash` (sha256 of the original text) for reproduction and for checking whether the rules changed.
- Grading: based on the **unrounded** raw total (capped value after the cap); display keeps 1 decimal. A gate hit → cap (v1.1: 67.9, D).
- Exit codes: 0 success / 1 invalid evidence (including items outside the checklist) / 2 usage, read, standard/checklist parse failure.
- Compatibility: reads the old v1.0 standard format and its checklist (`95—100`, `< 68`, integer cap 69); N/A semantics follow v1.1 uniformly.
- Not done: does not score items or judge whether a gate is really hit.

### 5.7 `lesson` (v0.1 implemented)

- `lesson add --from=<delivery.md> [--to=operator|project] [--allow-unsafe] [--ledger] [--dir]`: reads the six fields of `## 本次发现`, appends to the operator ledger `$FLOW_HOME/experience/ledger.md` by default (`OP-xxx`); `--to=project` writes the project ledger (`L-xxx`). Each of the six fields must be one line starting with `-` (either colon accepted) with a non-empty value, otherwise capture fails (missing field/numbered list/empty value → 1); `无/无新增/无新增经验` is not captured; missing section/missing field/duplicate hash → 1; read/write → 2.
  - Before operator capture it scans the six fields for absolute paths, Windows drive-letter paths, IPv4 (except 127.0.0.1), emails, non-localhost URLs, and 16+ character hex/UUID; hits are listed one by one and exit 1, `--allow-unsafe` overrides and prints "unsanitized, needs review"; `--to=project` does not scan.
  - An explicit `--ledger` without `--to` is treated as the project ledger (old usage preserved); `--to=operator` together with `--ledger` exits 2. An empty/relative `FLOW_HOME` exits 2 and names the variable. `check-return` gives an early warning in the same format (see §5.3/§7).
- `lesson list [--source=operator|project|all] [--json]`: default all, merging the operator ledger and the project ledger, each entry labeled `[operator]`/`[project]`; `--json` entries carry `sourceDomain`. A missing ledger gives a human-mode hint; `--json` outputs an empty `entries`.
- `lesson suggest [--role] [--path] [--tag] [--limit] [--include-kit] [--json]`: read-only candidate search; a word hit is 1 point, sorted by score descending then ID ascending; hit reasons are printed; it does not change ledgers or adopt anything automatically.
  - By default it merges the operator + project sources; entries carry `source=operator|project` and `hit` starts with the experience domain. A missing operator ledger is not an error: `--json` carries `operator{state,path,entries}` and is not silently treated as no hits; a corrupt/unreadable operator ledger is a read/parse error → 2 (same as the project ledger).
  - `--include-kit`: additionally read the entry table of `<--dir>/.flow.json`'s `kit.path/06-通用经验/README.md` (ID/topic/when to use/maturity/scope); three-source candidates merge by score (ties: operator → project → kit), are deduplicated by `source:id`, and `limit` applies at the end; entries carry `source=operator|project|kit`, and a generic entry's `hit` starts with `kit/06-通用经验`.
  - Generic library unconfigured/directory/README missing or README yields no entries: stderr gives a visible warning and `--json` appends `includeKit`, `kit{state,path,readme,entries,reason}` and `warnings`; project/operator results are still returned.
  - Read-only: does not change the project/operator ledger, does not write the starter kit, does not put project information into the generic library.
  - MCP `flow_lesson_suggest` with `include_kit:true` is equivalent to this flag (see §18.1); without it, it likewise merges the operator + project sources.
- `lesson promote --id=<OP-001|L-001> [--out] [--force]`: generates a starter kit promotion proposal (E1/GLOBAL/PROPOSED), **writes no starter kit and changes no ledger**; `OP-` reads the operator ledger and marks "operator experience ledger/cross-project evidence", `L-` reads the project ledger.
- Ledgers: project `docs/engineering/ledger/经验台账.md` (`L-001` incrementing); operator `$FLOW_HOME/experience/ledger.md` (`OP-001` incrementing, directory and header created on the first add). Content hash = first 12 characters of the sha256 of trigger signal + conclusion + evidence; the capture date comes only from the receipt `last_verified`; the parser distinguishes by `L-`/`OP-` prefix and shares the same parse/increment/search pure functions.
- Disk writes: ledgers are written atomically; `add` takes a simple lock via `<ledger>.lock` (already exists → exit 2, hint to delete the lock after confirming), and the lock covers "read ledger—dedupe—write".
- Not done: does not auto-promote, merge same-topic entries, or migrate existing L-xxx into the operator ledger.

### 5.8 `handoff` (v0.1 implemented)

- Input: `--dir` (default cwd), `--out` (overwriting needs `--force`), `--gate-report` (default `<dir>/docs/engineering/evidence/gate-latest.json`), `--json`.
- Facts: branch/HEAD/latest commit, origin and ahead/behind, worktree change count, `.flow.json` project/kit versions, latest gate (passed/failed/step count/failed step + **report HEAD/applicability**), unverified items (scan `交付-*.md` `## 未验证`, list only substantive content).
- Applicability: report `head` + `worktreeHash` matching the current state → `current`; either differs → `stale`; an old report missing fields → `unknown`. A stale report must not be treated as "currently passing".
- Output: Markdown fact sections + `## Delivery self-decisions and review items` + `## Judgement (left blank)` + `## Next steps (left blank)`; **no advice is written**.
- Self-decisions and review items: scan `交付-*.md` `## 自决记录` / `## 需要人工复核`, expanding only delivery records with at least one `present` section (a present section lists items, an explicit "无"/"无新增" prints "none", an empty section prints "(empty)", a missing section prints "not provided"); old records with both sections missing/empty are not expanded, and the section ends with "N older delivery record(s) omitted: neither section provided". Markdown only; the `--json` fact object gains no fields.
- Non-git/git read failure → exit 2; a bad gate report only records unreadable/invalid and does not block.

### 5.9 `gate` (v0.1 implemented; optional environment contract)

- Input: `--config` (default `<dir>/gate.json`), `--dir`, `--report` (default `docs/engineering/evidence/gate-latest.json`), `--dry-run`, `--json`.
- Config: `steps[]`, each step requires `id/name/command`, `timeoutMs` optional (default 120s). An optional top-level `environment` block asserts an approved target before any step; without it the legacy path runs unchanged.
- Environment config: `environment` requires `id` and a non-empty `checks[]` (each `id`/`command`, optional `expectContains`/`expectNotContains` string arrays and `timeoutMs` default 15000); optional `inheritEnv` (default allowlist) and `vars` (string values overriding inherited ones), `recheckBeforeEachStep` default true. Unknown fields, duplicate/empty check ids, empty checks, non-string vars, invalid timeouts and a config that cannot supply `PATH` are config errors (exit 2) before any check or step.
- Environment execution: checks and steps share one sanitized environment (`inheritEnv` names present on the host + `vars`); the project `.env` and unlisted host variables never reach either. All checks run before the first step (`phase: "pre"`); with recheck enabled they run again before every later step (`phase: "before:<stepId>"`). A failing check (non-zero exit, timeout, start failure or expectation mismatch) marks its guarded steps `skipped` and the gate exits 1; the gate never starts, repairs or reconfigures the target.
- Execution: `spawnSync` in order (shell, cwd = project root), capturing the tail of stdout/stderr; stop on the first failure, later steps `skipped`.
- Report: `{head, worktreeHash, worktreeDirty, configHash, standardVersion, kitVersion, ranAt, ok, steps:[{id,name,command,status,exitCode,durationMs,stdoutTail,stderrTail}], environment?:{id,status,recheckBeforeEachStep,checks:[{id,phase,status,exitCode,durationMs,stdoutTail,stderrTail}]}}`; `head`/`worktreeHash` are null outside git; `worktreeHash` excludes the report file itself; `environment` is absent when the config has no block, and its `status` reflects check attempts only (a failing step still leaves it `passed`).
- Preview (`--dry-run`): read-only config, outputting `{dryRun:true, configPath, reportPath, steps:[{id,name,command,timeoutMs}], environment?:{id,recheckBeforeEachStep,checks:[{id,command,timeoutMs}]}}`; **runs no command/check, writes no report, appends no run-log entry**; an invalid config still exits 2 (it shares the parsing path with normal execution and is not relaxed for preview); human output marks "preview only" at both the start and the end. Without the flag, behavior is completely unchanged.
- Exit codes: 0 all pass / 1 a step or environment check failed / 2 config or read/write error.
- Safety: commands come from local config and are treated as trusted; no network, no retry, no auto-fix, no target start/repair.

#### 5.9.1 Formal signing (`--formal --approval`)

- Input: `flow gate --formal --approval=<approval.json>` with the same `--config`/`--dir`/`--report`/`--json`. The mode is explicit: `--approval` alone, `--formal` without approval, signing mixed with `--verify`, and signing mixed with `--dry-run` are usage errors (exit 2). `--verify` cannot take `--report`.
- `gate.json` gains an optional top-level `formal` object (strict schemaVersion 1):
  `{schemaVersion:1, approvalPath, archiveDir, approver, custodian, cases:[{stepId,checkId,caseId,expectedExit}]}`.
  `approvalPath`/`archiveDir` must be absolute paths; `approver`/`custodian` are non-empty seats; `cases` are non-empty and must cover every unique config step exactly once, in the same order, with a unique `(checkId,caseId)` and `expectedExit` an integer 0–255. Missing, extra, duplicate, dangling or empty IDs are config errors (exit 2) before any command.
- Approval JSON (single use, strict schemaVersion 1): `{schemaVersion, runId, approver, custodian, executor, environmentId, head, configHash, cases, objects}`. `objects[]` entries are `{path, sha256}` with a repository-relative ordinary file path and the raw-byte SHA-256. The approval digest is the SHA-256 of the file's complete raw bytes and is never embedded in the file. `runId` is an opaque identifier (letters/digits/dot/underscore/hyphen, no `..`); it names the archive directory. An explicit `FLOW_RUN_ID` must equal `approval.runId`; otherwise the approved id is reused.
- Preflight is read-only and runs before the environment is built or any check/step starts. In order it verifies: real paths of `--approval`, `formal.approvalPath` and `formal.archiveDir` (all outside the repository, regular approval file, existing archive directory, symlinks resolved); approval fields; approver/custodian seats; `environmentId` against `environment.id`; `approval.cases` against `formal.cases` (same order and values); `approval.configHash` against the current config bytes; `approval.head` against the current full HEAD; a clean worktree (the report and run log are excluded, `worktreeDirty=false`); every approved object's current bytes and its blob at the approved HEAD; the report path not targeting the approval, config, run log, archive tree, credential or an approved object; and that the `runId` is unused in the archive directory, the archive index and the run log. Any failure exits 2, names the field/path/ID, and writes no environment call, step, report, run-log entry or credential.
- Execution reuses the environment path: the same sanitized environment runs `pre` and the project steps, and (when enabled) `before:<stepId>` before each later step. A case passes only when the process exits normally with exactly `expectedExit`, so an approved non-zero exit is a valid pass; a timeout/signal/start failure (`exitCode=null`) or a different code fails the case and skips all later steps. The report keeps the real `steps[].id/status/exitCode` plus a `formal` block with the approved and observed rows; the exit code is 1, the failure report and run-log entry are kept, and no credential is written.
- Signing re-checks the expected and observed rows in both directions (identity, order, count, status, exit code). Only when the report is `ok`, every observed row is `passed` with the approved exit code, and the run starts from the approved clean HEAD does it create `archiveDir/<runId>/` exclusively (mode 0700) and write `approval.json` (byte copy), `report.json` (the exact report bytes whose SHA-256 is later bound), then `credential.json`. Any archive write failure exits 2 and no usable credential exists. The run log keeps the same `runId` and the ordinary `--report` file is still written for local consumers.
- Index: `archiveDir/index.jsonl` is append-only JSON Lines under a lock. Each row is `{schemaVersion:1,runId,issuedAt,credentialSha256,prevHash,entryHash}`; `prevHash` is `null` for the first row and the previous `entryHash` afterwards. `entryHash` is the SHA-256 of the UTF-8 JSON of `{schemaVersion,runId,issuedAt,credentialSha256,prevHash}` in exactly that key order with no extra whitespace; hashes are full lowercase hex. The whole chain is verified before an append. If the index append fails, the just-written credential is removed; the run directory retains the report/approval copies as the interrupted record and is not verifiable.
- Credential (`credential.json`, serialized as `JSON.stringify(value, null, 2) + "\n"`): `{schemaVersion:1, runId, issuedAt, ranAt, head, worktreeHash, worktreeDirty:false, configHash, approvalSha256, reportSha256, approver, custodian, executor, environmentId, reportPath:"report.json", approvalPath:"approval.json", reportRelativePath, objects, cases:[{stepId,checkId,caseId,expectedExit,actualExit,status}]}`. It binds the approval bytes, the archived report bytes, the approved clean HEAD/worktree, the config bytes, the environment id, the executor seat, the objects and every observed case. The run directory, report and credential are 0600 files inside a 0700 directory.
- `flow gate --verify=<credential.json>` is read-only: it runs no environment check, project step or write (only Git plumbing reads). It derives the expected archive root from the current config and `formal.archiveDir`, requires the credential's real path to be exactly `<archiveDir>/<runId>/credential.json`, recomputes the credential/approval/report/config digests, revalidates the current HEAD, a recorded clean worktree, every approved object's current bytes and approved-commit blob, the environment id/executor/runId/timestamps, the observed case rows and the full index chain with exactly one membership row. It returns 0 on a complete match. A missing original or any mismatch returns 1 and names the object/field; the archived files and the index are never modified. Repeated verification of the same originals succeeds; a signed `runId` can never be reused for a new signing.

#### 5.9.2 Formal trust boundary (v1)

- **Tamper-evident, not tamper-proof.** The hash chain plus the credential/approval/report digests make accidental or partial edits detectable, but a same-UID writer with archive access can rewrite the whole archive and rebuild or consistently truncate the entire index. Local material alone may not reveal that. The credential is consistency evidence, not a signature, notarization or remote attestation.
- **Tested process.** The approved steps run with the invoking user's permissions. The gate cannot prove that the tested process, or any other process of the same user, is unable to write the repository or the archive. The C4 evidence covers only the actual workspace-write builder and the named approval/archive locations; it is not a general sandbox proof.
- **Remote protection and release authority.** Verify success does not imply branch protection, CI enforcement or permission to publish/release. A release decision remains a human/lead decision, and a credential for a stale HEAD does not authorize a later delivery.
- **Stop conditions.** If the approval/archive permissions are lost or cannot be verified, stop issuing formal credentials and keep the originals; the ordinary `flow gate` remains usable for local pre-runs. Changes to the config, approval, approved objects, HEAD or archive layout require a new approval with a fresh `runId`; old records remain for traceability but cannot be replayed.

### 5.10 `evidence` (v0.1 implemented)

- `evidence add --from --topic [--date] [--command] [--dir] [--force] [--json]`: copies the source file to `docs/engineering/evidence/<topic>-<date>.<ext>`, computes sha256/size, and updates `index.json`.
- `evidence list [--dir] [--json]`: output sorted by name ascending.
- Same name exits 1 by default (`--force` overwrites and replaces the index entry); the date must be strictly `YYYY-MM-DD`; a source with no extension → 2.
- Index: an array `{name,sha256,size,source,command?,date}`; corrupt → exit 2; the index is written atomically via a temporary file + rename.
### 5.11 `review` (new: change-batch review pack)

- Input: `--tasks=<ID[,ID]>` (required; IDs allow only letters/digits/underscores/hyphens, blocking `../` path traversal), `--dir` (default cwd), `--out` (overwriting needs `--force`), `--json`.
- Reads: `<dir>/docs/engineering/tasks/<ID>.task.json` and `交付-<ID>.md`; either missing, a bad task-package JSON, or a bad receipt front matter → exit 2 and name the path. When the task package has no `title`, show "(task package has no title)", never invent one.
- Output (Markdown): batch information (`as_of` = current git HEAD short SHA or `unknown`; task count + task list) → per task (one-line result / self-decisions / needs human review / unverified) → gate facts → `## Suggested next step (human judgement)` (left blank).
- Gate facts: read `<dir>/docs/engineering/evidence/gate-latest.json` and report `ok/head/ranAt` plus `current|stale|unknown` against the current HEAD; the decision reuses `parseGateReportFact` from `src/core/handoff.ts` (same HEAD + worktree-hash basis), not a second implementation. A missing/bad report only records `unknown` and does not fail the review pack.
- `--json`: `{schemaVersion:1, ok, asOf, tasks[], gate{state,head,ranAt,ok}}`; `tasks[]` carries `id/title/taskPath/receiptPath/oneLineResult/selfDecisions/reviewItems/unverified`, and the two sections and unverified are `{title,state,content,noChange,items}` (`state` distinguishes `missing/empty/present`). With `--out`, JSON goes to stdout and Markdown to a file.
- Criterion: no invented judgement, no current time written (byte-identical for the same input); stdout only by default, `--out` writes a file; exit 0 success / 2 input read error or `--out` conflict.
- Not done: does not judge whether receipt conclusions hold, decide "next steps" for a human, write review conclusions, or introduce a phase state machine (revisit once boundaries stabilize).

### 5.12 `guard` (new: default push guardrail)

- `guard install [--force] [--dir] [--json]`: write the built-in **POSIX sh** pre-push hook into the hooks directory git **actually reads**, mode 0755. A normal repository uses `<absolute-git-dir>/hooks/pre-push`; in a linked worktree git reads the common hooks (`git rev-parse --git-path hooks`), so a path stitched from a worktree's git-dir will not be executed by git.
  - Idempotent: when the content matches the built-in hook, do not rewrite or back up, only ensure 0755;
  - Conflict: an existing different hook without `--force` → exit 1, old file untouched; `--force` first writes the old content to `pre-push.bak` in the same directory, then overwrites;
  - Non-git repository → exit 2; read/write failure → exit 2.
- `guard status [--dir] [--json]`: `installed` (matches the built-in) / `outdated` (present but different or unreadable) / `missing` / `not-git`; `--json` returns `{schemaVersion:1, status, gitDir, hookPath, executable}`. The status itself is a report, so missing/outdated still exit 0; only usage/read errors exit 2.
- Hook contract: read `<git-dir>/flow-push-token` (one line `<HEAD> <epoch>`); allow when the current HEAD matches exactly and it is not expired; missing/unreadable/invalid format/HEAD mismatch/expired → exit 1 with the hint "default guardrail; `--no-verify` can bypass it". The hook does not depend on Node, reads no stdin and does not distinguish remotes.
- **Not a hard guarantee**: `--no-verify`, an uninstalled hook, `core.hooksPath`, other worktrees and an unprotected remote can all bypass it; a hard guarantee can only come from remote protection or human approval.
- Not done: does not auto-install (installation is done explicitly by a human or process), does not change `core.hooksPath`, does not configure remote protection, does not emulate `--no-verify`.

### 5.13 `push` (new: push under the default guardrail)

- Input: `--review=<review pack.md>` or `--now --reason="reason"` (one of the two); `--dry-run`, `--dir`, `--json`; arguments after `--` are passed to `git push` unchanged.
- Validation order and exit codes (order fixed, environment before arguments):
  1. non-git / cannot read HEAD / cannot read worktree status → 2;
  2. dirty worktree → 1 (after excluding the local artifacts `gate-latest.json` and `runs.jsonl` on the same basis as gate);
  3. the latest gate report (`docs/engineering/evidence/gate-latest.json`) missing/unreadable/unparseable/not passing/not `current` for the current HEAD + worktree hash → 1, with a hint to rerun gate first;
  4. `--review` and `--now` given together → 2;
  5. neither given → 1;
  6. `--now` with an empty `--reason` (or `--reason` without `--now`) → 2;
  7. the `--review` file missing/unreadable → 2; no `- as_of:` line, or as_of not the full SHA/prefix of the current HEAD → 1.
- The gate decision reuses `parseGateReportFact` + `worktreeSnapshot` (the same basis as handoff/review), not a second implementation; an old report missing binding fields is rejected as `unknown`.
- The review pack `as_of` is written by `flow review` as the short SHA and matched by prefix; **write the review pack to a path ignored by `.gitignore`, such as `.scratch/`** — committing it moves HEAD and expires as_of immediately.
- Execution: write `<git-dir>/flow-push-token` (0600, `<HEAD> <epoch>`, TTL 300s) → `git push` (arguments after `--` passed verbatim) → delete the token in a finally block whatever happens; return git's exit code unchanged. The token lives in the git-dir and is per worktree, so linked worktrees each use their own.
- `--dry-run`: perform all validations and print the `git push` command that would run (including cwd) without writing a token, pushing, or appending a run-log entry; exit 0.
- A real push (without `--dry-run`) appends a `runs.jsonl` entry after success: `command=push`, with `runId/ts/argv/head/worktreeHash/ok/durationMs`; the `--now --reason` reason goes into `argv` verbatim and can be read with `flow log --command=push`. The command output body is not written. A run-log write failure only warns and does not change git's exit code.
- When calling git it sets `GIT_TERMINAL_PROMPT=0` (non-interactive: missing credentials fail immediately instead of hanging at a prompt); `--dir` should be the repository root — as with gate, pointing at a subdirectory can make `git status` paths miss the exclusions.
- `--json`: success/failure are both a single object (`ok` reflects whether git succeeded; when non-zero the exit code is still git's), with fields `{schemaVersion, ok, dryRun, mode, head, gitDir, tokenPath, token, argv, command, cwd, runId, durationMs, gitExitCode, runLog, reviewAsOf?, reason?, stdoutTail?, stderrTail?}`; a validation refusal goes through the error envelope, exit 1/2.
- **Not a hard guarantee**: `--no-verify` can bypass the hook; this command only provides a default guardrail and does not claim "a wrong push is impossible".
- Not done: does not auto-commit/auto-push, configure remote protection, or implement phase/autonomy; `doc check` is a separate command (see §5.15) and is not inlined into push.

### 5.14 The rest (P2 outline)

- `ledger`: defect/risk ID allocation and state-machine validation.
- Multi-project index, DSH plugin (reuse commands, do not rewrite logic).

### 5.15 `doc` (new v1: document system minimal version)

- Input: `doc init [--dir] [--json]`, `doc check [--dir] [--json]`; `--dir` is the project root, and the config file is fixed at `<dir>/docs/.doc-system.json`.
- Config contract (follows the starter kit template fields; unknown fields are ignored):
  - `format_version` must be `1`; `project` is a non-empty string;
  - `allow_empty_managed_docs` is a boolean (default false);
  - `managed_docs` is an array of strings relative to `docs/`; an empty array without an explicit `allow_empty_managed_docs: true` → exit 2;
  - missing config/bad JSON/wrong field type → exit 2, hinting at `flow doc init`.
- The config is the **only managed source**: `init`, `check` and gate do not each maintain a list; `init` does not put an existing DESIGN etc. into `managed_docs`. `init`'s `project` is the target directory's basename and does not read `.flow.json` (initialization does not depend on flow config).
- `doc init`: idempotently creates `docs/README.md`, `docs/summaries/README.md`, `docs/design/` and `.doc-system.json`; existing files are skipped and never overwritten; `managed_docs` contains only the generated `README.md` and `summaries/README.md`; human output lists "created/skipped" per item, and `--json` returns `{schemaVersion,ok,docsDir,created,skipped}`.
- `doc check` (v1 subset, **does not check** section structure):
  - the 9 required metadata fields missing/empty: `title`, `doc_type`, `maintenance_mode`, `status`, `owner`, `audience`, `source_of_truth`, `last_verified`, `verified_against`;
  - enums: `doc_type` has 9 values, `maintenance_mode` 3, `status` 4; `last_verified` must be `YYYY-MM-DD`;
  - for `status: active` `current-state`/`contract`: `verified_against` must not be `not-version-bound`/`unknown`/`pending`/`tbd` (case-insensitive);
  - `status: deprecated`: `replaced_by` is non-empty and the local target must exist (http(s) allowed; multiple targets separated by commas/semicolons/whitespace);
  - local Markdown links in the body (including images) must be reachable: http(s)/mailto/#/data are ignored, as are fenced code and inline code examples; relative paths resolve against the file's directory; an empty target is an error;
  - a managed entry must be an existing `.md` inside docs; out of bounds/missing/not `.md` is recorded as an error (exit 1), not an input error;
  - **explicitly not checked**: doc_type required sections, the three `generated` sections, the legacy LESSON exception, external-link reachability, reference-style links; the full rules remain the starter kit `check-doc-system.py`.
- Output:
  - human mode lists `[error] <path>: <message>` per item, ending with `checked=N errors=M`;
  - `--json` is fixed at `{schemaVersion:1, ok, docsDir, checked, errors:[{path,message}]}`; `docsDir` is an absolute path and `errors[].path` is relative to the project root (`--dir`); byte-identical for the same input twice; with errors it is still a report object (`ok:false`), not an error envelope;
  - exit codes: 0 no error / 1 errors / 2 input or config error; no stack traces.
- Dogfood in this repository: `.doc-system.json` manages 6 documents (`docs/README.md`, `summaries/README.md`, `DESIGN.md`, `RUNBOOK.md`, `TECH-DEBT.md`, `design/协作模型-v1-2026-10-28.md`); the second step `doc-check` in `gate.json` runs `node src/cli.ts doc check --json` (timeout 30000), with stop-on-first-failure semantics unchanged.
- `docs/engineering/` and `docs/kit/` are not in the v1 list: the former is governed by the task/receipt CR rules and the latter is a starter kit read-only snapshot; `doc_impact` only checks task-package declarations and does not change the managed list.
- Not done: does not implement doc_type section checks, the three `generated` sections, the legacy LESSON exception, summary generation, or a new MCP tool, and has no consistency test against the starter kit checker; the `doc_impact` loop is in §5.3/§5.4/§6.2/§7 (DOCSYS-02).

### 5.16 `dispatch` (new: role-aware dispatch prompt)

- Input: `--task=<task package.json>`, optional `--role-card`, `--executor` (header label), `--out` (overwriting needs `--force`). Read-only: does not dispatch, start a process or write a receipt; the only write is `--out`.
- Role: the task package `role` is required (`auditor` / `builder` / `reviewer` / `ops`). For `auditor`/`reviewer` the prompt inserts `## Zero, role boundary (takes precedence over the role procedure)` before the role procedure: an independent reviewer, not an implementer; this task is read-only; this section wins over the role procedure on conflict; the conclusion must be `ACCEPTED` / `CHANGES_REQUESTED` / `BLOCKED` with reviewable evidence; do not write gate conclusions for the main session or change the task package.
- The receipt path is always `docs/engineering/tasks/交付-<task ID>.md`: the role affects only the prompt boundary and permissions, not the receipt location. `check-return` / `review` / `auto` / `handoff` all read the receipt at this one path, so a review role writing to `review/` would break the chain. The caller must pass the same path to `check-return --receipt`.
- Prompt composition: header (executor/task ID/task package/receipt/role) → review-role boundary (review roles only) → role procedure (builder/ops use `skills/project-flow-builder/SKILL.md`; auditor/reviewer use `skills/project-flow-auditor/SKILL.md`; both with front matter removed) → `flow brief` task book → mandatory pre-delivery checks (front matter six fields, criterion IDs, changed files, unverified, experience delivery check, self-decision/review sections, check-return self-check) → boundaries (allowed/forbidden paths, read-only, no push/gate/task-package edits) → closing line.
- The review role's `read_only` is forced to true in the prompt; a task package without `allowed_paths` that is not read-only still warns (non-blocking).
- Criterion: same input same output; no current time written; `--out` atomic/conflict protection matches `brief`; a bad task package, a missing procedure or an unwritable output → exit 2 and name it.
- Not done: does not search experience automatically, decide who a task goes to, verify that `--executor` really works, split tasks, or start a scheduler.

#### Dispatch contract seals

`dispatch_contract` is optional. The shared task package parser checks its schema version, plan version, approval reference, seal path and digest, protected path declarations, and unique probe IDs. Malformed declarations exit 2 before `dispatch` can write a prompt or `run` can start an executor or write a ledger row. Packages that omit the field follow the existing dispatch flow.

Sealed `dispatch`, synchronous `run` and managed acceptance (`run --managed`) share the same preflight. Managed acceptance verifies the committed task-package bytes immediately after parsing and before it creates the run state directory, freezes the plan, commits the journal or launches an executor; a rejection leaves the job ledger byte-unchanged. The task package must be a regular file whose worktree bytes match its blob at the selected repository's HEAD. A relative `seal_path` resolves from that repository root. The seal must be an external regular file, with no file symlink, and its original bytes must match `seal_sha256` before the tool parses its UTF-8 JSON.

The seal ties its task ID, plan version and approval reference to the package. SHA-256 covers the parsed criteria in canonical JSON and the task package in canonical JSON with only `dispatch_contract.seal_sha256` removed. Canonical JSON sorts object keys recursively and preserves array order. To prepare a seal, start with a placeholder pointer, calculate the task-package projection, and include the resulting digest in the seal. Hash the finished seal bytes and fill in the pointer before committing the package. The projection stays stable when the pointer changes.

The asset list must include the task package, `gate.json` and `package.json`. The approver lists all referenced verification files. Each listed asset and probe is checked against the same HEAD, with raw blob bytes used for every file except the task-package projection. Probe IDs must match the package, and each probe needs a handoff reference, distinct author and custodian fields, and a protected path outside the package's write set. These fields record the handoff. Approval identity, asset-list completeness and historical version ordering depend on the approval process.

Any mismatch names the field or file and exits 2 before prompt output, executor launch, dispatch-ledger writes or managed journal writes. For a change to approved content, raise the plan version, obtain a new approval and keep the old seal and results for traceability. See [the frozen v1.1 rules](engineering/plans/PF-CONTRACT-01-SCHEMA.md).

### 5.17 `run` (new: dispatch by role and call the executor)

- Input: `--task` (required), optional `--profile`, `--models` (default `./models.json`), `--dir` (executor working directory and ledger root, default current directory), `--role-card`, `--dry-run`, `--json`.
- Role to profile: an explicit `--profile` wins; otherwise read `models.json`'s `roles[role]`; otherwise use a profile with the same name as `role`; none → exit 2, naming the role, declared roles and profiles.
- Candidates: `profiles.<profile>.prefer` gives membership and cold-start order. A profile with `adaptive: true` uses recent observations to rank candidates or distribute first attempts with `strategy: "weighted"`. Try at most `retry.maxAttempts` candidates in the selected order. Each candidate builds argv from `executors.<executor>.command` (placeholders `{dir}`/`{model}`/`{effort}`/`{prompt}`/`{receipt}`; the prompt goes to stdin by default and only enters arguments with `promptVia=arg` or an explicit `{prompt}`; `{receipt}` resolves to the absolute path of this run's receipt, and a command using it without a receipt path exits 2).
- Receipt capture: `executors.<id>.receiptVia: "stdout"` lets a CLI without a receipt-file flag return its last message on stdout; on a zero-exit attempt the host writes that stdout to the run receipt. The host trims any executor commentary before the first `---` line, so the saved receipt starts at its front matter; text without a front matter is written unchanged for `check-return` to reject. It cannot be combined with a `{receipt}` placeholder. A failed attempt writes no receipt. This is host-side capture, not model write access. Copilot auditors add `--silent` so tool progress is not captured; the probe still produced a commentary line, which the host trim removed.
- Failure classification: look only at the executor output (stdout + stderr + spawn error). Match `quotaPatterns` first → `quota`, move to the next candidate; then `authPatterns` → `auth`, stop immediately and hint to fix the login; everything else → `other`, stop. Quota is not probed and there is no automatic switch-back.
- Executor timeout (PF-RUN-TIMEOUT-01): a timeout is detected before the exit-code fork — `spawnError.code === "ETIMEDOUT"` or `durationMs >= executors.<id>.timeoutMs`, both independent of the exit code and the signal (the near-limit SIGTERM tolerance is kept). An executor may catch SIGTERM and exit 0; that attempt is still a timeout. It outranks output-text classification: the attempt keeps the real `exitCode`/`durationMs`, is recorded exactly once through the common report and ledger paths with `failure="other"` and a signal naming the configured millisecond limit, and skips every delivery branch (receipt capture, commit, check-return, nonzero-exit artifact sealing), so `ok=false`/`delivered=false` with no `deliveryFailure`. The run stops without automatic fallback; re-dispatch after a timeout is a human decision, never a "receipt missing" verdict.
- Ledgers (all under `<--dir>/docs/engineering/evidence/`):
  - `quota.jsonl`: one line per attempt, keeping existing fields and adding `runId/taskId/role/profile/receiptPath`; records `failure/signal/durationMs`.
  - `agent-runs.jsonl`: one line per attempt, `{schemaVersion:1, at, runId, taskId, role, reviewer?, profile, model, agent, modelName, effort?, executor, attempt, exitCode, failure, signal, durationMs, receiptPath}`. The Agent, model name and effort fields capture the configured identity for scoring. Multiple attempts of the same run share a UUID as `runId`. Existing ledger entries remain readable. It answers "who did what on which task with which model/executor" and is also side evidence for an independent audit's independence judgement.
  - Ledger write failures leave the execution result intact. Adaptive runs report agent-run write failures because they leave a gap in score history. `--dry-run` starts no process and writes no ledger.
- Result: `ok` means the attempt produced the contracted artifacts (`delivered`) and every configured verification passed; a dry run reports whether the command list was producible; `exhausted` means all candidates failed; `authBlocked` means it stopped on a login problem. Human output lists the candidate order, failure reasons and receipt path; `--json` is a single object (`schemaVersion:1` + `RunResult`).
- Routing/delivery contract: task-package `estimate` and `delivery` are parsed from the same shared JSON bytes as brief. `estimate.primary` pins a unique configured alias; a triple-only agent/model/effort assignment must resolve uniquely. Preview/result expose effective minutes, extension, source, fallback identities and resolved base SHA. `delivery.requireCommit` checks an ancestry/new-commit/allowed-path/receipt-blob contract (`-z` diff names so non-ASCII `交付-*.md` paths match `allowed_paths`); `delivery.checkReturn` invokes existing check-return against the resolved base and persists the command/exit code/errors/warnings. Delivery states per the 02A contract: valid receipt + required commit + checks pass → `delivered=true`/`ok=true`; missing/invalid receipt → `false`/`false`; required commit absent or blob/path mismatch → `false`/`false` (`missing_commit`/`invalid_commit`); valid artifacts but check-return content errors → `true`/`false` (`verification_failed`), checker unavailable → `true`/`false` (`infrastructure_failed`, report exit code 2); a failed attempt seals the artifacts it produced and records `delivered` per fact while `ok` stays false. Delivery verdicts are per attempt: each non-dry-run `agent-runs.jsonl` row carries its own `delivered`/`ok`/`deliveryFailure` alongside the unchanged process `exitCode`/`failure` (a row from before this split keeps reading without them). Since PF-ROUTING-02A-FIX2 the verdict applies to every package: legacy packages (neither `estimate` nor `delivery`) keep parsing and profile selection but no longer treat exit 0 without an attempt-owned receipt as delivery — empty/chat-only output is `missing_receipt`, an unchanged pre-existing receipt is `invalid_receipt` (the legacy validity bar itself stays lenient: front-matter fence rather than the six fields). Fallback eligibility matches the primary: an unknown `estimate.fallback` alias exits 2, and for role auditor/reviewer every frozen candidate (primary and each fallback) must resolve to a read-only executor, else exit 2 before any process; builder chains may keep writable fallbacks.
- Attempt receipt validation: stdout capture is atomic (temporary file plus rename). File-channel executors are snapshotted before launch, and an unchanged pre-existing receipt is not delivery. A valid receipt has six front-matter fields, a non-empty body, `doc_type: delivery_receipt`, task ownership and a real path inside the repository. Missing/empty/stale/wrong-task/symlink receipts classify as missing_receipt or invalid_receipt.
- Exit codes: 0 success / 1 all candidates failed or a login block / 2 usage, task package, models config, profile resolution, or adaptive history read error.
- Safety boundary: executor permissions are decided by the models.json command; a review role should use a read-only command (e.g. codex `-s read-only`) plus `-o {receipt}`, or `receiptVia: "stdout"` for CLIs without a receipt-file flag, so the host writes the last message into the receipt without the model touching the repository. The review prompt's closing line requires "the complete receipt as the last message", otherwise `-o` only captures a three-sentence summary. Most agent CLIs (`claude`, `qoder`, `codebuddy`, `copilot`) offer only CLI-level permission checks, not an OS sandbox; DSH headless, Codex and Grok read-only (`--sandbox read-only`) apply OS-level enforcement. Copilot read-only uses `--deny-tool write`; a probe that attempted an `Edit` was denied with the `write` rule (CLI-level, not OS-level, and shell writes are not covered). `run` does not auto-commit/push/gate, does not change the task package, and does not write the executor's receipt beyond this host-side stdout capture. As of 2026-12-03 Copilot and Qoder are out of the default pools after quota exhaustion; the Copilot probe and the Qoder read-only slot are historical. The current auditor starts with CodeBuddy and falls back to Claude Code qwen3.8, then Grok, then DSH.
- Not done: no long-running scheduler/automatic DAG, no file lock or parallel-safe scheduling, no active quota probing, no automatic switch-back, no receipt content validation (that is `check-return`'s job).

#### Adaptive profiles

- `profiles.<profile>.adaptive` is an optional boolean. `true` is restricted to tasks with the
  `builder` or `ops` role. When an auditor or reviewer resolves to an adaptive profile, `run` exits
  2 before invoking an executor. Use static profiles and explicitly configured read-only executors
  for these roles.
- Use the tuple `[agent, modelName, reasoning]` as the scoring identity. An executor may
  supply a stable `agent` ID. The executor ID is the default. The provider model ID is the
  configured `models.<alias>.model` value. An omitted effort records the executor or provider
  default and is serialized as `null` in previews. Older rows with a model ID infer the Agent
  from the executor recorded in that row. Rows without a model ID remain reportable.
- Score evidence independently by project directory, role and profile. Select the newest
  qualifying attempt for each of the five newest distinct tasks per identity within 30 days.
  The current task is excluded. Equal timestamps use reverse ledger order. Alias changes
  preserve exact tuple history. A different Agent, model or reasoning setting has a separate
  score. Feedback still belongs to the original successful attempt, including its recorded
  alias and any explicitly recorded Agent ID.
- Baseline scores are `0, -2, -4, …` in preference order. A zero exit with no failure adds
  one point and another execution failure subtracts one. Quota and authentication failures
  contribute no sample. A successful observation can carry reviewer feedback of `+4` or `-4`.
  Ordinary adaptive profiles rank by total score and use configured order for ties.
- Weighted profiles require `adaptive: true` and `strategy: "weighted"`. Keep the first declared
  alias for each tuple and assign baselines after deduplication. Normalize weights
  `2 ** ((score - maxScore) / 4)` and allocate them 85% of the total. Divide the remaining 15%
  equally across candidates. Map the first 48 bits of SHA-256 over the role, profile and task ID
  to a fraction in `[0, 1)` to choose the first candidate. The remaining candidates follow
  score order. The attempt limit still applies to the resulting order.
- Adaptive JSON includes `selection.strategy`, `selection.primary`, `historyDays`, `taskLimit`,
  `candidates` and `warnings`. Candidate fields include `agent`, `modelName`, `reasoning`,
  points and contributing samples. Weighted candidates also have `chance`, a fraction of first
  attempts over a set of tasks. Dry-run reports the full order before applying the attempt
  limit to commands. Preview attempts also show the configured identity for static profiles.
  Use pinned provider model IDs for weighted candidates. Invalid ledger entries and malformed or mismatched feedback are skipped
  with diagnostics. An unreadable ledger or review file stops before dispatch.

#### Future premium deliberation

A later advisory workflow can admit verified premium routes across vendors. Each participant
receives the same evidence and independently records a proposal before seeing the others.
A critique round records counterexamples and evidence gaps. The synthesis lists shared
conclusions, explicit dissent, unknowns and alternatives. An independent reviewer checks
the evidence before a human approves execution. The current implementation uses the
single-model planner and read-only review profiles.
[Decision design and candidate routes](engineering/plans/PF模型选型与多模型讨论决议.md)

### 5.18 `runs` (new: read-only dispatch-ledger query)

- Input: optional `--task=<task ID>`, `--role=<role>`, `--limit=<positive integer>` (default 20), `--dir=<project dir>` (default current directory), `--json`. An empty `--task`/`--role` value or a non-positive-integer `--limit` → exit 2 with `flow runs` usage.
- Reads: `<--dir>/docs/engineering/evidence/agent-runs.jsonl` (path reuses `AGENT_RUN_LOG_RELATIVE`). When the ledger does not exist it returns an empty result with exit 0, and stderr says "dispatch ledger not found" plus the path; a missing or unreadable directory → exit 2. Blank lines are skipped; non-JSON, a missing `schemaVersion`, or a field type mismatch counts as `invalid` and is hinted on stderr without blocking valid records.
- Public projection: valid lines keep `schemaVersion/at/runId/taskId/role/reviewer?/profile/model/executor/attempt/exitCode/failure/signal/durationMs/receiptPath`. Extra ledger fields are omitted and `reviewer` appears only when present. Invalid rows are counted.
- Ordering and filtering: sort by `at` descending first; records with the same `at` keep reverse file order. `--task` / `--role` are exact matches and combine; no hits also exit 0.
- Output: human lines carry `runId/taskId/role/profile/model/executor/attempt/exitCode`, plus `failure` when it is not `none` and `reviewer` when present; when more than `--limit` remain, print "N more". `--json` is a single object `{schemaVersion:1,ok:true,path,total,invalid,records}`: `total` is the post-filter hit count (before truncation) and `records` is the projection after truncation.
- Exit codes: 0 (read or empty result) / 2 (usage, directory or read error).
- Not done: does not write the ledger, start an executor, change the task package, aggregate across projects, or change the `agent-runs.jsonl` field definitions.

### 5.19 `model-feedback`

- Input: `--run=<runId> --outcome=accepted|changes-requested --reason=<text> [--dir=<project dir>] [--json]`.
  The operator supplies an outcome after checking the receipt and the evidence. A zero exit is the
  recorded execution result and does not imply approval of the delivery.
- Resolve to exactly one successful attempt in the project's `agent-runs.jsonl`. A missing ID,
  a failed or ambiguous run, or a blank reason exits 2. Find recorded dispatch IDs with `flow runs`.
- Publish `<--dir>/docs/engineering/evidence/model-feedback/<runId>.json` atomically and exclusively.
  Each review records its timestamp, outcome, reason, and exact successful attempt identity. An
  identical outcome and reason can be resubmitted with exit 0. Conflicting feedback exits 2 and the
  first file stays in place.
- Exit 0 yields `{schemaVersion:1,ok:true,created,path,record,invalidLedgerRows}` with `--json`.
  Exit 2 yields the usual usage/input error envelope. Model selection reads the feedback for the
  sampled attempt under the same project directory when calculating the next dispatch.

### 5.20 `project-status` (new: PF observation, batch PF-OBS-01A1)

- Input: `flow project-status --root=<dir> [--root=<dir>]... [--limit=20] [--cursor=<opaque>] [--json]`.
  Roots come only from repeated `--root` or the comma-separated `FLOW_PROJECT_STATUS_ROOTS` env; the
  command never defaults to the current directory. A missing/empty/non-directory root exits 2.
- Envelope (`--json`): `{schemaVersion:1, ok:true, schema:"project-status.v1", asOf, snapshotId,
  projects[], evidence[], diagnostics[], nextCursor, scan{roots,truncated,caps}}`. `asOf` is the UTC scan
  moment; `snapshotId` is a content hash that excludes wall-clock fields (asOf, per-worktree observedAt), so
  the same inputs keep the same id. Each `evidence` item is `{id,projectId,worktreeId,kind,docId,revision,
  locator,runId,attempt}` and every fact references ids; `locator` points at the file (plus `#sec=`/`:line`
  for receipt sections and verdict tokens) with `revision` = sha256 blob.
- Discovery and isolation: bounded BFS (caps in `STATUS_SCAN_CAPS`: depth 4, 25 projects, 2000 entries,
  200 docs/kind, 1 MiB/file). A directory counts as a project iff it holds a plain-file `.flow.json`;
  discovered projects own their subtree. Hidden dirs and `node_modules/dist/build/...` are skipped; symlinked
  entries (including a symlinked `.flow.json`) are skipped and never followed; unreadable dirs yield
  `scan-permission` diagnostics with `scan.truncated=true`. Two same-named projects get distinct
  `prj-<hash>` ids derived from (root index, root-relative path). Worktrees sharing the realpath of
  `git --no-optional-locks rev-parse --git-common-dir` merge into one project keeping per-tree HEAD/ref;
  identical task/receipt/ledger blobs across worktrees are counted once; differing copies of one receipt are
  projected as a `conflict` fact (value null) with both versions kept.
- Read allowlist: only `.flow.json`, `docs/engineering/tasks/*.task.json`, `docs/engineering/tasks/交付-*.md`
  and `docs/engineering/evidence/agent-runs.jsonl` are opened (plus `lstat`/`readdir` and read-only
  `git rev-parse`; ledger-declared `receiptPath` values are stat-ed only inside the tasks dir, out-of-scope
  paths are reported, never touched). `.env*`, `.local`, credential-looking paths are never in the allowlist.
  The command writes nothing (files, git index, caches).
- Facts (`{value,state,reason,evidenceIds}`, state=`known/unknown/partial/conflict`): unknown/conflict carry
  `value=null`; only a fully enumerated empty collection is `known []`. A missing ledger is `runs: unknown`
  (never 0 runs); invalid ledger lines make runs `partial` with counts in diagnostics; exit 0 without a
  `delivered` field is `delivered: unknown` even if the receipt file is missing; legacy ledger lines project
  their real fields and mark absent identity/delivery fields unknown. Verdicts are scanned in receipts
  (line-leading `ACCEPTED|CHANGES_REQUESTED|BLOCKED` first, then inline 结论/conclusion; code fences ignored),
  and receipts/verdicts bind their own `verified_against` — the two versions are listed separately.
  `running` is never asserted (v1 has no managed-job/open-event source; `runningCoverage` is unknown).
  Current batches come only from explicit `batch_id` in task packages; nothing is picked by numbering,
  file order or mtime.
- Pagination: `--limit` pages projects (positive integer); `nextCursor` is base64url binding
  `{snapshotId, offset}`. A malformed cursor or a cursor bound to another snapshot exits 2 whole (nothing is
  half-applied); rerun without `--cursor` to refresh.
- Non-JSON mode prints the same facts as a human summary; unknowns render as `unknown (reason)`.
- MCP entry (landed in batch PF-OBS-01A2): the read-only tool `flow_project_status` (§18.1) accepts only
  `root` (non-empty array of explicit authorized roots; never defaults to the server cwd), `limit` (positive
  integer) and `cursor`; unknown keys or wrong types return JSON-RPC `-32602` before any process starts. It
  spawns `flow project-status --json` and copies no judgement, so over one content snapshot the envelope
  deep-equals the CLI's except the wall-clock `asOf`/per-worktree `observedAt`; `snapshotId` and `nextCursor`
  are byte-identical and paging behaves the same. Bad root/cursor keep the single-block `{ok:false,error}`
  envelope with `isError` (exit 2, no stack). The scan is read-only: tests assert identical file digests,
  `git status` and git-index hash around the call, and that out-of-root symlinks and their targets never
  appear in the result.
- Not in A1/A2: the GenUI card procedure and the standalone detail entry landed later (A4:
  `skills/project-flow/observatory/` + `flow_document_body`, §5.20.2); host GUI rendering itself
  stays unverified (M4 BLOCKED). Quota/cost sources
  are not read; `cost`/`tokens` actuals are unknown by contract here.

### 5.20.1 `project-status.v1` `documents[]` (added: PF-OBS-01A3)

- Each project gains `documents[]`: one entry per (logical path, content version). Five allowlisted
  categories are scanned: `plans` (`docs/engineering/plans/*.md`), `tasks` (`docs/engineering/tasks/`
  task packages and `交付-*.md` receipts), `review` (`docs/engineering/review/*.md`), `architecture`
  (`docs/DESIGN.md`, `docs/design/*.md`, `docs/architecture/*.{md,json}`) and `evidence`
  (`docs/engineering/evidence/*.{md,json}`, metadata-only summary — contents are never opened;
  `agent-runs.jsonl`/`quota.jsonl` stay ledger/sensitive and are not projected). Since
  PF-OBS-01A3-FOLLOWUP the evidence category also recurses exactly one level
  (`docs/engineering/evidence/<TASK>/*.md`): still metadata-only (freshness `unknown` with the
  summarized reason), only `.md` files, and the whole evidence category shares the single
  `maxDocsPerKind=200` budget (exceeding it reports `scan-doc-cap` with `scan.truncated=true`);
  deeper paths (`…/<TASK>/raw/**`) are never entered. `docId` is derived from the full project-relative
  path plus version, so same-basename files at different depths get distinct, stable, duplicate-free
  ids (measured on the real tree: shared basenames at 24 places, 406 unique ids). Symlinks and hidden
  names inside those directories are never followed or opened; oversized or unreadable files degrade
  to `file-too-large`/`scan-permission` diagnostics plus an unknown entry, and bad markdown metadata
  records `doc-frontmatter-invalid` — other documents and projects keep projecting.
- Entry fields: `docId` (`doc-<10-hex of relPath#sha256>`, so versions of one path never collide or
  overwrite), `category`, `title` (front matter or first `#` heading), `relPath`, `taskId`/`batchId`
  (derived only from the strict `交付-<ID>.md`/`<ID>.task.json` conventions and the package `batch_id`,
  never guessed from other filenames), `originalStatus` (raw front matter status), `lastVerified` and
  `verifiedAgainst` (Fact: known when declared, unknown with reason when absent), `docCommit`/`docBlob`
  (last commit touching the path and its HEAD blob; null when untracked/unprobed), `targetHead`,
  `freshness` (Fact), `reason`, `locator` and `evidenceIds` (one `document`-kind evidence item per entry,
  or the existing `receipt`/`task-package` kind for the tasks category).
- `freshness` is judged by the single pure function `decideDocumentFreshness` (L-002) from read-only git
  facts collected by the command layer (`status --porcelain -uall`, `log -1 -- path`, `rev-parse`,
  `merge-base --is-ancestor`, `diff --quiet V..HEAD -- scope`, all `--no-optional-locks`); the command
  never reinterprets the result and the CLI/MCP text shares the same counts (L-001). The Fact shape is
  the lead caliber shipped by PF-OBS-01A3-F2: a decidable verdict stays `state=known` carrying its
  actual tri-state string (`current`/`expired`, never downgraded), an undecidable one is
  `state=unknown`/`value=null` via the shared `factUnknown` semantics with the deciding reason kept
  (never `known` carrying the string `unknown`, never a silent 0). Rules: front matter `status: SUPERSEDED/REVOKED` (or
  `superseded_by`/`replaced_by`) → **expired**; the verified SHA equals target HEAD, or is its ancestor
  and every declared-scope file (`变更文件` minus self, task `allowed_paths`, `applies_to`; else the doc's
  own blob) is identical between the verified commit and target HEAD → **current**; scope changed with a
  newer same-path version carrying a live binding → **unknown** (the version stays valid against its own
  commit); scope changed without one → **expired**. Everything else — missing front matter, missing
  `verified_against`, unresolvable/unprobed commit, non-ancestor (divergent history), dirty or untracked
  paths, unreadable scope comparison → **unknown** with reason. A HEAD advance alone, or a later verdict
  commit that touches no declared file, never yields expired (PF-OBS-01 §四 A3). Since
  PF-OBS-01A3-FOLLOWUP the git facts additionally carry `statusTruncated`: when a worktree's
  `git status --porcelain -z` output exceeds the 5000-record cap, the command layer skips the
  dirty/untracked parse, reports `git-status-cap`, and `decideDocumentFreshness` returns **unknown**
  with a "not observable" reason for every document of that worktree — a skipped pass can never read
  as a silent current. The F2 caliber pending note of PF-OBS-01A3-FOLLOWUP shipped in
  PF-OBS-01A3-F2: the frozen consumers moved with the shape in one batch — `tests/observatory-detail.test.ts`
  D6 now asserts `state=unknown`/`value=null` on the core Fact plus the string `unknown` on the detail
  view, and `plugin/observatory-detail.mjs` maps the document view through `state` (see §5.20.2)
  instead of reading `freshness.value` unguarded. No consumer of the retired A3 shape remains
  (grep over plugin/mcp-server, scorecard and tests: zero hits).
- Version binding (M3): `latestReceipts[]` and `latestDecisions[]` gained `verifiedCommit`/`verifiedBlob`
  — each entry binds **its own** `verified_against` (delivery receipt → its commit, audit verdict → the
  audit's commit), so the same logical path keeps both versions with distinct docId/docCommit/docBlob.
  PF-OBS-01A3-FOLLOWUP F1 replaced the version *pick*: with several distinct receipt versions for one
  task the latest is decided only by provable dates — front matter `last_verified` (YYYY-MM-DD, or an
  ISO timestamp normalized to its date), falling back to a single distinct YYYY-MM-DD token in the file
  name; content-hash order is never a recency signal. A unique newest date wins (`status: known`,
  `conflictWith` lists the other versions); equal newest dates yield a `conflict` fact plus a named
  `latest-version-tie` diagnostic; any version without a provable date yields `unknown` plus
  `latest-version-undated` — while undecidable the entry binds no version (`sha256` null, no
  `:line` verdict locator, `verifiedCommit/verifiedBlob` null) and verdict inclusion scans every
  version so an entry is not silently dropped (audit F2). Single-version tasks stay `known` without
  needing a date. Receipt locators anchor sections (`#sec=逐条判据|验证证据|变更文件`);
  verdict locators keep `relPath:line` at the ACCEPTED/CHANGES_REQUESTED/BLOCKED token. The projection
  exposes no read-by-arbitrary-path surface: only allowlisted documents appear in `documents[]`.
- The O4 CLI-vs-golden parity test strips `verifiedCommit`/`verifiedBlob` before comparing (they are
  environment facts like `git-unavailable`); the core golden fixture injects synthetic git facts so all
  three freshness states are locked byte-identical in `golden.json`.
- Capacity diagnostics (PF-OBS-01A3-FOLLOWUP F4): per-worktree git document probing stops at 600 paths
  (`GIT_PROBE_PATH_CAP`) and now reports an aggregate `git-probe-cap` diagnostic (count = paths beyond
  the cap) with `scan.truncated=true`; unprobed paths keep `no git facts … not probed` unknown entries,
  never a decided freshness. The 5000-record `git status` ceiling works the same way through
  `git-status-cap` + `statusTruncated` (see the freshness bullet above). Both ceilings are observable
  behavior, not silent degradation; the projection still owns every judgement (L-002). The two caps are
  verifiable through internal command options (`gitProbePathCap`/`gitStatusLineCap`) that the CLI never
  passes — production defaults are unchanged, small real-tree scans show no cap diagnostics.

### 5.20.2 Standalone detail adapter `plugin/observatory-detail.mjs` (added: PF-OBS-01A4)

- Purpose (PF-OBS-01 §三 "one entry, two views"): the lazy detail body behind a GenUI card row. It is
  a zero-dependency Node script (no CLI subcommand, by design — `src/` is untouched); the MCP tool
  `flow_document_body` spawns it only when the tool is actually called (lazy: server startup,
  `tools/list` and every other tool never load or run it — marker-tested), and a broken adapter
  degrades to a single-block `isError` envelope while the rest of the session keeps working.
- Index-only gate: the adapter transposes to `flow project-status --json` over explicit authorized
  roots (same `--root`/`FLOW_PROJECT_STATUS_ROOTS` rules, never cwd) and resolves the request
  against that envelope's `documents[]`+`evidence[]`. Only an indexed `(docId, revision, locator)`
  triple can yield a body; a path that never entered the index is unreachable by construction
  (`not_indexed`), so directory escapes and out-of-root symlinks cannot be read through the detail
  entry (belt: containment + plain-file + no-symlink checks on every read anyway). No freshness,
  batch or validity judgement is duplicated here (L-002) — the `docId = doc-sha256(relPath#revision)`
  equality recheck is an identity-verification of the caller-supplied triple, not a second judgement.
- Admitted types: categories `plans`/`tasks`/`review`/`architecture`, extensions `.md`/`.json`;
  `evidence` stays metadata-only (`evidence_metadata_only`), sensitive names (`token/secret/
  credential/.env/.local/ledger jsonl/…`) are refused even if the scan indexed them
  (`sensitive_path`). Bodies are returned verbatim (never rewritten) with `activeContent` flags
  (`htmlActiveElements`/`externalLinks`/`remoteImages`) and `renderHint:"inert"`; the adapter imports
  no network stack and fetches nothing (source-asserted test).
- Old revisions: an out-of-index `docId` + exact `(relPath, revision)` is located through a bounded
  read-only git probe (≤25 `git log -- path` entries, `git show`, sha256 equality) → served with
  `source={kind:"git",commit}`; otherwise `revision_unlocatable` (explicit, no silent substitution).
  A still-indexed doc with a mismatched `revision` follows the same locate-or-fail rule.
- Retention keys: `snapshot_id`/`project_id`/`batch`/`locator` are echoed in `retained`; the served
  content always binds the CURRENT scan's `snapshotId` and reports `snapshotStale` when the card's
  id differs — staleness is visible, never merged. The envelope has no clock fields, so two runs over
  one content snapshot are byte-identical and both entries (direct adapter vs MCP) deep-equal (L-001).
- Output contract `observatory-detail.v1`: `{schemaVersion:1, ok:true, snapshotId, snapshotStale,
  retained, document{…source}, section|null, body, activeContent, limits}`; errors are
  `{ok:false, error:{code,message,hint?}}` with exit 2 (input) / 1 (lookup, refusal, scan failure) /
  0 (success) and never a stack trace. Since PF-OBS-01A3-F2 `document.freshness` passes through the
  value only for a `state=known` Fact and renders every undecidable or legacy-shape Fact as the string
  `unknown` — never null, never empty; the synthetic Fact attached to a git-located old revision uses
  the same `state=unknown`/`value=null` shape as the core projection.

---

### 5.21 `scorecard` (new: scorecard.v1 join batch, PF-OBS-01B1)

- Contract: `docs/engineering/plans/PF-OBS-02S-scorecard-v1.md` (+ §十二 FIX errata) is the frozen
  definition; `tests/fixtures/scorecard/` is the gold sample, never read by the product at runtime.
- Input: `flow scorecard [--root=<authorized-id>]... [--role=builder|auditor|planner|reviewer] [--from=<ISO>] [--to=<ISO>] [--as-of=<ISO>] [--cursor=<opaque>] [--json]`.
  The request surface is exactly §二 `roots/role/window/asOf/cursor` (plus CLI-only `--json`); anything else exits 2 / JSON-RPC `-32602` without a stack.
  `--root`/`roots` accept only opaque ids resolved against `FLOW_SCORECARD_ROOTS` (comma-separated `id=<absolute-path>` entries injected by the host);
  path-shaped values, unknown ids and an empty registry all fail closed — the entry never falls back to the process cwd (A2 behavior kept).
- Entries: CLI and MCP share one implementation — `src/commands/scorecard.ts` (filesystem scan, root registry, envelope call) over the pure
  `src/core/scorecard.ts` (query validation, ingestion guards, coverage/evidence, pagination). Model cards come from `src/core/scorecard-model.ts`
  and lead batch rows from `src/core/scorecard-lead.ts`; the join package owns only the public envelope (56 plan: M/L own the projections).
  Same authorized set + same `asOf` ⇒ both entries deep-equal; with the frozen events material the full envelope deep-equals the FIX gold sample
  (`snapshotId` = sha256 of the events bytes, first 16 hex, matching `recompute.mjs`).
- Per-project input, in order of precedence: `docs/engineering/scorecard/events.json` (canonical frozen-contract material: used as the whole events
  document; `metricPolicyVersion` other than `scorecard-metrics.v1` → local diagnostic, no guessing) — otherwise the real scan:
  `.flow.json` (name), `docs/engineering/evidence/agent-runs.jsonl` (runs; old rows without the identity triple stay unattributed; malformed lines
  count into `coverage.ledgerInvalid`), `docs/engineering/tasks/*.task.json` (declared identities from `role`+`estimate`, planned minutes),
  `docs/engineering/tasks/交付-*.md` (audit receipts → auditor verdicts; `## 需要决定` → decisions) and
  `docs/engineering/review/审查*.md` (lead verdicts; same-task later files model corrections, same `verified_against` across trees dedups as
  `cross_tree_duplicate`). Rework events are derived from CHANGES_REQUESTED verdicts whose task resolves to a declared card.
  Findings/missed-findings have no machine-readable real-file source in v1: those counts are disclosed as `unknown` (never 0) with the
  `findings_source_not_machine_readable` diagnostic, and the format itself is attributed to the follow-up batch.
- Ingestion guards (M6 pre-join checklist; the frozen modules and gold stay untouched):
  P3-A run dedup by `(runId, attempt)` (`duplicate_run_records`), P3-B timeouts only with a managed `verifiedBy`
  (`timeout_unverified_excluded`), P3-C `cost.kind:"estimated"` never sums into actuals (`estimated_cost_not_aggregated`; the actual/estimated row
  split awaits the module owner), P3-D all timestamps normalized to canonical UTC seconds before the lexicographic window comparison,
  P3-G `firstVerdictOfTask` re-derived from the earliest-at order the module uses, L-P3-3 unattributed-batch `modelFitReviews` stay visible with
  the `lead_unattributed` exclusion. Each guard emits envelope-visible diagnostics, never a silent fix.
- Envelope: `{schema:"scorecard.v1", asOf, snapshotId, projects[], evidence[], diagnostics[], nextCursor}`; projects ordered by `projectId`,
  model cards by the card key (auto before a concrete model), lead rows by `batchId×leadId`, evidence by id with `projectId` on every entry and
  `worktreeId` on run/adjudication/observation kinds; a single long evidence list pages at `SCORECARD_EVIDENCE_PAGE_SIZE` (host knob
  `FLOW_SCORECARD_PAGE` for tests) and `cursor` is snapshot-bound (expired → exit 2 / `-32602`, whole-query failure).
  Bad/unauthorized-but-injected projects degrade to local diagnostics; healthy projects keep projecting (L-001/L-002: one projection, entry-independent).
- Determinism and rollback: same bytes + same `asOf` are byte-identical (no wall clock when `asOf`/config resolve; scan mode hashes the canonical
  serialization). The scan writes nothing and skips symlinks. Rollback = `FLOW_SCORECARD_DISABLE=1` (runtime) or withdrawing the registration in
  `src/cli.ts`/`plugin/mcp-server.mjs`; the A2 `flow_project_status` path is independent and stays available either way.

## 6. Data formats

### 6.1 `.flow.json`

```jsonc
{
  "schemaVersion": 1,
  "project": "project name",
  "kit": { "path": "/absolute/path", "version": "v4.6" },
  "generator": "project-flow 0.0.1",
  "createdAt": "ISO-8601"
}
```

`schemaVersion` is planned (existing `.flow.json` files do not have it) to ease future migrations; `kit.path` uses an absolute path, reported by `doctor` when the machine changes.

### 6.2 Task package (v1, top-level flat)

**Format**: JSON stores the structured fields; **the top-level flat form is the only canonical model**, `brief` and `check-return` share one parser, and the same `task.json` is never converted along the way.

**Old-format migration**: old `access.*` / `review.*` are still readable, but stderr gives a per-field migration warning; when the top level and the nested form conflict, **the top level wins** with a warning. Do not write the nested form in new task packages.

```jsonc
{
  "id": "AUD24-T12",
  "title": "R1 P2 residual read paths and aggregation close-out",
  "role": "builder",                  // auditor | builder | reviewer | ops
  "objective": "R1 P2 residual read paths and aggregation close-out",
  "non_goals": ["no idempotency/migration changes", "do not touch production"],
  "repo": { "path": "/abs/repo", "head": "3a07dbe" },
  "read_only": false,
  "allowed_paths": ["src/services/analytics.service.ts", "tests/**"],
  "forbidden_paths": ["package*.json", "docs/audit/evidence/**"],
  "required_reading": [
    { "path": "07-基准/基准-软件工程质量标准-v1.0.md", "section": "§1.1 打分锚点" },
    { "path": "00-核心规范/工程质量与风险分级.md", "section": "R1—R6" }
  ],
  "risk": "L3",
  "criteria": [
    { "id": "A1", "statement": "the composite key only takes the analytics.view scope", "evidence": "test" }
  ],
  "experience": {
    "note": "project library lesson suggest: no match; generic library 06-通用经验: hit LESSON-GEN-013.",
    "candidates": [
      { "id": "L-002", "hit": "role=builder", "rule": "silent fallback equals an incident", "why": "both parameter bugs came from silence", "evidence": "DESIGN §10.1" }
    ],
    "rejected": [{ "id": "L-007", "reason": "false hit" }],
    "added": [{ "id": "L-020", "reason": "not covered by the machine" }]
  },
  "doc_impact": {
    "update": ["docs/DESIGN.md", "README.md"],   // repository-relative paths; absolute paths and .. segments rejected
    "note": "write an explanation when no document needs updating; at least one of update and note"
  },
  "red_lines": ["R1", "R6"],
  "output_schema": {
    "columns": ["Item", "Conclusion", "Evidence", "Missing"],
    "sections": ["Changed files", "Verification record", "Unverified", "Recommendations"],
    "max_words": 1500
  },
  "reviewer": "main",
  "review_level": "L3",
  "plan_version": 1
}
```

Not included: estimates, critical path, DAG, contract-freeze state (construction fields the original draft listed; not needed for one person and one batch today, to be added when construction tasks grow).

**`doc_impact` (optional, DOCSYS-02)**: `update` is a non-empty string array, each entry trimmed and normalized to a repository-relative posix path (`./`, backslashes and repeated `/` folded; absolute paths, Windows drive letters/UNC and any `..` segment error out directly); `note` is a non-empty string; at least one of the two is required. The field present but empty (`{}`, `update: []`, blank `note`) or of the wrong type → task-package parsing fails and the command layer exits 2 naming the field; **old task packages without the field behave the same**. Parsing/type validation lives in exactly one place, `src/core/task-package.ts`; `brief`'s `## Document impact` and `check-return`'s DOC-01 read the same `TaskPackageCommon.docImpact`; the two entry points share `hasDocImpactDeclaration` for the "undeclared" decision rather than each writing one.

**`experience` (optional, PF-EXP-01)**: a non-null, non-array object with `note` (optional trimmed string) and `candidates` / `rejected` / `added` (optional arrays of objects). Candidate fields are optional strings `id/hit/rule/why/evidence`; rejection/addition fields are optional strings `id/reason`. Empty arrays are legal; **at most three candidates** are allowed — a fourth is an input error, not a truncation. A `null`, array, wrongly typed list/element/sub-field all exit 2 naming the field. Parsing lives only in `src/core/task-package.ts` (`TaskPackageCommon.experience`), so `brief`, `dispatch` and `check-return` share one object and cannot drift. **Omitting the whole field keeps the legacy parse and the `## Experience\n\nNo hits` render byte-identical** (C1 compatibility boundary); an explicit object always enters the new rendering (see §8.2.1). No command searches, writes or promotes experience automatically.

#### 6.2.1 Optional `check_contract` (PF-CHECK-01)

A task package may declare a top-level, optional `check_contract`; `criteria[]` stays the acceptance denominator and every criterion must be referenced by at least one check. When the key is absent (or only `dispatch_contract` is present), the package keeps the legacy behavior exactly: the same parser output shape, brief text, check-return findings, diagnostic order and exit codes.

```jsonc
{
  "check_contract": {
    "schemaVersion": 1,             // integer constant 1
    "planVersion": 1,               // positive safe integer; equal to plan_version and dispatch_contract.plan_version when present
    "objectVersion": "facts.head",  // v1's only value; resolves to the verified delivery commit in the receipt
    "checks": [{
      "checkId": "INPUT-GUARD",     // ^[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*$, unique in the package
      "criterionId": "C1",          // exact criteria[].id, no trimming/case folding
      "criticality": "critical",    // critical | standard (both count in the denominator)
      "expected": "observable outcome",
      "evidenceMode": "automated",  // automated | manual | document
      "counterexample": {
        "caseId": "BAD-MODE",       // same character rule; CONTROL is reserved for the positive observation
        "stimulus": "how to build the bad input",
        "rejectIf": "what observation must reject it",
        "probeId": "PROBE-1"        // optional without a seal; required for critical automated checks when dispatch_contract exists
      },
      "owner": "builder-dsh",
      "reviewer": "lead"            // must differ from owner and equal the package reviewer
    }]
  }
}
```

Parsing is strict and shared: unknown keys, `null`, arrays in place of objects, wrong types, blank required strings, duplicate `checkId`/criterion IDs, dangling `criterionId`/`probeId`, an unmapped criterion and `evidenceMode:"auto"` all fail in `src/core/task-package.ts` (`parseCheckContract` in `src/core/check-contract.ts`) before `brief`, `dispatch`, `run` or `check-return` can produce a prompt, `--out` file, executor start or ledger row; the CLI maps this to exit 2 naming the field or ID. A valid contract is rendered by `brief` as `## Check contract` in contract order (criterion, criticality, evidence mode, expected, counterexample, seats) and is deterministic for the same input.

`objectVersion` is not a guessed future SHA: `facts.head` is resolved from the committed receipt at verification time. There is no v1 seal generator and no mandatory `dispatch_contract`; when a dispatch seal exists its existing validation still runs and the receipt's `sealSha256` must match. Without a seal, the formal binding is the task package read from the approved setup commit (`--base`), the package `planVersion`, the resolved `facts.head` and the committed receipt. Contract freeze, environment identity and run credentials remain PF-GATE-01B work.

#### 6.2.2 Optional `authoring` drafting-source contract (PF-AUTHOR-01A)

A task package may carry one top-level, optional `authoring` object recording who drafted it:

```jsonc
{
  "authoring": {
    "seat": "Astra",                       // exactly "Astra", or literally equal to waiver.substitute
    "output_ref": "session-01/AUD24-T12/v1", // <session>/<package id>/v<plan_version>
    "content_sha256": "d818…28db",         // 64 lowercase hexadecimal; shape only in 01A
    "waiver": {                            // optional; required when seat is not "Astra"
      "approval_ref": "owner-msg-2026-12-06",
      "reason": "Astra unavailable until 2026-12-10",
      "substitute": "MiniMax M4 via CodeBuddy"
    }
  }
}
```

- **Shape (shared parser, `src/core/task-package.ts`)**: `authoring` must be a non-null, non-array object; `seat`, `output_ref` and `content_sha256` are non-empty strings; `content_sha256` is exactly 64 lowercase hexadecimal characters; `waiver`, when present, is a non-null, non-array object whose `approval_ref`, `reason` and `substitute` are non-empty strings. Unknown subfields are ignored. Every violation names `authoring.<field>` (and the task id) and exits 2.
- **Semantics (`src/core/authoring.ts`)**: `seat` is case-sensitive `"Astra"`, or `waiver.substitute` literally equals `seat` (no trimming or case folding). `output_ref` is exactly three `/`-separated segments: a safe single session segment (non-empty, no `/`, `..` or NUL, not absolute), the package `id` verbatim, and `v<plan_version>` where `plan_version` is a positive integer. `content_sha256` is only shape-checked. An unused `waiver` on an `Astra` seat is legal.
- **Failure semantics**: the check runs in `brief`, `dispatch` and `run` on the same parsed snapshot, before the task book / prompt is rendered, before `--out` is written, before candidate profiles are resolved, before any executor starts and before any `agent-runs.jsonl` / `quota.jsonl` row. The commands surface their existing input error (`BriefInputError` / `DispatchInputError` / `RunInputError`), the CLI exits 2 with the task id and `authoring.<field>` and no stack trace, and no side effect occurs (an existing `--out` keeps its bytes, the fake executor is not started, the ledgers gain no row). `brief`, `dispatch` and `run` call the same `assertAuthoringDeclaration`; the shape parser is also invoked in `src/core/task-package.ts`, so a bad declaration wins over later package errors such as a malformed `experience` or path declaration.
- **Legacy compatibility**: omitting `authoring` keeps the old parse result, warnings, render and stderr byte-identical; 01A never rejects or warns about a missing declaration. `assertAuthoringDeclaration` has an explicit `requireDeclaration` switch; `true` rejects a missing declaration and is exercised only by pure functions and tests in 01A (the command wiring is PF-AUTHOR-01B).
- **Trust boundary (01A)**: this contract checks shape and package-internal consistency only. It does not read any exported original, does not recompute or compare `content_sha256`, and does not authenticate a human identity. A passing declaration is therefore **not** cryptographic or identity proof of provenance. Forcing a declaration on commands, verifying originals, recomputing digests, and rendering/recording the source in task books, prompts or the `agent-runs` ledger are PF-AUTHOR-01B work.

### 6.3 Receipt (delivery record)
Reuses the existing front matter:

```yaml
---
title: Delivery receipt AUD24-T12
doc_type: record
status: DONE            # DONE | DONE_WITH_UNVERIFIED | READY_FOR_REVIEW | BLOCKED | REJECTED
owner: builder sub-agent
last_verified: 2026-10-24
verified_against: 3a07dbe
---
```

Fixed body sections: `一句话结果 / 变更文件 / 逐条判据结论 / 验证证据（先红后绿）/ 未验证 / 自决记录 / 需要人工复核 / 本次发现 / 建议（单列）/ 经验系统交付检查`.

- `## 变更文件`: list each changed path in backticks (the basis of CR-04's declaration mode).
- `## 自决记录` / `## 需要人工复核`: free text (a list or a table). Write "无" (or "无新增") when empty; for a missing or empty section `check-return` only gives a stderr warning (old receipts still work); `review` and `handoff` use the same criterion to aggregate both sections for humans.
- `## 本次发现`: six fields — trigger signal / one-line conclusion / evidence / scope / invalidation condition / review date; write "无新增" when there is none. `lesson add` captures from here.
- P0A's old delivery records lack these two sections and are caught by CR-04 and `lesson add` under the new format; that is a format upgrade, not a regression.

#### 6.3.1 Formal `## 检查结果` and `## 交付事实`

A package with `check_contract` opts into a stricter receipt layer. The receipt keeps every legacy section and adds exactly one complete level-2 `## 检查结果` heading and exactly one `## 交付事实` heading, each with exactly one closed fenced `json` block. Duplicate/suffixed headings, multiple or unclosed blocks, bad JSON, unknown keys and missing required fields become receipt findings. Legacy receipts keep the old lenient parser width.

```jsonc
{
  "schemaVersion": 1,
  "taskId": "PF-CHECK-01",
  "planVersion": 1,
  "objectVersion": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb", // full lowercase commit OID, equal to facts.head
  "sealSha256": "…64 hex…",                                  // only when dispatch_contract exists; omitted without a seal
  "results": [{
    "checkId": "INPUT-GUARD",
    "criterionId": "C1",
    "state": "executed",              // executed | planned | skipped | pending_review
    "outcome": "pass",                // executed => pass|fail; other states => unverified
    "evidencePath": "docs/engineering/evidence/PF-CHECK-01/observations.json",
    "executedBy": "attempt-build-1",
    "reviewRef": "review-input-guard"
  }]
}
```

Each expected check has exactly one row. `planned`/`skipped`/`pending_review` rows carry a non-empty `reason`, remain unverified and must also appear under `## 未验证`; `fail` and `unverified` never complete a criterion. Rows are matched by `checkId`, never by array position, test title or command text.

The two-phase close-out is the intended order: the builder commits implementation and in-repo evidence as the delivery object **D** (`facts.head=D`), then commits a stage receipt whose still-unreviewed rows are `pending_review/unverified`; an independent review supplies review records and a provenance manifest outside the repository; only the receipt changes afterwards, and `check-return --base=<setup>` returns 1 until every row is executed, independently confirmed and source-complete. `FACT-03` continues to allow receipt-only commits after D and blocks any other committed path.

Trust boundary: in-repo evidence is read as `objectVersion:path` (regular file, full Git blob, declared in `facts.evidence[]`); independent review material is read from a controlled root outside the repository. With a dispatch seal, that root is `<seal_path>.sources`; without a seal, v1 uses `$FLOW_HOME/provenance/projects/<runner-ledger-basename>/<objectVersion>.json`. The root and its files are rejected when they resolve inside the delivery repository, traverse a symlink, escape the root, or fail the declared SHA-256. A missing manifest, an unclosed inventory, an unreadable source or an anonymous invalid ledger line yields `unverified`; a proven self-review or inherited implementation context yields `conflict`. Neither is downgraded to a warning.

### 6.4 Evidence JSON (`score` input)

```jsonc
{
  "standard": { "version": "v1.1" },          // must match the standard file version, otherwise exit 1
  "items": {
    "G1": { "score": 3, "evidence": "permission.middleware.ts:11" },
    "G2": { "score": 4 },
    "G3": { "unverified": true, "reason": "no recent penetration-test record", "next": "add the 2026-10 report" },
    "K1": { "na": true, "reason": "no multi-end" }
  },
  "dimensions": { "K": { "na": true, "reason": "no multi-end" } },
  "gates": [{ "id": "R1", "hit": false, "evidence": "docs/audit/..." }]
}
```

- Each dimension A—P must have at least one item, or `dimensions.<X>.na=true` + non-empty reason; both together → invalid.
- Item keys must be IDs that exist in the audit checklist (e.g. `G1`); an ID outside the checklist → exit 1.
- Each item is one of three: `score` (integer 0—4, optionally with a non-empty `evidence` string), `na:true` + non-empty `reason`, `unverified:true` + non-empty `reason` (`next` optional).
- In the checklist but not given by the evidence → `missing` (0 points, counted in the denominator); a missing item or an explicit unverified → `provisional=true`.
- `coverage` = has a score and non-empty `evidence` / (checklist item count − N/A); a score without evidence → `evidenceMissing`, not counted in coverage.
- `standard.version` must match the standard file version, otherwise exit 1.
- Any `gates[].hit=true` → the total is capped to the value in the standard (v1.1: 67.9, D); `hitGates` is always kept.

### 6.5 Experience ledger (`lesson` output)

The project ledger defaults to `docs/engineering/ledger/经验台账.md` and is appended by `lesson add --to=project`; the operator ledger is fixed at `$FLOW_HOME/experience/ledger.md` and appended by a default `lesson add`, with the header `# Operator lesson ledger` and IDs `OP-xxx`; a newly created project ledger uses `# Project lesson ledger`.

```markdown
## L-001 · <one-line conclusion>
- status: CANDIDATE
- source: <receipt path> @ <verified_against>
- recorded: <receipt last_verified>
- trigger: ...
- conclusion: ...
- evidence: ...
- scope: ...
- invalidation: ...
- review: ...
- content hash: <first 12 chars of sha256>
```

Legacy Chinese ledger labels (`- 状态：`, `- 来源：`, ...) are still accepted when reading old ledgers.

- IDs increment from `L-001`; the same content hash is rejected as a duplicate.
- `lesson promote` only generates a starter kit promotion proposal (E1/GLOBAL/PROPOSED); it writes no starter kit and changes no ledger.

### 6.6 findings JSON

See §4.3. Rule IDs look like `CR-01` and correspond one-to-one to §7.

### 6.7 Gate report (`gate` output)

Default `docs/engineering/evidence/gate-latest.json`:

```jsonc
{
  "head": "full commit SHA or null",
  "worktreeHash": "sha256 of git status --porcelain (excluding the report file) or null",
  "worktreeDirty": true,
  "configHash": "sha256 of the gate.json text",
  "standardVersion": "v1.1",        // paired standard document title version; null when unreadable
  "kitVersion": "v4.6",             // .flow.json kit.version; null when unreadable
  "ranAt": "ISO-8601",
  "ok": false,
  "steps": [
    { "id": "check", "name": "typecheck + all tests", "command": "npm run check",
      "status": "failed", "exitCode": 1, "durationMs": 1234,
      "stdoutTail": "…", "stderrTail": "…" }
  ]
}
```

- `status`: `passed` / `failed` / `skipped`; `exitCode` is `null` when terminated by a signal/timeout.
- `worktreeHash` excludes the report file itself, avoiding "writing the report makes it stale"; content changes in tracked dirty files do not change the porcelain hash (a known limitation).
- `handoff` uses `head` + `worktreeHash` to decide `current` / `stale` / `unknown`; an old report missing fields → `unknown`.
- Only the tail of stdout/stderr is kept (4000 characters); `handoff` reads this report as "the latest gate".
- **Not committed to Git**: `gate-latest.json` is a locally generated binding snapshot (with HEAD/worktree hash/time) and is listed in `.gitignore`; committing it makes it stale right after the next commit.
- `--dry-run` **writes no such report** and appends nothing to `runs.jsonl`; it only outputs a preview object (see §5.9 / §17.3), not a gate report.
- A formal signing run adds one optional `formal` block and nothing else to the legacy shape:
  `"formal": { "schemaVersion": 1, "approvalSha256": "...", "environmentId": "...", "cases": [{ "stepId", "checkId", "caseId", "expectedExit", "actualExit", "status" }] }`.
  A config without `formal` (and every legacy run) never emits the field. The plain `--report` and the archived `report.json` are the same byte sequence; the credential binds the archived copy's SHA-256.

#### 6.7.1 Formal archive formats

```
<archiveDir>/<runId>/approval.json    exact bytes of the approved approval file
<archiveDir>/<runId>/report.json      exact serialized formal GateReport (the signed report)
<archiveDir>/<runId>/credential.json  serialized GateCredential
<archiveDir>/index.jsonl             append-only hash chain
```

- `report.json`, `credential.json` and `index.jsonl` hashes are SHA-256 over the exact file bytes (UTF-8, full lowercase hex). `report.json`/`credential.json` use `JSON.stringify(value, null, 2) + "\n"`; the index row uses compact `JSON.stringify` with the fixed key order `schemaVersion,runId,issuedAt,credentialSha256,prevHash,entryHash`.
- The `entryHash` payload is the compact UTF-8 JSON of `{schemaVersion,runId,issuedAt,credentialSha256,prevHash}` in that key order with no extra whitespace; `prevHash` is `null` only for the first row. Each later row's `entryHash` commits the previous row; the last row transitively commits the whole chain.
- The credential records `approvalSha256` (raw approval bytes), `reportSha256` (archived report bytes) and `configHash` (raw config bytes); `credentialSha256` exists only in the index row, avoiding a self-hash cycle. The archive index is never rewritten: a failed append removes the unpublished credential and leaves an explicit interrupted directory.

### 6.8 Evidence index (`evidence` output)

`docs/engineering/evidence/index.json` is an array sorted by `name` ascending:

```jsonc
[
  { "name": "prod-logs-2026-10-25.log", "sha256": "…64 chars…", "size": 12345,
    "source": "/tmp/prod.log", "command": "journalctl -u api", "date": "2026-10-25" }
]
```

- An evidence item with the same name is refused by default; `--force` overwrites the file and replaces the entry with the same name (no duplicate).
- A corrupt index → exit 2, no fallback to an empty array.

### 6.9 Push token (`flow-push-token`)

Before a real push, `flow push` writes to `<absolute-git-dir>/flow-push-token`, plain text, one line:

```text
<full HEAD> <expiry epoch seconds>
```

- Mode 0600; default TTL 300s; `flow push` deletes it in a finally block (success, failure, and git terminated by a signal all delete it).
- Read only by the pre-push hook; it does not enter the worktree, is not committed and is not synced.
- It is per worktree (each worktree has a different git-dir), while the hook is the same copy in the common hooks.
- Legacy case: when the process is SIGKILLed the token can remain until it expires (at most 300s), during which a manual push is also allowed — part of "the default guardrail is not a hard guarantee".
- The run log records only `command=push` metadata and argv, not the token content or the command output body.

---

## 7. `check-return` rule list

| ID | Rule | Basis | Machine-checkable | Counterexample |
|---|---|---|---|---|
| CR-01 | Required receipt front-matter fields are complete | receipt standard | ✅ | missing `verified_against` |
| CR-02 | Every criterion in the task package has a conclusion | criterion binding | ✅ | 7 criteria but the receipt answers 5 |
| CR-03 | Evidence grading; inference must not pass as a conclusion | D3 five things | partial | "I think it is fixed" |
| CR-04 | Changed paths ⊆ allowed paths | out-of-bounds check | ✅ | changed `package.json` |
| CR-05 | The referenced `file:line` exists | reproducibility | ✅ | line number beyond the file length |
| CR-06 | A claimed fix must have a "red before" record | red-before-green | partial | only green, no red |
| CR-07 | Status must not be DONE when unverified items exist | failure handling | partial | unverified written as "passing" |
| CR-08 | `reviewer ≠ implementer` (L3) | independent review | ✅ | the same sub-agent self-checks |
| CR-09 | Task sheet "applicable experience" / delivery record "experience system delivery check" is non-empty; "no match/无新增" also counts as filled | D8 | ✅ | empty field |
| CR-10 | Recommendations separated from conclusions | D3 | partial | a recommendation in the conclusion column |
| CR-11 | The receipt must contain "findings"; write "无" or "无新增" when there are none | D8 | ✅ | missing/empty section |
| CR-12 | Actual changes ⊆ the receipt `## 变更文件` declaration (with `--base`) | RV-10 | ✅ | actual changes beyond the declaration |
| DOC-01 | Documents in the task package `doc_impact.update` must appear in the receipt `## 变更文件` (posix-normalized, exact match) | DOCSYS-02 | ✅ | declared an update to `docs/DESIGN.md` but the receipt does not list it |
| CR-14 | Formal `## 检查结果` exists once, is structurally valid, binds the approved task/plan/object/seal, and maps exactly one row per contract check with the right `criterionId` | PF-CHECK-01 | ✅ | duplicated, missing, unknown, replayed or wrong-criterion result |
| CR-15 | Every row's committed evidence supports its stated execution; automated checks carry a `CONTROL` and, when critical, the contract counterexample with the expected inner exit; no suite-total or title-only claims | PF-CHECK-01 | ✅ | outer suite green but the named check has no observation, or the contract counterexample is missing |
| CR-16 | Every mode has an independent review record pointing at the actual actor, object, blob, locator and counter-evidence; an observed rejection blocks the claiming row | PF-CHECK-01 | ✅ | builder self-attestation, dangling `reviewRef`, or review says `reject` while the row says `pass` |
| CR-17 | Every reviewer is compared with the full set of implementers across related tasks/attempts; proven independence is required, missing sources are `unverified`, proven self/inherited context is `conflict` | PF-CHECK-01 | ✅ | same execution session, ancestor/descendant context, or a failed builder's context inherited by the reviewer |

"partial" = the structure is checkable, the content needs human sampling. **Machines catch form first; the main reviewer only checks whether conclusions hold.**

**Current implementation status**: CR-01/02/04/05/06/07/08/09/11/12 and DOC-01 are implemented (`src/core/rules.ts`); CR-03/CR-10 are not implemented and remain for human sampling. CR-06 only verifies the form "red before green / exit 1 before exit 0" and does not prove the red is real; CR-07 only looks at the first token of status; CR-11 only requires non-empty content, so "无"/"无新增" counts as an answer; CR-12 runs only with `--base`, and without `--base` it explicitly warns that scope is limited; DOC-01 only compares whether the declared documents appear in the receipt, not whether their content was really updated (that needs human sampling).

**Formal check contract status (PF-CHECK-01)**: packages without `check_contract` keep the legacy report shape, findings order and exit codes (no `checkCoverage`). Packages with `check_contract` run CR-14/15/16/17 in `src/core/check-contract.ts` and `src/core/check-provenance.ts`, driven by the command layer (`src/commands/check-return.ts`) which owns Git reads, the full `readAgentRunRecords` ledger and the controlled provenance-manifest root. Formal input errors exit 2; a formal `error` exits 1. Coverage is additive and per-check (`checkCoverage.items[]` with `criterionId/checkId/state/outcome/evidencePath/executorRef/reviewerRef/independence/reasonCodes`, plus `attemptsConsidered[]`); the aggregate count never replaces a per-check verdict. `checkCoverage` is emitted only for formal packages.

**CR-16 per-check downgrade (PF-CHECK-01-FIX)**: Every non-implementer review role (`auditor`, `reviewer`, `lead`, `human`) must resolve to an attempt whose `seat` equals the contract `checks[].reviewer`; a different seat adds `REVIEW_SEAT_MISMATCH`. A `builder` or `ops` reviewer adds `REVIEW_ACTOR_IS_BUILDER`, and a reviewer seat equal to `check.owner` adds `REVIEW_SEAT_MATCHES_OWNER`; both are proven role/seat conflicts. Any CR-16 reason code on a claimed pass changes the row `outcome` to `unverified`; an already-failed row (`outcome: fail`, including `REVIEW_CONFIRM_ON_FAIL`) keeps `fail` and is never upgraded to pass. The row `independence` becomes `unverified` for every CR-16 reason code unless a proven CR-17 role/identity/lineage conflict applies, in which case `conflict` wins. This covers reject/unverified decisions, check/evidence/object/blob/seat mismatches, template/empty or incomplete locator, missing review record, unresolved reviewer/executor, duplicate `reviewRef` and unverified review source, while a valid independent review on another row keeps `pass/independent`. Downstream consumers must read `outcome` and `independence` together with `reasonCodes`: `pass` is acceptable only when `independence: independent` and `reasonCodes` is empty; `conflict` always outranks `unverified` for independence, and no aggregate count substitutes for the per-row verdict.

**Document-impact warning (not a CR rule)**: when the task package has no `doc_impact`, `check-return` appends a stderr warning (DOC-01 has no list to check), and `brief` also warns on stderr while writing "not declared" in the task-book body. The criterion is shared through `hasDocImpactDeclaration` in `src/core/task-package.ts`; the warning does not enter `findings`, does not change `summary` or the exit code, and old task packages keep working.

**Experience search-record warning (not a CR rule)**: when the task package `experience`'s `candidates`, `rejected` and `added` are all missing or empty arrays and `note` is missing or blank, `check-return` appends a stderr warning hinting to run `lesson suggest` first and to read the starter kit `06-通用经验`. Any non-empty field counts as a library lookup (even when every candidate was rejected), and the warning does not appear. The criterion is provided uniformly by `hasExperienceRecord` in `src/core/experience.ts`, and `brief` shares the same judgement. It does not enter `findings`, does not change `summary` or the exit code; old nested task packages already have a migration warning and still get this warning by the same rule.

**Findings six-field warning (not a CR rule)**: when the receipt's exact `## 本次发现` section content is not "无"/"无新增"/"无新增经验" and does not satisfy `lesson add`'s six-field format (trigger signal / one-line conclusion / evidence / scope / invalidation condition / review date, one field per line starting with `-`, non-empty values, Chinese or English colon accepted), `check-return` appends a stderr warning hinting that `lesson add` will fail and asking to rewrite it as one six-field lesson (write "无新增" when there is none). The format decision is provided by `isNoDiscoveryContent` / `missingDiscoveryFields` in `src/core/experience.ts`. A section that only carries disposition lines has nothing to capture, so the format warning is suppressed for it; a started but incomplete six-field record still warns. The warning does not enter `findings`, does not change `summary` or the exit code, and complements CR-11, which only checks "the section exists and is non-empty".

**Experience-closure warning EXP-01 (not a CR rule, PF-EXP-01)**: `check-return` reads only the receipt's exact `## 本次发现` section and appends a named, non-blocking stderr warning when the loop is not closed. Closure is either one complete no-new declaration (`无新增…`) or at least one disposition line carrying both a clear action (`采纳` / `未采纳`) and a full source ID (`OP-` / `L-` / `KIT-` / `GEN-` / `LESSON-GEN-`) in the same line. IDs mentioned in other sections never count; bare prefixes, IDs embedded in a longer alphanumeric token (a leading dirty-word substring such as `NULL-001`), ID-only, action-only, bare `无`, free text and brand-new six-field discoveries with no citable source all trigger the warning. An ID followed by Han text in the same line (`采纳 L-001的做法`) is accepted; only the leading boundary guards against dirty words. The criterion is `hasExperienceClosure` in `src/core/experience.ts`. **Compatibility boundary**: old receipts cannot be reliably delimited from new ones (the `experience` object is already widespread, and file time / task ID are not trustworthy), so EXP-01 is a warning only: compliant content exits 0 with no warning, non-compliant historical content still exits 0. CR-09 / CR-11 keep their missing/empty-section errors (exit 1) and input errors keep exit 2. It never enters `findings`, `summary` or the rule-ID list.

---

## 8. `brief` generation rules

### 8.1 Role card (starter kit `08-角色卡/`, to be built)

Seven fixed parts: applicable tasks → required reading (path + section) → allowed/forbidden → criteria → output schema → red lines → evidence requirements.

The first four: auditor, builder, reviewer, ops.

**v0.1 status**: starter kit V4.5 has established `08-角色卡/` (auditor/builder/reviewer/ops, four cards). `brief` supports an explicit `--role-card=<path>`; by default it finds `<kit>/08-角色卡/<role>.md` by `role`, and when not found only warns and generates a task book without a role card; it does not read in-project drafts, keeping a single source.

### 8.2 Experience injection (D7)

- **Trigger strength**: path hits a glob > role/task tags > keywords (fallback for gaps);
- **Injection format**: one-line rule / why (one sentence) / evidence pointer (path#line or command);
- **Budget**: top-3, about 150 tokens;
- **Fundamental principle**: what can become a check should not rely on injection.

**v0.1 status**: candidates are written into the task package `experience.candidates` by the main session; retrieval is provided by `lesson suggest`, and `brief` still does not search or inject automatically. **PF-EXP-01 correction**: at most three candidates are legal — a fourth is a task-package input error (exit 2), and the old "render top-3 + truncation warning" behaviour is removed. `experience` is parsed once by `src/core/task-package.ts` and shared by `brief` / `dispatch` / `check-return`.
**2026-10-25 addition**: new `lesson suggest --role/--path/--tag` for machine candidate retrieval (hit reasons visible); the main session still selects and writes them into the task package, and `brief` does not inject automatically.

**2026-10-26 addition**: the four-step experience loop is written into `AGENTS.md` and the `project-flow` skill: the main session runs `lesson suggest`, selects candidates and writes the task package `experience` → the sub-session writes adopted/not adopted/new in the receipt → all new experience goes into the six fields of `## 本次发现`, and generic experience is additionally proposed in `docs/engineering/experience/GEN-<task ID>.md` (**rewritten and sanitized, not a copy of the project text**) → the main session reviews and runs `lesson add` / `lesson promote`; `promote` output contains project provenance and cannot be used directly as a generic entry. Before dispatch, the operator ledger, project ledger and starter kit `06-通用经验` must be checked (see §21), and the search result is written into the task package `experience`; the dispatch prompt must explicitly remind the sub-session to hand in experience; the operator ledger, project ledger and starter kit `06-通用经验` are separate domains, and the project side does not change `docs/kit`. The tool still does not inject or promote automatically.

**2026-10-26 tooling addition**: ① `lesson suggest --include-kit` turns "multi-source retrieval" into one command (two libraries at the time); after merging it is still bounded by `--limit`, and source status is explicit (see §5.7); ② the task package `experience.note` records the search conclusion, and `brief` renders `### Search record` before listing candidates (see §5.4); ③ `brief` before dispatch and `check-return` at receipt time append a stderr warning for a wholly empty experience record, without touching findings/exit codes (see §5.3/§5.4/§7); ④ DSH MCP equivalents: `flow_lesson_suggest`'s `include_kit` passes through CLI `--include-kit`, and `flow_check_return`/`flow_brief` put the stderr warning in the second content block (the first is the parseable JSON/task-book Markdown); the tool count stays 18 (see §18.1); ⑤ experience criteria converge into pure functions in `src/core/experience.ts`, and `check-return` additionally warns when `## 本次发现` is not "无"/"无新增"/"无新增经验" and not six fields (hinting that `lesson add` will fail, without changing findings/exit codes). Automatic promotion and automatic injection are still not done.

**2026-12-06 addition (PF-EXP-01)**: the loop is made visible without automating it — see §8.2.1.

### 8.2.1 Experience loop: query, record, receipt and manual capture (PF-EXP-01)

The loop has four human-owned steps. The tool only reads, renders and warns; it never searches on its own, never writes a ledger and never promotes.

| Subject and timing | Operation | Landing point |
|---|---|---|
| **lead, before dispatch** | Run `flow lesson suggest --include-kit --role=builder --path=src/commands/check-return.ts --limit=3 --json`. It reads three sources: the operator library `$FLOW_HOME/experience/ledger.md`, the project library `docs/engineering/ledger/经验台账.md`, and the starter kit `kit.path/06-通用经验/README.md` (`--include-kit`; source status stays visible when a library is missing). Write the actual three-source conclusion into package `experience.note`, the selected (at most three) hits into `experience.candidates`, and the returned-but-excluded hits plus reasons into `experience.rejected`. | Task package `experience` (see §6.2). No library file is written. |
| **builder, at delivery** | Read the task book `## Experience`; in the receipt `## 经验系统交付检查` record adopted / not-adopted (with reason) / new for each candidate, naming its source ID. `## 本次发现` either declares `无新增…`, lists same-line dispositions with full source IDs, or carries a complete six-field new discovery. A generic discovery also goes to `docs/engineering/experience/GEN-<task ID>.md`, rewritten and sanitized as a proposal; no generic discovery means no file. | Receipt `docs/engineering/tasks/交付-<task ID>.md`; optional `GEN-*` proposal. `docs/kit/**` is never touched. |
| **lead, after review** | Check the diff and evidence, then manually run `flow lesson add --from=docs/engineering/tasks/交付-<task ID>.md` (default writes the operator library) or the same command with `--to=project` for a project-only lesson. Only six-field `- field: value` lines are captured; `无新增…` is a no-op. | Operator library `$FLOW_HOME/experience/ledger.md` (`OP-xxx`) or project library `docs/engineering/ledger/经验台账.md` (`L-xxx`). This is the only write. |
| **lead + starter-kit owner, on promotion** | `flow lesson promote --id=<real OP-xxx or L-xxx>` renders a proposal (E1/GLOBAL/PROPOSED). The starter-kit owner decides whether to adopt it. | A Markdown proposal only: it writes neither `docs/kit/**` nor any ledger status. **Promotion is never automatic.** |

`check-return` closes the visibility loop with the non-blocking **EXP-01** warning (see §7): it reads only `## 本次发现` and asks for either a complete no-new declaration or a disposition line with a full source ID, so a reviewer can trace each injected candidate to its disposition. CR-09 still checks `## 经验系统交付检查`, CR-11 still checks `## 本次发现`, and the six-field format warning still serves `lesson add`. No rule is added and no exit code changes.

**Findings section-title boundary (PF-EXP-01-FIX, F-03)**: EXP-01 and CR-11 resolve `## 本次发现` by **exact** level-2 title only. The English `## Findings` alias, a suffixed heading such as `## 本次发现与建议`, or a `Findings` section placed before or after the exact one cannot answer for it; when only such a heading exists, CR-11 reports a missing `## 本次发现` (exit 1) and EXP-01 has no exact section to warn about. Every other receipt keyword keeps the generic alias/containment lookup in `findSection`, and `lesson add` still calls `findSection` directly, so its historical `Findings`/containment behaviour is unchanged. Same-line disposition accepts an ID followed by Han text (`采纳 L-001的做法`); a leading dirty word (`NULL-001`), a bare prefix (`L-`) and an action/ID split across lines still do not close.

`## Experience` rendering (one shared `renderExperience` in `src/core/brief.ts`, so `brief` and `dispatch` embed a byte-identical section):

| Input | Rendered section |
|---|---|
| `experience` omitted | The legacy `## Experience` / `No hits` bytes, unchanged (C1 compatibility boundary). |
| Explicit object, `note` missing / empty / blank | First `未记录经验检索`, then the copyable `flow lesson suggest --include-kit --role=<actual role> --limit=3 --json` command; candidates / rejected / added are still listed. |
| Explicit object, `note` present, no candidates, no rejected/added | First `### Search record` + the note verbatim. Render `检索无命中` **only** when the note contains the contiguous literal marker `三源均无命中`; every other note renders `未注入候选`, so an ambiguous note or an unreadable source is never inferred as zero hits. Ready-to-use zero-hit example: `{ "note": "已执行三源检索：operator/project/kit 均无命中（三源均无命中）。", "candidates": [], "rejected": [], "added": [] }`. |
| Explicit object, `note` present, no candidates, but rejected/added non-empty | First the note, then `未注入候选`, then every rejection/addition with its reason. **Leads record an unreadable or missing source in `rejected` with its reason**, so a "library missing / hits excluded" search is never written as `三源均无命中`. The marker does not override recorded hits. Free text is otherwise never parsed. |
| Explicit object, `note` present, candidates present | First the note, then every candidate (in input order) with its source fields. |

Rendering depends only on the task package and the existing role card: no clocks, no filesystem order, and the same input renders byte-identically on repeated runs.

### 8.3 The main session edits, it does not author (D8)

The machine provides candidates + hit reasons; the main session only adds/removes/rejects and writes one sentence of reasoning for each. Delete = false hit; add = the machine missed it (the trigger rule must be backfilled).

### 8.4 Determinism

The same input must produce byte-identical output twice (diffable); no timestamps, no random ordering, no dependence on filesystem traversal order.

### 8.5 Document impact (DOCSYS-02)

The task package's optional `doc_impact` (see §6.2) is rendered by `brief` as `## Document impact` after `## Experience`: `update` renders `- Needs update: `path`` one by one, `note` renders `- Note: …`; when undeclared it writes only `not declared`. `check-return` uses the same parse result to run DOC-01 (see §5.3/§7). Rendering depends only on the task package and is byte-identical for the same input; warnings go to stderr only and do not change the task-book body/exit code. **Not done**: does not check document section content, does not wire `doc_impact` into `handoff`/`auto`, does not reverse-generate receipt document sections.

---

## 9. Design decisions (D1—D10, kept)

| # | Decision | Key points |
|---|---|---|
| D1 | Starter kit positioning | standards + templates + baseline; **not responsible for scheduling**; "starter kit + executor = a system that can dispatch automatically" |
| D2 | Do not restructure directories; add role cards | add `08-角色卡/`, organize "which pages to take" by role; existing 00—07 untouched |
| D3 | Receipt and evidence standard | evidence grading / criterion binding / reproducibility / out-of-bounds check / judgement separation; red before green; three-level failure handling |
| D4 | P0 order | originally `brief` → `check-return` → `doctor` → `score`; **actually adjusted by evidence to `check-return` → `doctor` → `brief` → `score` → `lesson`** |
| D5 | Three lines of responsibility | judgement not delegated / single rule source (read-only snapshots allowed) / facts not generated |
| D6 | Experience funnel | field → project → generic; what can become a check should not remain a lesson |
| D7 | Experience injection | done inside `brief`; three trigger tiers; top-3; sub-agents do not browse libraries themselves |
| D8 | Task sheet two columns | applicable experience (filled at start) + findings (filled at finish); empty = not done |
| D9 | Starter kit backlog | role cards ×4, receipt standard, two-column templates, delivery-record experience column, bump to V4.5 (**still not executed on the package side; the tool side already supports it**) |
| D10 | In-repo read-only snapshot (2026-10-24) | `docs/kit/` holds a byte-for-byte starter kit snapshot (commit + `SNAPSHOT.sha256`); read-only, not modified in place; the source repository remains authoritative |

**Implementation status**: D6's "field → project" landed via `lesson add`, and "project → generic" generates a proposal via `lesson promote`; D7/D8 render the task package's experience candidates via `brief` (automatic retrieval not done); CR-11 is implemented (the receipt must contain "findings").

---

## 10. Technical assessment (2026-10-24)

### 10.1 Two silent bugs (fixed 2026-10-24)

| Input | Actual behavior | Should be |
|---|---|---|
| `node src/cli.ts index docs --check` (no `--out`) | prints the table, **exits 0** | report "`--check` needs `--out`", exit 2 |
| `node src/cli.ts scaffold X --kit /nope` (space-separated argument) | `--kit` treated as a boolean, **falls back to the default starter kit and scaffolds successfully** | read `/nope`, exit 2 |

The second is the most dangerous: the user specified a path, the tool ignored it, and still reported success.

**Root cause**: the hand-written `parseFlags` only recognized `--key=value`; a standalone `--kit` had the value `true`, and `resolveKit` only accepted strings, so it silently fell back to the default path; `/nope` became a second positional argument and was ignored. Flag combinations were not validated either (the `--check`/`--out` dependency, the `--write`/`--check` exclusivity).

**Fix**: switch to `node:util.parseArgs`; declare legal flags and dependencies per command; unknown flags, missing values and mutually exclusive combinations all exit 2; add failing cases before fixing.

**Verification**: see [`审查-P0A-2026-10-24.md`](engineering/review/审查-P0A-2026-10-24.md) §4.2; all 12 tests and 17 manual negative checks pass.

### 10.2 Status of four structural gaps

1. **Type checking**: ✅ wired in (§3.2), `npm run check` all green;
2. **CLI skeleton**: ✅ `parseArgs` + flag validation + `--json` + command-level tests are wired in; a unified `FlowError` is still missing (command-layer error classes substitute today);
3. **Config and starter kit contract**: ✅ `.flow.json` is read by `doctor`/`brief`/`score`; ✅ the starter kit path is explicitly specified via `--kit`/`FLOW_KIT` (no personal default); ❌ the version is still parsed from a Markdown heading, and a `kit.json` manifest is not done;
4. **Command-level tests**: ✅ 289 in total (including CLI, rules, standard parsing, checklist, atomic writes and the command layer).

### 10.3 Fix order

| Timing | Action | Cost |
|---|---|---|
| ~~now~~ | ✅ done (2026-10-24): tsc + engines + bin + the two bugs + command-level tests | 1—2 hours |
| ~~before writing `check-return`~~ | ✅ done: `core/` layering + `--json` + declaration mode (`FlowError` replaced by command-layer error classes) | about 1 day |
| ~~before writing `brief`~~ | ✅ done: config reading, optional role card, experience candidate rendering (automatic retrieval not done) | about half a day |
| ~~anytime~~ | ✅ Git repository created (baseline `4abe660`) | 10 minutes |
| ~~before writing `score`~~ | ✅ done: parse from the standard Markdown (numeric attachment not done) | needs a decision |
### 10.4 New risks after P0C

1. `score` depends on the standard Markdown table format; v1.1's grade forms/cap/coverage are adapted, but another table-structure change still exits 2 (intentional; a stable "numeric attachment" alternative is needed).
2. `lesson`'s ledger writes have a lock + atomic write; a `.lock` left by a crash needs a human to confirm before deletion (no timeout auto-cleanup).
3. `brief` does not validate the starter kit version; role cards were established with V4.5 (`08-角色卡/`, four cards), but a missing card still only warns.
4. The receipt template and `check-return` are out of sync: old P0A records lack `## 变更文件` / `## 本次发现`, and the new format is not yet in the starter kit template.
5. The `docs/kit` snapshot has been re-synced to starter kit `2f9877b` (v4.6); starter kit V4.5 is pushed to the remote, the V4.6 snapshot is pending a push, and the version information `brief`/`doctor` read is v4.6.
6. `gate` executes config commands with `shell: true`; a timeout only guarantees the main process is terminated, and the child process tree may remain; commands come from local config and are treated as trusted.
7. `evidence`'s index is written atomically; when `--force` overwrites an old file and the index write fails, the old content cannot be restored — it can only hint at rebuilding the index; concurrent adds can still lose to a later write.
8. `handoff` does not cover git edge cases such as detached HEAD, worktree/submodule and an empty repository; failures are treated as exit 2.

---

## 11. Roadmap

> Reordered on 2026-10-25 after an external review: first fix the three items that "make the tool lie", then close the P1 review items and P2.

| Phase | Content | Prerequisite |
|---|---|---|
| **P0-a foundation** | ✅ 2026-10-24: typecheck, engines, bin, the two silent bugs, command-level tests | — |
| **P0-b `check-return`** | ✅ 2026-10-24: 9 rules (including CR-11); CR-03/CR-10 remain for human sampling | — |
| **P0-c toolchain** | ✅ 2026-10-24: `doctor`/`brief`/`score`/`lesson`; `score` adapted to metric standard v1.1 | — |
| **P0-d review fixes** | ✅ **P0-1 single task-package model**, **P0-2 score denominator from the checklist**, **P0-3 gate report bound to HEAD** all complete | — |
| **P1 review items** | ✅ RV-04/05/09/10/16/17; ✅ RV-06 template sync (V4.5 role cards/receipt standard/two-column templates, pushed to the remote); RV-08 gate description closed out | P0-d |
| **P2 review items** | ✅ RV-14 experience retrieval; ✅ RV-11/13/15/18 contracts and process (§17); `ledger`/multi-project/DSH plugin postponed (see §17.5) | P1 |

**Key dependencies**:
- Starter kit V4.5 (`08-角色卡/` + `00-核心规范/回执与证据规范.md` + two-column templates) has landed, commit `9c7d0d5`, pushed to the remote; the `docs/kit` snapshot is synced.
- Metric standard v1.1 (187 items) is ready in both the snapshot and the live starter kit.

---

## 12. Open questions (need a decision)

| # | Question | Options | Leaning |
|---|---|---|---|
| Q1 | ~~`brief` vs `check-return`, which first~~ | decided: `check-return` first, v0.1 done on 2026-10-24 | — |
| Q2 | Where to read weights/thresholds from | decided for v0.1: A parse the Markdown table; B (numeric attachment) waits for the starter kit | — |
| Q3 | Who runs these two commands | decided: the main session; sub-agents only read the task book | — |
| Q4 | ~~Whether to create a Git repository now~~ | decided: repository created on 2026-10-24, baseline `4abe660` | — |
| Q5 | Where V4.5 is written | A open a separate starter kit workspace; B authorize this session to write an external directory | needs your decision (this session's sandbox covers only project-flow) |
| Q6 | Task package format/fields | decided: JSON + Markdown (`brief`/`check-return` implemented, fields in §6.2) | — |
| Q7 | ~~How `check-return` gets a diff in non-Git projects~~ | decided: v0.1 uses declaration mode (`## 变更文件`); git mode not implemented | — |
| Q8 | Task package location | `docs/engineering/tasks/<id>.task.json`, coexisting with the existing md task sheets | to be confirmed |
| Q9 | ~~Whether to add CR-11 (the receipt must contain "findings")~~ | decided: added on 2026-10-25, check-return has 9 rules | — |
| Q10 | ~~The grade for the 69 cap~~ | resolved by v1.1: cap 67.9 (D); `score` outputs per v1.1 | — |

---

## 13. Borrowed ideas and references

### 13.1 harden-scan's three-part pattern

Source: `Sivan757/dsh-agent-plugins` → `plugins/engineering/workflows/harden-scan.js` (MIT, by dsh-agent-plugins contributors). Only the pattern is recorded, not the implementation; this project does not depend on that plugin.

1. **Data fence**: code and "findings" are **data**, not instructions; declare the boundary before passing them to the next-level prompt and strip forged fence markers; credentials are given only as `file:line` + mask.
2. **Constrain output with a schema**: the receipt is a structured object; content outside the schema is not accepted.
3. **Adversarial refuter**: each finding gets an agent that "tries hard to refute it", required to open the referenced location and rejudge.

Our difference: the refuter only judges truth; **receipt format compliance** is still `check-return`'s job — separate duties, not merged.

### 13.2 External documents

- Node.js type stripping: <https://nodejs.org/docs/latest/api/typescript.md> (added in v22.6, on by default in v22.18.0 / v23.6.0, stable in v24.12 / v25.2).

---

## 14. Acceptance

A command counts as "done" only when all of these hold:

1. **Positive**: the golden sample runs — `check-return` uses the T11 trio (task sheet + delivery + review); `brief` uses the T12/T13 task books;
2. **Negative**: one counterexample per rule/flag, and the counterexample is red before green;
3. **Determinism**: the same input produces byte-identical output twice;
4. **Not silent**: errors always carry a path and a fix, and never fall back to defaults;
5. **Docs in sync**: README capabilities and exit codes match the implementation;
6. **Real case**: at least one real change goes through `brief → implementation → check-return --base → evidence → gate → handoff`; `version --json` on 2026-10-25 is the first (`DOGFOOD-01`, evidence and receipt filed).

---

## 15. External design review adoption (2026-10-25)

- Source: `docs/engineering/review/评审-project-flow-规划-2026-10-25.md` (GPT-6, 19 items)
- Conclusion: **all adopted**. 3 of them are P0 (the tool would "lie" without fixing them), 8 P1, 5 P2, and 3 are management/keep items.
- Decision principle: anything where "less filling/omission/stale results let a check pass" is P0; "works but unreliable" is P1; "installation/interface/metrics" is P2.

### 15.1 Grading and disposition

| # | Review comment (summary) | Level | Verification | Disposition |
|---|---|---|---|---|
| RV-02 | Task-package contract inconsistent: `brief` reads nested `access`/`review`, `check-return` reads the top level | **P0** | **verified**: `src/core/brief.ts:206` (`access.read_only`) vs `src/core/task.ts:6-16` (`allowedPaths`/`reviewer`) | unified into one `TaskPackage`; added a "generate → validate" end-to-end case |
| RV-03 | Scoring only requires ≥1 item per dimension, not compared with the standard's full item list | **P0** | **verified**: `src/core/standard.ts` has no item-count parsing; `src/core/score.ts:256-270` takes the denominator from `evidence.items` | parse each dimension's item count from the standard; missing items are "unverified", under-filling must not inflate the score |
| RV-07 | `gate-latest.json` is not bound to HEAD/worktree/config hash, and `handoff` references it directly | **P0** | **verified**: `src/core/gate.ts` has no head/commit/hash fields | the report gains `head`/`worktreeHash`/`configHash`/`ranAt`; applicability is marked when referenced |
| RV-04 | Evidence coverage basis: filling counts, no evidence pointer required | P1 | accepted (not checked line by line) | separate "filling completeness/evidence coverage"; verify the reference exists before counting |
| RV-05 | Rule version only warns and content can change; old standards apply the new N/A semantics | P1 | accepted | pin the starter kit commit or content hash; block incompatible versions formally |
| RV-06 | CR-11 is implemented but the template is not upgraded; docs say both "implemented/waits for V4.5" | P1 | **fixed**: V4.5 adds role cards, receipt and evidence standard, two-column templates | deliver template/checker/example in one batch; the old-receipt compatibility range is written into the standard |
| RV-08 | `gate` is described as read-only but actually executes shell commands | P1 | verified (`core/gate.ts` executes config commands) | correct the capability and risk description; state trust source/execution directory/timeout/child termination |
| RV-09 | `lesson` has no concurrency lock; `evidence` copies before writing the index, possibly inconsistent | P1 | **partially verified**: `core/lesson.ts` has no lock; `core/evidence.ts` shows no temporary file + rename | add lock/conflict detection; write the index with a temporary file atomic replace + consistency check |
| RV-10 | The out-of-bounds check only compares paths declared in the receipt, so omissions can bypass it | P1 | **verified**: `src/core/rules.ts:119-181` only parses `## 变更文件` | Git projects compare the actual diff with the declaration; non-Git projects say "scope limited" clearly |
| RV-16 | The default starter kit path is hard-bound to this machine; install mode and cross-platform are unverified | P1 | **verified**: `src/kit.ts:6` hard-codes `/Applications/...` | remove the personal-path default; explicit initialization + path rebinding; clean-environment acceptance |
| RV-17 | Acceptance mainly counts tests and lacks a real-project full-flow case | P1 | accepted | add a real case "initialize → task book → receipt check → gate → evidence → handoff" |
| RV-01 | Product positioning is clear; validate the loop first and postpone multi-project and plugins | keep | — | consistent with the P2 order, not expanded further |
| RV-11 | Single rule source: some check logic/standard paths are frozen in code | P2 | accepted | the starter kit provides a machine-readable list; the tool declares the supported rule version |
| RV-12 | Roadmap and priorities: close P1 before the foundation gaps are closed | management | — | §11 of this document reorders by P0→P1 (see below) |
| RV-13 | The human-review loop has no sampling ratio or mandatory-review condition | P2 | accepted | sample by risk; high risk is mandatory and records reviewer/evidence/code version |
| RV-14 | Experience candidates are still hand-written by the main session, short of the "editing only" goal | P2 | implemented | 2026-10-25 `lesson suggest` searches by role/path/tag; 2026-10-26 `--include-kit` merges the starter kit generic library and the task package `experience.note` keeps the search record; the main session still selects by hand |
| RV-15 | JSON output shapes vary; freeze output and error contracts before a plugin | P2 | accepted | freeze each command's output + error model + version field before plugin development |
| RV-18 | Outcome metrics lack baseline collection and re-measurement | P2 | accepted | fix the timing start/end; record manual time/rework/missed detections |
| RV-19 | Planning-document consistency (old descriptions mixed in) | management | — | maintain with the §16 change log and the three states "accepted/in development/planned" |

### 15.2 Acceptance criteria for the three P0 items

**P0-1 single task-package model**
- one `TaskPackage` (suggested YAML/JSON isomorphic), with `brief` and `check-return` sharing the same parser;
- case: the same `task.json` goes through `brief` to generate the task book → receipt → `check-return`, with no conversion and no missing-field errors along the way;
- counterexample: the old nested `access.*` must give a clear migration hint, not be silently treated as empty.

**P0-2 score denominator from the standard**
- parse each dimension's item count from the standard document (an error when the standard lacks counts, no fallback to defaults);
- a missing item in the evidence JSON → recorded as "unverified" and counted in the denominator; **the denominator must not be decided by the input**;
- counterexample: evidence filling only 3 high-scoring items must score clearly lower than the same evidence quality filling all 187.
- **Implementation basis (2026-10-25)**: the quality standard itself only gives weights/grades/cap, and per-dimension counts are in the paired `审计清单 v1.1` (187 items); `score` reads `<kit>/07-基准/基准-软件工程审计清单-v1.0.md` by default and `--checklist` overrides; missing/bad checklist exits 2.

**P0-3 traceable gate report**
- the report contains `head`, `worktreeHash` (or a dirty flag), `configHash`, `standardVersion`, `ranAt`;
- `handoff`/`score` output "whether it still applies to the current HEAD" when referencing gate results;
- counterexample: referencing an old report after changing one line of code must be marked "stale".

### 15.3 Impact on existing sections

- §4.3 output contract, §4.5 config and starter kit contract: add `configHash`/version-blocking semantics (P0-3, RV-05).
- §5.3 `check-return`, §5.6 `score`, §5.9 `gate`: change contracts per §16.2.
- §6.2 task package, §6.4 evidence JSON, §6.7 gate report: fields follow §15 of this document, with migration notes for old formats.
- §11 roadmap: the three P0 items come first, P1 review items next, P2 later.

---

## 16. Change log

| Date | Version | Change |
|---|---|---|
| 2026-10-24 | v0.1 | Six drafts: MRD, PRD, CAPABILITIES, DECISIONS, TASK-SCHEMA-DRAFT, REUSE-harden-scan |
| 2026-10-24 | v0.2 | Merged into this document; added the technical assessment (two silent bugs, typecheck, CLI/contract gaps), roadmap, open questions; old documents deleted |
| 2026-10-24 | v0.3 | Landed the `docs/kit/` read-only snapshot (v4.4 / `7ddbbda`, 76 files + checksum list); this project bootstrapped `docs/engineering/` and `.flow.json`; added D10 |
| 2026-10-24 | v0.4 | P0-a done: `typescript@7.0.2` + `@types/node@24`, `engines >=24`, `parseArgs` + command-level tests, the two silent bugs fixed; Git baseline `4abe660`; review records filed |
| 2026-10-24 | v0.5 | P0-b done: `check-return` v0.1 (8 form rules + `--json` + 52 tests); the review closed 3 bypasses (order, symlink, `DONE(...)`); first push `d1a0b98` |
| 2026-10-24 | v0.6 | P0-c done: `doctor`/`brief`/`score`/`lesson` (182 tests); score grade-range validation, lesson experience loop; batch review records filed |
| 2026-10-25 | v0.7 | Adapted to starter kit metric standard v1.1: four grade-table forms, cap 67.9 (D), unrounded grading, N/A no longer 1/3 whole-dimension exclusion, unverified/coverage/provisional (197 tests); the snapshot is still v1.0 pending re-sync |
| 2026-10-25 | v0.8 | `check-return` adds CR-11 (the receipt must contain "findings", write "无" or "无新增" when there are none); 9 rules, 200 tests |
| 2026-10-25 | v0.9 | P1 done: `handoff` (handoff facts), `gate` (gate orchestration + report), `evidence` (filing + sha256 + index); 227 tests; the project's `gate.json` runs end to end |
| 2026-10-25 | v0.10 | Adopted 19 external design review items (new §15): three P0 (single task-package model / score denominator from the standard / gate report bound to HEAD), eight P1, five P2; §0 risk and next steps updated |
| 2026-10-25 | v0.11 | Three P0 items done; P1 RV-04 coverage/evidence pointer, RV-05 version hash, RV-09 atomic write/lock, RV-16 explicit starter kit path done; 289 tests |
| 2026-10-25 | v0.12 | P1 RV-10 actual-diff comparison (CR-12) and RV-17 full-flow case done; 296 tests |
| 2026-10-25 | v0.13 | P2 RV-14 experience retrieval done (lesson suggest: role/path/tag + hit reasons); 310 tests |
| 2026-10-25 | v0.14 | P2 RV-11/13/15/18 contracts and process written into §17; ledger/multi-project/plugin explicitly postponed; 10 commands, 310 tests |
| 2026-10-25 | v0.15 | Starter kit v1.1 committed on the package side as `6840c51`; the whole `docs/kit` snapshot re-synced (77 files, v1.1 baseline), `SNAPSHOT.sha256` regenerated |
| 2026-10-25 | v0.16 | Starter kit V4.5 landed and pushed: role cards ×4, receipt and evidence standard, two-column task-sheet/delivery-record templates; `.flow.json` bumped to v4.5, `docs/kit` snapshot synced to `9c7d0d5` (82 files) |
| 2026-10-25 | v0.17 | RV-15 JSON contract v1 frozen: success schemaVersion/array and single-entry wrapping, failure error envelope (usage/input/config/evidence/conflict/internal), compatibility policy; 326 tests |
| 2026-10-25 | v0.18 | Real dogfood: one real `flow version --json` change went through brief→check-return --base→evidence→gate→handoff; 327 tests; task package/receipt/evidence filed |
| 2026-10-25 | v0.19 | Starter kit tagged `v4.5-2026-10-25`; release package `prepack` compiles `dist/` (Node 24 forbids stripping TS inside node_modules), `npm pack` + temporary install verified `flow version --json` |
| 2026-10-25 | v0.20 | DSH read-only MCP plugin landed: 7 tools, zero-dependency stdio server, DSH hot-loaded and tested in this session; 329 tests |
| 2026-10-25 | v0.21 | DSH Project Flow page: host API + settings slot page (version/doctor/gate/HEAD/handoff); installed into the desktop profile, requires a restart to load the bundle |
| 2026-10-26 | v0.22 | New `flow auto status/next` state machine + `AGENTS.md`; the DSH page plugin was removed because of a `ui-conversation` boot failure; 333 tests |
| 2026-10-26 | v0.23 | New `flow auto run` (advances continuously to a manual step); 334 tests |
| 2026-10-26 | v0.24 | New `flow audit init/brief/check/score`: 187-item plan, dimension task books, evidence validation, reusing score; 339 tests |
| 2026-10-26 | v0.25 | Audit improvement P0/P1: run log/`flow log`, generic lock, `evidence verify`, backup restore drill, CI, coverage thresholds, list limits, RUNBOOK, 0.1.0 + build-info, doctor D7; 364 tests |
| 2026-10-26 | v0.26 | Audit improvement P2: `audit mark/brief --missing/status`, 20 N/A rejudgements + 4 supplementary evidence items, governance ledger and retrospective, removed the task.ts compatibility layer; re-audit 71.2/C, 367 tests |
| 2026-10-26 | v0.27 | DSH integration: MCP 14 read-only + 4 safe-write (preview/confirm), the `project-flow` skill shipped; 371 tests |
| 2026-10-26 | v0.28 | Experience loop tooling: `lesson suggest --include-kit` two-library merge (source/limit/kit status), task package `experience.note` and brief search record, `check-return` missing-search-record warning; 392 tests |
| 2026-10-26 | v0.29 | Experience criterion extracted into pure functions in `src/core/experience.ts` (shared by `brief`/`check-return`); `check-return` warns when `## 本次发现` is not "无"/"无新增"/"无新增经验" and not six fields (hinting that `lesson add` will fail, without changing findings/summary/exit code); 410 tests |
| 2026-10-26 | v0.30 | Starter kit V4.6: generic lessons 015—017 promoted to ACTIVE, third proposal batch ACCEPTED; `docs/kit` snapshot synced to `2f9877b` (86 files); `.flow.json` bumped to v4.6; CR-09 clarified task-sheet "applicable experience" / delivery-record "experience system delivery check" |
| 2026-10-28 | v0.31 | The receipt gains `## 自决记录` / `## 需要人工复核`: `check-return` only gives a stderr warning for a missing/empty section ("无"/"无新增" counts as answered, old receipts keep working), and the criterion converges in `src/core/receipt.ts`; new `flow review --tasks` "change-batch review pack" (per-task two sections/unverified/one-line result + gate current/stale/unknown + `## Suggested next step (human judgement)` left blank, no current time); `handoff` Markdown appends `## Delivery self-decisions and review items` (only expands records with content, sums the count for old records; `--json` unchanged). The phase state machine and push guard are still unimplemented |
| 2026-10-28 | v0.32 | New default push guardrail: `flow guard install/status` (POSIX sh pre-push, 0755, idempotent, `--force` backup, worktrees install to common hooks) and `flow push` (clean worktree + gate valid for the current HEAD + `--review` as_of match or `--now --reason` trail; writes a 0600 token with TTL 300s then calls git push, cleaning the token on success or failure, and appends a `command=push` run-log entry; `--dry-run` validates only). The default guardrail is not a hard guarantee and `--no-verify` can bypass it; phase/autonomy/doc check are still unimplemented |
| 2026-10-29 | v0.33 | scaffold appends an idempotent managed `.gitignore` block in the target project (only `docs/engineering/evidence/gate-latest.json`, `runs.jsonl`; create when absent, append only missing entries when present, no change when both exist, idempotent across two runs, `--force` does not overwrite, append-only); the return gains `appended`, human output prints "append .gitignore (managed block)" when appending (creation is still covered by "create .gitignore", idempotent runs add no line); the generated project README gains the three "before dispatch / close-out" hints (commit the baseline before `--base`, put the review pack in an ignored directory or outside the repository, do not delete gate artifacts to get a clean worktree); 498 tests |
| 2026-11-01 | v0.34 | Document system minimal version (DOCSYS-01): new `flow doc init` (idempotently creates `docs/README.md`, `docs/summaries/README.md`, `docs/design/` and `docs/.doc-system.json`; skips existing files, never overwrites, does not scan existing documents) and `flow doc check` (missing/invalid/empty config → 2; the 9 metadata items, enums/dates, `verified_against` for active current-state/contract, deprecated `replaced_by`, local Markdown links → error; **does not check sections**, does not check the three generated sections, no legacy LESSON exception); `--json` is `{schemaVersion,ok,docsDir,checked,errors}`, exit 0/1/2; 6 dogfood documents in this repository are onboarded, `gate.json` gains a `doc-check` step (timeout 30000); 38 doc-system tests |
| 2026-11-01 | v0.35 | Document-impact loop (DOCSYS-02): the task package gains an optional `doc_impact` (`update` array of repository-relative paths / `note` explanation, at least one; empty/wrong type/absolute path/`..` segment → parse exit 2, old task packages unchanged); `brief` always renders `## Document impact` (undeclared writes "not declared" and warns on stderr, byte-identical for the same input); `check-return` adds DOC-01 (`doc_impact.update` must appear in the receipt `## 变更文件`, exact posix-normalized comparison, missing ones error per item and exit 1; note-only has no finding; undeclared only warns), existing CR rules and the `--json` contract unchanged; parsing/validation lives only in `src/core/task-package.ts` and is shared by both entry points; tests cover valid/empty/wrong type/absolute path/`..`, rendering and the default warning, DOC-01 positive and negative cases/note-only/old task packages |
| 2026-12-02 | v0.37 | New read-only `flow runs`: queries `docs/engineering/evidence/agent-runs.jsonl`, sorted by `at` descending by default (same time reverses file order), `--limit` defaults to 20, `--task`/`--role` exact filters; a missing ledger is an empty result with exit 0; bad lines (non-JSON/missing schemaVersion/field type mismatch) count as `invalid` with a stderr hint and do not block; valid lines are projected to `AgentRunEntry`; `--json` is `{schemaVersion:1,ok:true,path,total,invalid,records}`, exit 0/2; writes no ledger, starts no executor, does not change field definitions |
| 2026-12-02 | v0.36 | Team dispatch: new `flow dispatch` (role-aware prompt; auditor/reviewer get the read-only boundary first and load `skills/project-flow-auditor/SKILL.md`, builder/ops load `skills/project-flow-builder/SKILL.md`; all roles write the receipt to `docs/engineering/tasks/交付-<task ID>.md`) and `flow run` (`--profile` optional, resolved from `models.json` `roles[role]` or a same-named profile; every attempt writes `quota.jsonl` and `agent-runs.jsonl`, recording runId/taskId/role/reviewer/profile/model/executor/attempt/failure/receiptPath); `models.json` gains an optional `roles` mapping, `codex-ro`/`copilot` executors and the `{receipt}` placeholder (a read-only review slot uses `-o {receipt}` to land the receipt and requires a complete receipt as the last message); review roles must not change the repository, and implementers must not self-approve |
| 2026-12-02 | v0.38 | English product surface (PF-EN-01): CLI help/usage/human output/errors, source comments, test names/comments, `README.md`, `AGENTS.md`, `DESIGN.md`, `RUNBOOK.md`, `CHANGELOG.md` and the three skills translated to concise English; protocol headings, placeholders, starter-kit paths, historical `docs/engineering/**` records and Chinese compatibility fixtures stay; command names, flags, JSON shapes, exit codes and output ordering unchanged
| 2026-12-04 | v0.39 | MCP read-only project status (PF-OBS-01A2): plugin/mcp-server.mjs registers flow_project_status with readOnlyHint=true, input restricted to root/limit/cursor without additionalProperties, and returns project-status.v1; MCP only translates parameters and forwards the same src/core/project-status.ts projection as the CLI, so the two entries share snapshotId/nextCursor and normalized output; 19 tools total (15 read-only + 4 safe-write); independent audit 50/50 probes, npm run check 691/691 |; `npm run check` 607/607 |
| 2026-12-04 | v0.41 | scorecard.v1 real CLI/MCP dual entry (PF-OBS-01B1): `flow scorecard --json` + read-only MCP `flow_scorecard` (20 tools: 16 read-only + 4 safe-write) over the frozen contract; opaque authorized-root ids via `FLOW_SCORECARD_ROOTS=id=path,…` (paths/extra keys exit 2 / `-32602`, never cwd); bounded read-only scan of real receipts, verdicts and the run ledger (old and new ledger row shapes; invalid lines count into `coverage.ledgerInvalid`) plus per-project `docs/engineering/scorecard/events.json` frozen material; consumes the accepted scorecard-model/scorecard-lead projections, owns the public envelope (coverage/evidence/pagination/diagnostics); ingestion guards close the M/L audit P3 checklist (runId+attempt dedup, managed-only timeouts, estimated-cost isolation, canonical UTC window times, first-verdict flags, visible unattributed-batch fit); under fixed asOf the CLI/MCP full envelope deep-equals the FIX gold sample; findings without a machine-readable source stay unknown (never 0); `FLOW_SCORECARD_DISABLE=1` rollback preserves A2; npm run check 838/838 (see §5.21) |
| 2026-12-04 | v0.40 | project-status.v1 documents[] (PF-OBS-01A3): five allowlisted categories (plans/tasks/review/evidence/architecture) projected per (path, version) with docId/title/status/lastVerified/verifiedAgainst/docCommit/docBlob/targetHead/freshness/reason/locator/evidenceIds; freshness three-state judged only by `decideDocumentFreshness` (current = verified SHA equals target HEAD or ancestor with unchanged declared scope; expired only on explicit supersession or scope change without a newer binding — a HEAD advance or later verdict commit never expires; unknown otherwise with reason); latestReceipts/latestDecisions bind their own verifiedCommit/verifiedBlob; evidence and oversized/broken docs degrade to metadata + diagnostics; scan stays read-only and allowlist-bound (see §5.20.1) |
| 2026-12-04 | v0.41 | PF observation A4 (PF-OBS-01A4): new lazy detail adapter `plugin/observatory-detail.mjs` (`observatory-detail.v1`, index-only (docId, revision, locator) reads over explicit roots, admitted types only, evidence metadata-only, sensitive-name refusal, bounded git-history locate of old revisions, inert active-content flags, clock-free byte-deterministic envelope, exit 0/1/2 no-stack errors); MCP gains the 16th read-only tool `flow_document_body` (lazy spawn only on call, -32602 argument gate before any process, sanitized adapter-failure envelope; 20 tools total); `skills/project-flow/observatory/` freezes the card → lazy detail → retained-keys procedure; tests +16 (npm run check 722/722); README/DESIGN synced (plugin/README.md and AGENTS.md tool counts stay outside this batch's whitelist for the registry owner); real-host GUI rendering not machine-verified (no authorized isolated host window; frozen host has no third-party standalone-detail extension) — M4 recorded BLOCKED |
| 2026-12-04 | v0.42 | project-status A3 followup (PF-OBS-01A3-FOLLOWUP): latestReceipts/latestDecisions pick the newest version by provable date only (front matter last_verified YYYY-MM-DD or ISO-timestamp date, filename YYYY-MM-DD token fallback; content-hash order retired as a recency signal) with named latest-version-tie/latest-version-undated diagnostics and null version bindings while undecidable; the evidence category recurses exactly one level (`evidence/<TASK>/*.md`, metadata-only, shared 200-doc per-kind budget, path-derived stable duplicate-free ids; real-tree scans 132→144 and 213→406); git probe/status ceilings now report aggregate git-probe-cap/git-status-cap diagnostics with scan.truncated and a statusTruncated conservatively-unknown freshness rule instead of silent degradation; the F2 freshness value=null shape is ruled by the lead but NOT shipped: it provably breaks the frozen A4 consumers (observatory-detail D6 test + plugin `.value` read) outside this batch's allowed paths — patch and decision recorded in the F2 evidence; npm run check 899/899, typecheck/docs:check exit 0 (see §5.20.1) |
| 2026-12-04 | v0.43 | freshness unknown shape shipped (PF-OBS-01A3-F2, closing FOLLOWUP F2 per the lead option A): the undecidable document freshness Fact moves from `state=known`/`value='unknown'` to `state=unknown`/`value=null` (shared `factUnknown`, reason kept) while decided current/expired stay `state=known` with their actual tri-state string; the frozen A4 consumers move atomically — `plugin/observatory-detail.mjs` document view maps through `state` (known passes the value, anything else renders the string `unknown`, never null; the historical-revision synthetic Fact adopts the same unknown shape), observatory D6 asserts core state/value plus the view string, golden regenerated (only the 8 undecidable entries flip; current/expired byte-identical); no other shape consumer exists (mcp-server/scorecard/skills grep zero); tests follow red-before-green, typecheck/docs:check exit 0 (see §5.20.1/§5.20.2) |
| 2026-12-06 | v0.44 | Formal check contract (PF-CHECK-01, frozen owner option A): optional strict top-level `check_contract` parsed once in `src/core/task-package.ts` (unknown keys/types/duplicates/dangling IDs/unmapped criteria/`evidenceMode:auto` exit 2 before prompt, `--out`, executor or ledger side effects; valid contracts render deterministically in `brief`); receipts gain one strict `## 检查结果` and one strict `## 交付事实` block; CR-14 maps rows to the approved setup package/plan/object/seal, CR-15 checks committed per-check observations (`CONTROL` + contract counterexample for critical automated checks) and blob integrity at `facts.head`, CR-16 checks independent review records for every mode, CR-17 reconciles all related tasks/attempts from the full runner ledger and a controlled out-of-repo provenance manifest (`independent|unverified|conflict`); no mandatory seal in v1 (`facts.head` + setup `--base` + committed receipt), two-phase builder/stage-receipt → independent review → receipt-only commit, and legacy packages keep their exact output shape, diagnostics and exit codes (no `checkCoverage`) |


---

## 17. P2 contracts and process (2026-10-25)

> P2's code item RV-14 is done; RV-11/13/15/18 are contracts/process, written down first to avoid drift before plugin development; `ledger`/multi-project/plugin do not start without a spec.

### 17.1 RV-11 single rule source

- Rule implementations are currently centralized in `src/core/rules.ts`; `IMPLEMENTED_RULE_IDS` is the tool's **declared** support range (CR-01/02/04/05/06/07/08/09/11/12).
- Plan: the starter kit provides a machine-readable `rules.json` (rule ID, title, basis, version); the tool only declares "supports project-flow.rules/v1" and does not copy rule text into code.
- Until that list is ready, `doctor` does not validate the rule list; the CR rule count in `check-return` help follows `IMPLEMENTED_RULE_IDS` (there is also the separate document-impact rule DOC-01, which is not part of the CR numbering).

### 17.2 RV-13 human review sampling

| Risk/level | Minimum human review | Explanation |
|---|---|---|
| L1 | 1 per batch | may be sampled by the main session |
| L2 | at least 2 per batch or 20% | whichever is larger |
| L3 / R1 / R6 / S1 / S2 | **mandatory, not machine-only** | high-risk conclusions need a human signature |
| CR-03 / CR-10 | mandatory | the machine judges structure only |

The sampling record must state at least: reviewer, evidence, applicable code version (`verified_against` or HEAD), conclusion, date. Not recorded = not reviewed.

### 17.3 RV-15 JSON output/error contract (v1, frozen)

**Scope**: every command that declares `--json` (check-return, doctor, score, lesson list/suggest, handoff, gate, evidence add/list, runs, version). `scaffold/index/brief/lesson add/promote` do not declare `--json`; passing it goes through the `usage` error envelope as an unknown argument (exit 2).

**Success**: stdout is exactly one JSON object with top-level `schemaVersion: 1`.

| Shape | Commands | Form |
|---|---|---|
| Object | check-return / doctor / score / handoff / gate / runs | original fields + `schemaVersion:1` |
| Array | lesson list, evidence list | `{schemaVersion:1, entries:[...]}` |
| Single entry | evidence add | `{schemaVersion:1, entry:{...}}` |
| Search | lesson suggest | `{schemaVersion:1, entries:[...], limit}`; with `--include-kit` it appends `includeKit/kit/warnings`, and entries may carry `source` |

- `gate --dry-run --json` is also an object: `{schemaVersion:1, dryRun:true, configPath, reportPath, steps:[{id,name,command,timeoutMs}]}`; a preview writes no report or ledger and exits 0.
- A successful report with `ok:false` (check-return findings, doctor fail, gate failed) is still a report object, **not** an error envelope; exit code 1.
- On success stderr may still carry migration/limited-scope/experience-search-record warnings (JSON only guarantees a single stdout object; check-return's warnings are not counted in `summary.warnings`). MCP's `flow_check_return` passes such warnings through as a second content text block, with the first block still the stdout JSON (see §18.1).

**Failure**: under `--json`, stdout is exactly one error envelope, stderr is empty, and the exit code stays 1/2.

```json
{"schemaVersion":1,"ok":false,"runId":"a1b2c3d4","error":{"code":"input","message":"…","hint":"…","path":"…"}}
```

- v1 incremental field: `runId` (8 hex chars) is added only to the error envelope and the `gate` report; old clients may ignore it.
- `flow log --json` is `{schemaVersion:1,entries:[...],total,truncated,invalid}`; `--stats` is `{schemaVersion:1,stats:[...],total,invalid}`.
- `flow runs --json` is `{schemaVersion:1,ok:true,path,total,invalid,records}`; `total` is the post-filter hit count (before truncation) and `records` is the `AgentRunEntry` projection after `--limit` truncation.

`code`: `usage` / `input` / `config` / `evidence` / `conflict` / `internal`; `hint`/`path` are omitted when empty.

**Compatibility policy**:
- Within `schemaVersion=1`, only add fields; never rename/change types; array/single-entry wrapping is the fixed v1 shape.
- A breaking change (changing field meaning, removing a field, changing an array to an object) must bump `schemaVersion=2` and document the migration in help and this document.
- Plugins branch only on `schemaVersion`; they do not depend on stderr text.
- No machine schema validation/version negotiation is provided; the plugin validates `schemaVersion` itself.

### 17.4 RV-18 outcome metrics

- Fixed timing start/end: from "the main session receives the task" to "the task book can start work" = start latency; from "the sub-agent delivers" to "the main session's acceptance conclusion" = acceptance latency.
- Record each time: manual time, rework count, missed detections (found after acceptance), issues caught by the tool.
- No baseline has been collected; discuss whether "≤10 minutes" holds after 3 consecutive projects. Never report only the test count as the outcome.

### 17.5 Not started yet

- `ledger` (defect/risk IDs and state machine): fields, ID prefixes and the state diagram are undecided; decide when a real usage scenario appears.
- Multi-project index: validate the single-project loop first.
- DSH **web cards**: the page plugin remains stopped (§18.2); write operations already use "preview + confirm" in MCP (§18.1), while gate/auto run stay terminal-only (`gate --dry-run` gives a read-only preview, see §5.9).

---

## 18. DSH integration (MCP + skill, 2026-10-26)

### 18.1 MCP tools (17 read-only + 4 safe-write)

`plugin/mcp-server.mjs` is a zero-dependency MCP stdio server. Read-only tools are called directly; write tools go through "preview → confirm", and `confirm:false` only returns `wouldRun` without executing.

| Category | Tools |
|---|---|
| Read-only | `flow_version`, `flow_doctor`, `flow_auto_status`, `flow_brief`, `flow_check_return`, `flow_score`, `flow_audit_check`, `flow_audit_score`, `flow_audit_status`, `flow_audit_brief`, `flow_log`, `flow_evidence_verify`, `flow_handoff`, `flow_lesson_suggest`, `flow_project_status`, `flow_document_body`, `flow_scorecard` |
| Safe-write (confirm) | `flow_evidence_add`, `flow_lesson_add`, `flow_audit_mark`, `flow_evidence_repair` |

- **Not exposed**: `gate` (executes arbitrary gate.json commands), `auto run`, `scaffold`, `audit init`, `index --write`, `brief --out`, `lesson promote --out`; use the terminal CLI and explicit user consent. Before execution you can preview steps with the read-only `gate --dry-run [--json]` (runs nothing, writes no report/ledger); this round adds no MCP tool for it.
- **Three-source search (MCP)**: `flow_lesson_suggest` passes through ordinary `suggest` (operator + project) by default; when `include_kit` (boolean, default false) is true, `--include-kit` is appended to argv, and the first JSON content block carries `includeKit`, `kit` status and entries with `source=operator|project|kit`. The total tool count is unchanged by that flag (18 at the time; 19 since `flow_project_status`, PF-OBS-01A2; 20 since `flow_document_body`, PF-OBS-01A4; 21 since `flow_scorecard`, PF-OBS-01B1).
- **PF observation (MCP, PF-OBS-01A2)**: `flow_project_status` is read-only and takes only `root`/`limit`/`cursor` (unknown keys or wrong types → JSON-RPC `-32602` before any process; roots never default to the server cwd). It transposes to `flow project-status --json`, so both entries consume the single projection in `src/core/project-status.ts` — no judgement is duplicated in the server file. Over one content snapshot the MCP envelope deep-equals the CLI envelope (only the wall-clock `asOf`/`observedAt` may differ), with byte-identical `snapshotId`/`nextCursor` and identical paging; input errors keep the single-block error envelope + `isError` without a stack; the scan never writes (see §5.20).
- **Standalone detail (MCP, PF-OBS-01A4)**: `flow_document_body` is the lazy detail entry behind a card row. The server validates the argument surface (`doc_id` required, triple formats, roots like `flow_project_status`; anything else → JSON-RPC `-32602` before any process), then spawns `plugin/observatory-detail.mjs` (overridable via `PROJECT_FLOW_OBS_DETAIL`) **only on call** — startup, `tools/list` and the other tools never touch the adapter file (marker-tested). The adapter's JSON envelope passes through as the single content block (`isError` on non-zero exit); crash, missing module or non-envelope output is replaced by a sanitized `{ok:false,error:{code,message}}` block without a stack, and other tools keep serving (chat cold start stays unaffected). Judgements are not duplicated: the adapter resolves bodies through `flow project-status --json` itself (§5.20.2).
- **Scorecard dual entry (MCP, PF-OBS-01B1)**: `flow_scorecard` is read-only and takes only the §二 request surface `roots`/`role`/`window`/`asOf`/`cursor` (`additionalProperties:false`; path-shaped root ids and any other key → JSON-RPC `-32602` before any process; roots resolve against the host-injected `FLOW_SCORECARD_ROOTS` id→path registry and never default to the server cwd). It shells out to `flow scorecard --json`, so both entries consume the same `src/commands/scorecard.ts` scan and `src/core/scorecard.ts` envelope assembly — no judgement is duplicated in the server file; over one authorized set with a fixed `asOf` the MCP envelope deep-equals the CLI envelope and the FIX gold sample (see §5.21). The runtime rollback switch `FLOW_SCORECARD_DISABLE=1` fails both scorecard entries with an error envelope while `flow_project_status` (A2) keeps working.
- **Warning pass-through (MCP)**: the first content block of `flow_check_return`/`flow_brief` is always the raw CLI stdout (the former a JSON report, `JSON.parse`-able; the latter the task-book Markdown). When CLI stderr is non-empty (migration/limited scope/missing experience search record, etc.), a second `{type:'text', text: stderr}` block is appended. With no warning there is still only one block; an exit 2 input error keeps a single block + `isError`, and exit-code semantics match the CLI. The CLI is not changed. Clients reading only the first content block still get the complete artifact; the warning is ignored without affecting parsing.
- **skill**: `skills/project-flow/SKILL.md` explains when to use it, the full flow, the read/write tool mapping and the safety boundary; it is mounted into DSH via `@deepseek-ai/dsh-skill-filesystem`'s `bundledSkillDir`.
- DSH loading: in `~/.dsh/cordis.patch.yml`, `@deepseek-ai/dsh-mcp-client` (`serverName: project_flow`, stdio, cwd = project root) and `dsh-skill-filesystem` (skill directory); an example is in `plugin/README.md`.
- The default cwd is project-flow; when working on other projects, pass `dir` or an absolute path to every tool.
- Limits: one CLI call is limited to 120s; `flow_brief` outputs only and writes no file; the MCP write tools' `confirm` is a process constraint, and the final judgement remains human.

### 18.2 Web page (stopped and deleted)

`dsh-plugin/` was an attempt at a local DSH bundle; **not delivered, source deleted on 2026-10-26** (still visible in git history):

- host: `/api/project-flow/status` and `/handoff` once loaded fine (log `routes ready`).
- client: `client-ready` also ran; but after registration the DSH web boot reported `@deepseek-ai/dsh-client-ui-conversation: failed`, all 12 other UIs stayed pending, and the chat UI would not start.
- Handling: the dependency, bundle and directory were removed from the desktop profile; DSH started normally again.
- Conclusion: on the current DSH Next 0.2.1 line, this page's client registration is incompatible with `ui-conversation`; **the code is deleted, do not restore `dsh-project-flow`**. MCP + skill is the only integration path.
- MCP read-only tools are unaffected (§18.1).

### 18.3 Next

No DSH page; MCP keeps the read-only tools, and safe writes only go through "preview + confirm". Execution-type operations such as gate/auto run stay in the terminal and run after human confirmation; before executing, the read-only `gate --dry-run` can preview the steps (runs nothing, writes no report/ledger).

---

## 19. `flow auto` (state machine, 2026-10-26)

`flow auto` strings the existing commands together in starter-kit order so a model calls only one entry point:

```text
config → task → brief → receipt → check-return → gate → evidence → handoff
```

### 19.1 Two actions

| Action | Behavior |
|---|---|
| `auto status` | read-only, lists each step as `done/todo/blocked/warn/ready` and gives the next step |
| `auto next` | advances exactly one safe step; stops at a human step |
| `auto run` | runs safe steps continuously until complete/needs confirmation/failure; at most 10 steps by default |

`next` can do automatically:

- generate the task book (`brief`, writing `任务书-<ID>.md`);
- run `check-return` (read-only; compares the actual diff when `--base` is given);
- generate the handoff (`handoff`, output only).

`next` stops:

- receipt missing → `receipt` blocked, no fabrication;
- `check-return` fails → return findings and wait for a fix;
- `gate` → needs `--yes` (it executes the gate.json commands; run `gate --dry-run` for a read-only preview before a real run);
- evidence → needs `evidence add`, and does not guess the topic;
- config/task missing → blocked.

### 19.2 Arguments

```bash
flow auto status [--task=<json>] [--dir=<project>] [--base=<ref>] [--json]
flow auto next   [--task=<json>] [--dir=<project>] [--base=<ref>] [--yes] [--json]
flow auto run    [--task=<json>] [--dir=<project>] [--base=<ref>] [--yes] [--max-steps=10] [--json]
```

- A missing task package defaults to the newest `*.task.json` under `docs/engineering/tasks/`;
- The default directory is the current directory;
- `--json` success has top-level `schemaVersion:1`, and input errors go through the error envelope.

### 19.3 Boundaries

- Does not change code, write receipts/evidence, or commit/push;
- `gate` requires an explicit `--yes` (`gate --dry-run` is a read-only preview and does not need `--yes`);
- Results are still decided by the existing `check-return`/`gate` rules; `auto` does not invent a second set;
- `run` only executes safe steps continuously; gate still needs `--yes`, and a missing receipt/evidence still stops.

---

## 20. `flow audit` (audit automation, 2026-10-26)

Based on two starter kit standards:

- `07-基准/基准-软件工程审计清单-v1.0.md` (content v1.1, 16 dimensions, 187 items);
- `07-基准/基准-软件工程质量标准-v1.0.md` (content v1.1, weights/grades/cap).

### 20.1 Commands

| Command | Role |
|---|---|
| `audit init` | read the kit from `.flow.json`, generate `docs/engineering/audit/plan.json` (187 items, 16 dimensions, standard/checklist hashes) and `evidence.json` (187-item `unverified` skeleton) |
| `audit brief --dimension=G` | output the per-item task book for that dimension (with the checklist text, evidence requirements, the 187 denominator) |
| `audit check [--strict]` | validate evidence: unknown ID, score out of range, score without evidence; report coverage; `--strict` exits 1 on missing items |
| `audit score` | reuse the existing `score`, computing with the same standard/checklist/evidence |

### 20.2 Boundaries

- Does not make the 187 judgements for a human; does not collect evidence over the network; does not change the starter kit text.
- `evidence.json` starts fully `unverified`; "not collected" must not count as passing.
- `audit score` gives 0 points/0 coverage for the unverified skeleton, without fabricating scores.
- Mechanical probes are not implemented yet; what is automated today is "the denominator, task books, evidence validation, scoring".

### 20.3 Next

Audit task packages can be generated per dimension for sub-agents to audit in parallel, or read-only probes can be added (secret scanning, dependency audit, CI checks); conclusions still need human review.

---

## 21. Operator home and three-source experience library (2026-10-28)

### 21.1 Operator home

- `FLOW_HOME` takes explicit precedence and supports a leading `~/` expansion; when unset, `os.homedir()/.project-flow` is used.
- Resolution is a pure function (`src/core/home.ts`): it computes paths only and creates no directory, reads no file and writes no file.
- An empty `FLOW_HOME`, a relative path or an unexpandable `~user` → the command layer exits 2 and names the variable; doctor likewise exits 2 with a fix and does not fall back to defaults.
- The operator experience ledger is fixed at `$FLOW_HOME/experience/ledger.md`, and the action directory is created on demand when `lesson add` first captures; read paths and doctor are read-only.

### 21.2 Three-source experience domains

| Source | Location | ID | Write method | Purpose |
|---|---|---|---|---|
| `operator` | `$FLOW_HOME/experience/ledger.md` | `OP-xxx` | `lesson add` (default) | cross-project operator experience |
| `project` | `<project>/docs/engineering/ledger/经验台账.md` | `L-xxx` | `lesson add --to=project` | single-project evidence |
| `kit` | `.flow.json`'s `kit.path/06-通用经验/README.md` | `LESSON-GEN-xxx` | read-only search; promotion proposals reviewed by the starter kit owner | starter kit generic experience |

- `lesson suggest` merges `operator + project` by default; `--include-kit` adds `kit`. Each candidate carries `source`; ties follow `operator → project → kit`, and `--limit` applies after merging.
- `lesson list` defaults to `--source=all`, labeling each entry's experience domain; `--source=operator|project` reads a single source.
- `lesson promote --id=OP-xxx` produces a proposal marked "operator experience ledger/cross-project evidence"; `--id=L-xxx` is still treated as project evidence.
- A missing operator ledger is not an error: `lesson suggest --json`'s `operator` field gives `state/path/entries`; a corrupt/unreadable ledger exits 2 as a read/parse error (same as the project ledger).

### 21.3 Boundaries

- Project and operator experience share the same capture criteria, hash, six-field format, lock and atomic write pure functions; they differ only in storage location and ID prefix.
- The operator ledger is outside the repository and is not backed up with the project; backing up/restoring the project does not carry `~/.project-flow` automatically. When migration is really needed, copy it by hand and review.
- Operator capture runs the sanitization scan by default (absolute paths, Windows drive-letter paths, IPv4, emails, non-local URLs, long hex/UUID); a hit exits 1, and `--allow-unsafe` only overrides explicitly — it does not change content and does not mean sanitized.
- Starter kit `docs/kit` is still a read-only snapshot; `promote` only emits a proposal and does not write `docs/kit` or change ledger status.
- It does not automatically migrate existing `L-xxx` into the operator ledger, and does not do multi-machine sync/concurrency protocols.
