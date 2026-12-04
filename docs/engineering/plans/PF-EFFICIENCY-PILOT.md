# PF Efficiency Pilot (PF-EFF-01..08)

Status: owner-approved 2026-12-04. Source: Astra final judgment at
`docs/engineering/review/PF-EFFICIENCY-FINAL-JUDGMENT-ASTRA-2026-12-04.md` in
the KIE P9 tree, plus the Qwen review in the same directory.

## Purpose

Measure whether a risk-tiered lane model preserves the independent-audit value
that caught P5 and R2, while removing the mechanical cost that produced RF-1 and
the R4/R5A wildcard failures. This is a controlled pilot, not a policy change.

## Packages

| Package | Deliverable | Depends on |
|---|---|---|
| PF-EFF-01 | Lane protocol and independent pre-build lane check | none |
| PF-EFF-02 | Retrospective cohort coding of 10-15 historical batches | 01 |
| PF-EFF-03 | One scope/preflight path matcher shared by rules and delivery | none |
| PF-EFF-04 | Runner ledgers isolated from the delivery worktree | none |
| PF-EFF-05 | Receipt facts generated from captured commands/exits/counts; committed-blob sealing | none |
| PF-EFF-06 | Integration of 03/04/05 with a single writer over run/dispatch/check-return/cli | 03,04,05 |
| PF-EFF-07 | Known-bad calibration challenges for audit scoring | 01 |
| PF-EFF-08 | Paired pilot and readout, light lane vs blinded full-chain shadow | 02,06,07 |

DAG: `01 -> {02,07}`, `{03,04,05} -> 06`, `{02,06,07} -> 08`.
First wave: 01, 03, 04, 05. Second wave: 02, 06, 07. Third wave: 08.

## Lane rules

- L0: scoped diff, automated checks, generated receipt, random full audit.
- L1: falsifier-first audit, smallest probe, affected tests; excludes UI state,
  evidence denominators, permissions, migrations, contracts, sandbox, recovery.
- L2/L3: full independent audit, different model, independent re-execution.

The lead assigns the lane before build; the auditor may escalate but not lower
it. Every pilot batch gets an independent pre-build lane check. Every light path
gets a blinded full-chain shadow audit; both conclusions are sealed before
comparison and any disagreement holds the pair.

## PF-EFF-04 outcome: external runner ledgers (delivered 2026-12-04)

- Location rule: for git projects, `flow run` appends `agent-runs.jsonl` and `quota.jsonl` to
  `$FLOW_HOME/runner-ledger/projects/<clone-name>-<sha256-16>/docs/engineering/evidence/`, keyed by
  the clone root (parent of the git common dir) so all worktrees of one clone share one ledger and
  the delivery worktree stays clean. Non-git scratch directories have no worktree and keep the
  legacy in-worktree paths.
- Compatibility rule: nothing moves or deletes history. `readAgentRunRecords` merges the legacy
  in-repo rows with the external rows (byte-identical overlap collapses once; same-key content
  conflicts are both kept so they surface as ambiguous downstream). Append is serialized with the
  shared `<file>.lock` mechanism; a write or `FLOW_HOME` failure is reported (exit 2 /
  `ledgerWarnings`), never silently dropped. The external partition root mirrors the in-repo
  relative layout, so read-only legacy scanners (scorecard roots via `FLOW_SCORECARD_ROOTS`) can
  include it as an extra root without code change. Feed-level rewiring of
  `flow project-status`/`flow scorecard` default scans is deferred to PF-EFF-06 (the ledger-loading
  command files were outside PF-EFF-04's allowed paths).

## Stop conditions

- A material in-scope contradiction is missed.
- A pre-build misclassification reaches execution.
- A known-bad calibration challenge passes.
- Light and shadow conclusions disagree.
- SHAs differ, blinding breaks, or model independence cannot be shown.
- The pilot displaces the R5A audit seat or exceeds the approved ceiling.
