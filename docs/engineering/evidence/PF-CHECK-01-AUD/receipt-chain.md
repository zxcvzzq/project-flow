# PF-CHECK-01 independent audit — receipt chain (C5)

## Independent synthetic chain (real CLI, real Git)

Fixture: `fixtures/rebuild-chain.mjs`. One criterion, one critical automated check,
setup `CHAIN_S`, delivery D, then receipt commits. The external `FLOW_HOME` is a temp
directory; the reviewer/auditor strings are explicitly synthetic. The chain repo is a
real Git repository created by the script; the CLI is the D checkout’s `src/cli.ts`.

Commands (the same command in all three phases):
`node src/cli.ts check-return --repo=. --task=docs/engineering/tasks/CHAIN-01.task.json --receipt=docs/engineering/tasks/交付-CHAIN-01.md --base=$CHAIN_S --json`

| Phase | Receipt | External source | Commit after D | Exit | Key result |
|---|---|---|---|---|---|
| 1 PENDING | `pending_review/unverified` | absent | pending receipt | **1** | CR-15 `STATE_PENDING_REVIEW`; CR-17 manifest missing; item `pending_review/unverified` |
| 2 PREMATURE-PASS | `executed/pass` | absent | pass receipt | **1** | CR-16 reviewRef cannot be verified (manifest missing); CR-17 manifest missing |
| 3 GREEN | `executed/pass` | closed manifest + independent review | receipt-only close-out | **0** | `summary.errors=0`, `warnings=1` (CR-12 receipt self-reference only); item `executed/pass/independent`, reasonCodes empty |
| 4 STRAY | unchanged | unchanged | `extra.txt` committed after D | **1** | FACT-03 names `extra.txt`; FACT-04; CR-12 actual change not declared |

Raw: `raw/c5-PENDING.json`, `raw/c5-PASS-WITHOUT-REVIEW.json`, `raw/c5-GREEN.json`,
`raw/c5-STRAY-FILE.json`, `raw/c5-run.log`.

This is the required `1 → 0 → 1` exercise: stage receipt red, independent review + receipt-only
green, non-receipt commit after D red with the file named.

## Real stage receipt R (`90e2a18`)

The real R checkout contains the builder receipt committed after D. The real external
runner ledger has six `PF-CHECK-01` attempts (plus nine other records; total 15,
`invalid=0`).

A temp clone of this repository gets a different `runnerLedgerPaths` slug, so its first
run sees only the in-repo ledger (one PF-OFF row) and reports 10 errors
(`raw/stage-checkreturn.json`: 9 CR-15 + 1 CR-17 manifest missing). To observe the real
ledger without writing into the real clone’s `.git`, the audit copied the real external
`agent-runs.jsonl` and `quota.jsonl` byte-for-byte into the temp clone’s isolated
`FLOW_HOME/<slug>/…` and reran the same command. This is a relocation of the real ledger
bytes, not a fabricated ledger.

Observed at R with the six real rows (`raw/stage-checkreturn-real-ledger.json`):

```
summary.errors = 16
summary.warnings = 1
CR-12 warning 1
CR-15 error 9   (all nine checks pending_review/unverified)
CR-17 error 7   (1 manifest missing + 6 ledger attempts missing from the manifest)
```

`checkCoverage.binding`: taskId `PF-CHECK-01`, planVersion 1, setupSha `5c7d312…`,
objectVersion `907f9ec…`, manifestClosed false. `attemptsConsidered` lists the six rows
with `sourceState=unverified`, reasons `LEDGER_ATTEMPT_MISSING_FROM_MANIFEST`.

### R’s `summary.errors=15` claim

The builder receipt says “15 个 error 恰为 9 个 CR-15 … 与 6 个 CR-17 缺清单/台账未列项”,
`warnings=1`. At the time the builder ran, its own successful DSH attempt
(`57c0d058…`, exit 0, delivered=true) had not yet been appended — the runner writes the
attempt after the process exits. Before that row, the ledger has five PF-CHECK-01 attempts;
the manifest-missing CR-17 plus five ledger-only CR-17 = 6, so the total is 15 / 1.
After the runner appends the successful row, the same command yields 16 / 1. The receipt’s
`## 未验证` correctly says the manifest is missing but does not state the measurement
cutoff; this is a reproducibility defect of the count, not of the two-stage design. It is
recorded as P2 in the receipt `## Findings` (F-03).

## H (`4048571`) relative to R

`git diff --name-status R H` is one path: `docs/engineering/tasks/任务书-PF-CHECK-01.md`,
two lines, changing `owner: builder-agy-hydrogen` → `owner: builder-dsh` and the receipt-owner
sentence. H is **not** a receipt-only commit.

Impact on FACT-03: if the builder package’s final `check-return` is run at H (or at the
audit setup `8c40896`), the committed paths after D include the task book and audit package;
the command reports FACT-03 (3 committed paths changed after D) and FACT-04 (19 changed
paths vs `changedCount=16`), and the formal layer returns `FACTS_INVALID`. This matches the
task book’s rule that H and the audit branch must not merge into the builder close-out chain.
The lead must build the final receipt-only child of R, not H/HEAD of this audit branch.

## Conclusion

C5 is met: the real CLI implements the pending → receipt-only green → post-D stray red
sequence, and the real stage receipt is red at R. The only count issue is the 15/16 timing
documented above; it does not make the stage receipt green.
