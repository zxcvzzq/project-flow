# PF-GATE-01B-AUD · C6 provenance, source and audit contract

Binding: A=`f64d604f199c19391e5c41e3f59bc24aa446bccd`, D=`4ddff18fb9eda8c7a0c45442a59d9815c789f610`, R=`ca68843da1cb6bbae20fd74d8b16f25fc2609736`, U=`151193a7ed5745aaeabb54d66f7e62a428e4f520`. Raw: `raw/provenance.json`, `raw/c6-stage-checkreturn-R.json`, `raw/c6-stage-checkreturn-R-with-node_modules.json`.

## Object chain

| Check | Observed | Result |
|---|---|---|
| D parent | `f64d604f…` | `D^=A` |
| R parent | `4ddff18f…` | `R^=D` |
| U parent | `4ddff18f…` | `U^=D` |
| D..R | `A docs/engineering/tasks/交付-PF-GATE-01B.md` | only the receipt |
| D..U | `A PF-GATE-01B-AUD.task.json`, `A 任务书-PF-GATE-01B-AUD.md` | only the audit setup |
| A..D | 22 paths | matches `facts.changedCount=22`; all in builder `allowed_paths` |

R receipt blob = `557290cacc1fc780f0e33adc53a0fe178315450b`. Front matter: `doc_type: delivery_receipt`, `status: READY_FOR_REVIEW`, `owner: builder-dsh`, `last_verified: 2026-12-06`, `verified_against: 4ddff18…`; `facts.base=A`, `facts.head=D`. The six `检查结果` rows all use `objectVersion=4ddff18…` and are `pending_review/unverified` (CR-15).

## R-declared evidence blobs (recomputed from D)

Every path was read with `git cat-file blob D:<path>`; the Git blob ID and the raw-byte SHA-256 were computed independently and compared with R's `facts.evidence`:

| Path | Declared blob | Actual blob | Raw SHA-256 |
|---|---|---|---|
| `docs/engineering/evidence/PF-GATE-01B/observations.json` | `8034182c9efceb3b1a46ed800db4f3b399ee2ad6` | same | `baade68995a022e4f4a6c1be02c69f50738c47bcb3c1fba24dc51b746c64d200` |
| `docs/engineering/evidence/PF-GATE-01B/boundary.md` | `add4e26f28f85488c75fa1132e30d7a4b8a24bb5` | same | `c9e29a26c9e35023f2c80aea69dba45c0c6a2d05bc950c6a0abe8c358c5b38c3` |
| `docs/engineering/evidence/PF-GATE-01B/regression.md` | `1876ba45809d6db1774ec4e926c33f41cc760ec6` | same | `d1a6adc28d793ca593b35b3a517d8ed4d4e87d4a1c63762cb28b7e745e510821` |
| `docs/engineering/evidence/PF-GATE-01B/mapping.md` | `55eda140a45b1e2b93bade67226185b223674099` | same | `94ba760c39e7ba1b26cf48b3aa6c36b176392e049e07a82bc9ee3cd192de83bd` |
| `docs/engineering/evidence/PF-GATE-01B/red-before-green.txt` | `0c8fb28b0db634ad901f6ac655d1b4e6ea15f4d1` | same | `b5746c5f36c464a94064caffedeb142c3037e899eff41a511704d823b08f97e0` |
| `docs/engineering/evidence/PF-GATE-01B/regression-baseline-compare.txt` | `984e7ab9a50fa7aa7ccd21bc6a29e82f16ac4b58` | same | `0cffa2d8b99094cdb124d24ab727e3fec0a33a38ec79a92989249a70c1489601` |
| `docs/engineering/evidence/PF-GATE-01B/boundary-probe.txt` | `11dc9e70976d508734931167674356abd19ece70` | same | `44721ddb83363352f8a1093bf7e633e4b6aa2784890cb9dfccf00b83532d36ce` |
| `docs/DESIGN.md` | `784dba86bf5df51b9a3a2f9ee4609c4ccfbc493c` | same | `b022c857ae3482c28650131ae41d9a1e615c084f7c1b2cb9c0b55c8f07fe1392` |

`declaredCount=8`, `declaredAllMatch=true`, `designBlobMatches=true`. The complete D evidence tree has 16 files (`raw/provenance.json.dEvidenceTree`), including `produce-observations.mjs`, `regression-probe.sh`, all `samples/*` and `samples/README.md`; the eight declared above are the ones R cites, not the whole tree. Samples/index/mapping raw SHA-256 values are in `raw/provenance.json.samples`; e.g. `samples/success-fixture/credential.json` blob `fc78bed1…` SHA-256 `75b97eb9…`, `samples/success-fixture/index.jsonl` blob `77c08dbb…` SHA-256 `ff29ea07…`.

## Stage replay: check-return on R

Clean R clone (`/tmp/pf-audit/cloneR`, `HEAD=ca68843…`, no `.git`-less export, no node_modules in the worktree) with `--base=A`:

```text
node src/cli.ts check-return --repo=. \
  --task=docs/engineering/tasks/PF-GATE-01B.task.json \
  --receipt=docs/engineering/tasks/交付-PF-GATE-01B.md \
  --base=f64d604f... --json
exit 1
summary.errors=7  summary.warnings=1
```

Findings reproduced: 6 × `CR-15` (`APPROVAL-BINDING`, `CASE-EXECUTION`, `ARCHIVE-VERIFY`, `BUILDER-BOUNDARY`, `TRUST-LIMIT`, `LEGACY-REGRESSION` are `pending_review/unverified`) + `CR-17` (independent provenance manifest unavailable) + `CR-12` warning. This matches R's own "exit 1 / 7 errors / 1 warning" statement.

A first attempt with a `node_modules` symlink in the worktree produced 9 errors because CR-12 counted the untracked symlink (`raw/c6-stage-checkreturn-R-with-node_modules.json`); the symlink is a harness adapter, not a tracked change. The clean run above is the comparable one, and the artifact is preserved rather than deleted.

## Actual execution source

| Item | Builder | Auditor |
|---|---|---|
| DSH session | `session-a9bf677b-8c0a-4255-a479-8c68da6b0a4c` | `session-0cd4e3ba-75f9-46b6-ae45-d3d3c561f5cb` |
| cwd | `/Applications/My_everything/dsh/project-flow-gate01b` | `/Applications/My_everything/dsh/project-flow-gate01b-aud` |
| permission preset / sandbox | `workspace-write` / `workspace-write` | `workspace-write` / `workspace-write` |
| actual model | `deepseek-flash` | `deepseek-flash` |
| session created | `2026-12-06T04:03:30.527Z` | `2026-12-06T04:43:47.866Z` |
| session end | `2026-12-06T04:28:18.752Z` (`turn/end completed`) | still running at capture |
| steps / turns | 125 steps | 80 steps at capture |
| `flow runs --task=PF-GATE-01B --json` | `total=0` (no ledger attempt) | — |
| `flow runs --task=PF-GATE-01B-AUD --json` | — | `total=0` |

The builder session is a distinct native DSH session from the auditor session; it is not the same session, not a child of the auditor, and ends at 04:28:18Z, 12 s after the D commit at 04:28:06Z and 9 s after R at 04:28:09Z (local +08:00 display 12:28). `agent-runs.jsonl` has no row for either task; the native session files are the execution record, and no ledger line was fabricated.

### Independence/conflict note (must be human-confirmed)

- The auditor session's DSH root name is `lead`, while the task owner is `independent-auditor` and the reviewer is `lead`. The session IDs and cwds differ from the builder, and this session started 52 s after the audit setup commit. If the harness name reflects the same human/seat that signed the audit setup, this would be a self-review conflict; the auditor cannot prove otherwise from the session name alone. Recorded for lead/human confirmation rather than silently upgraded.
- Both sessions ran the same model (`deepseek-flash`). Plan 57 allows the same model in provably independent, non-nested sessions for ordinary policy, but the audit is not blind (it reads the builder receipt/evidence). The lead must decide whether this satisfies the L3 independence bar.

## Audit read-only and write set

- `git diff D -- src tests` is empty; `git diff D -- docs/DESIGN.md` is empty (`raw/provenance.json.readOnly`). The implementation, tests, DESIGN and builder evidence are unchanged by this audit.
- `git status --porcelain -uall` in the audit clone lists only newly created `docs/engineering/evidence/PF-GATE-01B-AUD/**` files; no tracked file is modified. The receipt and evidence are the only intended additions.
- No `flow gate`, `git commit`, `git push`, production/KIE access, or gate.json change was performed. The audit never wrote to the builder repository or the two real custody directories.

## V and close-out status (not performed by the auditor)

The task book reserves V (the audit delivery commit) and the final mechanical check for the lead/delivery layer. At the time of this receipt:

- V does not exist yet; this audit commit/`verified_against` binding is pending the delivery layer.
- The auditor's **pre-commit** `check-return --base=U` self-check on the working tree exits 0 with `summary.errors=0, warnings=1` (the warning is CR-12 on the receipt path itself; `raw/c6-self-checkreturn-final.json`). The final `check-return` on V after the delivery commit has not been run, so the V-bound mechanical pass is **unverified**, not claimed.
- The builder package is still at R=`ca68843` with `status: READY_FOR_REVIEW`; its stage `check-return` exits 1 with 6 pending CR-15 and 1 CR-17. Lead's final builder close-out (root/custody installation, receipt update after R, final `check-return --base=A`) is not done and is separately recorded.

## Verdict

C6 deliverables are **Met up to the auditor boundary**: object/parent bindings, R receipt blob, all R-declared D blobs and SHA-256 values, the D evidence tree, the stage 7-error/1-warning replay, native session source, and the audit's read-only/write-set proof are all independently reproduced. The final V commit, lead's check-return on V, independent custodian confirmation, and the builder's final close-out remain **unverified and owned by lead**.
