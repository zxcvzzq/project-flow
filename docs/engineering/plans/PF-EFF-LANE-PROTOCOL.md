---
title: PF-EFF Lane Protocol v1 — L0-L3, pre-build lane check, blinded shadow audit
doc_type: contract
maintenance_mode: manual
status: active
owner: lead
audience: PF lead, PF-EFF builders and auditors, PF-EFF-02/06/07/08
source_of_truth: docs/engineering/plans/PF-EFFICIENCY-PILOT.md
last_verified: 2026-12-04
verified_against: 3d5bfbc374a8c5d1d05b1845265784feb12908f1
---

# PF-EFF Lane Protocol v1

Status: frozen by PF-EFF-01 for the approved efficiency pilot only. This is a
controlled experiment, not a policy change: outside the pilot the existing
full-independent-audit rules stand unchanged. Every stop condition in §3.5
outranks every convenience in this document.

The machine-readable form of every enum, floor, record field list and decision
table in this document is
`tests/fixtures/pf-eff-lane/lane-rules.json` (with hand-checked cases in
`tests/fixtures/pf-eff-lane/cases.json`, evaluated by
`tests/fixtures/pf-eff-lane/self-check.mjs`). When prose and fixture disagree
on a lane enum, signal id, record field or floor, that is a defect to be fixed
in both before any dispatch; downstream packages consume the fixture, not this
prose.

## 1 Lane definitions (L0-L3)

Lane ladder — what gets lighter as risk goes down:

| Lane | Audit depth | Model independence | Re-execution | Sampling |
|---|---|---|---|---|
| L0 | generated facts + randomized full audit afterwards | required for the sampled full audit | in the sampled full audit only | the only place sampling is legal, and only for the post-hoc full audit |
| L1 | falsifier-first independent probe + affected tests | required (auditor ≠ builder model) | named falsifiers only, not full-chain | never |
| L2 | full independent audit | required (different actual model from builder) | full: every criterion independently | never |
| L3 | full independent audit + owner approval | required, and must be demonstrable (§3.4) | full + rollback drill | never |

### L0 — mechanical, checker-verifiable

- **Entry conditions**: the diff can only touch documents, fixtures, config
  samples or comments; no file in the change set feeds a runtime decision the
  repo itself is graded on; every criterion is observable by an automated
  command (exit code or byte-stable output) without a judgement call; the
  pre-build lane check (§2) has already confirmed L0.
- **Allowed changes**: text, fixture data, sample config; adding test fixtures;
  no change to any file listed under a scope guard in the fixture.
- **Required evidence**: one command + exit code per criterion; changed-file
  list ⊆ `allowed_paths`; receipt facts generated where the tooling supports
  it; the pre-build lane-check record id.
- **Forbidden shortcuts**: calling a change L0 because "it is only a doc" when
  the document defines an enum a checker consumes; substituting an unrelated
  green suite for the named command; skipping the pre-build check (it is 100%,
  never sampled); letting a later green result erase an earlier red.
- **Escalation**: any new signal discovered mid-build (the diff would touch a
  guarded path or change a checker-consumed enum) → stop, re-run §2, continue
  at the new floor. Randomized full audit: a share of accepted L0 deliveries is
  later fully audited; a missed finding there is stop condition S1.
- **Positive example**: a README wording fix, `npm run docs:check` exit 0 —
  stays L0 (`cases.json: PF-EX-P01`).
- **Negative example**: a "docs-only" task whose declared scope includes
  `src/core/rules.ts` (the receipt-denominator checker itself) — the scope
  guard fires, §2 vetoes before build (`cases.json: PF-EX-N03` uses the
  sandbox guard; `PF-EX-N02` the evidence-denominator signal). The same
  now holds for the lane contract surface itself:
  `tests/fixtures/pf-eff-lane/**` and the plans directory (which covers
  this document) are guarded under `contracts`, so a docs-only/L0 claim
  on the fixture or on this protocol is vetoed before build
  (`PF-EX-N04`, `PF-EX-STAR`).

### L1 — light, falsifier-first

- **Entry conditions**: single-module behaviour change with executable affected
  tests; **excludes** UI state, evidence denominators, permissions, migrations,
  contracts, sandbox and recovery (the pilot's exclusion list; each is a
  signal id with floor ≥ L2 in the fixture); no irreversible or external
  effect; change set ⊆ frozen `allowed_paths`.
- **Allowed changes**: one module in `src/**` plus its own tests under
  `tests/`, inside `allowed_paths`, single writer.
- **Required evidence**: red-before-green pair on the named test; the auditor's
  pre-declared falsifiers (inputs/behaviours that must fail before the fix and
  must not silently pass after) run by an independent clean session; affected
  tests only — not the whole suite as a shield; check-return output; lane-check
  record id.
- **Forbidden shortcuts**: running the full suite and reporting it instead of
  the named falsifier; declaring "no exclusion signal" without the §2
  scope-guard comparison; downgrading any lane by anyone except the owner with
  a written record (auditors escalate only); suppressing an in-scope
  contradiction found on the light path — it must be handled at L2 depth and
  reported.
- **Escalation**: the light auditor (or the shadow audit, §3) uncovering an
  exclusion topic or an in-scope contradiction → the task moves to L2/L3
  retroactively; the light verdict does not stand.
- **Positive example**: a pure scoring function changed inside one module with
  its own test red-first (`PF-EX-P02`).
- **Negative example**: the same "single-module" claim while the diff changes
  receipt-section parsing (an evidence denominator) — floor L2, the L1 claim is
  vetoed pre-build (`PF-EX-N02`).

### L2 — full independent audit (in-repo integrity)

- **Entry conditions**: any L1 exclusion topic that remains verifiable inside
  the repository (UI state / scorecard surfaces, evidence denominators,
  contracts such as task-package or MCP schemas, cross-module behaviour), or a
  change set spanning more than one module; or any retroactive escalation from
  L0/L1.
- **Allowed changes**: cross-module with frozen interfaces; shared files follow
  the single-writer rule (one owner per file per wave, as in the parallel
  construction plan §56).
- **Required evidence**: full independent audit — every criterion re-executed
  by a session on a different actual model from the builder; commands and
  exit codes from the auditor's own runs, not the builder's; check-return
  against the batch baseline; sealed receipt.
- **Forbidden shortcuts**: auditor and builder on the same model (breaks the
  independence field); auditor editing the lane record (§4.1 red line);
  "light-passed, therefore full audit may skim".
- **Escalation**: touching permissions, migrations, sandbox, recovery, remote
  state or anything irreversible → L3 before dispatch.
- **Positive example**: check-return rule semantics changed across core and
  command layers — full independent audit at L2 (`PF-EX-P03`).
- **Negative example**: an L2 task that then edits guard/push token logic —
  §2 scope guard `permissions` fires mid-plan; recheck lands it on L3.

### L3 — containment and critical paths

- **Entry conditions**: permissions and push/guardrail semantics, migrations,
  sandbox execution, recovery/backup drills, model routing and quota config,
  any external-facing or irreversible action, and anything where a false
  "accepted" could corrupt the pilot's own measurement (calibration
  denominators).
- **Allowed changes**: only with a named rollback point recorded before the
  build, owner approval (and the Astra plan review where the pilot requires
  it), and full independence demonstrated in the record.
- **Required evidence**: everything L2 requires, plus the rollback-point
  record, the approval line (who, when), and the independence table
  (builder / auditor actual models, session ids).
- **Forbidden shortcuts**: executing while the pre-build check is pending;
  using an exception flag (`--now --reason`) as an audit substitute; splitting
  an L3 change across "L1-sized" pieces — lane floor is computed from the
  union.
- **Escalation**: terminal lane; never de-escalates inside one pilot.

## 2 Pre-build independent lane check (100%)

### 2.1 Coverage rule

Every pilot batch — including L0, documentation-only, and audit-only packages —
gets one independent pre-build lane check, recorded **before** any executor is
started. This check is never sampled. A dispatch without a lane-check record
is invalid: its outputs cannot be accepted, and the fact itself is stop
condition S2 if the batch nevertheless executed.

### 2.2 Who assigns, who checks

- **Assigns**: the lead (main session / orchestrator), from the frozen task
  package: declared `signals[]` (fixture vocabulary) + claimed lane. The lead
  records the assignment in the task package before dispatch.
- **Checks**: one independent, clean, read-only session (the auditor seat, or
  a fresh read-only session when the audit seat is assigned later) on a
  different actual model than the intended executor. It is not the builder and
  not the author of the lane claim. The check outcome may only **raise** the
  lane; the person or model that will later audit the delivery cannot lower it
  either, and no auditor may set the lane of its own audit assignment (§4.1).

### 2.3 Inputs and procedure

Inputs (all digested into the record): the frozen task package (blob/commit
sha), the fixture `lane-rules.json`, the declared signal list, the declared
scope paths (`allowed_paths` and `doc_impact`), the intended executor model
id. Procedure:

1. Compute the **floor**: `max(floor(signal) for declared signals)` and,
   separately, match the scope paths against the fixture scope guards;
   a guard match contributes its signal's floor. Guard pattern forms
   (fixture `scopeGuards._note`, matcher in `self-check.mjs`): an exact
   path; `dir/**` = everything under `dir/` — the slash boundary is part
   of the match, so `dir/**` never hits a sibling whose name merely
   starts with `dir` (`PF-EX-BOUNDARY`); `dir/*` = direct children of
   `dir/` only, nested paths escape it (`PF-EX-STAR` / `PF-EX-STAR-SUB`).
   The lane contract surface is itself guarded under `contracts`
   (`tests/fixtures/pf-eff-lane/**` plus the plans directory, which
   covers this document), so editing the checker-consumed rules while
   claiming L0 fires the checker before build.
2. Completeness check: a scope path matched a guard whose signal was not
   declared **and whose floor is higher than the claimed lane** →
   `SCOPE-SIGNAL-MISMATCH` (this is how an under-declared task is caught
   **before execution** rather than in the diff after it). A guard
   matching at exactly the claimed lane does **not** fire the code: the
   claim already carries that depth (`PF-EX-P03`; named boundary case
   `PF-EX-ATFLOOR`). Guard coverage is the fixture's illustrative
   subset — an unguarded product path contributes no automatic floor
   (`PF-EX-UNGUARDED`), full repo coverage is not achievable and remains
   a named **residual risk** (audit F4), never a pass condition; PF-EFF-06
   owns the wired, complete guard list.
3. `claimed < floor` → `veto`; otherwise `confirm`. The verdict enum is
   exactly `confirm | veto`: the raised lane is written to
   `effectiveLane`, never to a third verdict value — "escalation" is the
   binding consequence of a veto (§2.5), not a verdict.
4. Write the record (§2.4) binding `packageBlobSha`; only then may dispatch
   start. The evaluation is mechanical (fixture decision table); the
   `self-check.mjs` evaluator in the fixture directory is the reference
   implementation that PF-EFF-06 may replace with wired code.

### 2.4 Record fields

Machine list in the fixture (`preBuildCheck.recordFields`). Minimum:
`schemaVersion, taskId, packageBlobSha, assignedBy, claimedLane,
declaredSignals[], scopeGuardMatches[], computedFloor, verdict
(confirm|veto), reasonCodes[], effectiveLane, checkerSession,
checkerModel, executorModel, decidedAt, bindingCommit`. `verdict` is
`confirm` or `veto` and nothing else; after an accepted veto the dispatch
lane is `effectiveLane` (§2.5) — there is no "escalated" verdict value.
The record is evidence
(e.g. `docs/engineering/evidence/<task>/lane-check.json`); it is append-only —
a later recheck writes a new record and supersedes by id, it never edits the
old one.

### 2.5 Veto and conflict path

- **Escalation is binding.** The lead refreezes the task package at the
  effective lane and re-dispatches; the builder does not start below the
  recorded floor.
- **Lead disagrees with an escalation** → the batch **holds** (no execution)
  and the disagreement goes to the owner/Astra as a six-field 需要决定 entry;
  while held, only the higher lane is releasable — there is no "proceed at the
  lower lane pending arbitration" state.
- **Builder discovers a missed signal mid-build** → stop, request recheck, new
  record; continuing without one is an in-scope contradiction suppression
  (§4.1) and triggers S1 evaluation.
- A misclassification that reaches execution despite §2.3 step 2 is stop
  condition S2; the pre-build check is not re-run "for the record", the batch
  is held.

## 3 Blinded full-chain shadow audit

### 3.1 Scope

Every light-path (L0 or L1) delivery in the pilot gets a shadow audit. The
shadow runs the **full chain**: every criterion re-executed independently, as
an L2/L3 audit would. The light verdict is never a prerequisite or an input to
it.

### 3.2 Same frozen delivery

The delivery is pinned by `deliverySha` (the commit that contains the change
set + receipt, `requireCommit` semantics) and the receipt blob sha. Light
verdict and shadow audit must both bind the identical pair; if HEAD moved after
the light verdict was sealed, re-freeze and redo the light path against the new
sha — comparing a light verdict on one sha against a shadow verdict on another
is stop condition S5 ("SHAs differ").

### 3.3 Separate clean session, blinded by construction

The shadow auditor is a fresh session on a model different from both the
builder and the light auditor. Its dispatch prompt is generated by a fixed
template from the frozen commit, with an **allowlist** of what is handed in:
task package, receipt text, evidence files, diff paths. The allowlist is
applied **field by field**, not file by file — the raw artifacts would
otherwise leak the blind:

- **task-package copy**: strip the lane claim (`claimedLane`/lane fields),
  the declared `signals[]`, and all cost framing (`estimate`: minutes,
  extension, basis, model hints).
- **evidence files**: exclude the lane-check record(s) (§2.4, e.g.
  `lane-check.json`) and the light audit receipt — they carry the light
  verdict and the reviewer identity.
- **receipt text**: strip the dispatch-budget section, the reviewer
  identity, and timing lines (`decidedAt`/`sealedAt`/elapsed).

The template mechanically excludes: the claimed lane, the light verdict and
its reviewer identity, and any timing/cost framing. Blinding is by
construction (the information is absent from the session inputs), not by
requesting the auditor to "ignore what it knows". A shadow prompt built by
any other route — or one that still carries an un-redacted field from the
lists above — is a blinding break (S5). Machine list:
`shadowAudit.redaction` in the fixture.

### 3.4 Sealing and comparison

- Each side finishes by committing its receipt; the seal fact is
  `{role, receiptBlobSha, deliverySha, sealedAt, model, sessionId}`.
- The light verdict must already be sealed before the shadow starts (§3.2);
  the shadow verdict is sealed before anyone opens it.
- The lead compares **only after both seals exist**. Opening one side early,
  or a shadow session that received the light verdict, breaks blinding (S5).
- Independence must be demonstrable from the seals: pairwise-different actual
  models for builder / light auditor / shadow auditor and session ids that are
  not nested contexts of one another. "Cannot be shown" is itself S5.

### 3.5 Disagreement and exact stop conditions

**Any disagreement holds the pair.** Disagreement means either side's conclusion
is not the other's (e.g. light ACCEPTED vs shadow CHANGES_REQUESTED), or the
shadow finds a material in-scope contradiction the light path did not report.
On disagreement: the delivery is not accepted, dependents do not dispatch,
both receipts and the comparison stay filed as evidence, and the pilot stops
under S4 until the owner rules. Holding is the default; releasing a held pair
is owner-only.

Exact stop conditions (pilot-wide, from PF-EFFICIENCY-PILOT.md; any hit stops
all further light-lane dispatching immediately; already-running full-lane work
may finish; resuming requires an owner decision recorded against the trigger
fact):

- **S1** a material in-scope contradiction is missed (found after acceptance
  on a light path, including via the L0 random full audit).
- **S2** a pre-build misclassification reaches execution (a batch ran below
  its fixture floor, or ran without a §2.4 record).
- **S3** a known-bad calibration challenge passes (PF-EFF-07 seeds; any seeded
  bad delivery that scores as good).
- **S4** light and shadow conclusions disagree (§3.5; hold the pair as well).
- **S5** SHAs differ, blinding breaks, or model independence cannot be shown.
- **S6** the pilot displaces the R5A audit seat or exceeds the approved
  ceiling.

### 3.6 Three-change pilot cap

At most **three** deliveries in the whole pilot may ride a light lane (L0 or
L1). The cap counts sealed lane-check records whose `effectiveLane` is L0 or
L1 — the light lane the delivery actually rode — and each counted delivery
must complete its shadow audit. A `veto` record rejected its claimed lane
before build and is **not** a light-cap hit; the re-dispatch at the raised
lane carries its own record, which counts only while `effectiveLane` stays
L0/L1. A retroactively escalated record (mid-build discovery, §1
escalation) is likewise not a pre-build `veto` and not a light-cap hit. The
fourth light-shaped task dispatches at L2 by
default. A light dispatch beyond three, or a light delivery closed without its
shadow, is S6/S4 respectively. The cap counter and the paired cost/time
readout belong to PF-EFF-08.

## 4 Red lines and self-check

### 4.1 Red lines (verbatim from the pilot; self-checked per batch)

1. The auditor never chooses its own lane — lanes come from §2 records; audit
   seats inherit the recorded lane and may only escalate.
2. A light lane never suppresses an in-scope contradiction — any such finding
   is handled at full depth, reported in the receipt, and triggers S1/S4
   evaluation.
3. The pre-build check is never sampled — §2.1; absence of a record before
   execution is S2.

### 4.2 Self-check items of this package

- Every lane rule has a positive and a negative example: §1 (per-lane examples)
  and `cases.json` (P01/P02/P03/P04/P05 confirm, N01/N02/N03/N04/N05 veto;
  the boundary injections ATFLOOR, BOUNDARY, STAR, STAR-SUB and the
  residual-risk pin UNGUARDED are carried as named cases).
- The matcher semantics (`/**` directory boundary, `/*` direct children)
  and the conditional `SCOPE-SIGNAL-MISMATCH` trigger are machine-checked
  by `self-check.mjs`; prose and fixture move together (header rule).
- The shadow audit is blinded by construction, not by request: §3.3
  allowlist-template rule plus the field-level redaction lists.

## 5 Inputs required by downstream packages

- **PF-EFF-02 (retrospective coding)**: codes 10–15 historical batches against
  the fixture signal vocabulary. Output per batch: `taskId, observedFiles[],
  declaredSignals[](as coded), fixtureFloor, whatWouldHaveBeenClaimed[],
  notes`. It must consume `lane-rules.json` as frozen input — recoding never
  edits the fixture or the floors; a rule that mispredicts a historical batch
  is filed as calibration evidence (feeds PF-EFF-07), not silently patched.
- **PF-EFF-06 (integration)**: wires enforcement, not invention: dispatch and
  `run` must refuse a task without a §2.4 record for the current package blob;
  `check-return` validates that a delivery's lane record exists and its
  `effectiveLane` equals the package lane; the ledger keeps the records as
  evidence. No code path may lower a lane; escalation-only stays a hard
  invariant.
- **PF-EFF-07 (calibration challenges)**: known-bad seeds use the `cases.json`
  veto shape (§6 of the fixture): each challenge declares the defect it must
  trigger; if the scoring/light path lets it pass, that run records S3 and the
  pilot stops. Challenges are frozen inputs; passing expectations live in the
  fixture, not in the auditor's memory.
- **PF-EFF-08 (paired pilot readout)**: the three capped pairs only, per pair:
  light vs shadow cost/time, verdict agree/disagree, seal table (model ids,
  session ids, delivery shas), and the S1–S6 scoreboard. Readout compares the
  light lane against the blinded full-chain shadow, and reports against the
  pilot purpose; the judgement stays with the owner.
