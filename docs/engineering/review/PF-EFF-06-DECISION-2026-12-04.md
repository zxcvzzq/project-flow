---
title: PF-EFF-06 decision - scope, external ledger and receipt integration
status: ACCEPTED
owner: lead
reviewer: dsh-audit
risk: L2
last_verified: 2026-12-04
verified_against: 6b2046a
---

# PF-EFF-06 decision

## Decision

ACCEPTED. The independent audit reproduced all four criteria: the three entry points reject
unsupported declarations before any git or executor call, default project-status and scorecard
scans include the external runner-ledger partition without FLOW_HOME, and check-return uses the
receipt-fact/sealing helpers with no second parser. Typecheck is 0 and the full suite is
1032/1032. Three P2 findings are recorded and do not block this integration.

## Evidence

- Delivery: `6b2046a` (base `5c1558f`).
- Audit: `d192cf2`, against `8b08348`, receipt `docs/engineering/tasks/交付-PF-EFF-06-AUD.md`.
- Audit check-return: errors=0, warnings=1 (receipt self-reference).
- External ledger: `/Users/zhuzhaoqi/.project-flow/runner-ledger/projects/project-flow-618be4ea66ffff2f`.

## P2 findings carried forward

- AUD-01: the scorecard literal "no FLOW_SCORECARD_ROOTS" case is not directly satisfiable; the
audit used an injected host root. Recorded as a test-fixture limitation, not a product defect.
- AUD-02: freezing the audit task at `8b08348` makes the PF-EFF-06 delivery receipt stale at that
commit; the delivery receipt is verified against `6b2046a`. A future audit should freeze at the
delivery commit or document the stale-at-base boundary.
- AUD-03: `flow help` still describes the old in-worktree ledger path. The task package named a
non-existent `src/commands/cli.ts`; the builder correctly reverted the help edit rather than
write outside allowed paths. Fix in a later documentation batch.

## Unverified

- Real external model through `flow run`; all wiring tests used fake executors and temporary git
  repositories.
- POSIX/Linux symlink and ledger behavior; verified on macOS only.
- MCP wrappers for project-status/scorecard/check-return were covered by the existing suite, not
  replayed separately.
