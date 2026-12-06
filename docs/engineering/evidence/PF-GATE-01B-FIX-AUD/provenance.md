# PF-GATE-01B-FIX-AUD · P1 provenance, checkId opinions and open items

- Task: `PF-GATE-01B-FIX-AUD`, criterion `P1`.
- This file separates the fixed Git objects, the real executor records, this audit's own U/V, the three builder checkIds, the C4 open item and the baseline used by each final `check-return`.

## 1. Fixed objects and parent chain

| Label | Commit | Repository | Content |
|---|---|---|---|
| `A` (PF-GATE-01B setup) | `f64d604f199c19391e5c41e3f59bc24aa446bccd` | audit repo | PF-GATE-01B package/book |
| `D` (defective implementation) | `4ddff18fb9eda8c7a0c45442a59d9815c789f610` | audit repo | formal signing/verify implementation |
| `R` (PF-GATE-01B receipt) | `ca68843da1cb6bbae20fd74d8b16f25fc2609736` | audit repo (per review doc) | receipt only |
| `A_FIX` (FIX setup) | `6c863dd5791a71621b3365f28ead7b32b29428e9` | audit/fix repo | FIX task package + task book; direct child of `D` |
| `D_FIX` (fixed implementation) | `6d7cc6d448ce73882f8959c9187216d5dc38332d` | audit/fix repo | 27 paths: code, tests, DESIGN, evidence, experience; direct child of `A_FIX` |
| `R_FIX` (FIX stage receipt) | `277fc61740088080d6c532d67bf207be395b64e8` | fix repo | only `docs/engineering/tasks/交付-PF-GATE-01B-FIX.md`; direct child of `D_FIX` |
| `U` (original audit setup) | `151193a7ed5745aaeabb54d66f7e62a428e4f520` | aud repo | audit package/book; direct child of `D` |
| `V` (original audit commit) | `3cd20f2b3c5b00de079561a295ff9e0a54dda992` | aud repo | audit evidence + receipt; direct child of `U` |
| this audit `U` | `343d7ce0872a5875a33d41e0dd507c7cbb2d4560` | audit repo | AUD package/book; direct child of `D_FIX` |
| this audit `V` | not created | audit repo | auditor is read-only; lead must commit the receipt + evidence |

Verified parent chain: `D_FIX^=A_FIX`, `A_FIX^=D`, `R_FIX^=D_FIX`, `V^=U`, `343d7ce^=D_FIX`. `D_FIX..R_FIX` contains exactly the receipt; `A_FIX..D_FIX` contains exactly the 27 paths listed in the R_FIX receipt; `D_FIX..343d7ce` contains only the AUD task package and task book.

## 2. Real executor / seat records

Read with `node src/cli.ts runs --task=... --json` from each repository. The ledger lives outside the repository (`~/.project-flow/runner-ledger/projects/<project>/docs/engineering/evidence/agent-runs.jsonl`), so it is not part of any reviewed commit.

| Task | Ledger record | Meaning |
|---|---|---|
| `PF-GATE-01B-FIX` | `runId=f36189e2-dbd5-4c99-a6d3-1fae3d3b01e0`, role `builder`, reviewer `lead`, profile `builder-dsh`, model `dsh-deepseek`, executor `dsh`, attempt 1, `exitCode=0`, `delivered=true`, duration `1019697 ms`, receipt `docs/engineering/tasks/交付-PF-GATE-01B-FIX.md` | the real builder seat was the `dsh` executor under profile `builder-dsh`; it delivered in one attempt. The receipt's 派单预算 labels the model `deepseek-flash`; the ledger's `model` field is `dsh-deepseek`. These are different naming layers (provider model vs seat/profile label), not proven to be the same or different model from this field alone. |
| `PF-GATE-01B-AUD` | `runId=0ee1f8eb-738a-448f-aae7-0a0cf896167f`, role `auditor`, reviewer `lead`, profile `auditor`, model `dsh-audit`, executor `dsh-audit`, attempt 1, `exitCode=0`, `delivered=false`, `failure=other`, `signal="No new commit descendant of the delivery base."`, `deliveryFailure=missing_commit` | the original audit ran and returned, but the runner did not see an audit commit at run end; `V=3cd20f2` was created later by the lead. This matches the original receipt's "V 未创建 by auditor / lead 收口" statement and is not a hidden success. |
| `PF-GATE-01B-FIX-AUD` (this) | no record: `runs --task=PF-GATE-01B-FIX-AUD --json` returns `total=0` | this audit was dispatched by the orchestrator directly, not through `flow run`; no `agent-runs.jsonl` line exists and none was fabricated. Session identity below is self-reported by the harness. |

This audit's own seat: DSH session `session-fa2edeef-141e-4926-b3a1-83eb290ac36b`, profile `headless`, cwd `/Applications/My_everything/dsh/project-flow-gate01b-fix-aud`, root agent name `lead`, model `deepseek-flash`, workspace-write sandbox, read-only for product files. It is a different session from the builder and from the original auditor (`session-0cd4e3ba-75f9-46b6-ae45-d3d3c561f5cb`). The root name `lead` is the same as the orchestrator/reviewer name; whether that satisfies L3 independence (same model family, non-blind, same root label) is a human/lead decision, not a claim of this receipt.

## 3. Builder checkId opinions (for the FIX task's `## 检查结果`)

| checkId | Independent opinion | Locatable basis |
|---|---|---|
| `REPORT-PATH-PREFLIGHT` | **Met** — two real CLI counterexamples (existing directory; existing ordinary-file parent) exit 2 with diagnostics naming the report path/parent; both are thrown by `prepareFormalRun` before `buildGateEnvironment` (static lines + direct stack); paired legal report paths sign exit 0. | `preflight.md` §§2–4; `raw/f01-dfix.json`, `raw/direct-dfix.json` |
| `NO-SIDE-EFFECT` | **Met** — legal controls execute the environment pre-check and both approved steps, write report/run log/archive/index/credential; both negatives leave the environment sentinel, step trace, report target/parent, old report, run log, archive tree, index, credential list, approval and config byte-identical, and no credential exists for the failed runIds. | `preflight.md` §§2–3; snapshots in `raw/f01-dfix.json` |
| `LEGACY-REGRESSION` | **Met** — `regression.md` locates the two DESIGN blobs, §5.9.1:429 and §6.7.1:1083, the V two-row record (`6bda…`, `2c7e…`), the seven no-formal comparisons, the quality commands and the 27-path scope; independently rechecked. | `chain.md`, `quality.md`; `raw/legacy-records.json`, `raw/q1/legacy-comparator.log` |

These opinions are inputs to the lead's review; this receipt does not edit the FIX receipt, its `## 检查结果` or its `reviewRef`.

## 4. C4 BUILDER-BOUNDARY (lead/ops open, not re-probed)

The original audit and the builder both observed the in-workspace positive control plus `EPERM` at the two real out-of-repo custody paths; both custodial directories had 0 entries before and after. Neither record is an **independent custodian** witness. The review doc (`审查-PF-GATE-01B-2026-12-06.md`, "保留限制与收口条件") keeps the C4 custodian leg open and assigns it to lead/independent ops. This audit did not touch KIE, the real custody directories or any business environment (red line), so it cannot close that leg. The FIX task does not include C4 in its criteria; the item stays open for the batch, not a defect of `D_FIX`.

## 5. Baselines and stage `check-return`

- FIX final `check-return`: `--task docs/engineering/tasks/PF-GATE-01B-FIX.task.json --receipt docs/engineering/tasks/交付-PF-GATE-01B-FIX.md --base=6c863dd5791a71621b3365f28ead7b32b29428e9` (A_FIX). Reproduced on `R_FIX`: exit 1, CR-15 ×3 + CR-17 ×2, no form/path/CR-12 error. The builder's three rows are intentionally `pending_review / unverified`; the lead must replace them with the independent outcome and add `reviewRef` before this can pass.
- This audit's final `check-return`: `--task docs/engineering/tasks/PF-GATE-01B-FIX-AUD.task.json --receipt docs/engineering/tasks/交付-PF-GATE-01B-FIX-AUD.md --base=343d7ce0872a5875a33d41e0dd507c7cbb2d4560` (this audit's U, the setup commit). Using `--base=HEAD` here would attribute the setup files to the audit delivery and mismatch CR-12.
- Audit commit content: this audit's delivery may contain only `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/**` plus `docs/engineering/tasks/交付-PF-GATE-01B-FIX-AUD.md` (and a `GEN-…` proposal only if a generic lesson is actually produced). The setup commit `343d7ce` contains only the AUD task package and task book.

## 6. Observations that are not findings

1. The builder ledger's `model` field is `dsh-deepseek`; the builder receipt's budget line says `deepseek-flash`. The receipt also names the Agent `lead`, which is the DSH root label, not the builder seat; the ledger's `profile=builder-dsh`, `executor=dsh` is the stronger seat record. No product behavior depends on this, but a reader should use the ledger for "who executed".
2. The original audit ledger marks `delivered=false / missing_commit` even though `V` now exists; the commit was made after the run. This is consistent with the original receipt's own "V 未创建 by auditor; lead 收口" note, and the lead should not read the ledger's `exitCode=0` as "the audit commit was delivered".
3. This audit has no dispatch-ledger line; its independence and model identity rest on the harness session above. The lead may require a runner-created ledger line or an explicit human independence decision for L3.
