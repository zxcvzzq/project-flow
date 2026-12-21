import crypto from 'node:crypto';

export const VALID_MODES = new Set(['fixed', 'adaptive', 'weighted']);
export const VALID_TIERS = new Set(['high', 'standard', 'fast']);
export const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Branch (B): decide whether a finite non-zero JS number is mathematically
 * equal to the exact real value of its decimal JSON token. A canonical token
 * dSig * 10^dExp is compared against sig * 2^binExp with BigInt rational
 * arithmetic, so there is no tolerance and no per-value special case.
 *
 * Every finite binary64 has sig < 2^53 and -1074 <= binExp <= 971. For a
 * canonical (trailing-zero-free) decimal dSig * 10^dExp to equal such a value
 * it must hold that -1074 <= dExp <= 308: a smaller dExp drops below the least
 * subnormal and a larger one exceeds the greatest finite number, so neither
 * can be a finite binary64 real value. Then dSig <= 2^1024 * 10^1074 < 10^1383.
 * These bounds keep every intermediate power bounded (at most 10^1074 / 2^1074)
 * while never excluding a genuine exact binary64 decimal expansion, including
 * the long exact decimals of normal and subnormal values.
 * @param {number} num
 * @param {{ zero: boolean, neg: boolean, sigDigits: string, exp10: number }} rawParts
 */
function isExactBinary64(num, rawParts) {
  if (rawParts.zero) return num === 0;
  const dv = new DataView(new ArrayBuffer(8));
  dv.setFloat64(0, num, false);
  const bits = dv.getBigUint64(0, false);
  const expBits = Number((bits >> 52n) & 0x7ffn);
  if (expBits === 0x7ff) return false;
  const mant = bits & ((1n << 52n) - 1n);
  const sig = expBits === 0 ? mant : ((1n << 52n) | mant);
  if (sig === 0n) return false;
  const binExp = expBits === 0 ? -1074 : expBits - 1075;
  const dExp = rawParts.exp10 - (rawParts.sigDigits.length - 1);
  if (dExp < -1074 || dExp > 308) return false;
  if (rawParts.sigDigits.length > 1383) return false;
  const dSig = BigInt(rawParts.sigDigits);
  const lhs = dSig * (dExp >= 0 ? 10n ** BigInt(dExp) : 1n) * (binExp < 0 ? 2n ** BigInt(-binExp) : 1n);
  const rhs = sig * (binExp >= 0 ? 2n ** BigInt(binExp) : 1n) * (dExp < 0 ? 10n ** BigInt(-dExp) : 1n);
  return lhs === rhs;
}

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
 * Normalize a JSON number token into canonical decimal digits + base-10 exponent
 * so precision loss during IEEE-754 float64 parsing can be detected reliably.
 * @param {string} numStr
 */
function canonicalDecimalParts(numStr) {
  const m = /^(-)?([0-9]+)(?:\.([0-9]+))?(?:[eE]([+-]?[0-9]+))?$/.exec(numStr);
  if (!m) return null;
  const neg = Boolean(m[1]);
  const intPart = m[2];
  const fracPart = m[3] ?? '';
  const allDigits = intPart + fracPart;
  const firstNonZero = allDigits.search(/[1-9]/);
  if (firstNonZero === -1) {
    return { zero: true, neg, sigDigits: '0', exp10: 0 };
  }
  const exp = m[4] ? Number.parseInt(m[4], 10) : 0;
  // Strip trailing zeros by a single backward index scan. The previous
  // /0+$/ replacement backtracked quadratically on a long zero run followed
  // by a nonzero digit; this is linear in the token length and identical in
  // result (firstNonZero always points at a nonzero digit).
  let sigEnd = allDigits.length;
  while (sigEnd > firstNonZero && allDigits[sigEnd - 1] === '0') sigEnd -= 1;
  const sigDigits = allDigits.slice(firstNonZero, sigEnd);
  const exp10 = exp + (intPart.length - firstNonZero - 1);
  return { zero: false, neg, sigDigits, exp10 };
}

/**
 * Scan raw JSON strictly with CST byte/char spans to guarantee lossless round-trip
 * and reject duplicate keys, dangerous keys, unpaired UTF-16 surrogates, and
 * precision-losing/non-finite numbers.
 * @param {string} text
 */
function parseStrictJsonWithCst(text) {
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

  function readStringToken() {
    if (text.charCodeAt(pos) !== 0x22) fail('INVALID_JSON', 'Expected string');
    const start = pos;
    pos += 1;
    let out = '';
    while (pos < len) {
      const code = text.charCodeAt(pos);
      if (code === 0x22) {
        pos += 1;
        return { type: 'string', start, end: pos, value: out };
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

  function readNumberNode() {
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
    if (pos < len && text[pos] === '.') {
      pos += 1;
      if (pos >= len || text[pos] < '0' || text[pos] > '9') fail('INVALID_JSON', 'Invalid fraction');
      while (pos < len && text[pos] >= '0' && text[pos] <= '9') pos += 1;
    }
    if (pos < len && (text[pos] === 'e' || text[pos] === 'E')) {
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
    const rawParts = canonicalDecimalParts(token);
    if (!rawParts) {
      fail('INVALID_JSON', `Invalid number token: ${token}`);
    }
    if (!rawParts.zero) {
      if (num === 0) {
        fail('LOSSY_INPUT', `Number underflows to zero: ${token}`);
      }
      // (A) normalized shortest-roundtrip form: the token's exact decimal value
      // equals the exact decimal value of String(num) (no float rounding here).
      const jsParts = canonicalDecimalParts(String(num));
      const canonicalRoundTrip = Boolean(jsParts) &&
        jsParts.neg === rawParts.neg &&
        jsParts.sigDigits === rawParts.sigDigits &&
        jsParts.exp10 === rawParts.exp10;
      // (B) the token equals the exact binary64 real value of num.
      if (!canonicalRoundTrip && !isExactBinary64(num, rawParts)) {
        fail('LOSSY_INPUT', `JSON number is neither a canonical IEEE-754 round-trip nor an exact binary64 value: ${token}`);
      }
    }
    return { type: 'number', start, end: pos, value: num };
  }

  function readNode() {
    skipWs();
    if (pos >= len) fail('INVALID_JSON', 'Unexpected end of JSON');
    const ch = text[pos];
    if (ch === '{') {
      const start = pos;
      pos += 1;
      skipWs();
      const obj = {};
      const entries = [];
      const seen = new Set();
      if (pos < len && text[pos] === '}') {
        pos += 1;
        return { type: 'object', start, end: pos, value: obj, entries };
      }
      while (true) {
        skipWs();
        const keyNode = readStringToken();
        const key = keyNode.value;
        if (DANGEROUS_KEYS.has(key)) {
          throw new ModelsRoutingError('DANGEROUS_KEY', `Forbidden dangerous JSON key "${key}".`);
        }
        if (seen.has(key)) {
          throw new ModelsRoutingError('LOSSY_INPUT', `Duplicate JSON key "${key}" has ambiguous losslessness.`);
        }
        seen.add(key);
        skipWs();
        if (text[pos] !== ':') fail('INVALID_JSON', 'Expected ":" after object key');
        const colonPos = pos;
        pos += 1;
        const valNode = readNode();
        Object.defineProperty(obj, key, {
          value: valNode.value,
          enumerable: true,
          writable: true,
          configurable: true,
        });
        entries.push({
          key,
          keyStart: keyNode.start,
          keyEnd: keyNode.end,
          colonPos,
          valueNode: valNode,
        });
        skipWs();
        if (text[pos] === '}') {
          pos += 1;
          return { type: 'object', start, end: pos, value: obj, entries };
        }
        if (text[pos] !== ',') fail('INVALID_JSON', 'Expected "," or "}" in object');
        pos += 1;
      }
    }
    if (ch === '[') {
      const start = pos;
      pos += 1;
      skipWs();
      const arr = [];
      const items = [];
      if (pos < len && text[pos] === ']') {
        pos += 1;
        return { type: 'array', start, end: pos, value: arr, items };
      }
      while (true) {
        const itemNode = readNode();
        arr.push(itemNode.value);
        items.push(itemNode);
        skipWs();
        if (text[pos] === ']') {
          pos += 1;
          return { type: 'array', start, end: pos, value: arr, items };
        }
        if (text[pos] !== ',') fail('INVALID_JSON', 'Expected "," or "]" in array');
        pos += 1;
      }
    }
    if (ch === '"') return readStringToken();
    if (ch === 't' && text.slice(pos, pos + 4) === 'true') {
      const start = pos;
      pos += 4;
      return { type: 'boolean', start, end: pos, value: true };
    }
    if (ch === 'f' && text.slice(pos, pos + 5) === 'false') {
      const start = pos;
      pos += 5;
      return { type: 'boolean', start, end: pos, value: false };
    }
    if (ch === 'n' && text.slice(pos, pos + 4) === 'null') {
      const start = pos;
      pos += 4;
      return { type: 'null', start, end: pos, value: null };
    }
    if (ch === '-' || (ch >= '0' && ch <= '9')) return readNumberNode();
    fail('INVALID_JSON', `Unexpected token "${ch}"`);
  }

  const root = readNode();
  skipWs();
  if (pos !== len) fail('INVALID_JSON', 'Trailing content after JSON value');
  return root;
}

/**
 * Scan raw JSON strictly to guarantee lossless round-trip and reject duplicate keys,
 * dangerous keys, unpaired UTF-16 surrogates, and precision-losing/non-finite numbers.
 * @param {string} text
 * @returns {unknown}
 */
export function parseStrictJsonLossless(text) {
  return parseStrictJsonWithCst(text).value;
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

/**
 * All profile or role names matching `auditor*` or `reviewer*` (case-insensitive)
 * are constrained to readOnly===true executors across the entire prefer chain.
 * @param {string} name
 */
export function isReadOnlyRoleOrProfileName(name) {
  return typeof name === 'string' && /^(?:auditor|reviewer)/i.test(name);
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

function parseModelsConfigFromRoot(root) {
  const raw = root.value;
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

/**
 * Validate a models.json payload strictly against PF parseModelsConfig rules,
 * lossless JSON constraints, and auditor/reviewer read-only executor guarantees.
 * @param {string} text
 */
export function parseModelsConfigStrict(text) {
  const root = parseStrictJsonWithCst(text);
  return parseModelsConfigFromRoot(root);
}

function findObjectEntry(objNode, key) {
  return objNode.entries.find((e) => e.key === key);
}

function lineIndentBefore(text, pos) {
  const lineStart = Math.max(text.lastIndexOf('\n', pos - 1), text.lastIndexOf('\r', pos - 1)) + 1;
  const slice = text.slice(lineStart, pos);
  const m = /^[ \t]*/.exec(slice);
  return m ? m[0] : '';
}

function isAtLineStart(text, pos) {
  const lineStart = Math.max(text.lastIndexOf('\n', pos - 1), text.lastIndexOf('\r', pos - 1)) + 1;
  return /^[ \t]*$/.test(text.slice(lineStart, pos));
}

function findFirstNewlineIdx(str) {
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    if (ch === '\r' || ch === '\n') return i;
  }
  return -1;
}

function detectLineEolNear(text, pos, boundsStart, boundsEnd) {
  for (let i = pos; i < boundsEnd; i += 1) {
    if (text[i] === '\r' && text[i + 1] === '\n') return '\r\n';
    if (text[i] === '\n') return '\n';
  }
  for (let i = pos - 1; i >= boundsStart; i -= 1) {
    if (text[i] === '\n') {
      return i > boundsStart && text[i - 1] === '\r' ? '\r\n' : '\n';
    }
  }
  return '\n';
}

function formatPreferArray(rawText, preferValueNode, cleanPrefer) {
  const origSlice = rawText.slice(preferValueNode.start, preferValueNode.end);
  if (!origSlice.includes('\n') && !origSlice.includes('\r')) {
    const items = preferValueNode.items ?? [];
    const openPad = items.length > 0 ? rawText.slice(preferValueNode.start + 1, items[0].start) : '';
    const closePad = items.length > 0 ? rawText.slice(items[items.length - 1].end, preferValueNode.end - 1) : '';
    const commaSep = items.length > 1
      ? rawText.slice(items[0].end, items[1].start)
      : (/,\s+/.test(origSlice) ? ', ' : ',');
    return `[${openPad}${cleanPrefer.map((s) => JSON.stringify(s)).join(commaSep)}${closePad}]`;
  }
  const eol = origSlice.includes('\r\n') ? '\r\n' : '\n';
  const firstItem = preferValueNode.items?.[0];
  const propIndent = lineIndentBefore(rawText, preferValueNode.start);
  const itemIndent = firstItem ? lineIndentBefore(rawText, firstItem.start) : `${propIndent}  `;
  const closeIndent = lineIndentBefore(rawText, preferValueNode.end - 1);
  return `[${eol}${itemIndent}${cleanPrefer.map((s) => JSON.stringify(s)).join(`,${eol}${itemIndent}`)}${eol}${closeIndent}]`;
}

function applyTextEdits(rawText, edits) {
  const sorted = [...edits].sort((a, b) => (a.start - b.start) || (a.end - b.end));
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i - 1].end > sorted[i].start) {
      throw new ModelsRoutingError('INVARIANT_VIOLATION', 'Overlapping CST patch edits detected.');
    }
  }
  let out = '';
  let cursor = 0;
  for (const edit of sorted) {
    out += rawText.slice(cursor, edit.start);
    out += edit.replacement;
    cursor = edit.end;
  }
  out += rawText.slice(cursor);
  return out;
}

function patchTargetProfileText(rawText, profileNode, cleanPrefer, mode) {
  const entries = profileNode.entries;
  const n = entries.length;
  const preferEntry = findObjectEntry(profileNode, 'prefer');
  const adaptiveEntry = findObjectEntry(profileNode, 'adaptive');
  const strategyEntry = findObjectEntry(profileNode, 'strategy');
  if (!preferEntry) {
    throw new ModelsRoutingError('INTERNAL_DIFF_ERROR', 'Missing prefer entry in target profile.');
  }

  const shouldRemove = (key) => (
    (key === 'adaptive' && mode === 'fixed') ||
    (key === 'strategy' && (mode === 'fixed' || mode === 'adaptive'))
  );

  /** @type {Array<{ start: number, end: number, replacement: string }>} */
  const edits = [];

  // 1. Update `prefer` value span in-place.
  const newPreferText = formatPreferArray(rawText, preferEntry.valueNode, cleanPrefer);
  if (newPreferText !== rawText.slice(preferEntry.valueNode.start, preferEntry.valueNode.end)) {
    edits.push({
      start: preferEntry.valueNode.start,
      end: preferEntry.valueNode.end,
      replacement: newPreferText,
    });
  }

  // 2. Update kept `adaptive` / `strategy` values in-place if needed.
  if (adaptiveEntry && !shouldRemove('adaptive')) {
    if (rawText.slice(adaptiveEntry.valueNode.start, adaptiveEntry.valueNode.end) !== 'true') {
      edits.push({
        start: adaptiveEntry.valueNode.start,
        end: adaptiveEntry.valueNode.end,
        replacement: 'true',
      });
    }
  }
  if (strategyEntry && !shouldRemove('strategy')) {
    if (rawText.slice(strategyEntry.valueNode.start, strategyEntry.valueNode.end) !== '"weighted"') {
      edits.push({
        start: strategyEntry.valueNode.start,
        end: strategyEntry.valueNode.end,
        replacement: '"weighted"',
      });
    }
  }

  // 3. Remove contiguous runs of deprecated target keys (`adaptive` / `strategy`) without disturbing non-target gaps.
  let idx = 0;
  while (idx < n) {
    if (!shouldRemove(entries[idx].key)) {
      idx += 1;
      continue;
    }
    const rStart = idx;
    while (idx + 1 < n && shouldRemove(entries[idx + 1].key)) {
      idx += 1;
    }
    const rEnd = idx;
    idx += 1;

    if (rStart === 0) {
      // Removing leading entries [0 .. rEnd]; rEnd + 1 < n is guaranteed because `prefer` is never removed.
      const openGap = rawText.slice(profileNode.start + 1, entries[0].keyStart);
      const afterGap = rawText.slice(entries[rEnd].valueNode.end, entries[rEnd + 1].keyStart);
      const afterNl = findFirstNewlineIdx(afterGap);
      if (afterNl !== -1) {
        const openNl = findFirstNewlineIdx(openGap);
        const delStart = openNl !== -1 ? (profileNode.start + 1 + openNl) : entries[0].keyStart;
        const delEnd = entries[rEnd].valueNode.end + afterNl;
        edits.push({ start: delStart, end: delEnd, replacement: '' });
      } else {
        edits.push({ start: entries[0].keyStart, end: entries[rEnd + 1].keyStart, replacement: '' });
      }
    } else if (rEnd === n - 1) {
      // Removing trailing entries [rStart .. n - 1]; rStart > 0 is guaranteed.
      const beforeGap = rawText.slice(entries[rStart - 1].valueNode.end, entries[rStart].keyStart);
      const closeGap = rawText.slice(entries[rEnd].valueNode.end, profileNode.end - 1);
      const commaInBefore = beforeGap.indexOf(',');
      if (commaInBefore === -1) {
        throw new ModelsRoutingError('INVARIANT_VIOLATION', 'Missing comma separator before trailing entry.');
      }
      const beforeNl = findFirstNewlineIdx(beforeGap);
      const closeNl = findFirstNewlineIdx(closeGap);
      if (beforeNl !== -1) {
        const commaAbs = entries[rStart - 1].valueNode.end + commaInBefore;
        edits.push({ start: commaAbs, end: commaAbs + 1, replacement: '' });
        const delStart = entries[rStart - 1].valueNode.end + beforeNl;
        const delEnd = closeNl !== -1 ? (entries[rEnd].valueNode.end + closeNl) : entries[rEnd].valueNode.end;
        edits.push({ start: delStart, end: delEnd, replacement: '' });
      } else {
        edits.push({
          start: entries[rStart - 1].valueNode.end + commaInBefore,
          end: entries[rEnd].valueNode.end,
          replacement: '',
        });
      }
    } else {
      // Removing middle entries [rStart .. rEnd] between kept rStart - 1 and rEnd + 1.
      const beforeGap = rawText.slice(entries[rStart - 1].valueNode.end, entries[rStart].keyStart);
      const afterGap = rawText.slice(entries[rEnd].valueNode.end, entries[rEnd + 1].keyStart);
      const commaInBefore = beforeGap.indexOf(',');
      const commaInAfter = afterGap.indexOf(',');
      if (commaInBefore === -1 || commaInAfter === -1) {
        throw new ModelsRoutingError('INVARIANT_VIOLATION', 'Missing comma separator around middle entry.');
      }
      const beforeNl = findFirstNewlineIdx(beforeGap);
      const afterNl = findFirstNewlineIdx(afterGap);
      if (beforeNl !== -1 && afterNl !== -1) {
        edits.push({
          start: entries[rStart - 1].valueNode.end + beforeNl,
          end: entries[rEnd].valueNode.end + afterNl,
          replacement: '',
        });
      } else if (beforeNl === -1 && afterNl !== -1) {
        edits.push({
          start: entries[rStart - 1].valueNode.end + commaInBefore + 1,
          end: entries[rEnd].valueNode.end + afterNl,
          replacement: '',
        });
      } else if (beforeNl !== -1 && afterNl === -1) {
        edits.push({
          start: entries[rStart].keyStart,
          end: entries[rEnd + 1].keyStart,
          replacement: '',
        });
      } else {
        edits.push({
          start: entries[rStart - 1].valueNode.end + commaInBefore + 1,
          end: entries[rEnd].valueNode.end + commaInAfter + 1,
          replacement: '',
        });
      }
    }
  }

  // 4. Insert missing `adaptive` / `strategy` entries anchored at `adaptive` (if kept) or `prefer`.
  /** @type {Array<[string, string]>} */
  const missingPairs = [];
  if ((mode === 'adaptive' || mode === 'weighted') && !adaptiveEntry) {
    missingPairs.push(['adaptive', 'true']);
  }
  if (mode === 'weighted' && !strategyEntry) {
    missingPairs.push(['strategy', '"weighted"']);
  }

  if (missingPairs.length > 0) {
    const anchorEntry = (adaptiveEntry && !shouldRemove('adaptive') && missingPairs[0][0] === 'strategy')
      ? adaptiveEntry
      : preferEntry;
    const anchorIdx = entries.indexOf(anchorEntry);
    const colonSep = rawText.slice(anchorEntry.keyEnd, anchorEntry.valueNode.start);
    const profileSlice = rawText.slice(profileNode.start, profileNode.end);
    const isMultiline = profileSlice.includes('\n') || profileSlice.includes('\r');

    let sameLineWithNext = false;
    let inlineCommaSep = ', ';
    if (!isMultiline) {
      inlineCommaSep = n > 1
        ? rawText.slice(entries[0].valueNode.end, entries[1].keyStart)
        : (colonSep.includes(' ') ? ', ' : ',');
      sameLineWithNext = true;
    } else if (anchorIdx < n - 1) {
      const nextGap = rawText.slice(anchorEntry.valueNode.end, entries[anchorIdx + 1].keyStart);
      if (findFirstNewlineIdx(nextGap) === -1) {
        sameLineWithNext = true;
        inlineCommaSep = nextGap;
      }
    }

    let insertText;
    if (sameLineWithNext) {
      insertText = missingPairs
        .map(([k, v]) => `${inlineCommaSep}${JSON.stringify(k)}${colonSep}${v}`)
        .join('');
    } else {
      const anchorIndent = lineIndentBefore(rawText, anchorEntry.keyStart);
      const eol = detectLineEolNear(rawText, anchorEntry.valueNode.end, profileNode.start, profileNode.end);
      insertText = missingPairs
        .map(([k, v]) => `,${eol}${anchorIndent}${JSON.stringify(k)}${colonSep}${v}`)
        .join('');
    }

    edits.push({
      start: anchorEntry.valueNode.end,
      end: anchorEntry.valueNode.end,
      replacement: insertText,
    });
  }

  return applyTextEdits(rawText, edits);
}

function assertOnlyTargetRouteMutated(origText, origRoot, nextText, nextRoot, targetProfileId) {
  const origProfilesEntry = findObjectEntry(origRoot, 'profiles');
  const nextProfilesEntry = findObjectEntry(nextRoot, 'profiles');
  if (!origProfilesEntry || !nextProfilesEntry) {
    throw new ModelsRoutingError('INTERNAL_DIFF_ERROR', 'Missing profiles section.');
  }
  const origProfileEntry = findObjectEntry(origProfilesEntry.valueNode, targetProfileId);
  const nextProfileEntry = findObjectEntry(nextProfilesEntry.valueNode, targetProfileId);
  if (!origProfileEntry || !nextProfileEntry) {
    throw new ModelsRoutingError('INTERNAL_DIFF_ERROR', `Missing target profile "${targetProfileId}".`);
  }

  const origNode = origProfileEntry.valueNode;
  const nextNode = nextProfileEntry.valueNode;

  // Byte-for-byte guarantee outside the target profile object.
  if (origText.slice(0, origNode.start) !== nextText.slice(0, nextNode.start)) {
    throw new ModelsRoutingError('INVARIANT_VIOLATION', 'Bytes before target profile mutated unexpectedly.');
  }
  if (origText.slice(origNode.end) !== nextText.slice(nextNode.end)) {
    throw new ModelsRoutingError('INVARIANT_VIOLATION', 'Bytes after target profile mutated unexpectedly.');
  }

  // Within the target profile object, all non-target entries must retain exact order, raw text,
  // adjacent inter-entry gaps, outer padding, and line-level indentation.
  const isTargetField = (k) => k === 'prefer' || k === 'adaptive' || k === 'strategy';
  const origEntriesWithIdx = origNode.entries.map((e, i) => ({ ...e, origIdx: i }));
  const nextEntriesWithIdx = nextNode.entries.map((e, i) => ({ ...e, nextIdx: i }));
  const origOther = origEntriesWithIdx.filter((e) => !isTargetField(e.key));
  const nextOther = nextEntriesWithIdx.filter((e) => !isTargetField(e.key));
  if (origOther.length !== nextOther.length) {
    throw new ModelsRoutingError('INVARIANT_VIOLATION', 'Non-target field count inside target profile changed.');
  }
  for (let i = 0; i < origOther.length; i += 1) {
    const a = origOther[i];
    const b = nextOther[i];
    if (a.key !== b.key) {
      throw new ModelsRoutingError('INVARIANT_VIOLATION', `Non-target field order inside target profile changed at index ${i}.`);
    }
    const origEntryRaw = origText.slice(a.keyStart, a.valueNode.end);
    const nextEntryRaw = nextText.slice(b.keyStart, b.valueNode.end);
    if (origEntryRaw !== nextEntryRaw) {
      throw new ModelsRoutingError('INVARIANT_VIOLATION', `Non-target field "${a.key}" inside target profile mutated.`);
    }
    if (isAtLineStart(origText, a.keyStart)) {
      if (!isAtLineStart(nextText, b.keyStart) || lineIndentBefore(origText, a.keyStart) !== lineIndentBefore(nextText, b.keyStart)) {
        throw new ModelsRoutingError('INVARIANT_VIOLATION', `Non-target field "${a.key}" indentation mutated.`);
      }
    }
    if (i > 0) {
      const prevA = origOther[i - 1];
      const prevB = nextOther[i - 1];
      if (a.origIdx === prevA.origIdx + 1 && b.nextIdx === prevB.nextIdx + 1) {
        const origGap = origText.slice(prevA.valueNode.end, a.keyStart);
        const nextGap = nextText.slice(prevB.valueNode.end, b.keyStart);
        if (origGap !== nextGap) {
          throw new ModelsRoutingError('INVARIANT_VIOLATION', `Gap between non-target fields "${prevA.key}" and "${a.key}" mutated.`);
        }
      }
    }
  }

  if (origNode.entries.length > 0 && nextNode.entries.length > 0) {
    if (!isTargetField(origNode.entries[0].key) && origNode.entries[0].key === nextNode.entries[0].key) {
      const origOpen = origText.slice(origNode.start + 1, origNode.entries[0].keyStart);
      const nextOpen = nextText.slice(nextNode.start + 1, nextNode.entries[0].keyStart);
      if (origOpen !== nextOpen) {
        throw new ModelsRoutingError('INVARIANT_VIOLATION', 'Opening padding before first non-target entry mutated.');
      }
    }
    const origLast = origNode.entries[origNode.entries.length - 1];
    const nextLast = nextNode.entries[nextNode.entries.length - 1];
    if (!isTargetField(origLast.key) && origLast.key === nextLast.key) {
      const origClose = origText.slice(origLast.valueNode.end, origNode.end - 1);
      const nextClose = nextText.slice(nextLast.valueNode.end, nextNode.end - 1);
      if (origClose !== nextClose) {
        throw new ModelsRoutingError('INVARIANT_VIOLATION', 'Closing padding after last non-target entry mutated.');
      }
    }
  }
}

export function sha256Hex(textOrBytes) {
  return crypto.createHash('sha256').update(textOrBytes).digest('hex');
}

/**
 * Pure preview & validation of a proposed routing update.
 * Mutates only target profile's `prefer`, `adaptive`, `strategy` via surgical text patching,
 * preserving all other bytes, key orders (including integer-like keys), string escapes, and numbers.
 * @param {string} rawText
 * @param {{ target: string, prefer: string[], mode: 'fixed'|'adaptive'|'weighted' }} request
 */
export function previewRouteChange(rawText, request) {
  try {
    const origRoot = parseStrictJsonWithCst(rawText);
    const parsed = parseModelsConfigFromRoot(origRoot);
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
      return { ok: false, code: 'INVALID_MODE', message: 'Mode must be one of fixed, adaptive, weighted.' };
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

    const profilesEntry = findObjectEntry(origRoot, 'profiles');
    const targetProfileEntry = profilesEntry ? findObjectEntry(profilesEntry.valueNode, profileId) : null;
    if (!targetProfileEntry) {
      return { ok: false, code: 'UNKNOWN_TARGET', message: `Profile "${profileId}" not found in AST.` };
    }

    const beforeProfile = parsed.profiles[profileId];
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

    const nextText = isNoOp
      ? rawText
      : patchTargetProfileText(rawText, targetProfileEntry.valueNode, cleanPrefer, mode);

    if (!isNoOp) {
      const nextRoot = parseStrictJsonWithCst(nextText);
      parseModelsConfigFromRoot(nextRoot);
      assertOnlyTargetRouteMutated(rawText, origRoot, nextText, nextRoot, profileId);
    }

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
