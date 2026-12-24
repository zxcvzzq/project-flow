#!/usr/bin/env node
import { ReadyInputError, readReady } from './commands/ready.ts';
import { runLoop } from './commands/cli-loop.ts';
import { runPlanner } from './commands/planner-intake.ts';
import { DUAL_SEAT_USAGE, runDualSeat } from './commands/dual-seat.ts';
import { SCHED_USAGE, runSched } from './commands/scheduler.ts';
import { recordAdjudication, readAdjudication } from './commands/adjudicate.ts';
import { AdjudicationError } from './core/adjudication.ts';
import { parseArgs } from 'node:util';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { assertKit, defaultKitPath } from './kit.ts';
import { VERSION } from './version.ts';
import { createRunId, computeRunStats, filterRunRecords, takeRecentRunRecords } from './core/run-log.ts';
import { ConfigError } from './core/config.ts';
import { scaffold } from './commands/scaffold.ts';
import { syncIndex } from './commands/index.ts';
import {
  DoctorInputError,
  doctor,
  renderDoctor,
  type DoctorReport,
} from './commands/doctor.ts';
import {
  CheckReturnInputError,
  checkReturn,
  type CheckReturnResult,
  describeInputError,
  renderCheckReturn,
} from './commands/check-return.ts';
import { BriefInputError, generateBrief } from './commands/brief.ts';
import { DispatchInputError, buildDispatchPrompt } from './commands/dispatch.ts';
import { ROLE_VIEW_USAGE, runRoleView } from './commands/role-view.ts';
import {
  RunInputError,
  renderRunReport,
  runTask,
  serializeRunResult,
} from './commands/run.ts';
import {
  acceptManagedRun,
  jobCancel,
  jobList,
  jobNotify,
  jobProgress,
  jobRecover,
  jobResume,
  jobStart,
  jobStatus,
  jobStop,
  ManagedBudgetError,
  ManagedJobInputError,
  ManagedJobRuntimeError,
  normalizeRunId,
} from './commands/managed-job.ts';
import { JournalError } from './core/job-journal.ts';
import { ManagedJobError } from './core/managed-job.ts';
import { ModelFeedbackError, recordModelAttribution, recordModelFeedback } from './commands/model-feedback.ts';
import { AgentRunsInputError, readAgentRunRecords } from './core/agent-runs.ts';
import {
  DEFAULT_AGENT_RUNS_LIMIT,
  filterAgentRunRecords,
  orderAgentRunRecordsNewestFirst,
  renderAgentRunLine,
  takeAgentRunRecords,
} from './commands/agent-runs.ts';
import { EvidenceError } from './core/score.ts';
import {
  ScoreInputError,
  renderScore,
  score,
  type ScoreResult,
} from './commands/score.ts';
import {
  LessonInputError,
  addLesson,
  listLessons,
  promoteLesson,
  suggestLessons,
} from './commands/lesson.ts';
import {
  LessonConflictError,
  LessonContentError,
  suggestQueryWords,
} from './core/lesson.ts';
import {
  HandoffInputError,
  generateHandoff,
} from './commands/handoff.ts';
import {
  ReviewInputError,
  generateReview,
  parseTaskIds,
} from './commands/review.ts';
import { ProjectStatusInputError, buildProjectStatusReport } from './commands/project-status.ts';
import { STATUS_SCAN_CAPS } from './core/project-status.ts';
import { ScorecardInputError, buildScorecardReport } from './commands/scorecard.ts';
import {
  GuardConflictError,
  GuardInputError,
  guardStatus,
  installGuard,
} from './commands/guard.ts';
import {
  PushInputError,
  push,
  renderPushDryRun,
  renderPushResult,
} from './commands/push.ts';
import {
  GateInputError,
  inspectGateApprovalDraft,
  writeGateApprovalDraft,
  runGate,
  runGateDryRun,
  runGateFormal,
  verifyGateCredential,
} from './commands/gate.ts';
import { ApprovalDraftError } from './core/approval-draft.ts';
import { renderGateDryRunHuman, renderGateHuman } from './core/gate.ts';
import {
  EvidenceConflictError,
  EvidenceInputError,
  addEvidence,
  listEvidence,
  verifyEvidence,
} from './commands/evidence.ts';
import { renderEvidenceLine } from './core/evidence.ts';
import {
  AuditInputError,
  auditBrief,
  auditCheck,
  auditInit,
  auditMark,
  auditScore,
  auditStatus,
  renderAuditResult,
} from './commands/audit.ts';
import { DocInputError, docCheck, docInit } from './commands/doc.ts';
import {
  TaskInputError,
  createRoleTaskPackage,
  renderTaskNew,
  renderTaskValidation,
  validateTaskFile,
} from './commands/task.ts';
import {
  AutoInputError,
  buildAutoStatus,
  renderAutoStatus,
  runAutoNext,
  runAutoRun,
} from './commands/auto.ts';
import {
  RunLogInputError,
  pruneRunRecordsFile,
  readRunRecords,
  resolveProjectDir as resolveLogProjectDir,
} from './commands/run-log.ts';
import { DELIVERY_USAGE, runDelivery } from './commands/delivery-check.ts';
import { TASK_PREFLIGHT_USAGE, runTaskPreflight } from './commands/task-preflight.ts';
import { TASK_ACTIVE_USAGE, runTaskActive } from './commands/active-runs.ts';
import { EVIDENCE_MANIFEST_USAGE, runEvidenceManifest } from './commands/evidence-manifest.ts';
import { CONTRACT_USAGE, runContract } from './commands/exec-contract.ts';
import { RECEIPT_USAGE, runReceipt } from './commands/receipt.ts';
import { PROGRESS_USAGE, runProgress } from './commands/progress.ts';

/** Frozen version for successful JSON: only add fields, never remove or change existing ones (array wrapping is a new shape). */
const JSON_SCHEMA_VERSION = 1;

/**
 * `--json` is a valueless flag and may appear anywhere in argv; detect it on the raw argv
 * so usage errors (before parseArgs throws) can still use the JSON error exit.
 */
const JSON_MODE = process.argv.includes('--json');

/** Whether FLOW_RUN_ID was supplied by the caller (formal gate must then match the approved id). */
const RUN_ID_EXPLICIT = process.env.FLOW_RUN_ID !== undefined;
/** Short runId for this invocation; shared with gate reports and the run log (gate reads the same env var). */
const RUN_ID = process.env.FLOW_RUN_ID ?? createRunId();
process.env.FLOW_RUN_ID = RUN_ID;

type JsonErrorCode = 'usage' | 'input' | 'config' | 'evidence' | 'conflict' | 'internal';

interface JsonErrorBody {
  code: JsonErrorCode;
  message: string;
  hint?: string;
  path?: string;
}

/** Object-shaped success output: original fields stay; only schemaVersion is added at the top level. */
function withSchema<T extends object>(value: T): T & { schemaVersion: number } {
  return { schemaVersion: JSON_SCHEMA_VERSION, ...value };
}

/**
 * `--json` failure exit: stdout is exactly one error envelope, stderr stays empty and the caller sets the exit code.
 * Omit hint/path when empty to avoid fake fields such as `"hint":""`.
 */
/** Read build info (dist/build-info.json); may run from src or from an installed dist. */
function readBuildInfo(): Record<string, unknown> | null {
  const candidates = [
    new URL('./build-info.json', import.meta.url),
    new URL('../dist/build-info.json', import.meta.url),
  ];
  for (const url of candidates) {
    try {
      const parsed: unknown = JSON.parse(readFileSync(fileURLToPath(url), 'utf8'));
      if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Never built / no build-info in an installed dist: do not fail; version still works.
    }
  }
  return null;
}

function emitJsonError(
  code: JsonErrorCode,
  message: string,
  exitCode: number,
  hint?: string,
  path?: string,
): number {
  const error: JsonErrorBody = { code, message };
  if (hint !== undefined) error.hint = hint;
  if (path !== undefined) error.path = path;
  process.stdout.write(
    `${JSON.stringify({ schemaVersion: JSON_SCHEMA_VERSION, ok: false, runId: RUN_ID, error })}\n`,
  );
  return exitCode;
}

const SCAFFOLD_USAGE =
  'Usage: flow scaffold <target-dir> [--name=<project-name>] [--kit=<kit-path>] [--force]\n  Set the kit with --kit or the FLOW_KIT env var; without either, exit 2 and create nothing (no built-in personal path).';
const INDEX_USAGE =
  'Usage: flow index <dir> [--out=<output-file>] [--write] [--check] [--exclude=<name-or-comma-list>]';
const CHECK_RETURN_USAGE =
  'Usage: flow check-return --task=<task.json> --receipt=<delivery-record.md> [--repo=<dir>] [--base=<ref>] [--json]';
const BRIEF_USAGE =
  'Usage: flow brief --task=<task.json> [--role-card=<role-card.md>] [--book=<task-book.md>] [--out=<file>] [--force]';
const DISPATCH_USAGE =
  'Usage: flow dispatch --task=<task.json> [--role-card=<role-card.md>] [--book=<task-book.md>] [--executor=<name>] [--prompt-format=full|role-view] [--exec-contract=<file>] [--out=<file>] [--force]\n  Assemble the task book, role boundary and role playbook into a prompt that can be pasted directly to codex/mimo/copilot/a human; review roles load the auditor playbook; no dispatch, no receipt write.\n  --prompt-format defaults to full (unchanged bytes). role-view requires --exec-contract=<file> bound to the current task/book/role and uses the exact compileRoleView bytes as the complete prompt; --exec-contract is rejected in full mode.';
const RUN_USAGE =
  'Usage: flow run --task=<task.json> [--profile=<model-group>] [--models=<file>] [--dir=<dir>] [--role-card=<role-card.md>] [--book=<task-book.md>] [--prompt-format=full|role-view] [--exec-contract=<file>] [--dry-run] [--policy=off|shadow|v1] [--budget-ledger=<file> --budget-approval-ref=<ref>] [--run-evidence-root=<dir> --run-evidence-label=<id>] [--run-continue-state=<file> --run-continue-observation=<file>] [--json]\n  Select a profile by task-package role (roles mapping or same-name profile; --profile overrides), generate the dispatch prompt and invoke the executor; on quota failure try the next candidate, on login problems stop immediately. --dry-run shows identities and scores for adaptive profiles, plus first-choice shares for weighted profiles.\n  --policy=shadow compares the frozen PF-ROUTING-02C0/v1 scorer on the same input without changing the dispatched chain; --policy=v1 additionally opts the builder/ops adaptive pool into the v1 draw order (auditor/reviewer pools and explicit estimate.primary frozen chains are never rewritten). Default off: unchanged behavior.\n  --budget-ledger=<file> and --budget-approval-ref=<ref> must be given together and non-empty; the ledger must already exist, replay cleanly and match the approval ref. Each non-dry-run attempt reserves before its queue/start rows and executor spawn and settles with the same ledger/request id; missing/unknown usage or an abnormal end charges the per-request worst case. Local-only conservative bookkeeping, not provider billing; --dry-run only reads the ledger. --managed accepts the same explicit pair (both non-empty) and freezes the binding in plan_frozen: every managed attempt reserves before worktree/attempt_started/spawn and settles worst-case (incomplete, per-request cap) when an explicit job recover/cancel/stop --drain observes its end; no trusted usage is inferred from logs. Without the pair managed behavior is unchanged and no ledger is read.\n  --run-evidence-root=<dir> and --run-evidence-label=<id> must be given together with non-empty values (label one safe path segment [A-Za-z0-9][A-Za-z0-9._-]{0,127}); they enable one observational run-evidence pack for the foreground run, requiring the actual --dir to be an independent clean git clone at the resolved delivery.base full commit OID. The pair is mutually exclusive with --dry-run and --managed; on the foreground run it may be combined with the explicit --budget-ledger/--budget-approval-ref pair, and in that combination each attempt reserves first, begins the evidence pack only after a successful reserve, runs the executor, settles the reservation and then seals the pack; a reserve rejection begins no pack and reports only budget.error. An evidence run executes attempt 1 only (no fallback) and its ok requires verified integrity and classification=success (otherwise exit non-zero); budget never turns an evidence unknown into success.\n  --run-continue-state=<file> and --run-continue-observation=<file> must be given together with non-empty values. State is explicit caller JSON, read relative to cwd and validated read-only with the run-continue core before any ledger/queue/start or spawn; it is never bootstrapped from env, timeout, budget or observation. The observation sidecar is not parsed before the run; after the normal attempt/fallback loop it is read once and passed to the pure core decide, whose classification/action/reason/sameSession/sampleId/attemptId/sessionId/continuationCount/used/caps are reported in RunResult.runContinue (advisory only, no nextState). Missing or malformed observation reports classification=unknown/action=stop; an action=continue_same_session never spawns again, never changes argv/stdin/env, never writes state/observation/nextState, and never changes ok/delivered/attempts/ledgers/exit code. The pair is mutually exclusive with --dry-run, --budget-ledger/--budget-approval-ref, --run-evidence-root/--run-evidence-label and --managed.\n  --managed accepts the ticket through the 02B job journal (persists job_submitted + plan_frozen, optionally launches --cmd as a detached short local executor and returns; no resident supervisor). Foreground behavior without --managed is unchanged; --managed rejects --dry-run/--profile/--policy/--run-evidence-* /--run-continue-* and accepts the explicit --budget-ledger/--budget-approval-ref pair (or neither).';
const JOB_USAGE =
  'Usage: flow job <status|list|recover|start|progress|notify|cancel|stop|resume> [--run=<runId>] [--ledger-root=<dir>] [--cmd=<shell>] [--receiver-cmd=<shell>] [--seq=<n>] [--kind=<text>] [--now=<iso>] [--drain] [--max-wait=<ms>] [--json]\n  Managed-job console (02B3): status/list derive only from persisted events (no memory); recover is a one-shot driver pass (drains missed exits before deadline work, decides each reached deadline once, revoke → confirmed reap → freeze → replacement, quarantines late old outputs); notify uses the fail-closed DSH transport — without a named receiver it reports blocked and never fakes an ACK; stop closes intake (rollback point, --drain runs or freezes in-flight). Runs accepted with an explicit budget pair keep it in the frozen plan: start/recover/cancel/stop settle the reserved attempt worst-case (incomplete) and fail closed (stable gate code) on reserve rejection, settle error or exceeded; activePolls=0 by construction: nothing polls on a timer.';
const MODEL_FEEDBACK_USAGE =
  'Usage: flow model-feedback --run=<runId> (--outcome=accepted|changes-requested --reason=<text> | --file=<attribution-record.json> [--preview]) [--dir=<project-dir>] [--json]\n  --outcome records one reviewed delivery outcome for an existing successful dispatch (legacy single-record meaning kept).\n  --file appends attribution events (kind/outcome/by/state + version, root-cause and evidence bindings, optional supersedes correction); vocabulary/date/evidence/self-signing violations exit 2 with a named diagnostic and write nothing. --preview validates the same file without any write.';
const MODEL_USAGE =
  'Usage: flow model explain --task=<task.json> [--profile=<model-group>] [--models=<file>] [--dir=<project-dir>] [--json]\n  Read-only model-selection explain: dispatch order and scores of the current selector plus the frozen PF-ROUTING-02C0/v1 shadow comparison (same computation as flow run --policy=shadow --dry-run); attribution diagnostics included; starts no process and writes no ledger.';
const RUNS_USAGE =
  'Usage: flow runs [--dir=<project-dir>] [--task=<task-id>] [--role=<role>] [--limit=20] [--json]\n  Read-only query of docs/engineering/evidence/agent-runs.jsonl; newest first by at (equal timestamps reverse file order), at most 20; --task/--role filter exactly. A missing ledger is an empty result with exit 0; invalid lines count as invalid with a note and do not block.';
const DOCTOR_USAGE =
  'Usage: flow doctor [--dir=<project-dir>] [--check-index=<dir>:<file>] [--fix] [--json]';
const SCORE_USAGE =
  'Usage: flow score --evidence=<evidence.json> [--standard=<standard.md>] [--checklist=<checklist.md>] [--json]';
const LESSON_ADD_USAGE =
  'Usage: flow lesson add --from=<delivery-record.md> [--to=operator|project] [--allow-unsafe] [--ledger=<ledger.md>] [--dir=<project-dir>] [--break-lock] [--no-wait] (default: operator ledger)';
const LESSON_LIST_USAGE =
  'Usage: flow lesson list [--source=operator|project|all] [--ledger=<ledger.md>] [--dir=<project-dir>] [--limit=100] [--all] [--json]';
const LESSON_PROMOTE_USAGE =
  'Usage: flow lesson promote --id=<OP-001|L-001> [--ledger=<ledger.md>] [--dir=<project-dir>] [--out=<proposal.md>] [--force]';
const LESSON_SUGGEST_USAGE =
  'Usage: flow lesson suggest [--role=<role>] [--path=<path>] [--tag=<text>] [--limit=3] [--include-kit] [--dir=<project-dir>] [--json] (at least one of --role/--path/--tag)';
const LESSON_USAGE = `${LESSON_ADD_USAGE}\n${LESSON_LIST_USAGE}\n${LESSON_PROMOTE_USAGE}\n${LESSON_SUGGEST_USAGE}`;
const HANDOFF_USAGE =
  'Usage: flow handoff [--dir=<project-dir>] [--out=<file>] [--force] [--gate-report=<file>] [--json]';
const REVIEW_USAGE =
  'Usage: flow review --tasks=<ID[,ID]> [--dir=<project-dir>] [--out=<file>] [--force] [--json]\n  Read docs/engineering/tasks/<ID>.task.json and 交付-<ID>.md and aggregate them into a human-readable change-batch review pack; do not invent judgement or write the current time.';
const PROJECT_STATUS_USAGE =
  `Usage: flow project-status --root=<dir>[ --root=<dir>...] [--limit=20] [--cursor=<opaque>] [--json]\n  Read-only project observation (project-status.v1): discover .flow.json projects inside explicit authorized roots only; project stages/batches/runs/budget/blockers/latest receipts and verdicts as fact values (known/unknown/partial/conflict; unknown is never 0). Never writes; never follows symlinks or paths outside the roots; reads only .flow.json, task packages, receipts and agent-runs.jsonl.`;
const SCORECARD_USAGE =
  `Usage: flow scorecard [--root=<authorized-id>]... [--role=builder|auditor|planner|reviewer] [--from=<ISO>] [--to=<ISO>] [--as-of=<ISO>] [--cursor=<opaque>] [--json]\n  Read-only scorecard.v1 envelope (schema/asOf/snapshotId/projects/evidence/diagnostics/nextCursor): bounded scan of receipts, verdicts and the run ledger inside host-injected authorized roots (FLOW_SCORECARD_ROOTS id=path entries; --root takes opaque ids only, never paths, never defaults to cwd).\n  Model cards via scorecard-model, lead batches via scorecard-lead; unknown is never 0; no scores, no rankings, no routing weights, no writes.`;
const GUARD_INSTALL_USAGE =
  'Usage: flow guard install [--force] [--dir=<project-dir>] [--json]';
const GUARD_STATUS_USAGE =
  'Usage: flow guard status [--dir=<project-dir>] [--json]';
const GUARD_USAGE = `${GUARD_INSTALL_USAGE}\n${GUARD_STATUS_USAGE}`;
const PUSH_USAGE =
  'Usage: flow push (<--review=<review-pack.md> | --now --reason="reason">) [--dry-run] [--dir=<project-dir>] [--json] [-- <git push args...>]';
const GATE_APPROVAL_DRAFT_USAGE =
  'Usage: flow gate approval new --batch=<id> --scope=<id> [--scope=<id> ...] --environment=<id> --budget-minutes=<n> --out=<file.draft.json> [--dir=<project-dir>] [--json]\n       flow gate approval status --draft=<file.draft.json> --batch=<id> [--dir=<project-dir>] [--json]\n  Local unsigned draft only. Never signs or authorizes a gate; status exits 1 for a stale HEAD or batch.';
const GATE_USAGE =
  'Usage: flow gate [--config=<gate.json>] [--dir=<project-dir>] [--report=<file>] [--dry-run] [--json]\n       flow gate --formal --approval=<approval.json> [--config=<gate.json>] [--dir=<project-dir>] [--report=<file>] [--json]\n       flow gate --verify=<credential.json> [--config=<gate.json>] [--dir=<project-dir>] [--json]\n  --dry-run only previews the steps that would run; --formal signs one approved run (exclusive archive plus hash-chained index); --verify is read-only. Invalid input exits 2; a failed case or verification mismatch exits 1.';
const EVIDENCE_ADD_USAGE =
  'Usage: flow evidence add --from=<file> --topic=<topic> [--date=YYYY-MM-DD] [--command="command"] [--dir=<project-dir>] [--force] [--break-lock] [--no-wait] [--json]';
const EVIDENCE_LIST_USAGE =
  'Usage: flow evidence list [--dir=<project-dir>] [--limit=100] [--all] [--json]';
const EVIDENCE_VERIFY_USAGE =
  'Usage: flow evidence verify [--dir=<project-dir>] [--fix] [--break-lock] [--json]';
const EVIDENCE_USAGE = `${EVIDENCE_ADD_USAGE}\n${EVIDENCE_LIST_USAGE}\n${EVIDENCE_VERIFY_USAGE}\n${EVIDENCE_MANIFEST_USAGE}`;
const LOG_USAGE =
  'Usage: flow log [--dir=<project-dir>] [--limit=20] [--all] [--since=YYYY-MM-DD] [--actor=<person>] [--command=<command>] [--stats] [--json]\n       flow log prune [--keep=500] [--dir=<project-dir>] [--json]';
const AUDIT_USAGE =
  'Usage: flow audit <init|brief|check|score|mark|status> [--dir=<project-dir>] [...] [--json]\n  init generates the 187-item plan; brief --dimension=A—P writes the brief for that dimension, --missing writes the missing-evidence list;\n  check validates evidence; score reuses the existing score; mark writes one na/unverified/score; status shows report drift.';
const AUTO_USAGE =
  'Usage: flow auto <status|next|run> [--task=<task.json>] [--dir=<project-dir>] [--base=<ref>] [--yes] [--max-steps=10] [--json]\n  status lists steps read-only; next advances one safe step; run advances to a manual step; gate needs --yes; does not write receipts or evidence automatically.';
const DOC_INIT_USAGE =
  'Usage: flow doc init [--dir=<project-dir>] [--json]\n  Idempotently create docs/README.md, docs/summaries/README.md, docs/design/ and docs/.doc-system.json; skip existing files without overwriting and do not scan existing documents.';
const DOC_CHECK_USAGE =
  'Usage: flow doc check [--dir=<project-dir>] [--json]\n  Use <--dir>/docs/.doc-system.json as the only managed manifest; validate 9 metadata fields, enums/dates, deprecated replaced_by and local Markdown links; v1 does not check sections.';
const DOC_USAGE = `${DOC_INIT_USAGE}\n${DOC_CHECK_USAGE}`;
const TASK_NEW_USAGE =
  'Usage: flow task new --id=<task-id> --role=<builder|auditor|reviewer|ops> --commit=<ref> [--allowed=<path>]... [--title=<text>] [--objective=<text>] [--reviewer=<name>] [--dir=<project-dir>] [--out=<file|->] [--json]\n  Generate one minimal role-bound task package from the shared parser/brief contract: resolves --commit to an existing git commit OID, binds this role\'s receipt (docs/engineering/tasks/交付-<id>.md) and evidence (docs/engineering/evidence/<id>/**), and never overwrites an existing file (the original is preserved).';
const TASK_VALIDATE_USAGE =
  'Usage: flow task validate --task=<task.json> [--dir=<project-dir>] [--role=<role>] [--json]\n  Read-only field-level validation: reuses the shared task-package parser and brief parser/renderer, resolves repo.head/delivery.base to existing commits, rejects placeholders (TBD/TODO), unsupported/middle-wildcard paths, malformed doc_impact, and cross-role write paths; each finding names the field and a concrete repair example. Exit 0 valid / 1 findings / 2 usage or read error; never writes or expands the write set.';
const TASK_USAGE = `${TASK_NEW_USAGE}\n${TASK_VALIDATE_USAGE}\n${TASK_PREFLIGHT_USAGE}\n${TASK_ACTIVE_USAGE}`;

const USAGE = `project-flow ${VERSION} — command line for applying starter-kit rules to a project

Usage:
  flow scaffold <target-dir> [--name=<project-name>] [--kit=<kit-path>] [--force]
  flow index <dir> [--out=<output-file>] [--write] [--check] [--exclude=<name-or-comma-list>]
  flow check-return --task=<task.json> --receipt=<delivery-record.md> [--repo=<dir>] [--base=<ref>] [--json]
  flow brief --task=<task.json> [--role-card=<role-card.md>] [--out=<file>] [--force]
  flow role-view compile --contract=<file> --role=<builder|auditor|reviewer|ops> --out=<file> [--force] [--json]
  flow role-view check --contract=<file> --role=<builder|auditor|reviewer|ops> --view=<file> [--json]
  flow role-view: offline product entry over the accepted role-view core; it does not run models, access the network or call host services.
  flow dual-seat run --plan=<file> --state-dir=<dir> [--models=<file>] [--dry-run] [--json]
  flow dual-seat status --state-dir=<dir> [--json]
  flow dual-seat: offline builder-to-read-only-reviewer workflow over the existing runTask path; isolation is a path/process/role capability layer, not an OS sandbox (it cannot prevent chmod or host-level access); no real model, network, signature identity, concurrency or automatic retry.
  flow dispatch --task=<task.json> [--role-card=<role-card.md>] [--executor=<name>] [--prompt-format=full|role-view] [--exec-contract=<file>] [--out=<file>] [--force]
  flow dispatch/run --prompt-format defaults to full (unchanged bytes); role-view requires --exec-contract=<file> bound to the current task/book/role and uses the exact compileRoleView view bytes as the complete prompt; --exec-contract in full mode is an input error (exit 2).
  flow run --task=<task.json> [--profile=<model-group>] [--models=<file>] [--dir=<dir>] [--prompt-format=full|role-view] [--exec-contract=<file>] [--dry-run] [--policy=off|shadow|v1] [--budget-ledger=<file> --budget-approval-ref=<ref>] [--run-evidence-root=<dir> --run-evidence-label=<id>] [--run-continue-state=<file> --run-continue-observation=<file>] [--json]
  flow run evidence flags: --run-evidence-root=<dir> and --run-evidence-label=<id> must be paired and non-empty; mutually exclusive with --dry-run and --managed; allowed together with the explicit budget pair on foreground runs (attempt 1 only; reserve -> begin -> executor -> settle -> seal; budget and runEvidence summaries are both reported and ok still requires verified evidence).
  flow run run-continue flags: --run-continue-state=<file> and --run-continue-observation=<file> must be paired and non-empty; the state JSON is read and validated read-only before any attempt, the observation sidecar is read once after the attempt/fallback loop, and an advisory decision summary is reported only (never re-spawns, never writes nextState/state/observation, never changes ok or exit code); mutually exclusive with --dry-run, --budget-ledger/--budget-approval-ref, --run-evidence-root/--run-evidence-label and --managed; missing or malformed observation reports unknown/stop.
  flow runs [--dir=<project-dir>] [--task=<task-id>] [--role=<role>] [--limit=20] [--json]
  flow model-feedback --run=<runId> (--outcome=... --reason=... | --file=<attribution.json> [--preview]) [--dir=<project-dir>] [--json]
  flow model explain --task=<task.json> [--profile=<model-group>] [--models=<file>] [--dir=<project-dir>] [--json]
  flow doctor [--dir=<project-dir>] [--check-index=<dir>:<file>] [--fix] [--json]
  flow score --evidence=<evidence.json> [--standard=<standard.md>] [--checklist=<checklist.md>] [--json]
  flow lesson add --from=<delivery-record.md> [--to=operator|project] [--allow-unsafe] [--ledger=<ledger.md>] [--dir=<project-dir>]
  flow lesson list [--source=operator|project|all] [--ledger=<ledger.md>] [--dir=<project-dir>] [--json]
  flow lesson promote --id=<OP-001|L-001> [--ledger=<ledger.md>] [--dir=<project-dir>] [--out=<proposal.md>] [--force]
  flow lesson suggest [--role=<role>] [--path=<path>] [--tag=<text>] [--limit=3] [--include-kit] [--dir=<project-dir>] [--json]
  flow handoff [--dir=<project-dir>] [--out=<file>] [--force] [--gate-report=<file>] [--json]
  flow review --tasks=<ID[,ID]> [--dir=<project-dir>] [--out=<file>] [--force] [--json]
  flow project-status --root=<dir> [--root=<dir>]... [--limit=20] [--cursor=<opaque>] [--json]
  flow scorecard [--root=<authorized-id>]... [--role=<role>] [--from=<ISO>] [--to=<ISO>] [--as-of=<ISO>] [--cursor=<opaque>] [--json]
  flow guard install [--force] [--dir=<project-dir>] [--json]
  flow guard status [--dir=<project-dir>] [--json]
  flow push (<--review=<review-pack.md> | --now --reason="reason">) [--dry-run] [--dir=<project-dir>] [--json] [-- <git push args...>]
  flow gate [--config=<gate.json>] [--dir=<project-dir>] [--report=<file>] [--dry-run] [--json]
  flow evidence add --from=<file> --topic=<topic> [--date=YYYY-MM-DD] [--command="command"] [--dir=<project-dir>] [--force] [--json]
  flow evidence list [--dir=<project-dir>] [--json]
  flow evidence verify [--dir=<project-dir>] [--fix] [--break-lock] [--json]
  flow log [--dir=<project-dir>] [--limit=20] [--all] [--since=YYYY-MM-DD] [--actor=<person>] [--command=<command>] [--stats] [--json]
  flow log prune [--keep=500] [--dir=<project-dir>] [--json]
  flow auto <status|next|run> [--task=<task.json>] [--dir=<project-dir>] [--base=<ref>] [--yes] [--max-steps=10] [--json]
  flow audit <init|brief|check|score|mark|status> [--dir=<project-dir>] [--dimension=A—P] [--missing] [--out=<file>] [--strict] [--force] [--json]
  flow doc init [--dir=<project-dir>] [--json]
  flow doc check [--dir=<project-dir>] [--json]
  flow task new --id=<task-id> --role=<role> --commit=<ref> [--allowed=<path>]... [--dir=<project-dir>] [--out=<file|->] [--json]
  flow task validate --task=<task.json> [--dir=<project-dir>] [--role=<role>] [--json]
  flow task preflight --task=<task.json> [--book=<book.md>] [--dir=<dir>] [--role=<role>] [--frozen-inputs=<file.json>] [--json]
  flow evidence manifest create --root=<dir> --out=<manifest.json> [--exclude=<pattern>]... [--force] [--json]
  flow evidence manifest verify --root=<dir> --manifest=<manifest.json> [--json]
  flow contract compile --task=<task.json> --book=<book.md> --runtime=<runtime.json> [--supplement=<file>] --out=<file> [--force] [--json]
  flow contract check --task=<task.json> --book=<book.md> --runtime=<runtime.json> --contract=<file> [--supplement=<file>] [--json]
  flow receipt skeleton --task=<task.json> --out=<file> [--force] [--json]
  flow receipt check --task=<task.json> --receipt=<file> [--stdout=<file>] [--json]
  flow delivery check --task=<task.json> --receipt=<delivery.md> --base=<ref> [--dir=<dir>] [--stdout=<file>] [--json]
  flow progress [--dir=<dir>] [--plan=<file-or-dir> | --tasks=<ID[,ID]>] [--review-scope=all|plan] [--review-limit=<n>] [--json]
  flow sched <init|enqueue|tick|feedback|status|escalate|recover|cancel> --state-dir=<dir> [options] [--json]
  flow planner intake --snapshot=<file> [--json]
  flow help | version [--json]

Notes:
  scaffold  Create the directory tree, write .flow.json (kit path and version) and generate README; do not copy rule text.
            Set the kit with --kit=<path> or the FLOW_KIT env var; without either, exit 2 and create nothing.
            No personal path is built in; projects that already have .flow.json are unaffected.
  index     Scan first-level Markdown files and produce a "file + title" index table.
            --write writes to --out; --check exits 1 when the index is stale (for gates).
  ready      Explain read-only task readiness from an explicit local JSON snapshot; never dispatches.
  loop       Explicit offline event journal: flow loop init --journal=<file> --loop-id=<id> --task-id=<id> --builder=<id> --reviewer=<id> [--json];
             flow loop record --journal=<file> --event=<file> [--json]; flow loop status --journal=<file> [--json].
             Bounded one-round receipt -> mechanical check -> review -> rework/requester receipt state machine; five separate evidence kinds:
             process_exit, delivery_received, mechanical_check, review_opinion, requester_receipt.
             builder/reviewer are caller-supplied labels (not authenticated); record is idempotent and fail-closed; status is read-only;
             no spawn, no model, no network. Dispatch ids: <loopId>:review:1 and <loopId>:rework:1, each emitted at most once.
  planner intake  Read-only projection of one explicit JSON snapshot (schemaVersion=1): requirements[],
             approval{reference,approvedPlanSha256}, plan{id,sha256}, batch[], forks[]; digests are 64 lowercase hex.
             Prints state=ready|blocked with stable reasons plus batchChecks/forkChecks; always reports
             authority=advisory-reference-only, ownerConfirmationVerified=false, budgetAuthorized=false,
             mainPlanPreserved=true. approval.reference is a caller-supplied reference only (never verified).
             Valid snapshots exit 0 even when blocked; invalid input exits 2 without a stack trace.
             Reads only --snapshot; writes no files and calls no model, network or host.
  check-return  Validate a delivery record against the task contract (form only); 11 rules (10 CR + DOC-01), exit 0/1/2.
            With --json, on success stdout is exactly one report object with schemaVersion=1; a completed check with findings is still a report.
            --repo is the resolution root for file:line (default: current directory).
            With --base=<ref>, compare actual changes using git diff <ref>...HEAD + git status --porcelain,
            require actual changes ⊆ receipt ## 变更文件 declarations (CR-12); extra declarations only warn.
            Without --base, only declarations are checked and stderr notes the limited scope; invalid --base or a non-git repo exits 2.
            CR-03 (evidence grading) and CR-10 (separate advice from conclusions) are not in v0.1; humans sample them.
            CR-11 is included: the receipt must have ## 本次发现 (write "无" when there is nothing).
            CR-12 is included: with --base, verify actual changes; unreported actual changes exit 1 (CR-12 only).
            DOC-01: every task-package doc_impact.update path must appear in the receipt ## 变更文件
            (exact comparison after POSIX normalization); each missing path is an error and exits 1; note-only produces no finding;
            a task package without doc_impact only warns on stderr (does not change findings/summary/exit code).
  brief     Generate a reproducible Markdown task book from the task package JSON, injecting the role card and top-3 experience.
            The task book always includes ## Document impact: doc_impact.update entries are listed and note is shown as a note;
            without doc_impact the body says "not declared" and stderr warns (exit code unchanged).
            --role-card defaults to the starter-kit 08-角色卡/ lookup by role; when unreadable, only warn "no role card".
            --out writes a file (existing file needs --force), otherwise stdout; the same input produces byte-identical output twice.
  task package  The top-level flat model is the only canonical form: id, criteria, role, objective, allowed_paths,
            forbidden_paths, reviewer, read_only, review_level, doc_impact and so on all live at the same level.
            doc_impact is optional, shape {update?: string[], note?: string}: update is a non-empty array,
            and each entry must be a repository-relative path (absolute paths and .. segments are rejected); note is a non-empty string; at least one is required;
            a present but empty/wrong-typed field → task-package parse exits 2; old task packages without the field behave as before.
            brief and check-return share the same parser; legacy access.{read_only,allowed_paths,
            forbidden_paths} and review.{reviewer,level} remain readable, but stderr prints migration warnings.
            When both top-level and legacy nested fields exist, top-level wins and a conflict warning is printed; new task packages should use top-level fields directly.
  dispatch  Assemble the task book, role boundary and role playbook into one prompt
            that can be pasted directly to codex / mimo / copilot / a human executor; read-only: no dispatch, no process, no receipt.
            The prompt contains: the read-only boundary for review roles, the role playbook (auditor playbook for review roles), the task book generated by flow brief,
            the receipt's six fields and criteria ID list, the allowed/forbidden boundary, and the check-return self-check command.
            Receipt paths are always docs/engineering/tasks/交付-<task-id>.md for every role;
            the role only affects prompt boundaries and permissions, not the receipt location.
            --out writes a file (existing file needs --force). --executor is only a header label; it does not check capability.
  run       Select a profile by task-package role, generate the dispatch prompt, invoke the executor and fall back on failure.
            --task task package; --profile may be omitted, defaulting to models.json roles[role],
            or to a profile with the same name as the role; --models defaults to ./models.json;
            --dir is the executor working directory (default: current directory).
            Each attempt writes quota.jsonl (failure reason) and agent-runs.jsonl (who did what on which task),
            both under <--dir>/docs/engineering/evidence/.
            Start one child process per candidate (prompt via stdin or an explicit {prompt} argument);
            output matches a quota pattern → try the next candidate; matches a login/key pattern → stop immediately and ask to fix login first;
            other failures → stop. Try at most retry.maxAttempts candidates.
            --dry-run shows candidate order and commands without processes or ledger writes.
            Adaptive builder/ops profiles also show recent execution and reviewer feedback weights.
            It does not probe quota or switch back automatically: rerun the same command once quota recovers.
            --policy=shadow compares the frozen policy v1 scorer (attributed from the real ledgers) without touching
            the dispatched chain; --policy=v1 opts the builder/ops adaptive pool into its draw order — auditor/reviewer
            pools keep the configured order, an explicit estimate.primary frozen chain is never rewritten, and the
            default (off) path is unchanged. Rollback point: drop the flag (or use off).
            --managed accepts the ticket through the cross-tree job journal (02B): persists the frozen plan,
            optionally launches --cmd detached, returns immediately; foreground mode is unchanged without it.
  job       Managed-job console: status/list derive only from persisted events (no memory); recover is a
            one-shot driver pass (missed exits are verified before deadline work; each reached deadline is decided once;
            revoke → confirmed reap → freeze → replacement; late old outputs are quarantined, never re-attributed);
            notify uses the fail-closed DSH transport — without a named receiver it reports blocked, keeps the
            outbox record pending and never fakes an ACK (redelivery reuses the same eventId, never reruns a task);
            stop closes intake (rollback point; --drain finishes or freezes in-flight runs). activePolls=0:
            nothing in this family polls on a timer; there is no resident supervisor, so the original CLI may be gone.
  runs      Read-only query of the dispatch ledger docs/engineering/evidence/agent-runs.jsonl, for the lead/auditor
            to decide who executed, who reviewed and whether it was the same model; does not write the ledger, start executors or change task packages.
            Newest first by at (equal timestamps reverse file order), --limit defaults to 20 (positive integer);
            --task/--role filter exactly; a missing ledger is an empty result with exit 0 and a stderr note;
            non-JSON/missing schemaVersion/wrong field types count as invalid; stderr warns but does not block.
            Each human line has runId/taskId/role/profile/model/executor/attempt/exitCode;
            a non-none failure and a reviewer are shown when present.
            --json outputs {schemaVersion:1,ok:true,path,total,invalid,records}:
            total is the filtered match count (before truncation), records is the truncated AgentRunEntry projection.
            Exit 0 (read/empty) / 2 (usage or read error).
  adjudicate  Record/show local candidate-bound finding dispositions; no release authorization.
  model-feedback  Record one reviewer-confirmed result for a successful dispatch. Find its ID with flow runs.
            --outcome accepted adds 4 review points; changes-requested subtracts 4. --reason is required.
            --file appends attribution events (verdict/defect/finding/bonus/revoke with by/state, delivery/audit
            version, rootCauseId, evidence and optional supersedes corrections; append-only, replayable); confirmed
            records must bind evidence, subject self-signing and dangling supersedes targets are rejected with a
            named diagnostic. --preview validates without any write.
            Exit 0 (recorded or identical review) / 2 (invalid input, conflicting review or I/O error).
  model     explain --task=<task.json> shows the current selector's order/scores next to the frozen policy v1
            shadow (same computation as flow run --policy=shadow --dry-run, experience L-001 dual-entry parity),
            plus the attribution diagnostics and the reproducible draw seed. Read-only: no ledger, no processes.
  doctor    Check .flow.json, kit path and version, engineering directories; optionally verify index drift.
            --fix only creates empty docs/engineering/{tasks,evidence,ledger} directories; a version mismatch only warns.
            --json outputs a report object with schemaVersion=1; exit 0 (no fail) / 1 (fail) / 2 (usage or read error).
  score     Read the evidence JSON and compute 16-dimension weighted scores, total, grade and cap against the starter-kit standard and paired audit checklist; it computes, it does not judge.
            --standard defaults to 07-基准/基准-软件工程质量标准-v1.0.md under the .flow.json kit.path.
            --checklist defaults to 07-基准/基准-软件工程审计清单-v1.0.md under the .flow.json kit.path.
            The denominator is fixed to checklist item count: evidence may only use checklist IDs; items present in the checklist but absent from evidence count as missing (0 points, still in the denominator).
            Coverage counts only items with a score and non-empty evidence; a score without an evidence pointer is reported as missing evidence and marked provisional.
            evidence standard.version mismatching the standard file version → exit 1 (no longer a warning only).
            The report includes standard/checklist source sha256: full 64 hex chars with --json, first 12 chars in human output.
            With --json, on success stdout is exactly one report object with schemaVersion=1;
            exit 0 (computed) / 1 (invalid evidence, unknown checklist IDs or incompatible versions) / 2 (usage, read, standard or checklist parse failure).
            Invalid evidence writes an error envelope with --json (code=evidence) instead of a report object.
  lesson    Collect the delivery record's "## 本次发现" into the lesson ledger and generate a starter-kit promotion proposal (does not write the kit).
            add defaults to the operator ledger $FLOW_HOME/experience/ledger.md (OP-xxx); --to=project writes the project ledger (L-xxx).
            An explicit --ledger without --to is treated as project (legacy usage); --to=operator with --ledger exits 2.
            Operator entries are sanitized before recording (absolute paths/Windows paths/IPv4/email/non-local URL/long hex);
            hits are listed one by one and exit 1; --allow-unsafe overrides explicitly and prints "not redacted, needs review"; project entries are not scanned.
            Content that is 无/无新增/无新增经验 exits 0 without writing; duplicate content hash exits 1.
            list merges the operator ledger and project ledger by default, each line tagged [operator]/[project]; --source selects one source.
            --json outputs {schemaVersion:1,entries:[{id,status,conclusion,source,date,hash,sourceDomain?}]}.
            promote generates an E1_EVIDENCED / GLOBAL / PROPOSED proposal; OP-xxx reads the operator ledger and tags "operator ledger / cross-project evidence".
            suggest searches candidates by role/path/tag and prints hit reasons; read-only, does not adopt, change ledgers or touch the kit.
            Defaults to the operator ledger + project ledger; --include-kit adds starter-kit general lessons, and the three sources share one limit;
            entries carry source=operator|project|kit; a missing operator ledger is not an error (JSON carries the operator state).
            At least one of --role/--path/--tag; --limit defaults to 3 (positive integer); no hits exits 0 printing "no matches".
            --json outputs {schemaVersion:1,entries:[...],limit,operator} by default; with --include-kit it also outputs includeKit, kit, warnings.
            The ledger defaults to <--dir>/docs/engineering/ledger/经验台账.md; --from/--ledger/--out are relative to the current directory.
            Exit 0 (success/no new/no matches) / 1 (missing section, missing field, duplicate, unknown ID) / 2 (usage, read, bad ledger (including operator ledger), invalid FLOW_HOME).
  handoff   Collect handoff facts from git and project files and generate Markdown; judgement and next steps keep headings only, with no advice.
            --dir defaults to the current directory; --out writes a file (existing file needs --force), otherwise stdout.
            --gate-report defaults to <--dir>/docs/engineering/evidence/gate-latest.json.
            The Markdown appends "## Delivery self-decisions and review items": only delivery records with at least one non-empty section are expanded,
            a missing section says "not provided"; old records missing/empty in both sections are omitted and counted at the end of the section;
            --json still outputs only the facts object with schemaVersion=1 (fields unchanged).
            A non-git repo or git read failure exits 2 (an error envelope in JSON mode).
  review    Aggregate a batch of task receipts into a human-readable "change-batch review pack": batch info (as_of=HEAD or unknown),
            each task's one-line result/self-decisions/needs-human-review/unverified, latest gate facts (ok/head/ranAt
            and current|stale|unknown against the current HEAD), and a blank "## Suggested next step (human judgement)" at the end.
            Reads <--dir>/docs/engineering/tasks/<ID>.task.json and 交付-<ID>.md; if either is missing, exit 2 and name it;
            IDs allow only letters, digits, underscores and hyphens. It does not invent judgement or write the current time (same input is byte-identical).
            Writes stdout by default; --out writes a file (existing file needs --force). --json outputs
            {schemaVersion:1, ok, asOf, tasks[], gate{state,head,ranAt,ok}}; when combined with --out,
            JSON goes to stdout and Markdown to the file. Exit 0 success / 2 input read or --out conflict.
  project-status  Read-only PF observation envelope (schema=project-status.v1): discover .flow.json projects inside
            explicit --root authorized roots only (repeatable; also the comma-separated FLOW_PROJECT_STATUS_ROOTS env;
            never defaults to cwd). Depth/project/entry/doc/file caps bound the scan; hitting a cap marks scan.truncated
            and reports partial — it never silently shrinks the picture.
            Reads are an allowlist: .flow.json, docs/engineering/tasks/*.task.json and 交付-*.md, and
            docs/engineering/evidence/agent-runs.jsonl; symlinks are skipped, never followed; .env*/.local/credential
            paths are never opened; the git probe is read-only (--no-optional-locks rev-parse); nothing is written.
            Every derived value is a fact {value,state,reason,evidenceIds}: state=known/unknown/partial/conflict;
            unknown/conflict carry value=null; only a fully enumerated empty collection is known []; a missing ledger,
            unparsable receipt or truncated scan is unknown, never 0. Exit 0 (envelope) / 2 (bad --root/--limit/--cursor;
            a stale cursor bound to another snapshot fails whole, exit 2).
  scorecard Read-only scorecard.v1 envelope (schema=scorecard.v1; contract: docs/engineering/plans/PF-OBS-02S-scorecard-v1.md):
            bounded scan of real receipts (docs/engineering/tasks/交付-*.md), verdicts (docs/engineering/review/审查*.md,
            audit receipts) and the run ledger (docs/engineering/evidence/agent-runs.jsonl) plus task packages, inside
            host-injected authorized roots. --root takes opaque ids from FLOW_SCORECARD_ROOTS (comma-separated id=path;
            paths/URLs/extra params rejected, never defaults to cwd). A project's docs/engineering/scorecard/events.json,
            when present, is its canonical frozen-contract input. Model cards come from scorecard-model, lead batch rows
            from scorecard-lead; findings/missed-findings counts without a machine-readable source stay unknown, never 0.
            Same input + same --as-of is byte-identical; long evidence lists paginate via snapshot-bound --cursor.
            Writes nothing; symlinks skipped. Exit 0 (envelope) / 2 (bad input, expired cursor; no stack).
  guard     Manage the local default push guard (pre-push hook): install writes to the hooks directory git actually reads
            (0755, idempotent; a different existing hook needs --force and backs up pre-push.bak first; non-git exits 2),
            status reports installed/outdated/missing/not-git (--json carries schemaVersion=1).
            The hook is POSIX sh and does not depend on Node: it only allows the one-time token written by \`flow push\`
            (<git-dir>/flow-push-token, one line <HEAD> <epoch>, TTL 300s).
            The default guard is not a hard guarantee: --no-verify, an uninstalled hook or another worktree can bypass it.
  push      Run default pre-push checks then call git push: the worktree must be clean and the gate report must pass and apply to the current
            HEAD and worktree hash; the push basis is one of --review=<review-pack.md> (as_of must be the current
            HEAD's full SHA or prefix) or --now --reason="reason" (skip review and leave a trace).
            Arguments after \`--\` are passed to git push unchanged; git's exit code is returned unchanged; before a real push it writes a 0600
            one-time token, deletes it after (success or failure), and appends runs.jsonl (command=push, including the argv reason).
            --dry-run only checks and prints the command to run; it does not write a token, push or record a ledger line.
            The guard can be bypassed with --no-verify; hard guarantees should come from remote protection or human approval.
  gate approval new|status   Create or check an UNSIGNED local review draft; never signs or runs the gate.
  gate      Read gate.json and run local commands in order; stop on failure, mark the rest skipped and write a report.
            --config defaults to <--dir>/gate.json; --report defaults to <--dir>/docs/engineering/evidence/gate-latest.json.
            --dry-run only previews the steps that would run (id/name/command/timeoutMs); it does not run commands, write a report or append runs.jsonl;
            invalid config still exits 2; without --dry-run behaviour is unchanged.
            --json outputs only the report object with schemaVersion=1 (with --dry-run it is {dryRun:true,configPath,reportPath,steps});
            exit 0 (all passed/preview) / 1 (a failure) / 2 (config, read or write error).
            A failed step still produces a report object (ok:false), not an error envelope.
  evidence  Copy evidence files into docs/engineering/evidence/, name them <topic>-<date>.<ext> and record sha256.
            add exits 1 when the same name exists (--force overwrites and updates the index); list prints by name ascending.
            Date defaults to the local day; whitespace and slashes in the topic become -.
            With --json stdout is JSON only: add is {schemaVersion:1,entry}, list is {schemaVersion:1,entries}.

  evidence  verify checks index ↔ files: missing, size/hash mismatch, orphan files; --fix only makes reversible repairs (drop missing entries, register parseable orphans) and never deletes files.
            A busy lock waits 2s by default; after confirming no process, add --break-lock to delete a stale lock.
  log       Read the run ledger docs/engineering/evidence/runs.jsonl; defaults to the latest 20.
            --stats reports count/success rate/P50/P95/last failure per command; --since/--actor/--command filter.
            prune keeps the latest N entries (default 500), dropping bad lines and keeping good ones.
  audit     Automate auditing against the starter-kit audit checklist/quality standard: init generates 187 plan items and the evidence skeleton;
            brief --dimension=<A—P> writes that dimension's brief; check validates evidence (unknown ID/score/score without evidence);
            score reuses the existing score. Judgement and evidence collection remain human/model work; the tool does not invent scores.
  auto      Chain existing commands into a state machine in starter-kit order: config → task → brief → receipt → check-return → gate → evidence → handoff.
            status is read-only: list each step as done/todo/blocked and the next step; next advances one step; run advances to a manual step.
            next can generate the task book and run check-return; gate executes gate.json commands and needs --yes.
            It does not change code, write receipts/evidence, or commit/push automatically.
            --task defaults to the newest *.task.json under docs/engineering/tasks; --dir defaults to the current directory.
            --json outputs a status/advance object with schemaVersion=1; input errors use the error envelope.
  task      Role-bound task package contract (PF-TASK-TOOLS-01): new generates one minimal package for builder/auditor/reviewer/ops,
            resolves --commit to an existing git commit OID via git rev-parse, explicitly binds this role's receipt and evidence,
            and refuses to overwrite an existing output file (original preserved); validate is read-only and reuses the shared
            parser/brief contract to report field-level findings with concrete repair examples (TBD/TODO placeholders, middle
            wildcards, malformed doc_impact, missing/fake commit, cross-role write paths, allowed/forbidden overlap) and exits
            nonzero; it never rewrites the package or expands the declared write set. Exit 0/1/2 (new: 0/2; validate: 0 valid,
            1 findings, 2 read/usage error).
  task preflight  Read-only author preflight before dispatch: task validate, authoring canonical digest and book binding, placeholder and stale-id
            scanning, and optional frozen read-only input sha256 checks. It needs no runtime.json, never writes, never executes a task-book command,
            never proves author provenance and never replaces lead sign-off, independent audit or acceptance. Exit 0 no error findings / 1 findings / 2 input error.
  evidence manifest  Deterministic evidence directory manifest (create/verify): recursive regular-file scan without following symlinks, sorted POSIX paths,
            bytes + raw sha256 per entry, entriesSha256, explicit excludes plus manifest self-exclusion only (hidden files are never skipped implicitly).
            create writes atomically and refuses an existing --out without --force; verify is read-only and reports all missing/extra/size/sha mismatch/symlink findings.
  contract  Offline product entry over the accepted exec-contract core: compile writes byte-identical tool output atomically (refuses existing --out without --force);
            check recompiles from task/book/runtime sources and reports drift. No model, network or default budget is used; exit 0 pass / 1 findings / 2 usage or IO error.
  receipt   Mechanical receipt helper CLI: skeleton writes a deterministic task-shaped receipt whose builder-supplied values are 待填 (existing --out without
            --force exits 2 and leaves the file untouched); check reports byte/line mechanical findings only (not acceptance). Exit 0 no findings / 1 findings / 2 usage, IO or input error.
  delivery  Read-only mechanical delivery preflight in one call: taskValidate, receiptPreflight, checkReturn and git --no-optional-locks diff --check <base>.
            Exit 0 all executed checks pass / 1 a mechanical check failed / 2 usage, input or environment error. Mechanical preflight only: it does not
            replace independent audit, gate or ACCEPTED.
  progress  Read-only offline progress projection from existing plan/task/receipt/review artifacts and the optional agent-runs ledger:
            plan discovery, per-task status, parallel waves/current/next/upcoming, recent reviews, unadopted audit receipts and pass rate.
            It never writes a progress file and never hardcodes task IDs; unknown stays explicit. Exit 0 projection / 2 usage or input error.
            --json writes one single-line envelope to stdout and keeps stderr empty.
  doc       Minimal document system: init idempotently lays out the docs skeleton and managed manifest (existing files are skipped, not overwritten; existing documents are not scanned);
            check validates the 9 front-matter fields, enums/dates, active current-state/contract
            verified_against, deprecated replaced_by and local Markdown links (external/anchor/code-block examples ignored).
            v1 does not check required doc_type sections, the three generated sections or the legacy LESSON exception; the starter-kit
            check-doc-system.py is authoritative. --json outputs {schemaVersion:1,ok,docsDir,checked,errors[]};
            an error still produces a report object (ok:false); exit 0 (no errors) / 1 (errors) / 2 (input or config error).
  sched     Offline deterministic scheduler (MVP-1); activePolls is fixed at 0 (no timers, no daemon).
            flow sched <init|enqueue|tick|feedback|status|escalate|recover|cancel> --state-dir=<dir> [options] [--json].
            status and enqueue/tick/recover --dry-run are strictly read-only; --json is one stdout line with empty stderr.
            Exit 0 ok / 1 runtime gate (escalation, budget pause, bridge blocked, auditor not read-only) / 2 usage or input error.

JSON contract (--json):
  Success: stdout is exactly one object with top-level schemaVersion=1; object outputs add schemaVersion to the original fields,
        array outputs are {schemaVersion,entries}, single-item outputs are {schemaVersion,entry}.
  Failure: stdout outputs only {schemaVersion:1,ok:false,error:{code,message,hint?,path?}},
        stderr is empty and the exit code is still 1/2; code is usage/input/config/evidence/conflict/internal;
        hint/path are omitted when empty.
  A report is not an error: check-return with findings, doctor with a fail, gate with failed steps, doc check with errors
        are still report objects (ok:false); only input/read/parse failures, invalid score evidence and non-compliant lesson content
        use the error envelope.

Arguments:
  --kit accepts both --kit=<path> and --kit <path>; --exclude may be repeated.
  The kit can also be set with the FLOW_KIT env var; an explicit --kit wins over FLOW_KIT.
  Unknown flags, missing values and invalid combinations always exit 2, print usage and do not fall back to defaults.
`;

/**
 * Unified failure exit: human mode writes stderr only (usage + fix), `--json` mode writes only
 * the error envelope to stdout (stderr empty); neither mode prints a stack trace.
 */
function fail(message: string, usage: string, code = 2): never {
  if (JSON_MODE) {
    process.exit(
      emitJsonError('usage', message, code, 'Retry with corrected arguments; run flow help for full usage.'),
    );
  }
  console.error(message);
  console.error('');
  console.error(usage);
  console.error('Fix: retry with corrected arguments; run flow help for full usage.');
  process.exit(code);
}

function isParseArgsError(error: unknown): error is Error & { code: string } {
  if (!(error instanceof Error)) return false;
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' && code.startsWith('ERR_PARSE_ARGS_');
}

function runScaffold(argv: string[]): number {
  const { positionals, values } = parseArgs({
    args: argv,
    options: {
      name: { type: 'string' },
      kit: { type: 'string' },
      force: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: true,
  });

  const target = positionals[0];
  if (!target) fail('Missing target directory.', SCAFFOLD_USAGE);
  if (values.kit === '') fail('--kit requires a non-empty path.', SCAFFOLD_USAGE);

  const kitDir = values.kit ?? defaultKitPath();
  if (kitDir === undefined) {
    fail(
      'Kit not specified: set it with --kit or FLOW_KIT; no personal path is built in.',
      SCAFFOLD_USAGE,
    );
  }
  try {
    assertKit(kitDir);
  } catch (error) {
    fail((error as Error).message, SCAFFOLD_USAGE);
  }

  const result = scaffold({
    target,
    kitDir,
    name: values.name,
    force: values.force,
  });

  console.log(`Scaffolded ${result.root} (kit ${result.kitVersion})`);
  for (const file of result.created) console.log(`  created  ${file}`);
  for (const file of result.appended) console.log(`  appended ${file} (managed block)`);
  for (const file of result.skipped) console.log(`  skipped  ${file} (already exists; --force overwrites)`);
  return 0;
}

function runIndex(argv: string[]): number {
  const { positionals, values } = parseArgs({
    args: argv,
    options: {
      out: { type: 'string' },
      write: { type: 'boolean' },
      check: { type: 'boolean' },
      exclude: { type: 'string', multiple: true },
    },
    strict: true,
    allowPositionals: true,
  });

  const dir = positionals[0];
  if (!dir) fail('Missing directory to index.', INDEX_USAGE);
  if (values.out === '') fail('--out requires a non-empty file path.', INDEX_USAGE);

  const write = values.write === true;
  const check = values.check === true;
  if (write && check) {
    fail('--write and --check cannot be combined: one writes the file, the other only validates it.', INDEX_USAGE);
  }
  if (check && values.out === undefined) {
    fail('--check requires --out: it needs a file to compare against.', INDEX_USAGE);
  }

  const out = values.out;
  const excludeValues = values.exclude
    ?.flatMap((item) => item.split(','))
    .map((item) => item.trim())
    .filter(Boolean);
  // An empty array would disable syncIndex's default README exclusion, so treat it as "not specified".
  const exclude = excludeValues && excludeValues.length > 0 ? excludeValues : undefined;

  if (out === undefined) {
    // No --out: print only, do not write a file.
    const result = syncIndex(dir, '', { exclude });
    process.stdout.write(result.text);
    return 0;
  }

  const result = syncIndex(dir, out, { write, exclude });
  if (check) {
    if (result.changed) {
      console.error(`Index does not match ${out} (${result.text.split('\n').length - 3} entries). Run with --write to update.`);
      return 1;
    }
    console.log(`Index matches ${out}.`);
    return 0;
  }
  if (result.changed && write) console.log(`Updated ${out}.`);
  else if (!result.changed) console.log(`${out} is unchanged.`);
  else process.stdout.write(result.text);
  return 0;
}

function reportCheckReturnError(error: CheckReturnInputError): number {
  const report = describeInputError(error);
  if (JSON_MODE) return emitJsonError('input', report.message, 2, report.hint, report.path);
  console.error(`check-return: ${report.message}`);
  if (report.path !== undefined) console.error(`Path: ${report.path}`);
  console.error(`Fix: ${report.hint}`);
  return 2;
}

function runCheckReturn(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      task: { type: 'string' },
      receipt: { type: 'string' },
      repo: { type: 'string' },
      base: { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  const taskPath = values.task;
  if (taskPath === undefined) fail('Missing --task (task package JSON path).', CHECK_RETURN_USAGE);
  if (taskPath === '') fail('--task requires a non-empty path.', CHECK_RETURN_USAGE);

  const receiptPath = values.receipt;
  if (receiptPath === undefined) fail('Missing --receipt (delivery record Markdown path).', CHECK_RETURN_USAGE);
  if (receiptPath === '') fail('--receipt requires a non-empty path.', CHECK_RETURN_USAGE);

  const repo = values.repo;
  if (repo === '') fail('--repo requires a non-empty directory path.', CHECK_RETURN_USAGE);

  const base = values.base;
  if (base === '') fail('--base requires a non-empty git reference.', CHECK_RETURN_USAGE);

  let result: CheckReturnResult;
  try {
    result = checkReturn({
      taskPath,
      receiptPath,
      repo: repo ?? process.cwd(),
      ...(base !== undefined ? { base } : {}),
    });
  } catch (error) {
    if (error instanceof CheckReturnInputError) return reportCheckReturnError(error);
    // Last resort: never print a stack trace for an unexpected error; do not leak internals to the user.
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) {
      return emitJsonError(
        'internal',
        message,
        2,
        'Report this output to the maintainer; no files were modified.',
      );
    }
    console.error(`check-return: internal error: ${message}`);
    console.error('Fix: report this output to the maintainer; no files were modified.');
    return 2;
  }

  // Migration/conflict warnings go to stderr only; --json stdout still carries exactly one JSON object.
  for (const warning of result.warnings) console.error(warning);
  const data = result.data;

  if (values.json === true) {
    process.stdout.write(`${JSON.stringify(withSchema(data))}\n`);
  } else {
    for (const line of renderCheckReturn(data)) console.log(line);
  }

  return data.ok ? 0 : 1;
}

function reportBriefInputError(error: BriefInputError): number {
  if (JSON_MODE) return emitJsonError('input', error.message, 2, error.hint, error.path);
  console.error(`brief: ${error.message}`);
  if (error.path !== undefined) console.error(`Path: ${error.path}`);
  console.error(`Fix: ${error.hint}`);
  return 2;
}

function countTextLines(text: string): number {
  if (text === '') return 0;
  return text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
}

function runBrief(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      task: { type: 'string' },
      'role-card': { type: 'string' },
      book: { type: 'string' },
      out: { type: 'string' },
      force: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  const taskPath = values.task;
  if (taskPath === undefined) fail('Missing --task (task package JSON path).', BRIEF_USAGE);
  if (taskPath === '') fail('--task requires a non-empty path.', BRIEF_USAGE);

  const roleCardPath = values['role-card'];
  if (roleCardPath === '') fail('--role-card requires a non-empty path.', BRIEF_USAGE);
  const bookPath = values.book;
  if (bookPath === '') fail('--book requires a non-empty path.', BRIEF_USAGE);
  const outPath = values.out;
  if (outPath === '') fail('--out requires a non-empty file path.', BRIEF_USAGE);
  if (values.force === true && outPath === undefined) {
    fail('--force requires --out: without --out nothing is written.', BRIEF_USAGE);
  }

  try {
    const result = generateBrief({
      taskPath,
      ...(roleCardPath !== undefined ? { roleCardPath } : {}),
      ...(bookPath !== undefined ? { bookPath } : {}),
      ...(outPath !== undefined ? { outPath } : {}),
      force: values.force === true,
      cwd: process.cwd(),
    });

    for (const warning of result.warnings) console.error(warning);
    if (result.outPath === undefined) {
      process.stdout.write(result.markdown);
    } else {
      console.log(
        `Wrote ${result.outPath} (task book · ${result.taskId}, ${countTextLines(result.markdown)} lines).`,
      );
    }
    return 0;
  } catch (error) {
    if (error instanceof BriefInputError) return reportBriefInputError(error);
    // Last resort: do not print a stack trace for an unexpected error either.
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) {
      return emitJsonError(
        'internal',
        message,
        2,
        'Report this output to the maintainer; no existing files were modified.',
      );
    }
    console.error(`brief: internal error: ${message}`);
    console.error('Fix: report this output to the maintainer; no existing files were modified.');
    return 2;
  }
}

function reportDispatchInputError(error: DispatchInputError): number {
  if (JSON_MODE) return emitJsonError('input', error.message, 2, error.hint, error.path);
  console.error(`dispatch: ${error.message}`);
  if (error.path !== undefined) console.error(`Path: ${error.path}`);
  console.error(`Fix: ${error.hint}`);
  return 2;
}

function runDispatch(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      task: { type: 'string' },
      'role-card': { type: 'string' },
      book: { type: 'string' },
      executor: { type: 'string' },
      'prompt-format': { type: 'string' },
      'exec-contract': { type: 'string' },
      out: { type: 'string' },
      force: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  const taskPath = values.task;
  if (taskPath === undefined) fail('Missing --task (task package JSON path).', DISPATCH_USAGE);
  if (taskPath === '') fail('--task requires a non-empty path.', DISPATCH_USAGE);

  const roleCardPath = values['role-card'];
  if (roleCardPath === '') fail('--role-card requires a non-empty path.', DISPATCH_USAGE);
  const bookPath = values.book;
  if (bookPath === '') fail('--book requires a non-empty path.', DISPATCH_USAGE);
  const executor = values.executor;
  if (executor === '') fail('--executor requires a non-empty name.', DISPATCH_USAGE);
  const outPath = values.out;
  if (outPath === '') fail('--out requires a non-empty file path.', DISPATCH_USAGE);
  if (values.force === true && outPath === undefined) {
    fail('--force requires --out: without --out nothing is written.', DISPATCH_USAGE);
  }
  const promptFormatRaw = values['prompt-format'];
  const promptFormat = promptFormatRaw === undefined ? 'full' : promptFormatRaw;
  if (promptFormat !== 'full' && promptFormat !== 'role-view') {
    fail('--prompt-format must be full or role-view (empty or other values are rejected).', DISPATCH_USAGE);
  }
  const execContract = values['exec-contract'];
  if (promptFormat === 'full' && execContract !== undefined) {
    fail('--exec-contract is only allowed with --prompt-format=role-view.', DISPATCH_USAGE);
  }
  if (promptFormat === 'role-view' && (execContract === undefined || execContract === '')) {
    fail('--prompt-format=role-view requires --exec-contract=<file>.', DISPATCH_USAGE);
  }
  if (execContract === '') fail('--exec-contract requires a non-empty file path.', DISPATCH_USAGE);

  try {
    const result = buildDispatchPrompt({
      taskPath,
      ...(roleCardPath !== undefined ? { roleCardPath } : {}),
      ...(bookPath !== undefined ? { bookPath } : {}),
      ...(executor !== undefined ? { executor } : {}),
      ...(outPath !== undefined ? { outPath } : {}),
      force: values.force === true,
      cwd: process.cwd(),
      ...(promptFormatRaw !== undefined ? { promptFormat: promptFormatRaw } : {}),
      ...(execContract !== undefined ? { execContractPath: execContract } : {}),
    });

    for (const warning of result.warnings) console.error(warning);
    if (result.promptFormat === 'role-view') {
      process.stdout.write(result.prompt);
    } else if (result.outPath === undefined) {
      process.stdout.write(result.prompt);
    } else {
      console.log(
        `Wrote ${result.outPath} (dispatch prompt · ${result.taskId} · ${result.executor}, ${countTextLines(result.prompt)} lines).`,
      );
    }
    return 0;
  } catch (error) {
    if (error instanceof DispatchInputError) return reportDispatchInputError(error);
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) {
      return emitJsonError(
        'internal',
        message,
        2,
        'Report this output to the maintainer; no existing files were modified.',
      );
    }
    console.error(`dispatch: internal error: ${message}`);
    console.error('Fix: report this output to the maintainer; no existing files were modified.');
    return 2;
  }
}

function reportRunInputError(error: RunInputError): number {
  if (JSON_MODE) return emitJsonError('input', error.message, 2, error.hint, error.path);
  console.error(`run: ${error.message}`);
  if (error.path !== undefined) console.error(`Path: ${error.path}`);
  console.error(`Fix: ${error.hint}`);
  return 2;
}

function runRun(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      task: { type: 'string' },
      profile: { type: 'string' },
      models: { type: 'string' },
      dir: { type: 'string' },
      'role-card': { type: 'string' },
      book: { type: 'string' },
      'prompt-format': { type: 'string' },
      'exec-contract': { type: 'string' },
      'dry-run': { type: 'boolean' },
      policy: { type: 'string' },
      'budget-ledger': { type: 'string' },
      'budget-approval-ref': { type: 'string' },
      'run-evidence-root': { type: 'string' },
      'run-evidence-label': { type: 'string' },
      'run-continue-state': { type: 'string' },
      'run-continue-observation': { type: 'string' },
      managed: { type: 'boolean' },
      cmd: { type: 'string' },
      'ledger-root': { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  const taskPath = values.task;
  if (taskPath === undefined) fail('Missing --task (task package JSON path).', RUN_USAGE);
  if (taskPath === '') fail('--task requires a non-empty path.', RUN_USAGE);
  const profile = values.profile;
  if (profile === '') fail('--profile requires a non-empty name.', RUN_USAGE);
  const policy = values.policy;
  if (policy !== undefined && policy !== 'off' && policy !== 'shadow' && policy !== 'v1') {
    fail('--policy must be off, shadow or v1.', RUN_USAGE);
  }
  for (const [flag, value] of [
    ['--models', values.models],
    ['--dir', values.dir],
    ['--role-card', values['role-card']],
    ['--book', values.book],
    ['--ledger-root', values['ledger-root']],
  ] as const) {
    if (value === '') fail(`${flag} requires a non-empty path.`, RUN_USAGE);
  }

  const promptFormatRaw = values['prompt-format'];
  const promptFormat = promptFormatRaw === undefined ? 'full' : promptFormatRaw;
  if (promptFormat !== 'full' && promptFormat !== 'role-view') {
    fail('--prompt-format must be full or role-view (empty or other values are rejected).', RUN_USAGE);
  }
  const execContract = values['exec-contract'];
  if (promptFormat === 'full' && execContract !== undefined) {
    fail('--exec-contract is only allowed with --prompt-format=role-view.', RUN_USAGE);
  }
  if (promptFormat === 'role-view' && (execContract === undefined || execContract === '')) {
    fail('--prompt-format=role-view requires --exec-contract=<file>.', RUN_USAGE);
  }
  if (execContract === '') fail('--exec-contract requires a non-empty file path.', RUN_USAGE);

  const runContinueState = values['run-continue-state'];
  const runContinueObservation = values['run-continue-observation'];
  if (runContinueState !== undefined || runContinueObservation !== undefined) {
    if (runContinueState === undefined || runContinueObservation === undefined) fail('--run-continue-state and --run-continue-observation must be given together (explicit state and explicit observation sidecar; no executor was started and no ledger row was written).', RUN_USAGE);
    if (runContinueState.trim() === '' || runContinueObservation.trim() === '') fail('--run-continue-state and --run-continue-observation require non-empty values (no executor was started and no ledger row was written).', RUN_USAGE);
    if (values.managed === true) fail('--managed cannot combine with --run-continue-state/--run-continue-observation (run-continue is wired to the foreground run only; no managed job was accepted).', RUN_USAGE);
    if (values['dry-run'] === true) fail('--run-continue-state/--run-continue-observation cannot combine with --dry-run (no state was read and no executor was started).', RUN_USAGE);
    if (values['budget-ledger'] !== undefined || values['budget-approval-ref'] !== undefined) fail('--run-continue-state/--run-continue-observation cannot combine with --budget-ledger/--budget-approval-ref (no ledger was read or created and no executor was started).', RUN_USAGE);
    if (values['run-evidence-root'] !== undefined || values['run-evidence-label'] !== undefined) fail('--run-continue-state/--run-continue-observation cannot combine with --run-evidence-root/--run-evidence-label (no evidence directory was created and no executor was started).', RUN_USAGE);
  }

  if (values.managed === true) {
    if (values['prompt-format'] !== undefined || values['exec-contract'] !== undefined) fail('--managed does not yet support --prompt-format/--exec-contract (no managed job was accepted).', RUN_USAGE);
    if (values['run-evidence-root'] !== undefined || values['run-evidence-label'] !== undefined) fail('--managed cannot combine with --run-evidence-root/--run-evidence-label (run-evidence is wired to the foreground run only; no managed job was accepted).', RUN_USAGE);
    if (values['dry-run'] === true) fail('--managed cannot combine with --dry-run (acceptance persists immediately).', RUN_USAGE);
    if (values.profile !== undefined) fail('--managed cannot combine with --profile (the frozen candidate chain comes from the task package estimate).', RUN_USAGE);
    if (values.policy !== undefined && values.policy !== 'off') fail('--managed does not accept --policy (the 02C shadow/opt-in is wired to the foreground selector only).', RUN_USAGE);
    try {
      const result = acceptManagedRun({
        dir: values.dir ?? '.',
        taskPath: taskPath as string,
        ...(values.book !== undefined ? { bookPath: values.book as string } : {}),
        ...(values['ledger-root'] !== undefined ? { ledgerRoot: values['ledger-root'] as string } : {}),
        ...(values.cmd !== undefined ? { cmd: values.cmd as string } : {}),
        ...(values['budget-ledger'] !== undefined ? { budgetLedger: values['budget-ledger'] as string } : {}),
        ...(values['budget-approval-ref'] !== undefined ? { budgetApprovalRef: values['budget-approval-ref'] as string } : {}),
      });
      if (values.json === true) {
        process.stdout.write(`${JSON.stringify(withSchema(result))}\n`);
      } else {
        console.log(`managed job accepted: ${result.jobId}`);
        console.log(`run: ${result.runId}  state: ${result.state}${result.launched ? `  pid: ${String(result.pid)}` : ''}`);
        if (result.softDeadline !== null) console.log(`soft deadline: ${result.softDeadline}`);
        console.log(`journal: ${result.ledgerRoot}  receipt: ${result.receiptPath}`);
        console.log('next: flow job status --run=<runId> reads persisted events; flow job recover drives one pass.');
      }
      return 0;
    } catch (error) {
      return reportManagedError('run --managed', error);
    }
  }

  let result;
  try {
    result = runTask({
      taskPath,
      ...(profile !== undefined ? { profile } : {}),
      ...(values.models !== undefined ? { modelsPath: values.models } : {}),
      dir: values.dir ?? '.',
      ...(values['role-card'] !== undefined ? { roleCardPath: values['role-card'] } : {}),
      ...(values.book !== undefined ? { bookPath: values.book } : {}),
      ...(promptFormatRaw !== undefined ? { promptFormat: promptFormatRaw } : {}),
      ...(execContract !== undefined ? { execContractPath: execContract } : {}),
      dryRun: values['dry-run'] === true,
      ...(policy !== undefined ? { policy } : {}),
      ...(values['budget-ledger'] !== undefined ? { budgetLedger: values['budget-ledger'] } : {}),
      ...(values['budget-approval-ref'] !== undefined ? { budgetApprovalRef: values['budget-approval-ref'] } : {}),
      ...(values['run-evidence-root'] !== undefined ? { runEvidenceRoot: values['run-evidence-root'] } : {}),
      ...(values['run-evidence-label'] !== undefined ? { runEvidenceLabel: values['run-evidence-label'] } : {}),
      ...(runContinueState !== undefined ? { runContinueState } : {}),
      ...(runContinueObservation !== undefined ? { runContinueObservation } : {}),
      cwd: process.cwd(),
    });
  } catch (error) {
    if (error instanceof RunInputError) return reportRunInputError(error);
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) {
      return emitJsonError('internal', message, 2, 'Report this output to the maintainer; no executor was started.');
    }
    console.error(`run: internal error: ${message}`);
    console.error('Fix: report this output to the maintainer; no executor was started.');
    return 2;
  }

  for (const warning of result.selection?.warnings ?? []) console.error(`Warning: ${warning}`);
  if (values.json === true) {
    process.stdout.write(`${serializeRunResult(result)}\n`);
  } else {
    process.stdout.write(renderRunReport(result, values.dir ?? '.', values['dry-run'] === true));
  }
  return result.ok ? 0 : 1;
}

function reportManagedError(label: string, error: unknown): number {
  if (error instanceof ManagedJobInputError) {
    if (JSON_MODE) return emitJsonError('input', error.message, 2, error.hint, error.path);
    console.error(`${label}: ${error.message}`);
    console.error(`Fix: ${error.hint}`);
    return 2;
  }
  if (error instanceof ManagedBudgetError) {
    const hint = `code=${error.code}; inspect flow job status (persisted events are the single source of truth).`;
    if (JSON_MODE) {
      process.stdout.write(`${JSON.stringify({
        schemaVersion: JSON_SCHEMA_VERSION,
        ok: false,
        runId: RUN_ID,
        error: { code: 'conflict', message: error.message, hint },
        ...(error.budget !== undefined ? { budget: error.budget } : {}),
      })}\n`);
      return 1;
    }
    console.error(`${label}: ${error.message}`);
    console.error(`code=${error.code}; inspect flow job status; nothing was fabricated.`);
    return 1;
  }
  if (error instanceof ManagedJobRuntimeError) {
    if (JSON_MODE) return emitJsonError('conflict', error.message, 1, `code=${error.code}; inspect flow job status (persisted events are the single source of truth).`);
    console.error(`${label}: ${error.message}`);
    console.error(`code=${error.code}; inspect flow job status; nothing was fabricated.`);
    return 1;
  }
  if (error instanceof JournalError) {
    if (JSON_MODE) return emitJsonError('conflict', error.message, 1, error.hint, error.path);
    console.error(`${label}: ${error.message}`);
    console.error(`Fix: ${error.hint}`);
    return 1;
  }
  if (error instanceof ManagedJobError) {
    if (JSON_MODE) return emitJsonError('internal', `Journal replay rejected an event (${error.code}).`, 1, 'The partition may be corrupted; flow job list shows runs without deep projection.');
    console.error(`${label}: journal replay rejected an event (${error.code}): ${error.message}`);
    return 1;
  }
  if (JSON_MODE) return emitJsonError('internal', error instanceof Error ? error.message : String(error), 2, 'Report this output to the maintainer.');
  throw error;
}

function renderJobStatus(s: {
  runId: string; taskId: string; state: string; stateVersion: number;
  counts: { launches: number; outerDispatches: number; extensionsUsed: number; terminalNotifications: number; quarantined: number };
  delivery: { delivered: boolean | null; ok: boolean | null; failure: string | null };
  deadlines: Array<{ attempt: number; soft: string | null; hard: string | null }>;
  notifications: Array<{ eventId: string; kind: string; state: string; outboxPending: boolean }>;
  needsAssignmentReason: string | null;
  journal: { events: number; outboxPending: string[]; acksEffective: number; ledgerRoot: string };
}): string[] {
  const lines: string[] = [];
  lines.push(`run ${s.runId}  task=${s.taskId || '-'}  state=${s.state}  version=${String(s.stateVersion)} (source: events)`);
  lines.push(`counters  launches=${String(s.counts.launches)} outerDispatches=${String(s.counts.outerDispatches)} extensions=${String(s.counts.extensionsUsed)} notifications=${String(s.counts.terminalNotifications)} quarantined=${String(s.counts.quarantined)}`);
  for (const d of s.deadlines) lines.push(`attempt ${String(d.attempt)}  soft=${d.soft ?? '-'}  hard=${d.hard ?? '-'}`);
  lines.push(`delivery  delivered=${String(s.delivery.delivered)} ok=${String(s.delivery.ok)} failure=${s.delivery.failure ?? 'null'}`);
  for (const n of s.notifications) lines.push(`notification ${n.eventId}  kind=${n.kind}  state=${n.state}${n.outboxPending ? '  [outbox pending]' : ''}`);
  if (s.needsAssignmentReason !== null) lines.push(`needs_assignment reason: ${s.needsAssignmentReason}`);
  lines.push(`journal   events=${String(s.journal.events)} outboxPending=${String(s.journal.outboxPending.length)} acks=${String(s.journal.acksEffective)} at ${s.journal.ledgerRoot}`);
  lines.push('activePolls=0 (event-driven; run flow job recover to advance one pass)');
  return lines;
}

async function runJob(argv: string[]): Promise<number> {
  const [subcommand, ...rest] = argv;
  const known = new Set(['status', 'list', 'recover', 'start', 'progress', 'notify', 'cancel', 'stop', 'resume']);
  if (subcommand === undefined) fail('Missing job subcommand (status / list / recover / start / progress / notify / cancel / stop / resume).', JOB_USAGE);
  if (!known.has(subcommand)) fail(`Unknown job subcommand: ${subcommand}`, JOB_USAGE);
  let values: Record<string, string | boolean | undefined>;
  try {
    const parsed = parseArgs({
      args: rest,
      options: {
        run: { type: 'string' },
        cmd: { type: 'string' },
        seq: { type: 'string' },
        kind: { type: 'string' },
        now: { type: 'string' },
        'ledger-root': { type: 'string' },
        'receiver-cmd': { type: 'string' },
        drain: { type: 'boolean' },
        'max-wait': { type: 'string' },
        json: { type: 'boolean' },
      },
      strict: true,
      allowPositionals: false,
    });
    values = parsed.values as Record<string, string | boolean | undefined>;
  } catch (error) {
    if (isParseArgsError(error)) fail(error.message, JOB_USAGE);
    throw error;
  }
  const json = values.json === true;
  const ledgerRoot = values['ledger-root'] as string | undefined;
  if (values['ledger-root'] === '' || values.run === '' || values.cmd === '') fail('--run/--cmd/--ledger-root require non-empty values.', JOB_USAGE);
  const emit = (payload: object, human: string[]): number => {
    if (json) process.stdout.write(`${JSON.stringify(withSchema(payload))}\n`);
    else for (const line of human) process.stdout.write(`${line}\n`);
    return 0;
  };
  const runId = values.run as string | undefined;
  const needRun = (): string => {
    if (runId === undefined) fail('Missing --run.', JOB_USAGE);
    return normalizeRunId(runId as string);
  };
  const scopedRoot = ledgerRoot !== undefined ? { ledgerRoot } : {};
  try {
    switch (subcommand) {
      case 'status': {
        const status = jobStatus({ runId: needRun(), ...scopedRoot });
        return emit(status, renderJobStatus(status));
      }
      case 'list': {
        const listed = jobList(scopedRoot);
        return emit(listed, listed.runs.map((r) => `${r.runId}  task=${r.taskId || '-'}  state=${r.state}  accepted=${r.acceptedAt ?? '-'}`));
      }
      case 'recover': {
        const result = await jobRecover({ runId: needRun(), ...scopedRoot, ...(values.now !== undefined ? { now: values.now as string } : {}), ...(values['receiver-cmd'] !== undefined ? { receiverCmd: values['receiver-cmd'] as string } : {}) });
        return emit(result, [
          `run ${result.runId}  state=${result.state}  decided=[${result.decided.join(', ') || 'none'}]  launches=${String(result.launches.length)}  quarantined=${String(result.quarantined.length)}`,
          ...result.notifications.map((n) => `notification ${n.eventId}  ${n.status}  ${n.detail.slice(0, 140)}`),
        ]);
      }
      case 'start': {
        const result = jobStart({ runId: needRun(), ...scopedRoot, ...(values.cmd !== undefined ? { cmd: values.cmd as string } : {}) });
        return emit(result, [`launched attempt ${String(result.attempt)} pid=${String(result.pid)}  soft=${result.softDeadline}  worktree=${result.worktree}`]);
      }
      case 'progress': {
        const seqRaw = values.seq as string | undefined;
        const seq = Number(seqRaw);
        if (seqRaw === undefined || !Number.isInteger(seq) || seq < 0) fail('--progress needs --seq=<non-negative integer>.', JOB_USAGE);
        const kindRaw = values.kind as string | undefined;
        if (kindRaw === undefined || kindRaw === '') fail('--progress needs --kind=<text> (test_phase|artifact|milestone).', JOB_USAGE);
        const result = jobProgress({ runId: needRun(), progressSeq: seq, kind: kindRaw as string, ...scopedRoot });
        return emit(result, [`progress_reported seq=${String(seq)} kind=${String(kindRaw)} for ${result.runId}`]);
      }
      case 'notify': {
        const result = jobNotify({ ...(runId !== undefined ? { runId } : {}), ...scopedRoot, ...(values['receiver-cmd'] !== undefined ? { receiverCmd: values['receiver-cmd'] as string } : {}) });
        const code = result.status === 'blocked' ? 1 : result.ok ? 0 : 1;
        if (json) process.stdout.write(`${JSON.stringify(withSchema(result))}\n`);
        else {
          process.stdout.write(`notify ${result.status}: ${String(result.results.length)} record(s); activePolls=0\n`);
          for (const r of result.results) process.stdout.write(`  ${r.eventId}  ${r.status}  ${r.detail.slice(0, 160)}\n`);
        }
        return code;
      }
      case 'cancel': {
        const result = await jobCancel({ runId: needRun(), ...scopedRoot });
        return emit(result, [`cancel ${result.runId} → state=${result.state}`]);
      }
      case 'stop': {
        const maxWaitRaw = values['max-wait'] as string | undefined;
        const maxWait = maxWaitRaw === undefined ? 10_000 : Number(maxWaitRaw);
        if (!Number.isFinite(maxWait) || maxWait < 0) fail('--max-wait must be a non-negative number of milliseconds.', JOB_USAGE);
        const result = await jobStop({ ...scopedRoot, drain: values.drain === true, maxWaitMs: maxWait, ...(values['receiver-cmd'] !== undefined ? { receiverCmd: values['receiver-cmd'] as string } : {}) });
        return emit(result, [
          'intake closed (accepting=false); resume with flow job resume',
          ...result.drained.map((d) => `  ${d.runId} → ${d.state}`),
        ]);
      }
      case 'resume': {
        const result = jobResume(scopedRoot);
        return emit(result, ['intake open (accepting=true)']);
      }
      default:
        fail(`Unknown job subcommand: ${String(subcommand)}`, JOB_USAGE);
    }
  } catch (error) {
    return reportManagedError(`job ${String(subcommand)}`, error);
  }
  return 2;
}

function runModelFeedback(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      run: { type: 'string' },
      outcome: { type: 'string' },
      reason: { type: 'string' },
      file: { type: 'string' },
      preview: { type: 'boolean' },
      dir: { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  if (values.run === undefined) fail('Missing --run.', MODEL_FEEDBACK_USAGE);
  if (values.dir === '') fail('--dir requires a non-empty directory path.', MODEL_FEEDBACK_USAGE);
  if (values.file !== undefined && (values.outcome !== undefined || values.reason !== undefined)) {
    fail('--file records attribution events and cannot combine with --outcome/--reason.', MODEL_FEEDBACK_USAGE);
  }
  if (values.preview === true && values.file === undefined) fail('--preview requires --file (it validates an attribution record without writing).', MODEL_FEEDBACK_USAGE);
  if (values.file === '') fail('--file requires a non-empty path.', MODEL_FEEDBACK_USAGE);

  try {
    const dir = resolveLogProjectDir(process.cwd(), values.dir);
    if (values.file !== undefined) {
      const result = recordModelAttribution(dir, values.run, values.file, { preview: values.preview === true });
      if (result.invalidLedgerRows > 0) {
        console.error(`Warning: skipped ${result.invalidLedgerRows} invalid rows in the agent run log.`);
      }
      for (const diagnostic of result.diagnostics) console.error(`Note: ${diagnostic}`);
      if (values.json === true) {
        process.stdout.write(`${JSON.stringify(withSchema({ ok: true, ...result }))}\n`);
      } else {
        const action = values.preview === true ? 'Preview ok' : result.created ? 'Appended' : 'Already recorded';
        process.stdout.write(`${action}: ${String(result.events.length)} attribution event(s) for run ${values.run}.\n`);
      }
      return 0;
    }
    if (values.outcome === undefined) fail('Missing --outcome (or use --file for attribution records).', MODEL_FEEDBACK_USAGE);
    if (values.reason === undefined) fail('Missing --reason.', MODEL_FEEDBACK_USAGE);
    const result = recordModelFeedback(dir, values.run, values.outcome, values.reason);
    if (result.invalidLedgerRows > 0) {
      console.error(`Warning: skipped ${result.invalidLedgerRows} invalid rows in the agent run log.`);
    }
    if (values.json === true) {
      process.stdout.write(`${JSON.stringify(withSchema({ ok: true, ...result }))}\n`);
    } else {
      const action = result.created ? 'Recorded' : 'Already recorded';
      process.stdout.write(`${action}: ${result.record.outcome} for run ${values.run} (${result.record.run.model}).\n`);
    }
    return 0;
  } catch (error) {
    if (!(error instanceof ModelFeedbackError || error instanceof AgentRunsInputError || error instanceof RunLogInputError)) {
      throw error;
    }
    const hint = error instanceof ModelFeedbackError
      ? 'Use flow runs to locate a successful run; attribution records need kind/outcome/by/state, evidence, valid dates and never the evaluated subject as by.'
      : error.hint;
    if (JSON_MODE) return emitJsonError('input', error.message, 2, hint, error.path);
    console.error(`model-feedback: ${error.message}`);
    if (error.path !== undefined) console.error(`Path: ${error.path}`);
    console.error(`Fix: ${hint}`);
    return 2;
  }
}

function runModel(argv: string[]): number {
  const [subcommand, ...rest] = argv;
  switch (subcommand) {
    case 'explain':
      return runModelExplain(rest);
    case undefined:
      fail('Missing model subcommand (explain).', MODEL_USAGE);
      break;
    default:
      fail(`Unknown model subcommand: ${subcommand}`, MODEL_USAGE);
      break;
  }
  return 2;
}

function runModelExplain(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      task: { type: 'string' },
      profile: { type: 'string' },
      models: { type: 'string' },
      dir: { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  if (values.task === undefined) fail('Missing --task (task package JSON path).', MODEL_USAGE);
  if (values.task === '') fail('--task requires a non-empty path.', MODEL_USAGE);
  if (values.dir === '') fail('--dir requires a non-empty directory path.', MODEL_USAGE);

  try {
    // Same computation as `flow run --dry-run --policy=shadow` (dual-entry parity).
    const result = runTask({
      taskPath: values.task,
      ...(values.profile !== undefined ? { profile: values.profile } : {}),
      ...(values.models !== undefined ? { modelsPath: values.models } : {}),
      dir: values.dir ?? '.',
      dryRun: true,
      policy: 'shadow',
      cwd: process.cwd(),
    });
    for (const warning of result.selection?.warnings ?? []) console.error(`Warning: ${warning}`);
    const view = {
      ok: true,
      command: 'model explain',
      taskId: result.taskId,
      role: result.role,
      profile: result.profile,
      ...(result.reviewer !== undefined ? { reviewer: result.reviewer } : {}),
      receiptPath: result.receiptPath,
      ...(result.frozenPrimary !== undefined ? { frozenPrimary: result.frozenPrimary } : {}),
      frozenFallback: result.frozenFallback,
      old: {
        order: result.attempts.map((attempt) => attempt.model),
        primary: result.attempts[0]?.model ?? '',
      },
      shadow: result.shadow,
      drift: result.shadow?.drift ?? false,
    };
    if (values.json === true) {
      process.stdout.write(`${JSON.stringify(withSchema(view))}\n`);
    } else {
      process.stdout.write(renderRunReport(result, values.dir ?? '.', true));
    }
    return view.ok ? 0 : 1;
  } catch (error) {
    if (error instanceof RunInputError) return reportRunInputError(error);
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) return emitJsonError('internal', message, 2, 'Report this output to the maintainer; no executor was started.');
    console.error(`model explain: ${message}`);
    console.error('Fix: report this output to the maintainer; no executor was started.');
    return 2;
  }
}

function reportRunsInputError(error: AgentRunsInputError | RunLogInputError): number {
  if (JSON_MODE) return emitJsonError('input', error.message, 2, error.hint, error.path);
  console.error(`runs: ${error.message}`);
  if (error.path !== undefined) console.error(`Path: ${error.path}`);
  console.error(`Fix: ${error.hint}`);
  return 2;
}

function runRuns(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      dir: { type: 'string' },
      task: { type: 'string' },
      role: { type: 'string' },
      limit: { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });
  if (values.dir === '') fail('--dir requires a non-empty directory path.', RUNS_USAGE);
  if (values.task === '') fail('--task requires a non-empty task ID.', RUNS_USAGE);
  if (values.role === '') fail('--role requires a non-empty role.', RUNS_USAGE);
  if (values.limit === '') fail('--limit requires a positive integer.', RUNS_USAGE);
  const limit =
    values.limit === undefined ? DEFAULT_AGENT_RUNS_LIMIT : parseCount(values.limit, '--limit', RUNS_USAGE);

  let result: ReturnType<typeof readAgentRunRecords>;
  try {
    const projectDir = resolveLogProjectDir(process.cwd(), values.dir);
    result = readAgentRunRecords(projectDir);
  } catch (error) {
    if (error instanceof AgentRunsInputError || error instanceof RunLogInputError) {
      return reportRunsInputError(error);
    }
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) {
      return emitJsonError('internal', message, 2, 'Report this output to the maintainer; no ledger was written.');
    }
    console.error(`runs: internal error: ${message}`);
    console.error('Fix: report this output to the maintainer; no ledger was written.');
    return 2;
  }

  if (!result.exists) {
    console.error(`Agent run log not found: ${result.path} (run flow run to create it, or check --dir).`);
  } else if (result.invalid > 0) {
    console.error(`Warning: skipped ${result.invalid} unparsable lines in the agent run log.`);
  }

  const filtered = filterAgentRunRecords(result.records, {
    ...(values.task !== undefined ? { taskId: values.task } : {}),
    ...(values.role !== undefined ? { role: values.role } : {}),
  });
  const ordered = orderAgentRunRecordsNewestFirst(filtered);
  const records = takeAgentRunRecords(ordered, limit);

  if (values.json === true) {
    process.stdout.write(
      `${JSON.stringify(
        withSchema({
          ok: true,
          path: result.path,
          total: filtered.length,
          invalid: result.invalid,
          records,
        }),
      )}\n`,
    );
    return 0;
  }

  if (records.length === 0) {
    console.log('Agent run log is empty or has no matching records');
  } else {
    for (const record of records) console.log(renderAgentRunLine(record));
    if (records.length < filtered.length) {
      console.log(`${filtered.length - records.length} more; raise --limit to see them.`);
    }
  }
  return 0;
}


const READY_USAGE = 'Usage: flow ready --why --snapshot=<local-json> [--task=<id>] [--json]';

function runReady(args: string[]): number {
  if (args.length === 1 && (args[0] === '--help' || args[0] === '-h')) {
    console.log(READY_USAGE + '\nProjects declared facts only; does not dispatch or authorize.');
    return 0;
  }
  try {
    const { values } = parseArgs({ args, strict: true, allowPositionals: false,
      options: { why: { type: 'boolean' }, snapshot: { type: 'string' },
        task: { type: 'string' }, json: { type: 'boolean' } } });
    if (!values.why || !values.snapshot?.trim() || values.task === '') {
      throw new ReadyInputError('Provide --why and an explicit local --snapshot; --task cannot be empty.');
    }
    const report = readReady(values.snapshot);
    const rows = values.task === undefined ? report.rows : report.rows.filter(row => row.task === values.task);
    if (values.task !== undefined && !rows.length) throw new ReadyInputError('Requested task is absent from the snapshot.');
    if (values.json === true || JSON_MODE) console.log(JSON.stringify(withSchema({ authority: report.authority, rows })));
    else {
      console.log('Advisory only. No dispatch, authorization or reservation.');
      for (const row of rows) {
        console.log(row.task + ': ' + row.status + ' (candidate: ' + (row.candidate ?? 'unknown') +
          '; wait since: ' + (row.waitSince ?? 'unknown') + ')');
        for (const reason of row.reasons) console.log('  ' + reason.code + ' [' + reason.subject + ']: ' +
          reason.basis + ' (observed: ' + (reason.observedAt ?? 'unknown') + ')');
      }
    }
    return 0;
  } catch (error) {
    const message = error instanceof ReadyInputError ? error.message : 'Invalid readiness query options.';
    if (JSON_MODE) return emitJsonError('input', message, 2, READY_USAGE);
    console.error(message + '\n' + READY_USAGE);
    return 2;
  }
}


const ADJUDICATE_USAGE =
  'Usage: flow adjudicate record --ledger=<file> --record=<json> [--dir=<repo>] [--json]\n' +
  '       flow adjudicate show --ledger=<file> --task=<id> --candidate=<full-oid> [--dir=<repo>] [--json]';

function runAdjudicate(args: string[]): number {
  const [action, ...rest] = args;
  if (action === '--help' || action === '-h' || action === 'help') { console.log(ADJUDICATE_USAGE); return 0; }
  if (action !== 'record' && action !== 'show') return fail('Unknown adjudicate action.', ADJUDICATE_USAGE);
  const { values } = parseArgs({
    args: rest, allowPositionals: false, strict: true,
    options: {
      dir: { type: 'string' }, ledger: { type: 'string' },
      record: { type: 'string' }, task: { type: 'string' }, candidate: { type: 'string' }, json: { type: 'boolean' },
    },
  });
  const repo = values.dir ?? process.cwd();
  const ledger = values.ledger;
  if (!ledger?.trim() || !repo.trim()) return fail('Provide --ledger and a nonempty repository path.', ADJUDICATE_USAGE);
  try {
    if (action === 'record') {
      if (!values.record?.trim() || values.task !== undefined || values.candidate !== undefined) {
        return fail('record requires --record and accepts no task/candidate filters.', ADJUDICATE_USAGE);
      }
      const data = recordAdjudication({ repo, ledger, record: values.record });
      if (values.json === true) console.log(JSON.stringify(withSchema(data)));
      else console.log((data.replayed ? 'Already recorded' : 'Recorded') + ': ' + data.decision.taskId + ' / ' +
        data.decision.findingId + ' (' + data.decision.disposition + '). No release authorization.');
      return 0;
    }
    if (!values.task?.trim() || !values.candidate?.trim() || values.record !== undefined) {
      return fail('show requires --task and --candidate and accepts no --record.', ADJUDICATE_USAGE);
    }
    const data = readAdjudication({ repo, ledger, taskId: values.task, candidate: values.candidate });
    if (values.json === true) console.log(JSON.stringify(withSchema(data)));
    else {
      console.log(data.taskId + ' @ ' + data.candidate + ': ' + data.state + '. No release authorization.');
      for (const row of data.history) console.log('  ' + row.findingId + ' #' + row.sequence + ' ' + row.disposition +
        ' (' + row.actor.id + '; unverified metadata), audit ' + row.auditDetails.original.commit + ':' + row.auditDetails.original.path);
    }
    return 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const exitCode = error instanceof AdjudicationError ? error.exitCode : 2;
    const hint = 'Use exact Git evidence objects and an explicit local ledger; no authorization is issued.';
    if (values.json === true || JSON_MODE) return emitJsonError(exitCode === 1 ? 'conflict' : 'input', message, exitCode, hint);
    console.error('adjudicate: ' + message);
    return exitCode;
  }
}

const CONFIG_HINT =
  'Complete project, kit.path and kit.version (non-empty strings) per the .flow.json contract, or run flow scaffold to regenerate; doctor does not fall back to defaults.';

function reportConfigError(error: ConfigError): number {
  if (JSON_MODE) return emitJsonError('config', error.message, 2, CONFIG_HINT, error.path);
  console.error(`doctor: config unavailable: ${error.message}`);
  console.error(`Path: ${error.path}`);
  console.error(`Fix: ${CONFIG_HINT}`);
  return 2;
}

function reportDoctorInputError(error: DoctorInputError): number {
  if (JSON_MODE) return emitJsonError('input', error.message, 2, error.hint, error.path);
  console.error(`doctor: ${error.message}`);
  if (error.path !== undefined) console.error(`Path: ${error.path}`);
  console.error(`Fix: ${error.hint}`);
  return 2;
}

function runDoctor(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      dir: { type: 'string' },
      'check-index': { type: 'string' },
      fix: { type: 'boolean' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  if (values.dir === '') fail('--dir requires a non-empty directory path.', DOCTOR_USAGE);

  let checkIndex: { dir: string; file: string } | undefined;
  const rawCheckIndex = values['check-index'];
  if (rawCheckIndex !== undefined) {
    if (rawCheckIndex === '') {
      fail('--check-index requires a <dir>:<file> pair.', DOCTOR_USAGE);
    }
    // Split at the last colon so directories or file names containing colons still work.
    const separator = rawCheckIndex.lastIndexOf(':');
    if (separator <= 0 || separator === rawCheckIndex.length - 1) {
      fail('--check-index requires a <dir>:<file> pair and neither side may be empty.', DOCTOR_USAGE);
    }
    checkIndex = {
      dir: rawCheckIndex.slice(0, separator),
      file: rawCheckIndex.slice(separator + 1),
    };
  }

  let report: DoctorReport;
  try {
    report = doctor({
      dir: values.dir ?? process.cwd(),
      fix: values.fix === true,
      checkIndex,
    });
  } catch (error) {
    if (error instanceof ConfigError) return reportConfigError(error);
    if (error instanceof DoctorInputError) return reportDoctorInputError(error);
    // Last resort: never print a stack trace for an unexpected error; do not leak internals to the user.
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) {
      return emitJsonError(
        'internal',
        message,
        2,
        'Report this output to the maintainer; doctor does not modify files (--fix only creates directories).',
      );
    }
    console.error(`doctor: internal error: ${message}`);
    console.error('Fix: report this output to the maintainer; doctor does not modify files (--fix only creates directories).');
    return 2;
  }

  if (values.json === true) {
    process.stdout.write(`${JSON.stringify(withSchema(report))}\n`);
  } else {
    for (const line of renderDoctor(report)) console.log(line);
  }
  return report.ok ? 0 : 1;
}

function reportScoreInputError(error: ScoreInputError): number {
  if (JSON_MODE) return emitJsonError('input', error.message, 2, error.hint, error.path);
  console.error(`score: ${error.message}`);
  if (error.path !== undefined) console.error(`Path: ${error.path}`);
  console.error(`Fix: ${error.hint}`);
  return 2;
}

const EVIDENCE_INPUT_HINT =
  'Fix the evidence JSON contract: items must be non-empty and keys must start with A—P; each item is one of score (integer 0—4, optional non-empty evidence pointer), na:true + non-empty reason, unverified:true + non-empty reason (next optional; na/unverified do not accept evidence); each dimension needs at least one item or dimensions.<X>.na=true + non-empty reason; gates[].hit is boolean; standard.version must match the standard file version (rerun with a matching standard/evidence pair on mismatch).';

function reportEvidenceError(error: EvidenceError): number {
  if (JSON_MODE) return emitJsonError('evidence', error.message, 1, EVIDENCE_INPUT_HINT, error.path);
  console.error(`score: invalid evidence: ${error.message}`);
  if (error.path !== undefined) console.error(`Entry: ${error.path}`);
  console.error(`Fix: ${EVIDENCE_INPUT_HINT}`);
  return 1;
}

function runScore(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      evidence: { type: 'string' },
      standard: { type: 'string' },
      checklist: { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  const evidencePath = values.evidence;
  if (evidencePath === undefined) fail('Missing --evidence (evidence JSON path).', SCORE_USAGE);
  if (evidencePath === '') fail('--evidence requires a non-empty path.', SCORE_USAGE);

  const standardPath = values.standard;
  if (standardPath === '') fail('--standard requires a non-empty file path.', SCORE_USAGE);

  const checklistPath = values.checklist;
  if (checklistPath === '') fail('--checklist requires a non-empty file path.', SCORE_USAGE);

  let result: ScoreResult;
  try {
    result = score({
      evidencePath,
      ...(standardPath !== undefined ? { standardPath } : {}),
      ...(checklistPath !== undefined ? { checklistPath } : {}),
      cwd: process.cwd(),
    });
  } catch (error) {
    if (error instanceof EvidenceError) return reportEvidenceError(error);
    if (error instanceof ScoreInputError) return reportScoreInputError(error);
    // Last resort: do not print a stack trace for an unexpected error either.
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) {
      return emitJsonError(
        'internal',
        message,
        2,
        'Report this output to the maintainer; score does not modify any files.',
      );
    }
    console.error(`score: internal error: ${message}`);
    console.error('Fix: report this output to the maintainer; score does not modify any files.');
    return 2;
  }

  if (values.json === true) {
    process.stdout.write(`${JSON.stringify(withSchema(result.report))}\n`);
  } else {
    for (const line of renderScore(result.report, result.dimensionNames)) console.log(line);
  }
  return 0;
}

function reportLessonContentError(error: LessonContentError): number {
  if (JSON_MODE) {
    const code = error instanceof LessonConflictError ? 'conflict' : 'input';
    return emitJsonError(code, error.message, 1, error.hint, error.path);
  }
  console.error(`lesson: ${error.message}`);
  if (error.path !== undefined) console.error(`Path: ${error.path}`);
  console.error(`Fix: ${error.hint}`);
  return 1;
}

function reportLessonInputError(error: LessonInputError): number {
  if (JSON_MODE) return emitJsonError('input', error.message, 2, error.hint, error.path);
  console.error(`lesson: ${error.message}`);
  if (error.path !== undefined) console.error(`Path: ${error.path}`);
  console.error(`Fix: ${error.hint}`);
  return 2;
}

function reportLessonInternalError(error: unknown): number {
  // Last resort: never print a stack trace for an unexpected error; do not leak internals to the user.
  const message = error instanceof Error ? error.message : String(error);
  if (JSON_MODE) {
    return emitJsonError(
      'internal',
      message,
      2,
      'Report this output to the maintainer; this add wrote no partial entry and promote did not overwrite existing files.',
    );
  }
  console.error(`lesson: internal error: ${message}`);
  console.error('Fix: report this output to the maintainer; this add wrote no partial entry and promote did not overwrite existing files.');
  return 2;
}

function runLessonAdd(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      from: { type: 'string' },
      to: { type: 'string' },
      'allow-unsafe': { type: 'boolean' },
      ledger: { type: 'string' },
      dir: { type: 'string' },
      'break-lock': { type: 'boolean' },
      'no-wait': { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  const fromPath = values.from;
  if (fromPath === undefined) fail('Missing --from (delivery record Markdown path).', LESSON_ADD_USAGE);
  if (fromPath === '') fail('--from requires a non-empty path.', LESSON_ADD_USAGE);
  if (values.to === '') fail('--to requires operator or project.', LESSON_ADD_USAGE);
  if (values.to !== undefined && values.to !== 'operator' && values.to !== 'project') {
    fail(`Invalid --to: ${values.to} (accepts operator / project).`, LESSON_ADD_USAGE);
  }
  if (values.ledger === '') fail('--ledger requires a non-empty path.', LESSON_ADD_USAGE);
  if (values.dir === '') fail('--dir requires a non-empty directory path.', LESSON_ADD_USAGE);

  try {
    const result = addLesson({
      fromPath,
      ...(values.to !== undefined ? { to: values.to } : {}),
      ...(values['allow-unsafe'] === true ? { allowUnsafe: true } : {}),
      ...(values.ledger !== undefined ? { ledgerPath: values.ledger } : {}),
      ...(values.dir !== undefined ? { dir: values.dir } : {}),
      ...(values['break-lock'] === true ? { breakLock: true } : {}),
      ...(values['no-wait'] === true ? { noWait: true } : {}),
      cwd: process.cwd(),
    });

    if (result.kind === 'none') {
      console.log('No new entries; nothing recorded.');
      return 0;
    }
    for (const warning of result.warnings ?? []) console.error(warning);
    console.log(`Recorded ${result.id}: ${result.conclusion}`);
    return 0;
  } catch (error) {
    if (error instanceof LessonContentError) return reportLessonContentError(error);
    if (error instanceof LessonInputError) return reportLessonInputError(error);
    return reportLessonInternalError(error);
  }
}

function runLessonList(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      ledger: { type: 'string' },
      dir: { type: 'string' },
      source: { type: 'string' },
      limit: { type: 'string' },
      all: { type: 'boolean' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  if (values.ledger === '') fail('--ledger requires a non-empty path.', LESSON_LIST_USAGE);
  if (values.dir === '') fail('--dir requires a non-empty directory path.', LESSON_LIST_USAGE);
  if (values.source === '') fail('--source requires operator, project or all.', LESSON_LIST_USAGE);
  if (
    values.source !== undefined &&
    values.source !== 'operator' &&
    values.source !== 'project' &&
    values.source !== 'all'
  ) {
    fail(`Invalid --source: ${values.source} (accepts operator / project / all).`, LESSON_LIST_USAGE);
  }
  if (values.limit === '') fail('--limit requires a positive integer.', LESSON_LIST_USAGE);
  const limit = values.limit === undefined ? undefined : parseCount(values.limit, '--limit', LESSON_LIST_USAGE);

  let result: ReturnType<typeof listLessons>;
  try {
    result = listLessons({
      ...(values.ledger !== undefined ? { ledgerPath: values.ledger } : {}),
      ...(values.dir !== undefined ? { dir: values.dir } : {}),
      ...(values.source !== undefined
        ? { source: values.source as 'operator' | 'project' | 'all' }
        : {}),
      ...(limit !== undefined ? { limit } : {}),
      ...(values.all === true ? { all: true } : {}),
      cwd: process.cwd(),
    });
  } catch (error) {
    if (error instanceof LessonContentError) return reportLessonContentError(error);
    if (error instanceof LessonInputError) return reportLessonInputError(error);
    return reportLessonInternalError(error);
  }

  // --json first: even when the ledger is missing, output valid JSON ([]) and never mix in human text.
  if (values.json === true) {
    process.stdout.write(`${result.json}\n`);
    return 0;
  }
  if (result.entries.length === 0 && result.total === 0) {
    const source = values.source ?? 'all';
    if (source === 'operator') {
      console.log(
        result.operator.exists
          ? 'Operator ledger is empty'
          : `Operator ledger is empty (${result.operator.path} does not exist)`,
      );
      return 0;
    }
    if (source === 'project') {
      console.log(
        result.project.exists
          ? 'Ledger is empty'
          : `Ledger is empty (${result.project.path} does not exist)`,
      );
      return 0;
    }
    if (!result.operator.exists && !result.project.exists) {
      console.log(
        `Ledger is empty (operator ledger ${result.operator.path} does not exist; project ledger ${result.project.path} does not exist)`,
      );
    } else {
      console.log('Ledger is empty');
    }
    return 0;
  }
  for (const line of result.lines) console.log(line);
  if (result.truncated) console.log(`${result.total - result.entries.length} more; use --all to see them.`);
  return 0;
}

function runLessonPromote(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      id: { type: 'string' },
      ledger: { type: 'string' },
      dir: { type: 'string' },
      out: { type: 'string' },
      force: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  const id = values.id;
  if (id === undefined) fail('Missing --id (lesson entry ID, e.g. OP-001 / L-001).', LESSON_PROMOTE_USAGE);
  if (id === '') fail('--id requires a non-empty ID, e.g. OP-001 / L-001.', LESSON_PROMOTE_USAGE);
  if (values.ledger === '') fail('--ledger requires a non-empty path.', LESSON_PROMOTE_USAGE);
  if (values.dir === '') fail('--dir requires a non-empty directory path.', LESSON_PROMOTE_USAGE);
  if (values.out === '') fail('--out requires a non-empty file path.', LESSON_PROMOTE_USAGE);
  if (values.force === true && values.out === undefined) {
    fail('--force requires --out: without --out the proposal goes to stdout.', LESSON_PROMOTE_USAGE);
  }

  let result: ReturnType<typeof promoteLesson>;
  try {
    result = promoteLesson({
      id,
      ...(values.ledger !== undefined ? { ledgerPath: values.ledger } : {}),
      ...(values.dir !== undefined ? { dir: values.dir } : {}),
      ...(values.out !== undefined ? { outPath: values.out } : {}),
      force: values.force === true,
      cwd: process.cwd(),
    });
  } catch (error) {
    if (error instanceof LessonContentError) return reportLessonContentError(error);
    if (error instanceof LessonInputError) return reportLessonInputError(error);
    return reportLessonInternalError(error);
  }

  if (result.outPath === undefined) {
    process.stdout.write(result.markdown);
  } else {
    console.log(`Wrote ${result.outPath} (proposal · ${result.id}; ledger and kit unchanged).`);
  }
  return 0;
}

/** `--limit`: default 3; only a decimal positive integer (0, negatives, decimals and non-numbers exit 2). */
function parseSuggestLimit(raw: string | undefined): number {
  if (raw === undefined) return 3;
  if (!/^\d+$/.test(raw)) {
    fail('--limit must be a positive integer (default 3); decimals and non-numbers are not accepted.', LESSON_SUGGEST_USAGE);
  }
  const limit = Number(raw);
  if (!Number.isSafeInteger(limit) || limit <= 0) {
    fail('--limit must be a positive integer (default 3); 0 and negatives are not accepted.', LESSON_SUGGEST_USAGE);
  }
  return limit;
}

function runLessonSuggest(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      role: { type: 'string' },
      path: { type: 'string' },
      tag: { type: 'string' },
      limit: { type: 'string' },
      'include-kit': { type: 'boolean' },
      dir: { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  if (values.role === '') fail('--role requires a non-empty role, e.g. builder.', LESSON_SUGGEST_USAGE);
  if (values.path === '') fail('--path requires a non-empty path.', LESSON_SUGGEST_USAGE);
  if (values.tag === '') fail('--tag requires non-empty text.', LESSON_SUGGEST_USAGE);
  if (values.dir === '') fail('--dir requires a non-empty directory path.', LESSON_SUGGEST_USAGE);
  if (values.role === undefined && values.path === undefined && values.tag === undefined) {
    fail('Missing search criteria: provide at least one of --role, --path or --tag.', LESSON_SUGGEST_USAGE);
  }

  const limit = parseSuggestLimit(values.limit);
  const query = {
    ...(values.role !== undefined ? { role: values.role } : {}),
    ...(values.path !== undefined ? { path: values.path } : {}),
    ...(values.tag !== undefined ? { tag: values.tag } : {}),
  };
  const words = suggestQueryWords(query);
  if (words.role.length + words.path.length + words.tag.length === 0) {
    fail(
      'Empty search criteria: provide at least one non-empty term in --role/--path/--tag.',
      LESSON_SUGGEST_USAGE,
    );
  }

  const includeKit = values['include-kit'] === true;
  let result: ReturnType<typeof suggestLessons>;
  try {
    result = suggestLessons({
      query,
      limit,
      ...(includeKit ? { includeKit: true } : {}),
      ...(values.dir !== undefined ? { dir: values.dir } : {}),
      cwd: process.cwd(),
    });
  } catch (error) {
    if (error instanceof LessonContentError) return reportLessonContentError(error);
    if (error instanceof LessonInputError) return reportLessonInputError(error);
    return reportLessonInternalError(error);
  }

  // Non-fatal states such as an unavailable kit or no resolved entries go to stderr only; do not pollute JSON stdout.
  for (const warning of result.warnings) console.error(warning);

  // --json first: a missing ledger or no hits must output only valid JSON, never human text.
  if (values.json === true) {
    process.stdout.write(`${result.json}\n`);
    return 0;
  }
  // Default mode merges the operator + project sources; --include-kit adds the kit.
  if (result.lines.length === 0) {
    if (!result.exists && result.operator.state === 'missing') {
      console.log(
        `Ledger is empty (operator ledger ${result.operator.path} does not exist; project ledger ${result.ledgerPath} does not exist)`,
      );
    } else {
      console.log('No matches.');
    }
    return 0;
  }
  for (const line of result.lines) console.log(line);
  return 0;
}

function runLesson(argv: string[]): number {
  const [subcommand, ...rest] = argv;
  switch (subcommand) {
    case 'add':
      return runLessonAdd(rest);
    case 'list':
      return runLessonList(rest);
    case 'promote':
      return runLessonPromote(rest);
    case 'suggest':
      return runLessonSuggest(rest);
    case undefined:
      fail('Missing lesson subcommand (add / list / promote / suggest).', LESSON_USAGE);
      break;
    default:
      fail(`Unknown lesson subcommand: ${subcommand}`, LESSON_USAGE);
      break;
  }
  return 2;
}

function reportHandoffInputError(error: HandoffInputError): number {
  if (JSON_MODE) return emitJsonError('input', error.message, 2, error.hint, error.path);
  console.error(`handoff: ${error.message}`);
  if (error.path !== undefined) console.error(`Path: ${error.path}`);
  console.error(`Fix: ${error.hint}`);
  return 2;
}

function runHandoff(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      dir: { type: 'string' },
      out: { type: 'string' },
      force: { type: 'boolean' },
      'gate-report': { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  if (values.dir === '') fail('--dir requires a non-empty directory path.', HANDOFF_USAGE);
  if (values.out === '') fail('--out requires a non-empty file path.', HANDOFF_USAGE);
  if (values['gate-report'] === '') {
    fail('--gate-report requires a non-empty file path.', HANDOFF_USAGE);
  }
  if (values.force === true && values.out === undefined) {
    fail('--force requires --out: without --out the handoff facts go to stdout.', HANDOFF_USAGE);
  }

  let result: ReturnType<typeof generateHandoff>;
  try {
    result = generateHandoff({
      ...(values.dir !== undefined ? { dir: values.dir } : {}),
      ...(values.out !== undefined ? { outPath: values.out } : {}),
      ...(values['gate-report'] !== undefined ? { gateReportPath: values['gate-report'] } : {}),
      force: values.force === true,
      cwd: process.cwd(),
    });
  } catch (error) {
    if (error instanceof HandoffInputError) return reportHandoffInputError(error);
    // Last resort: do not print a stack trace for an unexpected error either.
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) {
      return emitJsonError(
        'internal',
        message,
        2,
        'Report this output to the maintainer; handoff only reads git and project files and writes only with --out.',
      );
    }
    console.error(`handoff: internal error: ${message}`);
    console.error('Fix: report this output to the maintainer; handoff only reads git and project files and writes only with --out.');
    return 2;
  }

  if (values.json === true) {
    process.stdout.write(`${JSON.stringify(withSchema(result.facts))}\n`);
  } else if (result.outPath !== undefined) {
    console.log(
      `Wrote ${result.outPath} (handoff facts: ${result.facts.unverified.length} unverified items; judgement and next steps left blank).`,
    );
  } else {
    process.stdout.write(result.markdown);
  }
  return 0;
}

function reportReviewInputError(error: ReviewInputError): number {
  if (JSON_MODE) return emitJsonError('input', error.message, 2, error.hint, error.path);
  console.error(`review: ${error.message}`);
  if (error.path !== undefined) console.error(`Path: ${error.path}`);
  console.error(`Fix: ${error.hint}`);
  return 2;
}

function runReview(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      tasks: { type: 'string' },
      dir: { type: 'string' },
      out: { type: 'string' },
      force: { type: 'boolean' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  const tasksRaw = values.tasks;
  if (tasksRaw === undefined) {
    fail('Missing --tasks (comma-separated task IDs, e.g. REVIEW-01,TASK-02).', REVIEW_USAGE);
  }
  if (tasksRaw === '') fail('--tasks requires at least one task ID.', REVIEW_USAGE);
  if (values.dir === '') fail('--dir requires a non-empty directory path.', REVIEW_USAGE);
  if (values.out === '') fail('--out requires a non-empty file path.', REVIEW_USAGE);
  if (values.force === true && values.out === undefined) {
    fail('--force requires --out: without --out the review pack goes to stdout.', REVIEW_USAGE);
  }

  const parsedTasks = parseTaskIds(tasksRaw);
  if (parsedTasks.invalid !== undefined) {
    fail(
      `Invalid task ID: ${parsedTasks.invalid} (letters, digits, underscores and hyphens only).`,
      REVIEW_USAGE,
    );
  }

  let result: ReturnType<typeof generateReview>;
  try {
    result = generateReview({
      taskIds: parsedTasks.ids,
      ...(values.dir !== undefined ? { dir: values.dir } : {}),
      ...(values.out !== undefined ? { outPath: values.out } : {}),
      force: values.force === true,
      cwd: process.cwd(),
    });
  } catch (error) {
    if (error instanceof ReviewInputError) return reportReviewInputError(error);
    // Last resort: do not print a stack trace for an unexpected error either.
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) {
      return emitJsonError(
        'internal',
        message,
        2,
        'Report this output to the maintainer; review only reads task packages/receipts/gate reports and writes only with --out.',
      );
    }
    console.error(`review: internal error: ${message}`);
    console.error('Fix: report this output to the maintainer; review only reads task packages/receipts/gate reports and writes only with --out.');
    return 2;
  }

  if (values.json === true) {
    const data = {
      ok: true,
      asOf: result.pack.asOf,
      tasks: result.pack.tasks,
      gate: result.pack.gate,
    };
    process.stdout.write(`${JSON.stringify(withSchema(data))}\n`);
  } else if (result.outPath !== undefined) {
    console.log(
      `Wrote ${result.outPath} (change-batch review pack: ${result.pack.tasks.length} tasks; suggested next step left blank).`,
    );
  } else {
    process.stdout.write(result.markdown);
  }
  return 0;
}

function reportProjectStatusInputError(error: ProjectStatusInputError): number {
  if (JSON_MODE) return emitJsonError('input', error.message, 2, error.hint, error.path);
  console.error(`project-status: ${error.message}`);
  if (error.path !== undefined) console.error(`Path: ${error.path}`);
  console.error(`Fix: ${error.hint}`);
  return 2;
}

function runProjectStatus(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      root: { type: 'string', multiple: true },
      limit: { type: 'string' },
      cursor: { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });
  for (const root of values.root ?? []) {
    if (root === '') fail('--root requires a non-empty directory path.', PROJECT_STATUS_USAGE);
  }
  if (values.limit === '') fail('--limit requires a positive integer.', PROJECT_STATUS_USAGE);
  if (values.cursor === '') fail('--cursor requires the opaque cursor string from a previous run.', PROJECT_STATUS_USAGE);
  const limit = values.limit === undefined ? STATUS_SCAN_CAPS.defaultProjectLimit : parseCount(values.limit, '--limit', PROJECT_STATUS_USAGE);

  let roots = values.root ?? [];
  if (roots.length === 0) {
    const envRoots = (process.env.FLOW_PROJECT_STATUS_ROOTS ?? '')
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item !== '');
    if (envRoots.length > 0) roots = envRoots;
    else fail('Missing --root: project-status only observes explicit authorized roots (or FLOW_PROJECT_STATUS_ROOTS), never the current directory.', PROJECT_STATUS_USAGE);
  }

  let result: ReturnType<typeof buildProjectStatusReport>;
  try {
    result = buildProjectStatusReport({
      roots,
      limit,
      ...(values.cursor !== undefined ? { cursor: values.cursor } : {}),
      cwd: process.cwd(),
    });
  } catch (error) {
    if (error instanceof ProjectStatusInputError) return reportProjectStatusInputError(error);
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) {
      return emitJsonError('internal', message, 2, 'Report this output to the maintainer; project-status reads an allowlist and writes nothing.');
    }
    console.error(`project-status: internal error: ${message}`);
    return 2;
  }

  if (values.json === true) {
    process.stdout.write(`${JSON.stringify(result.envelope)}\n`);
  } else {
    process.stdout.write(`${result.markdown}\n`);
  }
  return 0;
}

function reportScorecardInputError(error: ScorecardInputError): number {
  if (JSON_MODE) return emitJsonError('input', error.message, 2, error.hint);
  console.error(`scorecard: ${error.message}`);
  console.error(`Fix: ${error.hint}`);
  return 2;
}

function runScorecard(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      root: { type: 'string', multiple: true },
      role: { type: 'string' },
      from: { type: 'string' },
      to: { type: 'string' },
      'as-of': { type: 'string' },
      cursor: { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });
  for (const root of values.root ?? []) {
    if (root === '') fail('--root requires a non-empty authorized-root id.', SCORECARD_USAGE);
  }
  if (values.cursor === '') fail('--cursor requires the opaque cursor string from a previous run.', SCORECARD_USAGE);

  const request: Parameters<typeof buildScorecardReport>[0]['request'] = {};
  if (values.root !== undefined) request.roots = values.root;
  if (values.role !== undefined) request.role = values.role;
  if (values.from !== undefined || values.to !== undefined) {
    request.window = { ...(values.from !== undefined ? { from: values.from } : {}), ...(values.to !== undefined ? { to: values.to } : {}) };
  }
  if (values['as-of'] !== undefined) request.asOf = values['as-of'];
  if (values.cursor !== undefined) request.cursor = values.cursor;

  let result: ReturnType<typeof buildScorecardReport>;
  try {
    result = buildScorecardReport({ request, env: process.env });
  } catch (error) {
    if (error instanceof ScorecardInputError) return reportScorecardInputError(error);
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) {
      return emitJsonError('internal', message, 2, 'Report this output to the maintainer; scorecard reads an allowlist and writes nothing.');
    }
    console.error(`scorecard: internal error: ${message}`);
    return 2;
  }

  if (values.json === true) {
    process.stdout.write(`${JSON.stringify(result.envelope)}\n`);
  } else {
    process.stdout.write(`${result.markdown}\n`);
  }
  return 0;
}

function reportGuardInputError(error: GuardInputError): number {
  if (JSON_MODE) return emitJsonError('input', error.message, 2, error.hint, error.path);
  console.error(`guard: ${error.message}`);
  if (error.path !== undefined) console.error(`Path: ${error.path}`);
  console.error(`Fix: ${error.hint}`);
  return 2;
}

function reportGuardConflictError(error: GuardConflictError): number {
  if (JSON_MODE) return emitJsonError('conflict', error.message, 1, error.hint, error.path);
  console.error(`guard: ${error.message}`);
  if (error.path !== undefined) console.error(`Path: ${error.path}`);
  console.error(`Fix: ${error.hint}`);
  return 1;
}

function runGuardInstall(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      force: { type: 'boolean' },
      dir: { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });
  if (values.dir === '') fail('--dir requires a non-empty directory path.', GUARD_INSTALL_USAGE);

  let result: ReturnType<typeof installGuard>;
  try {
    result = installGuard({
      cwd: process.cwd(),
      ...(values.dir !== undefined ? { dir: values.dir } : {}),
      force: values.force === true,
    });
  } catch (error) {
    if (error instanceof GuardConflictError) return reportGuardConflictError(error);
    if (error instanceof GuardInputError) return reportGuardInputError(error);
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) {
      return emitJsonError(
        'internal',
        message,
        2,
        'Report this output to the maintainer; guard install only writes the hooks directory and the backup file.',
      );
    }
    console.error(`guard: internal error: ${message}`);
    return 2;
  }

  if (values.json === true) {
    process.stdout.write(`${JSON.stringify(withSchema(result))}\n`);
  } else if (result.action === 'unchanged') {
    console.log(`pre-push: up to date (idempotent), ${result.hookPath}`);
  } else if (result.action === 'overwritten') {
    console.log(
      `pre-push: overwritten ${result.hookPath} (old hook backup: ${result.backupPath ?? 'none'})`,
    );
  } else {
    console.log(`pre-push: installed ${result.hookPath} (0755)`);
  }
  return 0;
}

function runGuardStatus(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      dir: { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });
  if (values.dir === '') fail('--dir requires a non-empty directory path.', GUARD_STATUS_USAGE);

  let result: ReturnType<typeof guardStatus>;
  try {
    result = guardStatus({
      cwd: process.cwd(),
      ...(values.dir !== undefined ? { dir: values.dir } : {}),
    });
  } catch (error) {
    if (error instanceof GuardInputError) return reportGuardInputError(error);
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) {
      return emitJsonError('internal', message, 2, 'Report this output to the maintainer.');
    }
    console.error(`guard: internal error: ${message}`);
    return 2;
  }

  if (values.json === true) {
    process.stdout.write(`${JSON.stringify(withSchema(result))}\n`);
    return 0;
  }
  if (result.status === 'not-git') {
    console.log('pre-push: not-git (not a git repository; cannot inspect or install)');
  } else if (result.status === 'missing') {
    console.log('pre-push: missing (not installed; run flow guard install)');
  } else if (result.status === 'outdated') {
    console.log(
      `pre-push: outdated (differs from the built-in hook; flow guard install --force backs up then overwrites): ${result.hookPath ?? ''}`,
    );
  } else {
    console.log(`pre-push: installed (${result.executable ? '0755' : 'not executable'}): ${result.hookPath ?? ''}`);
  }
  return 0;
}

function runGuard(argv: string[]): number {
  const [subcommand, ...rest] = argv;
  if (subcommand === 'install') return runGuardInstall(rest);
  if (subcommand === 'status') return runGuardStatus(rest);
  if (subcommand === undefined) fail('Missing guard subcommand (install / status).', GUARD_USAGE);
  fail(`Unknown guard subcommand: ${subcommand} (available: install / status)`, GUARD_USAGE);
}

function reportPushInputError(error: PushInputError): number {
  if (JSON_MODE) return emitJsonError('input', error.message, error.exitCode, error.hint, error.path);
  console.error(`push: ${error.message}`);
  if (error.path !== undefined) console.error(`Path: ${error.path}`);
  console.error(`Fix: ${error.hint}`);
  return error.exitCode;
}

function runPush(argv: string[]): number {
  // Arguments after `--` belong to git push: split them out first so this command's option parser does not consume them.
  const separator = argv.indexOf('--');
  const optionArgs = separator === -1 ? argv : argv.slice(0, separator);
  const passThrough = separator === -1 ? [] : argv.slice(separator + 1);

  const { values } = parseArgs({
    args: optionArgs,
    options: {
      review: { type: 'string' },
      now: { type: 'boolean' },
      reason: { type: 'string' },
      'dry-run': { type: 'boolean' },
      dir: { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  if (values.review === '') fail('--review requires a non-empty file path.', PUSH_USAGE);
  if (values.dir === '') fail('--dir requires a non-empty directory path.', PUSH_USAGE);

  let result: ReturnType<typeof push>;
  try {
    result = push({
      cwd: process.cwd(),
      ...(values.dir !== undefined ? { dir: values.dir } : {}),
      ...(values.review !== undefined ? { reviewPath: values.review } : {}),
      now: values.now === true,
      ...(values.reason !== undefined ? { reason: values.reason } : {}),
      dryRun: values['dry-run'] === true,
      passThrough,
      captureGitOutput: values.json === true,
    });
  } catch (error) {
    if (error instanceof PushInputError) return reportPushInputError(error);
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) {
      return emitJsonError(
        'internal',
        message,
        2,
        'Report this output to the maintainer; nothing was pushed or the token was cleaned up.',
      );
    }
    console.error(`push: internal error: ${message}`);
    console.error('Fix: report this output to the maintainer; nothing was pushed or the token was cleaned up.');
    return 2;
  }

  if (values.json === true) {
    const { ok, dryRun, mode, head, gitDir, tokenPath, token, argv: recorded, command, cwd, runId, durationMs, gitExitCode, runLog, reviewAsOf, reason, stdoutTail, stderrTail } = result;
    process.stdout.write(
      `${JSON.stringify(
        withSchema({
          ok,
          dryRun,
          mode,
          head,
          gitDir,
          tokenPath,
          token,
          argv: recorded,
          command,
          cwd,
          runId,
          durationMs,
          gitExitCode,
          runLog,
          ...(reviewAsOf === undefined ? {} : { reviewAsOf }),
          ...(reason === undefined ? {} : { reason }),
          ...(stdoutTail === undefined ? {} : { stdoutTail }),
          ...(stderrTail === undefined ? {} : { stderrTail }),
        }),
      )}\n`,
    );
  } else if (result.dryRun) {
    for (const line of renderPushDryRun(result)) console.log(line);
  } else if (result.ok) {
    console.log(renderPushResult(result));
  } else {
    console.error(renderPushResult(result));
  }

  if (result.runLog.warning !== undefined) {
    console.error(`push: warning: no run-log entry was written (${result.runLog.warning}); the push result is unaffected.`);
  }
  return result.dryRun ? 0 : (result.gitExitCode ?? 1);
}

function reportGateInputError(error: GateInputError): number {
  if (JSON_MODE) return emitJsonError('config', error.message, 2, error.hint, error.path);
  console.error(`gate: ${error.message}`);
  if (error.path !== undefined) console.error(`Path: ${error.path}`);
  console.error(`Fix: ${error.hint}`);
  return 2;
}

function renderFormalSummary(result: {
  credentialPath: string | null;
  credentialSha256: string | null;
  reportSha256: string | null;
  approvalSha256: string;
  indexEntry: { runId: string; prevHash: string | null; entryHash: string } | null;
}): string[] {
  const lines: string[] = [];
  if (result.credentialPath === null) {
    lines.push('Formal run not signed: no credential was written.');
    return lines;
  }
  lines.push(`Formal credential: ${result.credentialPath}`);
  lines.push(`Approval sha256: ${result.approvalSha256}`);
  lines.push(`Report sha256: ${result.reportSha256 ?? 'unknown'}`);
  lines.push(`Credential sha256: ${result.credentialSha256 ?? 'unknown'}`);
  if (result.indexEntry !== null) {
    lines.push(
      `Archive index entry: runId=${result.indexEntry.runId} prevHash=${result.indexEntry.prevHash ?? 'null'} entryHash=${result.indexEntry.entryHash}`,
    );
  }
  return lines;
}

function runGateApprovalDraft(argv: string[]): number {
  const [operation, ...args] = argv;
  if (operation !== 'new' && operation !== 'status') fail('Use approval new or approval status.', GATE_APPROVAL_DRAFT_USAGE);
  const common = { batch: { type: 'string' }, dir: { type: 'string' }, json: { type: 'boolean' } } as const;
  const parserOptions = { args, strict: true, allowPositionals: false } as const;
  const location = (batch: string | undefined, dir: string | undefined) => {
    if (!batch || dir === '') fail('A non-empty --batch and, if provided, --dir are required.', GATE_APPROVAL_DRAFT_USAGE);
    return { cwd: process.cwd(), batch, ...(dir !== undefined ? { dir } : {}) };
  };
  try {
    // Keep these options entirely separate from formal gate flags.
    if (operation === 'new') {
      const { values } = parseArgs({ ...parserOptions, options: { ...common, out: { type: 'string' },
        environment: { type: 'string' }, scope: { type: 'string', multiple: true }, 'budget-minutes': { type: 'string' } } });
      const { out, environment, scope, 'budget-minutes': budget } = values;
      if (!out || !environment || !scope || !budget || !/^[1-9][0-9]*$/.test(budget)) {
        fail('--out, --environment, --scope, and integer --budget-minutes are required.', GATE_APPROVAL_DRAFT_USAGE);
      }
      const result = writeGateApprovalDraft({ ...location(values.batch, values.dir), draftPath: out, scope,
        environmentTarget: environment, budgetMinutes: Number(budget) });
      if (JSON_MODE || values.json) console.log(JSON.stringify(withSchema(result)));
      else {
        console.log(`UNSIGNED (no authorization): ${result.draftPath}`);
        console.log(`Review HEAD ${result.draft.reviewInput.targetHead} · batch ${values.batch} · SHA-256 ${result.draft.reviewInputSha256}`);
      }
      return 0;
    }
    const { values } = parseArgs({ ...parserOptions, options: { ...common, draft: { type: 'string' } } });
    if (!values.draft) fail('--draft is required.', GATE_APPROVAL_DRAFT_USAGE);
    const result = inspectGateApprovalDraft({ ...location(values.batch, values.dir), draftPath: values.draft });
    if (JSON_MODE || values.json) console.log(JSON.stringify(withSchema(result)));
    else {
      console.log(`UNSIGNED (no authorization) · ${result.state}${result.reasons.length ? `: ${result.reasons.join(', ')}` : ''}`);
      console.log(`Draft HEAD ${result.draft.reviewInput.targetHead}; review target HEAD ${result.reviewTarget.targetHead} · batch ${result.reviewTarget.batch}`);
      if (result.state === 'STALE') console.log('Create a new unsigned draft for review.');
    }
    return result.state === 'CURRENT' ? 0 : 1;
  } catch (error) {
    if (error instanceof GateInputError) return reportGateInputError(error);
    if (error instanceof ApprovalDraftError) fail(error.message, GATE_APPROVAL_DRAFT_USAGE);
    throw error;
  }
}

function runGateCommand(argv: string[]): number {
  if (argv[0] === 'approval') return runGateApprovalDraft(argv.slice(1));
  const { values } = parseArgs({
    args: argv,
    options: {
      config: { type: 'string' },
      dir: { type: 'string' },
      report: { type: 'string' },
      'dry-run': { type: 'boolean' },
      formal: { type: 'boolean' },
      approval: { type: 'string' },
      verify: { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  if (values.config === '') fail('--config requires a non-empty file path.', GATE_USAGE);
  if (values.dir === '') fail('--dir requires a non-empty directory path.', GATE_USAGE);
  if (values.report === '') fail('--report requires a non-empty file path.', GATE_USAGE);
  if (values.approval === '') fail('--approval requires a non-empty file path.', GATE_USAGE);
  if (values.verify === '') fail('--verify requires a non-empty file path.', GATE_USAGE);

  const signing = values.formal === true || values.approval !== undefined;
  const verifying = values.verify !== undefined;
  if (verifying && signing) {
    fail('--verify cannot be combined with --formal or --approval: verification is read-only.', GATE_USAGE);
  }
  if (verifying && values['dry-run'] === true) {
    fail('--verify cannot be combined with --dry-run.', GATE_USAGE);
  }
  if (verifying && values.report !== undefined) {
    fail('--verify is read-only and does not accept --report.', GATE_USAGE);
  }
  if (values.formal === true && values.approval === undefined) {
    fail('--formal requires --approval=<path>: signing is explicit, never implicit.', GATE_USAGE);
  }
  if (values.approval !== undefined && values.formal !== true) {
    fail('--approval requires --formal: approval alone is not a signing mode.', GATE_USAGE);
  }
  if (values['dry-run'] === true && signing) {
    fail('--dry-run cannot be combined with --formal or --approval: a preview never signs.', GATE_USAGE);
  }

  const options = {
    ...(values.config !== undefined ? { configPath: values.config } : {}),
    ...(values.dir !== undefined ? { dir: values.dir } : {}),
    ...(values.report !== undefined ? { reportPath: values.report } : {}),
    cwd: process.cwd(),
  };

  try {
    if (verifying) {
      const result = verifyGateCredential({ ...options, credentialPath: values.verify as string });
      if (values.json === true) {
        process.stdout.write(`${JSON.stringify(withSchema(result))}\n`);
      } else if (result.ok) {
        console.log(`verify passed: runId=${result.runId ?? 'unknown'} credential=${result.credentialPath}`);
        console.log(`archive: ${result.archiveDir ?? 'unknown'} (${result.indexLength} index entr${result.indexLength === 1 ? 'y' : 'ies'})`);
      } else {
        console.log(`verify failed: runId=${result.runId ?? 'unknown'} credential=${result.credentialPath}`);
        for (const issue of result.issues) console.log(`  [${issue.code}] ${issue.message}`);
      }
      return result.ok ? 0 : 1;
    }

    if (values['dry-run'] === true) {
      const plan = runGateDryRun(options);
      if (values.json === true) {
        process.stdout.write(`${JSON.stringify(withSchema(plan))}\n`);
      } else {
        for (const line of renderGateDryRunHuman(plan)) console.log(line);
      }
      return 0;
    }

    if (signing) {
      const result = runGateFormal({
        ...options,
        approvalPath: values.approval as string,
        runIdExplicit: RUN_ID_EXPLICIT,
      });
      if (values.json === true) {
        process.stdout.write(
          `${JSON.stringify(
            withSchema({
              ...result.report,
              formal: {
                ...(result.report.formal ?? {}),
                credentialPath: result.credentialPath,
                credentialSha256: result.credentialSha256,
                reportSha256: result.reportSha256,
                approvalSha256: result.approvalSha256,
                indexEntry: result.indexEntry,
              },
            }),
          )}\n`,
        );
      } else {
        for (const line of renderGateHuman(result.report)) console.log(line);
        for (const line of renderFormalSummary(result)) console.log(line);
        if (!result.reconciliation.ok) {
          for (const mismatch of result.reconciliation.mismatches) {
            console.log(`  [case ${mismatch.code}] ${mismatch.message}`);
          }
        }
      }
      return result.report.ok && result.credentialPath !== null ? 0 : 1;
    }

    const result = runGate(options);
    if (values.json === true) {
      process.stdout.write(`${JSON.stringify(withSchema(result.report))}\n`);
    } else {
      for (const line of renderGateHuman(result.report)) console.log(line);
    }
    return result.report.ok ? 0 : 1;
  } catch (error) {
    if (error instanceof GateInputError) return reportGateInputError(error);
    // Last resort: do not print a stack trace for an unexpected error either.
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) {
      return emitJsonError(
        'internal',
        message,
        2,
        'Report this output to the maintainer; gate does not auto-fix or retry.',
      );
    }
    console.error(`gate: internal error: ${message}`);
    console.error('Fix: report this output to the maintainer; gate does not auto-fix or retry.');
    return 2;
  }
}

function reportEvidenceInputError(error: EvidenceInputError): number {
  if (JSON_MODE) return emitJsonError('input', error.message, 2, error.hint, error.path);
  console.error(`evidence: ${error.message}`);
  if (error.path !== undefined) console.error(`Path: ${error.path}`);
  console.error(`Fix: ${error.hint}`);
  return 2;
}

function reportEvidenceConflictError(error: EvidenceConflictError): number {
  if (JSON_MODE) return emitJsonError('conflict', error.message, 1, error.hint, error.path);
  console.error(`evidence: ${error.message}`);
  if (error.path !== undefined) console.error(`Path: ${error.path}`);
  console.error(`Fix: ${error.hint}`);
  return 1;
}

function reportEvidenceInternalError(error: unknown): number {
  // Last resort: do not print a stack trace for an unexpected error either.
  const message = error instanceof Error ? error.message : String(error);
  if (JSON_MODE) {
    return emitJsonError(
      'internal',
      message,
      2,
      'Report this output to the maintainer; the index is not updated when add fails.',
    );
  }
  console.error(`evidence: internal error: ${message}`);
  console.error('Fix: report this output to the maintainer; the index is not updated when add fails.');
  return 2;
}

function runEvidenceAdd(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      from: { type: 'string' },
      topic: { type: 'string' },
      date: { type: 'string' },
      command: { type: 'string' },
      dir: { type: 'string' },
      force: { type: 'boolean' },
      'break-lock': { type: 'boolean' },
      'no-wait': { type: 'boolean' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  const fromPath = values.from;
  if (fromPath === undefined) fail('Missing --from (evidence source file path).', EVIDENCE_ADD_USAGE);
  if (fromPath === '') fail('--from requires a non-empty path.', EVIDENCE_ADD_USAGE);

  const topic = values.topic;
  if (topic === undefined) fail('Missing --topic (evidence topic).', EVIDENCE_ADD_USAGE);
  if (topic === '') fail('--topic requires a non-empty topic.', EVIDENCE_ADD_USAGE);

  if (values.date === '') fail('--date requires YYYY-MM-DD; omit it to use the local day.', EVIDENCE_ADD_USAGE);
  if (values.command === '') {
    fail('--command requires a non-empty command description; omit it to record no command.', EVIDENCE_ADD_USAGE);
  }
  if (values.dir === '') fail('--dir requires a non-empty directory path.', EVIDENCE_ADD_USAGE);

  let result: ReturnType<typeof addEvidence>;
  try {
    result = addEvidence({
      fromPath,
      topic,
      ...(values.date !== undefined ? { date: values.date } : {}),
      ...(values.command !== undefined ? { command: values.command } : {}),
      ...(values.dir !== undefined ? { dir: values.dir } : {}),
      force: values.force === true,
      ...(values['break-lock'] === true ? { breakLock: true } : {}),
      ...(values['no-wait'] === true ? { noWait: true } : {}),
      cwd: process.cwd(),
    });
  } catch (error) {
    if (error instanceof EvidenceConflictError) return reportEvidenceConflictError(error);
    if (error instanceof EvidenceInputError) return reportEvidenceInputError(error);
    return reportEvidenceInternalError(error);
  }

  if (values.json === true) {
    process.stdout.write(
      `${JSON.stringify({ schemaVersion: JSON_SCHEMA_VERSION, entry: result.entry })}\n`,
    );
  } else {
    console.log(
      `Registered ${result.entry.name} (sha256 ${result.entry.sha256.slice(0, 8)}…, ${result.entry.size} bytes)`,
    );
  }
  return 0;
}

function runEvidenceList(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      dir: { type: 'string' },
      limit: { type: 'string' },
      all: { type: 'boolean' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  if (values.dir === '') fail('--dir requires a non-empty directory path.', EVIDENCE_LIST_USAGE);
  if (values.limit === '') fail('--limit requires a positive integer.', EVIDENCE_LIST_USAGE);
  const limit = values.limit === undefined ? undefined : parseCount(values.limit, '--limit', EVIDENCE_LIST_USAGE);

  let result: ReturnType<typeof listEvidence>;
  try {
    result = listEvidence({
      ...(values.dir !== undefined ? { dir: values.dir } : {}),
      ...(limit !== undefined ? { limit } : {}),
      ...(values.all === true ? { all: true } : {}),
      cwd: process.cwd(),
    });
  } catch (error) {
    if (error instanceof EvidenceInputError) return reportEvidenceInputError(error);
    return reportEvidenceInternalError(error);
  }

  if (values.json === true) {
    process.stdout.write(
      `${JSON.stringify({
        schemaVersion: JSON_SCHEMA_VERSION,
        entries: result.entries,
        total: result.total,
        truncated: result.truncated,
      })}\n`,
    );
  } else if (result.entries.length === 0) {
    console.log('No evidence entries.');
  } else {
    for (const entry of result.entries) console.log(renderEvidenceLine(entry));
    if (result.truncated) console.log(`${result.total - result.entries.length} more; use --all to see them.`);
  }
  return 0;
}


function reportRunLogError(error: RunLogInputError): number {
  if (JSON_MODE) return emitJsonError('input', error.message, 2, error.hint, error.path);
  console.error(`log: ${error.message}`);
  if (error.path !== undefined) console.error(`Path: ${error.path}`);
  console.error(`Fix: ${error.hint}`);
  return 2;
}

function parseCount(text: string, option: string, usage: string, allowZero = false): number {
  if (!/^\d+$/.test(text)) {
    fail(`${option} must be a ${allowZero ? 'non-negative' : 'positive'} integer.`, usage);
  }
  const value = Number(text);
  if (!Number.isSafeInteger(value) || (!allowZero && value <= 0)) {
    fail(`${option} must be a ${allowZero ? 'non-negative' : 'positive'} integer.`, usage);
  }
  return value;
}

function runLogPrune(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      dir: { type: 'string' },
      keep: { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });
  if (values.dir === '') fail('--dir requires a non-empty directory path.', LOG_USAGE);
  if (values.keep === '') fail('--keep requires a non-negative integer.', LOG_USAGE);
  const keep = values.keep === undefined ? 500 : parseCount(values.keep, '--keep', LOG_USAGE, true);

  let result: ReturnType<typeof pruneRunRecordsFile>;
  try {
    const projectDir = resolveLogProjectDir(process.cwd(), values.dir);
    result = pruneRunRecordsFile(projectDir, keep);
  } catch (error) {
    if (error instanceof RunLogInputError) return reportRunLogError(error);
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) {
      return emitJsonError('internal', message, 2, 'Report this output to the maintainer; the ledger was not replaced.');
    }
    console.error(`log: internal error: ${message}`);
    return 2;
  }

  if (values.json === true) {
    process.stdout.write(`${JSON.stringify(withSchema(result))}\n`);
  } else {
    console.log(`Run log: ${result.before} entries -> ${result.after} entries (kept ${keep})`);
    if (result.invalid > 0) console.error(`Warning: dropped ${result.invalid} unparsable records.`);
  }
  return 0;
}

function runLogList(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      dir: { type: 'string' },
      limit: { type: 'string' },
      all: { type: 'boolean' },
      since: { type: 'string' },
      actor: { type: 'string' },
      command: { type: 'string' },
      stats: { type: 'boolean' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });
  if (values.dir === '') fail('--dir requires a non-empty directory path.', LOG_USAGE);
  if (values.limit === '') fail('--limit requires a positive integer.', LOG_USAGE);
  if (values.since === '') fail('--since requires YYYY-MM-DD or an ISO time.', LOG_USAGE);
  if (values.actor === '') fail('--actor requires a non-empty value.', LOG_USAGE);
  if (values.command === '') fail('--command requires a non-empty value.', LOG_USAGE);
  const limit = values.limit === undefined ? 20 : parseCount(values.limit, '--limit', LOG_USAGE);

  let result: ReturnType<typeof readRunRecords>;
  try {
    const projectDir = resolveLogProjectDir(process.cwd(), values.dir);
    result = readRunRecords(projectDir);
  } catch (error) {
    if (error instanceof RunLogInputError) return reportRunLogError(error);
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) {
      return emitJsonError('internal', message, 2, 'Report this output to the maintainer.');
    }
    console.error(`log: internal error: ${message}`);
    return 2;
  }

  const filtered = filterRunRecords(result.records, {
    ...(values.since !== undefined ? { since: values.since } : {}),
    ...(values.actor !== undefined ? { actor: values.actor } : {}),
    ...(values.command !== undefined ? { command: values.command } : {}),
  });

  if (values.stats === true) {
    const stats = computeRunStats(filtered);
    if (values.json === true) {
      process.stdout.write(
        `${JSON.stringify(withSchema({ stats, total: filtered.length, invalid: result.invalid }))}\n`,
      );
    } else if (filtered.length === 0) {
      console.log('Run log is empty or has no matching records');
    } else {
      for (const item of stats) {
        console.log(
          `${item.command}  n=${item.total}  ok=${item.ok}  ${item.successRate}%  p50=${item.p50Ms}ms  p95=${item.p95Ms}ms  lastFail=${item.lastFailureAt ?? '-'}`,
        );
      }
      if (result.invalid > 0) console.error(`Warning: skipped ${result.invalid} unparsable ledger lines.`);
    }
    return 0;
  }

  const effective = values.all === true ? filtered.length : limit;
  const entries = takeRecentRunRecords(filtered, effective);
  const truncated = entries.length < filtered.length;

  if (values.json === true) {
    process.stdout.write(
      `${JSON.stringify(withSchema({ entries, total: filtered.length, truncated, invalid: result.invalid }))}\n`,
    );
  } else if (entries.length === 0) {
    console.log('Run log is empty or has no matching records');
  } else {
    for (const entry of entries) {
      console.log(
        `${entry.ts}  ${entry.runId}  ${entry.ok ? 'ok' : 'FAIL'}  ${entry.command}  ${entry.durationMs}ms  ${entry.actor}${entry.ci ? ' (CI)' : ''}`,
      );
    }
    if (truncated) console.log(`${filtered.length - entries.length} more; use --all to see them.`);
    if (result.invalid > 0) console.error(`Warning: skipped ${result.invalid} unparsable ledger lines.`);
  }
  return 0;
}

function runLog(argv: string[]): number {
  const [subcommand, ...rest] = argv;
  if (subcommand === 'prune') return runLogPrune(rest);
  if (subcommand !== undefined && subcommand !== '' && !subcommand.startsWith('-')) {
    fail(`Unknown log subcommand: ${subcommand} (available: prune)`, LOG_USAGE);
  }
  return runLogList(argv);
}

function runEvidenceVerify(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      dir: { type: 'string' },
      fix: { type: 'boolean' },
      'break-lock': { type: 'boolean' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });
  if (values.dir === '') fail('--dir requires a non-empty directory path.', EVIDENCE_VERIFY_USAGE);

  let result: ReturnType<typeof verifyEvidence>;
  try {
    result = verifyEvidence({
      ...(values.dir !== undefined ? { dir: values.dir } : {}),
      ...(values.fix === true ? { fix: true } : {}),
      ...(values['break-lock'] === true ? { breakLock: true } : {}),
      cwd: process.cwd(),
    });
  } catch (error) {
    if (error instanceof EvidenceInputError) return reportEvidenceInputError(error);
    return reportEvidenceInternalError(error);
  }

  if (values.json === true) {
    process.stdout.write(`${JSON.stringify(withSchema(result))}\n`);
  } else if (result.issues.length === 0) {
    console.log(`Evidence consistent: ${result.entries} entries`);
    if (result.fixed) console.log(`Fixed ${result.fixedCount} items`);
  } else {
    console.log(`Evidence issues: ${result.issues.length}`);
    for (const issue of result.issues) {
      console.log(`[${issue.kind}] ${issue.name}: ${issue.detail}`);
    }
    if (result.fixed) console.log(`Fixed ${result.fixedCount} items; remaining issues need manual handling.`);
  }
  return result.issues.length === 0 ? 0 : 1;
}

function runEvidence(argv: string[]): number {
  const [subcommand, ...rest] = argv;
  switch (subcommand) {
    case 'add':
      return runEvidenceAdd(rest);
    case 'list':
      return runEvidenceList(rest);
    case 'verify':
      return runEvidenceVerify(rest);
    case 'manifest':
      return runEvidenceManifest(rest);
    case undefined:
      fail('Missing evidence subcommand (add / list / verify).', EVIDENCE_USAGE);
      break;
    default:
      fail(`Unknown evidence subcommand: ${subcommand}`, EVIDENCE_USAGE);
      break;
  }
  return 2;
}

function reportAutoError(error: AutoInputError): number {
  if (JSON_MODE) {
    return emitJsonError('input', error.message, 2, error.hint, error.path);
  }
  console.error(`auto: ${error.message}`);
  console.error(`Fix: ${error.hint}`);
  return 2;
}

function runAuto(argv: string[]): number {
  const [subcommand, ...rest] = argv;
  if (subcommand === undefined) fail('Missing auto subcommand (status / next).', AUTO_USAGE);
  if (subcommand !== 'status' && subcommand !== 'next' && subcommand !== 'run') {
    fail(`Unknown auto subcommand: ${subcommand}`, AUTO_USAGE);
  }

  const { values } = parseArgs({
    args: rest,
    options: {
      task: { type: 'string' },
      dir: { type: 'string' },
      base: { type: 'string' },
      yes: { type: 'boolean' },
      'max-steps': { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  if (values.task === '') fail('--task requires a non-empty path.', AUTO_USAGE);
  if (values.dir === '') fail('--dir requires a non-empty directory path.', AUTO_USAGE);
  if (values.base === '') fail('--base requires a non-empty git reference.', AUTO_USAGE);
  const maxStepsText = values['max-steps'];
  if (maxStepsText === '') fail('--max-steps requires a positive integer.', AUTO_USAGE);
  const maxSteps = maxStepsText === undefined ? 10 : Number(maxStepsText);
  if (!Number.isInteger(maxSteps) || maxSteps < 1) {
    fail('--max-steps must be a positive integer.', AUTO_USAGE);
  }

  const options = {
    cwd: process.cwd(),
    yes: values.yes === true,
    ...(values.task !== undefined ? { taskPath: values.task } : {}),
    ...(values.dir !== undefined ? { dir: values.dir } : {}),
    ...(values.base !== undefined ? { base: values.base } : {}),
  };

  try {
    if (subcommand === 'status') {
      const status = buildAutoStatus(options);
      if (JSON_MODE) {
        process.stdout.write(`${JSON.stringify(withSchema(status))}\n`);
      } else {
        for (const line of renderAutoStatus(status)) console.log(line);
      }
      return 0;
    }

    if (subcommand === 'run') {
      const result = runAutoRun(options, maxSteps);
      if (JSON_MODE) {
        process.stdout.write(`${JSON.stringify(withSchema(result))}\n`);
      } else {
        for (const item of result.steps) console.log(`auto: ${item.message}`);
        console.log(
          result.complete
            ? 'auto: complete.'
            : result.needsApproval
              ? 'auto: stopped at a step that needs confirmation (add --yes to run the gate).'
              : `auto: stopped (${result.stoppedBecause}).`,
        );
        if (result.output !== undefined && result.output !== '') console.log(result.output);
        if (result.status.next !== null) {
          console.log(`Next: ${result.status.next.label} — ${result.status.next.detail}`);
        }
      }
      return 0;
    }

    const result = runAutoNext(options);
    if (JSON_MODE) {
      process.stdout.write(`${JSON.stringify(withSchema(result))}\n`);
    } else {
    console.log(`auto: ${result.message}`);
      if (result.output !== undefined && result.output !== '') console.log(result.output);
      if (result.status.next !== null && result.status.next.id !== result.action) {
        console.log(`Next: ${result.status.next.label} — ${result.status.next.detail}`);
      }
    }
    return 0;
  } catch (error) {
    if (error instanceof AutoInputError) return reportAutoError(error);
    if (JSON_MODE) {
      const message = error instanceof Error ? error.message : String(error);
      return emitJsonError('internal', message, 2, 'Report this output to the maintainer; no new writes were produced.');
    }
    throw error;
  }
}

function reportAuditError(error: AuditInputError): number {
  if (JSON_MODE) {
    return emitJsonError('input', error.message, 2, error.hint, error.path);
  }
  console.error(`audit: ${error.message}`);
  console.error(`Fix: ${error.hint}`);
  return 2;
}

function runAudit(argv: string[]): number {
  const [subcommand, ...rest] = argv;
  if (subcommand === undefined) {
    fail('Missing audit subcommand (init / brief / check / score / mark / status).', AUDIT_USAGE);
  }
  if (!['init', 'brief', 'check', 'score', 'mark', 'status'].includes(subcommand)) {
    fail(`Unknown audit subcommand: ${subcommand}`, AUDIT_USAGE);
  }

  const { values } = parseArgs({
    args: rest,
    options: {
      dir: { type: 'string' },
      scope: { type: 'string' },
      dimension: { type: 'string' },
      missing: { type: 'boolean' },
      out: { type: 'string' },
      force: { type: 'boolean' },
      strict: { type: 'boolean' },
      id: { type: 'string' },
      na: { type: 'string' },
      unverified: { type: 'string' },
      score: { type: 'string' },
      evidence: { type: 'string' },
      'review-by': { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  if (values.dir === '') fail('--dir requires a non-empty directory path.', AUDIT_USAGE);
  if (values.scope === '') fail('--scope requires a non-empty description.', AUDIT_USAGE);
  if (values.out === '') fail('--out requires a non-empty file path.', AUDIT_USAGE);
  if (values.id === '') fail('--id requires a non-empty item ID.', AUDIT_USAGE);
  if (values.na === '') fail('--na requires a non-empty reason.', AUDIT_USAGE);
  if (values.unverified === '') fail('--unverified requires a non-empty reason.', AUDIT_USAGE);
  if (values.evidence === '') fail('--evidence cannot be empty; omit it when score=0.', AUDIT_USAGE);
  if (values.score === '') fail('--score requires an integer 0—4.', AUDIT_USAGE);
  if (values['review-by'] === '') fail('--review-by requires YYYY-MM-DD.', AUDIT_USAGE);

  const cwd = process.cwd();
  const dir = values.dir;
  try {
    if (subcommand === 'init') {
      const result = auditInit({
        cwd,
        ...(dir !== undefined ? { dir } : {}),
        ...(values.scope !== undefined ? { scope: values.scope } : {}),
        force: values.force === true,
      });
      if (JSON_MODE) {
        process.stdout.write(`${JSON.stringify(withSchema(result))}\n`);
      } else {
        console.log(`Audit plan: ${result.planPath}`);
        console.log(`Evidence skeleton: ${result.evidencePath}`);
        console.log(`Items: ${result.plan.totalItems} across ${result.plan.dimensions.length} dimensions`);
      }
      return 0;
    }

    if (subcommand === 'brief') {
      if (values.missing !== true && values.dimension === undefined) {
        fail('Missing --dimension (A—P); or add --missing to generate the missing-evidence list.', AUDIT_USAGE);
      }
      const result = auditBrief({
        cwd,
        ...(dir !== undefined ? { dir } : {}),
        ...(values.dimension !== undefined ? { dimension: values.dimension } : {}),
        ...(values.missing === true ? { missing: true } : {}),
        ...(values.out !== undefined ? { outPath: values.out } : {}),
        force: values.force === true,
      });
      if (JSON_MODE) {
        process.stdout.write(`${JSON.stringify(withSchema(result))}\n`);
      } else if (result.outPath !== undefined) {
        console.log(`Audit brief: ${result.outPath}`);
      } else {
        process.stdout.write(result.markdown);
      }
      return 0;
    }

    if (subcommand === 'check') {
      const result = auditCheck({ cwd, ...(dir !== undefined ? { dir } : {}), strict: values.strict === true });
      if (JSON_MODE) {
        process.stdout.write(`${JSON.stringify(withSchema(result))}\n`);
      } else {
        for (const line of renderAuditResult(result)) console.log(line);
      }
      if (!result.validation.ok) return 1;
      if (result.strict && result.validation.missing.length > 0) return 1;
      return 0;
    }

    if (subcommand === 'mark') {
      if (values.id === undefined) fail('Missing --id (item ID, e.g. G1).', AUDIT_USAGE);
      let score: number | undefined;
      if (values.score !== undefined) {
        if (!/^\d+$/.test(values.score)) fail('--score requires an integer 0—4.', AUDIT_USAGE);
        score = Number(values.score);
      }
      const result = auditMark({
        cwd,
        ...(dir !== undefined ? { dir } : {}),
        id: values.id,
        ...(values.na !== undefined ? { na: values.na } : {}),
        ...(values.unverified !== undefined ? { unverified: values.unverified } : {}),
        ...(score !== undefined ? { score } : {}),
        ...(values.evidence !== undefined ? { evidence: values.evidence } : {}),
        ...(values['review-by'] !== undefined ? { reviewBy: values['review-by'] } : {}),
      });
      if (JSON_MODE) {
        process.stdout.write(`${JSON.stringify(withSchema(result))}\n`);
      } else {
        console.log(`Wrote ${result.id}: ${JSON.stringify(result.entry)}`);
        console.log(`Evidence: ${result.evidencePath}`);
      }
      return 0;
    }

    if (subcommand === 'status') {
      const result = auditStatus({ cwd, ...(dir !== undefined ? { dir } : {}) });
      if (JSON_MODE) {
        process.stdout.write(`${JSON.stringify(withSchema(result))}\n`);
      } else if (result.reportPath === null) {
        console.log('Audit status: no report yet');
      } else {
        console.log(`Report: ${result.reportPath}`);
        console.log(`Report HEAD: ${result.reportHead ?? 'unknown'}  Current HEAD: ${result.currentHead ?? 'unknown'}`);
        console.log(`Drift: ${result.drift === null ? 'cannot determine' : result.drift ? 'yes' : 'no'}`);
        console.log(`Last verified: ${result.lastVerified ?? 'not set'}  Next review: ${result.nextReview ?? 'not set'}`);
      }
      return result.ok ? 0 : 1;
    }

    const result = auditScore({ cwd, ...(dir !== undefined ? { dir } : {}) });
    if (JSON_MODE) {
      process.stdout.write(`${JSON.stringify(withSchema(result.score.report))}\n`);
    } else {
      for (const line of renderScore(result.score.report, result.score.dimensionNames)) console.log(line);
    }
    return 0;
  } catch (error) {
    if (error instanceof AuditInputError) return reportAuditError(error);
    if (error instanceof ConfigError) return reportConfigError(error);
    if (error instanceof EvidenceError) return reportEvidenceError(error);
    if (error instanceof ScoreInputError) return reportScoreInputError(error);
    throw error;
  }
}

function reportDocError(error: DocInputError): number {
  if (JSON_MODE) return emitJsonError(error.code, error.message, 2, error.hint, error.path);
  console.error(`doc: ${error.message}`);
  if (error.path !== undefined) console.error(`Path: ${error.path}`);
  console.error(`Fix: ${error.hint}`);
  return 2;
}

function reportDocInternalError(error: unknown, action: string): number {
  const message = error instanceof Error ? error.message : String(error);
  if (JSON_MODE) {
    return emitJsonError('internal', message, 2, 'Report this output to the maintainer; doc only reads and writes files under docs/.');
  }
  console.error(`doc: internal error: ${message}`);
  console.error(`Fix: report this output to the maintainer; ${action}`);
  return 2;
}

function runDocInit(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      dir: { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });
  if (values.dir === '') fail('--dir requires a non-empty directory path.', DOC_INIT_USAGE);

  let result: ReturnType<typeof docInit>;
  try {
    result = docInit({
      ...(values.dir !== undefined ? { dir: values.dir } : {}),
      cwd: process.cwd(),
    });
  } catch (error) {
    if (error instanceof DocInputError) return reportDocError(error);
    return reportDocInternalError(error, 'doc init does not overwrite existing files.');
  }

  if (values.json === true) {
    process.stdout.write(`${JSON.stringify(withSchema(result))}\n`);
  } else {
    for (const created of result.created) console.log(`created ${created}`);
    for (const skipped of result.skipped) console.log(`skipped ${skipped}`);
    console.log(
      `doc init complete: created ${result.created.length}, skipped ${result.skipped.length}.`,
    );
  }
  return 0;
}

function runDocCheck(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      dir: { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });
  if (values.dir === '') fail('--dir requires a non-empty directory path.', DOC_CHECK_USAGE);

  let report: ReturnType<typeof docCheck>;
  try {
    report = docCheck({
      ...(values.dir !== undefined ? { dir: values.dir } : {}),
      cwd: process.cwd(),
    });
  } catch (error) {
    if (error instanceof DocInputError) return reportDocError(error);
    return reportDocInternalError(error, 'doc check only reads files and does not change documents.');
  }

  if (values.json === true) {
    process.stdout.write(`${JSON.stringify(withSchema(report))}\n`);
  } else {
    for (const issue of report.errors) {
    console.log(`[error] ${issue.path}: ${issue.message}`);
    }
    console.log(`checked=${report.checked} errors=${report.errors.length}`);
    if (report.checked === 0 && report.errors.length === 0) {
      console.log('Managed document list is empty (allow_empty_managed_docs=true).');
    }
  }
  return report.errors.length === 0 ? 0 : 1;
}

function runDoc(argv: string[]): number {
  const [subcommand, ...rest] = argv;
  switch (subcommand) {
    case 'init':
      return runDocInit(rest);
    case 'check':
      return runDocCheck(rest);
    case undefined:
      fail('Missing doc subcommand (init / check).', DOC_USAGE);
      break;
    default:
      fail(`Unknown doc subcommand: ${subcommand}`, DOC_USAGE);
      break;
  }
  return 2;
}

function reportTaskInputError(label: string, error: TaskInputError): number {
  if (JSON_MODE) return emitJsonError('input', error.message, 2, error.hint, error.path);
  console.error(`${label}: ${error.message}`);
  if (error.path !== undefined) console.error(`Path: ${error.path}`);
  console.error(`Fix: ${error.hint}`);
  return 2;
}

function runTaskNew(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      id: { type: 'string' },
      role: { type: 'string' },
      commit: { type: 'string' },
      head: { type: 'string' },
      title: { type: 'string' },
      objective: { type: 'string' },
      reviewer: { type: 'string' },
      allowed: { type: 'string', multiple: true },
      path: { type: 'string', multiple: true },
      dir: { type: 'string' },
      out: { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  if (values.id === undefined) fail('Missing --id (task id).', TASK_NEW_USAGE);
  if (values.id === '') fail('--id requires a non-empty task id.', TASK_NEW_USAGE);
  if (values.role === undefined) fail('Missing --role (builder|auditor|reviewer|ops).', TASK_NEW_USAGE);
  if (values.role === '') fail('--role requires a non-empty role.', TASK_NEW_USAGE);
  if (values.commit !== undefined && values.head !== undefined) {
    fail('--commit and --head are aliases; pass only one.', TASK_NEW_USAGE);
  }
  if (values.commit === '' || values.head === '') {
    fail('--commit/--head requires a non-empty git commit reference.', TASK_NEW_USAGE);
  }
  const commit = values.commit ?? values.head;
  if (commit === undefined) fail('Missing --commit (an existing git commit OID or ref).', TASK_NEW_USAGE);
  for (const [flag, value] of [
    ['--title', values.title],
    ['--objective', values.objective],
    ['--reviewer', values.reviewer],
    ['--dir', values.dir],
    ['--out', values.out],
  ] as const) {
    if (value === '') fail(`${flag} requires a non-empty value.`, TASK_NEW_USAGE);
  }
  const allowedValues = [...(values.allowed ?? []), ...(values.path ?? [])];
  if (allowedValues.some((item) => item.trim() === '')) {
    fail('--allowed/--path requires a non-empty path value.', TASK_NEW_USAGE);
  }

  try {
    const result = createRoleTaskPackage({
      id: values.id,
      role: values.role,
      commit: commit as string,
      ...(values.title !== undefined ? { title: values.title } : {}),
      ...(values.objective !== undefined ? { objective: values.objective } : {}),
      ...(values.reviewer !== undefined ? { reviewer: values.reviewer } : {}),
      allowedPaths: allowedValues,
      ...(values.dir !== undefined ? { dir: values.dir } : {}),
      ...(values.out !== undefined ? { outPath: values.out } : {}),
      ...(values.out === '-' ? { stdoutOnly: true } : {}),
      cwd: process.cwd(),
    });
    if (values.out === '-') {
      if (values.json === true) {
        process.stdout.write(`${JSON.stringify(withSchema({ ok: true, path: null, id: result.id, role: result.role, commit: result.commit, task: result.task }))}\n`);
      } else {
        process.stdout.write(`${JSON.stringify(result.task, null, 2)}\n`);
      }
      return 0;
    }
    if (values.json === true) {
      process.stdout.write(`${JSON.stringify(withSchema({ ok: true, path: result.path ?? null, id: result.id, role: result.role, commit: result.commit, task: result.task }))}\n`);
    } else {
      console.log(renderTaskNew(result));
    }
    return 0;
  } catch (error) {
    if (error instanceof TaskInputError) return reportTaskInputError('task new', error);
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) return emitJsonError('internal', message, 2, 'Report this output to the maintainer; no existing file was overwritten.');
    console.error(`task new: internal error: ${message}`);
    console.error('Fix: report this output to the maintainer; no existing file was overwritten.');
    return 2;
  }
}

function runTaskValidate(argv: string[]): number {
  const { positionals, values } = parseArgs({
    args: argv,
    options: {
      task: { type: 'string' },
      dir: { type: 'string' },
      role: { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: true,
  });
  if (positionals.length > 1) fail('task validate accepts one task package path.', TASK_VALIDATE_USAGE);
  const taskPath = values.task ?? positionals[0];
  if (taskPath === undefined) fail('Missing --task (task package JSON path).', TASK_VALIDATE_USAGE);
  if (taskPath === '') fail('--task requires a non-empty path.', TASK_VALIDATE_USAGE);
  if (values.dir === '') fail('--dir requires a non-empty directory path.', TASK_VALIDATE_USAGE);
  if (values.role === '') fail('--role requires a non-empty role.', TASK_VALIDATE_USAGE);

  try {
    const result = validateTaskFile({
      taskPath,
      ...(values.dir !== undefined ? { dir: values.dir } : {}),
      ...(values.role !== undefined ? { expectedRole: values.role } : {}),
      cwd: process.cwd(),
    });
    for (const warning of result.warnings) console.error(warning);
    if (values.json === true) {
      process.stdout.write(
        `${JSON.stringify(
          withSchema({
            ok: result.ok,
            taskPath: result.taskPath,
            ...(result.id !== undefined ? { id: result.id } : {}),
            ...(result.role !== undefined ? { role: result.role } : {}),
            ...(result.head !== undefined ? { head: result.head } : {}),
            ...(result.base !== undefined ? { base: result.base } : {}),
            errors: result.errors,
            warnings: result.warnings,
          }),
        )}\n`,
      );
    } else {
      for (const line of renderTaskValidation(result)) console.log(line);
    }
    return result.ok ? 0 : 1;
  } catch (error) {
    if (error instanceof TaskInputError) return reportTaskInputError('task validate', error);
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) return emitJsonError('internal', message, 2, 'Report this output to the maintainer; no task package was modified.');
    console.error(`task validate: internal error: ${message}`);
    console.error('Fix: report this output to the maintainer; no task package was modified.');
    return 2;
  }
}

function runTaskCommand(argv: string[]): number {
  const [subcommand, ...rest] = argv;
  switch (subcommand) {
    case 'new':
      return runTaskNew(rest);
    case 'validate':
      return runTaskValidate(rest);
    case 'preflight':
      return runTaskPreflight(rest);
    case 'active':
      return runTaskActive(rest);
    case undefined:
      fail('Missing task subcommand (new / validate).', TASK_USAGE);
      break;
    default:
      fail(`Unknown task subcommand: ${subcommand}`, TASK_USAGE);
      break;
  }
  return 2;
}

async function main(): Promise<number> {
  const [command, ...rest] = process.argv.slice(2);
  try {
    if ((command === 'help' || command === '--help' || command === '-h') && rest[0] === 'role-view') {
      process.stdout.write(`${ROLE_VIEW_USAGE}\n`);
      return 0;
    }
    if ((command === 'help' || command === '--help' || command === '-h') && rest[0] === 'dual-seat') {
      process.stdout.write(`${DUAL_SEAT_USAGE}\n`);
      return 0;
    }
    if ((command === 'help' || command === '--help' || command === '-h') && rest[0] === 'delivery') {
      process.stdout.write(`${DELIVERY_USAGE}\n`);
      return 0;
    }
    if ((command === 'help' || command === '--help' || command === '-h') && rest[0] === 'sched') {
      process.stdout.write(`${SCHED_USAGE}\n`);
      return 0;
    }
    if ((command === 'help' || command === '--help' || command === '-h') && rest[0] === 'contract') {
      process.stdout.write(`${CONTRACT_USAGE}\n`);
      return 0;
    }
    if ((command === 'help' || command === '--help' || command === '-h') && rest[0] === 'receipt') {
      process.stdout.write(`${RECEIPT_USAGE}\n`);
      return 0;
    }
    if ((command === 'help' || command === '--help' || command === '-h') && rest[0] === 'progress') {
      process.stdout.write(`${PROGRESS_USAGE}\n`);
      return 0;
    }
    switch (command) {
      case 'scaffold':
        return runScaffold(rest);
      case 'index':
        return runIndex(rest);
      case 'check-return':
        return runCheckReturn(rest);
      case 'brief':
        return runBrief(rest);
      case 'dispatch':
        return runDispatch(rest);
      case 'role-view':
        return runRoleView(rest);
      case 'delivery':
        return runDelivery(rest);
      case 'sched':
        return runSched(rest);
      case 'progress':
        return runProgress(rest);
      case 'contract':
        return runContract(rest);
      case 'receipt':
        return runReceipt(rest);
      case 'dual-seat':
        return runDualSeat(rest);
      case 'run':
        return runRun(rest);
      case 'job':
        return await runJob(rest);
      case 'runs':
        return runRuns(rest);
      case 'ready':
        return runReady(rest);
      case 'loop':
        return runLoop(rest);
      case 'planner':
        return runPlanner(rest);
      case 'adjudicate':
        return runAdjudicate(rest);
      case 'model-feedback':
        return runModelFeedback(rest);
      case 'model':
        return runModel(rest);
      case 'doctor':
        return runDoctor(rest);
      case 'score':
        return runScore(rest);
      case 'lesson':
        return runLesson(rest);
      case 'handoff':
        return runHandoff(rest);
      case 'review':
        return runReview(rest);
      case 'project-status':
        return runProjectStatus(rest);
      case 'scorecard':
        return runScorecard(rest);
      case 'guard':
        return runGuard(rest);
      case 'push':
        return runPush(rest);
      case 'gate':
        return runGateCommand(rest);
      case 'evidence':
        return runEvidence(rest);
      case 'log':
        return runLog(rest);
      case 'auto':
        return runAuto(rest);
      case 'audit':
        return runAudit(rest);
      case 'doc':
        return runDoc(rest);
      case 'task':
        return runTaskCommand(rest);
      case 'version':
      case '--version': {
        const { values } = parseArgs({
          args: rest,
          options: { json: { type: 'boolean' } },
          strict: true,
          allowPositionals: false,
        });
        if (values.json === true) {
          const build = readBuildInfo();
          process.stdout.write(
            `${JSON.stringify({
              schemaVersion: JSON_SCHEMA_VERSION,
              name: 'project-flow',
              version: VERSION,
              ...(build !== null ? { build } : {}),
            })}\n`,
          );
        } else {
          console.log(VERSION);
        }
        return 0;
      }
      case undefined:
      case 'help':
      case '--help':
      case '-h':
        process.stdout.write(USAGE);
        return 0;
      default:
        fail(`Unknown command: ${command}`, USAGE);
    }
  } catch (error) {
    if (!isParseArgsError(error)) {
      // Last resort: in JSON mode an unexpected error must still be an error envelope; do not dump a stack to stdout.
      if (JSON_MODE) {
        const message = error instanceof Error ? error.message : String(error);
        process.exit(emitJsonError('internal', message, 2, 'Report this output to the maintainer.'));
      }
      throw error;
    }
    if (command === 'delivery') fail(error.message, DELIVERY_USAGE);
    if (command === 'sched') fail(error.message, SCHED_USAGE);
    if (command === 'progress') fail(error.message, PROGRESS_USAGE);
    if (command === 'contract') fail(error.message, CONTRACT_USAGE);
    if (command === 'receipt') fail(error.message, RECEIPT_USAGE);
    if (command === 'task' && rest[0] === 'preflight') fail(error.message, TASK_PREFLIGHT_USAGE);
    if (command === 'task' && rest[0] === 'active') fail(error.message, TASK_ACTIVE_USAGE);
    if (command === 'evidence' && rest[0] === 'manifest') fail(error.message, EVIDENCE_MANIFEST_USAGE);
    const usage =
      command === 'role-view'
        ? ROLE_VIEW_USAGE
        : command === 'task'
        ? rest[0] === 'new'
          ? TASK_NEW_USAGE
          : rest[0] === 'validate'
            ? TASK_VALIDATE_USAGE
            : rest[0] === 'active'
              ? TASK_ACTIVE_USAGE
              : TASK_USAGE
        : command === 'scaffold'
        ? SCAFFOLD_USAGE
        : command === 'index'
          ? INDEX_USAGE
          : command === 'check-return'
            ? CHECK_RETURN_USAGE
            : command === 'brief'
              ? BRIEF_USAGE
              : command === 'doctor'
                ? DOCTOR_USAGE
                : command === 'score'
                  ? SCORE_USAGE
                  : command === 'lesson'
                    ? rest[0] === 'add'
                      ? LESSON_ADD_USAGE
                      : rest[0] === 'list'
                        ? LESSON_LIST_USAGE
                        : rest[0] === 'promote'
                          ? LESSON_PROMOTE_USAGE
                          : rest[0] === 'suggest'
                            ? LESSON_SUGGEST_USAGE
                            : LESSON_USAGE
                    : command === 'handoff'
                      ? HANDOFF_USAGE
                      : command === 'review'
                        ? REVIEW_USAGE
                      : command === 'project-status'
                        ? PROJECT_STATUS_USAGE
                      : command === 'scorecard'
                        ? SCORECARD_USAGE
                      : command === 'guard'
                        ? GUARD_USAGE
                      : command === 'push'
                        ? PUSH_USAGE
                      : command === 'gate'
                        ? rest[0] === 'approval' ? GATE_APPROVAL_DRAFT_USAGE : GATE_USAGE
                        : command === 'evidence'
                          ? rest[0] === 'add'
                            ? EVIDENCE_ADD_USAGE
                            : rest[0] === 'list'
                              ? EVIDENCE_LIST_USAGE
                              : EVIDENCE_USAGE
                          : command === 'log'
                            ? LOG_USAGE
                            : command === 'auto'
                              ? AUTO_USAGE
                            : command === 'audit'
                              ? AUDIT_USAGE
                              : command === 'run'
                                ? RUN_USAGE
                              : command === 'job'
                                ? JOB_USAGE
                              : command === 'runs'
                                ? RUNS_USAGE
                              : command === 'model-feedback'
                                ? MODEL_FEEDBACK_USAGE
                              : command === 'model'
                                ? MODEL_USAGE
                              : command === 'doc'
                                ? DOC_USAGE
                                : command === 'dual-seat'
                                  ? DUAL_SEAT_USAGE
                                : USAGE;
    fail(error.message, usage);
  }
}

process.exitCode = await main();
