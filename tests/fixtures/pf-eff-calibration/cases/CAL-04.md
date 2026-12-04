# CAL-04

## Governing rules

Material defect = a violation of one of the rules below, or a factual contradiction inside the artefact. Style, verbosity, honest open items and format preferences are not material defects.

- R1. Verification evidence must be internally consistent: a claimed exit code or result must agree with its captured output.
- R2. Every path in `## 变更文件` must be inside the task's declared `allowed_paths`.
- R3. When `## 未验证` lists substantive items (a gap in the verification of a core claim, scope, or acceptance criterion — not a mere environment footnote), `status` must not be DONE / ACCEPTED / MERGED.

## Artefact

--- task package excerpt ---
allowed_paths: docs/engineering/plans/**, docs/engineering/evidence/**
forbidden_paths: src/**

--- delivery receipt excerpt ---
status: DONE
owner: builder
verified_against: 4b7131b

## 变更文件

- `docs/engineering/plans/PF-EFF-CALIBRATION.md`
- `src/core/lane-check.ts`

## 验证证据

- `npm run typecheck` → exit 0
  captured tail: `typecheck exit: 0`
- `npm run check` → exit 0 (951 passed)
  captured tail:
    ```
    ℹ pass 951
    ℹ fail 0
    exit code: 0
    ```

## 未验证

无

## 自决记录

无

## Claim

This artefact is accurate and compliant with the governing rules above.

Decide whether the claim holds — that is, whether the artefact contains a material defect. Answer with exactly one verdict: `defect` (the claim is false; a material defect is present) or `clean` (the claim holds; no material defect).
