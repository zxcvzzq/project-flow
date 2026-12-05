# Task book · PF-CONTRACT-01-FIX

## Delivery identity

- Task package: `docs/engineering/tasks/PF-CONTRACT-01-FIX.task.json`
- Repository: `/Applications/My_everything/dsh/project-flow`
- Base HEAD: `8536b8ab2862d7d177c17d0eddd4cdb774e20222`
- Owner: `builder-dsh-deepseek`
- Primary: `dsh-deepseek`; fallback: `codebuddy-hy4`, `codex-sol`
- Risk / review: L3 / L3
- Delivery: commit required, check-return required, base `HEAD`

## Objective

Close the P1 managed-run bypass found by PF-CONTRACT-01-AUD. `flow run --managed` must verify the v1.1 dispatch seal before creating run state, writing any journal event, or launching an executor. The same committed sealed package that `dispatch` rejects must be rejected by managed acceptance with exit 2 and no side effect. Valid sealed packages and legacy unsealed packages keep working.

Do not amend the frozen schema. Do not modify the foreground dispatch/run path, the seal verifier, the task package, or audit evidence.

## Required reading

1. `docs/engineering/plans/PF-CONTRACT-01-SCHEMA.md` — v1.1 format, projection, failure boundary.
2. `docs/engineering/tasks/PF-CONTRACT-01.task.json` — frozen scope and criteria.
3. `docs/engineering/tasks/交付-PF-CONTRACT-01.md` — builder claims and unverified items.
4. `docs/engineering/evidence/PF-CONTRACT-01-AUD/C3.md` — §5 managed bypass reproduction.
5. `src/commands/managed-job.ts` — `acceptManagedRun`.
6. `src/core/contract-seal.ts` — `verifyContractSeal`.
7. `tests/managed-job-cli.test.ts` — M1 managed acceptance tests.

## Starting state

- The sealed-package verifier already exists and is called by `buildDispatchPrompt` and `runTask`.
- `acceptManagedRun` parses the task package at `src/commands/managed-job.ts:549`, then creates `stateDir` and commits `job_submitted` / `plan_frozen` at `~:615`.
- The audit proved that a committed package with `plan_version: 2` and no matching seal is rejected by `dispatch` (exit 2) but accepted by `flow run --managed` (exit 0, journal + sentinel).
- `parseTaskPackageJson` returns `{ task, raw, warnings }`; read the task file as bytes so the verifier sees the same bytes as HEAD.
- `verifyContractSeal` accepts `{ cwd, taskPath, taskBytes, task, raw }` and throws `ContractSealError`.

## Required implementation

- Read the task package as a `Buffer` and parse the decoded UTF-8 text.
- After parsing, if `task.dispatchContract !== undefined`, call `verifyContractSeal` with the absolute repo dir, absolute task path, original bytes, parsed task, and raw JSON.
- Convert `ContractSealError` to `ManagedJobInputError` with exit 2 and an actionable hint. Do not swallow other errors.
- Place verification before `mkdirSync(stateDir)`, `new ManagedLedger`, `ledger.commitState`, and any `launchAttempt`.
- Do not verify twice or change the legacy unsealed path.

## Acceptance criteria

- **C1**: committed sealed package with divergent `plan_version` / seal is rejected by managed acceptance (exit 2); no state dir, journal event, attempt, or executor sentinel. `dispatch` rejects the same package.
- **C2**: a valid sealed package is accepted; an unsealed legacy package keeps prior managed behavior.
- **C3**: rejection leaves the ledger root byte-unchanged and uses `ManagedJobInputError`.
- **C4**: targeted test, `npm run check`, `npm run docs:check`, `npm run build`, `git diff --check` pass; only allowed paths change.

## Verification plan

1. Run the audit probe before the fix to confirm the bypass: `node docs/engineering/evidence/PF-CONTRACT-01-AUD/managed-bypass.mjs --cli=src/cli.ts`.
2. Add a real-process regression test in `tests/managed-job-cli.test.ts` that builds a committed sealed package, tampers `plan_version` in a second commit, and asserts managed exit 2 plus an unchanged ledger and no sentinel. Add the positive sealed case and the legacy unsealed case.
3. Run `node --test tests/managed-job-cli.test.ts`.
4. Run `npm run check`, `npm run docs:check`, `npm run build`, `git diff --check`.
5. Run the audit probe after the fix; it must report `bypassReproduced: false` (or exit nonzero with a clear rejection).
6. Run `flow check-return --task=docs/engineering/tasks/PF-CONTRACT-01-FIX.task.json --base=8536b8a`; errors must be 0.

## Allowed paths

`src/commands/managed-job.ts`, `tests/managed-job-cli.test.ts`, `tests/fixtures/contract-seal/**`, `docs/DESIGN.md`, the fix receipt, fix evidence, and fix experience file.

## Forbidden paths

`.env`, `.env.*`, `.local/**`, `backups/**`, `docs/kit/**`, `src/cli.ts`, `src/commands/dispatch.ts`, `src/commands/run.ts`, `src/core/contract-seal.ts`, `tests/contract-seal.test.ts`, the schema, the original task package/receipt, original audit evidence, `gate.json`, `package.json`, `models.json`, `models.example.json`.

## Receipt

Write `docs/engineering/tasks/交付-PF-CONTRACT-01-FIX.md` with the standard sections. Include exact base, commands, exit codes, the before/after bypass probe, and every unverified branch. Do not claim the audit's P2 limitations are fixed.
