# PF-CHECK-01-FIX regression matrix (C4 / REGRESSION-SCOPE)

## Environment

- Repository: `/Applications/My_everything/dsh/project-flow-check01-fix`
- Node: `v24.14.1`
- Setup `A=b585cb81e87068336ebb904950748a3917f4c3c7` (adds the FIX task package and task book on top of `907f9ec`)
- Every command below was run from the repository root in an isolated temporary `TMPDIR` and `FLOW_HOME`. The temporary directory was removed on exit; existing worktrees and `node_modules` links were left intact.
- Logs are under `docs/engineering/evidence/PF-CHECK-01-FIX/`.

## Red before green

The new/expanded tests were written first and run against the unfixed implementation:

```
node --test --test-name-pattern='^(B09:|B10:|G04:|G06:|C1 SEAT-MATRIX|C2 CR16-ROW)' tests/check-provenance.test.ts
```

- `red-focused.log`: exit `1`; tests `35`, pass `6`, fail `29`.
- Key red observations: an `auditor` with `seat=other-seat` returned inner exit `0` (no CR-16); `REVIEW_DECISION_REJECT` left the row `outcome: pass, independence: independent`; `REVIEW_ACTOR_IS_BUILDER` left `outcome: pass`; `REVIEW_CONFIRM_ON_FAIL` left `independence: independent`.
- After the implementation and DESIGN change, the same selector is green:
  `green-focused.log`: exit `0`; tests `35`, pass `35`, fail `0`.
- Full file after the fix: `check-provenance.log` exit `0`; tests `41`, pass `41`, fail `0`.

## Four non-implementer roles and the implementer conflict

Contract reviewer is `lead`; owner is `builder-seat`. The clean control uses the contract seat, the negative changes only the reviewer seat to `other-seat`.

| Scenario | Test | Inner check-return | Target row (DOC-CHECK) |
|---|---|---|---|
| `auditor` + seat `lead` | `C1 SEAT-MATRIX auditor with contract reviewer seat` | exit `0` | `pass / independent`, reasonCodes `[]` |
| `reviewer` + seat `lead` | `C1 SEAT-MATRIX reviewer with contract reviewer seat` | exit `0` | `pass / independent`, reasonCodes `[]` |
| `lead` + seat `lead` | `C1 SEAT-MATRIX lead with contract reviewer seat` | exit `0` | `pass / independent`, reasonCodes `[]` |
| `human` + seat `lead` | `C1 SEAT-MATRIX human with contract reviewer seat` | exit `0` | `pass / independent`, reasonCodes `[]` |
| `auditor` + seat `other-seat` | `C1 SEAT-MATRIX auditor wrong seat AUDITOR-WRONG-SEAT` | exit `1`, CR-16 | `unverified / unverified`, `REVIEW_SEAT_MISMATCH` |
| `reviewer` + seat `other-seat` | `C1 SEAT-MATRIX reviewer wrong seat AUDITOR-WRONG-SEAT` | exit `1`, CR-16 | `unverified / unverified`, `REVIEW_SEAT_MISMATCH` |
| `lead` + seat `other-seat` | `C1 SEAT-MATRIX lead wrong seat AUDITOR-WRONG-SEAT` | exit `1`, CR-16 | `unverified / unverified`, `REVIEW_SEAT_MISMATCH` |
| `human` + seat `other-seat` | `C1 SEAT-MATRIX human wrong seat AUDITOR-WRONG-SEAT` | exit `1`, CR-16 | `unverified / unverified`, `REVIEW_SEAT_MISMATCH` |
| `builder` as reviewer | `C1 SEAT-MATRIX builder as reviewer` | exit `1`, CR-16 | `unverified / conflict`, `REVIEW_ACTOR_IS_BUILDER` |
| `ops` as reviewer | `C1 SEAT-MATRIX ops as reviewer` | exit `1`, CR-16 | `unverified / conflict`, `REVIEW_ACTOR_IS_BUILDER` |
| reviewer seat = owner `builder-seat` | `C1 SEAT-MATRIX reviewer seat equals owner` | exit `1`, CR-16 | `unverified / conflict`, `REVIEW_SEAT_MATCHES_OWNER` |
| wrong seat + proven lineage conflict | `C1 SEAT-MATRIX wrong seat plus proven lineage conflict` | exit `1`, CR-16/CR-17 | `unverified / conflict`; both `REVIEW_SEAT_MISMATCH` and `CONFLICT_INHERITS_IMPL_LINEAGE` retained |

## Every CR-16 reason code

The implementation has exactly 17 CR-16 reason codes; each has a named negative asserting outer test exit `0`
(the test passes because it observed the rejection), inner `check-return` exit `1`, a CR-16 finding, the target
`checkId`, the code in `reasonCodes`, and the `outcome`/`independence` columns.

| Reason code | Test (`tests/check-provenance.test.ts`) | Inner exit | Target row | outcome / independence |
|---|---|---|---|---|
| `DUPLICATE_REVIEW_REF` | `C2 CR16-ROW DUPLICATE_REVIEW_REF` | 1 | `DOC-CHECK` (shares `rev-auto` with `AUTO-CHECK`) | unverified / unverified |
| `EXECUTED_BY_NOT_FOUND` | `C2 CR16-ROW EXECUTED_BY_NOT_FOUND` | 1 | `DOC-CHECK` | unverified / unverified |
| `MISSING_REVIEW_RECORD` | `C2 CR16-ROW MISSING_REVIEW_RECORD` | 1 | `DOC-CHECK` | unverified / unverified |
| `REVIEW_ACTOR_NOT_FOUND` | `C2 CR16-ROW REVIEW_ACTOR_NOT_FOUND` | 1 | `DOC-CHECK` | unverified / unverified |
| `REVIEW_CHECK_MISMATCH` | `C2 CR16-ROW REVIEW_CHECK_MISMATCH` | 1 | `DOC-CHECK` | unverified / unverified |
| `REVIEW_EVIDENCE_PATH_MISMATCH` | `C2 CR16-ROW REVIEW_EVIDENCE_PATH_MISMATCH` | 1 | `DOC-CHECK` | unverified / unverified |
| `REVIEW_OBJECT_MISMATCH` | `C2 CR16-ROW REVIEW_OBJECT_MISMATCH` | 1 | `DOC-CHECK` | unverified / unverified |
| `REVIEW_BLOB_MISMATCH` | `C2 CR16-ROW REVIEW_BLOB_MISMATCH` | 1 | `DOC-CHECK` | unverified / unverified |
| `REVIEW_SOURCE_UNVERIFIED` | `C2 CR16-ROW REVIEW_SOURCE_UNVERIFIED` | 1 | `DOC-CHECK` | unverified / unverified |
| `REVIEW_TEMPLATE_OR_EMPTY` | `C2 CR16-ROW REVIEW_TEMPLATE_OR_EMPTY` | 1 | `DOC-CHECK` | unverified / unverified |
| `REVIEW_LOCATOR_INCOMPLETE` | `C2 CR16-ROW REVIEW_LOCATOR_INCOMPLETE` | 1 | `AUTO-CHECK` | unverified / unverified |
| `REVIEW_DECISION_REJECT` | `C2 CR16-ROW REVIEW_DECISION_REJECT` | 1 | `DOC-CHECK` | unverified / unverified |
| `REVIEW_DECISION_UNVERIFIED` | `C2 CR16-ROW REVIEW_DECISION_UNVERIFIED` | 1 | `DOC-CHECK` | unverified / unverified |
| `REVIEW_CONFIRM_ON_FAIL` | `C2 CR16-ROW REVIEW_CONFIRM_ON_FAIL` | 1 | `DOC-CHECK` | **fail** / unverified (fail is never upgraded) |
| `REVIEW_ACTOR_IS_BUILDER` | `C2 CR16-ROW REVIEW_ACTOR_IS_BUILDER` | 1 | `DOC-CHECK` | unverified / conflict |
| `REVIEW_SEAT_MATCHES_OWNER` | `C2 CR16-ROW REVIEW_SEAT_MATCHES_OWNER` | 1 | `DOC-CHECK` | unverified / conflict |
| `REVIEW_SEAT_MISMATCH` | `C2 CR16-ROW REVIEW_SEAT_MISMATCH` | 1 | `DOC-CHECK` | unverified / unverified |

Additional multi-path cases:

| Case | Test | Inner exit | Observed |
|---|---|---|---|
| reject then missing reviewer actor (early return) | `C2 CR16-ROW reject then missing reviewer actor keeps both codes` | 1 | `REVIEW_DECISION_REJECT` and `REVIEW_ACTOR_NOT_FOUND` both retained; `unverified / unverified` |
| `REJECT-WITH-PASS` | `C2 CR16-ROW REJECT-WITH-PASS` | 1 | rejected `DOC-CHECK` unverified / unverified; untouched `AUTO-CHECK` remains `pass / independent`, reasonCodes `[]` |
| clean two-check control | `G06` | 0 | both rows `pass / independent`, reasonCodes `[]` |
| builder self-attestation (extended B09) | `B09` | 1 | `unverified / conflict`, `REVIEW_ACTOR_IS_BUILDER` |
| independent reject (extended B10) | `B10` | 1 | `unverified / unverified`, `REVIEW_DECISION_REJECT` |

## Original PF-CHECK-01 criteria (no regression)

| Original criterion | Evidence | Result |
|---|---|---|
| C1 `INPUT-GUARD` / `LEGACY-BYTES` | `bad-mode-probe.log`: dispatch exit `2`, run exit `2`, both name `check_contract.checks[0].evidenceMode`; `G01` in `t3-matrix.log`: legacy packages keep the exact legacy JSON shape without `checkCoverage` | pass |
| C2 `RESULT-MAP` | `t3-matrix.log` 22/22: B01–B05, B14–B16 all exit `1`/`2` with the named target; A/B/G matrix unaffected | pass |
| C4 `MATRIX-CALIBRATION` | `t3-matrix.log` 22/22 (B01–B16, G01–G06). `cal-correct.log`: 6/6 matched, TP 3 / FN 0 / TN 3 / FP 0. `cal-mixed.log`: TP 2 / FN 1 / TN 2 / FP 1, FP `CAL-05`, FN `CAL-06` (exit `1`, as expected) | pass with the recorded non-blind/small-n limitation |
| C5 `RECEIPT-CHAIN` | `t4-receipt-chain.log` 1/1: pending stage receipt exit `1`, no valid review exit `1`, complete review plus receipt-only commit exit `0`, stray file after D exit `1` | pass |
| C6 `QUALITY-SCOPE` | `npm-test.log` 1129/1129, `npm-check.log` 1129/1129 plus typecheck, `docs-check.log` pass, `diff-check*.log` empty | pass |

The old C3 `REVIEW-RECORD` failure is the subject of this FIX and is covered by the C1/C2 rows above; the old
stage count is corrected in `stage-count.md` without modifying the old receipt or audit originals.

## Quality commands (actual counts)

| Command | Exit | Actual result |
|---|---|---|
| `node --test tests/check-provenance.test.ts tests/check-contract.test.ts tests/receipt.test.ts tests/check-return.test.ts` (`t1-targeted.log`) | 0 | tests 104 / pass 104 / fail 0 |
| `node --test tests/task-package-core.test.ts tests/task-package.test.ts tests/dispatch.test.ts tests/run.test.ts` (`t2-targeted.log`) | 0 | tests 84 / pass 84 / fail 0 |
| `node --test --test-name-pattern='^(B(0[1-9]|1[0-6])|G0[1-6]):' tests/check-contract.test.ts tests/check-provenance.test.ts` (`t3-matrix.log`) | 0 | tests 22 / pass 22 / fail 0 |
| `node --test --test-name-pattern='^C5 RECEIPT-CHAIN' tests/check-contract.test.ts` (`t4-receipt-chain.log`) | 0 | tests 1 / pass 1 / fail 0 |
| `PF_ROOT=$PWD bash docs/engineering/evidence/PF-CHECK-01/fixtures/bad-mode-probe.sh` (`bad-mode-probe.log`) | 0 | dispatch `2`, run `2`, no prompt/output/sentinel/ledger side effect |
| `node tests/fixtures/pf-eff-calibration/score.mjs --findings=.../cal-correct.json --pretty` (`cal-correct.log`) | 0 | 6/6, FP/FN empty |
| `node tests/fixtures/pf-eff-calibration/score.mjs --findings=.../cal-mixed.json --pretty` (`cal-mixed.log`) | 1 | FP `CAL-05`, FN `CAL-06` |
| `npm test` (`npm-test.log`) | 0 | tests 1129 / pass 1129 / fail 0 / cancelled 0 / skipped 0 / todo 0 |
| `npm run docs:check` (`docs-check.log`) | 0 | 启动包 v4.6，工具 0.1.0 |
| `npm run check` (`npm-check.log`) | 0 | typecheck + tests 1129 / pass 1129 / fail 0 |
| `git diff --check` (`diff-check.log`) | 0 | empty |
| `git diff --cached --check` (`diff-cached-check.log`) | 0 | empty |
| `git diff --check A` (`diff-check-base.log`) | 0 | empty |

## Diff scope

`git diff --name-status A D_FIX` (after the implementation commit) lists only `allowed_paths` entries:
`src/core/check-provenance.ts`, `tests/check-provenance.test.ts`, `docs/DESIGN.md`,
`docs/engineering/experience/GEN-PF-CHECK-01-FIX.md` and files under
`docs/engineering/evidence/PF-CHECK-01-FIX/`. No `forbidden_paths` entry is present; the receipt is the
separate receipt-only commit. The exact file list and `changedCount` are recorded in the FIX receipt's
`## 交付事实`.

## Limitations

- The calibration replay is a builder-side replay of the frozen six synthetic cases; it is not blind and
  the sample is small (`n=6`). The audit previously recorded the same limitation.
- The C1/C2 inner observations are produced by the tests' temporary repositories, not by the real
  PF-CHECK-01 delivery tree; the real provenance inventory and independent review remain the lead's step.
- `G02`–`G06` are exercised through the repository tests, not independently rebuilt by this builder.
