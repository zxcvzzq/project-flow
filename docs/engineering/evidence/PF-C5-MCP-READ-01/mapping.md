# PF-C5-MCP-READ-01 · Document impact & OP-006 reconciliation (C4)

- Actor: isolated builder `c5-mcp-read-builder`; date 2026-12-20 (UTC); baseline S `122fa217584d5fc98f56ba363b251794456758e4`; working tree only, no commit.
- Task package `doc_impact.update` declares exactly two documents:
  - `skills/project-flow/observatory/SKILL.md`
  - `skills/project-flow/observatory/card-format.md`
- Actual diff (see `selfcheck.md` and `manifest.json` for bytes/SHA-256): **both** declared files are modified (`git diff --numstat` non-empty for each), and no other documentation file was touched. This `mapping.md` maps each change; the receipt `docs/engineering/tasks/交付-PF-C5-MCP-READ-01.md` `## 变更文件` lists both declared paths, this mapping, the new test, all evidence files and the receipt-side entries. Cross-check result: declared = mapping = actual diff = receipt list; no omitted or invented path.
- OP-006 adopted: the `doc_impact` declaration is rendered in the task book and checked against the receipt; here it is additionally reconciled line by line below.

## Actual response fields the docs were corrected to (source: tests/c5-mcp-read.test.ts C1–C3, run 4 exit 0)

### `retained` keys (actual: exactly four; there is NO `retained.snapshotId`)

| key | when passed | when omitted | test assertion |
|---|---|---|---|
| `projectId` | echoed/request project | resolved project from the indexed document | C1 line 530; C2 line 628; C3 refusal extras |
| `batch` | echoed passed `batch` | document `batchId` if present else `null` | C1 line 531 (`C5-SYNTH-B1`); C2 line 629 |
| `snapshotIdRequested` | the `snapshot_id` argument | `null` | C1 line 529; C2 line 627 (A), 648 (B) |
| `locator` | resolved indexed locator (or requested locator on a refusal's `retained`) | — | C1 line 532; C2 line 630 |

- Top-level `snapshotId` is the **current scan** (not a retained key); `snapshotStale = (snapshot_id passed) && (passed !== top-level snapshotId)`, false when `snapshot_id` is omitted (C1 line 528; C2 lines 626, 647).
- On refusal envelopes use only fields actually present: e.g. `evidence_metadata_only` / `sensitive_path` carry `{schemaVersion,ok,error}` only, while `locator_mismatch` carries `retained` whose actual keys are the four above. No missing field is filled by guess (C3 lines 691–716; `expectDetailRefusal`).

### A / B snapshot field example (from C2; values are generated per run)

| stage | request `snapshot_id` | top-level `snapshotId` | `retained.snapshotIdRequested` | `snapshotStale` | `source` | `document.revision` / `indexedRevision` | body |
|---|---|---|---|---|---|---|---|
| A current read | A | A | A | false | `{kind:"working-copy",commit:null}` | A revision / A revision | A body (v1) |
| after committed B, old A triple | A | **B** | A | **true** | `{kind:"git",commit:commitA}` | A revision / `null` | A body (v1), historical, never labelled B |
| explicit re-list, B read | B | B | B | false | `{kind:"working-copy",commit:null}` | B revision / B revision | B body (v2) |

## Before → after mapping per document

### `skills/project-flow/observatory/SKILL.md` (modified)

| # | before (old line, quoted) | after (new line) | why / C1–C3 anchor |
|---|---|---|---|
| S1 | old 21–23: “Keep the retention keys visible in the card footer: `projectId · batch · snapshotId`. Reopening or filtering must not re-scan unless the user asks for fresh data; when you do re-scan, say so and mark a changed `snapshotId` as a new snapshot (never mix content from two snapshots).” | 21–25: same context, states the card snapshot is the envelope's top-level `snapshotId` and the detail reports it as `retained.snapshotIdRequested` | C1 line 529, C2 lines 627/648 show the returned key names |
| S2 | old 32–34: “Call `flow_document_body` with `root` …, `doc_id`, and, when the card row carried one, `revision`/`locator`/`snapshot_id`/`project_id`/`batch` (retention keys are echoed back, `snapshotStale` tells you the card snapshot is older than the current scan).” | 34–43: lists snake_case request keys (`doc_id`, `snapshot_id`, `project_id`), says top-level `snapshotId` is current, `retained` carries exactly `projectId`, `batch`, `snapshotIdRequested`, `locator` (no `retained.snapshotId`), defines `snapshotStale` and no snapshot mixing | C1 lines 528–533; C2 lines 626–630, 647–651; C3 lines 691–716 |
| S3 | old 35–38: inert rendering text (flag + verbatim body) but no caveat on what the flag proves | 44–48: same inert rule + “This flag is a display mark, not proof of browser isolation; keep loading no remote resources.” | C3 active content (lines 795–815); negative.md boundary scope |
| S4 | old 39–42: “`revision_unlocatable` / `not_indexed` / `locator_mismatch` / `snapshotStale` mean the card is out of date or the id was forged — say which, refresh the card once, and stop; do not widen roots or guess.” | 49–60: separates historical body (`source.kind="git"`, commit, `revision`/`indexedRevision`, `snapshotStale` only means requested ≠ current) from refusal codes (`evidence_metadata_only`, `sensitive_path`, `not_indexed`, `locator_mismatch`, `docid_mismatch`, `revision_unlocatable`); **“Do not auto-refresh on error.”**; only an explicit user request re-reads `flow_project_status`, reports the new snapshotId and uses the new envelope's triple; missing refusal fields are not invented; old opinion/delivery/partial acceptance never a current verdict | C2 A→B (old triple success vs stale); C3 refusal codes and follow-up list; `refresh` ambiguity removed |
| S5 | old 54–57: “unknown ≠ 0; `partial` states its covered range; `conflict` lists both candidates; receipts and verdicts bind their own versions; `snapshotId` changes ⇒ treat every cached `(docId, revision)` as stale.” | 72–77: adds “a missing record is shown as unknown with its reason”; “delivery receipts and audit verdicts are separate columns and bind their own `verifiedAgainst` versions — a shared `taskId`, the latest run or an old opinion never proves a newer version is complete”; keeps partial range, both conflict candidates, stale rule | C1 list facts; C2 old/new snapshot; C3 unknown ID; requirement to keep unknown/partial/conflict and delivery vs verdict separate |

Unchanged in SKILL.md: §1 card order (lines 10–20), §3 table (64–70), §4 boundaries (79–88), all read-only and no-host-acceptance wording. Final file has 88 lines.

### `skills/project-flow/observatory/card-format.md` (modified)

| # | before (old line, quoted) | after (new line) | why / C1–C3 anchor |
|---|---|---|---|
| F1 | old 33–36: “`retained = { projectId, batch, snapshotId }` — the detail entry echoes them verbatim (`observatory-detail.v1 → retained`) and binds content to the scan's **current** `snapshotId` plus `snapshotStale`. A detail view that keeps these three returns to the identical card state; nothing else is remembered across entries (no hidden session state).” | 31–47: says `retained` carries four keys and never `snapshotId`; a four-row table (`projectId`, `batch`, `snapshotIdRequested`, `locator`) with source and meaning; current scan `snapshotId` is top-level; `snapshotStale` is true only when `snapshotIdRequested` differs (false when omitted); old card marked stale, snapshots never merged; refusal envelope: use only keys actually present, do not fill missing fields; nothing else remembered across entries | C1 line 529–532 prove actual returned keys; C2 lines 626–630/647–651 prove stale/B; C3 refusal shapes |

Unchanged in card-format.md: field-mapping table (7–19), fact badges including unknown reason / partial scope / conflict candidates (21–29), A4V historical note (49–54). Final file has 54 lines.

## Remaining contract checks (no host acceptance claimed)

- Old full opinion, delivery or partial acceptance is never treated as a current independent verdict; delivery receipts and verdicts stay separate columns with their own `verifiedAgainst` (SKILL.md:72–77; card-format 16).
- Missing/unknown values keep “未知” + reason; `partial` states covered range; `conflict` lists both candidates (card-format 23–29; SKILL.md 72–77).
- Inert display (no execution, embed, auto-fetch or hot-link) is preserved (SKILL.md 44–48; boundary §4 lines 79–88). No document claims host acceptance; this slice remains offline evidence only. Existing language (English) and terms are retained.
- The 25th-to-last/last line references above are to the working-tree files after edits; old-line quotes were read from baseline S before editing. Receipt cross-check is in `docs/engineering/tasks/交付-PF-C5-MCP-READ-01.md` §变更文件 and §逐条判据结论 C4.

## R2 note (same attempt; pure evidence)

- R1 independent audit (lead/r1-audit/PF-C5-MCP-READ-01-R1-INDEPENDENT-FINAL-AUDIT.md) returned CHANGES_REQUESTED for evidence text/readings only (no remaining P0/P1). R2 authorization (lead/C5-R2-EVIDENCE-REWORK-AUTHORIZATION.md) deadline 2026-12-20T13:45:00Z. R2 changed only evidence/manifest/receipt; both skill bytes remain as listed (SKILL.md `6e34aaff…`, card-format.md `28e2c37b…`) and `tests/c5-mcp-read.test.ts` remains 822 lines, 37512 B, SHA-256 `1a375ed90d663128c1f84feda5a5709fcd1ae258f18048fe44ecb2c26ce11489`. All line anchors in this mapping remain valid.
- R2 corrected anchors elsewhere: positive buildFixture 169, C1 470–581, C2 587–670, C3 676–822; negative makeCleanEnv 67 and refusal assertion coverage by branch (helper rows 1–4/11–12 vs RPC 5–8 vs no-root 9–10). R2's actual read-only capture (diagnostic copy, commit A/B, tree digest, old triple and A/B body distinction) is in positive.md R2, selfcheck.md R2 and manifest.json `r2`; doc_impact reconciliation is unchanged and declared = mapping = actual diff = receipt list still holds.

## Rework 01 note (same attempt)

- Lead independently ran `npm run typecheck` on frozen candidate F: exit 1, `tests/c5-mcp-read.test.ts(684,11): error TS6133: 'beta' is declared but its value is never read.` This was a real gap in the first self-check; the first candidate did not pass typecheck. Reproduced before the fix here in `c5-rework-typecheck-before.log`.
- Test-only fix: at `tests/c5-mcp-read.test.ts:684` (same line) add `assert.notEqual(beta.projectId, alpha.projectId, 'C3: same-path projects stay isolated')`. The file stays 822 lines, so every line anchor above (including C1 528–533, C2 626–651, C3 691–716/795–815) is unchanged. No product, skill or task-package text changed in rework; doc_impact reconciliation remains declared = mapping = actual diff = receipt list.
- Corrected final checks: `npm run typecheck` exit 0; targeted test exit 0 (3 pass / 0 fail / 0 skip); four-suite regressions exit 0 (109 pass / 0 fail / 0 skip); `git diff --check` exit 0; check-return exit 0. Evidence hashes are refreshed in `manifest.json` and the receipt.
