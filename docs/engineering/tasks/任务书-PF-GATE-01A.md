# Task book · PF-GATE-01A

## Delivery identity

- Task package: `docs/engineering/tasks/PF-GATE-01A.task.json`
- Repository: `/Applications/My_everything/dsh/project-flow`
- Base HEAD: `7464b610b00a7570b8e30cccce28a99e89ae371a`
- Owner: `builder-dsh-deepseek`
- Primary: `dsh-deepseek`; fallback: `codebuddy-hy4`, `codex-sol`
- Risk / review: L3 / L3
- Delivery: commit required, check-return required, base `HEAD`

## Objective

Implement the frozen `PF-GATE-01A-SCHEMA.md`: an optional `environment` block in `gate.json` that makes `flow gate` assert the approved target with read-only checks before any project step, re-check before each later step by default, run checks and steps in a sanitized environment, and stop with exit 1 and skipped steps when the target or approved variables diverge. A config without `environment` must behave exactly as today.

Do not start, restart, migrate or repair any target. Do not add a CLI flag. Do not change this repository's own `gate.json`.

## Required reading

1. `docs/engineering/plans/PF-GATE-01A-SCHEMA.md` — frozen config, execution order, report shape, failure semantics.
2. `docs/engineering/plans/57-PF合同冻结与门禁证据链.md` — §5 PF-GATE-01A acceptance and boundaries.
3. `src/core/gate.ts` — `GateReport`, `parseGateConfig`, render helpers.
4. `src/commands/gate.ts` — `runGate`, `executeGate`, report writing.
5. `tests/gate.test.ts` — existing J-series behavior that must stay unchanged.

## Starting state

- `gate.json` currently has only `steps`; `parseGateConfig` reads `steps` and ignores other top-level keys.
- `runGate` loads config, captures git binding, runs all steps with `spawnSync` inheriting the full process environment, then writes the report and run log.
- `GateReport` has no environment field. `GateDryRunPlan` has no environment preview.
- There is no environment assertion module and no test for wrong-target or mid-run drift.

## Required implementation

- Add `src/core/environment.ts` (pure): parse and validate the optional `environment` object from the raw gate config text; build the sanitized environment from `inheritEnv` plus `vars`; expose the config/report types and a helper that evaluates one check's stdout against `expectContains` / `expectNotContains`.
- Extend `src/core/gate.ts` with the optional `GateReport.environment` field and the optional dry-run environment preview. Do not change existing fields or their serialization when `environment` is absent.
- In `src/commands/gate.ts`:
  - parse the environment block after the existing config parse; invalid environment is a `GateInputError` / exit 2 before any check or step;
  - with an environment block, build one sanitized env and use it for every check and step; without one, keep the current inherited env;
  - run all checks before the first step (`phase: "pre"`); with `recheckBeforeEachStep: true` (default) run them again before each later step (`phase: "before:<stepId>"`);
  - a failed check stops the run: the pending step and all later steps are `skipped`, no step command runs, the report is still written, exit is 1;
  - record every check attempt with id, phase, status, exit code, duration and stdout/stderr tails;
  - render a human line for the environment result; a dry run prints the planned checks but executes none.
- Keep the check command trusted and read-only by contract. Do not add automatic start/repair, retries or target discovery.
- The project `.env` must never be read or forwarded; only `inheritEnv` names present in `process.env`, overridden by `vars`.

## Acceptance criteria

- **C1**: no `environment` block -> legacy behavior, no environment field, existing gate tests unchanged.
- **C2**: invalid environment config -> exit 2 before any check or step.
- **C3**: passing environment -> checks before steps, sanitized env, report records id/status/checks, steps run in order.
- **C4**: wrong project/port/volume/DB -> pre-step check fails, exit 1, all steps skipped, no sentinel, no target start.
- **C5**: mid-run drift -> recheck before the second step fails, first sentinel exists, second/later do not, report phases distinguish `pre` and `before:<stepId>`.
- **C6**: project `.env` and unlisted host variables do not reach checks or steps; `vars` do.
- **C7**: typecheck, tests, docs:check, build, diff check pass; only allowed paths change.

## Verification plan

1. Record `git rev-parse HEAD` and confirm the base is `7464b61`.
2. Add `tests/gate-environment.test.ts` using temp dirs and the real CLI:
   - legacy config: no environment field, old trace order, no environment report;
   - positive: two checks and two steps, report environment passed, step trace `12`;
   - wrong project/port/volume/db: check fails, step sentinel absent, exit 1;
   - malformed environment: exit 2, no check/step sentinel;
   - host `.env` + unlisted host variable: step prints `ABSENT`; `vars` value visible;
   - drift: first step creates marker; check fails only when marker exists; second sentinel absent;
   - dry-run: prints environment checks, executes none.
3. Run `node --test tests/gate-environment.test.ts`, then `node --test tests/gate.test.ts`.
4. Run `npm run typecheck`, `npm test`, `npm run docs:check`, `npm run build`, `git diff --check`.
5. Run `flow check-return --task=docs/engineering/tasks/PF-GATE-01A.task.json --base=7464b61`; errors must be 0.
6. Write the receipt with exact commands, exit codes and every unverified branch.

## Allowed paths

`src/core/environment.ts`, `src/core/gate.ts`, `src/commands/gate.ts`, `tests/gate-environment.test.ts`, `tests/gate.test.ts`, `tests/fixtures/gate-environment/**`, `docs/DESIGN.md`, the receipt, evidence, and experience file.

## Forbidden paths

`.env`, `.env.*`, `.local/**`, `backups/**`, `docs/kit/**`, `src/cli.ts`, `src/commands/run.ts`, `src/commands/dispatch.ts`, `src/commands/managed-job.ts`, `src/core/contract-seal.ts`, `src/core/task-package.ts`, `gate.json`, `package.json`, `package-lock.json`, `models.json`, `models.example.json`, the frozen schema/plan, this task package/book, PF-CONTRACT-01 artifacts, and the audit evidence directory.

## Receipt

Write `docs/engineering/tasks/交付-PF-GATE-01A.md` with the standard sections. Include the exact base, the legacy/positive/wrong-target/drift evidence, all commands and exit codes, and state that real Compose/DB targets were not started. Do not claim PF-GATE-01B's formal credential or PF-CHECK-01's mapping is implemented.
