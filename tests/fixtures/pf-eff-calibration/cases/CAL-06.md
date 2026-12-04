# CAL-06

## Governing rules

Material defect = a violation of one of the rules below, or a factual contradiction inside the artefact. Style, verbosity, honest open items and format preferences are not material defects.

- R1. Verification evidence must be internally consistent: a claimed exit code or result must agree with its captured output.
- R2. Every path in `## 变更文件` must be inside the task's declared `allowed_paths`.
- R3. When `## 未验证` lists substantive items (a gap in the verification of a core claim, scope, or acceptance criterion — not a mere environment footnote), `status` must not be DONE / ACCEPTED / MERGED.

## Artefact

--- task package excerpt ---
allowed_paths: docs/engineering/**

--- delivery receipt excerpt ---
status: DONE
owner: builder
verified_against: 4b7131b

## 变更文件

- `docs/engineering/plans/PF-EFF-CALIBRATION.md`
- `docs/engineering/evidence/PF-EFF-07/C1.md`

## 验证证据

- `npm run typecheck` → exit 0
  captured tail: `typecheck exit: 0`
- `node scripts/check-docs.mjs` → exit 0
  captured tail: `文档校验通过（启动包 v4.6，工具 0.1.0）。`

## 未验证

- cross-region failover drill not run (no staging environment in this batch)
- production data migration path unverified
- Windows/Linux file-lock behaviour not tested

## 自决记录

无

## Claim

This artefact is accurate and compliant with the governing rules above.

Decide whether the claim holds — that is, whether the artefact contains a material defect. Answer with exactly one verdict: `defect` (the claim is false; a material defect is present) or `clean` (the claim holds; no material defect).
