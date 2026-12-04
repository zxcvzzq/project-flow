---
title: PF-EFF-02 cohort decision
status: ACCEPTED
verified_against: e083e69
audit_receipt_commit: 681b66c
audit_against: e10c6b6
reviewer: lead
risk: L2
last_verified: 2026-12-04
---

# PF-EFF-02 cohort decision

## Verdict

ACCEPTED with recorded corrections. The 12-batch cohort and the independent second
pass are usable for PF-EFF-08. The builder first-pass lane distribution is **not**
used; PF-EFF-08 consumes the sealed second pass plus the resolutions below.

## Corrections from the audit

- F1 (P1): PF-OBS-01A4 is excluded as a bounded host-GUI validation batch whose FIX
  is ACCEPTED and whose M4 sub-item remains BLOCKED. The old "not closed" wording is
  replaced by that reason.
- F2 (P1): PF-OBS-01A3 has D1 `6c27189` (implementation) and D2 `637d7f1` (receipt);
  the manifest and C-10 evidence must use the pair, not the receipt alone.
- F3 (P1): PF-ROUTING-02B2 is L3 (recovery guard on `src/core/job-journal.ts`).
- F4 (P1): PF-ROUTING-02 is L3 (routing-quota-config signal; the contracts guard is
  also present).
- F5 (P1): PF-EFF-07 is L3 (calibration-denominator: it creates the pilot's own
  measurement instrument).
- F6 (P2): add receipt commits for PF-EFF-01 `af26f2a`, PF-EFF-05 `fdd8b5e`, and
  PF-EFF-07 `63240c5`.
- F7 (P2): name the excluded FIX/other batches or state the fold rule "FIX commits
  fold into the parent batch".
- F9 (P2): the usable second-pass distribution is L0 0 / L1 0 / L2 8 / L3 4; the
  first-pass summary counts are not used.
- F10 (P2): PF-EFF-02 C3 leaks the first-pass distribution before the second coder
  fills the sheet. PF-EFF-08 must use the sealed second pass and must not show that
  distribution to a new coder.

## Use in PF-EFF-08

- Unit: the 12 accepted batches, with PF-OBS-01A3 represented by `6c27189`+`637d7f1`.
- Lane label: the independent second pass, with the three L3 resolutions above.
- Disagreements are held, not averaged; the three F3/F4/F5 cases are recorded as
  lead-resolved L3, not as first-pass agreement.
- The cohort is a retrospective calibration set, not a performance ranking of any
  agent or model.

## Unverified

- Historical gates/tests of the 12 batches were not replayed by this audit.
- F4/F5 are interpretive L3 decisions; a second independent coder has not confirmed
  them beyond the audit's own second pass.
