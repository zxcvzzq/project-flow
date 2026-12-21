import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { parseModelsConfigStrict, previewRouteChange, sha256Hex } from './routing.js';

const TOKEN_TTL_MS = 120_000;
const STALE_LOCK_MS = 300_000;
const MAX_AUDIT_ENTRIES = 50;
const MAX_CONSUMED_TOKENS = 4096;

const strictUtf8Decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

function decodeStrictUtf8(bytes) {
  return strictUtf8Decoder.decode(bytes);
}

export class RouteServiceAuthError extends Error {
  /**
   * @param {number} status
   * @param {string} code
   * @param {string} message
   */
  constructor(status, code, message) {
    super(message);
    this.name = 'RouteServiceAuthError';
    this.status = status;
    this.code = code;
  }
}

function assertAuthorizedCaller(caller) {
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
    throw new RouteServiceAuthError(403, 'FORBIDDEN_CALLER', 'Only the authenticated owner web panel may access routing controls.');
  }
}

function isAllowedSystemRootSymlink(ancestorPath, st) {
  // On macOS, /tmp -> /private/tmp and /var -> /private/var are root-owned system symlinks.
  if ((ancestorPath === '/tmp' || ancestorPath === '/var') && st.uid === 0) {
    return true;
  }
  return false;
}

function hasUnsafeAncestorSymlink(targetDir) {
  const resolved = path.resolve(targetDir);
  const parsed = path.parse(resolved);
  const rel = resolved.slice(parsed.root.length);
  const parts = rel.split(path.sep).filter(Boolean);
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
      // Follow system root symlink cleanly via realpath for subsequent segment checks.
      try {
        cur = fs.realpathSync(cur);
      } catch {
        return { unsafe: true, reason: 'Failed to resolve system root directory.' };
      }
    }
  }
  return { unsafe: false };
}

function inspectModelsPath(modelsPath) {
  if (typeof modelsPath !== 'string' || modelsPath.trim() === '' || modelsPath.includes('\0')) {
    return { safe: false, code: 'MODELS_PATH_MISSING', reason: 'PF_ROUTE_MODELS_PATH is not configured.' };
  }
  if (!path.isAbsolute(modelsPath)) {
    return { safe: false, code: 'MODELS_PATH_UNSAFE', reason: 'PF_ROUTE_MODELS_PATH must be an absolute path.' };
  }
  let st;
  try {
    st = fs.lstatSync(modelsPath);
  } catch {
    return { safe: false, code: 'MODELS_PATH_MISSING', reason: 'Configured models.json file does not exist.' };
  }
  if (st.isSymbolicLink()) {
    return { safe: false, code: 'MODELS_PATH_UNSAFE', reason: 'Configured models.json must not be a symbolic link.' };
  }
  if (!st.isFile()) {
    return { safe: false, code: 'MODELS_PATH_UNSAFE', reason: 'Configured models.json must be a regular file.' };
  }
  if ((st.mode & 0o022) !== 0) {
    return { safe: false, code: 'MODELS_PATH_UNSAFE', reason: 'Configured models.json permissions are too permissive (group/world writable).' };
  }
  const currentUid = typeof process.getuid === 'function' ? process.getuid() : null;
  if (currentUid !== null && st.uid !== currentUid) {
    return { safe: false, code: 'MODELS_PATH_UNSAFE', reason: 'Configured models.json is not owned by the current Host user.' };
  }

  const parentDir = path.dirname(modelsPath);
  let dirStat;
  try {
    dirStat = fs.lstatSync(parentDir);
  } catch {
    return { safe: false, code: 'MODELS_PATH_UNSAFE', reason: 'Parent directory of models.json is inaccessible.' };
  }
  if (dirStat.isSymbolicLink()) {
    return { safe: false, code: 'MODELS_PATH_UNSAFE', reason: 'Parent directory of models.json must not be a symbolic link.' };
  }
  if (!dirStat.isDirectory()) {
    return { safe: false, code: 'MODELS_PATH_UNSAFE', reason: 'Parent path is not a directory.' };
  }
  if ((dirStat.mode & 0o022) !== 0) {
    return { safe: false, code: 'MODELS_PATH_UNSAFE', reason: 'Parent directory permissions are too permissive (group/world writable).' };
  }
  if (currentUid !== null && dirStat.uid !== currentUid) {
    return { safe: false, code: 'MODELS_PATH_UNSAFE', reason: 'Parent directory is not owned by the current Host user.' };
  }
  const ancestorCheck = hasUnsafeAncestorSymlink(parentDir);
  if (ancestorCheck.unsafe) {
    return { safe: false, code: 'MODELS_PATH_UNSAFE', reason: ancestorCheck.reason };
  }

  return { safe: true, fileName: path.basename(modelsPath) };
}

function writeFile0600Fsync(filePath, bytes) {
  const fd = fs.openSync(filePath, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL, 0o600);
  try {
    let offset = 0;
    while (offset < bytes.length) {
      offset += fs.writeSync(fd, bytes, offset, bytes.length - offset);
    }
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
}

function fsyncDirectoryBestEffort(dirPath) {
  try {
    const dirFd = fs.openSync(dirPath, fs.constants.O_RDONLY);
    try {
      fs.fsyncSync(dirFd);
    } finally {
      fs.closeSync(dirFd);
    }
  } catch {
    // Directory fsync is unsupported on some platforms/filesystems; file fsync + atomic rename still hold.
  }
}

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return true;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    if (err && typeof err === 'object' && 'code' in err && err.code === 'ESRCH') {
      return false;
    }
    return true;
  }
}

function inspectCooperativeLock(targetPath, now) {
  const dir = path.dirname(targetPath);
  const base = path.basename(targetPath);
  const lockPath = path.join(dir, `.${base}.pf-route-lock`);
  let st;
  try {
    st = fs.lstatSync(lockPath);
  } catch {
    return { present: false, lockPath };
  }
  if (!st.isFile() || st.isSymbolicLink()) {
    return { present: true, lockPath, stale: false, safeFormat: false, pid: null, ageMs: null, st };
  }
  const currentUid = typeof process.getuid === 'function' ? process.getuid() : null;
  const uidMatches = currentUid === null || st.uid === currentUid;
  try {
    const raw = decodeStrictUtf8(fs.readFileSync(lockPath));
    const data = JSON.parse(raw);
    const hasPid = Number.isInteger(data?.pid) && data.pid > 0;
    const hasToken = typeof data?.token === 'string' && data.token.length > 0;
    const acquiredMs = typeof data?.acquiredAt === 'string' ? Date.parse(data.acquiredAt) : NaN;
    const ageMs = Number.isFinite(acquiredMs) ? Math.max(0, now() - acquiredMs) : null;
    const alive = hasPid ? isPidAlive(data.pid) : true;
    const stale = Boolean(uidMatches && hasPid && hasToken && !alive && ageMs !== null && ageMs >= STALE_LOCK_MS);
    return {
      present: true,
      lockPath,
      stale,
      safeFormat: hasPid && hasToken,
      pid: hasPid ? data.pid : null,
      ageMs,
      st,
    };
  } catch {
    return { present: true, lockPath, stale: false, safeFormat: false, pid: null, ageMs: null, st };
  }
}

/**
 * Acquire an exclusive cooperative lockfile in the target directory via O_CREAT | O_EXCL.
 * Only the owner that created the lockfile may release it (verified via lock token).
 * Reclaims a foreign lock at most once per attempt ONLY when same-UID, valid JSON with
 * acquiredAt aged >= STALE_LOCK_MS, and OS confirms the owning PID no longer exists (ESRCH).
 * Records any lock release failure in the audit log instead of swallowing silently.
 * @param {string} targetPath
 * @param {() => number} now
 * @param {(entry: any) => void} recordAudit
 * @param {(msg: string | null) => void} setLockWarning
 */
function acquireCooperativeLock(targetPath, now, recordAudit, setLockWarning) {
  const dir = path.dirname(targetPath);
  const base = path.basename(targetPath);
  const lockPath = path.join(dir, `.${base}.pf-route-lock`);
  const lockToken = crypto.randomBytes(16).toString('hex');
  const payload = Buffer.from(
    JSON.stringify({ pid: process.pid, token: lockToken, acquiredAt: new Date(now()).toISOString() }),
    'utf8',
  );

  try {
    writeFile0600Fsync(lockPath, payload);
  } catch (err) {
    if (!err || typeof err !== 'object' || !('code' in err) || err.code !== 'EEXIST') {
      throw err;
    }
    const info = inspectCooperativeLock(targetPath, now);
    if (!info.present || !info.stale) {
      return { acquired: false, code: 'LOCK_CONTENDED', lockInfo: info };
    }
    // Bounded single-attempt stale lock reclaim after verifying inode/device stability.
    try {
      const latestStat = fs.lstatSync(lockPath);
      if (!latestStat.isFile() || latestStat.isSymbolicLink() ||
          latestStat.dev !== info.st.dev || latestStat.ino !== info.st.ino) {
        return { acquired: false, code: 'LOCK_CONTENDED', lockInfo: inspectCooperativeLock(targetPath, now) };
      }
      fs.unlinkSync(lockPath);
      recordAudit({
        action: 'lock_reclaim',
        ok: true,
        code: 'STALE_LOCK_RECLAIMED',
        stalePid: info.pid,
        ageMs: info.ageMs,
      });
    } catch {
      return { acquired: false, code: 'LOCK_CONTENDED', lockInfo: inspectCooperativeLock(targetPath, now) };
    }
    try {
      writeFile0600Fsync(lockPath, payload);
    } catch (retryErr) {
      if (retryErr && typeof retryErr === 'object' && 'code' in retryErr && retryErr.code === 'EEXIST') {
        return { acquired: false, code: 'LOCK_CONTENDED', lockInfo: inspectCooperativeLock(targetPath, now) };
      }
      throw retryErr;
    }
  }

  return {
    acquired: true,
    release() {
      try {
        const st = fs.lstatSync(lockPath);
        if (!st.isFile() || st.isSymbolicLink()) {
          const msg = 'Cooperative lock path is no longer a regular file during release.';
          setLockWarning(msg);
          recordAudit({ action: 'lock_release', ok: false, code: 'LOCK_RELEASE_FAILED', message: msg });
          return;
        }
        const data = JSON.parse(decodeStrictUtf8(fs.readFileSync(lockPath)));
        if (data && data.token === lockToken) {
          fs.unlinkSync(lockPath);
          setLockWarning(null);
        } else {
          const msg = 'Cooperative lock token mismatch during release; foreign lock preserved.';
          setLockWarning(msg);
          recordAudit({ action: 'lock_release', ok: false, code: 'LOCK_RELEASE_FAILED', message: msg });
        }
      } catch (err) {
        const msg = `Failed to release cooperative lock: ${redactErrorMessage(err)}`;
        setLockWarning(msg);
        recordAudit({ action: 'lock_release', ok: false, code: 'LOCK_RELEASE_FAILED', message: msg });
      }
    },
  };
}

/**
 * Write temp file (0600 + fsync), re-verify target SHA-256 right before renameSync,
 * and report accurately whether renameSync committed before any post-rename fault.
 */
function atomicReplaceVerified(targetPath, bytes, expectedCurrentSha256, faultHook) {
  const dir = path.dirname(targetPath);
  const base = path.basename(targetPath);
  const tmpName = `.${base}.pf-route-tmp-${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
  const tmpPath = path.join(dir, tmpName);
  let committed = false;

  try {
    writeFile0600Fsync(tmpPath, bytes);
    if (faultHook) faultHook('beforeRename', tmpPath, targetPath);

    if (expectedCurrentSha256 !== null) {
      const preCheck = inspectModelsPath(targetPath);
      if (!preCheck.safe) {
        return { committed: false, conflict: true, reason: preCheck.reason };
      }
      const latestBytes = fs.readFileSync(targetPath);
      if (sha256Hex(latestBytes) !== expectedCurrentSha256) {
        return { committed: false, conflict: true, reason: 'Target modified immediately prior to rename.' };
      }
    }

    fs.renameSync(tmpPath, targetPath);
    committed = true;
    fsyncDirectoryBestEffort(dir);
    if (faultHook) faultHook('afterRenameCorrupt', targetPath);
    return { committed: true, conflict: false, postRenameError: null };
  } catch (err) {
    if (!committed) {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // ignore cleanup error
      }
      return { committed: false, conflict: false, error: err };
    }
    return { committed: true, conflict: false, postRenameError: err };
  } finally {
    if (!committed) {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // ignore cleanup error
      }
    }
  }
}

function redactErrorMessage(err) {
  const raw = err instanceof Error ? err.message : String(err);
  return raw.replace(/(?:\/[A-Za-z0-9._-]+)+/g, '[path]').slice(0, 240);
}

/**
 * Create the Host-side PF route config service.
 * Only one Host service manages PF_ROUTE_MODELS_PATH; model/agent surfaces have zero access.
 * @param {{ modelsPath?: string, now?: () => number, _testFaultHook?: (stage: string, ...args: any[]) => void }} options
 */
export function createRouteConfigService(options = {}) {
  const modelsPath = options.modelsPath;
  const now = typeof options.now === 'function' ? options.now : () => Date.now();
  const faultHook = typeof options._testFaultHook === 'function' ? options._testFaultHook : null;

  /** @type {Map<string, any>} */
  const activeTokens = new Map();
  /** @type {Map<string, number>} digest -> expiresAt */
  const consumedTokens = new Map();
  /** @type {any} */
  let lastWrite = null;
  /** @type {Array<{ backupPath: string, backupSha256: string }>} */
  const pendingConflictBackups = [];
  /** @type {string | null} */
  let lastLockWarning = null;
  /** @type {Array<any>} */
  const auditLog = [];
  let lockChain = Promise.resolve();

  function setLockWarning(msg) {
    lastLockWarning = msg;
  }

  function cleanupOwnedBackup(backupPath, expectedSha256) {
    if (!backupPath) return;
    try {
      const check = inspectModelsPath(backupPath);
      if (!check.safe) {
        if (check.code !== 'MODELS_PATH_MISSING') {
          recordAudit({ action: 'backup_cleanup', ok: false, code: 'BACKUP_CLEANUP_UNSAFE', message: check.reason });
        }
        return;
      }
      const bytes = fs.readFileSync(backupPath);
      if (sha256Hex(bytes) !== expectedSha256) {
        recordAudit({ action: 'backup_cleanup', ok: false, code: 'BACKUP_CLEANUP_DIGEST_MISMATCH' });
        return;
      }
      fs.unlinkSync(backupPath);
    } catch (err) {
      recordAudit({ action: 'backup_cleanup', ok: false, code: 'BACKUP_CLEANUP_FAILED', message: redactErrorMessage(err) });
    }
  }

  function withLock(fn) {
    const run = lockChain.then(fn, fn);
    lockChain = run.then(() => undefined, () => undefined);
    return run;
  }

  function recordAudit(entry) {
    auditLog.push({
      at: new Date(now()).toISOString(),
      ...entry,
    });
    if (auditLog.length > MAX_AUDIT_ENTRIES) {
      auditLog.splice(0, auditLog.length - MAX_AUDIT_ENTRIES);
    }
  }

  function pruneExpiredTokens() {
    const current = now();
    for (const [digest, rec] of activeTokens.entries()) {
      if (current >= rec.expiresAt) {
        activeTokens.delete(digest);
      }
    }
    for (const [digest, expiresAt] of consumedTokens.entries()) {
      if (current >= expiresAt) {
        consumedTokens.delete(digest);
      }
    }
    while (consumedTokens.size > MAX_CONSUMED_TOKENS) {
      const oldestKey = consumedTokens.keys().next().value;
      if (oldestKey === undefined) break;
      consumedTokens.delete(oldestKey);
    }
  }

  function issueToken(payload) {
    pruneExpiredTokens();
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const digest = sha256Hex(rawToken);
    const createdAt = now();
    activeTokens.set(digest, {
      ...payload,
      digest,
      createdAt,
      expiresAt: createdAt + TOKEN_TTL_MS,
      consumed: false,
    });
    return { rawToken, digest };
  }

  function cancelTypedToken(caller, payload, expectedKind, auditAction, successCode) {
    assertAuthorizedCaller(caller);
    pruneExpiredTokens();
    const token = payload?.token;
    if (typeof token !== 'string' || token.length === 0) {
      recordAudit({ action: auditAction, ok: false, code: 'INVALID_TOKEN' });
      return { ok: false, status: 400, code: 'INVALID_TOKEN', message: 'Cancellation token is required.' };
    }
    const digest = sha256Hex(token);
    const rec = activeTokens.get(digest);
    if (!rec) {
      recordAudit({ action: auditAction, ok: false, code: 'TOKEN_NOT_FOUND' });
      return { ok: false, status: 404, code: 'TOKEN_NOT_FOUND', message: 'Preview token not found, expired, or already consumed.' };
    }
    if (rec.callerId !== caller.callerId) {
      recordAudit({ action: auditAction, ok: false, code: 'CALLER_MISMATCH', profileId: rec.profileId });
      return { ok: false, status: 403, code: 'CALLER_MISMATCH', message: 'Cannot cancel a token belonging to another session.' };
    }
    if (rec.kind !== expectedKind) {
      recordAudit({ action: auditAction, ok: false, code: 'TOKEN_KIND_MISMATCH', profileId: rec.profileId });
      return { ok: false, status: 409, code: 'TOKEN_KIND_MISMATCH', message: `Token kind mismatch; expected ${expectedKind}.` };
    }
    activeTokens.delete(digest);
    recordAudit({ action: auditAction, ok: true, code: successCode, profileId: rec.profileId });
    return { ok: true, code: successCode };
  }

  function readSafeCurrentState() {
    const check = inspectModelsPath(modelsPath);
    if (!check.safe) {
      return {
        writable: false,
        code: check.code,
        reason: check.reason,
        fileName: typeof modelsPath === 'string' && modelsPath.trim() ? path.basename(modelsPath) : null,
      };
    }
    let rawBytes;
    try {
      rawBytes = fs.readFileSync(modelsPath);
    } catch {
      return {
        writable: false,
        code: 'MODELS_READ_FAILED',
        reason: 'Unable to read configured models.json.',
        fileName: check.fileName,
      };
    }
    let rawText;
    try {
      rawText = decodeStrictUtf8(rawBytes);
    } catch {
      return {
        writable: false,
        code: 'MODELS_INVALID_UTF8',
        reason: 'Configured models.json contains invalid UTF-8 byte sequences.',
        fileName: check.fileName,
      };
    }
    const rawSha256 = sha256Hex(rawBytes);
    if (sha256Hex(Buffer.from(rawText, 'utf8')) !== rawSha256) {
      return {
        writable: false,
        code: 'MODELS_INVALID_UTF8',
        reason: 'Configured models.json UTF-8 round-trip digest mismatch.',
        fileName: check.fileName,
      };
    }
    try {
      const parsed = parseModelsConfigStrict(rawText);
      return {
        writable: true,
        fileName: check.fileName,
        rawBytes,
        rawText,
        sha256: rawSha256,
        parsed,
      };
    } catch (err) {
      return {
        writable: false,
        code: err.code ?? 'MODELS_INVALID',
        reason: redactErrorMessage(err),
        fileName: check.fileName,
      };
    }
  }

  function getPublicLockStatus() {
    if (typeof modelsPath !== 'string' || !path.isAbsolute(modelsPath)) return null;
    const info = inspectCooperativeLock(modelsPath, now);
    if (!info.present) return null;
    return {
      present: true,
      stale: Boolean(info.stale),
      pid: info.pid,
      ageMs: info.ageMs,
    };
  }

  function buildPublicState(state, callerId) {
    const rollbackEligible = Boolean(
      state.writable &&
      lastWrite &&
      !lastWrite.rolledBack &&
      state.sha256 === lastWrite.targetSha256 &&
      lastWrite.callerId === callerId,
    );
    const lockStatus = getPublicLockStatus();

    if (!state.writable) {
      return {
        writable: false,
        statusCode: state.code,
        statusReason: state.reason,
        fileName: state.fileName,
        models: {},
        profiles: {},
        roles: {},
        canRollback: false,
        lastWrite: null,
        lockStatus,
        lockWarning: lastLockWarning,
        audit: auditLog.slice(-10),
      };
    }

    const modelsView = {};
    for (const [id, m] of Object.entries(state.parsed.models)) {
      modelsView[id] = {
        executor: m.executor,
        model: m.model,
        readOnly: m.readOnly,
        ...(m.tier ? { tier: m.tier } : {}),
        ...(m.effort ? { effort: m.effort } : {}),
        ...(m.note ? { note: m.note } : {}),
      };
    }

    const profilesView = {};
    for (const [id, p] of Object.entries(state.parsed.profiles)) {
      const mappedRoles = Object.entries(state.parsed.roles)
        .filter(([, target]) => target === id)
        .map(([r]) => r);
      profilesView[id] = {
        prefer: [...p.prefer],
        mode: p.mode,
        readOnlyRequired: state.parsed.readOnlyProfiles.has(id),
        mappedRoles,
        ...(p.note ? { note: p.note } : {}),
      };
    }

    return {
      writable: true,
      statusCode: 'OK',
      statusReason: null,
      fileName: state.fileName,
      baseSha256Prefix: state.sha256.slice(0, 12),
      models: modelsView,
      profiles: profilesView,
      roles: { ...state.parsed.roles },
      canRollback: rollbackEligible,
      lastWrite: lastWrite && !lastWrite.rolledBack
        ? {
            profileId: lastWrite.profileId,
            targetSha256Prefix: lastWrite.targetSha256.slice(0, 12),
            backupSha256Prefix: lastWrite.backupSha256.slice(0, 12),
            writtenAt: lastWrite.writtenAt,
          }
        : null,
      lockStatus,
      lockWarning: lastLockWarning,
      audit: auditLog.slice(-10),
    };
  }

  function inspectPostWriteDisk(expectedSha256) {
    try {
      const postBytes = fs.readFileSync(modelsPath);
      const postSha = sha256Hex(postBytes);
      let valid = false;
      try {
        const postText = decodeStrictUtf8(postBytes);
        parseModelsConfigStrict(postText);
        valid = true;
      } catch {
        valid = false;
      }
      return { readable: true, postBytes, postSha, valid, matchesExpected: postSha === expectedSha256 && valid };
    } catch {
      return { readable: false, postBytes: null, postSha: null, valid: false, matchesExpected: false };
    }
  }

  function tryVerifiedRestoreFromBackup(backupPath, expectedBackupSha256) {
    const backupCheck = inspectModelsPath(backupPath);
    if (!backupCheck.safe) {
      return { restored: false };
    }
    let backupBytes;
    try {
      backupBytes = fs.readFileSync(backupPath);
      if (sha256Hex(backupBytes) !== expectedBackupSha256) {
        return { restored: false };
      }
      parseModelsConfigStrict(decodeStrictUtf8(backupBytes));
    } catch {
      return { restored: false };
    }
    const restoreRes = atomicReplaceVerified(modelsPath, backupBytes, null, null);
    if (!restoreRes.committed) {
      return { restored: false };
    }
    try {
      const verifyBytes = fs.readFileSync(modelsPath);
      if (sha256Hex(verifyBytes) !== expectedBackupSha256) {
        return { restored: false };
      }
      return { restored: true };
    } catch {
      return { restored: false };
    }
  }

  return {
    async getState(caller) {
      assertAuthorizedCaller(caller);
      const state = readSafeCurrentState();
      return buildPublicState(state, caller.callerId);
    },

    async preview(caller, request) {
      assertAuthorizedCaller(caller);
      const state = readSafeCurrentState();
      if (!state.writable) {
        recordAudit({ action: 'preview', ok: false, code: state.code });
        return { ok: false, status: 423, code: state.code, message: state.reason };
      }
      const preview = previewRouteChange(state.rawText, request);
      if (!preview.ok) {
        recordAudit({ action: 'preview', ok: false, code: preview.code });
        return { ok: false, status: 400, code: preview.code, message: preview.message };
      }
      if (preview.diff.isNoOp) {
        recordAudit({ action: 'preview', ok: true, code: 'NO_OP', profileId: preview.profileId });
        return {
          ok: true,
          noOp: true,
          diff: preview.diff,
          beforeHashPrefix: preview.beforeHash.slice(0, 12),
          afterHashPrefix: preview.afterHash.slice(0, 12),
          token: null,
          expiresInSeconds: 0,
        };
      }
      const { rawToken } = issueToken({
        kind: 'apply',
        callerId: caller.callerId,
        profileId: preview.profileId,
        baseSha256: preview.beforeHash,
        afterSha256: preview.afterHash,
        nextText: preview.nextText,
        diff: preview.diff,
      });
      recordAudit({
        action: 'preview',
        ok: true,
        code: 'PREVIEW_READY',
        profileId: preview.profileId,
        beforeHashPrefix: preview.beforeHash.slice(0, 12),
        afterHashPrefix: preview.afterHash.slice(0, 12),
      });
      return {
        ok: true,
        noOp: false,
        diff: preview.diff,
        beforeHashPrefix: preview.beforeHash.slice(0, 12),
        afterHashPrefix: preview.afterHash.slice(0, 12),
        token: rawToken,
        expiresInSeconds: TOKEN_TTL_MS / 1000,
      };
    },

    async cancelPreview(caller, payload = {}) {
      return cancelTypedToken(caller, payload, 'apply', 'cancel', 'PREVIEW_CANCELLED');
    },

    async cancelRollback(caller, payload = {}) {
      return cancelTypedToken(caller, payload, 'rollback', 'cancel_rollback', 'ROLLBACK_CANCELLED');
    },

    async apply(caller, payload) {
      assertAuthorizedCaller(caller);
      if (!payload || payload.confirm !== true || typeof payload.token !== 'string' || payload.token.length === 0) {
        recordAudit({ action: 'apply', ok: false, code: 'CONFIRMATION_REQUIRED' });
        return { ok: false, status: 400, code: 'CONFIRMATION_REQUIRED', message: 'Explicit confirmation and token are required.' };
      }
      const digest = sha256Hex(payload.token);
      const rec = activeTokens.get(digest);
      if (rec && rec.kind === 'apply' && now() >= rec.expiresAt) {
        activeTokens.delete(digest);
        pruneExpiredTokens();
        recordAudit({ action: 'apply', ok: false, code: 'TOKEN_EXPIRED', profileId: rec.profileId });
        return { ok: false, status: 410, code: 'TOKEN_EXPIRED', message: 'Confirmation token expired (120s TTL). Please preview again.' };
      }
      pruneExpiredTokens();
      if (consumedTokens.has(digest)) {
        recordAudit({ action: 'apply', ok: false, code: 'TOKEN_REPLAYED' });
        return { ok: false, status: 409, code: 'TOKEN_REPLAYED', message: 'Confirmation token has already been used.' };
      }
      if (!rec || rec.kind !== 'apply') {
        recordAudit({ action: 'apply', ok: false, code: 'INVALID_OR_CONSUMED_TOKEN' });
        return { ok: false, status: 403, code: 'INVALID_OR_CONSUMED_TOKEN', message: 'Invalid or already consumed confirmation token.' };
      }
      if (rec.callerId !== caller.callerId) {
        recordAudit({ action: 'apply', ok: false, code: 'CALLER_MISMATCH', profileId: rec.profileId });
        return { ok: false, status: 403, code: 'CALLER_MISMATCH', message: 'Confirmation token belongs to a different session.' };
      }
      if (rec.consumed) {
        recordAudit({ action: 'apply', ok: false, code: 'TOKEN_REPLAYED', profileId: rec.profileId });
        return { ok: false, status: 409, code: 'TOKEN_REPLAYED', message: 'Confirmation token has already been consumed.' };
      }

      // Synchronously consume token before entering async lock so concurrent replays fail immediately.
      rec.consumed = true;
      activeTokens.delete(digest);
      consumedTokens.set(digest, rec.expiresAt);

      return withLock(async () => {
        const state = readSafeCurrentState();
        if (!state.writable) {
          recordAudit({ action: 'apply', ok: false, code: state.code, profileId: rec.profileId });
          return { ok: false, status: 423, code: state.code, message: state.reason };
        }
        if (state.sha256 !== rec.baseSha256) {
          recordAudit({ action: 'apply', ok: false, code: 'CONFLICT_BASE_CHANGED', profileId: rec.profileId });
          return {
            ok: false,
            status: 409,
            code: 'CONFLICT_BASE_CHANGED',
            message: 'models.json changed since preview; write aborted without modifying the file.',
          };
        }

        try {
          parseModelsConfigStrict(rec.nextText);
        } catch (err) {
          recordAudit({ action: 'apply', ok: false, code: 'CANDIDATE_INVALID', profileId: rec.profileId });
          return { ok: false, status: 400, code: 'CANDIDATE_INVALID', message: redactErrorMessage(err) };
        }

        let coopLock;
        try {
          coopLock = acquireCooperativeLock(modelsPath, now, recordAudit, setLockWarning);
        } catch (err) {
          recordAudit({ action: 'apply', ok: false, code: 'LOCK_FAILED', profileId: rec.profileId });
          return { ok: false, status: 500, code: 'LOCK_FAILED', message: redactErrorMessage(err) };
        }
        if (!coopLock.acquired) {
          recordAudit({ action: 'apply', ok: false, code: 'LOCK_CONTENDED', profileId: rec.profileId });
          return {
            ok: false,
            status: 409,
            code: 'LOCK_CONTENDED',
            message: 'Another cooperative writer holds the route lock; write aborted (check lockStatus or remove stale lock manually if foreign process crashed).',
          };
        }

        const dir = path.dirname(modelsPath);
        const base = path.basename(modelsPath);
        const backupPath = path.join(dir, `.${base}.pf-route-backup-${now()}-${crypto.randomBytes(4).toString('hex')}`);

        try {
          // Re-read inside cooperative file lock before writing backup.
          const lockedState = readSafeCurrentState();
          if (!lockedState.writable) {
            recordAudit({ action: 'apply', ok: false, code: lockedState.code, profileId: rec.profileId });
            return { ok: false, status: 423, code: lockedState.code, message: lockedState.reason };
          }
          if (lockedState.sha256 !== rec.baseSha256) {
            recordAudit({ action: 'apply', ok: false, code: 'CONFLICT_BASE_CHANGED', profileId: rec.profileId });
            return {
              ok: false,
              status: 409,
              code: 'CONFLICT_BASE_CHANGED',
              message: 'models.json changed since preview; write aborted without modifying the file.',
            };
          }

          try {
            writeFile0600Fsync(backupPath, lockedState.rawBytes);
            const backupRead = fs.readFileSync(backupPath);
            if (sha256Hex(backupRead) !== lockedState.sha256) {
              throw new Error('Backup digest verification failed.');
            }
          } catch (err) {
            try {
              if (fs.existsSync(backupPath)) fs.unlinkSync(backupPath);
            } catch {
              // ignore
            }
            recordAudit({ action: 'apply', ok: false, code: 'BACKUP_FAILED', profileId: rec.profileId });
            return { ok: false, status: 500, code: 'BACKUP_FAILED', message: redactErrorMessage(err) };
          }

          const nextBytes = Buffer.from(rec.nextText, 'utf8');
          const replaceRes = atomicReplaceVerified(modelsPath, nextBytes, rec.baseSha256, faultHook);

          if (replaceRes.conflict) {
            try {
              if (fs.existsSync(backupPath)) fs.unlinkSync(backupPath);
            } catch {
              // ignore
            }
            recordAudit({ action: 'apply', ok: false, code: 'CONFLICT_BASE_CHANGED', profileId: rec.profileId });
            return {
              ok: false,
              status: 409,
              code: 'CONFLICT_BASE_CHANGED',
              message: 'models.json changed externally before rename; write aborted without overwriting external file.',
            };
          }

          if (!replaceRes.committed) {
            try {
              if (fs.existsSync(backupPath)) fs.unlinkSync(backupPath);
            } catch {
              // ignore
            }
            recordAudit({ action: 'apply', ok: false, code: 'WRITE_ABORTED', profileId: rec.profileId });
            return { ok: false, status: 500, code: 'WRITE_ABORTED', message: redactErrorMessage(replaceRes.error) };
          }

          const disk = inspectPostWriteDisk(rec.afterSha256);

          if (disk.matchesExpected) {
            const prevWrite = lastWrite;
            lastWrite = {
              writeId: crypto.randomUUID(),
              profileId: rec.profileId,
              callerId: caller.callerId,
              backupPath,
              backupSha256: rec.baseSha256,
              targetSha256: rec.afterSha256,
              writtenAt: new Date(now()).toISOString(),
              rolledBack: false,
            };
            if (prevWrite && !prevWrite.rolledBack && prevWrite.backupPath && prevWrite.backupPath !== backupPath) {
              cleanupOwnedBackup(prevWrite.backupPath, prevWrite.backupSha256);
            }
            while (pendingConflictBackups.length > 0) {
              const oldConflict = pendingConflictBackups.shift();
              if (oldConflict && oldConflict.backupPath !== backupPath) {
                cleanupOwnedBackup(oldConflict.backupPath, oldConflict.backupSha256);
              }
            }

            if (replaceRes.postRenameError) {
              recordAudit({
                action: 'apply',
                ok: false,
                code: 'WRITE_COMMITTED_UNVERIFIED',
                profileId: rec.profileId,
                afterHashPrefix: rec.afterSha256.slice(0, 12),
              });
              const updated = readSafeCurrentState();
              return {
                ok: false,
                status: 500,
                code: 'WRITE_COMMITTED_UNVERIFIED',
                message: 'File replacement committed on disk, but a post-rename fault occurred; 0600 backup preserved and rollback is available.',
                state: buildPublicState(updated, caller.callerId),
              };
            }

            recordAudit({
              action: 'apply',
              ok: true,
              code: 'APPLIED',
              profileId: rec.profileId,
              beforeHashPrefix: rec.baseSha256.slice(0, 12),
              afterHashPrefix: rec.afterSha256.slice(0, 12),
            });
            const updated = readSafeCurrentState();
            return {
              ok: true,
              code: 'APPLIED',
              state: buildPublicState(updated, caller.callerId),
            };
          }

          // Disk does not match expected target bytes. If an external writer wrote a valid config, preserve it!
          if (disk.readable && disk.valid && disk.postSha !== rec.afterSha256) {
            pendingConflictBackups.push({ backupPath, backupSha256: rec.baseSha256 });
            recordAudit({
              action: 'apply',
              ok: false,
              code: 'POST_WRITE_EXTERNAL_CONFLICT',
              profileId: rec.profileId,
            });
            return {
              ok: false,
              status: 409,
              code: 'POST_WRITE_EXTERNAL_CONFLICT',
              message: 'Post-write verification detected a concurrent valid external modification; preserved external file and kept 0600 backup.',
            };
          }

          // Target is unreadable or corrupted: attempt verified restoration from our 0600 backup.
          const restoreOutcome = tryVerifiedRestoreFromBackup(backupPath, rec.baseSha256);
          if (restoreOutcome.restored) {
            cleanupOwnedBackup(backupPath, rec.baseSha256);
            recordAudit({ action: 'apply', ok: false, code: 'POST_WRITE_RESTORED', profileId: rec.profileId });
            return {
              ok: false,
              status: 500,
              code: 'POST_WRITE_RESTORED',
              message: 'Post-write verification failed; verified restoration of original models.json bytes from 0600 backup.',
            };
          }

          pendingConflictBackups.push({ backupPath, backupSha256: rec.baseSha256 });
          recordAudit({ action: 'apply', ok: false, code: 'POST_WRITE_RECOVERY_FAILED', profileId: rec.profileId });
          return {
            ok: false,
            status: 500,
            code: 'POST_WRITE_RECOVERY_FAILED',
            message: 'Post-write verification failed and automatic backup restoration could not be verified; manual recovery required.',
          };
        } finally {
          coopLock.release();
        }
      });
    },

    async previewRollback(caller) {
      assertAuthorizedCaller(caller);
      if (!lastWrite || lastWrite.rolledBack) {
        recordAudit({ action: 'preview_rollback', ok: false, code: 'NO_ROLLBACK_AVAILABLE' });
        return { ok: false, status: 409, code: 'NO_ROLLBACK_AVAILABLE', message: 'No active write available to roll back.' };
      }
      if (lastWrite.callerId !== caller.callerId) {
        recordAudit({ action: 'preview_rollback', ok: false, code: 'CALLER_MISMATCH' });
        return { ok: false, status: 403, code: 'CALLER_MISMATCH', message: 'Only the originating web session may roll back this write.' };
      }
      const state = readSafeCurrentState();
      if (!state.writable) {
        return { ok: false, status: 423, code: state.code, message: state.reason };
      }
      if (state.sha256 !== lastWrite.targetSha256) {
        recordAudit({ action: 'preview_rollback', ok: false, code: 'ROLLBACK_CONFLICT_EXTERNAL_WRITE' });
        return {
          ok: false,
          status: 409,
          code: 'ROLLBACK_CONFLICT_EXTERNAL_WRITE',
          message: 'models.json has been modified externally since the last panel write; rollback stopped.',
        };
      }
      const backupCheck = inspectModelsPath(lastWrite.backupPath);
      if (!backupCheck.safe) {
        recordAudit({ action: 'preview_rollback', ok: false, code: 'BACKUP_INTEGRITY_FAILED' });
        return { ok: false, status: 409, code: 'BACKUP_INTEGRITY_FAILED', message: 'Backup file missing or unsafe.' };
      }
      let backupBytes;
      try {
        backupBytes = fs.readFileSync(lastWrite.backupPath);
        if (sha256Hex(backupBytes) !== lastWrite.backupSha256) {
          throw new Error('Backup SHA-256 mismatch');
        }
        parseModelsConfigStrict(decodeStrictUtf8(backupBytes));
      } catch {
        recordAudit({ action: 'preview_rollback', ok: false, code: 'BACKUP_INTEGRITY_FAILED' });
        return { ok: false, status: 409, code: 'BACKUP_INTEGRITY_FAILED', message: 'Backup integrity check failed.' };
      }

      const { rawToken } = issueToken({
        kind: 'rollback',
        callerId: caller.callerId,
        writeId: lastWrite.writeId,
        profileId: lastWrite.profileId,
        expectedCurrentSha256: lastWrite.targetSha256,
        expectedBackupSha256: lastWrite.backupSha256,
      });

      recordAudit({
        action: 'preview_rollback',
        ok: true,
        code: 'ROLLBACK_PREVIEW_READY',
        profileId: lastWrite.profileId,
      });

      return {
        ok: true,
        profileId: lastWrite.profileId,
        currentHashPrefix: lastWrite.targetSha256.slice(0, 12),
        restoreHashPrefix: lastWrite.backupSha256.slice(0, 12),
        token: rawToken,
        expiresInSeconds: TOKEN_TTL_MS / 1000,
      };
    },

    async rollback(caller, payload) {
      assertAuthorizedCaller(caller);
      if (!payload || payload.confirm !== true || typeof payload.token !== 'string' || payload.token.length === 0) {
        recordAudit({ action: 'rollback', ok: false, code: 'CONFIRMATION_REQUIRED' });
        return { ok: false, status: 400, code: 'CONFIRMATION_REQUIRED', message: 'Explicit rollback confirmation and token are required.' };
      }
      const digest = sha256Hex(payload.token);
      const rec = activeTokens.get(digest);
      if (rec && rec.kind === 'rollback' && now() >= rec.expiresAt) {
        activeTokens.delete(digest);
        pruneExpiredTokens();
        recordAudit({ action: 'rollback', ok: false, code: 'TOKEN_EXPIRED', profileId: rec.profileId });
        return { ok: false, status: 410, code: 'TOKEN_EXPIRED', message: 'Rollback token expired (120s TTL).' };
      }
      pruneExpiredTokens();
      if (consumedTokens.has(digest)) {
        recordAudit({ action: 'rollback', ok: false, code: 'TOKEN_REPLAYED' });
        return { ok: false, status: 409, code: 'TOKEN_REPLAYED', message: 'Rollback token has already been used.' };
      }
      if (!rec || rec.kind !== 'rollback') {
        recordAudit({ action: 'rollback', ok: false, code: 'INVALID_OR_CONSUMED_TOKEN' });
        return { ok: false, status: 403, code: 'INVALID_OR_CONSUMED_TOKEN', message: 'Invalid or consumed rollback token.' };
      }
      if (rec.callerId !== caller.callerId) {
        recordAudit({ action: 'rollback', ok: false, code: 'CALLER_MISMATCH', profileId: rec.profileId });
        return { ok: false, status: 403, code: 'CALLER_MISMATCH', message: 'Rollback token belongs to a different session.' };
      }
      if (rec.consumed) {
        recordAudit({ action: 'rollback', ok: false, code: 'TOKEN_REPLAYED', profileId: rec.profileId });
        return { ok: false, status: 409, code: 'TOKEN_REPLAYED', message: 'Rollback token has already been consumed.' };
      }

      rec.consumed = true;
      activeTokens.delete(digest);
      consumedTokens.set(digest, rec.expiresAt);

      return withLock(async () => {
        if (!lastWrite || lastWrite.rolledBack || lastWrite.writeId !== rec.writeId) {
          recordAudit({ action: 'rollback', ok: false, code: 'NO_ROLLBACK_AVAILABLE', profileId: rec.profileId });
          return { ok: false, status: 409, code: 'NO_ROLLBACK_AVAILABLE', message: 'This write has already been rolled back or superseded.' };
        }

        let coopLock;
        try {
          coopLock = acquireCooperativeLock(modelsPath, now, recordAudit, setLockWarning);
        } catch (err) {
          recordAudit({ action: 'rollback', ok: false, code: 'LOCK_FAILED', profileId: rec.profileId });
          return { ok: false, status: 500, code: 'LOCK_FAILED', message: redactErrorMessage(err) };
        }
        if (!coopLock.acquired) {
          recordAudit({ action: 'rollback', ok: false, code: 'LOCK_CONTENDED', profileId: rec.profileId });
          return {
            ok: false,
            status: 409,
            code: 'LOCK_CONTENDED',
            message: 'Another cooperative writer holds the route lock; rollback aborted (check lockStatus or remove stale lock manually if foreign process crashed).',
          };
        }

        try {
          const state = readSafeCurrentState();
          if (!state.writable) {
            return { ok: false, status: 423, code: state.code, message: state.reason };
          }
          if (state.sha256 !== rec.expectedCurrentSha256) {
            recordAudit({ action: 'rollback', ok: false, code: 'ROLLBACK_CONFLICT_EXTERNAL_WRITE', profileId: rec.profileId });
            return {
              ok: false,
              status: 409,
              code: 'ROLLBACK_CONFLICT_EXTERNAL_WRITE',
              message: 'models.json changed externally after the last write; rollback stopped.',
            };
          }

          const backupCheck = inspectModelsPath(lastWrite.backupPath);
          if (!backupCheck.safe) {
            recordAudit({ action: 'rollback', ok: false, code: 'BACKUP_INTEGRITY_FAILED', profileId: rec.profileId });
            return { ok: false, status: 409, code: 'BACKUP_INTEGRITY_FAILED', message: 'Backup file missing or unsafe.' };
          }
          let backupBytes;
          try {
            backupBytes = fs.readFileSync(lastWrite.backupPath);
            if (sha256Hex(backupBytes) !== rec.expectedBackupSha256) {
              throw new Error('Backup SHA-256 mismatch');
            }
            parseModelsConfigStrict(decodeStrictUtf8(backupBytes));
          } catch {
            recordAudit({ action: 'rollback', ok: false, code: 'BACKUP_INTEGRITY_FAILED', profileId: rec.profileId });
            return { ok: false, status: 409, code: 'BACKUP_INTEGRITY_FAILED', message: 'Backup verification failed.' };
          }

          const replaceRes = atomicReplaceVerified(modelsPath, backupBytes, rec.expectedCurrentSha256, faultHook);
          if (replaceRes.conflict) {
            recordAudit({ action: 'rollback', ok: false, code: 'ROLLBACK_CONFLICT_EXTERNAL_WRITE', profileId: rec.profileId });
            return {
              ok: false,
              status: 409,
              code: 'ROLLBACK_CONFLICT_EXTERNAL_WRITE',
              message: 'models.json changed externally before rollback rename; rollback stopped and external bytes preserved.',
            };
          }
          if (!replaceRes.committed) {
            recordAudit({ action: 'rollback', ok: false, code: 'ROLLBACK_WRITE_FAILED', profileId: rec.profileId });
            return { ok: false, status: 500, code: 'ROLLBACK_WRITE_FAILED', message: redactErrorMessage(replaceRes.error) };
          }

          const disk = inspectPostWriteDisk(rec.expectedBackupSha256);
          if (!disk.matchesExpected) {
            if (disk.readable && disk.valid && disk.postSha !== rec.expectedBackupSha256) {
              recordAudit({ action: 'rollback', ok: false, code: 'POST_WRITE_EXTERNAL_CONFLICT', profileId: rec.profileId });
              return {
                ok: false,
                status: 409,
                code: 'POST_WRITE_EXTERNAL_CONFLICT',
                message: 'Post-rollback verification detected an external valid modification; preserved external file and kept backup.',
              };
            }
            recordAudit({ action: 'rollback', ok: false, code: 'ROLLBACK_WRITE_FAILED', profileId: rec.profileId });
            return {
              ok: false,
              status: 500,
              code: 'ROLLBACK_WRITE_FAILED',
              message: 'Post-rollback read-back verification failed; 0600 backup preserved.',
            };
          }

          lastWrite.rolledBack = true;
          cleanupOwnedBackup(lastWrite.backupPath, rec.expectedBackupSha256);

          recordAudit({
            action: 'rollback',
            ok: true,
            code: 'ROLLED_BACK',
            profileId: rec.profileId,
            restoredHashPrefix: rec.expectedBackupSha256.slice(0, 12),
          });

          const updated = readSafeCurrentState();
          return {
            ok: true,
            code: 'ROLLED_BACK',
            state: buildPublicState(updated, caller.callerId),
          };
        } finally {
          coopLock.release();
        }
      });
    },
  };
}
