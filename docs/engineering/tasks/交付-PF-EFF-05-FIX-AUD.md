---
title: 交付-PF-EFF-05-FIX-AUD
doc_type: delivery_receipt
status: AUDITED
owner: external-executor
last_verified: 2026-12-04
verified_against: 8b129c63db82f844ca2a32dadfce6502246aa65a
---

# 交付记录：PF-EFF-05-FIX-AUD independent audit of the committed-receipt facts fix

## Review conclusion

ACCEPTED — all five criteria reproduce independently: the pre-fix CLI exits 0 on the section-removal bypass while the fixed CLI exits 1 with `FACT-02` naming both the committed and working blobs (in a clean clone at `8b129c6`); F9(b)'s worktree-only/missing/mismatched evidence branches name the exact FACT-05 facts; duplicate evidence is deterministically deduplicated; typecheck and the full 963/963 suite are green with no forbidden change; and the builder receipt passes at `8b129c6`. The specified C1–C5 probes are met; the open items — the declared HEAD-advance opt-out boundary, a residual symlink-replacement edge that is outside the specified probe and pre-exists the fix, and a task-package baseline drift — are recorded for the lead rather than treated as this fix's criterion regressions.

## One-line result

PF-EFF-05-FIX closes the PF-EFF-05 audit P1 worktree bypass and the two P2 gaps: `FACT-02` now fires and names both blob hashes when the working-tree receipt deletes a section sealed at HEAD (old CLI 0 → fixed CLI 1), the committed copy stays authoritative in both directions, F9(b) and dedup are covered by real tests, and the full suite is 963/963; ACCEPTED for the specified criteria, with the known HEAD-advance opt-out, a pre-existing symlink-replacement edge, and the setup-commit base drift left to the lead.

## Criterion coverage (Criteria matrix)

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | met — clean clone at `8b129c6`, committed receipt `b01b26d9…`, working copy with `## 交付事实` deleted `39da7454…`: fixed CLI `FACT-02 section-removal bypass` names both blobs and exits 1 (`errors=1`); the same command after restoring the section exits 0 (`errors=0`). Pre-fix CLI at `4cc47c5` on the same tree exits 0, so the audit defect really was fixed, not merely re-tested. | `docs/engineering/evidence/PF-EFF-05-FIX-AUD/C1.md` |
| C2 | met — F15 asserts the literal FACT-05 message with a committed receipt and worktree-only evidence and no FACT-02; independent fixtures show `exists in the working tree but is not committed`, `exists neither in the working tree nor at HEAD`, and `declared evidence blob … differs from the committed blob …`, each with exit 1 and the path/hashes named. | `docs/engineering/evidence/PF-EFF-05-FIX-AUD/C2.md` |
| C3 | met — independent parser probe: identical repeats collapse to the first occurrence with unique order preserved, blob-less repeats merge into the blob-carrying first entry, `b1,b2,b1` drops every entry for that path with one contradiction naming both blobs, and a distinct path/blob survives a conflict on another path. End-to-end, duplicate declarations plus working-tree drift produce exactly one FACT-05 drift error naming the path and both blobs, with no FACT-01 noise. | `docs/engineering/evidence/PF-EFF-05-FIX-AUD/C3.md` |
| C4 | met — `npm run typecheck` exit 0; targeted check-return tests 61/61; `npm run check` 963/963 exit 0 (equal to the builder baseline); the fix diff `4cc47c5..8b129c6` is 13 paths all inside the fix package's allowed paths (`bad=[]`); no push ledger entry, no upstream, no gate report, and this audit ran neither gate nor push. | `docs/engineering/evidence/PF-EFF-05-FIX-AUD/C4.md` |
| C5 | met — clean clone (origin = the repository, `HEAD=8b129c6`, status 0) reruns the builder receipt (`errors=0`), the old-CLI/new-CLI section-removal pair (0 → 1), and the committed-wrong-facts reverse direction (FACT-02 plus FACT-04 quoting the committed 999). The declared HEAD-advance opt-out (receipt-only commit strips the section, exit 0) is reproduced and recorded as an explicit boundary, not silently ignored. | `docs/engineering/evidence/PF-EFF-05-FIX-AUD/C5.md` |

## 变更文件

- `docs/engineering/tasks/交付-PF-EFF-05-FIX-AUD.md`
- `docs/engineering/evidence/PF-EFF-05-FIX-AUD/C1.md`
- `docs/engineering/evidence/PF-EFF-05-FIX-AUD/C2.md`
- `docs/engineering/evidence/PF-EFF-05-FIX-AUD/C3.md`
- `docs/engineering/evidence/PF-EFF-05-FIX-AUD/C4.md`
- `docs/engineering/evidence/PF-EFF-05-FIX-AUD/C5.md`
- `docs/engineering/tasks/PF-EFF-05-FIX-AUD.task.json`
- `docs/engineering/tasks/任务书-PF-EFF-05-FIX-AUD.md`

## 验证证据

先红（测试先行）— the same two delivered test files run against the pre-fix source extracted from `4cc47c5`, no source edit:

```text
OLD_SOURCE_HEAD=4cc47c5
tests 61
pass 57
fail 4
failing:
  facts C1: identical duplicate evidence entries collapse to the first occurrence, order and unique entries untouched
  facts C1: dedup is deterministic for mixed blob/no-blob repeats and a lone entry is byte-identical
  F14 varF regression: removing ## 交付事实 in the working tree fails FACT-02 with both blobs; the committed copy stays authoritative in both directions
  F16 duplicated identical evidence entries collapse before FACT-05: one drift error, no FACT-01 noise
exit 1
```

(F15 passes on the old source as designed: it closes a coverage gap, not an implementation defect.)

后绿（同一组测试对修复后源码 `8b129c6`）:

```text
NEW_SOURCE_HEAD=8b129c63db82f844ca2a32dadfce6502246aa65a
tests 61
pass 61
fail 0
exit 0
```

C1 probe red — clean clone at `8b129c6`, delete `## 交付事实` from the working-tree receipt only, run the fixed CLI:

```text
COMMITTED=b01b26d919fc44364e1b740a9f8bcb0555533d77
WORKING=39da7454978a3ca058a9d217a4e50ac3a7ba38d1
[error] FACT-02 section-removal bypass: the working-tree receipt docs/engineering/tasks/交付-PF-EFF-05-FIX.md hashes to 39da7454978a3ca058a9d217a4e50ac3a7ba38d1 and carries no ## 交付事实 section, but the committed receipt blob b01b26d919fc44364e1b740a9f8bcb0555533d77 at HEAD seals delivery facts; the committed blob is authoritative
errors=1 warnings=1
exit 1
```

Pre-fix blind control on the same tree (old CLI extracted from `4cc47c5`): `errors=0 warnings=1`, exit 0 — the bypass exists before the fix. Fixed CLI on that exact tree: exit 1 as above.

C1 probe green — restore the committed section and rerun the identical command:

```text
RESTORED_WORKING=b01b26d919fc44364e1b740a9f8bcb0555533d77
errors=0 warnings=1
exit 0
```

The sole warning is the known CR-12 receipt-carrier warning (the receipt itself is excluded from its own changed-path list), not a FACT finding.

C2 raw evidence (independent committed-receipt fixtures):

```text
worktree-only:  [error] FACT-05 missing evidence path docs/engineering/evidence/T-FACT/K15.md: it exists in the working tree but is not committed        errors=1 exit 1
missing both:   [error] FACT-05 missing evidence path docs/engineering/evidence/T-FACT/K16.md: it exists neither in the working tree nor at HEAD       errors=1 exit 1
wrong blob:     [error] FACT-05 declared evidence blob 0000… for docs/engineering/evidence/T-FACT/K17.md differs from the committed blob 6ba3a2b2…    errors=1 exit 1
```

None of the three emits FACT-02; the FACT-05 branch is reached and messages are literal.

C3 raw evidence: the independent parser probe returned the expected five cases (identical repeats + uniques, blob merge, three-way contradiction clearing every entry, conflict on A leaving B intact, lone entry unchanged); the end-to-end duplicate fixture returned one `FACT-05 … drifted from its committed blob (committed f8c1478b…, working tree 5c43c3b6…)`, `errors=1 warnings=1`, exit 1. The shipped focused tests are 2/2 (dedup parser) and 4/4 (F9/F14/F15/F16).

C4 raw evidence:

```text
npm run typecheck                  exit 0
targeted check-return tests        61/61, fail 0, exit 0
npm run check                      963/963, fail 0, exit 0 (typecheck included)
fix diff 4cc47c5..8b129c6          13 paths, bad=[] against allowed_paths
git diff 8b129c6..a7b1626 -- src tests
                                   <no output> (product/test code identical)
flow log --command=push --json     entries [], total 0
```

C5 raw evidence:

```text
clone HEAD 8b129c63db82f844ca2a32dadfce6502246aa65a, origin = the repository, status 0
builder receipt at 8b129c6        errors=0 warnings=1, exit 0
section-removal old CLI 4cc47c5   errors=0 warnings=1, exit 0
section-removal fixed CLI         FACT-02 both blobs, errors=1, exit 1
reverse direction (committed 999, working section removed)
                                  FACT-02 + FACT-04 x2 quoting committed 999, errors=3, exit 1
declared HEAD-advance boundary    receipt-only commit 4d1d40f strips the section, exit 0 (recorded as open, PF-EFF-06)
```

All raw outputs, commands, hashes and exit codes are in `C1.md`–`C5.md` under `docs/engineering/evidence/PF-EFF-05-FIX-AUD/`.

Self-check on this receipt (true audit start base `a7b1626`):

```text
$ node src/cli.ts check-return --task=docs/engineering/tasks/PF-EFF-05-FIX-AUD.task.json \
    --receipt=docs/engineering/tasks/交付-PF-EFF-05-FIX-AUD.md --base=a7b1626
[warning] CR-12 declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-EFF-05-FIX-AUD.md`
errors=0 warnings=1
exit 0
```

The same command against the stale task-package base `a23fac` exits 1 with two CR-12 errors for the one setup commit's `PF-EFF-05-FIX-AUD.task.json` and `任务书-PF-EFF-05-FIX-AUD.md`; those paths are outside this audit's allowed paths, so declaring them would be a CR-04 violation. That is the baseline drift recorded under "Unverified"/"Human review required".

## 未验证

- Task-package baseline drift: the task package `delivery.base` and the task book say `a23fac578ac1c718fc68e9b4bd772a466f43eede`, but the actual audit start HEAD is `a7b16268a6dfd635188a5b298ee66605debb0c12` (one setup commit `chore(audit): rebind 05 audit base to current HEAD` changed exactly the audit task package and task book). A self-check with `--base=a23fac` therefore sees those two setup files as undeclared actual changes (CR-12), and declaring them would violate CR-04 because they are outside this audit's `allowed_paths`. The self-check at the true start base `a7b1626` is the one used for this receipt (see "验证证据" above). The lead must rebind the base to `a7b1626` or record an explicit setup-artifact exception; this audit cannot edit the task package.
- Declared HEAD-advance opt-out: committing a receipt-only revision that strips `## 交付事实` makes the committed copy section-less and `check-return` exits 0 (reproduced at probe HEAD `4d1d40f8816639fd15df8e2179bcbb26caff63ce`, then reset). This is the boundary the builder receipt and plan declare for PF-EFF-06; whether it is acceptable for this batch is a lead decision, not silently closed here.
- Symlink-replacement edge (outside the specified C1 probe, pre-existing): with the committed receipt at `docs/engineering/tasks/交付-T-FACT.md` still sealing facts (`FACTS_AT_HEAD_RECEIPT=1`), replacing the working receipt with a symlink to a committed legacy receipt without that section makes `check-return` exit 0 with `errors=0` (internal fixture `repo-f`); a symlink to an out-of-repo legacy file behaves the same (`repo-a`). `receiptRelativePath` resolves the symlink and compares the target's committed legacy blob, so the sealed receipt at the lexical `--receipt` path is never read. This is not the regular-file section deletion C1 specifies, and the old CLI also passes the symlink tree, so it is not a regression introduced by the fix; it is preserved as a counterexample for the lead.
- Platform coverage: only macOS 27.2.1 (Darwin), node v24.14.1 and git 2.34.0 were exercised. Windows/Linux, older git, and non-ASCII path behavior beyond the already non-ASCII builder receipt path remain unverified.
- The full suite was run at audit HEAD `a7b1626`; `git diff 8b129c6..a7b1626 -- src tests` is empty, so the product/test code is the audited `8b129c6` code, but the literal 963/963 output is from `a7b1626`.
- Formal gate, `flow evidence add` archival, push and main-session close-out were not run (read-only audit boundary).

## 自决记录

- Evidence vs hard-check 9: the read-only guidance says `## 变更文件` should list only the receipt, while criteria C1–C5 require five evidence files under `docs/engineering/evidence/PF-EFF-05-FIX-AUD/`. Declaring only the receipt makes CR-12 fail on the five untracked evidence files; declaring the five while omitting the receipt leaves the receipt-carrier warning. Decision: declare receipt + five evidence files (all inside `allowed_paths`), which is the only declaration set that can satisfy both CR-12 and CR-04. Deviation recorded for the lead.
- Base choice: used `a7b1626` (the actual pre-audit HEAD) as the self-check base instead of the stale task-package `a23fac`; both runs are documented under "Unverified" above. No task-package or criteria file was edited.
- Probes: all section-removal, reverse-direction, duplicate-evidence and known-boundary probes ran in `/tmp/pf-fix-aud` clones/fixtures. The only repository writes are the receipt and the five evidence files. The temp clone was reset to `8b129c6` after the HEAD-advance probe.
- Known boundary: the HEAD-advance opt-out was probed only in the temp clone and is reported as an open boundary, not as a passing behavior of this fix.

## 需要人工复核

- Baseline reconciliation: either rebind `delivery.base`/task-book HEAD from `a23fac` to `a7b1626`, or explicitly accept the one-commit setup artifact. Without a decision, a reviewer running `flow check-return --base=a23fac` on this audit receipt will see CR-12 errors for the setup commit's task package and task book (which are outside the audit's allowed paths and cannot be declared).
- The declared HEAD-advance opt-out: is "commit a new receipt-only revision with the section stripped" acceptable as the sanctioned re-seal channel until PF-EFF-06 binds review verdicts to a sealed blob? If yes, record the exception in the batch acceptance; if no, it needs a follow-up package.
- Symlink-replacement residual: decide whether to close it (e.g. keep the lexical `--receipt` path for the committed-blob lookup instead of the resolved realpath, or reject symlinked receipts) or record it as an out-of-scope edge. The specified regular-file C1 probe is unaffected; this is a pre-existing variant, not a regression of this fix.
- Hard-check 9 deviation: accept the receipt + five evidence files declaration (required by the criteria) rather than a receipt-only `## 变更文件`.
- `flow evidence add` archival, gate, push and the final close-out remain main-session steps; this audit did not run them.

## 经验系统交付检查

- Task book `## Experience`: the note records that the PF-EFF-05 audit already produced the fact-layer lesson; `candidates` is empty, so no candidate was injected for adoption.
- adopted: none (no candidate supplied); rejected: none.
- New: 无新增. The audit independently confirmed the existing fact-layer lesson (old CLI 0 → fixed CLI 1), but adds no new generic lesson; the known boundary is recorded as a review item, not as experience.

## 本次发现

无新增

## Findings

无 — no P0/P1/P2 defect against the specified C1–C5 delivery. The section-removal bypass, the F9(b) coverage gap and the duplicate-evidence issue from PF-EFF-05-AUD are all independently reproduced as fixed; the remaining items are the declared HEAD-advance boundary, the pre-existing symlink-replacement edge and the task-package base drift under "Unverified"/"Human review required", not regressions of the specified probes.

## 需要决定 / Decisions required

无
