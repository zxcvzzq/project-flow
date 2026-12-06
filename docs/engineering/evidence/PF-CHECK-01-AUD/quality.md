# PF-CHECK-01 independent audit — quality (C6)

Independent run from the clean D checkout (`907f9ec`), macOS arm64 / Node `v24.14.1` /
npm `11.11.0`. Commands were run serially; no test file, product file or fixture was
modified. Raw stdout/stderr/exit: `raw/c6-*.log`.

## Commands and measured results

| # | Command | Exit | Measured |
|---|---|---|---|
| 1 | `node --test tests/check-contract.test.ts tests/check-provenance.test.ts tests/receipt.test.ts tests/check-return.test.ts` | 0 | `tests 73 / pass 73 / fail 0 / cancelled 0 / skipped 0 / todo 0`, `duration_ms 24655.806` |
| 2 | `node --test tests/task-package-core.test.ts tests/task-package.test.ts tests/dispatch.test.ts tests/run.test.ts` | 0 | `tests 84 / pass 84 / fail 0 / cancelled 0 / skipped 0 / todo 0`, `duration_ms 17570.540` |
| 3 | `npm run typecheck` | 0 | `tsc --noEmit`; no diagnostics |
| 4 | `npm test` | 0 | `tests 1098 / pass 1098 / fail 0 / cancelled 0 / skipped 0 / todo 0`, `duration_ms 181689.666` |
| 5 | `npm run docs:check` | 0 | `文档校验通过（启动包 v4.6，工具 0.1.0）。` |
| 6 | `npm run check` | 0 | typecheck + full suite; `tests 1098 / pass 1098 / fail 0`, `duration_ms 177890.133` |
| 7 | `git diff --check` | 0 | no output |
| 8 | `git diff --check 5c7d312 907f9ec` | 0 | no output |
| 9 | `git -c core.quotepath=false diff --name-status --no-renames S D` | 0 | exactly 16 paths (below) |
| 10 | `git status --porcelain=v1 --untracked-files=all` | 0 | 0 lines |

No command failed on its first audit run, so there was no retry. The audit did not reuse
the builder’s `quality.md` numbers; the counts above are separate runs.

## Path comparison

`raw/c6-changed-paths.txt` lists 16 paths:

```
M docs/DESIGN.md
A docs/engineering/evidence/PF-CHECK-01/fixtures/bad-mode-probe.sh
A docs/engineering/evidence/PF-CHECK-01/fixtures/cal-correct.json
A docs/engineering/evidence/PF-CHECK-01/fixtures/cal-mixed.json
A docs/engineering/evidence/PF-CHECK-01/matrix.md
A docs/engineering/evidence/PF-CHECK-01/observations.json
A docs/engineering/evidence/PF-CHECK-01/quality.md
M src/commands/check-return.ts
M src/core/brief.ts
A src/core/check-contract.ts
A src/core/check-provenance.ts
M src/core/receipt.ts
M src/core/task-package.ts
A tests/check-contract.test.ts
A tests/check-provenance.test.ts
A tests/receipt.test.ts
```

Every path is inside the PF-CHECK-01 task package `allowed_paths`; none is inside its
`forbidden_paths` (`src/cli.ts`, `src/core/rules.ts`, `src/core/agent-runs.ts`,
`src/commands/managed-job.ts`, plans/review/ledger/history evidence, `docs/kit`, KIE are
absent). The builder receipt’s `facts.changedCount=16` matches. The receipt path is excluded
from the S..D count, which is the expected FACT-03/FACT-04 receipt exclusion.

The builder `quality.md` says “16 paths”; the measured list is 16 and the mapping matches.
The R `## 变更文件` additionally lists the receipt itself (17 backticked lines); that is the
receipt carrier and is excluded by `readActualChangedPaths`.

## DESIGN alignment

D updates `docs/DESIGN.md`:

- `#### 6.2.1 Optional check_contract (PF-CHECK-01)` (line 885): schema, strict parser,
  early exit 2, deterministic brief, `facts.head` binding, no mandatory seal.
- `#### 6.3.1 Formal ## 检查结果 and ## 交付事实` (line 940): strict sections,
  state/outcome, two-phase close-out, out-of-repo provenance root, legacy leniency.
- `## 7 check-return rule list` (line 1079): CR-14/15/16/17 rows; the formal status block
  (line 1105) describes per-check `checkCoverage`.
- `## 16 Change log` (line 1342), v0.44 entry (line 1390): same behavior summary.

The document text is consistent with the observed CLI behavior except for the per-item
verdict problem recorded as F-02: DESIGN line 1105 says “the aggregate count never replaces
a per-check verdict”, but a CR-16 reject/mismatch can leave the per-check row at
`independent/pass` with a reason code. This is an implementation/document mismatch, not a
test failure.

## Scope and red lines

- The audit did not modify `src/**`, `tests/**`, `docs/DESIGN.md`, the builder task package,
  the builder receipt, plans, review records or the real provenance root.
- The temp clones and temp Git repos live under `/tmp`; the audit evidence below is
  `docs/engineering/evidence/PF-CHECK-01-AUD/**` plus the audit receipt. No `git push`,
  `gate`, production or KIE action was run.
- `docs/engineering/evidence/PF-CHECK-01/**` was read only; its files are unchanged in the
  audit worktree.

## Residual

- The full suite is macOS-only; Windows/Linux were not run.
- The real `check-return` against the builder stage receipt cannot pass until a closed
  provenance manifest and independent review records exist; see `receipt-chain.md` and
  the audit receipt `## 未验证`.
