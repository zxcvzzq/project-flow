import crypto from 'node:crypto';

export const VALID_MODES = new Set(['fixed', 'adaptive', 'weighted']);
export const VALID_TIERS = new Set(['high', 'standard', 'fast']);
export const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export class ModelsRoutingError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   */
  constructor(code, message) {
    super(message);
    this.name = 'ModelsRoutingError';
    this.code = code;
  }
}

/**
 * Scan raw JSON strictly to guarantee lossless round-trip and reject duplicate keys,
 * dangerous keys, unpaired UTF-16 surrogates, and precision-losing/non-finite numbers.
 * @param {string} text
 * @returns {unknown}
 */
export function parseStrictJsonLossless(text) {
  if (typeof text !== 'string' || text.trim() === '') {
    throw new ModelsRoutingError('INVALID_JSON', 'Configuration must be a non-empty JSON string.');
  }
  const len = text.length;
  let pos = 0;

  function skipWs() {
    while (pos < len) {
      const ch = text.charCodeAt(pos);
      if (ch === 0x20 || ch === 0x09 || ch === 0x0A || ch === 0x0D) pos += 1;
      else break;
    }
  }

  function fail(code, msg) {
    throw new ModelsRoutingError(code, `${msg} (at offset ${pos})`);
  }

  function readString() {
    if (text.charCodeAt(pos) !== 0x22) fail('INVALID_JSON', 'Expected string');
    pos += 1;
    let out = '';
    while (pos < len) {
      const code = text.charCodeAt(pos);
      if (code === 0x22) {
        pos += 1;
        return out;
      }
      if (code < 0x20) {
        fail('INVALID_JSON', 'Unescaped control character in string');
      }
      if (code === 0x5C) {
        pos += 1;
        if (pos >= len) fail('INVALID_JSON', 'Unterminated escape');
        const esc = text.charCodeAt(pos);
        pos += 1;
        if (esc === 0x22) out += '"';
        else if (esc === 0x5C) out += '\\';
        else if (esc === 0x2F) out += '/';
        else if (esc === 0x62) out += '\b';
        else if (esc === 0x66) out += '\f';
        else if (esc === 0x6E) out += '\n';
        else if (esc === 0x72) out += '\r';
        else if (esc === 0x74) out += '\t';
        else if (esc === 0x75) {
          if (pos + 4 > len) fail('INVALID_JSON', 'Incomplete unicode escape');
          const hex = text.slice(pos, pos + 4);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) fail('INVALID_JSON', 'Invalid unicode escape');
          const unit = Number.parseInt(hex, 16);
          pos += 4;
          if (unit >= 0xD800 && unit <= 0xDBFF) {
            if (text.slice(pos, pos + 2) !== '\\u' || pos + 6 > len) {
              fail('LOSSY_INPUT', 'Unpaired high UTF-16 surrogate is not lossless');
            }
            const lowHex = text.slice(pos + 2, pos + 6);
            if (!/^[0-9a-fA-F]{4}$/.test(lowHex)) fail('INVALID_JSON', 'Invalid low surrogate escape');
            const low = Number.parseInt(lowHex, 16);
            if (low < 0xDC00 || low > 0xDFFF) {
              fail('LOSSY_INPUT', 'High UTF-16 surrogate not followed by low surrogate');
            }
            pos += 6;
            out += String.fromCharCode(unit, low);
          } else if (unit >= 0xDC00 && unit <= 0xDFFF) {
            fail('LOSSY_INPUT', 'Unpaired low UTF-16 surrogate is not lossless');
          } else {
            out += String.fromCharCode(unit);
          }
        } else {
          fail('INVALID_JSON', 'Invalid string escape');
        }
        continue;
      }
      if (code >= 0xD800 && code <= 0xDBFF) {
        if (pos + 1 >= len) fail('LOSSY_INPUT', 'Unpaired high UTF-16 surrogate');
        const nextCode = text.charCodeAt(pos + 1);
        if (nextCode < 0xDC00 || nextCode > 0xDFFF) {
          fail('LOSSY_INPUT', 'Unpaired high UTF-16 surrogate');
        }
        out += text.slice(pos, pos + 2);
        pos += 2;
        continue;
      }
      if (code >= 0xDC00 && code <= 0xDFFF) {
        fail('LOSSY_INPUT', 'Unpaired low UTF-16 surrogate');
      }
      out += text[pos];
      pos += 1;
    }
    fail('INVALID_JSON', 'Unterminated string');
  }

  function readNumber() {
    const start = pos;
    if (text[pos] === '-') pos += 1;
    if (pos >= len) fail('INVALID_JSON', 'Invalid number');
    if (text[pos] === '0') {
      pos += 1;
      if (pos < len && text[pos] >= '0' && text[pos] <= '9') {
        fail('INVALID_JSON', 'Leading zero in number');
      }
    } else if (text[pos] >= '1' && text[pos] <= '9') {
      while (pos < len && text[pos] >= '0' && text[pos] <= '9') pos += 1;
    } else {
      fail('INVALID_JSON', 'Invalid number');
    }
    let isFloat = false;
    if (pos < len && text[pos] === '.') {
      isFloat = true;
      pos += 1;
      if (pos >= len || text[pos] < '0' || text[pos] > '9') fail('INVALID_JSON', 'Invalid fraction');
      while (pos < len && text[pos] >= '0' && text[pos] <= '9') pos += 1;
    }
    if (pos < len && (text[pos] === 'e' || text[pos] === 'E')) {
      isFloat = true;
      pos += 1;
      if (pos < len && (text[pos] === '+' || text[pos] === '-')) pos += 1;
      if (pos >= len || text[pos] < '0' || text[pos] > '9') fail('INVALID_JSON', 'Invalid exponent');
      while (pos < len && text[pos] >= '0' && text[pos] <= '9') pos += 1;
    }
    const token = text.slice(start, pos);
    const num = Number(token);
    if (!Number.isFinite(num)) {
      fail('LOSSY_INPUT', `Non-finite JSON number: ${token}`);
    }
    if (!isFloat && !Number.isSafeInteger(num)) {
      fail('LOSSY_INPUT', `Unsafe integer exceeds IEEE-754 safe precision: ${token}`);
    }
    if (num === 0 && /[1-9]/.test(token)) {
      fail('LOSSY_INPUT', `Number underflows to zero: ${token}`);
    }
    return num;
  }

  function readValue() {
    skipWs();
    if (pos >= len) fail('INVALID_JSON', 'Unexpected end of JSON');
    const ch = text[pos];
    if (ch === '{') {
      pos += 1;
      skipWs();
      const obj = {};
      const seen = new Set();
      if (pos < len && text[pos] === '}') {
        pos += 1;
        return obj;
      }
      while (true) {
        skipWs();
        const key = readString();
        if (DANGEROUS_KEYS.has(key)) {
          throw new ModelsRoutingError('DANGEROUS_KEY', `Forbidden dangerous JSON key "${key}".`);
        }
        if (seen.has(key)) {
          throw new ModelsRoutingError('LOSSY_INPUT', `Duplicate JSON key "${key}" has ambiguous losslessness.`);
        }
        seen.add(key);
        skipWs();
        if (text[pos] !== ':') fail('INVALID_JSON', 'Expected ":" after object key');
        pos += 1;
        const val = readValue();
        Object.defineProperty(obj, key, {
          value: val,
          enumerable: true,
          writable: true,
          configurable: true,
        });
        skipWs();
        if (text[pos] === '}') {
          pos += 1;
          return obj;
        }
        if (text[pos] !== ',') fail('INVALID_JSON', 'Expected "," or "}" in object');
        pos += 1;
      }
    }
    if (ch === '[') {
      pos += 1;
      skipWs();
      const arr = [];
      if (pos < len && text[pos] === ']') {
        pos += 1;
        return arr;
      }
      while (true) {
        arr.push(readValue());
        skipWs();
        if (text[pos] === ']') {
          pos += 1;
          return arr;
        }
        if (text[pos] !== ',') fail('INVALID_JSON', 'Expected "," or "]" in array');
        pos += 1;
      }
    }
    if (ch === '"') return readString();
    if (ch === 't' && text.slice(pos, pos + 4) === 'true') { pos += 4; return true; }
    if (ch === 'f' && text.slice(pos, pos + 5) === 'false') { pos += 5; return false; }
    if (ch === 'n' && text.slice(pos, pos + 4) === 'null') { pos += 4; return null; }
    if (ch === '-' || (ch >= '0' && ch <= '9')) return readNumber();
    fail('INVALID_JSON', `Unexpected token "${ch}"`);
  }

  const parsed = readValue();
  skipWs();
  if (pos !== len) fail('INVALID_JSON', 'Trailing content after JSON value');
  return parsed;
}

function isPlainObject(v) {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isNonEmptyString(v) {
  return typeof v === 'string' && v.trim() !== '';
}

function assertStrictAliasList(value, field, { rejectDuplicates = false, rejectUntrimmed = false } = {}) {
  if (!Array.isArray(value) || value.length === 0) {
    throw new ModelsRoutingError('INVALID_SCHEMA', `${field} must be a non-empty array of strings.`);
  }
  const seen = new Set();
  const out = [];
  for (let i = 0; i < value.length; i += 1) {
    const item = value[i];
    if (!isNonEmptyString(item)) {
      throw new ModelsRoutingError('INVALID_ALIAS', `${field}[${i}] must be a non-empty string.`);
    }
    if (rejectUntrimmed && item !== item.trim()) {
      throw new ModelsRoutingError('INVALID_ALIAS', `${field}[${i}] must not have leading or trailing whitespace.`);
    }
    const trimmed = item.trim();
    if (DANGEROUS_KEYS.has(trimmed)) {
      throw new ModelsRoutingError('DANGEROUS_KEY', `${field}[${i}] uses forbidden dangerous identifier "${trimmed}".`);
    }
    if (rejectDuplicates && seen.has(trimmed)) {
      throw new ModelsRoutingError('DUPLICATE_ALIAS', `${field}[${i}] duplicates alias "${trimmed}".`);
    }
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

export function isReadOnlyRoleOrProfileName(name) {
  return typeof name === 'string' && /^(?:auditor|reviewer)(?:[-_]|$)/i.test(name);
}

/**
 * Compute all profile IDs constrained to readOnly===true executors:
 * any profile named auditor* / reviewer*, plus any profile targeted by roles named auditor* / reviewer*.
 * @param {Record<string, unknown>} profiles
 * @param {Record<string, string> | undefined} roles
 * @returns {Set<string>}
 */
export function getReadOnlyConstrainedProfiles(profiles, roles) {
  const constrained = new Set();
  for (const profileId of Object.keys(profiles)) {
    if (isReadOnlyRoleOrProfileName(profileId)) constrained.add(profileId);
  }
  if (roles) {
    for (const [roleName, targetProfile] of Object.entries(roles)) {
      if (isReadOnlyRoleOrProfileName(roleName)) constrained.add(targetProfile);
    }
  }
  return constrained;
}

/**
 * Validate a models.json payload strictly against PF parseModelsConfig rules,
 * lossless JSON constraints, and auditor/reviewer read-only executor guarantees.
 * @param {string} text
 */
export function parseModelsConfigStrict(text) {
  const raw = parseStrictJsonLossless(text);
  if (!isPlainObject(raw)) {
    throw new ModelsRoutingError('INVALID_SCHEMA', 'Configuration top level must be an object.');
  }
  if (raw.schemaVersion !== 1) {
    throw new ModelsRoutingError('INVALID_SCHEMA', 'schemaVersion must be 1.');
  }
  if (!isPlainObject(raw.executors) || Object.keys(raw.executors).length === 0) {
    throw new ModelsRoutingError('INVALID_SCHEMA', 'executors must be a non-empty object.');
  }
  if (!isPlainObject(raw.models) || Object.keys(raw.models).length === 0) {
    throw new ModelsRoutingError('INVALID_SCHEMA', 'models must be a non-empty object.');
  }
  if (!isPlainObject(raw.profiles) || Object.keys(raw.profiles).length === 0) {
    throw new ModelsRoutingError('INVALID_SCHEMA', 'profiles must be a non-empty object.');
  }

  const executors = {};
  for (const [id, entry] of Object.entries(raw.executors)) {
    if (!isNonEmptyString(id)) {
      throw new ModelsRoutingError('INVALID_SCHEMA', 'executor id must be a non-empty string.');
    }
    if (!isPlainObject(entry)) {
      throw new ModelsRoutingError('INVALID_SCHEMA', `executors.${id} must be an object.`);
    }
    const command = assertStrictAliasList(entry.command, `executors.${id}.command`);
    if (entry.promptVia !== undefined && entry.promptVia !== 'stdin' && entry.promptVia !== 'arg') {
      throw new ModelsRoutingError('INVALID_SCHEMA', `executors.${id}.promptVia must be stdin or arg.`);
    }
    if (entry.receiptVia !== undefined && entry.receiptVia !== 'stdout') {
      throw new ModelsRoutingError('INVALID_SCHEMA', `executors.${id}.receiptVia must be stdout.`);
    }
    if (entry.receiptVia === 'stdout' && command.some((part) => part.includes('{receipt}'))) {
      throw new ModelsRoutingError('INVALID_SCHEMA', `executors.${id} cannot combine receiptVia=stdout with {receipt}.`);
    }
    if (entry.timeoutMs !== undefined && (typeof entry.timeoutMs !== 'number' || !Number.isFinite(entry.timeoutMs) || entry.timeoutMs <= 0)) {
      throw new ModelsRoutingError('INVALID_SCHEMA', `executors.${id}.timeoutMs must be a positive number.`);
    }
    if (entry.agent !== undefined && !isNonEmptyString(entry.agent)) {
      throw new ModelsRoutingError('INVALID_SCHEMA', `executors.${id}.agent must be a non-empty string.`);
    }
    if (entry.readOnly !== undefined && typeof entry.readOnly !== 'boolean') {
      throw new ModelsRoutingError('INVALID_SCHEMA', `executors.${id}.readOnly must be a boolean.`);
    }
    executors[id] = {
      command,
      readOnly: entry.readOnly === true,
      ...(entry.agent !== undefined ? { agent: entry.agent.trim() } : {}),
      ...(entry.promptVia !== undefined ? { promptVia: entry.promptVia } : {}),
      ...(entry.receiptVia !== undefined ? { receiptVia: entry.receiptVia } : {}),
      ...(entry.timeoutMs !== undefined ? { timeoutMs: entry.timeoutMs } : {}),
    };
  }

  const models = {};
  for (const [id, entry] of Object.entries(raw.models)) {
    if (!isNonEmptyString(id)) {
      throw new ModelsRoutingError('INVALID_SCHEMA', 'model id must be a non-empty string.');
    }
    if (!isPlainObject(entry)) {
      throw new ModelsRoutingError('INVALID_SCHEMA', `models.${id} must be an object.`);
    }
    if (!isNonEmptyString(entry.executor)) {
      throw new ModelsRoutingError('INVALID_SCHEMA', `models.${id}.executor must be a non-empty string.`);
    }
    if (!Object.hasOwn(executors, entry.executor)) {
      throw new ModelsRoutingError('UNKNOWN_EXECUTOR', `models.${id}.executor references undeclared executor "${entry.executor}".`);
    }
    if (!isNonEmptyString(entry.model)) {
      throw new ModelsRoutingError('INVALID_SCHEMA', `models.${id}.model must be a non-empty string.`);
    }
    if (entry.tier !== undefined && !VALID_TIERS.has(entry.tier)) {
      throw new ModelsRoutingError('INVALID_SCHEMA', `models.${id}.tier must be high, standard, or fast.`);
    }
    models[id] = {
      executor: entry.executor,
      model: entry.model.trim(),
      readOnly: executors[entry.executor].readOnly === true,
      ...(isNonEmptyString(entry.effort) ? { effort: entry.effort.trim() } : {}),
      ...(entry.tier !== undefined ? { tier: entry.tier } : {}),
      ...(isNonEmptyString(entry.note) ? { note: entry.note.trim() } : {}),
    };
  }

  const profiles = {};
  for (const [id, entry] of Object.entries(raw.profiles)) {
    if (!isNonEmptyString(id)) {
      throw new ModelsRoutingError('INVALID_SCHEMA', 'profile id must be a non-empty string.');
    }
    if (!isPlainObject(entry)) {
      throw new ModelsRoutingError('INVALID_SCHEMA', `profiles.${id} must be an object.`);
    }
    const prefer = assertStrictAliasList(entry.prefer, `profiles.${id}.prefer`, {
      rejectDuplicates: true,
      rejectUntrimmed: true,
    });
    for (const modelId of prefer) {
      if (!Object.hasOwn(models, modelId)) {
        throw new ModelsRoutingError('UNKNOWN_MODEL', `profiles.${id}.prefer references undeclared model "${modelId}".`);
      }
    }
    if (entry.adaptive !== undefined && typeof entry.adaptive !== 'boolean') {
      throw new ModelsRoutingError('INVALID_SCHEMA', `profiles.${id}.adaptive must be a boolean.`);
    }
    if (entry.strategy !== undefined && entry.strategy !== 'weighted') {
      throw new ModelsRoutingError('INVALID_MODE', `profiles.${id}.strategy must be "weighted".`);
    }
    if (entry.strategy === 'weighted' && entry.adaptive !== true) {
      throw new ModelsRoutingError('INVALID_MODE', `profiles.${id}.strategy requires adaptive: true.`);
    }
    profiles[id] = {
      prefer,
      adaptive: entry.adaptive === true,
      ...(entry.strategy !== undefined ? { strategy: entry.strategy } : {}),
      mode: entry.strategy === 'weighted' ? 'weighted' : entry.adaptive === true ? 'adaptive' : 'fixed',
      ...(isNonEmptyString(entry.note) ? { note: entry.note.trim() } : {}),
    };
  }

  if (raw.retry !== undefined) {
    if (!isPlainObject(raw.retry)) {
      throw new ModelsRoutingError('INVALID_SCHEMA', 'retry must be an object.');
    }
    if (raw.retry.maxAttempts !== undefined && (!Number.isInteger(raw.retry.maxAttempts) || raw.retry.maxAttempts < 1)) {
      throw new ModelsRoutingError('INVALID_SCHEMA', 'retry.maxAttempts must be an integer >= 1.');
    }
    if (raw.retry.quotaPatterns !== undefined) {
      assertStrictAliasList(raw.retry.quotaPatterns, 'retry.quotaPatterns');
    }
    if (raw.retry.authPatterns !== undefined) {
      assertStrictAliasList(raw.retry.authPatterns, 'retry.authPatterns');
    }
  }

  let roles;
  if (raw.roles !== undefined) {
    if (!isPlainObject(raw.roles) || Object.keys(raw.roles).length === 0) {
      throw new ModelsRoutingError('INVALID_SCHEMA', 'roles must be a non-empty object.');
    }
    roles = {};
    for (const [role, targetProfile] of Object.entries(raw.roles)) {
      if (!isNonEmptyString(role)) {
        throw new ModelsRoutingError('INVALID_SCHEMA', 'roles keys must be non-empty strings.');
      }
      if (!isNonEmptyString(targetProfile)) {
        throw new ModelsRoutingError('INVALID_SCHEMA', `roles.${role} must be a non-empty profile name.`);
      }
      if (!Object.hasOwn(profiles, targetProfile)) {
        throw new ModelsRoutingError('UNKNOWN_PROFILE', `roles.${role} references undeclared profile "${targetProfile}".`);
      }
      roles[role] = targetProfile;
    }
  }

  const readOnlyProfiles = getReadOnlyConstrainedProfiles(profiles, roles);
  for (const profileId of readOnlyProfiles) {
    const profile = profiles[profileId];
    for (const modelId of profile.prefer) {
      if (models[modelId]?.readOnly !== true) {
        throw new ModelsRoutingError(
          'READ_ONLY_EXECUTOR_REQUIRED',
          `Profile "${profileId}" requires readOnly===true executors across its full prefer chain, but "${modelId}" uses non-read-only executor "${models[modelId]?.executor}".`,
        );
      }
    }
  }

  return {
    schemaVersion: 1,
    executors,
    models,
    profiles,
    roles: roles ?? {},
    readOnlyProfiles,
    raw,
  };
}

function detectIndentAndEol(text) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const trailingNewline = text.endsWith('\n') ? eol : '';
  const match = /\n([ \t]+)"/.exec(text);
  const indent = match ? match[1] : '  ';
  return { indent, eol, trailingNewline };
}

function rebuildProfileObject(origProfile, prefer, mode) {
  const next = {};
  let insertedAdaptive = false;
  let insertedStrategy = false;

  for (const [key, val] of Object.entries(origProfile)) {
    if (key === 'prefer') {
      next.prefer = [...prefer];
      continue;
    }
    if (key === 'adaptive') {
      if (mode === 'adaptive' || mode === 'weighted') {
        next.adaptive = true;
        insertedAdaptive = true;
      }
      continue;
    }
    if (key === 'strategy') {
      if (mode === 'weighted') {
        next.strategy = 'weighted';
        insertedStrategy = true;
      }
      continue;
    }
    Object.defineProperty(next, key, {
      value: val,
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }

  if ((mode === 'adaptive' || mode === 'weighted') && !insertedAdaptive) {
    next.adaptive = true;
  }
  if (mode === 'weighted' && !insertedStrategy) {
    next.strategy = 'weighted';
  }
  return next;
}

function assertOnlyTargetRouteMutated(origRaw, nextRaw, targetProfileId) {
  if (typeof origRaw !== 'object' || origRaw === null || typeof nextRaw !== 'object' || nextRaw === null) {
    throw new ModelsRoutingError('INTERNAL_DIFF_ERROR', 'Expected object roots.');
  }
  const origKeys = Object.keys(origRaw);
  const nextKeys = Object.keys(nextRaw);
  if (origKeys.length !== nextKeys.length || origKeys.some((k, i) => k !== nextKeys[i])) {
    throw new ModelsRoutingError('INVARIANT_VIOLATION', 'Top-level key order changed unexpectedly.');
  }
  for (const k of origKeys) {
    if (k !== 'profiles') {
      if (JSON.stringify(origRaw[k]) !== JSON.stringify(nextRaw[k])) {
        throw new ModelsRoutingError('INVARIANT_VIOLATION', `Top-level section "${k}" mutated unexpectedly.`);
      }
    }
  }
  const origProfKeys = Object.keys(origRaw.profiles);
  const nextProfKeys = Object.keys(nextRaw.profiles);
  if (origProfKeys.length !== nextProfKeys.length || origProfKeys.some((k, i) => k !== nextProfKeys[i])) {
    throw new ModelsRoutingError('INVARIANT_VIOLATION', 'Profiles key order changed unexpectedly.');
  }
  for (const pKey of origProfKeys) {
    if (pKey !== targetProfileId) {
      if (JSON.stringify(origRaw.profiles[pKey]) !== JSON.stringify(nextRaw.profiles[pKey])) {
        throw new ModelsRoutingError('INVARIANT_VIOLATION', `Unrelated profile "${pKey}" mutated unexpectedly.`);
      }
    } else {
      const origP = origRaw.profiles[pKey];
      const nextP = nextRaw.profiles[pKey];
      for (const field of Object.keys(origP)) {
        if (field !== 'prefer' && field !== 'adaptive' && field !== 'strategy') {
          if (JSON.stringify(origP[field]) !== JSON.stringify(nextP[field])) {
            throw new ModelsRoutingError('INVARIANT_VIOLATION', `Extension field "${field}" on target profile mutated.`);
          }
        }
      }
      for (const field of Object.keys(nextP)) {
        if (field !== 'prefer' && field !== 'adaptive' && field !== 'strategy' && !Object.hasOwn(origP, field)) {
          throw new ModelsRoutingError('INVARIANT_VIOLATION', `Unexpected field "${field}" added to target profile.`);
        }
      }
    }
  }
}

export function sha256Hex(textOrBytes) {
  return crypto.createHash('sha256').update(textOrBytes).digest('hex');
}

/**
 * Pure preview & validation of a proposed routing update.
 * Mutates only target profile's `prefer`, `adaptive`, `strategy`.
 * @param {string} rawText
 * @param {{ target: string, prefer: string[], mode: 'fixed'|'adaptive'|'weighted' }} request
 */
export function previewRouteChange(rawText, request) {
  try {
    const parsed = parseModelsConfigStrict(rawText);
    if (!isPlainObject(request)) {
      return { ok: false, code: 'INVALID_REQUEST', message: 'Preview request must be an object.' };
    }
    const { target, prefer, mode } = request;
    if (!isNonEmptyString(target) || target !== target.trim()) {
      return { ok: false, code: 'INVALID_TARGET', message: 'Target profile or role must be a non-empty string.' };
    }
    if (DANGEROUS_KEYS.has(target)) {
      return { ok: false, code: 'DANGEROUS_KEY', message: `Target "${target}" is forbidden.` };
    }
    if (!VALID_MODES.has(mode)) {
      return { ok: false, code: 'INVALID_MODE', message: `Mode must be one of fixed, adaptive, weighted.` };
    }

    let profileId;
    if (Object.hasOwn(parsed.roles, target)) {
      profileId = parsed.roles[target];
    } else if (Object.hasOwn(parsed.profiles, target)) {
      profileId = target;
    } else {
      return { ok: false, code: 'UNKNOWN_TARGET', message: `Unknown profile or role "${target}".` };
    }

    const cleanPrefer = assertStrictAliasList(prefer, 'prefer', {
      rejectDuplicates: true,
      rejectUntrimmed: true,
    });
    for (const modelId of cleanPrefer) {
      if (!Object.hasOwn(parsed.models, modelId)) {
        return { ok: false, code: 'UNKNOWN_MODEL', message: `Model alias "${modelId}" is not declared in models.` };
      }
    }

    const readOnlyRequired = parsed.readOnlyProfiles.has(profileId);
    if (readOnlyRequired) {
      for (const modelId of cleanPrefer) {
        if (parsed.models[modelId].readOnly !== true) {
          return {
            ok: false,
            code: 'READ_ONLY_EXECUTOR_REQUIRED',
            message: `Profile "${profileId}" requires readOnly===true executors across the full prefer chain; "${modelId}" uses non-read-only executor "${parsed.models[modelId].executor}".`,
          };
        }
      }
    }

    const beforeProfile = parsed.profiles[profileId];
    const nextProfiles = {};
    for (const [k, v] of Object.entries(parsed.raw.profiles)) {
      nextProfiles[k] = k === profileId ? rebuildProfileObject(v, cleanPrefer, mode) : v;
    }
    const nextRaw = {};
    for (const [k, v] of Object.entries(parsed.raw)) {
      Object.defineProperty(nextRaw, k, {
        value: k === 'profiles' ? nextProfiles : v,
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }

    assertOnlyTargetRouteMutated(parsed.raw, nextRaw, profileId);

    const { indent, eol, trailingNewline } = detectIndentAndEol(rawText);
    let nextText = JSON.stringify(nextRaw, null, indent);
    if (eol === '\r\n') nextText = nextText.replace(/\n/g, '\r\n');
    nextText += trailingNewline;

    // Re-validate serialized candidate JSON.
    parseModelsConfigStrict(nextText);

    const beforePrefer = [...beforeProfile.prefer];
    const beforeMode = beforeProfile.mode;
    const beforeSet = new Set(beforePrefer);
    const afterSet = new Set(cleanPrefer);
    const added = cleanPrefer.filter((m) => !beforeSet.has(m));
    const removed = beforePrefer.filter((m) => !afterSet.has(m));
    const reordered =
      beforeMode === mode &&
      added.length === 0 &&
      removed.length === 0 &&
      cleanPrefer.some((m, i) => beforePrefer[i] !== m);
    const isNoOp =
      beforeMode === mode &&
      beforePrefer.length === cleanPrefer.length &&
      cleanPrefer.every((m, i) => beforePrefer[i] === m);

    const affectedRoles = Object.entries(parsed.roles)
      .filter(([, mappedProfile]) => mappedProfile === profileId)
      .map(([roleName]) => roleName);

    return {
      ok: true,
      target,
      profileId,
      beforeHash: sha256Hex(rawText),
      afterHash: sha256Hex(nextText),
      nextText,
      diff: {
        profileId,
        beforePrefer,
        afterPrefer: cleanPrefer,
        beforeMode,
        afterMode: mode,
        added,
        removed,
        reordered,
        isNoOp,
        readOnlyRequired,
        affectedRoles,
      },
    };
  } catch (err) {
    if (err instanceof ModelsRoutingError) {
      return { ok: false, code: err.code, message: err.message };
    }
    return { ok: false, code: 'INTERNAL_VALIDATION_ERROR', message: 'Route validation failed.' };
  }
}
