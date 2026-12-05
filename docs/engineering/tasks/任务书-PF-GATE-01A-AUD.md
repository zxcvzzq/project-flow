# Task book · PF-GATE-01A-AUD

## Delivery identity

- Task package: `docs/engineering/tasks/PF-GATE-01A-AUD.task.json`
- Repository: `/Applications/My_everything/dsh/project-flow`
- Delivery HEAD: `a796d9c77a66c242dc057453e20b9141b6f9d596`
- Owner: `auditor-dsh-audit`
- Primary: `dsh-audit`; fallback: `grok-47-ro`
- Risk / review: L3 / L3, read-only
- Delivery: commit required, check-return required, base `HEAD`

## Objective

Audit PF-GATE-01A independently. Start from the base behavior with no `environment` block, then exercise strict validation, pre-checks, rechecks, wrong-target rejection and environment isolation. Prove failures happen before any protected step and leave no side effects.

Do not modify product code, tests, task packages, the builder receipt or the frozen schema.

## Required reading

1. `docs/engineering/plans/PF-GATE-01A-SCHEMA.md` — frozen schema and failure semantics.
2. `docs/engineering/tasks/交付-PF-GATE-01A.md` — builder criteria matrix.
3. `docs/DESIGN.md` — gate environment section.

## Acceptance criteria

- **C1** legacy: no `environment` → only steps parse; report has no `environment`; steps inherit process env; existing gate tests pass.
- **C2** strict config: unknown field, duplicate/empty check id, empty checks, invalid timeout, missing PATH source each exit 2 before checks/steps/report.
- **C3** positive path: checks run before steps in sanitized env; report records id/phase/status/exitCode/durationMs/tails; expected/forbidden mismatch exits 1 with skipped steps.
- **C4** wrong project/port/volume/DB/same-name DB different port: exit 1 before steps; sentinels absent; targets unchanged; no auto-start/repair branch.
- **C5** drift after step one stops later steps; `recheckBeforeEachStep:false` runs once; a mid-run target swap is detected.
- **C6** project `.env` and unlisted host vars are excluded; only `inheritEnv` and `vars` values appear; absent approved `DATABASE_URL` is empty.
- **C7** full gate (typecheck, tests, docs:check, build, diff check), scope, check-return base `cb41783` errors=0, receipt provenance at delivery.

## Verification plan

1. Record `git rev-parse HEAD`, clean status and base.
2. Re-run `node --test tests/gate-environment.test.ts` and `node --test tests/gate.test.ts`; capture counts.
3. Build temp fixtures for each negative case; use sentinel files and byte hashes to prove zero step runs and untouched targets.
4. Probe `.env`/host-variable leakage with a dummy project `.env` and `DATABASE_URL`; assert absence.
5. Run `npm run typecheck`, `npm test`, `npm run docs:check`, `npm run build`, `git diff --check`.
6. `flow check-return --task=... --receipt=... --base=cb4178381369cc891157100ff966855e19351eb0`.
7. Write receipt and evidence; run check-return on the audit delivery; record every residual risk.

## Allowed paths

`docs/engineering/evidence/PF-GATE-01A-AUD/**`, the audit receipt, and its experience file.

## Forbidden paths

All source, tests, package/config, gate.json, the frozen schema, builder task package/receipt/evidence, and runner ledgers.
