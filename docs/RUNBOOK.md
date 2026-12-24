---
title: RUNBOOK · project-flow
doc_type: guide
maintenance_mode: manual
status: active
owner: maintainer
audience: operator + agent
source_of_truth: this file (operating steps); implementation follows src/ and tests
last_verified: 2026-11-01
verified_against: not-version-bound
---

# RUNBOOK · project-flow

> Applies to: the local CLI of this repository (Node ≥ 24). It is not a production service — no long-running process, accounts or database.
> Commands run from the repository root by default; `flow` = `node src/cli.ts`.

## 0. Check status first

```bash
node src/cli.ts doctor --json          # config/starter kit/directories/gate freshness (D7)
node src/cli.ts auto status --json     # how far the current task has come
node src/cli.ts log --limit=5          # the last 5 runs (gate etc.)
node src/cli.ts gate --dry-run         # preview gate steps only: runs nothing, writes no report/ledger
node src/cli.ts doc check --dir=. --json  # document metadata/links (gate step 2; 0/1/2)
node src/cli.ts guard status --json    # whether the default push guardrail (pre-push) is installed/outdated
```

- `doctor` exit 0 = no fail; 1 = a fail; 2 = usage/read error.
- `auto status`'s `next` is the next step; `gate` needs human confirmation.
- When there are unverified items the report is marked "provisional"; do not treat provisional as a conclusion.

## 1. Install / build / version

```bash
npm ci                 # install from the lockfile (same as CI)
npm run build          # tsc → dist/, and writes dist/build-info.json
npm run check          # typecheck + all tests
node src/cli.ts version --json   # version + build (commit/dirty/builtAt/node)
```

- The version has a single source: `src/version.ts`; `package.json` must match, and `npm run docs:check` blocks a mismatch.
- `dist/` is not committed; release/install mode relies on the `prepack` build plus `build-info` for traceability.
- Upgrade: change the version → `npm run check` → `npm run build` → tag when needed; rollback: check out the previous tag → `npm ci` → `npm run build`, and verify with `build.commit` from `version --json`.

## 2. gate failure / timeout / stale

```bash
node src/cli.ts gate --dry-run          # preview the steps/commands/timeouts that would run (read-only, runs nothing)
node src/cli.ts gate --dry-run --json   # machine-readable: dryRun=true + configPath/reportPath/steps
node src/cli.ts gate --json             # run only after human confirmation (writes the report + runs.jsonl)
node -e 'const r=require("./docs/engineering/evidence/gate-latest.json"); for (const s of r.steps) console.log(s.id, s.status, s.exitCode, s.stderrTail)'
```

- `--dry-run` only previews: it runs no command, writes no `gate-latest.json` and appends nothing to `runs.jsonl`; an invalid config still exits 2 and is not relaxed for preview. Exit 0 only means "preview succeeded", not that the gate passed.
- The current `gate.json` has two steps: `check` (`npm run check`, 180s) and `doc-check` (`node src/cli.ts doc check --json`, 30s); a failure in the second step also stops immediately.
- Stop on first failure; later steps are recorded as `skipped`; read the concrete error in `stderrTail` first, and do not blame "flakiness" first.
- A single step's timeout is controlled by `timeoutMs` in `gate.json` (default 120000ms); on timeout the child process is terminated and the step is recorded as failed.
- The report is the "latest snapshot"; history is in `runs.jsonl`; `doctor` D7 warns when the report does not match the current HEAD/worktree.
- Stale report: rerun gate; do not hand-edit `gate-latest.json`.
- gate commands come from `gate.json` and are treated as trusted config; explain config changes in review.

## 3. Stuck lock

Lock files: `<ledger>.lock`, `docs/engineering/evidence/index.json.lock`, `runs.jsonl.lock`.

- Default wait is 2s; when a live process holds it, exit 2 and the hint includes the lock path.
- First confirm no other `flow` process exists: `ps aux | grep 'src/cli.ts'`.
- After confirming, add `--break-lock` to remove a stale lock:

```bash
node src/cli.ts evidence add ... --break-lock
node src/cli.ts lesson add ... --break-lock
```

- A lock older than 10 minutes, or held by an exited process on the same machine, is considered stale; do not hand-delete a live lock without confirming.
- To skip waiting, add `--no-wait` (fail immediately).

## 4. Evidence index corrupt / inconsistent

```bash
node src/cli.ts evidence verify
node src/cli.ts evidence verify --fix
```

- `verify` checks: index entries ↔ file existence, size and sha256; orphan files; it deletes no files.
- `--fix` does only two things: drop entries "in the index but with no file"; register orphan `<topic>-<date>.<ext>` files (source recorded as `(recovered)`).
- **A hash/size mismatch is never whitewashed**: the entry is kept and it still exits 1; first check whether the file or the index was changed; restore from `.backups/` when necessary.
- Index writes go through a temporary file + rename; `--force` backs up the old file before overwriting, and restores it when the index write fails.

## 5. Backup / restore

```bash
npm run backup          # .backups/: git bundle + worktree tar + manifest
npm run restore:drill   # restore into a temporary directory + doctor + audit check
```

- The backup contains: a bundle of all refs, modified/untracked files, `runs.jsonl`; it does not modify the worktree.
- **The operator experience ledger is outside the repository**: `~/.project-flow/experience/ledger.md` (or `$FLOW_HOME/experience/ledger.md`) is not packaged by `npm run backup` and does not travel with the project's git. To keep cross-project experience, copy that directory to a safe place separately and verify it by hand after a restore; do not put it into the project repository.
- The restore drill verifies that HEAD matches the manifest and runs `doctor --fix` (recreating empty directories git does not track), `doctor` and `audit check`.
- Drill logs are in `docs/engineering/evidence/restore-drill-*.log`.
- Principle: **if a backup cannot be restored, there is no backup**; drill at least monthly/before every release and record the duration (RTO).
- On failure the temporary directory is kept and the log carries its path; do not overwrite the current worktree directly.

## 6. Run log

```bash
node src/cli.ts log --stats --json
node src/cli.ts log --since=2026-10-26 --actor=alice
node src/cli.ts log prune --keep=500
```

- `runs.jsonl` is append-only; the last 500 entries are kept by default (prune is manual).
- Recorded fields: runId, time, command, actor, CI, HEAD, worktree hash, config hash, steps/exit code/duration.
- A local single user cannot prevent tampering; rely on the append-only convention + the file being in git history + read-only queries. Do not write secrets/customer data into the ledger.

## 6.5 Experience loop

```bash
# By default merges the operator ledger + project ledger; --include-kit also searches the starter kit 06-通用经验
node src/cli.ts lesson suggest --role=builder --path=src/commands/gate.ts --json
node src/cli.ts lesson suggest --role=builder --path=src/commands/gate.ts --include-kit --json
# MCP equivalent: flow_lesson_suggest {include_kit:true, ...} (the first JSON content block carries includeKit/kit/source)
node src/cli.ts lesson add --from=docs/engineering/tasks/交付-<task ID>.md
# By default writes the operator ledger $FLOW_HOME/experience/ledger.md (OP-xxx); the directory and header
# are created on first capture.
# Before operator capture it scans for absolute paths/Windows paths/IPv4/emails/non-local URLs/long hex;
# a hit exits 1. Add --allow-unsafe only after confirming the content is publishable
# (prints "unsanitized, needs review").
# Only six-field lines starting with `-` are captured (trigger signal / one-line conclusion / evidence /
# scope / invalidation condition / review date); a numbered list, a missing field or an empty value fails;
# write "无新增" when there is nothing new.
node src/cli.ts lesson add --to=project --from=docs/engineering/tasks/交付-<task ID>.md
# Project experience writes the project ledger (L-xxx), keeping the old behavior with no sanitization scan
node src/cli.ts lesson list --source=all --json
node src/cli.ts lesson promote --id=OP-001 --out=proposal.md
# OP-xxx reads the operator ledger and marks "operator experience ledger/cross-project evidence";
# L-xxx still reads the project ledger
# FLOW_HOME must be an absolute path; when empty/relative, lesson/doctor exit 2 and name the variable.
# An explicit --ledger without --to is treated as the project ledger; --to=operator together with --ledger exits 2.
# A corrupt or unreadable project ledger/operator ledger exits 2 as a read/parse error; a missing operator
# ledger is not an error (suggest JSON carries the operator status).
# Before dispatch: when the experience record is empty (candidates/rejected/added all empty, note blank)
# brief warns on stderr, the exit code stays 0 and the task book is emitted as usual; non-empty
# rejected/added also counts as a library lookup
# When the task package has no doc_impact, brief/check-return also warn on stderr (exit 0; DOC-01 has no list to check)
node src/cli.ts brief --task=<task package.json>
# MCP flow_brief: the first block is the task book Markdown; when stderr has a warning the second block is the raw warning
# Receipt checks likewise warn about a wholly empty record (exit code unchanged);
# when `## 本次发现` is not "无"/"无新增"/"无新增经验" and not the six fields `- field: value`, a format warning is appended
# (hinting that lesson add will fail)
# DOC-01: documents in task package doc_impact.update must appear in the receipt's ## 变更文件 (missing -> exit 1, each named)
node src/cli.ts check-return --task=<task package.json> --receipt=<delivery.md> --base=HEAD
# MCP flow_check_return: the first content block is the stdout JSON; when stderr has a warning the second block is the raw warning
```

- **The main session mandatorily checks three sources before every dispatch**: default `lesson suggest` merges the operator ledger (`$FLOW_HOME/experience/ledger.md`) and the project ledger; adding `--include-kit` (MCP: `flow_lesson_suggest {include_kit:true}`) also checks the `.flow.json` `kit.path/06-通用经验/README.md` entry table. Entries carry `source=operator|project|kit`; three-source candidates merge by score (ties: operator → project → kit), and `--limit` applies after merging; a missing operator ledger is not an error (JSON `operator` status), and when the generic library is unconfigured/the directory/README is missing or no entry parses, stderr warns and `--json` carries `kit.state/reason`, never silently "no matches". Without `--include-kit` by default it is operator + project, not the project library alone.
- **Write the search record into the task package `experience.note`**: state "operator ledger: hit/no hit; project ledger: hit/no hit; generic library: hit/no hit", and write unselected candidates into `experience.rejected` + reason; when all three sources miss, still state it in the dispatch prompt. No dispatch without a search record: `brief` warns on stderr before dispatch (MCP `flow_brief` puts it in the second content block, the first block is still the task book), and `check-return` warns again at review time; both are warnings, not errors. The criterion is provided uniformly by `hasExperienceRecord` in `src/core/experience.ts` and shared by both entry points, not written twice.
- **The dispatch prompt must remind the sub-session to hand in experience**: the receipt states adopted/not adopted/new; all new experience goes into the six fields of `## 本次发现`; generic experience additionally goes to `docs/engineering/experience/GEN-<task ID>.md` without changing `docs/kit`; write "无新增" when there is none.
- **Receipt `## 本次发现` six fields**: each of the six fields occupies one line starting with `-` (`- field: value`, either colon accepted, values non-empty); a numbered list, a missing field or an empty value makes `lesson add` capture fail. At review `check-return` only gives a stderr warning for non-conforming content (hinting that `lesson add` will fail) and does not change findings/summary or the exit code; write "无新增" when there is nothing new, do not leave it blank.
- `brief` first renders `experience.note` as `### Search record`, then lists candidates/rejected; with no candidates but a note it writes "no candidates injected" instead of only "no matches".
- After the main session's review, `lesson add` captures candidates; project experience stays in the project ledger, and generic candidates go through `lesson promote` as a proposal, with the starter kit owner deciding whether to write them into `06-通用经验`.
- **Generic experience must be rewritten and sanitized**: rewrite the title, one-line conclusion, six fields and source pointer; remove project/client/product/system names, repositories/paths/hosts/IPs/tables/interfaces, ticket/commit numbers, business-specific terms and real data; keep only the method, technical trigger conditions, boundaries and abstract evidence. Use `SRC-xxx` or "internal project (sanitized)" as the source. `lesson promote` output carries project provenance and cannot be used directly as a generic entry.
- Write "无新增经验/知识/规则" when there is nothing new; do not force one.

## 6.6 Starter kit compatibility boundaries

- The task sheet "applicable experience" maps to the task package `experience`; the delivery record "experience system delivery check" maps to the same receipt section; CR-09's "applicable experience" refers to the task sheet side.
- Project experience goes to `docs/engineering/ledger/经验台账.md` by default; the starter kit `engineering-knowledge/` and JSON `knowledge-record.*` are suggested/optional formats, not hard constraints of this repository.
- Dynamic scheduling, goal decomposition and DAG are not automated; parallel tasks must have non-overlapping files, frozen contracts, and a single writer per file.
- R1—R6 are self-checked manually by the reviewer; `gate`/`check-return` do not decide red lines automatically.
- `check-package.py`/`check-doc-system.py`/`check-template-sync.py` are starter kit/target project tools; this repository's `npm run docs:check` only validates the snapshot and version.
- ADRs, incident reviews, interface contracts, failed attempts, problem records and project knowledge entries are maintained by the project itself.

## 6.7 Change-batch review pack

```bash
# A batch of tasks (comma separated): reads docs/engineering/tasks/<ID>.task.json and 交付-<ID>.md
node src/cli.ts review --tasks=OPHOME-01,EXP-MCP-01
node src/cli.ts review --tasks=OPHOME-01 --out=review-pack.md            # write a file; overwriting needs --force
node src/cli.ts review --tasks=OPHOME-01,EXP-MCP-01 --json         # machine-readable
node src/cli.ts review --tasks=OPHOME-01 --json --out=review-pack.md    # JSON to stdout, Markdown to a file
```

- The output is fixed: batch information (`as_of` = current git HEAD short SHA or `unknown`) → per task "one-line result / self-decisions / needs human review / unverified" → gate facts (`ok/head/ranAt`, plus `current|stale|unknown` against the current HEAD) → `## Suggested next step (human judgement)` left blank.
- The review pack states facts only: it does not say "pass/fail", gives no next-step advice, and writes no current time (byte-identical for the same input).
- Gate facts may be "current / stale / unknown"; **a stale report must not be treated as a current pass** — rerun gate first, then look.
- A missing task package or receipt, or an invalid ID (letters/digits/underscores/hyphens only, blocking path traversal) → exit 2 and name the path; do not use `--force` to hide unreadable input.
- Receipt sections: `## 自决记录` records autonomous decisions made mid-task by the sub-session, and `## 需要人工复核` records points a human must decide; write "无" (or "无新增") when empty. `check-return` only warns on stderr for a missing/empty section; `handoff`'s Markdown appends `## Delivery self-decisions and review items`: only delivery records with at least one non-empty section are expanded (a missing section prints "not provided"), and old records missing both sections are only summed up at the end as "N older delivery record(s) omitted: neither section provided"; the `--json` contract is unchanged.
- The review pack is human input, not a review conclusion: review conclusions are still written separately as `ACCEPTED / CHANGES_REQUESTED / BLOCKED`.

## 6.8 Push guardrail (install / daily use / exceptions / bypass)

```bash
# Install (once per clone; linked worktrees share common hooks, so no need to install in every worktree)
node src/cli.ts guard install [--force]
node src/cli.ts guard status [--json]     # installed / outdated / missing / not-git

# Daily use: pass gate first, then push with the review pack; everything after -- is passed to git push verbatim
node src/cli.ts gate --dry-run            # see what would run (read-only)
node src/cli.ts gate                      # run after human confirmation; writes gate-latest.json + runs.jsonl
node src/cli.ts review --tasks=<ID[,ID]> --out=.scratch/review-pack.md
node src/cli.ts push --review=.scratch/review-pack.md -- origin main
node src/cli.ts push --dry-run --review=.scratch/review-pack.md   # validate only, write no token, do not push

# Exception: skip the review pack explicitly, but a reason is mandatory (the reason goes into runs.jsonl argv)
node src/cli.ts push --now --reason="reviewer gave verbal approval; docs only this time" -- origin main

# Inspect the push trail
node src/cli.ts log --command=push --limit=10
```

- **Preconditions**: the `gate` report must exist, have passed, and its `head` + `worktreeHash` must still be `current` for the current code; when the worktree has changes (except the two local artifacts `gate-latest.json` and `runs.jsonl`) `flow push` refuses. Rerun gate after changing code/committing.
- **Review pack path**: write to an ignored path such as `.scratch/`. The review pack's `as_of` is the HEAD at generation time; **committing the review pack moves HEAD forward and makes as_of expire immediately**, so it must be regenerated. as_of accepts a full SHA or a prefix (`flow review` writes the short SHA).
- **Token**: before a real push, `flow push` writes `<git-dir>/flow-push-token` (0600, one line `<HEAD> <epoch>`, default 300s); the pre-push hook only accepts this token; success, failure and git being terminated by a signal all delete it in a finally block. A linked worktree's token sits in its own git-dir, so they never cross.
- **Hook location**: `guard install` writes the hooks directory git **actually reads** (a normal repository: `<absolute-git-dir>/hooks`; a worktree: common hooks). Do not hand-write a hook into a worktree's git-dir — git will not execute it.
- **Conflicts and overwrite**: an existing different hook without `--force` → exit 1, old file unchanged; `--force` first backs up to `pre-push.bak`, then overwrites. `guard status` still exits 0 for missing/outdated (it is a report); `install` in a non-git directory exits 2, and `status` reports `not-git`.
- **Bypass (explicit responsibility)**: `git push --no-verify` skips the hook; you can also leave the hook uninstalled, point `core.hooksPath` elsewhere, or push from another worktree without the hook. These all bypass the default guardrail and are informed choices, not a "guardrail failure bug".
- **The default guardrail is not a hard guarantee**: it only prevents slips and makes "a push without gate/review" take one more explicit action; a real hard guarantee comes from remote branch protection, CI validation or human approval. The hook does not handle remote authentication or networking either.
- **Non-interactive**: `flow push` sets `GIT_TERMINAL_PROMPT=0` when calling git, so missing credentials/required interactive input fail immediately (it does not hang). Configure credentials locally first; `--dir` should be the repository root, consistent with gate's path basis.
- **Run log**: every real `flow push` appends `command=push` (runId/ts/argv/head/worktreeHash/ok/duration); the command output body is not written; `--dry-run` records nothing. A run-log write failure only warns on stderr and does not change git's exit code.
- **Exit codes**: a `push` validation failure is 1 (guardrail refusal) or 2 (usage/read/environment); the real `git push` exit code is returned unchanged (the token is cleaned up first on success or failure). With `--json`, stdout has a single object and git output goes into `stdoutTail/stderrTail`.

## 7. Tests and coverage

```bash
npm run test:coverage   # Node native coverage over src/**; thresholds lines 88 / branches 68 / functions 94
npm run docs:check      # starter kit version, package/version.ts consistency
npm run deps:check      # npm audit (blocking on high/critical) + outdated report
```

- `test:coverage` counts only production sources under `src/**` (`--test-coverage-include='src/**'`, with `tests/**` excluded), so helper scripts such as `scripts/**` and temporary `/tmp` fixtures do not dilute the `all files` table; the 88 / 68 / 94 thresholds are unchanged.
- The coverage thresholds are currently slightly below the baseline (89/71/95); they are for preventing regressions, not chasing numbers.
- When a test fails, read the concrete assertion first; do not use `--test-name-pattern` to filter red cases away and call it green.
- When adding "does not exist/boundary" cases, first use input that definitely exists to confirm the path really reaches the business logic (prevent false green).

## 8. Audit rerun

```bash
node src/cli.ts audit check --strict
node src/cli.ts audit brief --missing      # list only missing/unverified items, with the checklist text
node src/cli.ts audit mark --id=G1 --na="no login surface" --review-by=2027-04-26
node src/cli.ts audit mark --id=I1 --score=3 --evidence="pure function derivation; tests/auto.test.ts"
node src/cli.ts audit score --json
node src/cli.ts audit status --json        # whether the report HEAD has drifted + suggested review date
```

- Audit judgement is still done by a human/model; the tool only fixes the 187 denominator, the evidence format and the scoring.
- `audit mark` writes a single evidence item only: na / unverified / score, one of the three; N/A must have a reason and a review date, and cannot be used to skip work not done.
- Before rescoring, update `docs/engineering/audit/evidence.json` and run `--strict`; while items are missing the report stays provisional.
- When the report does not match the current code, update `verified_against` and rerun.

## 9. CI / release

```bash
npm ci && npm run typecheck && npm run test:coverage && npm run docs:check && npm run deps:check && npm run build
```

- CI: `.github/workflows/ci.yml` (push main + PR + manual `workflow_dispatch`); runs on `macos-latest` with a 30-minute job timeout and `actions/checkout@v4` `fetch-depth: 0` (full history for history-dependent tests); read-only permissions, does not run gate, injects no secrets.
- Billing: GitHub-hosted `macos-latest` is free for public repositories; private repositories bill macOS minutes at 10× the Linux rate, so a 30-minute macOS job consumes 300 Linux-equivalent billing minutes.
- Branch protection must be enabled by hand in GitHub settings (not done in code).
- Do not push, do not commit `dist/`, and do not run `gate` in CI (a PR may change `gate.json`).

## 10. Time and paths

- `ranAt` / ledger `ts`: ISO-8601 UTC; cross-machine comparison uses it.
- `date` (evidence filename): local-timezone `YYYY-MM-DD`, used only for naming, not for cross-node ordering.
- All relative paths resolve against `--dir` or `--cwd`; indexes/reports/ledgers all live under `docs/engineering/`.
- When developing in parallel from worktrees do not use `git stash` (repository-level shared refs); use an independent worktree or a temporary directory.

## 11. Upgrade / rollback checklist

- [ ] `npm run check` green, `npm run test:coverage` meets the thresholds
- [ ] `npm run docs:check` green (the version is consistent in all three places)
- [ ] `npm run deps:check` has no high/critical
- [ ] `npm run build` and `version --json` has a commit
- [ ] `npm run backup` + `npm run restore:drill` PASS
- [ ] `doctor --json` D7 is ok or has no stale warning
- [ ] `node src/cli.ts doc check --dir=.` is 0 (the same command as gate's `doc-check` step)
- [ ] On failure keep the logs and temporary-directory paths and write them into the task receipt "unverified/findings"

## 12. Document check (doc)

```bash
node src/cli.ts doc init [--dir=<project dir>] [--json]     # idempotently scaffold the docs skeleton and config
node src/cli.ts doc check [--dir=<project dir>] [--json]    # validate managed documents; 0/1/2
node src/cli.ts doc check --dir=. --json                 # the same command as gate's second step
```

- The config file is fixed at `<project dir>/docs/.doc-system.json` and is the **single source** of the managed list; `init`, `check` and gate do not each keep a copy.
- Config fields: `format_version` (only 1 is supported), `project` (non-empty string), `allow_empty_managed_docs` (boolean), `managed_docs` (array of strings relative to `docs/`). Missing/bad JSON/wrong type/empty list (without an explicit allow) → exit 2; `check` hints at `flow doc init`.
- `doc init` only creates what does not exist: `docs/README.md`, `docs/summaries/README.md`, `docs/design/`, `docs/.doc-system.json`; existing files are skipped and never overwritten, and it **does not** put an existing DESIGN/RUNBOOK etc. into `managed_docs` automatically. Rerunning is idempotent.
- `doc check` validates for each managed document:
  - the 9 front-matter fields (`title`/`doc_type`/`maintenance_mode`/`status`/`owner`/`audience`/`source_of_truth`/`last_verified`/`verified_against`) are missing or empty;
  - the `doc_type` 9-value, `maintenance_mode` 3-value and `status` 4-value enums; `last_verified` is `YYYY-MM-DD`;
  - for `status: active` `current-state`/`contract`, `verified_against` must not be `not-version-bound`/`unknown`/`pending`/`tbd`;
  - `status: deprecated` must have `replaced_by` and the local target must exist (http(s) is allowed);
  - local Markdown links in the body (including images) must be reachable; http(s)/mailto/#/data and examples in fenced code or inline code are ignored; relative paths resolve against the document's directory;
  - a managed entry must be an existing `.md` inside `docs/`; out of bounds/missing/not `.md` is an error.
- **v1 explicitly does not check**: doc_type required sections, the three `generated` sections, the legacy LESSON exception, external links, reference-style links. The full rules remain the starter kit `check-doc-system.py`; do not take `doc check`'s green light as "document content is correct".
- Output and exit codes: human mode lists `[error] <relative path>: <message>` per item + `checked=N errors=M`; `--json` is fixed at `{schemaVersion:1,ok,docsDir,checked,errors:[{path,message}]}`, byte-identical for the same input twice; 0 no error / 1 errors / 2 input or config error, no stack traces.
- Common handling:
  - config missing → `flow doc init`; an existing project that only wants to manage some documents → edit `managed_docs` by hand, do not run `init` to overwrite;
  - broken link → fix the link or move the target file; `deprecated` → add `replaced_by` and confirm the target exists;
  - after adding a document, add it to `managed_docs`, then update the navigation in `docs/README.md`.
- When gate's second step `doc-check` fails, first rerun `node src/cli.ts doc check --dir=.` locally to see the per-item errors; do not delete `docs/.doc-system.json` or empty the list to "fix it green".


## 12.1 Document impact (doc_impact)

```bash
# Task package optional field; at least one of update and note
# { "doc_impact": { "update": ["docs/DESIGN.md"], "note": "explanation when not updating" } }
node src/cli.ts brief --task=docs/engineering/tasks/<task>.task.json
node src/cli.ts check-return --task=<task package.json> --receipt=<delivery.md> --base=HEAD
```

- Task package `doc_impact.update` entries must be **repository-relative paths** (posix; `./` normalized; absolute paths, Windows drive letters/UNC and `..` segments rejected), `note` is a non-empty string, and at least one of the two is required; the field exists but is empty/of the wrong type → exit 2 and name the field. Old task packages without the field behave the same.
- `brief` always renders `## Document impact`: update listed one by one, note shown as an explanation; when undeclared the body says "not declared" and warns on stderr (exit 0, the task book is still generated).
- `check-return`'s DOC-01: every update path must appear in the receipt `## 变更文件` (exact comparison after posix normalization; declaring `docs/**` cannot stand in for a specific document); a missing one is an error naming each and exit 1; note-only produces no finding; an undeclared `doc_impact` only gives a stderr warning and does not change findings/summary/exit code.
- Fix order: look at the paths DOC-01 names → add the real changes to the receipt `## 变更文件`; if you truly do not update it, remove it from the task package `doc_impact.update` and write a `note` explaining why. Do not write unchanged documents into the receipt just to pass the check (`--base` makes CR-12 compare the actual diff).
- Boundaries: DOC-01 only checks "do the documents declared for update appear in the receipt", not whether the document content/sections were really updated; `doc_impact` is not yet wired into `handoff`/`auto` and does not generate receipt sections in reverse.
