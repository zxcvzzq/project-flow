# PF-EN-01 — English product surface

Status: delivered (2026-12-02), independently ACCEPTED (2026-12-03), gate pending
Owner: lead
Scope owner: lead
Review: independent auditor after integration

## Goal

Make the product-facing surface of project-flow English while keeping the
existing Chinese protocol compatible and leaving historical engineering
records untouched.

The product surface is what a user or a newly onboarded agent sees when using
the CLI, reading the top-level docs, or loading a skill. Historical plans,
task packages, delivery receipts, reviews and evidence under
`docs/engineering/` are records, not product copy; they stay in their
original language.

## In scope

- CLI help, usage, human-readable output and error messages.
- Source comments and developer-facing strings in `src/`.
- Test names, comments and assertions in `tests/*.test.ts`.
- `README.md`, `AGENTS.md`, `docs/DESIGN.md`, `docs/RUNBOOK.md`,
  `CHANGELOG.md`.
- `skills/project-flow/SKILL.md`, `skills/project-flow-builder/SKILL.md`,
  `skills/project-flow-auditor/SKILL.md`.

## Out of scope

- `docs/engineering/**` historical plans, task packages, receipts, reviews,
  evidence and gate records.
- `tests/fixtures/**` Chinese data. Those fixtures exercise legacy Chinese
  receipts, checklists and standards; keeping them is a compatibility test,
  not product copy. New fixtures for English behaviour may be added beside
  them.
- Chinese protocol keywords that are part of the on-disk contract:
  `## 变更文件`, `## 未验证`, `## 自决记录`, `## 需要人工复核`,
  `## 本次发现`, `## 经验系统交付检查`, `## 一句话结果`, and the
  placeholder words in `src/core/sections.ts`. These stay until a separate
  protocol migration adds English aliases and migrates the historical corpus.
- The `project-flow` package name, command names, JSON keys, exit codes,
  task ids, paths and commit hashes.

## Conventions

1. Use concise imperative English. Prefer one sentence per line in CLI output.
2. Keep the `flow <command>:` prefix. Use an ASCII colon and one space.
3. Errors keep the shape "what happened; what to do next". Put the actionable
   fix in the same line or the next line, never in a stack trace.
4. Keep code identifiers, file paths, JSON keys, task ids, commit hashes and
   model names unchanged.
5. Keep the existing output structure and ordering. Translate labels and
   sentences, not schemas.
6. Keep Chinese section headings where the parser requires them. A receipt may
   have an English body under a Chinese heading during the transition.
7. Do not rewrite behaviour while translating. If a message exposes a real
   bug, record it in the receipt and leave the behaviour unchanged.

## Slices

Each slice owns its files. Slices A–E may run in parallel; they must not touch
`src/cli.ts` or `tests/cli.test.ts`.

- **A — team commands**: `src/commands/dispatch.ts`, `run.ts`,
  `agent-runs.ts`, `src/core/models.ts`, and their tests.
- **B — plan and receipt**: `src/commands/brief.ts`, `check-return.ts`,
  `review.ts`, `src/core/brief.ts`, `rules.ts`, `receipt.ts`,
  `review.ts`, `task-package.ts`, `sections.ts`, and their tests.
- **C — lessons and handoff**: `src/commands/lesson.ts`, `handoff.ts`,
  `src/core/lesson.ts`, `handoff.ts`, `experience.ts`, `findings.ts`,
  and their tests.
- **D — score and audit**: `src/core/score.ts`, `audit.ts`,
  `evidence.ts`, `checklist.ts`, `standard.ts`,
  `src/commands/score.ts`, `audit.ts`, `evidence.ts`, and their tests.
- **E — operations and misc**: `src/core/gate.ts`, `doc-system.ts`,
  `push.ts`, `hook.ts`, `home.ts`, `config.ts`, `frontmatter.ts`,
  `lock.ts`, `atomic.ts`, `sanitize.ts`, `glob.ts`, `kit.ts`,
  `run-log.ts`, `src/commands/gate.ts`, `doctor.ts`, `doc.ts`,
  `push.ts`, `auto.ts`, `scaffold.ts`, `guard.ts`, `index.ts`,
  `run-log.ts`, and their tests.
- **F — CLI**: `src/cli.ts` and every test that asserts help or usage text.
  Runs only after A–E are integrated.
- **G — docs and skills**: the top-level docs and the three skills. Runs after
  F so the documented commands match the final help.

## Test strategy

- Each slice runs its own targeted tests and `npm run typecheck`.
- Slices A–E may leave the full suite red only if another in-flight slice owns
  the failing assertion; the integration pass runs the full suite.
- F runs the full suite because help-text assertions are spread across tests.
- G runs `npm run check` and a link/command sanity pass.
- Final acceptance: `npm run check` green, gate green, no unexpected CJK in
  the in-scope surface, and an independent auditor confirms the allowlist.

## Acceptance

1. `flow help` and every command usage/error message are English.
2. Human-readable command output and JSON error envelopes are English.
3. `README.md`, `AGENTS.md`, `docs/DESIGN.md`, `docs/RUNBOOK.md`,
   `CHANGELOG.md` and the three skills are English.
4. Source comments and test names/comments are English.
5. Chinese remains only in the documented allowlist: historical
   `docs/engineering/**`, `tests/fixtures/**`, protocol section keywords and
   placeholder words.
6. Behaviour, JSON shapes, exit codes and commands are unchanged.
7. `npm run check` and `npm run gate` pass.
