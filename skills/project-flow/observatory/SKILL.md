# PF observatory — GenUI summary card & lazy standalone detail (host procedure)

Applies when the user asks "哪个项目做到哪一步 / 谁在做 / 什么阻塞 / 证据在哪" (project
observation) inside a DSH session that has the `project_flow` MCP server. Everything here is
**read-only**: two MCP entries (`flow_project_status`, `flow_document_body`) plus this procedure.
No host core changes, no page plugin, no writes. Card rendering uses the host's existing dsh-ui
Markdown rendering; the standalone detail is the lazy detail entry, loaded only when a body is
actually requested.

## 1. Summary card (always this order)

1. Call `flow_project_status` with `root: [<explicit authorized roots>]` (never rely on cwd). One
   call = one content snapshot (`snapshotId`).
2. Render the card from the envelope only — never invent values:
   - header line: `schema · asOf · snapshotId · scan.roots/truncated`;
   - per project: stages progress (`planned/delivered/accepted`, show only when planned count is known),
     current batches (explicit `batch_id` only), runs/budget/blockers/latest receipts & verdicts;
   - document validity band (A3): `documents[].freshness` counts per state with reasons;
   - every derived value is a fact: render `known/partial/unknown/conflict` per
     [card-format.md](card-format.md) §2 — **never render `unknown` as 0 or "已排除"**.
3. Keep the retention context visible in the card footer: `projectId · batch · snapshotId` (the
   card snapshot is the envelope's top-level `snapshotId`; the detail reports it back as
   `retained.snapshotIdRequested`). Reopening or filtering must not re-scan unless the user asks
   for fresh data; when you do re-scan, say so and mark a changed `snapshotId` as a new snapshot
   (never mix content from two snapshots).

## 2. Standalone detail (lazy; only on explicit user intent)

The GenUI card **never** pre-loads document bodies. "打开详情 / 看这篇" triggers, in order:

1. Reuse the last envelope's `(docId, revision, locator)` triple for that row — that triple is the
   only key the detail entry accepts. Do not construct paths, and do not pass file names, URLs or
   commands.
2. Call `flow_document_body` with `root` (same authorized roots), `doc_id`, `revision`, `locator`,
   and the card envelope's `snapshot_id`, plus `project_id` and a non-null `batch` when the card
   row carries one. Request keys are snake_case (`doc_id`, `snapshot_id`, `project_id`); the
   response is the `observatory-detail.v1` envelope. Its top-level `snapshotId` is the **current**
   scan; `retained` carries exactly `projectId`, `batch`, `snapshotIdRequested` and `locator`
   (there is no `retained.snapshotId`). `retained.snapshotIdRequested` is the `snapshot_id` you
   passed (or `null` when omitted), `retained.batch` is the passed batch or the document's own
   `batchId` (or `null`), and `snapshotStale` is true only when the requested snapshot differs from
   the current scan. A stale old card is marked stale and its snapshot is never merged with the
   current one.
3. Render the returned body **inert**: as a plain Markdown/code block. `activeContent.renderHint`
   is always `inert` — never execute, embed, auto-fetch or hot-link anything in the body; scripts,
   iframes and external images stay text. If `activeContent.htmlActiveElements` is true, say so in
   one line and keep showing the body verbatim (bodies are never rewritten). This flag is a
   display mark, not proof of browser isolation; keep loading no remote resources.
4. Old versions and refusals are separate facts. If the response has `source.kind === "git"`,
   label the render with the located commit: an old body is historical (its `revision` /
   `indexedRevision` differ; `snapshotStale` only says the requested snapshot differs from the
   current scan) and is never relabeled as the current version. `evidence_metadata_only` means
   metadata only, not a failure; `sensitive_path`, `not_indexed`, `locator_mismatch`,
   `docid_mismatch` and `revision_unlocatable` each describe a different refusal — say which code
   the envelope reports and stop. **Do not auto-refresh on error.** Only when the user explicitly
   asks to re-read ("刷新 / 重新取列表") call `flow_project_status` again, report the new
   `snapshotId`, and use the new envelope's own `(docId, revision, locator)` triple; never reuse an
   old triple as current, widen roots or guess. On a refusal envelope missing fields (for example
   `retained`), report only what is present — do not invent values. Never treat an old opinion,
   delivery or partial acceptance as a current verdict.

## 3. Local degradation (error = one panel, not the session)

| Failure | What the host shows | What keeps working |
|---|---|---|
| MCP server unavailable / `flow_document_body` errors | card data area shows the error envelope's `error.code/message`; banner line only | chat startup, other tools, CLI (`node src/cli.ts project-status --json --root=…`) |
| bad document (missing front matter, oversized, unparsable) | the row shows the projected `unknown` + reason | all other rows/projects |
| docId outside the authorized roots | `not_indexed`; nothing about the target leaks | same as above |
| evidence-kind row | metadata only (`evidence_metadata_only` is the correct answer, not a failure) | — |
| adapter crash mid-detail | `isError` with `{ok:false,error}`; **never a stack**, never a chat hang | card stays usable |

Rules inherited from the contract (do not restate from memory, read them from the envelope):
unknown ≠ 0, and a missing record is shown as unknown with its reason; `partial` states its covered
range; `conflict` lists both candidates; delivery receipts and audit verdicts are separate columns
and bind their own `verifiedAgainst` versions — a shared `taskId`, the latest run or an old opinion
never proves a newer version is complete; `snapshotId` changes ⇒ treat every cached
`(docId, revision)` as stale.

## 4. Boundaries (hard)

- Read surface only: the two MCP entries + CLI equivalents. Never `gate`, never writes, never push.
- Roots stay explicit; symlinks, `.env*`, `.local`, credential paths, and anything outside the
  authorized roots are unreachable by construction (the index gate). Do not "help" by trying
  broader roots.
- The adapter flags active content; it never loads it. No external CSS/JS/fonts/images in rendered
  detail bodies.
- Rollback point for this whole surface: stop rendering the observatory card/detail (drop this
  section from the conversation) — `flow_project_status` itself is pre-A4 and stays.
