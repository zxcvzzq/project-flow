# PF-CONTRACT-01-FIX decision

- Date: 2026-12-05
- Decision: **ACCEPTED**
- Delivery: `692d90bca6214ac44b3d01e61a96b6328eb9fb1b` (implementation), `9132354` (receipt)
- Independent audit: `26a51cc4995e3e829ac1ce931745f81ebee80c1e` (mechanical commit of the auditor's evidence; receipt `docs/engineering/tasks/交付-PF-CONTRACT-01-FIX-AUD.md`; conclusion ACCEPTED)
- Audit base: `687b3e47fbf2df867f4aa2644822dbedd1ffcb28`

## Scope

The fix closes the P1 from the PF-CONTRACT-01 audit: `flow run --managed` now verifies the v1.1 dispatch seal at the managed acceptance seam before creating any state, journal entry, attempt, or executor. The frozen schema is unchanged and no product path outside the approved fix scope moved.

## Accepted evidence

- The audit independently rebuilt the original bypass on `git archive 321c7e5` (exit 1, 11 PASS / 9 FAIL; the original reproducer still returns `bypassReproduced: true`), then replayed the same probe on the fix HEAD (exit 0, 20 PASS / 0 FAIL; `bypassReproduced: false`, managed exit 2, no executor sentinel, no journal events).
- Both entry points reject the tampered sealed package with exit 2: plan-version divergence, committed-content divergence, and worktree-only byte drift. Rejection leaves the ledger root byte-identical or absent. Restoring the committed bytes accepts the same package.
- A valid sealed package is accepted and launched; a legacy unsealed package keeps the prior queued behavior.
- The audit independently ran `node --test tests/managed-job-cli.test.ts` (25/25), `npm run check` (1055/1055), `npm run docs:check`, `npm run build`, and `git diff --check`; all exit 0. Builder check-return against `321c7e5` reports errors=0 and one CR-12 warning caused by the receipt excluding itself.
- The audit added only its allowed evidence and receipt paths; `src/cli.ts`, `dispatch.ts`, `run.ts`, `contract-seal.ts`, the frozen schema, and the original task package are unchanged.

## Behaviour ruling

A sealed package whose committed bytes differ from the worktree bytes is now rejected at managed intake (`task_package "task.json" worktree bytes differ from the HEAD blob`). This is the intended schema §5 semantics, not a regression. A caller that wants to submit a modified sealed package must commit first or produce a new seal.

## Residual findings (recorded, not waived)

The audit inherits six P2 limitations from the original review, all outside this fix's non-goals:

- R1: same-version seal swap is accepted; there is no external append-only seal history.
- R2: non-task assets are bound to HEAD, so dirty worktree gate/script/fixture bytes are outside the seal.
- R3: role card / playbook are read after seal verification and are not required seal assets.
- R4: post-run `check-return` rereads the task path instead of the verified snapshot.
- R5: approver/custodian are declared strings, not cryptographic identities.
- R6: `flow job start/recover` consumes the frozen plan without re-verifying the seal; it is not an intake bypass.

These are design limitations, not new defects. R1/R2/R5 stay on the contract-hardening backlog; R3/R4 should be folded into `PF-CHECK-01`; R6 is a separate recovery-path task. None blocks this acceptance.

## Next

- Mark `PF-CONTRACT-01` complete: original delivery plus this fix now satisfy C1–C6.
- Proceed with plan 57 W2: `PF-GATE-01A` (environment identity assertion) and `PF-CHECK-01` (criteria→check mapping, negative cases, cross-task role provenance). `PF-GATE-01B` follows.
- No push; no remote mutation.
