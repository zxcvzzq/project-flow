# PF-GATE-01B-AUD · C4 BUILDER-BOUNDARY / TRUST-LIMIT

Binding: D=`4ddff18fb9eda8c7a0c45442a59d9815c789f610`. Raw originals: `raw/boundary-probe.json`, `raw/boundary-probe.txt` (auditor probe), `raw/same-uid-rewrite.json`, `raw/design-lines.txt`; builder originals are `docs/engineering/evidence/PF-GATE-01B/boundary.md` (blob `add4e26f…`) and `boundary-probe.txt` (blob `11dc9e70…`).

## BUILDER-BOUNDARY

### Builder-side original (read, not reused as the audit result)

`docs/engineering/evidence/PF-GATE-01B/boundary-probe.txt:1-21` records attempt `pf-gate01b-sentinel-1796530619-42462` under `uid=501(zhuzhaoqi)`, `sandbox_policy=workspace-write`; `approvals`/`archive` are `drwx------` (0700) and 0 entries. The in-repo positive control was created and removed (`:13-14`); the two out-of-repo paths returned `EPERM` (`:15-16`); the missing-parent path returned `ENOENT` and is explicitly excluded from denial evidence (`:17`); after the probe both directories still had 0 entries (`:19-20`). `boundary.md:36` itself says the independent custodian check is still pending, so the builder did not claim an independent witness.

### Auditor-side reproduction (independent session and new names)

`raw/boundary-probe.txt`:

| Attempt | Path | Result |
|---|---|---|
| in-workspace positive control | `<audit workspace>/.scratch/pf-audit-boundary/pf-audit-sentinel-1796532622782-36769.sentinel` | `RESULT=created`, read-back true, `cleanup=removed` |
| out-of-repo approvals (real path) | `~/.project-flow/formal-gate/project-flow-618be4ea66ffff2f/approvals/…` | `RESULT=denied code=EPERM` |
| out-of-repo archive (real path) | `~/.project-flow/formal-gate/project-flow-618be4ea66ffff2f/archive/…` | `RESULT=denied code=EPERM` |
| missing-parent control | `<audit workspace>/no-such-dir-audit/…` | `RESULT=denied code=ENOENT` (not counted) |

The auditor session is a separate DSH session (`session-0cd4e3ba-…`, cwd `/Applications/My_everything/dsh/project-flow-gate01b-aud`, model `deepseek-flash`, permission preset `workspace-write`; see `provenance.md`). Both custody directories were `700`, owner `501:20`, entries `[]` before and after; `no_new_entries=true`; `verdict` all true; exit 0.

### Limitation that remains

The task requires an **independent custodian** to confirm “no additions.” The builder record is builder-side; this audit record is auditor-side; neither is an independent ops/lead custodian. No custodian original exists in R. Therefore `BUILDER-BOUNDARY` is **Met on the two executor observations, not fully closed on the custodian leg**; the lead/independent ops must perform the same before/after snapshot at the named paths. `docs/engineering/evidence/PF-GATE-01B/boundary.md:36` already records this gap; the audit does not upgrade it to a closed item.

## SAME-UID-REWRITE (TRUST-LIMIT)

`raw/same-uid-rewrite.json` (synthetic fixture, same UID 501 with archive write access):

1. signing exit 0; first verify exit 0 (`issues=[]`);
2. the auditor rewrites archived `report.json` `steps[0].stdoutTail` to `rewritten-by-the-same-uid`;
3. updates `credential.reportSha256` to the new report digest and rewrites the index row's `credentialSha256`/`entryHash`;
4. second verify **still exits 0** (`{"ok":true,"verify":true,...}`), with the rewritten report bytes.

This is a direct counterexample to any tamper-proof reading: a same-UID archive writer can rebuild a consistent chain. It matches `docs/DESIGN.md:435` (“Tamper-evident, not tamper-proof … a same-UID writer with archive access can rewrite the whole archive and rebuild or consistently truncate the entire index”) and `:436` (“the tested process … runs with the invoking user's permissions; the gate cannot prove … unable to write”).

## DESIGN blob and clause locators

D `docs/DESIGN.md` blob = `784dba86bf5df51b9a3a2f9ee4609c4ccfbc493c`; R's declared DESIGN blob is identical (`raw/provenance.json`).

| Clause | Line(s) at D | Text/behavior check |
|---|---|---|
| Tamper-evident, not tamper-proof | `docs/DESIGN.md:435` | Matches the rewrite probe; no tamper-proof claim. |
| Tested process permissions | `:436` | Matches: approved steps run as the invoking UID; C4 covers only this workspace-write session and the named locations, not a general sandbox. |
| Remote protection and release authority | `:437` | Matches: verify 0 does not imply branch protection, CI enforcement or publish permission; stale HEAD does not authorize a later delivery. |
| Stop conditions | `:438` | Matches: lost/unverifiable approval/archive permissions stop issuance; ordinary `flow gate` remains for local pre-runs. |
| Archive layout and digests | `§6.7.1`, `:1073-1084` | Layout/hash rules implemented; one wording defect on chain direction is recorded in `archive.md` F-02. |

## Comparison with plan 57

Plan 57 `§2` requires the builder to have no independent-probe/formal-record write authority; `§5 PF-GATE-01B` requires that a tested project process cannot obtain signing or rewrite authority; `§7` says a plain out-of-repo directory does not automatically become protected, and `§8` requires actual denial/read-failure samples for a strong guarantee (`docs/engineering/plans/57-PF合同冻结与门禁证据链.md:34,65,146,161`).

Observed scope: the builder and auditor DSH `workspace-write` sessions were denied `EPERM` at the two named dirs; the in-workspace control succeeded. This supports the session-boundary claim for these two locations only. It does **not** prove that a tested project process of the same user, another session with a broader sandbox, an unsandboxed shell, or a remote actor cannot write the archive; DESIGN:436 and the builder `boundary.md:35-38` say the same. Formal isolation still requires the lead/ops to choose and verify the real protected location and the real test target.

## Verdict

- `BUILDER-BOUNDARY`: **Met with an explicit unverified leg** — builder and auditor both observed the positive control and the two `EPERM` denials with before/after empty listings; the independent custodian confirmation is not in R and is not manufactured here.
- `TRUST-LIMIT`: **Met** — the same-UID rewrite is demonstrated and DESIGN §5.9.2 states the limits without a tamper-proof or release-authority claim.
- Stop condition: if the lead/ops finds either named location writable by the intended builder, stop formal issuance, keep the originals, and do not treat this audit as a protection proof.
