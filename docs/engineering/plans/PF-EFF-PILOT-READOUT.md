---
title: PF-EFF-08 paired pilot readout and shadow-audit protocol
doc_type: contract
maintenance_mode: manual
status: active
owner: lead
audience: PF lead, PF-EFF builders and auditors, pilot operators
source_of_truth: docs/engineering/plans/PF-EFFICIENCY-PILOT.md
last_verified: 2026-12-05
verified_against: b20cc10b6006f42c955bebb1a8a2130e399d34e7
---

# PF-EFF-08 paired pilot readout and shadow-audit protocol

Status: frozen by PF-EFF-08 for the approved efficiency pilot only. This is the
measurement contract for the paired light-vs-blinded-shadow readout. It does
not change lane definitions, routing, or audit policy outside the pilot.

**Zero real pilot pairs have been observed.** Everything executable in this
package is a **synthetic dry-run** over hand-built fixture records. The
synthetic dry-run is **not** evidence of pilot efficacy. No product code, no
push, no gate.

Machine-readable forms (prose and fixtures move together; when they disagree
that is a defect to fix in both before any real pilot dispatch):

| Concern | Fixture |
|---|---|
| Eligibility, assignment, pre-build check fields | `tests/fixtures/pf-eff-pilot/assignment.json` |
| Paired light-vs-shadow protocol (S1–S6 map) | `tests/fixtures/pf-eff-pilot/pair-protocol.json` |
| Deterministic readout | `tests/fixtures/pf-eff-pilot/readout.mjs` |
| Synthetic dry-run records | `tests/fixtures/pf-eff-pilot/dry-run/**` |
| Negative cases + assertion runner | `tests/fixtures/pf-eff-pilot/negative/**` |

## 1 Pilot eligibility and lane-assignment records

### 1.1 Eligibility (who may ride a light lane)

A change is **eligible** for a light pilot slot only when **all** of the
following hold:

1. **Risk tier**: the claimed and effective lane is **L0 or L1**. L2 and L3
   changes are **excluded** from the light pilot and keep the existing
   full-independence rules.
2. **Exclusion topics absent**: the change set hits none of the L1 exclusion
   topics (UI state, evidence denominators, permissions, migrations,
   contracts, sandbox, recovery) and none of the L3 containment topics.
3. **Protected paths untouched**: the declared `allowed_paths` and the real
   diff avoid protected paths (task packages, lane fixtures, scorecard
   denominators, models/routing config, guard/push tokens). A protected-path
   hit forces at least L2/L3 and is not a light-slot candidate.
4. **Pre-build check exists**: a sealed independent pre-build lane-check
   record (§1.3) exists **before** any executor starts.
5. **Cap remaining**: the pilot light cap is **at most three** deliveries
   whose `effectiveLane` is L0 or L1 (lane protocol §3.6). The fourth
   light-shaped task dispatches at L2 by default. Since PF-EFF-08-FIX the
   readout counts this cap from **record facts** (`eligible=true ∧
   effectiveLane ∈ {L0,L1}`); the per-record `lightCapHit` flag is illustrative
   and ignored — flag-based counting was the audit's P1 fail-open (a fourth
   eligible record with `lightCapHit=false` slipped past the cap).
   Since PF-EFF-08-FIX2 the **envelope is validated too**: when
   `--assignment` is given, `cap` must be present and a finite non-negative
   number. A missing cap, a non-number cap (string/boolean/null),
   NaN/Infinity, or a negative cap fails closed (exit 2, one single-line JSON
   error naming `assignment.cap`) — it is never treated as "cap unset" (that
   fallback was the audit's F-02: with `cap: "3"` or no `cap` key, a fourth
   eligible L0/L1 record exited 0).

A `veto` record that raised a claim to L2/L3 is **not** a light-cap hit. A
mid-build retroactive escalation is likewise not a pre-build veto and not a
light-cap hit.

### 1.2 Who assigns, who may escalate

- **The lead assigns the lane before build**, from the frozen task package
  (declared signals + claimed lane), and records the assignment before
  dispatch.
- **The auditor may only escalate.** No auditor sets or lowers the lane of
  its own audit assignment. An escalation is binding: the lead refreezes at
  the effective lane or the batch holds.
- A dispatch without a pre-build check record is invalid (stop condition S2
  if it nevertheless executed).

### 1.3 Independent pre-build check fields

The lane-check record is append-only evidence (new record supersedes by id;
old records are never edited). Minimum fields (machine list in
`assignment.json` / lane fixture `preBuildCheck.recordFields`):

`schemaVersion, taskId, packageBlobSha, assignedBy, claimedLane,
declaredSignals[], scopeGuardMatches[], computedFloor, verdict
(confirm|veto), reasonCodes[], effectiveLane, checkerSession,
checkerModel, executorModel, decidedAt, bindingCommit`

This list is exactly **16 fields** (correcting the PF-EFF-08 receipt, which
miscounted 17; the machine lists in `assignment.json`, the lane fixture
`lane-rules.json` and `readout.mjs` all agree on 16). Since PF-EFF-08-FIX the
readout **fails closed** on assignment records: a record missing any of these
fields, or whose fixture-declared field list drifts from this frozen set, is
rejected with a single-line JSON error (exit 2) — never counted.

- `verdict` is exactly `confirm` or `veto`.
- After an accepted veto the dispatch lane is `effectiveLane`.
- Checker must be an independent clean read-only session whose actual model
  differs from the intended executor; it is not the lane author.

### 1.4 Assignment fixture

`tests/fixtures/pf-eff-pilot/assignment.json` is the machine-readable
assignment fixture: eligibility rules, cap, exclusion topics, protected
paths, pre-build field list, assignment rule, and synthetic
assignment records used only for the dry-run: **three light-cap records plus
one veto example** (ASG-01/02/04 occupy the cap; ASG-03 is the pre-build veto
at L2 — four records total; correcting the earlier "three records" wording).
Real pilot assignments are
recorded in the same shape and must never be mixed into the synthetic
directory without a `syntheticDryRun` flag.

## 2 Paired light-vs-shadow protocol

Every sealed L0/L1 delivery in the pilot is audited **twice** from the same
frozen delivery: once on the light path, once on a blinded full-chain shadow.
Machine form: `tests/fixtures/pf-eff-pilot/pair-protocol.json`.

### 2.1 Same frozen delivery SHA and receipt blob

Light and shadow both bind the identical pair `{deliverySha, receiptBlobSha}`.
If HEAD moved after the light verdict was sealed, re-freeze and redo the light
path. Comparing verdicts across different SHAs is stop condition **S5**.

### 2.2 Separate clean sessions

Three pairwise-distinct actual models and non-nested sessions:

| Role | Sees | Must not see |
|---|---|---|
| Builder | task package + allowed paths | — |
| Light auditor | light falsifier list, affected tests, receipt, diff paths | shadow conclusion or identity |
| Shadow auditor | full chain (task package copy, receipt text, evidence, diff) | lane claim, light verdict, light reviewer identity, timing/cost framing |

**Light allowlist (lead decision recorded by PF-EFF-08-FIX C4):** the light
auditor may see the falsifier list, the named affected tests, the delivery
**receipt text** and the **diff paths** — that is the complete allowlist, and
nothing about the shadow leg. The machine list `sessions.light.sees` in
`pair-protocol.json` is authoritative; prose must not restate it as
"falsifier + affected tests only" (the PF-EFF-08 receipt and §2.3 understated
it that way).

Blinding is **by construction** (allowlist template + field-level redaction),
not by asking the auditor to ignore what it knows. A shadow prompt that still
carries an un-redacted lane/light/timing field is a blinding break (**S5**).

### 2.3 Light falsifier vs shadow full chain

- **Light**: falsifier-first independent probe plus the named affected tests,
  the delivery receipt text and the diff paths (§2.2 allowlist; the "only"
  wording from PF-EFF-08 understated this and is retired). A full suite run
  may not substitute for the named falsifier.
- **Shadow**: full chain — every criterion re-executed independently, as an
  L2/L3 audit would. The light verdict is never an input to the shadow.

### 2.4 Sealing and comparison

Each side finishes by committing its receipt. The seal fact is
`{role, receiptBlobSha, deliverySha, sealedAt, model, sessionId}`.

Since PF-EFF-08-FIX C2 these facts are **machine-checkable in the pair
record**: every sealed leg carries its own `{deliverySha, receiptBlobSha}` and
the readout requires each sealed leg to equal the pair-level binding
(equivalently light = shadow). A leg bound to a different SHA/blob is an
**S5** fact in the report; a sealed leg without these facts is rejected
fail-closed (exit 2). Before the fix the leg schema did not require them at
all, so the cross-seal branch could never fire — mismatches passed silently.

1. Light verdict is sealed **before** the shadow starts.
2. Shadow verdict is sealed **before** anyone opens it.
3. The lead compares **only after both seals exist**.
4. Opening one side early, or feeding the shadow the light verdict, breaks
   blinding (**S5**). A sealed shadow without a sealed light leg is the
   mechanically visible form of this inversion: it fails closed (exit 2,
   PF-EFF-08-FIX C3), it is never silently dropped.
5. Independence must be demonstrable from the seals: pairwise-different
   models for builder / light / shadow, and session ids that are not nested
   contexts. "Cannot be shown" is itself **S5**. Since PF-EFF-08-FIX C3 the
   readout enforces this from the records: via the pair's `assignmentId` it
   resolves the pre-build record's `executorModel` (builder) and
   `checkerModel` (checker) and requires **all four models — builder,
   checker, light, shadow — pairwise distinct**; any collision is **S5**.

### 2.5 Disagreement holds the pair; light without shadow is invalid

- **Any disagreement holds the pair** (light conclusion ≠ shadow conclusion,
  or the shadow finds a material in-scope contradiction the light path did
  not report). The delivery is not accepted, dependents do not dispatch, both
  receipts and the comparison stay filed, and the pilot stops under **S4**
  until the owner rules. Releasing a held pair is owner-only.
- **A light result without a shadow result is invalid.** It does not count as
  a completed pair, does not close the light-cap slot, and cannot support an
  efficiency claim. Attempted ≠ completed.

### 2.6 Map to S1–S6

| Stop condition | Trigger in the paired protocol |
|---|---|
| **S1** material in-scope contradiction missed | Shadow (or L0 random full audit) finds a material defect the light path did not report after a light acceptance; since PF-EFF-08-FIX C3 the readout counts **only** defects with `material=true` — a non-material P3 miss stays a report fact, not a stop condition. Since PF-EFF-08-FIX2 C2 `material` is a **required strictly-boolean** field on every defect of a sealed leg: `"true"`/`"false"` strings, numbers, `null` or an absent material fail closed (exit 2, naming the field) and can never masquerade as a non-material miss (audit F-03: a string `"true"` counted as `false` and bypassed S1); `material` is never coerced with `Boolean()` |
| **S2** pre-build misclassification reached execution | A batch ran below its fixture floor or without a §1.3 record |
| **S3** known-bad calibration challenge passes | A PF-EFF-07 seeded bad delivery scores as good (calibration arm; not produced by pair records alone) |
| **S4** light and shadow conclusions disagree | Verdict mismatch or shadow-only material finding; **hold the pair** |
| **S5** SHAs differ, blinding breaks, or model independence cannot be shown | `deliverySha`/`receiptBlobSha` mismatch across seals (§2.4, machine-checked per leg since PF-EFF-08-FIX); un-redacted shadow input; non-distinct models/sessions — including builder/checker model collisions resolved via `assignmentId` |
| **S6** pilot displaces R5A seat or exceeds the approved ceiling | Light-cap exceeded (more than three `effectiveLane` L0/L1, counted from record facts — `lightCapHit` flags ignored, PF-EFF-08-FIX C1) or the pilot displaces the R5A audit seat. Since PF-EFF-08-FIX2 C1 an invalid `assignment.cap` envelope (missing / non-number / NaN / Infinity / negative) fails closed **before** the cap-exceeded arithmetic, so a negative cap is rejected as a malformed field, not by an accidental `count > -1` |

Any hit stops further light-lane dispatching immediately. Already-running
full-lane work may finish. Resuming requires an owner decision recorded
against the trigger fact.

## 3 Deterministic readout

### 3.1 Script

```bash
node tests/fixtures/pf-eff-pilot/readout.mjs \
  --pairs=tests/fixtures/pf-eff-pilot/dry-run/pairs.json \
  [--agent-runs=tests/fixtures/pf-eff-pilot/dry-run/agent-runs.jsonl] \
  [--quota=tests/fixtures/pf-eff-pilot/dry-run/quota.jsonl] \
  [--assignment=tests/fixtures/pf-eff-pilot/assignment.json] \
  [--pretty]
```

- Read-only, no dependencies, deterministic: identical input produces
  byte-identical output.
- Consumes pair records and, when given, existing `agent-runs.jsonl` /
  `quota.jsonl` rows (same field names as the runner ledgers).
- **Malformed or incomplete records fail closed**: one single-line JSON error
  (`{"schemaVersion":1,"ok":false,"error":"..."}`), exit 2, no stack trace,
  no partial report.
- **Assignment records are validated in full** (PF-EFF-08-FIX C1): every
  record needs all 16 §1.3 fields with sane types, `assignedBy = lead`,
  `verdict ∈ {confirm, veto}`, a lane-valid `effectiveLane`, `eligible` as a
  boolean, and `eligible=true` only inside `{L0,L1}`; more eligible L0/L1
  records than the cap is an error too (counted from record facts, not from
  any `lightCapHit` flag).
- **Pair↔assignment referential integrity** (PF-EFF-08-FIX C2/C3): each pair
  must name an existing `assignmentId` (and its `taskId` must match), sealed
  legs must carry seal facts, and a sealed shadow without a sealed light fails
  closed.
- **Assignment envelope fail-closed** (PF-EFF-08-FIX2 C1): with
  `--assignment`, `cap` is a required finite non-negative number; missing,
  string/boolean/null, NaN/Infinity and negative caps each exit 2 with a
  single-line error naming `assignment.cap`, before any cap arithmetic.
- **Defect material fail-closed** (PF-EFF-08-FIX2 C2): every defect on a
  sealed leg must carry `material` as an explicit boolean; absence or a
  non-boolean type exits 2 naming the field. A real boolean `true` still
  trips S1 and `false` stays a report fact — the type check must not change
  scoreboard semantics.
- **Negative cases**: `node tests/fixtures/pf-eff-pilot/negative/run.mjs`
  asserts all of the above on frozen scenarios (twenty exit-2 forms; four
  exit-0 scoreboard facts, 24 cases). Expectations there are deliberately
  frozen — a negative case must not be weakened to make code pass.
- **Do not impute missing values.** A missing metric denominator or timing
  sample is reported as `null` / `unknown`, never filled with `0` or a
  default.
- Exit 0 when the readout completes (whether or not pairs agree); exit 2 on
  invalid input. Pair disagreement is a **fact in the report**, not a script
  error.

### 3.2 Metrics (every rate has an explicit denominator)

| Metric | Definition |
|---|---|
| eligible | Assignment records with `eligible=true` and `effectiveLane` in `{L0,L1}` (light-cap candidates); the S6 cap is counted from this record fact — caller-supplied `lightCapHit` flags are ignored |
| attempted | Pairs with `light.sealed=true` |
| completed | Pairs with both `light.sealed` and `shadow.sealed` |
| first-pass light acceptance | Among attempted, share where `light.attempt=1` and `light.verdict=ACCEPTED`; denominator = attempted |
| shadow-confirmed defects by severity | Every defect id in `shadow.defects`, counted by `severity` (P0/P1/P2/P3/unknown); also lists ids light did not report |
| false positives | Pairs where light reported one or more defect ids and shadow confirmed none of them |
| disagreements | Pairs where `light.verdict ≠ shadow.verdict` or shadow-only material defect ids are non-empty while light accepted |
| mechanical-failure share | Among all audit attempt rows (light+shadow) linked from pairs, share with `failure ≠ none`; denominator = attempt rows with a failure field |
| delivery / queue wait | `timing.queueWaitMs` and `timing.deliveryMs` across pairs that carry both endpoints; missing samples are `null`, not zero |

### 3.3 Stop-condition scoreboard

The report includes an S1–S6 scoreboard derived only from the records
(missing evidence ⇒ `hit: false` with `evidence: "not evaluated"`; never
invented). Calibration (S3) is not evaluated from pair records alone.
Conditions that are actually evaluated and come up clean show
`evidence: "none"` — distinct from "not evaluated". S1 counts only material
misses; S6 shows `eligibleL0L1Records` and the cap (its exceeding form fails
closed before a report exists, so a shipped report can only show S6 within
cap).

### 3.4 Synthetic dry-run only

The shipped dry-run records under `tests/fixtures/pf-eff-pilot/dry-run/` are
**synthetic**. The report always carries:

```json
"syntheticDryRun": true,
"realPilotPairsObserved": 0
```

These fields are not optional and are not derived from the records — they
state the package's standing limitation. No readout of this package may be
quoted as proof that the pilot improves efficiency.

## 4 Non-goals and red lines

**Non-goals**: no real pilot batch selection; no model routing or lane
protocol change; no claim that the pilot improves efficiency; no product
code.

**Red lines** (self-checked per batch):

1. Do not count a synthetic dry-run as a real pilot pair.
2. Do not let the light auditor see the shadow conclusion before sealing.
3. Do not impute missing metrics.

## 5 Relationship to other packages

- **PF-EFF-01** lane protocol, S1–S6, pre-build check: normative for lanes;
  this package adds the paired readout layer only.
- **PF-EFF-02** retrospective cohort: not consumed here.
- **PF-EFF-05/06** receipt facts and ledgers: pair records reference
  `receiptBlobSha` and run ids that must exist in the runner ledgers when
  those ledgers are supplied.
- **PF-EFF-07** calibration: S3 arm; known-bad seeds remain frozen inputs.

## 6 Limitations (carry into any readout)

- **Zero real pilot pairs** have been observed. The dry-run proves the
  protocol and the script, not the pilot.
- **small-n** even at the full cap (n≤3): every rate is a point estimate with
  huge uncertainty; one pair moves a rate by 0.33. No model or agent ranking
  from these numbers.
- Mechanical-failure share and wait times on synthetic rows are shaped by the
  fixture author, not measured on real dispatches.
- S3 is not evaluable from pair records; it stays with the PF-EFF-07
  calibration arm.
- The readout is a fixture reference implementation. Wiring into `flow` CLI
  is out of scope for this package.
