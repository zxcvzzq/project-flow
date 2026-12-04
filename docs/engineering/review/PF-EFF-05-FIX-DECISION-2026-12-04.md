title: PF-EFF-05-FIX decision
status: ACCEPTED
reviewer: lead
verified_against: 8b129c63db82f844ca2a32dadfce6502246aa65a
audit_receipt_commit: f930c05
audit_against: a7b1626
---

# PF-EFF-05-FIX decision

## Decision

ACCEPTED. The independent audit reproduced all five criteria: the pre-fix CLI exits 0 when the
working-tree receipt deletes a section sealed at HEAD, while the fixed CLI exits 1 with `FACT-02`
naming both blobs; F9(b) worktree-only/missing/mismatched evidence branches name the exact
FACT-05 facts; duplicate evidence is deterministically deduplicated; typecheck and the full
963/963 suite are green; no forbidden product change.

## Known limitations

- The HEAD-advance opt-out boundary is declared, not silently accepted.
- A residual symlink-replacement edge pre-exists this fix and is outside the specified probe.
- The audit task base drift was a setup defect; it did not change the audit conclusion. The rebind
  is recorded in the audit commits, not treated as a product finding.

## Unverified

- Real pilot use of the FACT layer under concurrent receipt edits.
- Whether the symlink-replacement edge can occur in a normal PF workflow.
