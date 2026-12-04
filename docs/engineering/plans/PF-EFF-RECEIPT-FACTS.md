# PF-EFF-RECEIPT-FACTS — delivery-fact schema and committed-blob sealing

Status: implemented by PF-EFF-05 (2026-12-04). Integration into `run`/`dispatch`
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
  fires and existing behaviour is byte-for-byte unchanged.
- **Never guessed.** A missing field, a non-hex commit, a non-integer count, an
  out-of-range exit code or an unsafe path becomes an explicit issue naming the
  field, and the corresponding value stays undefined. Unknown top-level fields
  are issues, not ignored input.
- **Chronology is not contradiction.** The same `command` may appear several
  times with different `exitCode`s (red run before green run); entries are kept
  in order. A contradiction is an internally impossible claim, e.g.
  `passed + failed > total`, or the same evidence path declared with two
  different blobs (both entries are dropped).
- **The receipt never declares its own blob hash** — that is self-referential
  (the blob contains the hash). Sealing works by comparison instead (below).
- `changedCount` counts the delivered changed paths **excluding the receipt
  file itself** (the declaration carrier).

## Verification rules (command layer of `check-return`, errors only, exit 1)

| Rule | Check | Finding content |
|---|---|---|
| FACT-01 | Block shape: valid JSON object, required fields present, typed, ranges legal, no internal contradiction | one error per parser issue, with the block line |
| FACT-02 | **Committed-blob sealing.** Receipt must exist at `HEAD:<rel-path>`; `git hash-object <working copy>` must equal that blob. On drift the **committed blob is authoritative** and remaining rules re-parse it; on "not committed" no other FACT rule runs (a working-tree-only receipt is never trusted) | names HEAD sha and both blob hashes |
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

## Non-goals

- No automatic rewriting or generation of the facts block (PF-EFF-06, together
  with capture in the runner ledgers PF-EFF-04).
- `src/core/rules.ts`, `src/cli.ts`, `src/commands/run.ts`,
  `src/commands/dispatch.ts` are untouched; the help text still advertises
  "11 rules" until PF-EFF-06 owns that single writer.
- No change to the audit lane or model routing.
