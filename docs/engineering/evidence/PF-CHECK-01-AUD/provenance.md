# PF-CHECK-01 independent audit — provenance (C3)

This is the audit-side attempt/review inventory. It is deliberately **unclosed**:
`closed=false`. It records what can be verified from the native runner ledger and what
cannot be verified by this seat. It is not installed into the real trust root and must not
be treated as the final signed provenance.

## Scope and source

Read with the full interface, not the 20-row CLI default:

```text
node --input-type=module -e 'import {readAgentRunRecords} from "./src/core/agent-runs.ts";
  console.log(JSON.stringify(readAgentRunRecords(process.cwd(), true)))'
```

Real external ledger:
`$FLOW_HOME/runner-ledger/projects/project-flow-618be4ea66ffff2f/docs/engineering/evidence/agent-runs.jsonl`
(14 lines; merged with the one in-repo `PF-OBS-01A2` row → 15 records, `invalid=0`).

Distinct task IDs in the full ledger: `PF-CHECK-01` (6), `PF-OBS-01A2` (1),
`PF-CONTRACT-01` (2), `PF-CONTRACT-01-AUD` (2), `PF-CONTRACT-01-FIX` (1),
`PF-CONTRACT-01-FIX-AUD` (1), `PF-GATE-01A` (1), `PF-GATE-01A-AUD` (1). Only
`PF-CHECK-01` is in this delivery’s implementation scope; the other tasks are earlier
batches, not related attempts of this delivery. The audit task `PF-CHECK-01-AUD` is added
to the inventory as a separate session row.

## Six implementation attempts

These are the six rows the task book’s lead table names. Values are copied from the
ledger; `modelName` is the configured identity, `model` the local alias.

| # | runId prefix | attempt | executor | modelName | exit | failure | delivered/ok |
|---|---|---|---|---|---|---|---|
| 1 | `5c7bc251` | 1 | dsh | deepseek-v4-flash | 1 | other | false/false |
| 2 | `870775ba` | 1 | agy-build | gemini-4-hydrogen-high | 1 | auth | false/false |
| 3 | `3eae662d` | 1 | codebuddy | hy4std | 0 | other (missing receipt) | false/false |
| 4 | `097908cc` | 1 | agy-build | gemini-4-hydrogen-high | 3 | quota | false/false |
| 5 | `097908cc` | 2 | codebuddy | hy4std | 0 | other (missing receipt) | false/false |
| 6 | `57c0d058` | 1 | dsh | deepseek-v4-flash | 0 | none | true/true |

The failed, auth-blocked, quota-blocked and missing-receipt attempts are retained. The
successful attempt is the sixth. This matches the task book’s six-row expectation and the
builder receipt’s claim that the final work was DSH.

`attempts[]` in the machine inventory uses `sessionRef: null` for all six because the
runner ledger has no session identifier. Under the frozen schema, a non-human attempt with
`sessionRef: null` is `unverified`; the audit does not invent a session. The `seat` is
`"unknown"` for the same reason. This is the main reason the inventory cannot be closed by
this seat.

## Audit seat

This audit ran as a DSH subagent, not a `flow run`, so there is no ledger row for it. It is
recorded as `kind: "session"`, role `auditor`, seat `lead`, executor `dsh-subagent`,
`actualModel: "deepseek-v4-flash"`, `sessionRef: "dsh:audit-pf-check-01-aud"` and
`parentSessionRef: null`. There is no native session file in the repository that proves
the parentage or the model; the source is the audit’s own declaration
(`sources/PF-CHECK-01/audit-seat.json`), so the row is self-declared, not independently
sourced.

Conflict/independence observations:

- The audit seat did **not** implement PF-CHECK-01. The implementation attempts are the six
  ledger rows above.
- The audit seat shares the `deepseek-v4-flash` configured model with the failed attempt 1
  and the successful attempt 6. Model equality alone is not a conflict; the question is
  whether this session is distinct, non-nested and inherited implementation context.
- This seat had already read the builder receipt, matrix and observations before writing
  its review. It therefore had **no blind input** (`blindInputRef: null`). The audit’s
  nine reviews are independent judgments of the observed behavior, but not blind. This
  limitation is mirrored in the receipt `## 未验证`.

The manifest’s `reviews[]` sets `decision: confirm` for the checks this seat reproduced,
`reject` for `REVIEW-RECORD` (F-01 seat bypass) and `unverified` for `ATTEMPT-SCOPE`
(no closed source inventory). It is not a closed sign-off.

## Nine review rows

Evidence paths/blobs are the builder’s D artifacts (`git rev-parse D:<path>`):

| checkId | Decision | evidencePath / blob | Locator / observed | Source |
|---|---|---|---|---|
| INPUT-GUARD | confirm | `observations.json` / `bbc2118…` | six entries, exit 2, no side effect (`checks.md` C1) | `sources/PF-CHECK-01/audit-checks.md` |
| LEGACY-BYTES | confirm | `observations.json` / `bbc2118…` | S/D byte-identical for two legacy classes (`checks.md` C1) | same |
| RESULT-MAP | confirm | `observations.json` / `bbc2118…` | wrong/missing/duplicate/unknown/plan/object CR-14 (`checks.md` C2) | same |
| OBJECT-EVIDENCE | confirm | `observations.json` / `bbc2118…` | MISSING-NEGATIVE CR-15; FACT-05; shared blob | same |
| REVIEW-RECORD | **reject** | `observations.json` / `bbc2118…` | F-01: auditor seat mismatch returns exit 0 | same |
| ATTEMPT-SCOPE | **unverified** | `observations.json` / `bbc2118…` | rule behavior passes, but the real source inventory is not closed | same |
| MATRIX-CALIBRATION | confirm | `matrix.md` / `50463a8…` | 22 selectors + non-blind calibration (`matrix.md`) | `sources/PF-CHECK-01/audit-matrix.md` |
| RECEIPT-CHAIN | confirm | `observations.json` / `bbc2118…` | 1→0→1 chain (`receipt-chain.md`) | `sources/PF-CHECK-01/audit-receipt-chain.md` |
| QUALITY-SCOPE | confirm | `quality.md` / `c45478e…` | 1098 tests, typecheck, docs, check, diff (`quality.md`) | `sources/PF-CHECK-01/audit-quality.md` |

These rows cannot be applied to the current builder receipt because its `## 检查结果`
rows are `pending_review` and carry no `evidencePath`/`executedBy`/`reviewRef`. The lead
would need to update the receipt (only after the P1 fix and a genuinely independent,
blind seat) and install a closed manifest in the trusted root before final `check-return`.

## Machine inventory

`provenance/907f9ec29892046ba874f83509ac45f09a16aae2.json`:

- `schemaVersion: 1`, `taskId: "PF-CHECK-01"`, `setupSha: S`, `planVersion: 1`,
  `objectVersion: D`, `inventoryRef: "dispatch-inventory"`, `closed: false`.
- `relatedTaskIds: ["PF-CHECK-01", "PF-CHECK-01-AUD"]`.
- `attempts[]`: the six ledger rows plus the audit session.
- `reviews[]`: the nine rows above.
- `sources[]`: the six copied audit evidence files plus the ledger excerpt and the two
  inventory/seat declarations. Their `path` values are relative to the intended trust
  root; the manifest is not installed there.
- `unrelatedInvalidLedgerCount` is omitted: the ledger has `invalid=0`.

Because `closed=false` and the audit seat has no blind input, this inventory is **not** a
passing provenance manifest. The final close-out requires a separate independent seat with
a blind pack, as the task book requires.

## Installation (lead only)

Do not install this audit copy. The lead must:

1. Fix F-01/F-02, produce a new D, and re-run the checks.
2. Obtain a blind independent review for the final receipt rows (a fresh seat, not this
   seat; retain the blind-pack handoff).
3. Compute the trust root from the real clone and install `sources[]` byte-identically,
   verify each SHA-256, then install the closed manifest last.
4. Update only the builder receipt in a receipt-only child of R, keep `facts.head=D`, and
   run the final `check-return --base=S`.
