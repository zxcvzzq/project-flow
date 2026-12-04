---
title: 交付-PF-EFF-05-AUD
doc_type: delivery_receipt
status: AUDITED
owner: external-executor
last_verified: 2026-12-04
verified_against: 257b0ae6f71e55a8453883888ef7d1542ba8e238
---

# 交付记录：PF-EFF-05-AUD independent audit of PF-EFF-05 (receipt facts and committed-blob sealing)

## Review conclusion

CHANGES_REQUESTED — all five criteria's claimed behaviors were independently reproduced (958/958 suite, committed-blob authority, exact FACT errors, old-passes/new-fails blind demo on the auditor's own temp repo), but one reproducible P1 defect (AUD-01: deleting the facts section in the working tree silently skips the entire FACT layer although the committed receipt seals facts) plus two P2 evidence issues remain for lead adjudication.

## One-line result

PF-EFF-05 的声明全部独立复证属实（解析器显式报 issue、committed blob 权威、FACT-02/03/04/05 精确失败、958/958、交付 HEAD 上 errors=0、范围干净）；但发现一个夹具未覆盖的 P1 密封绕过（工作区删除事实段 → 整层静默跳过，AUD-01）与两个 P2（F9(b) 覆盖缺口 AUD-02、重复证据条目不去重 AUD-03），结论 CHANGES_REQUESTED，交由 lead 裁决修复或记录范围例外。

## Criteria matrix

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | met — 12 `facts C1:` unit cases real and green (37/37); 13 independent parser probes confirm missing fields / wrong types / contradictory counts / duplicate-unsafe paths all produce explicit issues, never guesses; parser import chain is IO-free | `docs/engineering/evidence/PF-EFF-05-AUD/C1.md` |
| C2 | met for every enumerated behavior (uncommitted → FACT-02 only, even with planted contradictions; drift → both hashes named and committed copy used in both directions; stale head/base/verified_against → FACT-03 with exact commits); defect AUD-01 (P1) in the unenumerated section-removal drift case | `docs/engineering/evidence/PF-EFF-05-AUD/C2.md` |
| C3 | met — F1..F13 real and green (19/19); red state independently reproduced (core SyntaxError exit 1; diff 8 pass / 11 fail); blind demo old exit 0 / new exit 1 on the auditor's own scenario; fixture gap AUD-02 (P2) | `docs/engineering/evidence/PF-EFF-05-AUD/C3.md` |
| C4 | met at the delivered HEAD — typecheck 0; `npm run check` 958/958 exit 0; check-return on the delivered receipt errors=0 warnings=1 in a clone at fdd8b5e; diff de3e012..fdd8b5e touches only the 11 allowed paths; at the audit HEAD 257b0ae the receipt is stale by design (orchestration commit), recorded for the lead | `docs/engineering/evidence/PF-EFF-05-AUD/C4.md` |
| V1 | met — own temp repo (base 4db996af → D1 6b7d384f → seal D2 0a312e92 → post-seal code D3 d2615b82): old CLI exit 0, new CLI exit 1 with FACT-03 naming the exact sealed commit and `src/app.ts`; re-seal red→green pair; six failure-path variants A–F | `docs/engineering/evidence/PF-EFF-05-AUD/V1.md` |

## 变更文件

- `docs/engineering/tasks/交付-PF-EFF-05-AUD.md`
- `docs/engineering/evidence/PF-EFF-05-AUD/C1.md`
- `docs/engineering/evidence/PF-EFF-05-AUD/C2.md`
- `docs/engineering/evidence/PF-EFF-05-AUD/C3.md`
- `docs/engineering/evidence/PF-EFF-05-AUD/C4.md`
- `docs/engineering/evidence/PF-EFF-05-AUD/V1.md`
- `docs/engineering/evidence/PF-EFF-05-AUD/scripts/make-scenario.sh`
- `docs/engineering/evidence/PF-EFF-05-AUD/scripts/reseal.mjs`
- `docs/engineering/evidence/PF-EFF-05-AUD/scripts/parser-probe.mjs`
- `docs/engineering/evidence/PF-EFF-05-AUD/scripts/variants-ace.sh`
- `docs/engineering/evidence/PF-EFF-05-AUD/scripts/variants-bdf.sh`

## 验证证据

先红（auditor's own temp scenario at D3, delivered CLI）:

```
node src/cli.ts check-return --task=/tmp/pf-eff-05-aud-v1/task.json \
  --receipt=docs/engineering/tasks/交付-T-AUD.md --repo=/tmp/pf-eff-05-aud-v1/scenario \
  --base=4db996af2ea6f9a6112ac8cdf243e76f1685633a
→ exit 1
[error] FACT-03 receipt is stale: facts were sealed at 6b7d384f58b1d51536d453d0c405e4927a6c36d4 but 1 committed path(s) changed after it: `src/app.ts` (docs/engineering/tasks/交付-T-AUD.md:36)
errors=1 warnings=1
```

后绿（same command after re-sealing facts.head/verified_against to D3 and a receipt-only commit D4=094bdf1a2d1428426680ca68bce99bd74442f83e）:

```
→ exit 0
errors=0 warnings=1   (sole warning: CR-12 receipt carrier, same as the builder batch convention)
```

Blind demo, identical scenario at D3, pre-implementation CLI (git archive de3e012):

```
node /tmp/pf-eff-05-aud-v1/old-cli/src/cli.ts check-return  (same args)
→ exit 0, errors=0  — the stale seal is invisible to the old CLI (RF-1/R4 class)
```

Suite and gates (audit worktree, HEAD 257b0ae):

```
node --test tests/check-return-core.test.ts → exit 0 (tests 37 / pass 37 / fail 0)
node --test tests/check-return-diff.test.ts → exit 0 (tests 19 / pass 19 / fail 0)
npm run check                             → exit 0 (typecheck 0 errors; tests 958 / pass 958 / fail 0)
```

Red state reproduced independently (delivered tests over de3e012 sources): core → exit 1 `SyntaxError: … does not provide an export named 'extractDeliveryFacts'`; diff → exit 1, tests 19 / pass 8 / fail 11 (F3..F13 red, F1/F2 green controls).

Delivered-receipt verification (clone at fdd8b5e, base de3e012): exit 0, errors=0, warnings=1; all four declared evidence blobs equal `git rev-parse fdd8b5e:<path>` (C1 c24b8ace…, C2 494ea42d…, C3 1de8e810…, C4 b9089276…); receipt committed blob = worktree blob e42b5ae64b55706401e34a52113483d7e9d61fa4. Same command at audit HEAD 257b0ae → exit 1 errors=4 (CR-12 ×2 + FACT-03 + FACT-04 naming the two audit setup files): designed staleness from the orchestration commit, not a builder defect.

Failure-path variants (own temp repos; exact outputs in C2.md): A uncommitted+planted-wrong-facts → exit 1 FACT-02 only; B drift → exit 1 FACT-02 both hashes (dc27b564… vs daa36277…); C committed-wrong/worktree-fixed → exit 1 FACT-02 + FACT-04×2 quoting committed 999; D stale verified_against → exit 1 FACT-03 exact commits; E worktree-only evidence → exit 1 FACT-05 "exists in the working tree but is not committed"; F section-removal → exit 0 errors=0 (AUD-01). Parser probes P1–P13: exit 0, all explicit-issue behaviors confirmed (C1.md).

Self-check: `node src/cli.ts check-return --task=docs/engineering/tasks/PF-EFF-05-AUD.task.json --receipt=docs/engineering/tasks/交付-PF-EFF-05-AUD.md --base=257b0ae` → exit 0, errors=0, warnings=1 (receipt-carrier CR-12 warning only).

## 未验证

- Windows/Linux and non-ASCII path behavior of `rev-parse HEAD:<path>` / `hash-object`; only macOS + git 2.34.0 + node v24.14.1 exercised. Residual risk per task self_check; main session or a follow-up package must cover other platforms.
- Git subprocess overhead of the FACT layer on large repositories / very long diffs not load-tested (maxBuffer inherits the existing 10MB constant).
- PF-EFF-06 integration (fact generation in run/dispatch, help-text update) is a declared non-goal; confirmed absent, not functionally verified.
- Formal gate not run and nothing pushed (audit boundary; main session owns gate/push).
- This audit receipt's own check-return was run pre-commit (receipt and evidence are worktree files; CR-12 counts them via git status). Re-verification against the committed blob after the main session commits is left to the main session.
- /tmp scenario logs are session-local; the scripts and key outputs are frozen under `docs/engineering/evidence/PF-EFF-05-AUD/` for re-run.

## 自决记录

- Environment: the worktree's `node_modules` was a symlink to an emptied shared directory; replaced via `npm ci` (dev deps only, lockfile unchanged, path excluded via .git/info/exclude). No repository file changed; git status stayed clean before audit writes.
- Hard-check 9 says a read-only audit lists "the receipt path itself as the only changed file"; the criteria simultaneously mandate evidence files at `docs/engineering/evidence/PF-EFF-05-AUD/C1..C4,V1.md`. Decision: declare the receipt + 5 evidence files + 5 reproducibility scripts (all inside allowed_paths) so CR-12 matches reality; deviation recorded here for the lead.
- Verdict rationale: every enumerated criterion behavior passes, but AUD-01 is a concrete reproducible defect against the plan's FACT-02 contract and C2's committed-blob-authority principle; per the auditor playbook a concrete defect yields CHANGES_REQUESTED. Whether it is accepted as an opt-in design exception (enforcement is PF-EFF-06) is the lead's adjudication, not the auditor's.
- Section order: `## 本次发现` placed before `## Findings` because the section matcher aliases 本次发现 ↔ Findings; this keeps CR-11 and the six-field format warning reading the experience section, not the defect list.
- The audit receipt itself carries no `## 交付事实` block (legacy opt-in; the audit package does not require sealing); all audit conclusions rest on the commands and hashes above.

## 需要人工复核

- AUD-01 (P1) adjudication: fix opt-in detection to consult the committed blob (small change, legacy receipts unaffected) in this batch, or record an explicit scope exception deferring to PF-EFF-06. The implementer cannot change the audit conclusion; only the main session adjudicates.
- Builder receipt staleness at audit HEAD 257b0ae (errors=4 from the orchestration freeze commit): batch close-out must re-seal or record acceptance against the delivered-tree verification (errors=0 at fdd8b5e). Do not treat either result as a current-HEAD pass without re-running.
- GEN-PF-EFF-05.md is the builder's sanitized proposal: `lesson add` / `lesson promote` decisions belong to the main session / kit owner.
- `flow evidence add` archival of PF-EFF-05 and PF-EFF-05-AUD evidence, gate, and any push: main session.
- Acceptance of the hard-check-9 deviation (evidence + scripts declared alongside the receipt).

## 经验系统交付检查

- Task book search record: "Receipt-sealing audit; no new lesson until accepted." No candidates injected → nothing adopted or rejected by this session.
- operator ledger: not searched by this audit slot (no dispatch happened here); project ledger: no new entry; generic library: not read, not changed.
- 新增：无新增 (per the task note; audit defects live in Findings, not as experience).

## 本次发现

无新增

## Findings

- AUD-01 | P1 | `src/commands/check-return.ts:467` | Fact: opt-in detection reads the working-tree receipt before any sealing comparison; when the committed receipt at HEAD seals facts (varF: committed blob daa362771377d3d2bc3e8d3a45833649040ddd31 contains `## 交付事实`) but the working copy deletes the section (blob 812dce7d3b740828446b1af4cb1f5c844986d013), check-return returns exit 0, errors=0, zero FACT findings and zero drift warning. | Impact: a sealed receipt's facts become silently unverified on a dirty worktree — the working copy is trusted over the committed blob, the exact RF-1/R4 failure class this package targets; contradicts the plan's FACT-02 row ("git hash-object <working copy> must equal that blob") for a receipt that is sealed at HEAD. Mitigation: `flow push` requires a clean worktree, so this cannot reach a pushed delivery, but check-return is the reviewer's tool on dirty trees. | Recommendation: fire FACT-02 (or detect the section from the committed blob) whenever the working copy lacks the section but `HEAD:<receipt>` has one; legacy receipts (no section in either copy) stay byte-for-byte unchanged. Add a fixture for the section-removal case. Evidence: C2.md §F, V1.md variant F, scripts/variants-bdf.sh.
- AUD-02 | P2 | `tests/check-return-diff.test.ts:634` | Fact: F9(b) is named "uncommitted path … fail FACT-05" but the receipt in that sub-case is itself uncommitted, so FACT-02 short-circuits and the test only asserts FACT-02 (line 659); no fixture asserts the FACT-05 branch "it exists in the working tree but is not committed" (grep across tests/: zero matches). | Impact: the uncommitted-evidence branch is untested by the delivered suite; the test name overclaims coverage. The branch itself works (auditor varE → exit 1 with exactly that message). | Recommendation: add a committed-receipt + worktree-only-evidence fixture asserting the FACT-05 message. Evidence: C3.md §4, C2.md §E.
- AUD-03 | P2 | `src/core/receipt.ts:497` | Fact: identical duplicate evidence entries (same path, both without blob or with equal blobs) are kept twice with no issue (probe P7); only differing-blob duplicates are treated as contradictions. | Impact: FACT-05 then checks the same path twice and can emit duplicate identical findings; no guessing and no silent winner, and it matches the plan's contradiction definition, so this is minor. | Recommendation: deduplicate identical entries or emit a low-severity issue; decide alongside PF-EFF-06. Evidence: C1.md probe P7.

## 需要决定 / Decisions required

- needs: lead
- blocking: true
- question: AUD-01 — fix the section-removal sealing bypass in this batch, or accept it as a recorded opt-in design exception until PF-EFF-06 makes facts mandatory? (Blocks batch close-out, not continuing safe audit work.)
- options: (a) builder fixes opt-in detection + adds the fixture, re-seal, re-audit the delta; (b) lead records an explicit scope exception citing the clean-worktree push guardrail, schedules the fix in PF-EFF-06.
- recommendation: (a) — the fix is small and legacy-safe, and the silent-pass behavior contradicts the plan's own FACT-02 contract; if (b) is chosen, the exception must be written into the batch acceptance record.
- consequence: with (b), any reviewer running check-return on a dirty worktree can see errors=0 for a committed sealed receipt whose facts are no longer verified, until mandatory enforcement lands.
