---
title: PF-EFF-01-FIX decision - lane protocol and fixture fixes
status: ACCEPTED
owner: lead
reviewer: cc-qwen4-max-ro
risk: L2
verified_against: 550995e
verified_against_full: 550995e97188c855ac03854f5c4ae16fce572f00
audit_receipt_commit: 0e5496c
audit_against: bffd783
merged_commit: 434fa47
last_verified: 2026-12-04
---

# PF-EFF-01-FIX decision

## Verdict

ACCEPTED. The independent audit re-ran the lane protocol and fixture from the
frozen delivery, reproduced the original F1/F2 counterexamples on the baseline
blob, and confirmed the fixed tree closes F1-F6. The merge is `434fa47`.

## What was verified independently

- 15 cases recomputed: 9 confirm / 6 veto / 0 mismatches; double-run byte-identical.
- The auditor wrote an independent matcher and 11 self-built injections; both
  implementations agreed, and the at-floor / above-floor / sibling-prefix cases
  behave as the revised prose says.
- `escalate` has zero hits as a verdict value; capCounts counts effectiveLane in
  {L0, L1}; the three redaction surfaces are declared and each has a violation case.
- 17/17 scope-guard paths exist; a docs-only L0 claim is vetoed; `/**` and `/*`
  boundary behavior matches the contract.
- typecheck 0, docs:check 0, npm test 933/933 on the delivery commit.

## Residual findings

- A1 (P2, process): neither the FIX batch nor this audit batch has the section
  2.4 pre-build lane-check record. This is the same record gap as the original F8.
  The audit is accepted on substance, but it does not count as a pilot batch for
  the efficiency readout, and the pre-build check is mandatory from PF-EFF-02.
- A2 (P3): section 1 L3 prose still lacks explicit positive/negative examples;
  section 4.2 parenthetical is imprecise.
- A3 (P3): directory-shaped scope paths have no defined grammar.
- A4 (P3): the FIX receipt's statement that the original F8 text was not
  recoverable is overstated; the history is recoverable.

A2-A4 do not block acceptance and are carried as P3 cleanup.

## Decision on the pilot accounting

PF-EFF-01 and PF-EFF-01-FIX are protocol/tooling preparation, not eligible
light-lane pilot batches. The three pilot batches remain to be selected after
PF-EFF-02/06/07/08 are ready. This preserves the pre-registered comparison.

## Unverified

- No real pilot batch has run through the full lane-check + blinded shadow flow.
- The redactor is a contract in this batch; wiring it into dispatch/check-return
  belongs to PF-EFF-06.
- F7 approval provenance is recorded only in KIE P9; it is not in this tree.
