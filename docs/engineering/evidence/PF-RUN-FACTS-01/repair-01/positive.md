# PF-RUN-FACTS-01 修订正例
- Exact audited parent: `786e9df1f6180fdc47d7298064b127ece36cc4d5`.
- The two-worktree / two-task CLI replay with synthetic candidate fallback and existing partial/IO controls ran as part of `raw/run-facts.log`: 11 tests pass, exit 0.
- Legacy standalone terminal closes at `01:20:12.000Z`; the 4000 ms fixture infers, but does not observe, the start at `01:20:08.000Z`. Without duration the end remains unchanged and start/duration are unknown. The matched legacy terminal/start fixture retains its observed start and real endpoints.
- An identical row in the same temporary JSONL ledger is counted once by `flow runs --json`, while another key remains present and original bytes stay untouched.
