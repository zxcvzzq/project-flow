import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { parseModelsConfigStrict, previewRouteChange, sha256Hex } from './routing.js';

const TOKEN_TTL_MS = 120_000;
const MAX_AUDIT_ENTRIES = 50;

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
  const parentDir = path.dirname(modelsPath);
  let dirStat;
  try {
    dirStat = fs.statSync(parentDir);
  } catch {
    return { safe: false, code: 'MODELS_PATH_UNSAFE', reason: 'Parent directory of models.json is inaccessible.' };
  }
  if (!dirStat.isDirectory()) {
    return { safe: false, code: 'MODELS_PATH_UNSAFE', reason: 'Parent path is not a directory.' };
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

function atomicReplaceVerified(targetPath, bytes, faultHook) {
  const dir = path.dirname(targetPath);
  const base = path.basename(targetPath);
  const tmpName = `.${base}.pf-route-tmp-${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
  const tmpPath = path.join(dir, tmpName);
  writeFile0600Fsync(tmpPath, bytes);
  try {
    if (faultHook) faultHook('beforeRename', tmpPath, targetPath);
    fs.renameSync(tmpPath, targetPath);
    fsyncDirectoryBestEffort(dir);
    if (faultHook) faultHook('afterRenameCorrupt', targetPath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup error
    }
    throw err;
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
  /** @type {Set<string>} */
  const consumedTokens = new Set();
  /** @type {any} */
  let lastWrite = null;
  /** @type {Array<any>} */
  const auditLog = [];
  let lockChain = Promise.resolve();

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
      if (current > rec.expiresAt) {
        activeTokens.delete(digest);
      }
    }
  }

  function issueToken(payload) {
    pruneExpiredTokens();
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const digest = sha256Hex(rawToken);
    activeTokens.set(digest, {
      ...payload,
      digest,
      createdAt: now(),
      expiresAt: now() + TOKEN_TTL_MS,
      consumed: false,
    });
    return { rawToken, digest };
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
    const rawText = rawBytes.toString('utf8');
    try {
      const parsed = parseModelsConfigStrict(rawText);
      return {
        writable: true,
        fileName: check.fileName,
        rawBytes,
        rawText,
        sha256: sha256Hex(rawBytes),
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

  function buildPublicState(state, callerId) {
    const rollbackEligible = Boolean(
      state.writable &&
      lastWrite &&
      !lastWrite.rolledBack &&
      state.sha256 === lastWrite.targetSha256 &&
      lastWrite.callerId === callerId,
    );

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
      audit: auditLog.slice(-10),
    };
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
      assertAuthorizedCaller(caller);
      const token = payload?.token;
      if (typeof token === 'string' && token.length > 0) {
        const digest = sha256Hex(token);
        const rec = activeTokens.get(digest);
        if (rec && rec.callerId === caller.callerId) {
          activeTokens.delete(digest);
        }
      }
      recordAudit({ action: 'cancel', ok: true, code: 'PREVIEW_CANCELLED' });
      return { ok: true, code: 'PREVIEW_CANCELLED' };
    },

    async apply(caller, payload) {
      assertAuthorizedCaller(caller);
      if (!payload || payload.confirm !== true || typeof payload.token !== 'string' || payload.token.length === 0) {
        recordAudit({ action: 'apply', ok: false, code: 'CONFIRMATION_REQUIRED' });
        return { ok: false, status: 400, code: 'CONFIRMATION_REQUIRED', message: 'Explicit confirmation and token are required.' };
      }
      const digest = sha256Hex(payload.token);
      if (consumedTokens.has(digest)) {
        recordAudit({ action: 'apply', ok: false, code: 'TOKEN_REPLAYED' });
        return { ok: false, status: 409, code: 'TOKEN_REPLAYED', message: 'Confirmation token has already been used.' };
      }
      const rec = activeTokens.get(digest);
      if (!rec || rec.kind !== 'apply') {
        recordAudit({ action: 'apply', ok: false, code: 'INVALID_OR_CONSUMED_TOKEN' });
        return { ok: false, status: 403, code: 'INVALID_OR_CONSUMED_TOKEN', message: 'Invalid or already consumed confirmation token.' };
      }
      if (rec.callerId !== caller.callerId) {
        recordAudit({ action: 'apply', ok: false, code: 'CALLER_MISMATCH', profileId: rec.profileId });
        return { ok: false, status: 403, code: 'CALLER_MISMATCH', message: 'Confirmation token belongs to a different session.' };
      }
      if (now() > rec.expiresAt) {
        activeTokens.delete(digest);
        recordAudit({ action: 'apply', ok: false, code: 'TOKEN_EXPIRED', profileId: rec.profileId });
        return { ok: false, status: 410, code: 'TOKEN_EXPIRED', message: 'Confirmation token expired (120s TTL). Please preview again.' };
      }
      if (rec.consumed) {
        recordAudit({ action: 'apply', ok: false, code: 'TOKEN_REPLAYED', profileId: rec.profileId });
        return { ok: false, status: 409, code: 'TOKEN_REPLAYED', message: 'Confirmation token has already been consumed.' };
      }

      // Synchronously consume token before entering async lock so concurrent replays fail immediately.
      rec.consumed = true;
      activeTokens.delete(digest);
      consumedTokens.add(digest);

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

        // Re-validate candidate text before writing backup or temp file.
        try {
          parseModelsConfigStrict(rec.nextText);
        } catch (err) {
          recordAudit({ action: 'apply', ok: false, code: 'CANDIDATE_INVALID', profileId: rec.profileId });
          return { ok: false, status: 400, code: 'CANDIDATE_INVALID', message: redactErrorMessage(err) };
        }

        const dir = path.dirname(modelsPath);
        const base = path.basename(modelsPath);
        const backupPath = path.join(dir, `.${base}.pf-route-backup-${now()}-${crypto.randomBytes(4).toString('hex')}`);

        try {
          writeFile0600Fsync(backupPath, state.rawBytes);
          const backupRead = fs.readFileSync(backupPath);
          if (sha256Hex(backupRead) !== state.sha256) {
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
        try {
          atomicReplaceVerified(modelsPath, nextBytes, faultHook);
        } catch (err) {
          try {
            if (fs.existsSync(backupPath)) fs.unlinkSync(backupPath);
          } catch {
            // ignore
          }
          recordAudit({ action: 'apply', ok: false, code: 'WRITE_ABORTED', profileId: rec.profileId });
          return { ok: false, status: 500, code: 'WRITE_ABORTED', message: redactErrorMessage(err) };
        }

        // Read-back verification after rename.
        let readBackOk = false;
        try {
          const postBytes = fs.readFileSync(modelsPath);
          const postSha = sha256Hex(postBytes);
          if (postSha === rec.afterSha256) {
            parseModelsConfigStrict(postBytes.toString('utf8'));
            readBackOk = true;
          }
        } catch {
          readBackOk = false;
        }

        if (!readBackOk) {
          // Attempt safe restoration from our verified 0600 backup if file was corrupted during write.
          try {
            const backupBytes = fs.readFileSync(backupPath);
            if (sha256Hex(backupBytes) === rec.baseSha256) {
              atomicReplaceVerified(modelsPath, backupBytes, null);
            }
          } catch {
            // fall through to failure
          }
          recordAudit({ action: 'apply', ok: false, code: 'POST_WRITE_RESTORED', profileId: rec.profileId });
          return {
            ok: false,
            status: 500,
            code: 'POST_WRITE_RESTORED',
            message: 'Post-write verification failed; restored original models.json bytes from 0600 backup.',
          };
        }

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
        parseModelsConfigStrict(backupBytes.toString('utf8'));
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
      if (consumedTokens.has(digest)) {
        recordAudit({ action: 'rollback', ok: false, code: 'TOKEN_REPLAYED' });
        return { ok: false, status: 409, code: 'TOKEN_REPLAYED', message: 'Rollback token has already been used.' };
      }
      const rec = activeTokens.get(digest);
      if (!rec || rec.kind !== 'rollback') {
        recordAudit({ action: 'rollback', ok: false, code: 'INVALID_OR_CONSUMED_TOKEN' });
        return { ok: false, status: 403, code: 'INVALID_OR_CONSUMED_TOKEN', message: 'Invalid or consumed rollback token.' };
      }
      if (rec.callerId !== caller.callerId) {
        recordAudit({ action: 'rollback', ok: false, code: 'CALLER_MISMATCH', profileId: rec.profileId });
        return { ok: false, status: 403, code: 'CALLER_MISMATCH', message: 'Rollback token belongs to a different session.' };
      }
      if (now() > rec.expiresAt) {
        activeTokens.delete(digest);
        recordAudit({ action: 'rollback', ok: false, code: 'TOKEN_EXPIRED', profileId: rec.profileId });
        return { ok: false, status: 410, code: 'TOKEN_EXPIRED', message: 'Rollback token expired (120s TTL).' };
      }
      if (rec.consumed) {
        recordAudit({ action: 'rollback', ok: false, code: 'TOKEN_REPLAYED', profileId: rec.profileId });
        return { ok: false, status: 409, code: 'TOKEN_REPLAYED', message: 'Rollback token has already been consumed.' };
      }

      rec.consumed = true;
      activeTokens.delete(digest);
      consumedTokens.add(digest);

      return withLock(async () => {
        if (!lastWrite || lastWrite.rolledBack || lastWrite.writeId !== rec.writeId) {
          recordAudit({ action: 'rollback', ok: false, code: 'NO_ROLLBACK_AVAILABLE', profileId: rec.profileId });
          return { ok: false, status: 409, code: 'NO_ROLLBACK_AVAILABLE', message: 'This write has already been rolled back or superseded.' };
        }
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
          parseModelsConfigStrict(backupBytes.toString('utf8'));
        } catch {
          recordAudit({ action: 'rollback', ok: false, code: 'BACKUP_INTEGRITY_FAILED', profileId: rec.profileId });
          return { ok: false, status: 409, code: 'BACKUP_INTEGRITY_FAILED', message: 'Backup verification failed.' };
        }

        try {
          atomicReplaceVerified(modelsPath, backupBytes, null);
          const restored = fs.readFileSync(modelsPath);
          if (sha256Hex(restored) !== rec.expectedBackupSha256) {
            throw new Error('Post-rollback read-back mismatch');
          }
        } catch (err) {
          recordAudit({ action: 'rollback', ok: false, code: 'ROLLBACK_WRITE_FAILED', profileId: rec.profileId });
          return { ok: false, status: 500, code: 'ROLLBACK_WRITE_FAILED', message: redactErrorMessage(err) };
        }

        lastWrite.rolledBack = true;
        try {
          if (fs.existsSync(lastWrite.backupPath)) fs.unlinkSync(lastWrite.backupPath);
        } catch {
          // Non-fatal if backup cleanup fails
        }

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
      });
    },
  };
}
