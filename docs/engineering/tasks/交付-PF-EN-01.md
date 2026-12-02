---
title: Delivery receipt PF-EN-01 English product surface
doc_type: record
status: READY_FOR_REVIEW
owner: lead (integration; slices A-G by builder subagents)
last_verified: 2026-12-03
verified_against: 332794c (task base) + working tree, 2026-12-03
risk: L2
---

# Delivery receipt: PF-EN-01 English product surface

## 一句话结果

PF-EN-01 is integrated. The product surface is English: CLI help/usage, human output and errors; source comments and developer strings; test names and comments; README, AGENTS, DESIGN, RUNBOOK, CHANGELOG and the three skills. Command names, flags, JSON shapes, exit codes and paths are unchanged. The final worktree has 107 changed paths from base 332794c; `npm run check` is 607/607 (duration 62612.780375 ms) and `npm run typecheck` exits 0. Four independent audits returned CHANGES_REQUESTED: the first found two P1s (dispatch human-error shape and untranslated `src/kit.ts`); both are fixed. The second found no P1, but flagged undisclosed parser aliases (English `Unverified` headings and an English `none` placeholder) and DESIGN drift (English ledger header/labels and the 604/605 count); the aliases were reverted and DESIGN was corrected. The third found no P1, but showed that the English docs and CLI hints still told users to write `none`/`no new`/`no additions`, which the parsers reject; a negative unit test plus an integration test now pin the rejection. The fourth found two remaining `CHANGELOG.md` entries with the same defect (`:37`, `:57`); both are corrected. All product guidance now names the accepted Chinese tokens (`无`/`无新增`/`无新增经验`). The ledger reader still accepts the English labels its translated writer emits while accepting legacy Chinese labels, covered by round-trip assertions added to the pre-existing `L-C13` test. The fifth independent audit returned ACCEPTED; the formal gate is still pending; `check-return` was re-run after this receipt revision and passed. No commit or push was run.

## 变更文件

107 paths from git diff --name-only 332794c, all inside the task package allowed paths:

- `AGENTS.md`
- `CHANGELOG.md`
- `README.md`
- `docs/DESIGN.md`
- `docs/RUNBOOK.md`
- `docs/engineering/plans/PF-EN-01-english-product-surface.md`
- `skills/project-flow-auditor/SKILL.md`
- `skills/project-flow-builder/SKILL.md`
- `skills/project-flow/SKILL.md`
- `src/cli.ts`
- `src/commands/agent-runs.ts`
- `src/commands/audit.ts`
- `src/commands/auto.ts`
- `src/commands/brief.ts`
- `src/commands/check-return.ts`
- `src/commands/dispatch.ts`
- `src/commands/doc.ts`
- `src/commands/doctor.ts`
- `src/commands/evidence.ts`
- `src/commands/gate.ts`
- `src/commands/guard.ts`
- `src/commands/handoff.ts`
- `src/commands/index.ts`
- `src/commands/lesson.ts`
- `src/commands/push.ts`
- `src/commands/review.ts`
- `src/commands/run-log.ts`
- `src/commands/run.ts`
- `src/commands/scaffold.ts`
- `src/commands/score.ts`
- `src/core/atomic.ts`
- `src/core/audit.ts`
- `src/core/brief.ts`
- `src/core/checklist.ts`
- `src/core/config.ts`
- `src/core/doc-system.ts`
- `src/core/evidence.ts`
- `src/core/experience.ts`
- `src/core/findings.ts`
- `src/core/frontmatter.ts`
- `src/core/gate.ts`
- `src/core/glob.ts`
- `src/core/handoff.ts`
- `src/core/home.ts`
- `src/core/hook.ts`
- `src/core/lesson.ts`
- `src/core/lock.ts`
- `src/core/models.ts`
- `src/core/push.ts`
- `src/core/receipt.ts`
- `src/core/review.ts`
- `src/core/rules.ts`
- `src/core/run-log.ts`
- `src/core/sanitize.ts`
- `src/core/score.ts`
- `src/core/sections.ts`
- `src/core/standard.ts`
- `src/core/task-package.ts`
- `src/kit.ts`
- `src/version.ts`
- `tests/agent-runs.test.ts`
- `tests/atomic.test.ts`
- `tests/audit.test.ts`
- `tests/auto.test.ts`
- `tests/brief-core.test.ts`
- `tests/brief.test.ts`
- `tests/check-return-core.test.ts`
- `tests/check-return-diff.test.ts`
- `tests/check-return.test.ts`
- `tests/checklist.test.ts`
- `tests/cli.test.ts`
- `tests/config.test.ts`
- `tests/dispatch.test.ts`
- `tests/doc-system.test.ts`
- `tests/doctor-gate.test.ts`
- `tests/doctor.test.ts`
- `tests/e2e-flow.test.ts`
- `tests/evidence-verify.test.ts`
- `tests/evidence.test.ts`
- `tests/experience.test.ts`
- `tests/gate.test.ts`
- `tests/guard.test.ts`
- `tests/handoff.test.ts`
- `tests/home.test.ts`
- `tests/index.test.ts`
- `tests/json-contract.test.ts`
- `tests/kit.test.ts`
- `tests/lesson-core.test.ts`
- `tests/lesson-suggest-core.test.ts`
- `tests/lesson-suggest.test.ts`
- `tests/lesson.test.ts`
- `tests/lock.test.ts`
- `tests/mcp-server.test.ts`
- `tests/models.test.ts`
- `tests/perf.test.ts`
- `tests/push.test.ts`
- `tests/review.test.ts`
- `tests/run-log.test.ts`
- `tests/run.test.ts`
- `tests/sanitize.test.ts`
- `tests/scaffold.test.ts`
- `tests/score-core.test.ts`
- `tests/score.test.ts`
- `tests/security.test.ts`
- `tests/standard.test.ts`
- `tests/task-package-core.test.ts`
- `tests/task-package.test.ts`


## 逐条判据结论

- EN1: PASS after the audit fix. `flow help`, every command usage string and every CLI error/hint are English, including `src/kit.ts` (`Starter kit directory not found...` and `Starter kit directory has no recognizable 版本说明.md...`). Command names, flags, paths, JSON keys and exit codes are unchanged. The dispatch human-error path prints one message, the `Path:` line when a path is present, and one `Fix:` line, matching base 332794c. Spot checks: `node src/cli.ts help` exit 0 with the English first line `project-flow 0.1.0 — command line for applying starter-kit rules to a project`; `node src/cli.ts brief` exit 2 with English `Missing --task`, `Usage` and `Fix`; `node src/cli.ts dispatch --task=/tmp/no-such-task-pf-en-01.json` exit 2 with the base-shaped English error; `node src/cli.ts scaffold /tmp/pf-audit-scaffold --kit=/tmp/definitely-missing-kit-xyz` exit 2 with an English kit error.
- EN2: PASS after the third-audit fix. Human-readable output and JSON error strings are English, including the repaired `dispatch` and `scaffold` paths. Chinese remains only in the documented contract: protocol headings/keywords, placeholder words (`无`/`无新增`/`无新增经验`), the `交付-` receipt prefix, starter-kit paths (`08-角色卡`, `07-基准`, `06-通用经验`, `版本说明.md`, `经验台账.md`) and the Chinese input syntax the standard/checklist parsers read. The third audit found that English docs and hints told users to write `none`/`no new`/`no additions`, which the parsers reject; AGENTS, DESIGN, RUNBOOK, `src/core/rules.ts` and `src/commands/check-return.ts` now name the accepted Chinese tokens. No translated message changed a JSON shape or exit code.
- EN3: PASS after the third-audit fix. README.md, AGENTS.md, docs/DESIGN.md, docs/RUNBOOK.md, CHANGELOG.md and the three skills are English and match the final CLI strings (`## Document impact`, `### Search record`, `- Needs update: `path``, `- Note:`, `not declared`, `## Suggested next step (human judgement)`, `## Delivery self-decisions and review items`). DESIGN documents the English ledger header (`# Operator lesson ledger`, `# Project lesson ledger`), the English six ledger labels and the correct 607/607 count. Placeholder guidance now names the accepted Chinese tokens (`无`/`无新增`/`无新增经验`) instead of English tokens the parsers reject. `npm run docs:check` exits 0. Residual CJK is limited to protocol headings, starter-kit paths/file names, historical link labels, quoted legacy values and the `docs:check` success line; no untranslated English-prose paragraph remains.
- EN4: PASS with the documented test-data exception. Source comments and test names/comments are English: the dedicated scan `.scratch/cjk-test-names.mjs` reports `TOTAL 0` for Chinese test names/comments across the changed test files. Chinese in `tests/*.test.ts` is inline fixture data (Chinese receipts, ledgers, task packages, CLI inputs and expected legacy parser output), which exercises the Chinese compatibility path and is data, not product copy; `tests/fixtures/**` is unchanged. Chinese in `src/` is limited to the documented allowlist: protocol headings/placeholders, the six Chinese receipt field tokens (the translated ledger writer emits English labels and the reader accepts both), kit paths/file names (including the literal `版本说明.md` filename), model-compatibility patterns and standard/checklist input syntax; no untranslated source comment or product error string remains.
- EN5: PASS after the third-audit fix. `npm run check` exits 0: `tests 607 / pass 607 / fail 0`, duration 62612.780375 ms; it includes `npm run typecheck` (exit 0). The count rose from 604 to 607 because the builder added one dispatch human-error regression test and this batch added one negative unit test and one integration test pinning English `none`/`no new`/`no additions` as rejected. Command behaviour is unchanged: command names, flags, JSON shapes, exit codes and output ordering are the same. The only parser-adjacent change is that the lesson ledger reader accepts the English labels/titles the translated writer emits, while still accepting legacy Chinese labels; this is required for the tool to read its own output and is covered by round-trip assertions added to the pre-existing `L-C13` test. The undisclosed English `Unverified` heading and English `none` placeholder aliases found by the second audit were reverted. Targeted parser/ledger tests are 119/119; `npm run typecheck` exits 0.
- EN6: PASS. The 107-path diff contains only `src/**`, `tests/**`, the five top-level docs, the three skills and the active PF-EN-01 plan. No historical engineering record was edited; no commit, push, checkout, restore or reset was run. HEAD remains 332794c.

## 验证证据

### Red before green

- 先红: at the pre-integration state the full suite was 604 tests / 597 pass / 7 fail (`/tmp/pf-test-a-e.log`); the seven failures were old Chinese help-text expectations in `tests/e2e-flow.test.ts`, `tests/json-contract.test.ts` and `tests/mcp-server.test.ts`. Slice F then drove the suite through 65 fail (`/tmp/pf-test-f1.log`) and 16 fail (`/tmp/pf-test-f4.log`) to 0, with no product bug.
- 后绿: after the first-audit fixes, `npm run check` exited 0 with 605/605 (duration 56959.910625 ms). The second audit then found no P1 but flagged undisclosed parser aliases and DESIGN drift; after reverting those aliases and correcting DESIGN, `npm run check` exited 0 with 605/605 (duration 54656.781625 ms). The third audit found no P1 but flagged English placeholder guidance that the parsers reject; after changing the guidance and adding the negative/integration tests, `npm run check` exits 0 with 607/607 (duration 62612.780375 ms).

### Final commands

- `npm run check` -> exit 0; `tests 607`, `pass 607`, `fail 0`, `duration_ms 62612.780375`.
- Targeted placeholder tests (`experience`, `lesson-core`, `lesson`, `check-return-core`, `check-return`) -> 119/119, exit 0.
- `node --test --test-name-pattern='G3b' tests/lesson.test.ts` -> 1/1, exit 0; English `none`/`no new`/`no additions` each exit 1 with `## 本次发现 is missing fields` and create no ledger.
- `npm run docs:check` -> exit 0; `文档校验通过（启动包 v4.6，工具 0.1.0）`.
- `git diff --check` -> exit 0.
- `flow check-return --task=docs/engineering/tasks/PF-EN-01.task.json --receipt=docs/engineering/tasks/交付-PF-EN-01.md --base=332794c` -> `check-return: passed (no formal issues)`, `errors=0 warnings=0` after the final receipt revision on 2026-12-03.
- `node src/cli.ts dispatch --task=/tmp/no-such-task-pf-en-01.json` -> exit 2; stderr has one `dispatch: task package not found.`, one `Path: /tmp/no-such-task-pf-en-01.json`, one `Fix:` line.
- `node src/cli.ts scaffold /tmp/pf-audit-scaffold --kit=/tmp/definitely-missing-kit-xyz` -> exit 2; stderr starts `Starter kit directory not found: /tmp/definitely-missing-kit-xyz (pass --kit or set FLOW_KIT)` followed by English Usage/Fix.
- `node src/cli.ts help` -> exit 0, English first line; `node src/cli.ts brief` with no args -> exit 2, stdout empty, English `Missing --task`, `Usage`, `Fix` on stderr.
- CJK test-name/comment scan -> `TOTAL 0`.

### Scope and CJK audit

- `git diff --name-only 332794c` -> 107 paths; `git status --porcelain` -> 107 tracked modifications plus this untracked receipt. The eight slice receipts are archived under `.scratch/pf-en-01-slices/`, which is gitignored, so they do not appear in porcelain.
- No path under `docs/kit/`, no task package (`*.task.json`), no historical plan/task/receipt/review/evidence file outside the active PF-EN-01 plan.
- CJK remains in tests as inline legacy fixture data and in `src/`/docs/skills as the documented protocol/kit/parser allowlist; the scan found no Chinese test name or test comment left.

## 未验证

- The first independent audit returned CHANGES_REQUESTED (two P1s: dispatch human-error shape and untranslated `src/kit.ts`; plus P2/P3 findings). Both P1s are fixed.
- The second independent audit returned CHANGES_REQUESTED with no P1: it found two undisclosed parser aliases (English `Unverified` headings and an English `none` placeholder) and DESIGN drift (English ledger header/labels and the 604/605 count). The aliases are reverted and DESIGN is corrected.
- The third independent audit returned CHANGES_REQUESTED with no P1: English docs and CLI hints still told users to write `none`/`no new`/`no additions`, which the parsers reject. The fourth independent audit found the same defect still present in `CHANGELOG.md:37` and `:57`; those entries are now corrected. All product guidance now names the accepted Chinese tokens (`无`/`无新增`/`无新增经验`); a negative unit test and an integration test pin the rejection. The fifth independent audit returned ACCEPTED with no P1/P2; its two P3 receipt-text nits (targeted count and round-trip wording) are corrected.
- `check-return` passed after this receipt revision with exit 0 and no warnings.
- The formal gate (`node src/cli.ts gate`) is not run yet; its dry-run preview lists `npm run check` and `node src/cli.ts doc check --json`. Running it needs the user's explicit consent.
- No commit or push was performed; HEAD remains 332794c.

## 自决记录

- Kept inline Chinese test fixture data instead of moving it to `tests/fixtures/`: it exercises the legacy Chinese parser, and moving it would churn many tests without improving the product surface. It is declared as compatibility data in EN4 and should not be counted as untranslated product copy.
- Kept the Chinese protocol headings, placeholders, the six Chinese receipt field tokens, starter-kit paths and standard/checklist input syntax; they are on-disk contracts, not prose. The translated ledger writer emits English labels/titles, so the ledger reader also accepts those English labels while still accepting legacy Chinese labels.
- Added a CHANGELOG entry, a DESIGN v0.38 history row and the PF-EN-01 plan status line as part of the documentation deliverable; no behaviour or historical record outside the active plan was changed.
- Did not edit `scripts/check-docs.mjs`; its Chinese success line is outside the PF-EN-01 scope (the script is a documentation checker, not product-facing CLI output).
- After the first independent audit, restored the base dispatch human-error shape, translated `src/kit.ts` and `src/version.ts`, added a dispatch regression test, and restored the deleted `/Fix/` and help-count assertions. These are audit fixes, not a new feature.
- After the second independent audit, reverted the English `Unverified` heading aliases in `src/core/handoff.ts` and the English `none` placeholder in `src/core/lesson.ts`; kept English ledger labels only because the translated writer emits them and the reader must read its own output, and extended the pre-existing `L-C13` round-trip test with English-label assertions (no new test declaration); corrected DESIGN §6.5 and the v0.38 count; restored the `/Fix/` assertion in `tests/check-return.test.ts` and tightened the gate help test to English. Left `src/core/brief.ts:612` and `scripts/check-docs.mjs` as documented residuals.
- After the third independent audit, changed AGENTS/DESIGN/RUNBOOK and the CLI warning/hint text in `src/core/rules.ts` and `src/commands/check-return.ts` to name the Chinese no-op tokens the parsers actually accept; removed the English `none`/`no new`/`no additions` guidance from those files; added a negative `isNoDiscoveryContent` test in `tests/experience.test.ts` and a `lesson add` integration test `G3b` in `tests/lesson.test.ts`. Test names and comments stay Chinese-free; the tokens appear only in test input/expected data.
- During fourth-audit preparation, corrected two README status bullets that still told users to write "none/no new" for `## 本次发现`; after the fourth audit, corrected two CHANGELOG entries (`CHANGELOG.md:37`, `:57`) with the same defect. All now name `无`/`无新增`/`无新增经验`. This is documentation-only and does not change the 107-path scope.

## 需要人工复核

- Confirm that inline Chinese fixture data in `tests/*.test.ts` is acceptable under acceptance 5. This receipt treats it as test data, not product copy; the alternative is a large, behaviour-neutral migration to `tests/fixtures/`.
- `src/core/brief.ts:612` still defaults the fixed-section label to `改动文件、验证证据、未验证、经验系统交付检查`; `改动文件` is a pre-existing task-book convention and is not the receipt heading `## 变更文件`. Slice B intentionally kept it. Decide whether to align it in a later protocol batch.
- Fifth audit verdict: ACCEPTED, no P1/P2. The first four audits returned CHANGES_REQUESTED; no P1 remained. The first audit's P1s, the second audit's parser aliases, the third audit's placeholder guidance and the fourth audit's remaining CHANGELOG guidance are fixed. Only the formal gate and the commit/push decision remain.
- Confirm the ledger reader accepting both English and legacy Chinese labels is acceptable. It is coupled to the translated writer; if not, the ledger writer must be rolled back to Chinese labels.
- Slice receipts A-G2 are intermediate evidence archived under `.scratch/pf-en-01-slices/` (gitignored); the delivered tree contains only this aggregated receipt. Decide whether to retain them outside the commit.
- Decide whether to waive two P3 residuals: `scripts/check-docs.mjs` still prints a Chinese success line (outside `allowed_paths`), and `docs/DESIGN.md:15` keeps a pre-existing v0.35 header.

## 本次发现

无新增经验

## 建议（单列）

1. The fifth independent audit returned ACCEPTED; no further code or docs audit is needed before the gate. Preview the gate and ask the user for explicit consent before running it.
2. After the gate passes, revise `status` to `DONE`, replace the pending items under `## 未验证` with `None`, re-run `check-return`, and ask the user whether to commit and push.

## 经验系统交付检查

- Adopted: the task package's note that help-text assertions are spread across tests, so `src/cli.ts` and cross-cutting help tests stayed in the final slice F after slices A-E.
- New: none.
- Generic: none.
