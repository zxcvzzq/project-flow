---
title: PF-EFF Cohort Protocol — retrospective batch selection and lane coding
doc_type: plan
status: active
owner: lead
last_verified: 2026-12-04
verified_against: 9f2e686
risk: L2
---

# PF-EFF Cohort Protocol

## Purpose

Define how the retrospective cohort for PF-EFF-02 is constructed and how each
batch is lane-coded using the frozen PF-EFF-01 protocol. This is a
methodology document for the cohort reconstruction; it does not change the
lane protocol itself.

## 1 Batch selection

### 1.1 Inclusion criteria

A batch is included if ALL of the following hold:

1. It is a **closed change batch** — a review record exists in
   `docs/engineering/review/` with a verdict (ACCEPTED or CHANGES_REQUESTED).
2. It has a **delivery commit** — a git commit containing the implementation
   and receipt.
3. It has a **receipt** — `docs/engineering/tasks/交付-<task-id>.md` exists and
   is committed.
4. It has a **decision or outcome** — a review/decision record with a clear
   verdict.
5. It is from **committed records** — no uncommitted or private records are
   used as cohort data.

### 1.2 Exclusion criteria

A batch is excluded if ANY of the following hold:

- It is an **audit sub-task** (e.g., PF-EFF-01-AUD, PF-EFF-05-FIX-AUD) — these
  are review activities, not independent change batches.
- It is a **sub-batch** of a larger batch (e.g., PF-OBS-01B1-L) — excluded to
  keep the cohort bounded.
- It is **not yet closed** (no review verdict).
- It is **missing a receipt or decision** — marked as excluded with the reason.
- The cohort is already at the target size (10-15) and the batch is
  lower-priority.

### 1.3 Target size

10-15 batches. The cohort is bounded to keep the lane coding tractable and the
small-n limitations honest.

## 2 Lane coding

### 2.1 Protocol

Lane coding uses the frozen PF-EFF Lane Protocol v1
(`docs/engineering/plans/PF-EFF-LANE-PROTOCOL.md`) and the machine-readable
fixture (`tests/fixtures/pf-eff-lane/lane-rules.json`).

### 2.2 Coding procedure

For each included batch:

1. **Observed files**: list the actual file changes in the delivery commit(s).
2. **Scope guard hits**: check each observed file against the fixture's
   `scopeGuards`. A guard match contributes its signal's floor.
3. **Declared signals**: the signal IDs that apply (from guard hits and
   cross-module analysis).
4. **Fixture floor**: `max(floor(signal) for declared signals)`.
5. **Entry lane**: the lane a builder might naively claim (surface appearance).
6. **Final lane**: the lane after applying scope guards and signal floors.
7. **Rationale**: one-line explanation.

### 2.3 Sealing

The first-pass lane coding is **sealed** in C2.md. The independent second coder
must not read C2.md before completing its own pass. The comparison sheet in
C3.md is the only file the second coder fills.

### 2.4 Disagreement handling

Any disagreement between the first-pass and second-pass coding is **held, not
averaged** (PF-EFF-LANE-PROTOCOL §3.5 posture). Resolution owner: lead.
Disagreements feed S4 evaluation in PF-EFF-08.

## 3 Data sources

- **Project Flow records**: git history, `docs/engineering/tasks/交付-*.md`
  receipts, `docs/engineering/review/` review records. All committed.
- **KIE records**: referenced by the efficiency pilot plan but not available in
  this worktree. Only committed Project Flow records are used.

## 4 Limitations

- **small-n**: 10-15 batches. Lane distribution estimates have large
  uncertainty.
- **Historical bias**: All batches were delivered under the existing
  full-independent-audit regime. The lane protocol was not in effect during
  their delivery; the coding is retrospective.
- **Single repository**: All batches are from the project-flow repository.
- **No ranking**: This cohort must not be used to rank agents, models, or
  vendors.
