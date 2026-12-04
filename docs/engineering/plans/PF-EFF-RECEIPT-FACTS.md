# PF-EFF-RECEIPT-FACTS — delivery-fact schema and committed-blob sealing

Status: implemented by PF-EFF-05 (2026-12-04), amended by PF-EFF-05-FIX
(2026-12-04, section-removal bypass + dedup — see below). Integration into `run`/`dispatch`
is PF-EFF-06 and is **not** part of this contract yet.

## Why

RF-1 and R4 both failed on receipt/blob mismatch: the reviewer trusted a
receipt whose committed blob did not match the delivered tree, and the old
check-return (CR/DOC rules only) passed it because nothing compares declared
facts against git reality. This package makes the check factual: pure
extraction plus deterministic comparison against committed blobs and the real
diff. It never invokes a model, never re-runs the suite, and never guesses a
value.

## Fact section

A receipt may seal itself by adding a level-2 section titled `## 交付事实`
(alias `## Delivery facts`) holding exactly one fenced ```json block:

```json
{
  "base": "<batch baseline commit, 7-64 hex>",
  "head": "<commit the facts were measured at, 7-64 hex>",
  "changedCount": <integer >= 0>,
  "commands": [
    { "command": "<exact command line>", "exitCode": <0..255>,
      "total": <int?>, "passed": <int?>, "failed": <int?> }
  ],
  "evidence": [
    { "path": "<repo-relative posix path>", "blob": "<40-64 hex>" }
  ]
}
```

Rules of the schema (parser: `extractDeliveryFacts` in `src/core/receipt.ts`):

- **Opt-in.** A receipt without the section is a legacy receipt; no FACT rule
  fires and existing behaviour is byte-for-byte unchanged. Since
  PF-EFF-05-FIX "without the section" is judged against the committed blob as
  well: a receipt whose working copy deleted a section still sealed at HEAD is
  not legacy — it fails FACT-02 (see the fix section below).
- **Never guessed.** A missing field, a non-hex commit, a non-integer count, an
  out-of-range exit code or an unsafe path becomes an explicit issue naming the
  field, and the corresponding value stays undefined. Unknown top-level fields
  are issues, not ignored input.
- **Chronology is not contradiction.** The same `command` may appear several
  times with different `exitCode`s (red run before green run); entries are kept
  in order. A contradiction is an internally impossible claim, e.g.
  `passed + failed > total`, or the same evidence path declared with two
  different blobs (every entry for that path, repeats included, is dropped).
- **Repeated identical evidence entries are deduplicated deterministically**
  (PF-EFF-05-FIX C3): identical repeats collapse into the first occurrence, a
  blob-carrying repeat merges into the first position and a repeat that only
  drops a blob the kept entry already carries is collapsed as redundant.
  Unique entries keep their order unchanged; deduplication never invents a
  value and downstream FACT-05 checks fire once per collapsed entry.
- **The receipt never declares its own blob hash** — that is self-referential
  (the blob contains the hash). Sealing works by comparison instead (below).
- `changedCount` counts the delivered changed paths **excluding the receipt
  file itself** (the declaration carrier).

## Verification rules (command layer of `check-return`, errors only, exit 1)

| Rule | Check | Finding content |
|---|---|---|
| FACT-01 | Block shape: valid JSON object, required fields present, typed, ranges legal, no internal contradiction | one error per parser issue, with the block line |
| FACT-02 | **Committed-blob sealing.** Receipt must exist at `HEAD:<rel-path>`; `git hash-object <working copy>` must equal that blob. On drift the **committed blob is authoritative** and remaining rules re-parse it; on "not committed" no other FACT rule runs (a working-tree-only receipt is never trusted). Opt-in detection reads the committed copy too (PF-EFF-05-FIX): a working copy that deleted a `## 交付事实` section sealed at HEAD fails FACT-02 naming both blobs, and the remaining rules run against the committed copy — a receipt is legacy only when the committed blob holds no section either | names HEAD sha and both blob hashes |
| FACT-03 | **Freshness.** `facts.head` must resolve and be an ancestor-or-equal of current HEAD, and the commit range `facts.head..HEAD` may only touch the receipt file itself (receipt-only sealing commit). `verified_against` must be a commit hash that prefixes `facts.head` or current HEAD. `facts.base` must resolve and equal the commit `--base` resolves to | names the exact commits/paths |
| FACT-04 | **Counts.** `changedCount` must equal the deduplicated `## 变更文件` list (receipt excluded) and the actual `--base` diff size | names both counts |
| FACT-05 | **Evidence.** Every `criteria[].evidence` path must appear in the facts evidence list; every declared evidence path must be committed at HEAD; a declared blob must equal the committed blob; the working tree copy must not drift from its committed blob | names the path and hashes |

Without `--base`, FACT-04 cannot compare against a real diff: that is a stderr
warning (limited scope), not a finding; FACT-02/03/05 still run because they
need only the repository.

## Sealing procedure for a builder

1. Commit implementation + tests + docs + evidence (D1).
2. Write the receipt: `facts.head` = D1, evidence blobs from
   `git rev-parse HEAD:<path>`, `changedCount` = delivered paths without the
   receipt; `verified_against` = D1.
3. Commit the receipt alone (D2). `facts.head..HEAD` then touches only the
   receipt, which FACT-03 accepts.
4. Run `flow check-return --base=<batch baseline>` — the committed blob, the
   head chain and the diff are all verifiable at D2 without self-reference.

Any commit after D2 that touches a non-receipt path makes the receipt stale by
design; re-seal instead of editing the working tree against the committed blob
(the red line).

## PF-EFF-05-FIX: the section-removal bypass (closed 2026-12-04)

PF-EFF-05 audit AUD-01 (P1, evidence varF) reproduced a real bypass: the
committed receipt blob at HEAD contained `## 交付事实`, and deleting that
section from the working-tree copy made `check-return` exit 0 with zero FACT
findings — the opt-in detection read only the working copy, so the removal
doubled as an opt-out switch. This violated the sealing red line ("the
committed blob is authoritative").

Current contract:

- Opt-in detection reads **both** copies. Working copy without the section →
  parse the committed blob: no section there either → legacy, silent (F2
  unchanged). Section sealed at HEAD → `FACT-02 "section-removal bypass"`
  names the working hash and the committed blob hash, and FACT-01/03/04/05
  continue against the committed copy (fixture F14a/F14b).
- Committed blob exists but its front matter does not parse while the working
  copy drifted away from it → fail closed with FACT-02 (the fact that was
  once sealed can no longer be disproven from the working copy alone).
- A committed receipt without any section is still untouched by the layer,
  so legacy deliveries stay byte-for-byte valid.
- FACT-05's "exists in the working tree but is not committed" branch has its
  own fixture F15 (committed receipt, worktree-only evidence, exact message
  asserted, no FACT-02 short-circuit); the F9 name was corrected because its
  old sub-case (b) only proved the FACT-02 short-circuit (AUD-02, P2).
- Identical repeated evidence entries collapse in `extractDeliveryFacts`
  before the FACT rules run, so FACT-05 fires once per unique entry and
  first-occurrence order is preserved (fixtures: core dedup tests + F16).

Known boundary (not a working-tree bypass, deliberately not closed here):
committing a *new* receipt-only revision that strips the section does make the
committed copy section-less, i.e. opt-out by advancing HEAD. That is the
sanctioned re-seal channel's dual use; binding review verdicts to a specific
sealed blob is PF-EFF-06 wiring work (delivery `requireCommit` already pins
the reviewed blob against the delivery commit).

## Non-goals

- No automatic rewriting or generation of the facts block (PF-EFF-06, together
  with capture in the runner ledgers PF-EFF-04).
- `src/core/rules.ts`, `src/cli.ts`, `src/commands/run.ts`,
  `src/commands/dispatch.ts` are untouched; the help text still advertises
  "11 rules" until PF-EFF-06 owns that single writer.
- No change to the audit lane or model routing.
