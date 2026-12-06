# PF-GATE-01B-AUD · C3 ARCHIVE-VERIFY independent reconstruction

Binding: D=`4ddff18fb9eda8c7a0c45442a59d9815c789f610`. Raw originals: `raw/formal-probe.json` records `C3-*` (full stdout/stderr, fixture paths, before/after snapshots), `raw/design-lines.txt`, `raw/formal-probe.log`.

All fixtures are synthetic Git repositories under `$TMPDIR`; approvals/archives are outside those repositories. The CLI is the real D entry (`node <D>/src/cli.ts gate ...`); no builder observation was reused.

## Successful issuance and independent byte recomputation

`C3-SIGN-SUCCESS` / `C3-ARCHIVE-BYTES` (runId `605792d6`):

| Artifact | Independent SHA-256 | Bound in credential/index | Match |
|---|---|---|---|
| `approval.json` (archived raw bytes) | `6c35d7eb5607ad3421432c061cf4b50514485b2ceb166de03275f52529d57b24` | credential `approvalSha256` | yes |
| `report.json` (archived raw bytes) | `1f34715e152b395631847408f41678b6432eb6dd3f93fd424e0312ffe5aa2aba` | credential `reportSha256` | yes |
| `credential.json` (raw bytes) | `9f1c447991bd0f03a0d6e7ffdf0ceaa494c8e5365803993086d6a1b8adddc45f` | index `credentialSha256` | yes |
| `gate.json` (raw config bytes) | `a22baa2c969b9ba458ed52952d7de9b2f01e79b0f807f0dfa8835f19c73bd80e` | credential `configHash` | yes |
| index payload (compact fixed-order JSON) | `4cce06502e56f57b74c75b04fc5b8554441db144e9815cc275a9705d532ae156` | index `entryHash` | yes |

Archive tree: `<archive>/605792d6/{approval.json,report.json,credential.json}` plus `<archive>/index.jsonl`, matching DESIGN §6.7.1 (`raw/design-lines.txt:1073-1084`). Credential fields include `head=7786db8c...`, `worktreeHash=e3b0c442...` (SHA-256 of the empty porcelain), `worktreeDirty=false`, `environmentId=aud-env-1`, all three case rows `passed@0`, and `objects=[]`. The approval copy is byte-identical to the fixture approval; the archived report is the exact serialized GateReport later bound by `reportSha256`.

## Chain direction and membership

Two successful runs produced two rows. Row 2 `prevHash` equals row 1 `entryHash` (`6bda133f8f73a0874bb1ce9bebd5d3edbd3f843b9e9f4f390eaad33dcd2e471a`); row 2's own `entryHash` is different. Recomputing `entryHash` from the fixed-order payload for each row reproduced both rows. Therefore **later rows commit earlier rows; the last row transitively commits the whole chain**. `C3-CHAIN-BOTH-VERIFY` verified both members at exit 0.

### Finding F-02 (P2) · DESIGN §6.7.1 states the chain direction backwards

- Location: `docs/DESIGN.md:1083` (D blob `784dba86bf5df51b9a3a2f9ee4609c4ccfbc493c`): "The first row's `entryHash` therefore commits every later link transitively."
- Fact: the code and the two-row fixture show the opposite: `prevHash` points to the previous `entryHash`; the last row's `entryHash` transitively commits earlier rows. The first row's hash commits no later row. §5.9.1 (`docs/DESIGN.md:429`) states the correct `prevHash` direction.
- Impact: a reader could implement/verify the chain in the wrong direction and miss a truncated tail; the audit task explicitly asked to check this wording.
- Recommendation: replace with "each later row's `entryHash` commits the previous row; the last row transitively commits the whole chain."

## Verify is read-only

`C3-VERIFY-PASS` and `C3-VERIFY-REPEAT` both exit 0 (`issues=[]`, `indexLength=1`). Snapshots of the archive tree, report, credential, approval and index before/after each verify are byte-identical (`sideEffects=[]` in `raw/formal-probe.json`). The same before/after rule was applied to every tamper and broken-index case below; all verify runs left the tree unchanged.

## Tamper matrix (each derived from the verified success sample)

| ID | Single change | Exit | Issues observed | Verdict |
|---|---|---|---|---|
| `C3-TAMPERED-REPORT` | change archived `report.json` `steps[0].stdoutTail` | 1 | `reportSha256` (names archived report path) | pass |
| `C3-TAMPERED-CREDENTIAL` | change credential `cases[0].actualExit` to 1 | 1 | `credentialSha256`, `case-0` | pass |
| `C3-TAMPERED-APPROVAL` | change archived `approval.json` `executor` | 1 | `approvalSha256`, `approval-executor` | pass |
| `C3-MISSING-APPROVAL` | remove archived approval | 1 | `approval.json-missing` | pass |
| `C3-MISSING-REPORT` | remove archived report | 1 | `report.json-missing` | pass |
| `C3-INDEX-BROKEN-LINK` | row 2 `prevHash` replaced with `f*64` | 1 | `index` line 2 `prevHash … does not match the previous entryHash` | pass |
| `C3-INDEX-EDITED-FIELD` | row 2 `issuedAt` edited, old `entryHash` kept | 1 | `index` line 2 `entryHash … not the recomputed …` | pass |
| `C3-INDEX-MEMBER-REMOVED` | target row removed, remaining row re-chained | 1 | `index-membership`: runId appears 0 times | pass |
| `C3-INDEX-DUPLICATE` | duplicate member row appended | 1 | `index` line 3 `repeats runId` | pass |

Post-sign drift was also checked on the signing path: `C3-VERIFY-AFTER-HEAD-MOVE` → exit 1 `head`; `C3-VERIFY-AFTER-CONFIG-CHANGE` → exit 1 `configHash`; `C3-VERIFY-AFTER-OBJECT-CHANGE` → exit 1 `object`. These use the same `--verify` entry and name the changed input.

## Object binding

`C3-OBJECT-BIND`: approval `objects=[{path:"guard.txt",sha256:"0d9b439a…"}]`; signing exit 0; archived credential carries exactly the same object row; verify exit 0. After changing `guard.txt`, `C3-VERIFY-AFTER-OBJECT-CHANGE` exits 1 and reports `object` with the new digest.

## Storage failure, replay and concurrency

| ID | Setup | Exit | Result |
|---|---|---|---|
| `C3-CREDENTIAL-EXISTS` | `archive/<runId>/credential.json` pre-created with `do-not-touch`; no index row | 2 | `runId … already has an archive target`; original bytes unchanged; no index row |
| `C3-STORAGE-INDEX-FAIL` | `index.jsonl` chmod 0444 before signing | 2 | `Failed to append the archive index. (EACCES)`; index bytes unchanged; run dir contains only `approval.json`,`report.json`; `credentialExists=false` |
| `C3-STORAGE-ARCHIVE-FAIL` | archive dir chmod 0555 | 2 | `Failed to create the archive run directory. (EACCES)`; no run dir, no credential |
| `C3-CONCURRENT-SAME-RUNID` | two simultaneous signing processes with the same `approval.runId` | `2` and `0` | `winners=1`, `indexRows=1`; the loser reports `already has an archive target`; the single credential verifies 0 |

The interrupted index-failure directory has no `credential.json`, so `--verify` on it would return 1 (no usable signed artifact). This matches DESIGN §5.9.1 lines 428-429.

## Verdict

`ARCHIVE-VERIFY` / C3 behavior is **Met**: exclusive archive creation, approval/report/credential bytes, per-case rows, object rows, full chain and one-member membership are independently recomputed; repeat verify is read-only 0; five tamper classes and four broken-index shapes return 1 with a locator; necessary storage failures return 2 without an acceptable credential; concurrent issuance yields at most one valid credential. The DESIGN §6.7.1 chain-direction sentence is a P2 documentary defect (F-02), not a behavior failure.
