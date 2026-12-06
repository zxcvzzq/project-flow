# PF-GATE-01B-FIX · F-02 archive-chain correction and legacy regression

- Task: `PF-GATE-01B-FIX`, criterion `F-02` (document correction + original C5 regression).
- Fixed objects: `A_FIX=6c863dd5791a71621b3365f28ead7b32b29428e9` (setup, direct child of `D`), `D=4ddff18fb9eda8c7a0c45442a59d9815c789f610` (defective implementation), `V=3cd20f2b3c5b00de079561a295ff9e0a54dda992` (independent audit).
- The FIX commit `D_FIX` is the commit whose tree contains this file; the stage receipt pins its full SHA.
- Environment: macOS 27.2.1 arm64, Node v24.14.1, npm 11.11.0, Git 2.34.0, uid 501, UTC 2026-12-06T05:31:05Z.

## 1. DESIGN §6.7.1 hash-chain correction

Original defect and corrected sentence, both located by line in the current FIX tree:

| Item | Value |
|---|---|
| Section §5.9.1 (correct rule) | `docs/DESIGN.md:419` heading; rule at `docs/DESIGN.md:429`: `prevHash` is `null` for the first row and the previous `entryHash` afterwards. |
| Section §6.7.1 (corrected) | `docs/DESIGN.md:1073` heading; corrected sentence at `docs/DESIGN.md:1083`. |
| Old sentence (D) | "The first row's `entryHash` therefore commits every later link transitively." |
| New sentence (FIX) | "Each later row's `entryHash` commits the previous row; the last row transitively commits the whole chain." |
| D DESIGN blob | `784dba86bf5df51b9a3a2f9ee4609c4ccfbc493c` (`git rev-parse D:docs/DESIGN.md`) |
| FIX DESIGN blob | `76386ab33244c414fcba29af90d3766baeb488be` (`git hash-object docs/DESIGN.md`) |

Exact word diff against `D` (only the defective sentence changes):

```text
$ git diff --word-diff=plain 4ddff18fb9eda8c7a0c45442a59d9815c789f610 -- docs/DESIGN.md
index 784dba8..76386ab 100644
@@ -1080,7 +1080,7 @@ Default `docs/engineering/evidence/gate-latest.json`:
- ... [-The first-]{+Each later+} row's `entryHash`[-therefore-] commits [-every later link transitively.-]{+the previous row; the last row transitively commits the whole chain.+}
```

`grep -nE 'previous \`entryHash\`|[Ee]ach later row|first row.*every later link' docs/DESIGN.md` returns §5.9.1 line 429 and the new §6.7.1 line 1083; the old phrase "first row ... every later link" no longer occurs.

## 2. Two-row index witness (later row commits earlier row)

Original location: independent audit `V`, `docs/engineering/evidence/PF-GATE-01B-AUD/archive.md` section "Chain direction and membership", backed by `docs/engineering/evidence/PF-GATE-01B-AUD/raw/formal-probe.json` record `C3-CHAIN-TWO-RUNS`.

```text
record C3-CHAIN-TWO-RUNS note:
firstExit=0 secondExit=0 rows=2
prevHash2=6bda133f8f73a0874bb1ce9bebd5d3edbd3f843b9e9f4f390eaad33dcd2e471a
entryHash1=6bda133f8f73a0874bb1ce9bebd5d3edbd3f843b9e9f4f390eaad33dcd2e471a
```

- Row 1 `entryHash` = `6bda133f8f73a0874bb1ce9bebd5d3edbd3f843b9e9f4f390eaad33dcd2e471a`.
- Row 2 `prevHash` = the same `6bda133f8f73a0874bb1ce9bebd5d3edbd3f843b9e9f4f390eaad33dcd2e471a`.
- Row 2 own `entryHash` = `2c7ee3ca806f3262bc3432580e412899ce5eeba18e4146b8bc457ab87dbb8f37` (from the same record's `actual.stdout`), so the second row commits the first. The last row therefore transitively commits the whole chain; the first row commits no later row.
- This matches §5.9.1 line 429 and contradicts the old §6.7.1 sentence, confirming the direction was reversed in D. `archive.md` reports both members verify at exit 0 (`C3-CHAIN-BOTH-VERIFY`).

## 3. Legacy no-formal replay (original C5)

Comparator: V's read-only `fixtures/probe-legacy.mjs` at `V`, with only the four path constants replaced (`OUT`, `BASE`, `A`, `D`) exactly as the task book prescribes; comparison logic, fixtures and masking are unchanged. Baseline `A` is D's exported `src` + `package.json`; candidate `D` is the current FIX checkout.

Seven cases: `normal-human`, `normal-json`, `dry-run-json`, `step-fail-json`, `pre-fail-json`, `before-drift-json`, `bad-config-json`.

```text
$ node <temp>/legacy.mjs
exit 0
{"summary":{"cases":7,"pass":7,"fail":0,
 "comparator":{"field":"formal","equalBefore":true,"equalAfter":false,"verdict":"detected"}}}
```

- All seven cases match; `failures=[]`. Mask rule reported by the comparator: "checkout prefix, \"runId\", \"ranAt\", \"ts\", \"durationMs\" only". Exit codes, stdout/stderr, report bytes, run-log bytes, environment sentinel and step trace are compared verbatim after that mask.
- Artifacts: `raw/legacy-records.json` (full per-case records), `raw/legacy-bytes.log`, `raw/legacy-bytes.exit`.

Environment note (failed attempt preserved): placing the fixture under the candidate checkout (the task book's default `PF_TMP` inside `.scratch`) makes only one side's fixture prefix get masked, so the comparator reports 7/7 `failedFields=["stdout","report","runLog"]` even though every exit/sentinel/trace row is equal. Artifacts: `raw/legacy-bytes.taskbook-env.log`, `raw/legacy-bytes.taskbook-env.exit`. Re-running with the fixture and baseline outside the checkout gives the 7/7 pass above; no implementation difference is involved.

## 4. Quality commands actually run

| Command | Exit | Result | Original |
|---|---:|---|---|
| `node --test --test-reporter=tap --test-name-pattern='^FORMAL FIX C1-REPORT-(IS-DIR\|PARENT-FILE)$' tests/gate-formal.test.ts` (red, D implementation) | 1 | 0 pass / 2 fail; both inner CLI exit 2, but sentinel + `first\nsecond\n` trace exist | `raw/red.log`, `raw/red.exit` |
| same command (green, FIX) | 0 | 2 pass / 0 fail; both controls exit 0 and both negatives exit 2 with zero side effects | `raw/green.log`, `raw/green.exit` |
| `node --test tests/gate-formal.test.ts` | 0 | 25 / 25 pass | `raw/formal.log`, `raw/formal.exit` |
| `node --test tests/gate.test.ts tests/gate-environment.test.ts tests/doctor-gate.test.ts tests/run-log.test.ts` (external `TMPDIR`) | 0 | 35 / 35 pass | `raw/legacy-targeted.log`, `raw/legacy-targeted.exit` |
| same targeted suite (task-book `TMPDIR` inside `.scratch`) | 1 | 34 / 35 pass; `P0H-3 non-git` finds the parent checkout HEAD because the fixture is inside this repository | `raw/legacy-targeted.taskbook-env.log`, `raw/legacy-targeted.taskbook-env.exit` |
| `npm run build` | 0 | build succeeded | `raw/build.log`, `raw/build.exit` |
| `npm run docs:check` | 0 | docs snapshot/version check passed | `raw/docs-check.log`, `raw/docs-check.exit` |
| `npm run check` | 0 | 1154 / 1154 pass (typecheck + full suite) | `raw/full-check.log`, `raw/full-check.exit` |

The earlier historical counts (23/23 formal targeted, 35/35 legacy targeted, 1152/1152 full suite) belong to D. The FIX numbers above come from this run; the formal suite grew by the two new tests (23 → 25) and the full suite grew by the same two (1152 → 1154).

## 5. Delivery scope

Expected FIX delivery files (implementation + tests + DESIGN + evidence + optional experience proposal):

- `src/commands/gate.ts`
- `tests/gate-formal.test.ts`
- `docs/DESIGN.md`
- `docs/engineering/evidence/PF-GATE-01B-FIX/observations.json`
- `docs/engineering/evidence/PF-GATE-01B-FIX/regression.md`
- `docs/engineering/evidence/PF-GATE-01B-FIX/raw/**`
- `docs/engineering/experience/GEN-PF-GATE-01B-FIX.md` (only if a generic lesson is proposed)

Actual staged scope for `D_FIX` (recorded after staging, before commit):

```text
M	docs/DESIGN.md
A	docs/engineering/evidence/PF-GATE-01B-FIX/observations.json
A	docs/engineering/evidence/PF-GATE-01B-FIX/raw/build.exit
A	docs/engineering/evidence/PF-GATE-01B-FIX/raw/build.log
A	docs/engineering/evidence/PF-GATE-01B-FIX/raw/docs-check.exit
A	docs/engineering/evidence/PF-GATE-01B-FIX/raw/docs-check.log
A	docs/engineering/evidence/PF-GATE-01B-FIX/raw/formal.exit
A	docs/engineering/evidence/PF-GATE-01B-FIX/raw/formal.log
A	docs/engineering/evidence/PF-GATE-01B-FIX/raw/full-check.exit
A	docs/engineering/evidence/PF-GATE-01B-FIX/raw/full-check.log
A	docs/engineering/evidence/PF-GATE-01B-FIX/raw/green.exit
A	docs/engineering/evidence/PF-GATE-01B-FIX/raw/green.log
A	docs/engineering/evidence/PF-GATE-01B-FIX/raw/legacy-bytes.exit
A	docs/engineering/evidence/PF-GATE-01B-FIX/raw/legacy-bytes.log
A	docs/engineering/evidence/PF-GATE-01B-FIX/raw/legacy-bytes.taskbook-env.exit
A	docs/engineering/evidence/PF-GATE-01B-FIX/raw/legacy-bytes.taskbook-env.log
A	docs/engineering/evidence/PF-GATE-01B-FIX/raw/legacy-records.json
A	docs/engineering/evidence/PF-GATE-01B-FIX/raw/legacy-targeted.exit
A	docs/engineering/evidence/PF-GATE-01B-FIX/raw/legacy-targeted.log
A	docs/engineering/evidence/PF-GATE-01B-FIX/raw/legacy-targeted.taskbook-env.exit
A	docs/engineering/evidence/PF-GATE-01B-FIX/raw/legacy-targeted.taskbook-env.log
A	docs/engineering/evidence/PF-GATE-01B-FIX/raw/red.exit
A	docs/engineering/evidence/PF-GATE-01B-FIX/raw/red.log
A	docs/engineering/evidence/PF-GATE-01B-FIX/regression.md
A	docs/engineering/experience/GEN-PF-GATE-01B-FIX.md
M	src/commands/gate.ts
M	tests/gate-formal.test.ts
```

`raw/*.log` hold the captured stdout/stderr with only trailing spaces stripped so the repository `git diff --check` stays green; no non-whitespace byte changed, and `raw/*.exit` plus the JSON records are untouched.

The stage receipt `R_FIX` contains only `docs/engineering/tasks/交付-PF-GATE-01B-FIX.md`.

No file outside `allowed_paths` is changed. `tests/fixtures/gate-formal/` gains no new file: the two tests extend the existing `makeFixture` helper with an `extraFiles` option and use the existing fixture directory.
