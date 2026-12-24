/**
 * Host-side read-only progress service for the PF route-config dock panel.
 *
 * Calls the public `flow progress --json` command through async execFile with an
 * explicit shell:false argument list, validates every configured path strictly, coalesces
 * in-flight requests with identical options, and projects only whitelisted fields.
 * This module never writes to disk and never imports project-flow internals.
 */
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { RouteServiceAuthError } from './service.js';

const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_MAX_BUFFER_BYTES = 2 * 1024 * 1024;
const MAX_ERROR_LENGTH = 240;
const MAX_CANDIDATES = 20;
const MAX_WAVES = 20;
const MAX_CURRENT = 30;
const MAX_NEXT = 30;
const MAX_UPCOMING = 30;
const MAX_DIAGNOSTICS = 20;
const CLI_BASENAME_PATTERN = /^cli\.(js|mjs|ts)$/;
const TASK_STATUSES = new Set(['completed', 'changes_requested', 'blocked', 'in_review', 'in_progress', 'ready', 'pending', 'unknown']);
const REVIEW_VERDICTS = new Set(['accepted', 'accepted_with_limitation', 'changes_requested', 'blocked', 'excluded', 'unknown']);
const RATE_STATES = new Set(['known', 'partial', 'unknown']);

function currentUid() {
  return typeof process.getuid === 'function' ? process.getuid() : null;
}

function isAllowedSystemRootSymlink(ancestorPath, st) {
  // On macOS, /tmp -> /private/tmp and /var -> /private/var are root-owned system symlinks.
  return (ancestorPath === '/tmp' || ancestorPath === '/var') && st.uid === 0;
}

function inspectAncestors(targetDir, checkWritable) {
  const resolved = path.resolve(targetDir);
  const parsed = path.parse(resolved);
  const rel = resolved.slice(parsed.root.length);
  const parts = rel.split(path.sep).filter(Boolean);
  const uid = currentUid();
  let cur = parsed.root;
  for (const part of parts) {
    cur = path.join(cur, part);
    let st;
    try {
      st = fs.lstatSync(cur);
    } catch {
      return { unsafe: true, reason: 'Ancestor path is inaccessible.' };
    }
    if (st.isSymbolicLink()) {
      if (!isAllowedSystemRootSymlink(cur, st)) {
        return { unsafe: true, reason: 'Ancestor directory must not be a symbolic link.' };
      }
      try {
        cur = fs.realpathSync(cur);
      } catch {
        return { unsafe: true, reason: 'Failed to resolve system root directory.' };
      }
      continue;
    }
    if (checkWritable && uid !== null && st.uid === uid && (st.mode & 0o022) !== 0) {
      return { unsafe: true, reason: 'Ancestor directory permissions are too permissive (group/world writable).' };
    }
  }
  return { unsafe: false };
}

/**
 * Strictly validate the explicit PF_PROGRESS_PROJECT_DIR and PF_PROGRESS_CLI_ENTRY paths.
 * Uses lstatSync and realpathSync only; there is no implicit fallback to cwd or any home directory.
 * @param {{ projectDir?: string, cliEntry?: string }} cfg
 * @returns {{ safe: true, projectDir: string, cliEntry: string } | { safe: false, code: string, reason: string }}
 */
export function inspectProgressConfig(cfg = {}) {
  const projectDir = cfg && typeof cfg.projectDir === 'string' ? cfg.projectDir : '';
  const cliEntry = cfg && typeof cfg.cliEntry === 'string' ? cfg.cliEntry : '';
  if (projectDir.trim() === '') {
    return { safe: false, code: 'PROGRESS_DIR_MISSING', reason: 'PF_PROGRESS_PROJECT_DIR is not configured.' };
  }
  if (projectDir.includes('\0')) {
    return { safe: false, code: 'PROGRESS_DIR_UNSAFE', reason: 'PF_PROGRESS_PROJECT_DIR contains an invalid null byte.' };
  }
  if (!path.isAbsolute(projectDir)) {
    return { safe: false, code: 'PROGRESS_DIR_UNSAFE', reason: 'PF_PROGRESS_PROJECT_DIR must be an absolute path.' };
  }
  let dirStat;
  try {
    dirStat = fs.lstatSync(projectDir);
  } catch {
    return { safe: false, code: 'PROGRESS_DIR_UNSAFE', reason: 'PF_PROGRESS_PROJECT_DIR does not exist.' };
  }
  if (dirStat.isSymbolicLink()) {
    return { safe: false, code: 'PROGRESS_DIR_UNSAFE', reason: 'PF_PROGRESS_PROJECT_DIR must not be a symbolic link.' };
  }
  if (!dirStat.isDirectory()) {
    return { safe: false, code: 'PROGRESS_DIR_UNSAFE', reason: 'PF_PROGRESS_PROJECT_DIR must be a directory.' };
  }
  const uid = currentUid();
  if (uid !== null && dirStat.uid !== uid) {
    return { safe: false, code: 'PROGRESS_DIR_UNSAFE', reason: 'PF_PROGRESS_PROJECT_DIR is not owned by the current Host user.' };
  }
  if ((dirStat.mode & 0o022) !== 0) {
    return { safe: false, code: 'PROGRESS_DIR_UNSAFE', reason: 'PF_PROGRESS_PROJECT_DIR permissions are too permissive (group/world writable).' };
  }
  const dirAncestors = inspectAncestors(path.dirname(path.resolve(projectDir)), false);
  if (dirAncestors.unsafe) {
    return { safe: false, code: 'PROGRESS_DIR_UNSAFE', reason: dirAncestors.reason };
  }

  if (cliEntry.trim() === '') {
    return { safe: false, code: 'PROGRESS_CLI_MISSING', reason: 'PF_PROGRESS_CLI_ENTRY is not configured.' };
  }
  if (cliEntry.includes('\0')) {
    return { safe: false, code: 'PROGRESS_CLI_UNSAFE', reason: 'PF_PROGRESS_CLI_ENTRY contains an invalid null byte.' };
  }
  if (!path.isAbsolute(cliEntry)) {
    return { safe: false, code: 'PROGRESS_CLI_UNSAFE', reason: 'PF_PROGRESS_CLI_ENTRY must be an absolute path.' };
  }
  let cliStat;
  try {
    cliStat = fs.lstatSync(cliEntry);
  } catch {
    return { safe: false, code: 'PROGRESS_CLI_UNSAFE', reason: 'PF_PROGRESS_CLI_ENTRY does not exist.' };
  }
  if (cliStat.isSymbolicLink()) {
    return { safe: false, code: 'PROGRESS_CLI_UNSAFE', reason: 'PF_PROGRESS_CLI_ENTRY must not be a symbolic link.' };
  }
  if (!cliStat.isFile()) {
    return { safe: false, code: 'PROGRESS_CLI_UNSAFE', reason: 'PF_PROGRESS_CLI_ENTRY must be a regular file.' };
  }
  if (uid !== null && cliStat.uid !== uid) {
    return { safe: false, code: 'PROGRESS_CLI_UNSAFE', reason: 'PF_PROGRESS_CLI_ENTRY is not owned by the current Host user.' };
  }
  if ((cliStat.mode & 0o022) !== 0) {
    return { safe: false, code: 'PROGRESS_CLI_UNSAFE', reason: 'PF_PROGRESS_CLI_ENTRY permissions are too permissive (group/world writable).' };
  }
  if (!CLI_BASENAME_PATTERN.test(path.basename(cliEntry))) {
    return { safe: false, code: 'PROGRESS_CLI_UNSAFE', reason: 'PF_PROGRESS_CLI_ENTRY basename must be cli.js, cli.mjs, or cli.ts.' };
  }
  const cliAncestors = inspectAncestors(path.dirname(path.resolve(cliEntry)), true);
  if (cliAncestors.unsafe) {
    return { safe: false, code: 'PROGRESS_CLI_UNSAFE', reason: cliAncestors.reason };
  }
  return { safe: true, projectDir, cliEntry };
}

/**
 * Validate the optional scheduler state directory using the same rules as the
 * explicit project directory. An unset/empty value simply disables the optional scan.
 * @param {string|undefined|null} raw
 */
function inspectOptionalSchedDir(raw) {
  if (raw === undefined || raw === null) return { safe: true, dir: null };
  const value = typeof raw === 'string' ? raw : String(raw);
  if (value.trim() === '') return { safe: true, dir: null };
  if (value.includes('\0')) {
    return { safe: false, reason: 'PF_PROGRESS_SCHED_STATE_DIR contains an invalid null byte.' };
  }
  if (!path.isAbsolute(value)) {
    return { safe: false, reason: 'PF_PROGRESS_SCHED_STATE_DIR must be an absolute path.' };
  }
  let st;
  try {
    st = fs.lstatSync(value);
  } catch {
    return { safe: false, reason: 'PF_PROGRESS_SCHED_STATE_DIR does not exist.' };
  }
  if (st.isSymbolicLink()) {
    return { safe: false, reason: 'PF_PROGRESS_SCHED_STATE_DIR must not be a symbolic link.' };
  }
  if (!st.isDirectory()) {
    return { safe: false, reason: 'PF_PROGRESS_SCHED_STATE_DIR must be a directory.' };
  }
  const uid = currentUid();
  if (uid !== null && st.uid !== uid) {
    return { safe: false, reason: 'PF_PROGRESS_SCHED_STATE_DIR is not owned by the current Host user.' };
  }
  if ((st.mode & 0o022) !== 0) {
    return { safe: false, reason: 'PF_PROGRESS_SCHED_STATE_DIR permissions are too permissive (group/world writable).' };
  }
  const ancestors = inspectAncestors(path.dirname(path.resolve(value)), false);
  if (ancestors.unsafe) return { safe: false, reason: ancestors.reason };
  return { safe: true, dir: value };
}

function redactAbsolutePaths(value) {
  const text = typeof value === 'string' ? value : String(value ?? '');
  return text
    .replace(/(^|[\s(\uFF08[\{"'`:：=,])\/(?:[^\s,;:"'`()（）\[\]{}<>，。；：！？、|]+(?:[ \t]+(?=[^\s,;:"'`()（）\[\]{}<>，。；：！？、|]*(?:[\/]|[)）"'`]))[^\s,;:"'`()（）\[\]{}<>，。；：！？、|]+)*)/g, '$1[path]')
    .replace(/[A-Za-z]:\\[^\s"'<>|]+/g, '[path]');
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&');
}

const CODE_BRACKET_PATTERN = /(?:^|[\s（(,&])(?:src|tests|dsh-pf-route-config|scripts|plugin|docs)\//.source
  + '|' + /\.(?:ts|tsx|js|mjs|cjs|json|md|css)\b/.source
  + '|' + /@local\//.source;
const CODE_BRACKET_RE = new RegExp(CODE_BRACKET_PATTERN);

/**
 * Host-side fallback of the pure display-title cleaner: remove source-path brackets,
 * collapse whitespace and duplicated prefixes, cap at 100 characters.
 * @param {string} rawTitle
 * @param {string} taskId
 * @returns {string}
 */
export function formatDisplayTitle(rawTitle, taskId) {
  const raw = typeof rawTitle === 'string' ? rawTitle : String(rawTitle ?? '');
  const id = typeof taskId === 'string' ? taskId : String(taskId ?? '');
  let title = raw.replace(/\s+/g, ' ').trim();
  const esc = id === '' ? null : escapeRegExp(id);
  for (let round = 0; round < 4; round += 1) {
    const before = title;
    if (esc !== null) {
      title = title.replace(new RegExp('^' + esc + '\\s*[·:—–-]\\s+'), '');
      title = title.replace(new RegExp('^Task Brief\\s*[-–—:·]\\s*' + esc + '(?:\\s*[·:—–-])?\\s*', 'i'), '');
      title = title.replace(new RegExp('^任务书\\s*[·:—–-]\\s*' + esc + '\\s*[·:—–-]?\\s*'), '');
    }
    if (title === before) break;
  }
  title = title.replace(/[（(]([^（）()]*)[）)]/g, (match, inner) => (CODE_BRACKET_RE.test(inner) ? ' ' : match));
  title = title.replace(/\s+/g, ' ').trim();
  if (title === '') title = raw.trim() || id;
  const chars = Array.from(title);
  if (chars.length > 100) title = chars.slice(0, 99).join('') + '…';
  return title;
}

function sanitizeText(value, maxLength = MAX_ERROR_LENGTH) {
  if (typeof value !== 'string') return '';
  const redacted = redactAbsolutePaths(value);
  return redacted.length > maxLength ? redacted.slice(0, maxLength) : redacted;
}

function sanitizeNullableText(value, maxLength = MAX_ERROR_LENGTH) {
  if (typeof value !== 'string') return null;
  return sanitizeText(value, maxLength);
}

function relativePathOrNull(value) {
  if (typeof value !== 'string' || value === '' || value.includes('\0')) return null;
  if (value.startsWith('/') || value.startsWith('\\') || /^[A-Za-z]:[\\/]/.test(value)) return null;
  const segments = value.split(/[\\/]+/);
  if (segments.includes('..')) return null;
  return value.split('\\').join('/');
}

function integerOrZero(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function numberOrNull(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function stringArrayOrEmpty(value, maxLength = 120) {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => typeof item === 'string').map((item) => sanitizeText(item, maxLength));
}

function normalizeStatus(value) {
  return typeof value === 'string' && TASK_STATUSES.has(value) ? value : 'unknown';
}

function normalizeTaskStatusOrNull(value) {
  return typeof value === 'string' && TASK_STATUSES.has(value) ? value : null;
}

function normalizeActiveRunSource(value) {
  return value === 'agent_runs' || value === 'active_marker' || value === 'sched_claim' ? value : null;
}

function projectTaskActiveFields(source) {
  return {
    activeRunSource: normalizeActiveRunSource(source.activeRunSource),
    activeRunStartedAt: sanitizeNullableText(source.activeRunStartedAt, 40),
    activeRunSessionRef: sanitizeNullableText(source.activeRunSessionRef, 200),
  };
}

function normalizeVerdict(value) {
  return typeof value === 'string' && REVIEW_VERDICTS.has(value) ? value : 'unknown';
}

function normalizeRateState(value) {
  return typeof value === 'string' && RATE_STATES.has(value) ? value : 'unknown';
}

function shortRevision(asOf) {
  return typeof asOf === 'string' && /^[0-9a-f]{40}$/.test(asOf) ? asOf.slice(0, 12) : 'unknown';
}

function projectPassRate(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  return {
    state: normalizeRateState(source.state),
    percent: numberOrNull(source.percent),
    numerator: integerOrZero(source.numerator),
    denominator: integerOrZero(source.denominator),
    strictAcceptedCount: integerOrZero(source.strictAcceptedCount),
    acceptedWithLimitationCount: integerOrZero(source.acceptedWithLimitationCount),
    changesRequestedCount: integerOrZero(source.changesRequestedCount),
    blockedCount: integerOrZero(source.blockedCount),
    excludedCount: integerOrZero(source.excludedCount),
    unknownCount: integerOrZero(source.unknownCount),
    totalReviewFiles: integerOrZero(source.totalReviewFiles),
    reason: sanitizeNullableText(source.reason),
  };
}

function projectDisplayTitle(source, fallbackId) {
  const id = sanitizeText(fallbackId ?? source.id ?? '', 120);
  const title = sanitizeText(source.title ?? '', 400);
  const fromReport = typeof source.displayTitle === 'string' ? source.displayTitle : formatDisplayTitle(title, id);
  return sanitizeText(fromReport, 400);
}

function projectCurrentTask(item) {
  const source = item && typeof item === 'object' ? item : {};
  return {
    id: sanitizeText(source.id ?? '', 120),
    title: sanitizeText(source.title ?? ''),
    displayTitle: projectDisplayTitle(source, source.id ?? ''),
    role: sanitizeNullableText(source.role, 120),
    status: normalizeStatus(source.status),
    wave: numberOrNull(source.wave),
    receiptStatus: sanitizeNullableText(source.receiptStatus, 120),
    auditConclusion: sanitizeNullableText(source.auditConclusion, 120),
    awaitingLeadAdoption: source.awaitingLeadAdoption === true,
    reason: sanitizeNullableText(source.reason),
    ...projectTaskActiveFields(source),
  };
}

function projectNextTask(item) {
  const source = item && typeof item === 'object' ? item : {};
  return {
    id: sanitizeText(source.id ?? '', 120),
    title: sanitizeText(source.title ?? ''),
    displayTitle: projectDisplayTitle(source, source.id ?? ''),
    role: sanitizeNullableText(source.role, 120),
    status: normalizeStatus(source.status),
    wave: numberOrNull(source.wave),
    upstreamAwaitingAdoption: source.upstreamAwaitingAdoption === true,
    ...projectTaskActiveFields(source),
  };
}

function projectUpcomingTask(item) {
  const source = item && typeof item === 'object' ? item : {};
  return {
    id: sanitizeText(source.id ?? '', 120),
    title: sanitizeText(source.title ?? ''),
    displayTitle: projectDisplayTitle(source, source.id ?? ''),
    role: sanitizeNullableText(source.role, 120),
    status: normalizeStatus(source.status),
    wave: numberOrNull(source.wave),
    waitingOn: stringArrayOrEmpty(source.waitingOn),
    ...projectTaskActiveFields(source),
  };
}

/**
 * Project a raw `flow progress --json` report into the browser panel whitelist shape.
 * Absolute host paths are stripped and diagnostics are bounded.
 * @param {object} rawReport
 * @param {{ fetchedAt: string }} meta
 */
export function projectProgressForPanel(rawReport, meta = {}) {
  const raw = rawReport && typeof rawReport === 'object' ? rawReport : {};
  const rawPlan = raw.plan && typeof raw.plan === 'object' ? raw.plan : {};
  const rawSummary = raw.summary && typeof raw.summary === 'object' ? raw.summary : {};
  const rawCompletion = rawSummary.completionRate && typeof rawSummary.completionRate === 'object' ? rawSummary.completionRate : {};
  const rawReviews = raw.reviews && typeof raw.reviews === 'object' ? raw.reviews : {};
  const asOf = typeof raw.asOf === 'string' ? raw.asOf : 'unknown';
  const fetchedAt = typeof meta.fetchedAt === 'string' && meta.fetchedAt !== '' ? meta.fetchedAt : new Date().toISOString();

  const planCandidates = Array.isArray(rawPlan.candidates)
    ? rawPlan.candidates.map((candidate) => relativePathOrNull(candidate)).filter((candidate) => candidate !== null).slice(0, MAX_CANDIDATES)
    : [];

  const waves = (Array.isArray(raw.waves) ? raw.waves : []).slice(0, MAX_WAVES).map((item) => {
    const source = item && typeof item === 'object' ? item : {};
    return {
      wave: integerOrZero(source.wave),
      taskIds: stringArrayOrEmpty(source.taskIds),
      parallel: source.parallel === true,
      completedCount: integerOrZero(source.completedCount),
      totalCount: integerOrZero(source.totalCount),
    };
  });
  const current = (Array.isArray(raw.current) ? raw.current : []).slice(0, MAX_CURRENT).map(projectCurrentTask);
  const next = (Array.isArray(raw.next) ? raw.next : []).slice(0, MAX_NEXT).map(projectNextTask);
  const upcoming = (Array.isArray(raw.upcoming) ? raw.upcoming : []).slice(0, MAX_UPCOMING).map(projectUpcomingTask);

  const recent = (Array.isArray(rawReviews.recent) ? rawReviews.recent : []).map((item) => {
    const source = item && typeof item === 'object' ? item : {};
    const subjectId = sanitizeText(source.subjectId ?? '', 120);
    const title = sanitizeNullableText(source.title, 200);
    return {
      subjectId,
      fileName: sanitizeText(source.fileName ?? '', 200),
      date: sanitizeNullableText(source.date, 40),
      verdict: normalizeVerdict(source.verdict),
      status: sanitizeNullableText(source.status, 80),
      inPlanScope: source.inPlanScope === true,
      title,
      displayTitle: sanitizeText(
        typeof source.displayTitle === 'string' ? source.displayTitle : formatDisplayTitle(title ?? subjectId, subjectId),
        400,
      ),
      role: sanitizeNullableText(source.role, 120),
      taskStatus: normalizeTaskStatusOrNull(source.taskStatus),
    };
  });
  const unadoptedAuditReceipts = (Array.isArray(rawReviews.unadoptedAuditReceipts) ? rawReviews.unadoptedAuditReceipts : []).map((item) => {
    const source = item && typeof item === 'object' ? item : {};
    const taskId = sanitizeText(source.taskId ?? '', 120);
    const title = sanitizeNullableText(source.title, 200);
    const dateSource = source.dateSource === 'frontmatter' || source.dateSource === 'file-name' ? source.dateSource : null;
    return {
      taskId,
      receiptPath: relativePathOrNull(source.receiptPath),
      auditConclusion: sanitizeNullableText(source.auditConclusion, 120),
      awaitingLeadAdoption: source.awaitingLeadAdoption === true,
      date: sanitizeNullableText(source.date, 40),
      dateSource,
      title,
      displayTitle: sanitizeText(
        typeof source.displayTitle === 'string' ? source.displayTitle : formatDisplayTitle(title ?? taskId, taskId),
        400,
      ),
      role: sanitizeNullableText(source.role, 120),
      inPlanScope: source.inPlanScope === true,
    };
  });
  const diagnostics = (Array.isArray(raw.diagnostics) ? raw.diagnostics : []).slice(0, MAX_DIAGNOSTICS).map((item) => {
    const source = item && typeof item === 'object' ? item : {};
    const entry = {
      code: sanitizeText(source.code ?? 'DIAGNOSTIC', 80),
      message: sanitizeText(source.message ?? ''),
    };
    const diagnosticPath = relativePathOrNull(source.path);
    if (diagnosticPath !== null) entry.path = diagnosticPath;
    return entry;
  });

  return {
    available: true,
    boundary: 'read-only-progress-projection',
    asOf,
    asOfShort: shortRevision(asOf),
    fetchedAt,
    plan: {
      state: rawPlan.state === 'known' ? 'known' : 'unknown',
      source: typeof rawPlan.source === 'string' ? sanitizeText(rawPlan.source, 80) : 'unknown',
      planPath: relativePathOrNull(rawPlan.planPath),
      planDate: sanitizeNullableText(rawPlan.planDate, 40),
      reason: sanitizeNullableText(rawPlan.reason),
      candidates: planCandidates,
    },
    summary: {
      plannedCount: numberOrNull(rawSummary.plannedCount),
      completedCount: numberOrNull(rawSummary.completedCount),
      inReviewCount: integerOrZero(rawSummary.inReviewCount),
      inProgressCount: integerOrZero(rawSummary.inProgressCount),
      readyCount: integerOrZero(rawSummary.readyCount),
      pendingCount: integerOrZero(rawSummary.pendingCount),
      changesRequestedCount: integerOrZero(rawSummary.changesRequestedCount),
      blockedCount: integerOrZero(rawSummary.blockedCount),
      unknownCount: integerOrZero(rawSummary.unknownCount),
      completionRate: {
        state: normalizeRateState(rawCompletion.state),
        percent: numberOrNull(rawCompletion.percent),
        numerator: numberOrNull(rawCompletion.numerator),
        denominator: numberOrNull(rawCompletion.denominator),
        reason: sanitizeNullableText(rawCompletion.reason),
      },
      nextParallel: rawSummary.nextParallel === true || raw.nextParallel === true,
    },
    waves,
    current,
    next,
    upcoming,
    reviews: {
      scope: rawReviews.scope === 'plan' ? 'plan' : 'all',
      totalReviewFiles: integerOrZero(rawReviews.totalReviewFiles),
      scannedReviewFiles: integerOrZero(rawReviews.scannedReviewFiles),
      recent,
      unadoptedAuditReceipts,
      unadoptedTotalCount: integerOrZero(rawReviews.unadoptedTotalCount),
      unadoptedOrderNote: sanitizeText(rawReviews.unadoptedOrderNote ?? ''),
      passRate: projectPassRate(rawReviews.passRate),
      sameDateOrderNote: sanitizeText(rawReviews.sameDateOrderNote ?? ''),
    },
    diagnostics,
  };
}

function defaultExecRunner(nodeBin, args, opts) {
  return new Promise((resolve) => {
    execFile(
      nodeBin,
      args,
      {
        shell: false,
        timeout: opts.timeout,
        maxBuffer: opts.maxBuffer,
        windowsHide: opts.windowsHide !== false,
        encoding: 'utf8',
        env: opts.env,
      },
      (error, stdout, stderr) => {
        const out = typeof stdout === 'string' ? stdout : String(stdout ?? '');
        const errText = typeof stderr === 'string' ? stderr : String(stderr ?? '');
        if (!error) {
          resolve({ exitCode: 0, stdout: out, stderr: errText });
          return;
        }
        const errorCode = typeof error.code === 'string' ? error.code : undefined;
        const exitCode = typeof error.code === 'number' ? error.code : null;
        const timedOut = errorCode === 'ETIMEDOUT' || (error.killed === true && error.signal === 'SIGTERM');
        resolve({ exitCode, stdout: out, stderr: errText, timedOut, errorCode });
      },
    );
  });
}

function buildChildEnv() {
  const env = { ELECTRON_RUN_AS_NODE: '1', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' };
  for (const key of ['PATH', 'HOME', 'LANG', 'LC_ALL']) {
    if (typeof process.env[key] === 'string') env[key] = process.env[key];
  }
  return env;
}

function fail(status, code, message) {
  const redacted = redactAbsolutePaths(typeof message === 'string' ? message : 'Progress request failed.');
  return {
    ok: false,
    status,
    code,
    message: redacted.length > MAX_ERROR_LENGTH ? redacted.slice(0, MAX_ERROR_LENGTH) : redacted,
  };
}

function assertAuthorizedOwner(caller) {
  if (!caller || typeof caller !== 'object') {
    throw new RouteServiceAuthError(401, 'UNAUTHORIZED', 'Authentication required.');
  }
  if (caller.authenticated !== true || caller.active !== true) {
    throw new RouteServiceAuthError(401, 'UNAUTHORIZED', 'Active authenticated session required.');
  }
  if (caller.sameOrigin !== true) {
    throw new RouteServiceAuthError(403, 'CROSS_ORIGIN_REJECTED', 'Same-origin browser panel required.');
  }
  if (caller.principalKind !== 'owner' || typeof caller.callerId !== 'string' || caller.callerId.trim() === '') {
    throw new RouteServiceAuthError(403, 'FORBIDDEN_CALLER', 'Only the authenticated owner web panel may access progress.');
  }
}

function isProgressReport(report) {
  return Boolean(report) && typeof report === 'object' && !Array.isArray(report)
    && report.schemaVersion === 1
    && report.ok === true
    && report.command === 'progress'
    && report.boundary === 'read-only-progress-projection';
}

/**
 * Create the Host-side read-only progress service.
 * @param {{ projectDir?: string, cliEntry?: string, timeoutMs?: number, maxBufferBytes?: number, now?: () => number, _execRunner?: Function }} options
 */
export function createProgressService(options = {}) {
  const timeoutMs = typeof options.timeoutMs === 'number' && Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
    ? options.timeoutMs
    : DEFAULT_TIMEOUT_MS;
  const maxBufferBytes = typeof options.maxBufferBytes === 'number' && Number.isFinite(options.maxBufferBytes) && options.maxBufferBytes > 0
    ? options.maxBufferBytes
    : DEFAULT_MAX_BUFFER_BYTES;
  const now = typeof options.now === 'function' ? options.now : Date.now;
  const runner = typeof options._execRunner === 'function' ? options._execRunner : defaultExecRunner;
  const inFlight = new Map();

  function resolveConfig() {
    return {
      projectDir: options.projectDir !== undefined ? options.projectDir : process.env.PF_PROGRESS_PROJECT_DIR,
      cliEntry: options.cliEntry !== undefined ? options.cliEntry : process.env.PF_PROGRESS_CLI_ENTRY,
      schedStateDir: options.schedStateDir !== undefined ? options.schedStateDir : process.env.PF_PROGRESS_SCHED_STATE_DIR,
    };
  }

  async function runProgress(scope, limit, config, schedDir) {
    const fetchedAtIso = new Date(now()).toISOString();
    const args = [
      config.cliEntry,
      'progress',
      `--dir=${config.projectDir}`,
      `--review-scope=${scope}`,
      `--review-limit=${String(limit)}`,
      `--now=${fetchedAtIso}`,
      ...(schedDir !== null ? [`--sched-state-dir=${schedDir}`] : []),
      '--json',
    ];
    const env = buildChildEnv();
    let result;
    try {
      result = await runner(process.execPath, args, {
        timeout: timeoutMs,
        maxBuffer: maxBufferBytes,
        env,
        windowsHide: true,
      });
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      return fail(502, 'PROGRESS_CLI_FAILED', `flow progress could not be executed: ${detail}`);
    }
    if (!result || typeof result !== 'object') {
      return fail(502, 'PROGRESS_CLI_FAILED', 'flow progress returned no result.');
    }
    if (result.timedOut === true || result.errorCode === 'ETIMEDOUT') {
      return fail(504, 'PROGRESS_TIMEOUT', 'flow progress timed out.');
    }
    if (result.exitCode !== 0) {
      const exitLabel = result.exitCode === null || result.exitCode === undefined ? 'unknown' : String(result.exitCode);
      const stderr = typeof result.stderr === 'string' ? result.stderr.trim() : '';
      const suffix = stderr === '' ? '' : ` ${stderr}`;
      return fail(502, 'PROGRESS_CLI_FAILED', `flow progress exited with code ${exitLabel}.${suffix}`);
    }
    let report;
    try {
      report = JSON.parse(String(result.stdout ?? '').trim());
    } catch {
      return fail(502, 'PROGRESS_INVALID_OUTPUT', 'flow progress did not return valid JSON.');
    }
    if (!isProgressReport(report)) {
      return fail(502, 'PROGRESS_INVALID_OUTPUT', 'flow progress returned an unexpected report schema.');
    }
    return { ok: true, status: 200, progress: projectProgressForPanel(report, { fetchedAt: fetchedAtIso }) };
  }

  async function getProgress(caller, query = {}) {
    assertAuthorizedOwner(caller);
    const reviewScope = query && query.reviewScope !== undefined ? query.reviewScope : 'plan';
    if (reviewScope !== 'all' && reviewScope !== 'plan') {
      return { ok: false, status: 400, code: 'INVALID_QUERY', message: 'reviewScope must be all or plan.' };
    }
    const reviewLimit = query && query.reviewLimit !== undefined ? query.reviewLimit : 5;
    if (!Number.isInteger(reviewLimit) || reviewLimit < 1 || reviewLimit > 20) {
      return { ok: false, status: 400, code: 'INVALID_QUERY', message: 'reviewLimit must be an integer between 1 and 20.' };
    }
    const rawConfig = resolveConfig();
    const config = inspectProgressConfig(rawConfig);
    if (!config.safe) {
      return fail(503, config.code, config.reason);
    }
    const sched = inspectOptionalSchedDir(rawConfig.schedStateDir);
    if (!sched.safe) {
      return fail(503, 'PROGRESS_SCHED_DIR_UNSAFE', sched.reason);
    }
    const key = `${reviewScope}:${reviewLimit}:${sched.dir ?? ''}`;
    const existing = inFlight.get(key);
    if (existing) return existing;
    const task = (async () => {
      try {
        return await runProgress(reviewScope, reviewLimit, config, sched.dir);
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        return fail(500, 'PROGRESS_INTERNAL_ERROR', detail);
      }
    })();
    inFlight.set(key, task);
    try {
      return await task;
    } finally {
      if (inFlight.get(key) === task) inFlight.delete(key);
    }
  }

  return { getProgress };
}
