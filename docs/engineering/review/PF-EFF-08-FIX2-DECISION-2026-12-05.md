---
title: PF-EFF-08-FIX2 decision
doc_type: review_decision
status: ACCEPTED
last_verified: 2026-12-05
verified_against: 26de9e5
---

# PF-EFF-08-FIX2 decision

## Decision
ACCEPTED.

- Builder delivery: `26de9e5` (cap and material fail-closed inputs; C5 reproducible on the delivery range).
- Audit receipt commit: `da2cf2f`.
- Audit against: `370dcd6`.
- Audit conclusion: ACCEPTED, C1-C4 independently reproduced; 24/24 negative cases green, old script 12 red; valid cap=3 still rejects a fourth eligible L0/L1 record; typecheck 0 and 1032/1032.

## Residual P3 (not blocking)
1. Non-sealed leg material is not tightened by this fix; the sealed leg contract is the one exercised by the pilot.
2. Lead's post-delivery task-package correction makes the builder receipt prose slightly stale; the delivery diff and audit result are unaffected.

## Boundary
No real pilot pair was executed. PF-EFF-08 still needs actual L0/L1 pairs plus a blinded shadow audit before it can claim pilot efficacy.
