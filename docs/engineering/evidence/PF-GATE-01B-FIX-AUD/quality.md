# PF-GATE-01B-FIX-AUD · Q1 clean-checkout quality rerun

- Task: `PF-GATE-01B-FIX-AUD`, criterion `Q1`.
- Checkout: fresh `git clone` of the audit repository at `6d7cc6d448ce73882f8959c9187216d5dc38332d` (`D_FIX`), `git status --porcelain` empty before the run (except the `node_modules` symlink to the shared dependency directory, which is untracked test tooling and not part of the checked-out content); `git diff --stat` empty after the run.
- Environment: macOS arm64, Node `v24.14.1`, npm `11.11.0`, `TMPDIR` outside the checkout. No repository file was modified; `npm run build` produced no tracked diff.
- Raw originals: `raw/q1/*.log`, `raw/q1/*.exit`, `raw/q1/summary.json`, `raw/q1/path-scope.json`.

## 1. Commands, exit codes and denominators

| # | Command (cwd = D_FIX clone) | Exit | Denominator | Log |
|---:|---|---:|---|---|
| 1 | `node --test --test-reporter=tap --test-name-pattern='^FORMAL FIX C1-REPORT-(IS-DIR\|PARENT-FILE)$' tests/gate-formal.test.ts` | 0 | 2 tests, 2 pass, 0 fail | `raw/q1/named-tests.log` |
| 2 | `node --test tests/gate-formal.test.ts` | 0 | 25 tests, 25 pass, 0 fail | `raw/q1/formal-suite.log` |
| 3 | `node --test tests/gate.test.ts tests/gate-environment.test.ts tests/doctor-gate.test.ts tests/run-log.test.ts` | **1 (first attempt)** | 34 tests, 4 pass, 30 fail | `raw/q1/targeted-suite.log` |
| 3r | same command after creating the harness `TMPDIR` directory | 0 | 35 tests, 35 pass, 0 fail | `raw/q1/targeted-suite.rerun.log` |
| 4 | `npm run typecheck` | 0 | `tsc --noEmit` clean | `raw/q1/typecheck.log` |
| 5 | `npm run build` | 0 | tsc + build-info succeeded | `raw/q1/build.log` |
| 6 | `npm test` | 0 | 1154 tests, 1154 pass, 0 fail | `raw/q1/npm-test.log` |
| 7 | `npm run docs:check` | 0 | docs snapshot/version check passed | `raw/q1/docs-check.log` |
| 8 | `npm run check` (typecheck + full suite) | 0 | 1154 tests, 1154 pass, 0 fail | `raw/q1/npm-run-check.log` |
| 9 | `git diff --check` | 0 | no whitespace error | `raw/q1/diff-check.log` |
| 10 | `git diff --cached --check` | 0 | no whitespace error | `raw/q1/diff-cached-check.log` |
| 11 | `git diff --check 6c863dd…6d7cc6d` (A_FIX..D_FIX) | 0 | no whitespace error | `raw/q1/diff-range-AFIX-DFIX.log` |
| 12 | V's `probe-legacy.mjs`, four path constants replaced (`OUT`,`BASE`,`A=D`,`D=D_FIX`), fixture outside both checkouts | 0 | 7 cases, 7 pass, 0 fail; injected `formal:null` detected | `raw/q1/legacy-comparator.log`, `raw/legacy-records.json` |

### First failure and rerun (preserved, not hidden)

The first targeted run failed before any test logic: the harness passed `TMPDIR=<tmp>/q1/tmpdir` but did not create that directory, so `mkdtempSync` in `tests/doctor-gate.test.ts` raised:

```text
Error: ENOENT: no such file or directory, mkdtemp '<tmp>/q1/tmpdir/flow-d7-home-XXXXXX'
ℹ tests 34  ℹ pass 4  ℹ fail 30
```

The identical command was rerun after `mkdir -p <tmp>/q1/tmpdir` and passed 35/35. This is a harness setup error, not a product failure; both the failed original and the rerun are kept. No test file was changed.

### Red-before-green pair (same selector, real CLI)

```text
red   D source + D_FIX's tests/gate-formal.test.ts
$ node --test --test-reporter=tap --test-name-pattern='^FORMAL FIX C1-REPORT-(IS-DIR|PARENT-FILE)$' tests/gate-formal.test.ts
exit 1; # tests 2  # pass 0  # fail 2
      both inner CLIs exit 2, but sentinel and trace exist (raw/q1/red-D-with-fix-tests.log)

green D_FIX source + the same test file
$ same command
exit 0; 2 tests, 2 pass, 0 fail (raw/q1/named-tests.log)
```

The builder's red/green counts (`raw/red.log` 0/2, `raw/green.log` 2/2) match this independent pair. The D checkout was restored to its committed test file afterwards; only the untracked `node_modules` symlink remained.

## 2. Path-scope checks

From `raw/q1/path-scope.json`, using the FIX task package's `allowed_paths`/`forbidden_paths`:

| Range | Count | Result |
|---|---:|---|
| `A_FIX..D_FIX` (`6c863dd..6d7cc6d`) | 27 | 27 inside `allowed_paths`, 0 in `forbidden_paths`; `tests/fixtures/gate-formal/**` unused |
| `D_FIX..R_FIX` (`6d7cc6d..277fc61`, fix repo) | 1 | only `docs/engineering/tasks/交付-PF-GATE-01B-FIX.md`, which is in `allowed_paths` |
| `D..A_FIX` (`4ddff18..6c863dd`) | 2 | only the FIX task package and task book (setup) |
| `D_FIX..343d7ce` (this audit setup) | 2 | only the AUD task package and task book |

The 27 delivered paths match the `## 变更文件` list in the R_FIX receipt exactly (count 27, receipt lists 27 excluding itself; R_FIX then adds the receipt alone).

## 3. Object bindings

- `D_FIX` tree `docs/DESIGN.md` = `76386ab33244c414fcba29af90d3766baeb488be`; D tree = `784dba86bf5df51b9a3a2f9ee4609c4ccfbc493c`.
- All 12 evidence blobs declared in the R_FIX `## 交付事实` JSON recompute to the declared values (`git rev-parse 6d7cc6d:<path>`); 0 mismatches.
- R_FIX receipt blob = `17e47260d0d69aaa559f460ffe0d305b285a3a81`; its `verified_against` is `6d7cc6d…`; `D_FIX..R_FIX` is the receipt only.
- R_FIX stage check-return on `--base=6c863dd…` reproduces exit 1 with only the expected open items: CR-15 ×3 (`REPORT-PATH-PREFLIGHT`, `NO-SIDE-EFFECT`, `LEGACY-REGRESSION` still `pending_review`) and CR-17 ×2 (provenance manifest missing; dispatch-ledger attempt missing from that manifest). No form, path, FACT or CR-12 error.

## 4. Verdict

**Met.** Every required command was rerun on a clean `D_FIX` checkout; all product checks pass with the builder's denominators (2/2, 25/25, 35/35, 1154/1154, build/docs/typecheck 0, both diff checks 0, 7/7 legacy). The one first failure is the harness `TMPDIR` setup, preserved and rerun; the red-before-green pair is real.

## 5. Limits

- `npm test` / `npm run check` were each run once successfully after the harness fix; the earlier failed attempt was on the targeted suite only. No second full-suite rerun was needed for the conclusion.
- `node_modules` is a symlink to the shared dependency directory; this is test tooling, not checkout content. The checkout stayed at `6d7cc6d` with no tracked diff.
- The legacy comparator's fixture and output paths were moved outside both checkouts; the comparison logic and mask rule were not changed. The task book's default fixture-inside-checkout placement is known to produce path-prefix false differences (builder preserved that failure original; this audit did not repeat it).
