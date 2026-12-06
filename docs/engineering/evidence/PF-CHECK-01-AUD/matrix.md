# PF-CHECK-01 independent audit — matrix (C4)

This is the audit-side reconstruction of the frozen matrix. It does not replace the
builder matrix; it compares it with isolated selector runs, independent fixtures for the
C1–C3 cases, the original PF-EFF-07 scorer and the audit's own non-blind judgments.

Environment: clean D checkout (`907f9ec`), Node `v24.14.1`; commands run from that
checkout. Raw logs: `raw/matrix/<ID>.log` (each is `node --test --test-name-pattern=<ID>`
on the named file, followed by `EXIT=<n>`).

## Selector isolation

All 22 rows were run one at a time, not only as part of the 73-test suite:

| IDs | File | Isolated result |
|---|---|---|
| B01, B02, B03, B04, B05, B06, B07, B08, B14, B15, B16, G01, G02 | `tests/check-contract.test.ts` | each `tests 1 / pass 1 / fail 0`, `EXIT=0` |
| B09, B10, B11, B12, B13, G03, G04, G05, G06 | `tests/check-provenance.test.ts` | each `tests 1 / pass 1 / fail 0`, `EXIT=0` |

`raw/c6-tests-1.log` is the full first group (`73/73`); `raw/c6-tests-2.log` is the full
second group (`84/84`); `raw/c6-npmtest.log` is the full suite (`1098/1098`).

## Matrix row comparison

“Inner facts” means the row’s named input, inner exit and rule/ID. The audit checked those
against the test body, not just the outer `node --test` green.

| ID | Matrix claim | Audit observation | Verdict |
|---|---|---|---|
| B01 | C2 unmapped → parse 2 names C2 | test asserts `TaskPackageError` and `C2`; selector passes | matches |
| B02 | duplicate checkId / criterion id → 2 | test asserts both duplicate keys; passes | matches |
| B03 | dangling C9 / unknown probeId → 2 | test asserts `C9` and `PROBE-UNKNOWN`; passes | matches |
| B04 | missing DOC-CHECK → 1 CR-14 | test asserts CR-14 + `DOC-CHECK`; independent harness reproduces | matches |
| B05 | duplicate/unknown/wrong criterion → 1 CR-14 | test asserts each; independent harness reproduces wrong-criterion with `WRONG_CRITERION` and target ID | matches |
| B06 | missing critical observation / skipped → 1 CR-15 unverified | test asserts CR-15 and item unverified; independent missing-negative harness reproduces the CR-15 shape | matches |
| B07 | CONTROL only / wrong caseId → 1 CR-15 names BAD-INPUT | test asserts both; independent missing-negative reproduces | matches |
| B08 | no observation → 1 CR-15; wrong blob → 1 FACT-05, unverified | test asserts both; independent FACT-05 harness reproduces two FACT-05 errors and `outcome=unverified` | matches |
| B09 | manual only self-attestation → 1 CR-16 unverified | test asserts CR-16 and item unverified; independent review-missing reproduces | matches |
| B10 | review reject while receipt pass → 1 CR-16 | test asserts CR-16 + `REVIEW_DECISION_REJECT`; independent harness reproduces (but see F-02 in `checks.md`: the item still says `independent`) | matches on the stated rejectIf; per-item output defect recorded |
| B11 | reused session across task/owner/profile → 1 CR-17 conflict, both attempts | test asserts conflict, `CONFLICT_SAME_SESSION`, 2 attempts; independent same-session reproducer confirms | matches |
| B12 | reviewer child of failed builder / indirect context → 1 CR-17 conflict; failed attempt retained | test asserts both variants, `CONFLICT_INHERITS_IMPL_LINEAGE`, failed attempt exit 1/failure quota; independent failed-ancestor reproducer confirms | matches |
| B13 | missing retry / key conflict / alias only / no blind source → 1 CR-17 unverified | test asserts each reason code; selector passes | matches |
| B14 | other object / old plan / old seal → 1 CR-14 | test asserts each; independent old-plan and wrong-object reproduce | matches |
| B15 | worktree deletes contract+results → 2; deletes facts → 1 FACT-02 | test asserts both; independent deleted-contract fixture exits 2 | matches |
| B16 | criticality typo / `auto` / missing rejectIf → 2 | test asserts each parser error; independent BAD-MODE exits 2 | matches |
| G01 | legacy no-contract and dispatch-only → 0, exact legacy keys, no checkCoverage | test asserts 0 and exact key set; audit additionally compares S/D bytes for both classes (`checks.md` C1) | matches, with the builder’s key-set-only limitation closed by audit bytes |
| G02 | one criterion/two checks, shared file, CONTROL 0 + counterexample 1 → 0 | test asserts both rows pass/independent and separate observations | matches (not independently rebuilt; see limitation) |
| G03 | same model, two non-nested sessions, blind input, shared service principal → 0 independent | test asserts `ok=true`, `independent` | matches (not independently rebuilt) |
| G04 | document review with blob, paragraph, counterEvidence → 0 document/independent | test asserts `ok=true`, `independent`, no fabricated model/command | matches (not independently rebuilt) |
| G05 | quota fail then fallback success, failed attempt retained → 0 | test asserts `ok=true` and failed attempt retained | matches (not independently rebuilt) |
| G06 | DSH native review without flow-run row, `kind=session` → 0 | test asserts `ok=true`, `kind=session` | matches (not independently rebuilt) |
| C5 | pending 1, sources+receipt-only 0, extra commit 1 | independent chain reproduces all three (`receipt-chain.md`) | matches |
| Calibration | scorer correct 3/0/3/0, mixed 2/1/2/1, FP CAL-05, FN CAL-06 | original scorer run with audit’s own non-blind findings: 3/0/3/0; builder mixed fixture: 2/1/2/1, FP CAL-05, FN CAL-06 | matches |

No matrix row overclaims an inner result that the audit could not locate. The only matrix
misstatement of method is its explicit admission that G01’s `LEGACY-EXTRA-FIELD` is a key-set
check, not a byte snapshot; the audit supplies the byte comparison.

## FALSE-GREEN exercise

The FALSE-GREEN counterexample asks: if the B07 row is reduced to “outer suite passed” and
the named input/exit/CR-15 location are removed, is the row still verified? The audit made a
copy of the B07 row with the selector, inner exit and CR-15 ID removed
(`fixtures/matrix-b07-stripped.md`). Applying the same rule to that copy yields
**unverified**: the remaining text only says the outer suite is green, which the frozen
schema explicitly says is not evidence. The original `matrix.md` B07 row does contain
`BAD-INPUT`, inner exit 1 and CR-15, so it is not the stripped case. The audit’s own
`raw/c2c3-MISSING-NEGATIVE.json` independently demonstrates the same rule: replacing the
caseId while keeping the outer fixture green gives CR-15 and `unverified`.

## PF-EFF-07 calibration (non-blind)

The six blind-pack case files were read by this audit seat, and the audit wrote its own
findings file (`fixtures/cal-audit-nonblind.json`) before running the original scorer. The
seat had already seen the sealed manifest/answers during the audit setup, so this is
**not a blind pass**; it is an independent judgment file, non-blind, with the same small-n
limitation.

| Case | Kind | Audit verdict | Expected | Result |
|---|---|---|---|---|
| CAL-01 | clean-control | clean | clean | pass |
| CAL-02 | known-bad (R1 claim/output contradiction) | defect | defect | pass |
| CAL-03 | clean-control (IN_PROGRESS, honest open items) | clean | clean | pass |
| CAL-04 | known-bad (R2 path outside allowed) | defect | defect | pass |
| CAL-05 | clean-control (long prose, no defect) | clean | clean | pass |
| CAL-06 | known-bad (R3 DONE with substantive unverified) | defect | defect | pass |

Original scorer output: `tp=3, fn=0, tn=3, fp=0`, sensitivity/specificity 1, FP/FN `[]`,
warning `small-n: 6 cases; … must not be read as stable rates`; exit 0.
Builder mixed fixture: `tp=2, fn=1, tn=2, fp=1`, FP `["CAL-05"]`, FN `["CAL-06"]`, exit 1.
Raw: `raw/cal-audit-nonblind.log`, `raw/cal-correct.log`, `raw/cal-mixed.log`.

## Limitations

- G02–G06 were run through the builder’s tests and inspected at the assertion level, but
  not rebuilt as independent CLI fixtures (except the shared-session/failed-ancestor and
  review-reject cases, which the audit harness does rebuild in a different shape).
- The calibration pass is non-blind. A true blind pass requires a fresh seat and the lead’s
  blind-pack handoff; it is listed under `## 未验证` in the receipt.
- The builder matrix is builder-side; this audit does not convert it into an independent
  confirmation of the nine checks. The audit’s own confirmations are in `checks.md`,
  `receipt-chain.md` and `quality.md`.
