---
title: PF-EFF-03 decision - one scope and preflight path matcher
doc_type: decision
status: ACCEPTED
owner: lead
last_verified: 2026-12-04
verified_against: ba6785b
risk: L2
---

# PF-EFF-03 decision

## Decision

ACCEPTED. The delivery unifies the path-declaration matcher used by `src/core/rules.ts` and
`src/core/delivery.ts` in `src/core/glob.ts`, rejects middle wildcards before any git command,
and keeps the R5A/R3 failures as regressions. The independent audit re-ran the matcher across
three entry points, recreated the red baseline, and found no P0/P1/P2.

## Audit record

- verified_against: `ba6785b`
- audit_receipt_commit: `c8417b3`
- audit_against: `d1434c1`
- audit conclusion: ACCEPTED (C1/C2/C3/C4/V1)

## Residual work

- Wiring preflight into `flow run`/`flow dispatch` is PF-EFF-06.
- Historical cohort replay is PF-EFF-02.
- Windows/Linux and large-repo behavior are unverified; the frozen scope covers the current macOS/git environment.
