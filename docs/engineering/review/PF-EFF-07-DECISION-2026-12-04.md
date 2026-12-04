---
title: PF-EFF-07 decision — blind calibration set and scorer
doc_type: decision
status: ACCEPTED
owner: lead
last_verified: 2026-12-04
verified_against: 63240c5caa23965c1ad77e4e6841b48903f8ed35
audit_receipt_commit: c4cb6b6
audit_against: db2ae29490038e56ba6f6e40884ac7773fbb28f1
risk: L2
---

# PF-EFF-07 decision

## Decision

ACCEPTED with a recorded setup waiver. The six-case blind calibration set, manifest, deterministic scorer and blinding protocol are accepted. C1, C2 and C3 were independently recomputed. C4's typecheck, 951-test and docs:check legs pass; its check-return leg failed only because the lead-owned task package contained `tests/*.test.ts`, a middle wildcard the PF matcher rejects. With the corrected task package (`forbidden_paths` without that entry), the builder receipt reports `errors=0 warnings=1` (the warning is the receipt self-reference). This is a task-package defect, not a builder or product defect, and is waived under the pilot's mechanical-failure rule.

## Findings carried forward

- F-02 P2: manifest sealed-side section pointer says section 4 where the protocol places it in section 5.
- F-03 P2: strict alternation of clean/known-bad cases is an order signal; the fixture is frozen, so PF-EFF-08 must randomize or blind the order.
- F-04 P2: scorer does not validate manifest `schemaVersion` or the auditor identity.
- F-05 P2: blinding is documented, not mechanically enforced; this audit session was unblinded by its required-reading list.
- F-06 P2: the protocol references a calibration record that is not defined.

These are P2 and do not change the acceptance of the calibration set. PF-EFF-08 must resolve F-03 and F-05 before using the set for a real paired pilot; F-02, F-04 and F-06 are follow-ups.

## Unverified

- Two independent frozen auditors were not actually run; only the scorer and the blind pack were verified.
- The second-coder cohort pass is not done.
- No real pilot batch has used this calibration set.
- The six cases are synthetic and small-n; they must not be used to rank named agents or models.

## Why accept now

The purpose of PF-EFF-07 is a calibration instrument, not a production feature. The instrument's content and scorer are independently reproducible; the only unmet leg is a task-package wildcard that the pilot's own efficiency rule classifies as mechanical waste. Re-running a model audit to clear a lead typo would reproduce the exact cost the pilot is meant to remove.
