---
title: PF-EFF-04-FIX3 decision - symlink alias into corrupt clone root
status: ACCEPTED
owner: lead
reviewer: dsh-audit
risk: L2
last_verified: 2026-12-04
verified_against: 826ff18
---

# PF-EFF-04-FIX3 decision

## Decision

ACCEPTED. The independent audit reproduced the F-A1 counterexample on the unfixed base and
confirmed both `flow run` and `flow runs` now exit 2 with `AgentRunsInputError`, start no
executor, and write no in-worktree or FLOW_HOME ledger. Healthy worktree aliases and genuine
non-git aliases keep their prior behavior; typecheck is 0 and the full suite is 970/970.

## Evidence

- Delivery: `826ff18` (base `1b55efe`).
- Audit: `8dd8836`, against `7ba1c19`, receipt `docs/engineering/tasks/交付-PF-EFF-04-FIX3-AUD.md`.
- Audit evidence: `docs/engineering/evidence/PF-EFF-04-FIX3-AUD/C1.md`, `C2.md`, `C3.md`.
- Audit check-return: errors=0, warnings=1 (receipt self-reference).

## Residual findings

- The `requireCommit/checkReturn=true` error shape still fails earlier in `resolveGitSha` with
a generic base error. This is a message-contract boundary, recorded as a P2 follow-up and not
a fail-open; the ledger and executor protections hold.
- FIX3's dual-chain walk is a containment fix, not a general realpath sandbox. A symlink
alias whose physical ancestor is outside the checked root remains a future hardening item.

## Unverified

- Concurrent writes through a symlink alias during a real pilot batch.
- Behaviour on a filesystem where realpath and git's canonicalization disagree (case-folding,
  network mounts).
