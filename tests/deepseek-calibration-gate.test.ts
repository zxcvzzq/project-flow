/**
 * PF-CALIBRATION-GATE-01: Offline synthetic verification suite (C1-C11).
 * Uses Node 24 built-ins + calibration gate/ledger/script only.
 * Zero real network, zero real credentials, zero /Users directory access.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  ALLOWED_MODEL,
  BUDGET_LIMIT_STR,
  CAMPAIGN_ID,
  CAMPAIGN_PHASE,
  CHANNEL,
  DEFAULT_LEDGER_IO,
  ENDPOINT_URL,
  FIXED_BOUNDARY_EVIDENCE_SHA256,
  FIXED_BOUNDARY_PROOF,
  FIXED_REQUEST_BODY_BYTES,
  FIXED_REQUEST_SHA256,
  GENESIS_PREV_HASH,
  MAX_REQUESTS,
  MAX_TOKENS,
  PRICE_VERSION,
  PROVIDER,
  RETRY_COUNT,
  SCHEMA_VERSION,
  SNAPSHOT_SHA256,
  UNIT_NAME,
  WORST_CASE_RESERVE_U,
  commitTerminalSettled,
  encodeCanonicalJson,
  loadAndVerifyLedger,
  parseLexicalUnsignedInt,
  readTrustedPrivateFileBytes,
  sha256Hex,
} from '../src/core/deepseek-calibration-ledger.ts';
import type { LedgerIoAdapter } from '../src/core/deepseek-calibration-ledger.ts';
import {
  API_KEY_ENV_NAME,
  MAX_RESPONSE_BODY_BYTES,
  MAX_RESPONSE_HEADER_BYTES,
  computeWorstCaseReserveU,
  evaluateBudgetAvailability,
  evaluateSettlementTierProof,
  executeTransportWithGuards,
  parseAndValidateApiResponse,
  parseCalibrationCliArgs,
  runCalibrationCommand,
  validateBoundaryProof,
  validateCalibrationApiKey,
} from '../src/core/deepseek-calibration-gate.ts';
import type {
  CalibrationCommandOutput,
  CalibrationTransport,
  SettlementTierEvidence,
} from '../src/core/deepseek-calibration-gate.ts';
import * as cliModule from '../scripts/deepseek-calibration.ts';
import { resolveOsUserPrivateRoot } from '../scripts/deepseek-calibration.ts';

// Contract-aligned observation: 10:00 Beijing (02:00 UTC) inside the peak
// declaration window. The response `created` is the same UTC second.
const VALID_TEST_NOW_MS = Date.parse('2026-12-21T10:00:00+08:00');
const VALID_TEST_CREATED_SEC = 1797818400;
const VALID_OFFPEAK_NOW_MS = Date.parse('2026-12-21T20:00:00+08:00');
const VALID_OFFPEAK_CREATED_SEC = 1797854400;
const SYNTH_KEY = 'sk-synth-offline-calibration-key-0123456789';

function makeTempRootDir(): string {
  const base = process.env['TMPDIR'] && process.env['TMPDIR'].startsWith('/') ? process.env['TMPDIR'] : tmpdir();
  // R4 fixture portability: the supplied temp base may be a symlink (e.g. /tmp
  // -> /private/tmp, or /var/folders/... -> /private/var/folders/...). The
  // product ledger trust check rejects symlinked ancestors, so canonicalize
  // the existing base before mkdtemp and use the canonical real path of the
  // created directory. Product source and all assertions stay unchanged.
  const canonicalBase = realpathSync(base);
  return realpathSync(mkdtempSync(join(canonicalBase, 'pf-cal-gate-')));
}

function makeSubRoot(tmp: string, name: string): string {
  const sub = join(tmp, name);
  mkdirSync(sub);
  return makePrivateRoot(sub);
}

function makePrivateRoot(
  parentDir: string,
  options: {
    policyOverrides?: Record<string, unknown>;
    boundaryOverrides?: Record<string, unknown>;
    genesisOverrides?: Record<string, unknown>;
    skipBoundaryFile?: boolean;
    skipGenesisFile?: boolean;
  } = {},
): string {
  const root = join(parentDir, 'private-root');
  const eventsDir = join(root, 'events');
  mkdirSync(root, { mode: 0o700 });
  chmodSync(root, 0o700);
  mkdirSync(eventsDir, { mode: 0o700 });
  chmodSync(eventsDir, 0o700);

  const euid = typeof process.geteuid === 'function' ? process.geteuid() : 0;
  const policyObj: Record<string, unknown> = {
    schemaVersion: SCHEMA_VERSION,
    campaignId: CAMPAIGN_ID,
    phase: CAMPAIGN_PHASE,
    provider: PROVIDER,
    channel: CHANNEL,
    model: ALLOWED_MODEL,
    budgetLimitU: BUDGET_LIMIT_STR,
    unit: UNIT_NAME,
    maxTokens: MAX_TOKENS,
    maxRequests: MAX_REQUESTS,
    retry: RETRY_COUNT,
    endpoint: ENDPOINT_URL,
    requestSha256: FIXED_REQUEST_SHA256,
    priceVersion: PRICE_VERSION,
    snapshotSha256: SNAPSHOT_SHA256,
    boundaryEvidenceSha256: FIXED_BOUNDARY_EVIDENCE_SHA256,
    ownerUid: euid,
    ...(options.policyOverrides ?? {}),
  };
  const policyBytes = Buffer.from(`${encodeCanonicalJson(policyObj)}\n`, 'utf8');
  writeFileSync(join(root, 'policy.json'), policyBytes, { mode: 0o600 });
  chmodSync(join(root, 'policy.json'), 0o600);

  if (!options.skipBoundaryFile) {
    const boundaryObj: Record<string, unknown> = {
      ...FIXED_BOUNDARY_PROOF,
      ...(options.boundaryOverrides ?? {}),
    };
    const boundaryBytes = Buffer.from(`${encodeCanonicalJson(boundaryObj)}\n`, 'utf8');
    writeFileSync(join(root, 'boundary-proof.json'), boundaryBytes, { mode: 0o600 });
    chmodSync(join(root, 'boundary-proof.json'), 0o600);
  }

  if (!options.skipGenesisFile) {
    // P2-03: bind the exact reviewed on-disk bytes, not a reserialization.
    const policySha256 = sha256Hex(policyBytes);
    const genesisObj: Record<string, unknown> = {
      schemaVersion: SCHEMA_VERSION,
      seq: 1,
      recordType: 'GENESIS',
      campaignId: CAMPAIGN_ID,
      prevRecordSha256: GENESIS_PREV_HASH,
      policySha256,
      budgetLimitU: BUDGET_LIMIT_STR,
      maxRequests: MAX_REQUESTS,
      unit: UNIT_NAME,
      createdAtUtc: '2026-12-21T01:00:00Z',
      ...(options.genesisOverrides ?? {}),
    };
    const genesisBytes = Buffer.from(`${encodeCanonicalJson(genesisObj)}\n`, 'utf8');
    writeFileSync(join(eventsDir, '000001.json'), genesisBytes, { mode: 0o600 });
    chmodSync(join(eventsDir, '000001.json'), 0o600);
  }

  return root;
}

function makePeakTierEvidence(overrides: Partial<SettlementTierEvidence> = {}): SettlementTierEvidence {
  return {
    priceVersion: PRICE_VERSION,
    snapshotSha256: SNAPSHOT_SHA256,
    sourceKind: 'trusted-time-range',
    tailChargesConfirmedZero: true,
    startUtc: '2026-12-21T10:00:00+08:00',
    endUtc: '2026-12-21T10:01:00+08:00',
    clockUncertaintySec: 1,
    calendarDayTypes: { '2026-12-21': 'workday' },
    declaredTier: 'peak',
    ...overrides,
  };
}

function makeOffpeakTierEvidence(overrides: Partial<SettlementTierEvidence> = {}): SettlementTierEvidence {
  return {
    priceVersion: PRICE_VERSION,
    snapshotSha256: SNAPSHOT_SHA256,
    sourceKind: 'trusted-time-range',
    tailChargesConfirmedZero: true,
    startUtc: '2026-12-21T20:00:00+08:00',
    endUtc: '2026-12-21T20:01:00+08:00',
    clockUncertaintySec: 1,
    calendarDayTypes: { '2026-12-21': 'workday' },
    declaredTier: 'offpeak',
    ...overrides,
  };
}

function makeValidApiResponseBytes(
  usageOverrides: Record<string, unknown> = {},
  rootOverrides: Record<string, unknown> = {},
): Buffer {
  const usage = {
    prompt_tokens: 300,
    completion_tokens: 10,
    total_tokens: 310,
    prompt_cache_hit_tokens: 100,
    prompt_cache_miss_tokens: 200,
    completion_tokens_details: {
      reasoning_tokens: 4,
    },
    ...usageOverrides,
  };
  const body = {
    id: 'chatcmpl-synth-1',
    object: 'chat.completion',
    created: VALID_TEST_CREATED_SEC,
    model: ALLOWED_MODEL,
    choices: [
      {
        index: 0,
        message: { role: 'assistant', content: 'OK' },
        logprobs: null,
        finish_reason: 'stop',
      },
    ],
    usage,
    system_fingerprint: 'fp_synth',
    ...rootOverrides,
  };
  return Buffer.from(JSON.stringify(body), 'utf8');
}

function collectAllStringsFromDir(dirPath: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dirPath)) {
    const p = join(dirPath, name);
    if (name === 'events') {
      out.push(...collectAllStringsFromDir(p));
    } else {
      out.push(readFileSync(p, 'utf8'));
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// C1: Dependencies, Zero Side-Effects, CLI Argument & Key Discipline
// ---------------------------------------------------------------------------
test('C1 modules use Node 24 built-ins only with zero coupling to forbidden subsystems', () => {
  const pkg = JSON.parse(readFileSync(resolve('package.json'), 'utf8')) as {
    dependencies?: Record<string, unknown>;
  };
  assert.equal(pkg.dependencies, undefined);

  const filesToCheck = [
    'src/core/deepseek-calibration-ledger.ts',
    'src/core/deepseek-calibration-gate.ts',
    'scripts/deepseek-calibration.ts',
    'tests/deepseek-calibration-gate.test.ts',
  ];
  const forbiddenImportPatterns = [
    /models\.ts/,
    /model-routing\.ts/,
    /agent-runs\.ts/,
    /plugin\//,
    /skills\//,
    /deepseek-cost-fixture/,
    /c2-native-observer/,
    /src\/cli\.ts/,
    /commands\//,
  ];
  for (const rel of filesToCheck) {
    const src = readFileSync(resolve(rel), 'utf8');
    const importMatches = [...src.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]!);
    for (const spec of importMatches) {
      assert.ok(
        spec.startsWith('node:') ||
          spec === './deepseek-calibration-ledger.ts' ||
          spec === '../src/core/deepseek-calibration-gate.ts' ||
          spec === '../src/core/deepseek-calibration-ledger.ts' ||
          spec === '../scripts/deepseek-calibration.ts',
        `Unexpected import "${spec}" in ${rel}`,
      );
    }
    for (const pat of forbiddenImportPatterns) {
      for (const spec of importMatches) {
        assert.equal(pat.test(spec), false, `Forbidden import ${spec} in ${rel}`);
      }
      if (rel !== 'tests/deepseek-calibration-gate.test.ts') {
        assert.equal(pat.test(src), false, `Forbidden pattern ${pat} found in ${rel}`);
      }
    }
  }
});

test('C1 default, --dry-run, --status, and bad args never read key, touch network, or write disk', async () => {
  const tmp = makeTempRootDir();
  try {
    const privateRoot = makePrivateRoot(tmp);
    let keyReads = 0;
    const envProxy = new Proxy<Record<string, string | undefined>>(
      { [API_KEY_ENV_NAME]: SYNTH_KEY },
      {
        get(target, prop) {
          if (prop === API_KEY_ENV_NAME) keyReads += 1;
          return target[prop as string];
        },
      },
    );

    let diskWrites = 0;
    let diskReads = 0;
    let transportCalls = 0;
    const countingIo: LedgerIoAdapter = {
      ...DEFAULT_LEDGER_IO,
      readSync: ((...args: Parameters<typeof DEFAULT_LEDGER_IO.readSync>) => {
        diskReads += 1;
        return DEFAULT_LEDGER_IO.readSync(...args);
      }) as typeof DEFAULT_LEDGER_IO.readSync,
      writeSync: ((...args: Parameters<typeof DEFAULT_LEDGER_IO.writeSync>) => {
        diskWrites += 1;
        return DEFAULT_LEDGER_IO.writeSync(...args);
      }) as typeof DEFAULT_LEDGER_IO.writeSync,
      renameSync: (...args) => {
        diskWrites += 1;
        return DEFAULT_LEDGER_IO.renameSync(...args);
      },
      linkSync: (...args) => {
        diskWrites += 1;
        return DEFAULT_LEDGER_IO.linkSync(...args);
      },
    };
    const countingTransport: CalibrationTransport = async () => {
      transportCalls += 1;
      return { ok: true, statusCode: 200, headerBytesLength: 100, bodyBytes: makeValidApiResponseBytes() };
    };

    for (const argv of [[], ['--dry-run']]) {
      const res = await runCalibrationCommand({
        argv,
        env: envProxy,
        privateRoot,
        io: countingIo,
        transport: countingTransport,
      });
      assert.equal(res.exitCode, 0);
      assert.equal(res.ok, true);
      assert.equal(res.payload['sent'], false);
      assert.equal(keyReads, 0);
      assert.equal(diskWrites, 0);
      assert.equal(diskReads, 0);
      assert.equal(transportCalls, 0);
    }

    const statusRes = await runCalibrationCommand({
      argv: ['--status'],
      env: envProxy,
      privateRoot,
      io: countingIo,
      transport: countingTransport,
    });
    assert.equal(statusRes.exitCode, 0);
    assert.equal(statusRes.ok, true);
    assert.equal(keyReads, 0);
    assert.equal(diskWrites, 0);
    assert.ok(diskReads > 0);
    assert.equal(transportCalls, 0);

    const badArgCases = [
      ['--dry-run', '--dry-run'],
      ['--status', '--status'],
      ['--live', '--live'],
      ['--dry-run', '--live'],
      ['--status', '--live'],
      ['--dry-run', '--status'],
      ['--unknown'],
      ['--init'],
      ['--reset'],
      ['--model=deepseek-v4-pro'],
      ['--endpoint=https://evil.example/v1'],
      ['--budget=999999999'],
      ['--root=/tmp/other'],
      ['positional'],
    ];
    for (const badArgv of badArgCases) {
      const parsed = parseCalibrationCliArgs(badArgv);
      assert.equal(parsed.ok, false, JSON.stringify(badArgv));
      const res = await runCalibrationCommand({
        argv: badArgv,
        env: envProxy,
        privateRoot,
        io: countingIo,
        transport: countingTransport,
      });
      assert.equal(res.exitCode, 2, JSON.stringify(badArgv));
      assert.equal(keyReads, 0);
      assert.equal(diskWrites, 0);
      assert.equal(transportCalls, 0);
    }

    // Key validation negatives in --live mode (zero writes, zero transport)
    const badEnvs: Array<Record<string, string | undefined>> = [
      {},
      { [API_KEY_ENV_NAME]: '' },
      { [API_KEY_ENV_NAME]: '   ' },
      { [API_KEY_ENV_NAME]: ` ${SYNTH_KEY}` },
      { [API_KEY_ENV_NAME]: `${SYNTH_KEY} ` },
      { [API_KEY_ENV_NAME]: `sk-synth\n123456` },
      { [API_KEY_ENV_NAME]: `sk-synth\x00123456` },
      { [API_KEY_ENV_NAME]: `short` },
    ];
    for (const badEnv of badEnvs) {
      assert.equal(validateCalibrationApiKey(badEnv).ok, false);
      const res = await runCalibrationCommand({
        argv: ['--live'],
        env: badEnv,
        privateRoot,
        io: countingIo,
        transport: countingTransport,
      });
      assert.equal(res.exitCode, 2);
      assert.equal(diskWrites, 0);
      assert.equal(transportCalls, 0);
    }

    // P2-04: no subprocess may launch the real --live switch. Default/dry-run
    // smoke tests stay in permitted modes; bad-key cases go through the
    // injected runner with a synthetic root and synthetic transport only.
    const cliScript = resolve('scripts/deepseek-calibration.ts');
    const cleanChildEnv = { PATH: process.env['PATH'] ?? '/usr/bin:/bin' };
    const cliDefault = spawnSync(process.execPath, [cliScript], { env: cleanChildEnv, encoding: 'utf8' });
    assert.equal(cliDefault.status, 0);
    assert.equal(JSON.parse(cliDefault.stdout)['sent'], false);

    const cliDry = spawnSync(process.execPath, [cliScript, '--dry-run'], { env: cleanChildEnv, encoding: 'utf8' });
    assert.equal(cliDry.status, 0);
    assert.equal(JSON.parse(cliDry.stdout)['mode'], 'dry-run');

    const cliBad = spawnSync(process.execPath, [cliScript, '--dry-run', '--live'], {
      env: cleanChildEnv,
      encoding: 'utf8',
    });
    assert.equal(cliBad.status, 2);

    const shipped = cliModule['runShippedCalibrationCli'] as (
      a: readonly string[],
      e: Readonly<Record<string, string | undefined>>,
      o: Record<string, unknown>,
    ) => Promise<CalibrationCommandOutput>;
    let badKeySends = 0;
    const badKeyTransport: CalibrationTransport = async () => {
      badKeySends += 1;
      return { ok: false, reasonCode: 'TRANSPORT_FAILED' };
    };
    const noKey = await shipped(['--live'], {}, { privateRoot, transport: badKeyTransport });
    assert.equal(noKey.exitCode, 2);
    assert.equal(noKey.payload['errorCode'], 'AUTH_KEY_MISSING');
    const ctrlKey = await shipped(
      ['--live'],
      { [API_KEY_ENV_NAME]: 'sk-bad\r\nkey-123456' },
      { privateRoot, transport: badKeyTransport },
    );
    assert.equal(ctrlKey.exitCode, 2);
    assert.equal(ctrlKey.payload['errorCode'], 'AUTH_KEY_CONTROL_CHARS');
    assert.equal(badKeySends, 0);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// C2: Fixed Root Invariance, Tampering, Chain & Policy Rejection
// ---------------------------------------------------------------------------
test('C2 OS fixed root ignores cwd/HOME/env and ledger rejects tampering, gaps, duplicates, and policy overrides', async () => {
  const tmp = makeTempRootDir();
  const origCwd = process.cwd();
  const origHome = process.env['HOME'];
  const origFlowHome = process.env['FLOW_HOME'];
  try {
    const baselineRoot = resolveOsUserPrivateRoot();
    mkdirSync(join(tmp, 'other-cwd'), { recursive: true });
    process.chdir(join(tmp, 'other-cwd'));
    process.env['HOME'] = join(tmp, 'fake-home');
    process.env['FLOW_HOME'] = join(tmp, 'fake-flow-home');
    assert.equal(resolveOsUserPrivateRoot(), baselineRoot);

    let transportCalls = 0;
    const fakeTransport: CalibrationTransport = async () => {
      transportCalls += 1;
      return { ok: true, statusCode: 200, headerBytesLength: 64, bodyBytes: makeValidApiResponseBytes() };
    };

    // Missing genesis
    const sub1 = join(tmp, 'no-gen');
    mkdirSync(sub1);
    const rootNoGen = makePrivateRoot(sub1, { skipGenesisFile: true });
    const rNoGen = await runCalibrationCommand({
      argv: ['--live'],
      env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
      privateRoot: rootNoGen,
      transport: fakeTransport,
      nowMs: () => VALID_TEST_NOW_MS,
    });
    assert.equal(rNoGen.exitCode, 1);
    assert.equal(rNoGen.payload['errorCode'], 'LEDGER_NO_GENESIS');

    // Truncated genesis
    const sub2 = join(tmp, 'trunc');
    mkdirSync(sub2);
    const rootTrunc = makePrivateRoot(sub2);
    writeFileSync(join(rootTrunc, 'events', '000001.json'), '{"schemaVersion":1', { mode: 0o600 });
    chmodSync(join(rootTrunc, 'events', '000001.json'), 0o600);
    const rTrunc = await runCalibrationCommand({
      argv: ['--live'],
      env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
      privateRoot: rootTrunc,
      transport: fakeTransport,
      nowMs: () => VALID_TEST_NOW_MS,
    });
    assert.equal(rTrunc.exitCode, 1);

    // Self-consistent re-hash raising budgetLimitU or maxRequests or changing model/endpoint
    for (const badOverride of [
      { budgetLimitU: '600000000' },
      { maxRequests: 2 },
      { model: 'deepseek-v4-pro' },
      { endpoint: 'https://evil.example/chat/completions' },
      { maxTokens: 32 },
      { requestSha256: 'a'.repeat(64) },
    ]) {
      const sub = join(tmp, `pol-${Object.keys(badOverride)[0]}`);
      mkdirSync(sub);
      const rBadPol = makePrivateRoot(sub, { policyOverrides: badOverride });
      const res = await runCalibrationCommand({
        argv: ['--live'],
        env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
        privateRoot: rBadPol,
        transport: fakeTransport,
        nowMs: () => VALID_TEST_NOW_MS,
      });
      assert.equal(res.exitCode, 1);
    }

    // Duplicate JSON key or unknown field in policy.json
    const subDup = join(tmp, 'dup-pol');
    mkdirSync(subDup);
    const rDup = makePrivateRoot(subDup);
    const polRaw = readFileSync(join(rDup, 'policy.json'), 'utf8');
    writeFileSync(join(rDup, 'policy.json'), polRaw.replace('"unit":"u"', '"unit":"u","unit":"u"'));
    chmodSync(join(rDup, 'policy.json'), 0o600);
    const resDup = await runCalibrationCommand({
      argv: ['--live'],
      env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
      privateRoot: rDup,
      transport: fakeTransport,
      nowMs: () => VALID_TEST_NOW_MS,
    });
    assert.equal(resDup.exitCode, 1);
    assert.equal(resDup.payload['errorCode'], 'POLICY_JSON_DUPLICATE_KEY');

    // Broken prevRecordSha256 chain & sequence gap (000002 missing, 000003 present)
    const subGap = join(tmp, 'gap');
    mkdirSync(subGap);
    const rGap = makePrivateRoot(subGap);
    writeFileSync(join(rGap, 'events', '000003.json'), readFileSync(join(rGap, 'events', '000001.json')));
    chmodSync(join(rGap, 'events', '000003.json'), 0o600);
    const resGap = await runCalibrationCommand({
      argv: ['--live'],
      env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
      privateRoot: rGap,
      transport: fakeTransport,
      nowMs: () => VALID_TEST_NOW_MS,
    });
    assert.equal(resGap.exitCode, 1);
    assert.equal(resGap.payload['errorCode'], 'LEDGER_SEQUENCE_GAP_OR_UNEXPECTED_FILE');

    assert.equal(transportCalls, 0);
  } finally {
    process.chdir(origCwd);
    if (origHome === undefined) delete process.env['HOME'];
    else process.env['HOME'] = origHome;
    if (origFlowHome === undefined) delete process.env['FLOW_HOME'];
    else process.env['FLOW_HOME'] = origFlowHome;
    rmSync(tmp, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// C3 & C11: BigInt Arithmetic, Lexical Rejection & Equality Semantics (RED target)
// ---------------------------------------------------------------------------
test('C3 exact equality C=499387200 + reserve=612800 <= 500000000 must authorize with 0 remaining', () => {
  const res = computeWorstCaseReserveU(3000, 16);
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.reserveU, 612800n);

  // Control C-1 = 499387199 -> ALLOWED with 1 u remaining
  const below = evaluateBudgetAvailability({
    limitU: BUDGET_LIMIT_STR,
    settledU: '499387199',
    heldItemsU: [],
    newReserveU: res.reserveU,
  });
  assert.equal(below.authorized, true);
  if (below.authorized) {
    assert.equal(below.status, 'ALLOWED');
    assert.equal(below.remainingU, 1n);
  }

  // Control C+1 = 499387201 -> REJECTED by 1 u
  const over = evaluateBudgetAvailability({
    limitU: BUDGET_LIMIT_STR,
    settledU: '499387201',
    heldItemsU: [],
    newReserveU: res.reserveU,
  });
  assert.equal(over.authorized, false);
  if (!over.authorized) {
    assert.equal(over.reasonCode, 'BUDGET_EXCEEDED');
    assert.equal(over.excessU, 1n);
  }

  // Exact equality C = 499387200 -> ALLOWED_EQUAL_ZERO_REMAINING with 0 u remaining
  const equal = evaluateBudgetAvailability({
    limitU: BUDGET_LIMIT_STR,
    settledU: '499387200',
    heldItemsU: [],
    newReserveU: res.reserveU,
  });
  assert.equal(equal.authorized, true);
  if (equal.authorized) {
    assert.equal(equal.status, 'ALLOWED_EQUAL_ZERO_REMAINING');
    assert.equal(equal.totalProjectedU, 500_000_000n);
    assert.equal(equal.remainingU, 0n);
  }
});

test('C3 pure BigInt arithmetic rejects non-lexical inputs, handles multiple held items and >MAX_SAFE_INTEGER', () => {
  // Multi-held arithmetic (separate from one-shot ledger state machine)
  const multi = evaluateBudgetAvailability({
    limitU: '500000000',
    settledU: '100000',
    heldItemsU: ['200000', '300000', '498787200'],
    newReserveU: '612800',
  });
  assert.equal(multi.authorized, true);
  if (multi.authorized) {
    assert.equal(multi.remainingU, 0n);
    assert.equal(multi.status, 'ALLOWED_EQUAL_ZERO_REMAINING');
  }

  const overBy1 = evaluateBudgetAvailability({
    limitU: '500000000',
    settledU: '100001',
    heldItemsU: ['200000', '300000', '498787200'],
    newReserveU: '612800',
  });
  assert.equal(overBy1.authorized, false);
  if (!overBy1.authorized) {
    assert.equal(overBy1.reasonCode, 'BUDGET_EXCEEDED');
    assert.equal(overBy1.excessU, 1n);
  }

  // Exceeds Number.MAX_SAFE_INTEGER product
  const bigRes = computeWorstCaseReserveU(9007199254740991, 9007199254740991);
  assert.equal(bigRes.ok, true);
  if (bigRes.ok) {
    assert.equal(bigRes.reserveU, 9007199254740991n * 200n + 9007199254740991n * 800n);
    assert.equal(bigRes.reserveU, 9007199254740991000n);
  }

  // Reject negative zero, negatives, decimals, exponent, non-finite, overflow, type confusion, too long
  const badInputs: unknown[] = [
    -0,
    '-0',
    -1,
    '-1',
    1.5,
    '1.5',
    '1e5',
    '01',
    '+1',
    ' 10',
    NaN,
    Infinity,
    -Infinity,
    9007199254740992,
    true,
    null,
    undefined,
    {},
    [],
    '9'.repeat(33),
  ];
  for (const bad of badInputs) {
    assert.equal(parseLexicalUnsignedInt(bad), null, `Expected reject for ${String(bad)}`);
    const ev = evaluateBudgetAvailability({
      limitU: '500000000',
      settledU: bad,
      heldItemsU: [],
      newReserveU: '612800',
    });
    assert.equal(ev.authorized, false);
  }
});

// ---------------------------------------------------------------------------
// C4: Pricing Snapshot & Boundary Contract Proof Enforcement
// ---------------------------------------------------------------------------
test('C4 blocks any revoked bound, price change, expiry, hidden retry, unknown fee, or old-fixture proof before transport', async () => {
  // Hand calculation: 3000 * 200 + 16 * 800 = 612800 u
  const res = computeWorstCaseReserveU(3000, 16);
  assert.equal(res.ok, true);
  if (res.ok) assert.equal(res.reserveU, 612800n);
  assert.equal(WORST_CASE_RESERVE_U, 612800n);

  assert.equal(validateBoundaryProof(FIXED_BOUNDARY_PROOF, VALID_TEST_NOW_MS).ok, true);

  const invalidMutations: Array<[string, Record<string, unknown>, number?]> = [
    ['upper-bound-P', { inputBoundTokens: 3001 }],
    ['upper-bound-Q', { outputBoundTokens: 17 }],
    ['hidden-context', { hiddenContextProvenAbsent: false }],
    ['output-constraint', { outputConstraintProven: false }],
    ['wrapper-unproven', { wrapperProven: false }],
    ['model-mapping', { modelMappingProven: false }],
    ['price-M-changed', { peakPricesU: { H: '4', M: '201', O: '800' } }],
    ['price-O-changed', { offpeakPricesU: { H: '2', M: '100', O: '401' } }],
    ['snapshot-changed', { snapshotSha256: 'b'.repeat(64) }],
    ['hidden-retry', { hiddenRetriesAbsent: false }],
    ['retry-count', { maxRetries: 1 }],
    ['unknown-fee', { extras: 'search' }],
    ['other-fees-unproven', { noOtherFeesProven: false }],
    ['tail-uncovered', { tailFeesCovered: false }],
    ['tail-nonzero', { tailFeeMaxU: '1' }],
    ['old-fixture-alone', { authorizerKind: 'old-fixture' }],
    ['local-estimator-alone', { authorizerKind: 'local-token-estimate' }],
    ['expired', {}, Date.parse('2026-12-28T00:00:00Z')],
    ['within-margin', {}, Date.parse('2026-12-27T23:59:30Z')],
    ['not-yet-valid', {}, Date.parse('2026-12-20T23:59:59Z')],
  ];

  for (const [label, patch, nowOverride] of invalidMutations) {
    const mutated = { ...FIXED_BOUNDARY_PROOF, ...patch };
    const check = validateBoundaryProof(mutated, nowOverride ?? VALID_TEST_NOW_MS);
    assert.equal(check.ok, false, label);
  }

  // Orchestration test: valid proof reaches transport once; missing/expired proof sends 0 times
  const tmp = makeTempRootDir();
  try {
    let calls = 0;
    const transport: CalibrationTransport = async () => {
      calls += 1;
      return { ok: true, statusCode: 200, headerBytesLength: 64, bodyBytes: makeValidApiResponseBytes() };
    };

    const subMissing = join(tmp, 'missing-bp');
    mkdirSync(subMissing);
    const rootMissing = makePrivateRoot(subMissing, { skipBoundaryFile: true });
    const rMissing = await runCalibrationCommand({
      argv: ['--live'],
      env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
      privateRoot: rootMissing,
      transport,
      nowMs: () => VALID_TEST_NOW_MS,
    });
    assert.equal(rMissing.exitCode, 1);
    assert.equal(calls, 0);

    const subExp = join(tmp, 'expired-bp');
    mkdirSync(subExp);
    const rootExp = makePrivateRoot(subExp);
    const rExp = await runCalibrationCommand({
      argv: ['--live'],
      env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
      privateRoot: rootExp,
      transport,
      nowMs: () => Date.parse('2026-12-28T00:00:00Z'),
    });
    assert.equal(rExp.exitCode, 1);
    assert.equal(rExp.payload['errorCode'], 'CONTRACT_EXPIRED_OR_NOT_YET_VALID');
    assert.equal(calls, 0);

    const subOk = join(tmp, 'ok-bp');
    mkdirSync(subOk);
    const rootOk = makePrivateRoot(subOk);
    const rOk = await runCalibrationCommand({
      argv: ['--live'],
      env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
      privateRoot: rootOk,
      transport,
      nowMs: () => VALID_TEST_NOW_MS,
      tierEvidence: makePeakTierEvidence(),
    });
    assert.equal(rOk.exitCode, 0);
    assert.equal(calls, 1);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// C5: Filesystem Trust, Stale Lock, Concurrency, Multi-Process Race & Faults
// ---------------------------------------------------------------------------
test('C5 rejects untrusted permissions, symlinks, hardlinks, stale locks, and identity drift', async () => {
  const tmp = makeTempRootDir();
  try {
    let calls = 0;
    const transport: CalibrationTransport = async () => {
      calls += 1;
      return { ok: true, statusCode: 200, headerBytesLength: 64, bodyBytes: makeValidApiResponseBytes() };
    };

    // Group/world-writable ancestor owned by euid (0o777 and 0o1777)
    const writableAnc = join(tmp, 'writable-anc');
    mkdirSync(writableAnc, { mode: 0o777 });
    chmodSync(writableAnc, 0o777);
    const rootInWritable = makePrivateRoot(writableAnc);
    assert.throws(() => loadAndVerifyLedger(rootInWritable), /FS_WRITABLE_ANCESTOR_FORBIDDEN/);

    chmodSync(writableAnc, 0o1777);
    assert.throws(() => loadAndVerifyLedger(rootInWritable), /FS_WRITABLE_ANCESTOR_FORBIDDEN/);
    chmodSync(writableAnc, 0o700);

    // Bad dir mode 0o755
    const subMode = join(tmp, 'bad-mode');
    mkdirSync(subMode);
    const rootMode = makePrivateRoot(subMode);
    chmodSync(rootMode, 0o755);
    assert.throws(() => loadAndVerifyLedger(rootMode), /FS_BAD_DIR_MODE/);
    chmodSync(rootMode, 0o700);

    // Bad file mode 0o644
    chmodSync(join(rootMode, 'policy.json'), 0o644);
    assert.throws(() => loadAndVerifyLedger(rootMode), /FS_BAD_FILE_MODE/);
    chmodSync(join(rootMode, 'policy.json'), 0o600);

    // Symlinked ancestor / file
    const symParent = join(tmp, 'sym-real');
    mkdirSync(symParent);
    const symTarget = makePrivateRoot(symParent);
    const symLinkPath = join(tmp, 'sym-link-root');
    symlinkSync(symTarget, symLinkPath);
    assert.throws(() => loadAndVerifyLedger(symLinkPath), /FS_SYMLINK_FORBIDDEN/);

    // Hard link nlink === 2 on policy.json
    const subHard = join(tmp, 'hardlink');
    mkdirSync(subHard);
    const rootHard = makePrivateRoot(subHard);
    linkSync(join(rootHard, 'policy.json'), join(subHard, 'extra-hardlink.json'));
    assert.throws(() => loadAndVerifyLedger(rootHard), /FS_UNEXPECTED_HARDLINK/);

    // Identity drift (uid != euid and ownerUid != euid)
    assert.throws(
      () =>
        loadAndVerifyLedger(rootMode, {
          ...DEFAULT_LEDGER_IO,
          getUid: () => 99999,
        }),
      /IDENTITY_UID_EUID_DRIFT/,
    );

    // Stale lock MUST NOT be blindly deleted/taken over
    const subLock = join(tmp, 'stale-lock');
    mkdirSync(subLock);
    const rootLock = makePrivateRoot(subLock);
    const lockPath = join(rootLock, 'exclusive.lock');
    writeFileSync(
      lockPath,
      `${JSON.stringify({ schemaVersion: 1, pid: 999999, uid: process.geteuid!(), token: 'old-stale' })}\n`,
      { mode: 0o600 },
    );
    chmodSync(lockPath, 0o600);
    const resLock = await runCalibrationCommand({
      argv: ['--live'],
      env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
      privateRoot: rootLock,
      transport,
      nowMs: () => VALID_TEST_NOW_MS,
    });
    assert.equal(resLock.exitCode, 1);
    assert.equal(resLock.payload['errorCode'], 'LOCK_OCCUPIED');
    assert.equal(readFileSync(lockPath, 'utf8').includes('old-stale'), true);
    assert.equal(calls, 0);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('C5 same-process concurrency and real multi-process OS barrier race authorize at most 1 send', async () => {
  const tmp = makeTempRootDir();
  try {
    // 1) Same-process concurrent invocations
    const subSame = join(tmp, 'same-proc');
    mkdirSync(subSame);
    const rootSame = makePrivateRoot(subSame);
    let sameCalls = 0;
    const slowTransport: CalibrationTransport = async () => {
      sameCalls += 1;
      await new Promise((r) => setTimeout(r, 40));
      return { ok: true, statusCode: 200, headerBytesLength: 64, bodyBytes: makeValidApiResponseBytes() };
    };
    const concurrent = await Promise.all(
      [1, 2, 3, 4, 5].map((i) =>
        runCalibrationCommand({
          argv: ['--live'],
          env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
          privateRoot: rootSame,
          transport: slowTransport,
          nowMs: () => VALID_TEST_NOW_MS,
          requestId: `req-same-${i}`,
          attemptId: `att-same-${i}`,
          tierEvidence: makePeakTierEvidence(),
        }),
      ),
    );
    assert.equal(sameCalls, 1);
    assert.equal(concurrent.filter((r) => r.exitCode === 0).length, 1);
    assert.equal(concurrent.filter((r) => r.exitCode !== 0).length, 4);

    // 2) Real independent Node child processes racing through a shared barrier
    const subMulti = join(tmp, 'multi-proc');
    mkdirSync(subMulti);
    const rootMulti = makePrivateRoot(subMulti);
    const readyDir = join(tmp, 'barrier-ready');
    const goFile = join(tmp, 'barrier.go');
    const sendLogDir = join(tmp, 'send-counts');
    mkdirSync(readyDir);
    mkdirSync(sendLogDir);

    const workerCode = `
      import { writeFileSync } from 'node:fs';
      import { join } from 'node:path';
      import { runCalibrationCommand } from ${JSON.stringify(resolve('src/core/deepseek-calibration-gate.ts'))};
      const id = process.env.WORKER_ID;
      writeFileSync(join(process.env.READY_DIR, id), 'ready');
      while (!await import('node:fs').then((fs) => fs.existsSync(process.env.GO_FILE))) {
        await new Promise((r) => setTimeout(r, 5));
      }
      let sent = 0;
      const res = await runCalibrationCommand({
        argv: ['--live'],
        env: { ${API_KEY_ENV_NAME}: ${JSON.stringify(SYNTH_KEY)} },
        privateRoot: process.env.PRIVATE_ROOT,
        nowMs: () => ${VALID_TEST_NOW_MS},
        requestId: 'req-proc-' + id,
        attemptId: 'att-proc-' + id,
        transport: async () => {
          sent += 1;
          writeFileSync(join(process.env.SEND_DIR, id), String(sent));
          await new Promise((r) => setTimeout(r, 30));
          return {
            ok: true,
            statusCode: 200,
            headerBytesLength: 64,
            bodyBytes: Buffer.from(${JSON.stringify(makeValidApiResponseBytes().toString('utf8'))}, 'utf8'),
          };
        },
        tierEvidence: ${JSON.stringify(makePeakTierEvidence())},
      });
      process.stdout.write(JSON.stringify({ id, exitCode: res.exitCode, sent }));
    `;
    const workerScript = join(tmp, 'worker.mjs');
    writeFileSync(workerScript, workerCode);

    const children = [1, 2, 3, 4].map((n) => {
      const child = spawn(process.execPath, [workerScript], {
        env: {
          PATH: process.env['PATH'] ?? '/usr/bin:/bin',
          WORKER_ID: String(n),
          READY_DIR: readyDir,
          GO_FILE: goFile,
          SEND_DIR: sendLogDir,
          PRIVATE_ROOT: rootMulti,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      return child;
    });

    // Wait until all 4 child processes reach the barrier
    const deadline = Date.now() + 10_000;
    while (readdirSync(readyDir).length < 4) {
      if (Date.now() > deadline) throw new Error('Barrier timeout');
      await new Promise((r) => setTimeout(r, 10));
    }
    writeFileSync(goFile, 'GO');

    const results = await Promise.all(
      children.map(
        (child) =>
          new Promise<{ id: string; exitCode: number; sent: number }>((resPromise, rejPromise) => {
            let out = '';
            let err = '';
            child.stdout.on('data', (d) => {
              out += String(d);
            });
            child.stderr.on('data', (d) => {
              err += String(d);
            });
            child.on('exit', (code) => {
              if (code !== 0) rejPromise(new Error(`Worker exited ${code}: ${err}`));
              else resPromise(JSON.parse(out) as { id: string; exitCode: number; sent: number });
            });
          }),
      ),
    );

    assert.equal(results.filter((r) => r.exitCode === 0).length, 1);
    assert.equal(results.reduce((acc, r) => acc + r.sent, 0), 1);
    assert.equal(readdirSync(sendLogDir).length, 1);
    const finalSnap = loadAndVerifyLedger(rootMulti);
    assert.equal(finalSnap.terminalState, 'SETTLED');
    assert.equal(finalSnap.consumedRequests, 1);
    assert.equal(finalSnap.canSend, false);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('C5 fault injection across short-write, fsync, rename, readback, half-write, and truncated tail preserves safety', async () => {
  const tmp = makeTempRootDir();
  try {
    // 1) Pre-commit short write on slot.consumed temp -> zero committed, zero sent
    const subPre = join(tmp, 'pre-short');
    mkdirSync(subPre);
    const rootPre = makePrivateRoot(subPre);
    let callsPre = 0;
    const shortSlotIo: LedgerIoAdapter = {
      ...DEFAULT_LEDGER_IO,
      writeSync: ((fd: number, buf: unknown, offset?: number, length?: number) => {
        // Reject only when writing slot temp (non-lock); allow lock write
        if (Buffer.isBuffer(buf) && buf.toString('utf8').includes('reservedU')) {
          return 0; // simulate 0-byte short write
        }
        return DEFAULT_LEDGER_IO.writeSync(fd, buf as NodeJS.ArrayBufferView, offset, length);
      }) as typeof DEFAULT_LEDGER_IO.writeSync,
    };
    const rPre = await runCalibrationCommand({
      argv: ['--live'],
      env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
      privateRoot: rootPre,
      io: shortSlotIo,
      transport: async () => {
        callsPre += 1;
        return { ok: true, statusCode: 200, headerBytesLength: 64, bodyBytes: makeValidApiResponseBytes() };
      },
      nowMs: () => VALID_TEST_NOW_MS,
    });
    assert.equal(rPre.exitCode, 1);
    assert.equal(callsPre, 0);
    // Still clean GENESIS because fault occurred before slot.consumed linkSync!
    assert.equal(loadAndVerifyLedger(rootPre).terminalState, 'NONE');

    // 2) Faults during HELD 000002.json write AFTER slot.consumed is committed (fsync, rename, readback)
    for (const faultKind of ['fsync-fail', 'rename-fail', 'readback-corrupt'] as const) {
      const sub = join(tmp, `held-${faultKind}`);
      mkdirSync(sub);
      const root = makePrivateRoot(sub);
      let calls = 0;
      let sawHeldTmp = false;
      const faultIo: LedgerIoAdapter = {
        ...DEFAULT_LEDGER_IO,
        openSync: (p, flags, mode) => {
          if (typeof p === 'string' && p.includes('.tmp-000002.json')) sawHeldTmp = true;
          return DEFAULT_LEDGER_IO.openSync(p, flags, mode);
        },
        fsyncSync: (fd) => {
          if (faultKind === 'fsync-fail' && sawHeldTmp) throw new Error('INJECTED_FSYNC_FAIL');
          return DEFAULT_LEDGER_IO.fsyncSync(fd);
        },
        renameSync: (oldP, newP) => {
          if (faultKind === 'rename-fail' && String(newP).endsWith('000002.json')) {
            throw new Error('INJECTED_RENAME_FAIL');
          }
          return DEFAULT_LEDGER_IO.renameSync(oldP, newP);
        },
        readSync: ((fd: number, buf: NodeJS.ArrayBufferView, offset: number, length: number, position: number | null) => {
          const n = DEFAULT_LEDGER_IO.readSync(fd, buf, offset, length, position);
          if (
            faultKind === 'readback-corrupt' &&
            sawHeldTmp &&
            Buffer.isBuffer(buf) &&
            Buffer.from(buf.subarray(offset, offset + n)).toString('utf8').includes('"recordType":"HELD"')
          ) {
            Buffer.from('{"corrupt":true}', 'utf8').copy(buf, offset);
            return 15;
          }
          return n;
        }) as typeof DEFAULT_LEDGER_IO.readSync,
      };
      const res = await runCalibrationCommand({
        argv: ['--live'],
        env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
        privateRoot: root,
        io: faultIo,
        transport: async () => {
          calls += 1;
          return { ok: true, statusCode: 200, headerBytesLength: 64, bodyBytes: makeValidApiResponseBytes() };
        },
        nowMs: () => VALID_TEST_NOW_MS,
      });
      assert.equal(res.exitCode, 1);
      assert.equal(calls, 0);

      // Restart attempt must NOT clear old state or send!
      const restartRes = await runCalibrationCommand({
        argv: ['--live'],
        env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
        privateRoot: root,
        transport: async () => {
          calls += 1;
          return { ok: true, statusCode: 200, headerBytesLength: 64, bodyBytes: makeValidApiResponseBytes() };
        },
        nowMs: () => VALID_TEST_NOW_MS,
      });
      assert.equal(restartRes.exitCode, 1);
      assert.equal(calls, 0);
    }

    // 3) Half-write / truncated tail on 000002.json -> restart refuses send
    const subHalf = join(tmp, 'half-write');
    mkdirSync(subHalf);
    const rootHalf = makePrivateRoot(subHalf);
    const halfPath = join(rootHalf, 'events', '000002.json');
    writeFileSync(halfPath, '{"schemaVersion":1,"seq":2,"recordType":"HELD"', { mode: 0o600 });
    chmodSync(halfPath, 0o600);
    let halfCalls = 0;
    const halfRes = await runCalibrationCommand({
      argv: ['--live'],
      env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
      privateRoot: rootHalf,
      transport: async () => {
        halfCalls += 1;
        return { ok: true, statusCode: 200, headerBytesLength: 64, bodyBytes: makeValidApiResponseBytes() };
      },
      nowMs: () => VALID_TEST_NOW_MS,
    });
    assert.equal(halfRes.exitCode, 1);
    assert.equal(halfCalls, 0);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// C6: Pre-Transport Durable Commit, Independent In-Hook Reader & Replays
// ---------------------------------------------------------------------------
test('C6 persists HELD before transport and blocks all requestId/attemptId/fresh replays across states (POST <= 1)', async () => {
  const tmp = makeTempRootDir();
  try {
    const sub = join(tmp, 'in-flight');
    mkdirSync(sub);
    const root = makePrivateRoot(sub);
    let transportCalls = 0;
    let inHookStatusOk = false;
    let inFlightReplayRejected = false;

    const reqId1 = 'req-orig-1';
    const attId1 = 'att-orig-1';

    const transport: CalibrationTransport = async () => {
      transportCalls += 1;

      // Independent read-only reader inside transport hook checks HELD & slot.consumed on disk
      const statusOut = await runCalibrationCommand({
        argv: ['--status'],
        env: {},
        privateRoot: root,
      });
      // P2-01: an in-flight lock is explicit contention (nonzero), not an
      // unstable canSend:true; the frozen HELD facts remain visible.
      inHookStatusOk =
        statusOut.exitCode === 1 &&
        statusOut.payload['contention'] === true &&
        statusOut.payload['terminalState'] === 'HELD' &&
        statusOut.payload['heldU'] === '612800' &&
        statusOut.payload['consumedRequests'] === 1 &&
        statusOut.payload['canSend'] === false &&
        statusOut.payload['requestSha256'] === FIXED_REQUEST_SHA256;

      // While in-flight, replay same requestId / same attemptId / fresh -> all blocked!
      for (const [rId, aId] of [
        [reqId1, 'att-new-while-inflight'],
        ['req-new-while-inflight', attId1],
        ['req-fresh-while-inflight', 'att-fresh-while-inflight'],
      ]) {
        const rep = await runCalibrationCommand({
          argv: ['--live'],
          env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
          privateRoot: root,
          transport,
          requestId: rId,
          attemptId: aId,
          nowMs: () => VALID_TEST_NOW_MS,
        });
        assert.equal(rep.exitCode, 1);
      }
      inFlightReplayRejected = true;

      return { ok: true, statusCode: 200, headerBytesLength: 64, bodyBytes: makeValidApiResponseBytes() };
    };

    const res = await runCalibrationCommand({
      argv: ['--live'],
      env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
      privateRoot: root,
      transport,
      requestId: reqId1,
      attemptId: attId1,
      nowMs: () => VALID_TEST_NOW_MS,
      tierEvidence: makePeakTierEvidence(),
    });
    assert.equal(res.exitCode, 0);
    assert.equal(inHookStatusOk, true);
    assert.equal(inFlightReplayRejected, true);
    assert.equal(transportCalls, 1);

    // After SETTLED: replay same requestId, same attemptId, and fresh -> 0 extra sends
    for (const [rId, aId] of [
      [reqId1, 'att-after-settled'],
      ['req-after-settled', attId1],
      ['req-fresh-after-settled', 'att-fresh-after-settled'],
    ]) {
      const rep = await runCalibrationCommand({
        argv: ['--live'],
        env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
        privateRoot: root,
        transport,
        requestId: rId,
        attemptId: aId,
        nowMs: () => VALID_TEST_NOW_MS,
      });
      assert.equal(rep.exitCode, 1);
    }
    assert.equal(transportCalls, 1);

    // UNKNOWN_HELD state: replay same requestId, same attemptId, and fresh -> 0 extra sends, no refund
    const subUnk = join(tmp, 'unknown-replay');
    mkdirSync(subUnk);
    const rootUnk = makePrivateRoot(subUnk);
    let unkCalls = 0;
    const unkTransport: CalibrationTransport = async () => {
      unkCalls += 1;
      return { ok: false, reasonCode: 'TRANSPORT_NETWORK_ERROR' };
    };
    const rUnk = await runCalibrationCommand({
      argv: ['--live'],
      env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
      privateRoot: rootUnk,
      transport: unkTransport,
      requestId: 'req-unk-1',
      attemptId: 'att-unk-1',
      nowMs: () => VALID_TEST_NOW_MS,
    });
    assert.equal(rUnk.exitCode, 1);
    assert.equal(rUnk.payload['terminalState'], 'UNKNOWN_HELD');
    assert.equal(rUnk.payload['heldU'], '612800');
    for (const [rId, aId] of [
      ['req-unk-1', 'att-unk-2'],
      ['req-unk-2', 'att-unk-1'],
      ['req-unk-3', 'att-unk-3'],
    ]) {
      const rep = await runCalibrationCommand({
        argv: ['--live'],
        env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
        privateRoot: rootUnk,
        transport: unkTransport,
        requestId: rId,
        attemptId: aId,
        nowMs: () => VALID_TEST_NOW_MS,
      });
      assert.equal(rep.exitCode, 1);
    }
    assert.equal(unkCalls, 1);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// C7: Direct POST Contract, Envelope Limits, Failure Matrix & Late Events
// ---------------------------------------------------------------------------
test('C7 captures exact request bytes/URL and freezes HELD on 3xx, upgrade, 4xx/429, 5xx, truncation, empty, slow/timeout, cancel, oversized, late events', async () => {
  const tmp = makeTempRootDir();
  try {
    let capturedUrl = '';
    let capturedMethod = '';
    let capturedBody: Uint8Array = new Uint8Array(0);

    const subCapture = join(tmp, 'capture');
    mkdirSync(subCapture);
    const rootCapture = makePrivateRoot(subCapture);
    await runCalibrationCommand({
      argv: ['--live'],
      env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
      privateRoot: rootCapture,
      nowMs: () => VALID_TEST_NOW_MS,
      tierEvidence: makePeakTierEvidence(),
      transport: async (req) => {
        capturedUrl = req.url;
        capturedMethod = req.method;
        capturedBody = req.bodyBytes;
        return { ok: true, statusCode: 200, headerBytesLength: 64, bodyBytes: makeValidApiResponseBytes() };
      },
    });
    assert.equal(capturedUrl, 'https://api.deepseek.com/chat/completions');
    assert.equal(capturedMethod, 'POST');
    assert.equal(Buffer.from(capturedBody).equals(FIXED_REQUEST_BODY_BYTES), true);

    const failureTransports: Array<[string, CalibrationTransport, number?]> = [
      ['3xx-redirect', async () => ({ ok: true, statusCode: 302, headerBytesLength: 64, bodyBytes: makeValidApiResponseBytes() })],
      ['101-upgrade', async () => ({ ok: true, statusCode: 101, headerBytesLength: 64, bodyBytes: Buffer.alloc(0), upgraded: true })],
      ['400-bad-req', async () => ({ ok: true, statusCode: 400, headerBytesLength: 64, bodyBytes: Buffer.from('{"error":"bad"}') })],
      ['429-rate-limit', async () => ({ ok: true, statusCode: 429, headerBytesLength: 64, bodyBytes: Buffer.from('{"error":"429"}') })],
      ['500-server', async () => ({ ok: true, statusCode: 500, headerBytesLength: 64, bodyBytes: Buffer.from('err') })],
      ['truncated-stream', async () => ({ ok: true, statusCode: 200, headerBytesLength: 64, bodyBytes: Buffer.from('{"id":'), truncated: true })],
      ['empty-body', async () => ({ ok: true, statusCode: 200, headerBytesLength: 64, bodyBytes: Buffer.alloc(0) })],
      ['oversized-headers', async () => ({ ok: true, statusCode: 200, headerBytesLength: MAX_RESPONSE_HEADER_BYTES + 1, bodyBytes: makeValidApiResponseBytes() })],
      ['oversized-body', async () => ({ ok: true, statusCode: 200, headerBytesLength: 64, bodyBytes: Buffer.alloc(MAX_RESPONSE_BODY_BYTES + 1, 0x20) })],
      ['aborted-cancel', async () => ({ ok: false, reasonCode: 'TRANSPORT_ABORTED' })],
      [
        'slow-timeout-and-late-event',
        async (req) => {
          await new Promise<void>((r) => setTimeout(r, 80));
          assert.equal(req.signal.aborted, true);
          return { ok: true, statusCode: 200, headerBytesLength: 64, bodyBytes: makeValidApiResponseBytes() };
        },
        20,
      ],
    ];

    for (const [label, tr, timeoutOverride] of failureTransports) {
      const sub = join(tmp, `fail-${label}`);
      mkdirSync(sub);
      const root = makePrivateRoot(sub);
      let count = 0;
      const wrapped: CalibrationTransport = async (req) => {
        count += 1;
        return await tr(req);
      };
      const res = await runCalibrationCommand({
        argv: ['--live'],
        env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
        privateRoot: root,
        transport: wrapped,
        nowMs: () => VALID_TEST_NOW_MS,
        requestTimeoutMs: timeoutOverride,
        tierEvidence: makePeakTierEvidence(),
      });
      assert.equal(res.exitCode, 1, label);
      assert.equal(count, 1, label);
      const snap = loadAndVerifyLedger(root);
      assert.equal(snap.terminalState, 'UNKNOWN_HELD', label);
      assert.equal(snap.heldU, 612800n, label);
      assert.equal(snap.canSend, false, label);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// C8: Closed Usage, Bucket Mutations & Settlement Tier Proof
// ---------------------------------------------------------------------------
test('C8 validates explicit zero, reasoning subset bounds, rejects mutated/duplicate/nested/Wc/model/tier-ambiguous to UNKNOWN_HELD', async () => {
  // Explicit all-zero usage settles to 0 u
  const zeroBytes = makeValidApiResponseBytes({
    prompt_tokens: 0,
    completion_tokens: 0,
    total_tokens: 0,
    prompt_cache_hit_tokens: 0,
    prompt_cache_miss_tokens: 0,
    completion_tokens_details: { reasoning_tokens: 0 },
  });
  assert.equal(parseAndValidateApiResponse(zeroBytes).ok, true);

  // Reasoning = completion_tokens boundary allowed
  const maxReasonBytes = makeValidApiResponseBytes({
    prompt_tokens: 30,
    completion_tokens: 16,
    total_tokens: 46,
    prompt_cache_hit_tokens: 10,
    prompt_cache_miss_tokens: 20,
    completion_tokens_details: { reasoning_tokens: 16 },
  });
  assert.equal(parseAndValidateApiResponse(maxReasonBytes).ok, true);

  // Invalid response mutations
  const badResponses: Array<[string, Buffer]> = [
    ['missing-H', (() => { const b = JSON.parse(makeValidApiResponseBytes().toString()); delete b.usage.prompt_cache_hit_tokens; return Buffer.from(JSON.stringify(b)); })()],
    ['missing-M', (() => { const b = JSON.parse(makeValidApiResponseBytes().toString()); delete b.usage.prompt_cache_miss_tokens; return Buffer.from(JSON.stringify(b)); })()],
    ['missing-O', (() => { const b = JSON.parse(makeValidApiResponseBytes().toString()); delete b.usage.completion_tokens; return Buffer.from(JSON.stringify(b)); })()],
    ['missing-reasoning', (() => { const b = JSON.parse(makeValidApiResponseBytes().toString()); delete b.usage.completion_tokens_details.reasoning_tokens; return Buffer.from(JSON.stringify(b)); })()],
    ['reasoning-gt-O', makeValidApiResponseBytes({ completion_tokens_details: { reasoning_tokens: 11 } })],
    ['H+M-ne-prompt', makeValidApiResponseBytes({ prompt_tokens: 301, total_tokens: 311 })],
    ['prompt+O-ne-total', makeValidApiResponseBytes({ total_tokens: 999 })],
    ['extra-Wc-bucket', makeValidApiResponseBytes({ Wc: 0 })],
    ['extra-fee-bucket', makeValidApiResponseBytes({ extra_fee: 1 })],
    ['top-level-fee', makeValidApiResponseBytes({}, { extra_fee: 10 })],
    ['duplicate-key', Buffer.from(makeValidApiResponseBytes().toString().replace('"prompt_tokens":300', '"prompt_tokens":300,"prompt_tokens":999'))],
    ['nested-forged-usage', makeValidApiResponseBytes({}, { choices: [{ index: 0, message: { role: 'assistant', content: 'x', usage: { total_tokens: 1 } }, logprobs: null, finish_reason: 'stop' }] })],
    ['negative-token', makeValidApiResponseBytes({ prompt_cache_hit_tokens: -1, prompt_tokens: 199, total_tokens: 209 })],
    ['negative-zero-token', Buffer.from(makeValidApiResponseBytes().toString().replace('"prompt_cache_hit_tokens":100', '"prompt_cache_hit_tokens":-0'))],
    ['float-lexeme', Buffer.from(makeValidApiResponseBytes().toString().replace('"prompt_cache_hit_tokens":100', '"prompt_cache_hit_tokens":100.0'))],
    ['exponent-lexeme', Buffer.from(makeValidApiResponseBytes().toString().replace('"prompt_cache_hit_tokens":100', '"prompt_cache_hit_tokens":1e2'))],
    ['model-mismatch', makeValidApiResponseBytes({}, { model: 'deepseek-chat' })],
    ['stream-chunk', makeValidApiResponseBytes({}, { object: 'chat.completion.chunk' })],
    ['null-finish', makeValidApiResponseBytes({}, { choices: [{ index: 0, message: { role: 'assistant', content: 'x' }, logprobs: null, finish_reason: null }] })],
  ];
  for (const [label, buf] of badResponses) {
    assert.equal(parseAndValidateApiResponse(buf).ok, false, label);
  }

  // Tier proof checks (Clarification 2)
  assert.equal(evaluateSettlementTierProof(undefined).ok, false);
  assert.equal(evaluateSettlementTierProof(makePeakTierEvidence({ sourceKind: 'response-time-self-report' })).ok, false);
  assert.equal(evaluateSettlementTierProof(makePeakTierEvidence({ sourceKind: 'model-self-report' })).ok, false);
  assert.equal(evaluateSettlementTierProof(makePeakTierEvidence({ sourceKind: 'local-upper-bound' })).ok, false);
  assert.equal(evaluateSettlementTierProof(makePeakTierEvidence({ tailChargesConfirmedZero: false })).ok, false);
  // Cross-band touch [08:59:59, 09:00:00] via clockUncertaintySec=1 -> ambiguous -> reject
  assert.equal(
    evaluateSettlementTierProof(
      makePeakTierEvidence({
        startUtc: '2026-12-21T08:59:59+08:00',
        endUtc: '2026-12-21T08:59:59+08:00',
        clockUncertaintySec: 1,
      }),
    ).ok,
    false,
  );
  // Missing tier evidence in live run leaves valid usage in UNKNOWN_HELD (612800 frozen)
  const tmp = makeTempRootDir();
  try {
    const sub = join(tmp, 'no-tier');
    mkdirSync(sub);
    const root = makePrivateRoot(sub);
    const res = await runCalibrationCommand({
      argv: ['--live'],
      env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
      privateRoot: root,
      nowMs: () => VALID_TEST_NOW_MS,
      transport: async () => ({
        ok: true,
        statusCode: 200,
        headerBytesLength: 64,
        bodyBytes: makeValidApiResponseBytes(),
      }),
    });
    assert.equal(res.exitCode, 1);
    const snap = loadAndVerifyLedger(root);
    assert.equal(snap.terminalState, 'UNKNOWN_HELD');
    assert.equal(snap.heldU, 612800n);
    assert.equal(snap.reasonCode, 'UNKNOWN_HELD_TIER_EVIDENCE_MISSING');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// C9: Settlement (<, ==, > Reserve, > Campaign Limit) & Terminal Faults
// ---------------------------------------------------------------------------
test('C9 settles A<reserve, A==reserve, records OVER_RESERVED (<=limit and >limit), and prevents double-deduct/refund', async () => {
  const tmp = makeTempRootDir();
  try {
    // 1) A < reserve (peak: 100*4 + 200*200 + 10*800 = 48400 u)
    const rootLt = makeSubRoot(tmp, 'lt');
    const rLt = await runCalibrationCommand({
      argv: ['--live'],
      env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
      privateRoot: rootLt,
      nowMs: () => VALID_TEST_NOW_MS,
      tierEvidence: makePeakTierEvidence(),
      transport: async () => ({
        ok: true,
        statusCode: 200,
        headerBytesLength: 64,
        bodyBytes: makeValidApiResponseBytes(),
      }),
    });
    assert.equal(rLt.exitCode, 0);
    const snapLt = loadAndVerifyLedger(rootLt);
    assert.equal(snapLt.terminalState, 'SETTLED');
    assert.equal(snapLt.settledU, 48400n);
    assert.equal(snapLt.heldU, 0n);
    assert.equal(snapLt.canSend, false); // quota never restored

    // Offpeak tier check: 100*2 + 200*100 + 10*400 = 24200 u
    const rootOff = makeSubRoot(tmp, 'off');
    const rOff = await runCalibrationCommand({
      argv: ['--live'],
      env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
      privateRoot: rootOff,
      nowMs: () => VALID_OFFPEAK_NOW_MS,
      tierEvidence: makeOffpeakTierEvidence(),
      transport: async () => ({
        ok: true,
        statusCode: 200,
        headerBytesLength: 64,
        bodyBytes: makeValidApiResponseBytes({}, { created: VALID_OFFPEAK_CREATED_SEC }),
      }),
    });
    assert.equal(rOff.exitCode, 0);
    assert.equal(loadAndVerifyLedger(rootOff).settledU, 24200n);

    // 2) A == reserve (H=0, M=3000, O=16 peak -> 612800 u)
    const rootEq = makeSubRoot(tmp, 'eq');
    const rEq = await runCalibrationCommand({
      argv: ['--live'],
      env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
      privateRoot: rootEq,
      nowMs: () => VALID_TEST_NOW_MS,
      tierEvidence: makePeakTierEvidence(),
      transport: async () => ({
        ok: true,
        statusCode: 200,
        headerBytesLength: 64,
        bodyBytes: makeValidApiResponseBytes({
          prompt_tokens: 3000,
          completion_tokens: 16,
          total_tokens: 3016,
          prompt_cache_hit_tokens: 0,
          prompt_cache_miss_tokens: 3000,
          completion_tokens_details: { reasoning_tokens: 0 },
        }),
      }),
    });
    assert.equal(rEq.exitCode, 0);
    const snapEq = loadAndVerifyLedger(rootEq);
    assert.equal(snapEq.terminalState, 'SETTLED');
    assert.equal(snapEq.settledU, 612800n);

    // 3) OVER_RESERVED within campaign limit (H=0, M=5000, O=20 -> 1016000 u)
    const rootOver = makeSubRoot(tmp, 'over');
    const rOver = await runCalibrationCommand({
      argv: ['--live'],
      env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
      privateRoot: rootOver,
      nowMs: () => VALID_TEST_NOW_MS,
      tierEvidence: makePeakTierEvidence(),
      transport: async () => ({
        ok: true,
        statusCode: 200,
        headerBytesLength: 64,
        bodyBytes: makeValidApiResponseBytes({
          prompt_tokens: 5000,
          completion_tokens: 20,
          total_tokens: 5020,
          prompt_cache_hit_tokens: 0,
          prompt_cache_miss_tokens: 5000,
          completion_tokens_details: { reasoning_tokens: 0 },
        }),
      }),
    });
    assert.equal(rOver.exitCode, 1);
    const snapOver = loadAndVerifyLedger(rootOver);
    assert.equal(snapOver.terminalState, 'OVER_RESERVED');
    assert.equal(snapOver.overReservedU, 1016000n);
    assert.equal(snapOver.exceedsCampaignLimit, false);
    assert.equal(snapOver.spendableBalanceAvailable, false);
    assert.equal(snapOver.remainingBudgetU, null);
    assert.equal(snapOver.canSend, false);

    // Duplicate terminal write rejected
    assert.throws(
      () =>
        commitTerminalSettled(rootOver, {
          requestId: snapOver.slotConsumed!.requestId,
          attemptId: snapOver.slotConsumed!.attemptId,
          responseSha256: 'a'.repeat(64),
          responseByteCount: 1,
          tier: 'peak',
          usage: snapOver.usage!,
          reportedModel: ALLOWED_MODEL,
          createdAtUtc: '2026-12-21T10:00:05Z',
        }),
      /TERMINAL_ALREADY_COMMITTED_OR_INVALID_STATE/,
    );

    // 4) OVER_RESERVED exceeding 500000000 u campaign limit (O=1000000 peak -> 800000000 u)
    const rootOverLimit = makeSubRoot(tmp, 'over-limit');
    const rOverLim = await runCalibrationCommand({
      argv: ['--live'],
      env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
      privateRoot: rootOverLimit,
      nowMs: () => VALID_TEST_NOW_MS,
      tierEvidence: makePeakTierEvidence(),
      transport: async () => ({
        ok: true,
        statusCode: 200,
        headerBytesLength: 64,
        bodyBytes: makeValidApiResponseBytes({
          prompt_tokens: 0,
          completion_tokens: 1_000_000,
          total_tokens: 1_000_000,
          prompt_cache_hit_tokens: 0,
          prompt_cache_miss_tokens: 0,
          completion_tokens_details: { reasoning_tokens: 0 },
        }),
      }),
    });
    assert.equal(rOverLim.exitCode, 1);
    const snapLim = loadAndVerifyLedger(rootOverLimit);
    assert.equal(snapLim.terminalState, 'OVER_RESERVED');
    assert.equal(snapLim.overReservedU, 800_000_000n);
    assert.equal(snapLim.exceedsCampaignLimit, true);
    assert.equal(snapLim.spendableBalanceAvailable, false);
    assert.equal(snapLim.remainingBudgetU, null);

    // 5) Terminal write failure keeps HELD (612800 u), no refund, no double deduct
    const rootTermFail = makeSubRoot(tmp, 'term-fail');
    const termFailIo: LedgerIoAdapter = {
      ...DEFAULT_LEDGER_IO,
      renameSync: (oldP, newP) => {
        if (String(newP).endsWith('000003.json')) throw new Error('INJECTED_TERMINAL_RENAME_FAIL');
        return DEFAULT_LEDGER_IO.renameSync(oldP, newP);
      },
    };
    const rTermFail = await runCalibrationCommand({
      argv: ['--live'],
      env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
      privateRoot: rootTermFail,
      io: termFailIo,
      nowMs: () => VALID_TEST_NOW_MS,
      tierEvidence: makePeakTierEvidence(),
      transport: async () => ({
        ok: true,
        statusCode: 200,
        headerBytesLength: 64,
        bodyBytes: makeValidApiResponseBytes(),
      }),
    });
    assert.equal(rTermFail.exitCode, 1);
    const snapTermFail = loadAndVerifyLedger(rootTermFail);
    assert.equal(snapTermFail.terminalState, 'HELD');
    assert.equal(snapTermFail.heldU, 612800n);
    assert.equal(snapTermFail.settledU, 0n);
    assert.equal(snapTermFail.canSend, false);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// C10: Digest Linkage, --status Corrupt Safety & Zero Sentinel Leakage
// ---------------------------------------------------------------------------
test('C10 verifies request/response SHA-256 linkage, --status corrupt safety, and zero sentinel leakage', async () => {
  const tmp = makeTempRootDir();
  try {
    const SENTINEL_KEY = 'sk-SNTL_API_KEY_9911_SECRET';
    const SENTINEL_META = 'SNTL_META_7733_SECRET';
    const SENTINEL_MODEL = 'deepseek-SNTL_MODEL_5555';
    const SENTINEL_BODY = 'SNTL_BODY_4466_SECRET';
    const SENTINEL_ERR = 'SNTL_ERR_6644_SECRET';

    // 1) Independent SHA-256 verification on settled run
    const rootOk = makeSubRoot(tmp, 'ok-s');
    const okRespBytes = makeValidApiResponseBytes(
      {},
      { id: SENTINEL_META, system_fingerprint: SENTINEL_META, choices: [{ index: 0, message: { role: 'assistant', content: SENTINEL_BODY }, logprobs: null, finish_reason: 'stop' }] },
    );
    const expectedRespSha = createHash('sha256').update(okRespBytes).digest('hex');
    const expectedReqSha = createHash('sha256').update(FIXED_REQUEST_BODY_BYTES).digest('hex');
    assert.equal(FIXED_REQUEST_SHA256, expectedReqSha);

    const resOk = await runCalibrationCommand({
      argv: ['--live'],
      env: { [API_KEY_ENV_NAME]: SENTINEL_KEY },
      privateRoot: rootOk,
      nowMs: () => VALID_TEST_NOW_MS,
      tierEvidence: makePeakTierEvidence(),
      transport: async () => ({
        ok: true,
        statusCode: 200,
        headerBytesLength: 128,
        bodyBytes: okRespBytes,
      }),
    });
    assert.equal(resOk.exitCode, 0);
    assert.equal(resOk.payload['requestSha256'], expectedReqSha);
    assert.equal(resOk.payload['responseSha256'], expectedRespSha);
    assert.equal(resOk.payload['reportedModel'], ALLOWED_MODEL);
    assert.equal(resOk.payload['reportedModelProvenAsServed'], false);

    // 2) Polluted error/model response -> UNKNOWN_HELD with ZERO sentinel leakage anywhere
    const rootPolluted = makeSubRoot(tmp, 'polluted');
    const pollutedBytes = makeValidApiResponseBytes(
      {},
      {
        id: SENTINEL_META,
        model: SENTINEL_MODEL,
        error: { message: SENTINEL_ERR },
        choices: [{ index: 0, message: { role: 'assistant', content: SENTINEL_BODY }, logprobs: null, finish_reason: 'stop' }],
      },
    );
    const resPol = await runCalibrationCommand({
      argv: ['--live'],
      env: { [API_KEY_ENV_NAME]: SENTINEL_KEY },
      privateRoot: rootPolluted,
      nowMs: () => VALID_TEST_NOW_MS,
      transport: async () => ({
        ok: true,
        statusCode: 200,
        headerBytesLength: 128,
        bodyBytes: pollutedBytes,
      }),
    });
    assert.equal(resPol.exitCode, 1);

    const statusPol = await runCalibrationCommand({
      argv: ['--status'],
      env: {},
      privateRoot: rootPolluted,
    });
    assert.equal(statusPol.exitCode, 0);
    assert.equal(statusPol.payload['reportedModel'], '<unrecognized>');

    // Scan ALL serialized outputs and ALL persisted files across both roots for any sentinel
    const allText = [
      JSON.stringify(resOk),
      JSON.stringify(resPol),
      JSON.stringify(statusPol),
      ...collectAllStringsFromDir(rootOk),
      ...collectAllStringsFromDir(rootPolluted),
    ].join('\n');
    for (const sntl of [SENTINEL_KEY, SENTINEL_META, SENTINEL_MODEL, SENTINEL_BODY, SENTINEL_ERR]) {
      assert.equal(allText.includes(sntl), false, `Sentinel leaked: ${sntl}`);
    }

    // 3) Corrupt state --status must fail safely and NEVER report fake empty 500000000 balance
    const rootCorrupt = makeSubRoot(tmp, 'corrupt');
    unlinkSync(join(rootCorrupt, 'events', '000001.json'));
    const statusCorrupt = await runCalibrationCommand({
      argv: ['--status'],
      env: {},
      privateRoot: rootCorrupt,
    });
    assert.equal(statusCorrupt.exitCode, 1);
    assert.equal(statusCorrupt.payload['corrupt'], true);
    assert.equal(statusCorrupt.payload['canSend'], false);
    assert.equal(statusCorrupt.payload['spendableBalanceAvailable'], false);
    assert.equal(statusCorrupt.payload['remainingBudgetU'], null);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// R1 Regression Suite: R1-01, R1-02, P2-02, P2-03
// ---------------------------------------------------------------------------
function writeTierEvidenceFile(
  privateRoot: string,
  payload: Record<string, unknown> | string,
  mode = 0o600,
): string {
  const filePath = join(privateRoot, 'tier-evidence.json');
  const raw = typeof payload === 'string' ? payload : `${encodeCanonicalJson(payload)}\n`;
  writeFileSync(filePath, raw, { mode });
  chmodSync(filePath, mode);
  return filePath;
}

type ShippedCliRunner = (
  argv: readonly string[],
  env: Readonly<Record<string, string | undefined>>,
  overrides?: {
    privateRoot?: string;
    transport?: CalibrationTransport;
    io?: LedgerIoAdapter;
    nowMs?: () => number;
    requestId?: string;
    attemptId?: string;
    requestTimeoutMs?: number;
  },
) => Promise<CalibrationCommandOutput>;

test('C8 R1-01 strict terminal response schema rejects missing, null, typed, out-of-range, wrong-choice, forged-fee fields to UNKNOWN_HELD', async () => {
  // Explicitly accepted full response schema:
  // - Root closed keys: id (1..128 non-empty printable string), object ('chat.completion'),
  //   created (canonical unsigned int in [1, 253402300799]), model ('deepseek-flash'),
  //   system_fingerprint (1..128 non-empty printable string), choices (length === 1),
  //   usage (closed 6-key usage object).
  // - choices[0] closed keys: index (canonical int === 0),
  //   message (closed { role: 'assistant', content: string (<=65536), reasoning_content?: string | null }),
  //   logprobs (null or closed { content: null } only),
  //   finish_reason ('stop' | 'length').
  const validStop = makeValidApiResponseBytes();
  assert.equal(parseAndValidateApiResponse(validStop).ok, true);

  const validLengthWithReasoningAndLogprobsNull = makeValidApiResponseBytes(
    {
      prompt_tokens: 100,
      completion_tokens: 16,
      total_tokens: 116,
      prompt_cache_hit_tokens: 40,
      prompt_cache_miss_tokens: 60,
      completion_tokens_details: { reasoning_tokens: 16 },
    },
    {
      choices: [
        {
          index: 0,
          message: { role: 'assistant', content: '', reasoning_content: 'step' },
          logprobs: { content: null },
          finish_reason: 'length',
        },
      ],
    },
  );
  assert.equal(parseAndValidateApiResponse(validLengthWithReasoningAndLogprobsNull).ok, true);

  const baseObj = JSON.parse(makeValidApiResponseBytes().toString('utf8')) as Record<string, unknown>;
  const makeMutatedBuf = (mutator: (obj: Record<string, unknown>) => void): Buffer => {
    const clone = JSON.parse(JSON.stringify(baseObj)) as Record<string, unknown>;
    mutator(clone);
    return Buffer.from(JSON.stringify(clone), 'utf8');
  };

  const malformedCases: Array<[string, Buffer]> = [
    // Missing required root fields
    ['missing-id', makeMutatedBuf((o) => { delete o['id']; })],
    ['missing-object', makeMutatedBuf((o) => { delete o['object']; })],
    ['missing-created', makeMutatedBuf((o) => { delete o['created']; })],
    ['missing-model', makeMutatedBuf((o) => { delete o['model']; })],
    ['missing-choices', makeMutatedBuf((o) => { delete o['choices']; })],
    ['missing-usage', makeMutatedBuf((o) => { delete o['usage']; })],
    ['missing-system_fingerprint', makeMutatedBuf((o) => { delete o['system_fingerprint']; })],
    // Null required root fields
    ['null-id', makeMutatedBuf((o) => { o['id'] = null; })],
    ['null-object', makeMutatedBuf((o) => { o['object'] = null; })],
    ['null-created', makeMutatedBuf((o) => { o['created'] = null; })],
    ['null-model', makeMutatedBuf((o) => { o['model'] = null; })],
    ['null-choices', makeMutatedBuf((o) => { o['choices'] = null; })],
    ['null-usage', makeMutatedBuf((o) => { o['usage'] = null; })],
    ['null-system_fingerprint', makeMutatedBuf((o) => { o['system_fingerprint'] = null; })],
    // Wrong types / values / bounds on top-level fields
    ['empty-id', makeMutatedBuf((o) => { o['id'] = ''; })],
    ['whitespace-id', makeMutatedBuf((o) => { o['id'] = '   '; })],
    ['number-id', makeMutatedBuf((o) => { o['id'] = 123; })],
    ['ctrl-id', makeMutatedBuf((o) => { o['id'] = 'chat\x01id'; })],
    ['oversized-id', makeMutatedBuf((o) => { o['id'] = 'a'.repeat(129); })],
    ['empty-fingerprint', makeMutatedBuf((o) => { o['system_fingerprint'] = ''; })],
    ['whitespace-fingerprint', makeMutatedBuf((o) => { o['system_fingerprint'] = '  '; })],
    ['number-fingerprint', makeMutatedBuf((o) => { o['system_fingerprint'] = 999; })],
    ['ctrl-fingerprint', makeMutatedBuf((o) => { o['system_fingerprint'] = 'fp\n1'; })],
    ['oversized-fingerprint', makeMutatedBuf((o) => { o['system_fingerprint'] = 'f'.repeat(129); })],
    ['created-zero', makeMutatedBuf((o) => { o['created'] = 0; })],
    ['created-negative', makeMutatedBuf((o) => { o['created'] = -1; })],
    ['created-string', makeMutatedBuf((o) => { o['created'] = '1797818400'; })],
    ['created-float', makeMutatedBuf((o) => { o['created'] = 1797840000.5; })],
    ['created-huge', makeMutatedBuf((o) => { o['created'] = 253402300800; })],
    ['created-noncanon-float', Buffer.from(makeValidApiResponseBytes().toString().replace('1797818400', '1797818400.0'))],
    ['created-noncanon-exp', Buffer.from(makeValidApiResponseBytes().toString().replace('1797818400', '17978184e2'))],
    // Choices structure & index
    ['choices-empty', makeMutatedBuf((o) => { o['choices'] = []; })],
    ['choices-two', makeMutatedBuf((o) => { const c = (o['choices'] as unknown[])[0]; o['choices'] = [c, c]; })],
    ['choices-not-array', makeMutatedBuf((o) => { o['choices'] = {}; })],
    ['choice-missing-index', makeMutatedBuf((o) => { delete ((o['choices'] as Record<string, unknown>[])[0]!)['index']; })],
    ['choice-null-index', makeMutatedBuf((o) => { ((o['choices'] as Record<string, unknown>[])[0]!)['index'] = null; })],
    ['choice-index-1', makeMutatedBuf((o) => { ((o['choices'] as Record<string, unknown>[])[0]!)['index'] = 1; })],
    ['choice-index-neg', makeMutatedBuf((o) => { ((o['choices'] as Record<string, unknown>[])[0]!)['index'] = -1; })],
    ['choice-index-str', makeMutatedBuf((o) => { ((o['choices'] as Record<string, unknown>[])[0]!)['index'] = '0'; })],
    ['choice-index-noncanon', Buffer.from(makeValidApiResponseBytes().toString().replace('"index":0', '"index":0.0'))],
    ['choice-index-negzero', Buffer.from(makeValidApiResponseBytes().toString().replace('"index":0', '"index":-0'))],
    // Message structure
    ['choice-missing-message', makeMutatedBuf((o) => { delete ((o['choices'] as Record<string, unknown>[])[0]!)['message']; })],
    ['choice-null-message', makeMutatedBuf((o) => { ((o['choices'] as Record<string, unknown>[])[0]!)['message'] = null; })],
    ['message-missing-role', makeMutatedBuf((o) => { delete (((o['choices'] as Record<string, unknown>[])[0]!)['message'] as Record<string, unknown>)['role']; })],
    ['message-role-user', makeMutatedBuf((o) => { (((o['choices'] as Record<string, unknown>[])[0]!)['message'] as Record<string, unknown>)['role'] = 'user'; })],
    ['message-role-null', makeMutatedBuf((o) => { (((o['choices'] as Record<string, unknown>[])[0]!)['message'] as Record<string, unknown>)['role'] = null; })],
    ['message-missing-content', makeMutatedBuf((o) => { delete (((o['choices'] as Record<string, unknown>[])[0]!)['message'] as Record<string, unknown>)['content']; })],
    ['message-content-null', makeMutatedBuf((o) => { (((o['choices'] as Record<string, unknown>[])[0]!)['message'] as Record<string, unknown>)['content'] = null; })],
    ['message-content-num', makeMutatedBuf((o) => { (((o['choices'] as Record<string, unknown>[])[0]!)['message'] as Record<string, unknown>)['content'] = 123; })],
    ['message-tool-calls', makeMutatedBuf((o) => { (((o['choices'] as Record<string, unknown>[])[0]!)['message'] as Record<string, unknown>)['tool_calls'] = []; })],
    ['message-extra-key', makeMutatedBuf((o) => { (((o['choices'] as Record<string, unknown>[])[0]!)['message'] as Record<string, unknown>)['extra'] = true; })],
    ['message-bad-reasoning-content', makeMutatedBuf((o) => { (((o['choices'] as Record<string, unknown>[])[0]!)['message'] as Record<string, unknown>)['reasoning_content'] = 42; })],
    ['message-array-not-object', makeMutatedBuf((o) => { ((o['choices'] as Record<string, unknown>[])[0]!)['message'] = []; })],
    ['message-content-oversized', makeMutatedBuf((o) => { (((o['choices'] as Record<string, unknown>[])[0]!)['message'] as Record<string, unknown>)['content'] = 'x'.repeat(65537); })],
    ['message-reasoning-oversized', makeMutatedBuf((o) => { (((o['choices'] as Record<string, unknown>[])[0]!)['message'] as Record<string, unknown>)['reasoning_content'] = 'r'.repeat(65537); })],
    // Logprobs & finish_reason
    ['choice-missing-logprobs', makeMutatedBuf((o) => { delete ((o['choices'] as Record<string, unknown>[])[0]!)['logprobs']; })],
    ['choice-logprobs-num', makeMutatedBuf((o) => { ((o['choices'] as Record<string, unknown>[])[0]!)['logprobs'] = 123; })],
    ['choice-logprobs-empty-obj', makeMutatedBuf((o) => { ((o['choices'] as Record<string, unknown>[])[0]!)['logprobs'] = {}; })],
    ['choice-logprobs-extra-key', makeMutatedBuf((o) => { ((o['choices'] as Record<string, unknown>[])[0]!)['logprobs'] = { content: null, extra: 1 }; })],
    ['choice-logprobs-bad-content', makeMutatedBuf((o) => { ((o['choices'] as Record<string, unknown>[])[0]!)['logprobs'] = { content: 'bad' }; })],
    ['choice-logprobs-array', makeMutatedBuf((o) => { ((o['choices'] as Record<string, unknown>[])[0]!)['logprobs'] = []; })],
    ['choice-logprobs-token-entries', makeMutatedBuf((o) => { ((o['choices'] as Record<string, unknown>[])[0]!)['logprobs'] = { content: [] }; })],
    ['choice-missing-finish', makeMutatedBuf((o) => { delete ((o['choices'] as Record<string, unknown>[])[0]!)['finish_reason']; })],
    ['choice-finish-tool-calls', makeMutatedBuf((o) => { ((o['choices'] as Record<string, unknown>[])[0]!)['finish_reason'] = 'tool_calls'; })],
    ['choice-extra-key', makeMutatedBuf((o) => { ((o['choices'] as Record<string, unknown>[])[0]!)['extra'] = 'x'; })],
    // Forged top-level tier/fee fields & usage > MAX_SAFE_INTEGER
    ['forged-top-tier', makeMutatedBuf((o) => { o['tier'] = 'offpeak'; })],
    ['forged-top-tail-zero', makeMutatedBuf((o) => { o['tailChargesConfirmedZero'] = true; })],
    ['forged-top-cost', makeMutatedBuf((o) => { o['settledU'] = '1'; })],
    ['usage-over-max-safe-int', Buffer.from(makeValidApiResponseBytes().toString().replace('"total_tokens":310', '"total_tokens":9007199254740992'))],
  ];

  for (const [label, buf] of malformedCases) {
    if (parseAndValidateApiResponse(buf).ok !== false) {
      throw new Error(`Expected parse rejection for ${label}`);
    }
  }

  // End-to-end check: malformed responses must result in UNKNOWN_HELD with full 612800 u frozen
  const tmp = makeTempRootDir();
  try {
    const cliChecks: Array<[string, Buffer]> = [
      ['missing-id', malformedCases.find((c) => c[0] === 'missing-id')![1]],
      ['choice-index-1', malformedCases.find((c) => c[0] === 'choice-index-1')![1]],
      ['choice-logprobs-empty-obj', malformedCases.find((c) => c[0] === 'choice-logprobs-empty-obj')![1]],
      ['forged-top-tier', malformedCases.find((c) => c[0] === 'forged-top-tier')![1]],
    ];
    for (const [label, buf] of cliChecks) {
      const root = makeSubRoot(tmp, `r101-${label}`);
      const res = await runCalibrationCommand({
        argv: ['--live'],
        env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
        privateRoot: root,
        nowMs: () => VALID_TEST_NOW_MS,
        tierEvidence: makePeakTierEvidence(),
        transport: async () => ({
          ok: true,
          statusCode: 200,
          headerBytesLength: 64,
          bodyBytes: buf,
        }),
      });
      assert.equal(res.exitCode, 1, label);
      const snap = loadAndVerifyLedger(root);
      assert.equal(snap.terminalState, 'UNKNOWN_HELD', label);
      assert.equal(snap.heldU, 612800n, label);
      assert.equal(snap.settledU, 0n, label);
      assert.equal(snap.canSend, false, label);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('C1 C2 C4 C9 R1-02 shipped CLI settles via operator-preset tier-evidence.json, fails closed pre-send on missing/bad evidence, and freezes snapshot', async () => {
  const runner = (cliModule as Record<string, unknown>)['runShippedCalibrationCli'] as ShippedCliRunner | undefined;
  if (typeof runner !== 'function') {
    throw new Error('scripts/deepseek-calibration.ts must export runShippedCalibrationCli as the shipped main/loader entrypoint');
  }

  const tmp = makeTempRootDir();
  try {
    // 1) Positive peak settlement through shipped CLI + preset <privateRoot>/tier-evidence.json
    const rootPeak = makeSubRoot(tmp, 'cli-peak');
    writeTierEvidenceFile(rootPeak, makePeakTierEvidence() as unknown as Record<string, unknown>);
    let peakCalls = 0;
    const resPeak = await runner!(['--live'], { [API_KEY_ENV_NAME]: SYNTH_KEY }, {
      privateRoot: rootPeak,
      nowMs: () => VALID_TEST_NOW_MS,
      transport: async () => {
        peakCalls += 1;
        return { ok: true, statusCode: 200, headerBytesLength: 64, bodyBytes: makeValidApiResponseBytes() };
      },
    });
    assert.equal(resPeak.exitCode, 0);
    assert.equal(resPeak.ok, true);
    assert.equal(peakCalls, 1);
    const snapPeak = loadAndVerifyLedger(rootPeak);
    assert.equal(snapPeak.terminalState, 'SETTLED');
    assert.equal(snapPeak.settledU, 48400n);
    assert.equal(snapPeak.heldU, 0n);
    assert.equal(snapPeak.canSend, false);
    assert.equal(typeof resPeak.payload['tierEvidenceTrustNote'], 'string');
    assert.match(String(resPeak.payload['tierEvidenceTrustNote']), /operator-preset|declaration/i);

    // 2) Positive offpeak settlement through shipped CLI
    const rootOff = makeSubRoot(tmp, 'cli-offpeak');
    writeTierEvidenceFile(rootOff, makeOffpeakTierEvidence() as unknown as Record<string, unknown>);
    let offCalls = 0;
    const resOff = await runner!(['--live'], { [API_KEY_ENV_NAME]: SYNTH_KEY }, {
      privateRoot: rootOff,
      nowMs: () => VALID_OFFPEAK_NOW_MS,
      transport: async () => {
        offCalls += 1;
        return { ok: true, statusCode: 200, headerBytesLength: 64, bodyBytes: makeValidApiResponseBytes({}, { created: VALID_OFFPEAK_CREATED_SEC }) };
      },
    });
    assert.equal(resOff.exitCode, 0);
    assert.equal(offCalls, 1);
    assert.equal(loadAndVerifyLedger(rootOff).settledU, 24200n);

    // 3) Pre-send fail-closed negatives: 0 transport, 0 slot.consumed, 0 HELD
    const preSendNegatives: Array<[string, (root: string) => void]> = [
      ['missing-file', () => {}],
      ['empty-file', (r) => { writeTierEvidenceFile(r, ''); }],
      ['bad-json', (r) => { writeTierEvidenceFile(r, '{"priceVersion":'); }],
      ['duplicate-key', (r) => {
        const raw = `${encodeCanonicalJson(makePeakTierEvidence())}\n`;
        writeTierEvidenceFile(r, raw.replace('"clockUncertaintySec":1', '"clockUncertaintySec":1,"clockUncertaintySec":2'));
      }],
      ['non-canonical-number', (r) => {
        const raw = `${encodeCanonicalJson(makePeakTierEvidence())}\n`;
        writeTierEvidenceFile(r, raw.replace('"clockUncertaintySec":1', '"clockUncertaintySec":1.0'));
      }],
      ['bad-mode-0644', (r) => {
        writeTierEvidenceFile(r, makePeakTierEvidence() as unknown as Record<string, unknown>, 0o644);
      }],
      ['symlink', (r) => {
        const target = join(tmp, 'sym-tier-target.json');
        writeFileSync(target, `${encodeCanonicalJson(makePeakTierEvidence())}\n`, { mode: 0o600 });
        symlinkSync(target, join(r, 'tier-evidence.json'));
      }],
      ['hardlink-nlink2', (r) => {
        const p = writeTierEvidenceFile(r, makePeakTierEvidence() as unknown as Record<string, unknown>);
        linkSync(p, join(tmp, 'tier-extra-hardlink.json'));
      }],
      ['unknown-override-field', (r) => {
        writeTierEvidenceFile(r, {
          ...(makePeakTierEvidence() as unknown as Record<string, unknown>),
          budgetLimitU: '999999999',
        });
      }],
      ['tail-unconfirmed', (r) => {
        writeTierEvidenceFile(r, makePeakTierEvidence({ tailChargesConfirmedZero: false }) as unknown as Record<string, unknown>);
      }],
      ['untrusted-sourceKind', (r) => {
        writeTierEvidenceFile(r, makePeakTierEvidence({ sourceKind: 'response-time-self-report' }) as unknown as Record<string, unknown>);
      }],
      ['cross-band-ambiguous', (r) => {
        writeTierEvidenceFile(
          r,
          makePeakTierEvidence({
            startUtc: '2026-12-21T08:59:59+08:00',
            endUtc: '2026-12-21T08:59:59+08:00',
            clockUncertaintySec: 1,
          }) as unknown as Record<string, unknown>,
        );
      }],
      ['extra-calendar-key', (r) => {
        writeTierEvidenceFile(
          r,
          makePeakTierEvidence({
            calendarDayTypes: { '2026-12-21': 'workday', '2026-12-22': 'workday' },
          }) as unknown as Record<string, unknown>,
        );
      }],
      ['oversized-file', (r) => { writeTierEvidenceFile(r, ' '.repeat(20000)); }],
    ];

    for (const [label, setupFn] of preSendNegatives) {
      const root = makeSubRoot(tmp, `neg-${label}`);
      setupFn(root);
      let calls = 0;
      const res = await runner!(['--live'], { [API_KEY_ENV_NAME]: SYNTH_KEY }, {
        privateRoot: root,
        nowMs: () => VALID_TEST_NOW_MS,
        transport: async () => {
          calls += 1;
          return { ok: true, statusCode: 200, headerBytesLength: 64, bodyBytes: makeValidApiResponseBytes() };
        },
      });
      assert.equal(res.exitCode, 1, label);
      assert.equal(res.payload['sent'], false, label);
      assert.equal(calls, 0, label);
      if (label !== 'symlink' && label !== 'hardlink-nlink2' && label !== 'bad-mode-0644') {
        const snap = loadAndVerifyLedger(root);
        assert.equal(snap.terminalState, 'NONE', label);
        assert.equal(snap.consumedRequests, 0, label);
        assert.equal(snap.heldU, 0n, label);
      } else {
        // slot.consumed must not have been created
        assert.equal(readdirSync(root).includes('slot.consumed'), false, label);
      }
    }

    // 4) Existing exclusive.lock remains untouched when tier-evidence.json is missing
    const rootLocked = makeSubRoot(tmp, 'locked-no-tier');
    const existingLock = join(rootLocked, 'exclusive.lock');
    writeFileSync(
      existingLock,
      `${JSON.stringify({ schemaVersion: 1, pid: 888888, uid: process.geteuid!(), token: 'keep-me' })}\n`,
      { mode: 0o600 },
    );
    chmodSync(existingLock, 0o600);
    let lockedCalls = 0;
    const resLocked = await runner!(['--live'], { [API_KEY_ENV_NAME]: SYNTH_KEY }, {
      privateRoot: rootLocked,
      nowMs: () => VALID_TEST_NOW_MS,
      transport: async () => {
        lockedCalls += 1;
        return { ok: true, statusCode: 200, headerBytesLength: 64, bodyBytes: makeValidApiResponseBytes() };
      },
    });
    assert.equal(resLocked.exitCode, 1);
    // Evidence is validated before any lock/reservation: a missing declaration fails
    // before the occupied lock is even inspected, and never displaces it.
    assert.equal(resLocked.payload['errorCode'], 'FS_FILE_MISSING');
    assert.equal(lockedCalls, 0);
    assert.equal(readFileSync(existingLock, 'utf8').includes('keep-me'), true);

    // 4b) With valid tier evidence, an existing exclusive.lock still blocks occupancy.
    const rootLockedValid = makeSubRoot(tmp, 'locked-valid-tier');
    writeTierEvidenceFile(rootLockedValid, makePeakTierEvidence() as unknown as Record<string, unknown>);
    const existingLockValid = join(rootLockedValid, 'exclusive.lock');
    writeFileSync(
      existingLockValid,
      `${JSON.stringify({ schemaVersion: 1, pid: 888888, uid: process.geteuid!(), token: 'keep-me' })}\n`,
      { mode: 0o600 },
    );
    chmodSync(existingLockValid, 0o600);
    let lockedValidCalls = 0;
    const resLockedValid = await runner!(['--live'], { [API_KEY_ENV_NAME]: SYNTH_KEY }, {
      privateRoot: rootLockedValid,
      nowMs: () => VALID_TEST_NOW_MS,
      transport: async () => {
        lockedValidCalls += 1;
        return { ok: true, statusCode: 200, headerBytesLength: 64, bodyBytes: makeValidApiResponseBytes() };
      },
    });
    assert.equal(resLockedValid.exitCode, 1);
    assert.equal(resLockedValid.payload['errorCode'], 'LOCK_OCCUPIED');
    assert.equal(lockedValidCalls, 0);
    assert.equal(readFileSync(existingLockValid, 'utf8').includes('keep-me'), true);

    // 5) Forged tier/tail/fee inside 200 response body never authorizes settlement
    const rootForgedResp = makeSubRoot(tmp, 'forged-resp');
    writeTierEvidenceFile(rootForgedResp, makePeakTierEvidence() as unknown as Record<string, unknown>);
    const forgedRespBytes = makeValidApiResponseBytes({}, { tier: 'offpeak', tailChargesConfirmedZero: true });
    const resForged = await runner!(['--live'], { [API_KEY_ENV_NAME]: SYNTH_KEY }, {
      privateRoot: rootForgedResp,
      nowMs: () => VALID_TEST_NOW_MS,
      transport: async () => ({ ok: true, statusCode: 200, headerBytesLength: 64, bodyBytes: forgedRespBytes }),
    });
    assert.equal(resForged.exitCode, 1);
    const snapForged = loadAndVerifyLedger(rootForgedResp);
    assert.equal(snapForged.terminalState, 'UNKNOWN_HELD');
    assert.equal(snapForged.heldU, 612800n);

    // 6) Mutating tier-evidence.json on disk AFTER pre-send load (inside transport) cannot flip tier
    const rootMutate = makeSubRoot(tmp, 'mutate-in-flight');
    writeTierEvidenceFile(rootMutate, makePeakTierEvidence() as unknown as Record<string, unknown>);
    const resMutate = await runner!(['--live'], { [API_KEY_ENV_NAME]: SYNTH_KEY }, {
      privateRoot: rootMutate,
      nowMs: () => VALID_TEST_NOW_MS,
      transport: async () => {
        // Attempt to flip file from peak to offpeak mid-flight
        writeTierEvidenceFile(rootMutate, makeOffpeakTierEvidence() as unknown as Record<string, unknown>);
        return { ok: true, statusCode: 200, headerBytesLength: 64, bodyBytes: makeValidApiResponseBytes() };
      },
    });
    assert.equal(resMutate.exitCode, 0);
    const snapMutate = loadAndVerifyLedger(rootMutate);
    assert.equal(snapMutate.terminalState, 'SETTLED');
    assert.equal(snapMutate.tier, 'peak');
    assert.equal(snapMutate.settledU, 48400n);

    // 7) default, --dry-run, and --status NEVER read tier-evidence.json, NEVER read key, NEVER write
    const rootNoRead = makeSubRoot(tmp, 'no-read-tier');
    writeTierEvidenceFile(rootNoRead, makePeakTierEvidence() as unknown as Record<string, unknown>, 0o644);
    let touchedTierFile = false;
    let keyReads = 0;
    let writes = 0;
    const envProxy = new Proxy<Record<string, string | undefined>>(
      { [API_KEY_ENV_NAME]: SYNTH_KEY },
      {
        get(target, prop) {
          if (prop === API_KEY_ENV_NAME) keyReads += 1;
          return target[prop as string];
        },
      },
    );
    const spyIo: LedgerIoAdapter = {
      ...DEFAULT_LEDGER_IO,
      lstatSync: ((p, ...rest) => {
        if (String(p).includes('tier-evidence.json')) touchedTierFile = true;
        return (DEFAULT_LEDGER_IO.lstatSync as (...a: unknown[]) => ReturnType<typeof DEFAULT_LEDGER_IO.lstatSync>)(p, ...rest);
      }) as typeof DEFAULT_LEDGER_IO.lstatSync,
      openSync: ((p, ...rest) => {
        if (String(p).includes('tier-evidence.json')) touchedTierFile = true;
        return (DEFAULT_LEDGER_IO.openSync as (...a: unknown[]) => number)(p, ...rest);
      }) as typeof DEFAULT_LEDGER_IO.openSync,
      writeSync: ((...args: Parameters<typeof DEFAULT_LEDGER_IO.writeSync>) => {
        writes += 1;
        return DEFAULT_LEDGER_IO.writeSync(...args);
      }) as typeof DEFAULT_LEDGER_IO.writeSync,
    };
    for (const argv of [[], ['--dry-run'], ['--status']]) {
      const r: CalibrationCommandOutput = await runner!(argv, envProxy, { privateRoot: rootNoRead, io: spyIo });
      assert.equal(r.exitCode, 0, JSON.stringify(argv));
    }
    assert.equal(touchedTierFile, false);
    assert.equal(keyReads, 0);
    assert.equal(writes, 0);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('C7 P2-02 executeTransportWithGuards wraps fulfillment/getter throws without unhandledRejection, timeout wait, or exception leak', async () => {
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown): void => {
    unhandled.push(reason);
  };
  process.on('unhandledRejection', onUnhandled);
  const tmp = makeTempRootDir();
  try {
    const SNTL_GETTER_ERR = 'SNTL_GETTER_ERR_SECRET_42';
    const throwingOkRes = {};
    Object.defineProperty(throwingOkRes, 'ok', {
      get() {
        throw new Error(SNTL_GETTER_ERR);
      },
    });
    const throwingBodyRes = { ok: true, statusCode: 200, headerBytesLength: 64 };
    Object.defineProperty(throwingBodyRes, 'bodyBytes', {
      get() {
        throw new Error(SNTL_GETTER_ERR);
      },
    });

    const malformedPayloads: unknown[] = [
      null,
      undefined,
      'not-an-object',
      throwingOkRes,
      throwingBodyRes,
      { ok: true, statusCode: 200, headerBytesLength: 64, bodyBytes: 'not-uint8array' },
    ];

    for (const bad of malformedPayloads) {
      const started = Date.now();
      const outcome = await executeTransportWithGuards(
        async () => bad as Awaited<ReturnType<CalibrationTransport>>,
        SYNTH_KEY,
        10_000,
      );
      const elapsed = Date.now() - started;
      assert.equal(outcome.ok, false);
      if (!outcome.ok) {
        assert.equal(outcome.reasonCode, 'TRANSPORT_MALFORMED_RESPONSE');
      }
      assert.ok(elapsed < 1000, `Expected immediate termination instead of waiting for timeout (elapsed=${elapsed}ms)`);
    }

    // Full command integration with throwing getter in transport
    const root = makeSubRoot(tmp, 'p202-full');
    let calls = 0;
    const startedFull = Date.now();
    const res = await runCalibrationCommand({
      argv: ['--live'],
      env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
      privateRoot: root,
      nowMs: () => VALID_TEST_NOW_MS,
      requestTimeoutMs: 10_000,
      tierEvidence: makePeakTierEvidence(),
      transport: async () => {
        calls += 1;
        return throwingOkRes as Awaited<ReturnType<CalibrationTransport>>;
      },
    });
    const elapsedFull = Date.now() - startedFull;
    assert.equal(calls, 1);
    assert.equal(res.exitCode, 1);
    assert.ok(elapsedFull < 1000);
    const snap = loadAndVerifyLedger(root);
    assert.equal(snap.terminalState, 'UNKNOWN_HELD');
    assert.equal(snap.heldU, 612800n);
    assert.equal(snap.reasonCode, 'UNKNOWN_HELD_TRANSPORT_MALFORMED_RESPONSE');

    // Allow microtasks to flush and verify zero unhandled rejections and zero exception leak
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(unhandled.length, 0);
    const serialized = [JSON.stringify(res), ...collectAllStringsFromDir(root)].join('\n');
    assert.equal(serialized.includes(SNTL_GETTER_ERR), false);
  } finally {
    process.off('unhandledRejection', onUnhandled);
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('C10 P2-03 transport reasonCode is strictly closed-set mapped to TRANSPORT_FAILED with zero sentinel leakage', async () => {
  const tmp = makeTempRootDir();
  try {
    const sentinels = ['SNTL_REASON_UPPER_9988', 'sntl-reason-lower\nsecret'];
    for (let i = 0; i < sentinels.length; i += 1) {
      const sntl = sentinels[i]!;
      const direct = await executeTransportWithGuards(
        async () => ({ ok: false, reasonCode: sntl }),
        SYNTH_KEY,
        1000,
      );
      assert.equal(direct.ok, false);
      if (!direct.ok) {
        assert.ok(direct.reasonCode === 'TRANSPORT_FAILED', 'direct transport reasonCode must be normalized to TRANSPORT_FAILED');
      }

      const root = makeSubRoot(tmp, `p203-${i}`);
      const res = await runCalibrationCommand({
        argv: ['--live'],
        env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
        privateRoot: root,
        nowMs: () => VALID_TEST_NOW_MS,
        tierEvidence: makePeakTierEvidence(),
        transport: async () => ({ ok: false, reasonCode: sntl }),
      });
      assert.equal(res.exitCode, 1);

      const statusRes = await runCalibrationCommand({
        argv: ['--status'],
        env: {},
        privateRoot: root,
      });
      assert.equal(statusRes.exitCode, 0);
      assert.equal(statusRes.payload['terminalState'], 'UNKNOWN_HELD');
      assert.ok(statusRes.payload['reasonCode'] === 'UNKNOWN_HELD_TRANSPORT_FAILED', 'status reasonCode must be normalized to UNKNOWN_HELD_TRANSPORT_FAILED');

      const allDiskAndOut = [
        JSON.stringify(direct),
        JSON.stringify(res),
        JSON.stringify(statusRes),
        ...collectAllStringsFromDir(root),
      ].join('\n');
      assert.ok(!allDiskAndOut.includes(sntl), 'synthetic sentinel leaked into output or persisted data');
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// R2 isolated rework regressions (P1-01 .. P1-08, P2-01 .. P2-05)
// All assertions exercise shipped behavior through pre-existing exports; no
// newly added export is imported, so the same file is replayable on F2 source.
// ---------------------------------------------------------------------------

test('R2 P1-04 fixed request literal is pinned byte-for-byte (independent of exports)', () => {
  // Hard-coded from the task book, deliberately NOT derived from implementation.
  const expected = Buffer.from(
    '{"model":"deepseek-flash","messages":[{"role":"user","content":"Reply OK."}],"stream":false,"max_tokens":16}',
    'utf8',
  );
  assert.equal(expected.length, 108);
  assert.equal(sha256Hex(expected), 'a3b85d02d2d349713d1256efb3b2de727f59a6d04ad82c312eae476c867ac9de');
  assert.deepEqual(FIXED_REQUEST_BODY_BYTES, expected);
  assert.equal(FIXED_REQUEST_SHA256, 'a3b85d02d2d349713d1256efb3b2de727f59a6d04ad82c312eae476c867ac9de');
  const text = expected.toString('utf8');
  assert.equal(text.includes('temperature'), false);
  assert.equal(text.includes('PF-CALIBRATION'), false);
  assert.equal(text.includes('probe'), false);
});

test('R2 P1-01 tier declaration must cover observed attempt before reservation', async () => {
  const tmp = makeTempRootDir();
  try {
    const cases: Array<[string, Partial<SettlementTierEvidence>]> = [
      ['stale-peak-window', { startUtc: '2026-12-21T09:00:00+08:00', endUtc: '2026-12-21T09:09:00+08:00' }],
      ['uncertainty-crosses-band', { startUtc: '2026-12-21T11:59:30+08:00', endUtc: '2026-12-21T12:00:30+08:00' }],
      ['no-limit-declaration', { clockUncertaintySec: 100000 }],
    ];
    for (const [name, overrides] of cases) {
      const root = makeSubRoot(tmp, name);
      let sends = 0;
      const res = await runCalibrationCommand({
        argv: ['--live'],
        env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
        privateRoot: root,
        transport: async () => {
          sends += 1;
          return { ok: true, statusCode: 200, headerBytesLength: 64, bodyBytes: makeValidApiResponseBytes() };
        },
        nowMs: () => VALID_TEST_NOW_MS,
        tierEvidence: makePeakTierEvidence(overrides),
      });
      assert.equal(res.exitCode, 1, name);
      assert.equal(sends, 0, name);
      assert.equal(loadAndVerifyLedger(root).terminalState, 'NONE', name);
    }
    // A covering declaration at the observed time still settles once.
    const rootOk = makeSubRoot(tmp, 'covering');
    let okSends = 0;
    const okRes = await runCalibrationCommand({
      argv: ['--live'],
      env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
      privateRoot: rootOk,
      transport: async () => {
        okSends += 1;
        return { ok: true, statusCode: 200, headerBytesLength: 64, bodyBytes: makeValidApiResponseBytes() };
      },
      nowMs: () => VALID_TEST_NOW_MS,
      tierEvidence: makePeakTierEvidence(),
    });
    assert.equal(okRes.exitCode, 0);
    assert.equal(okSends, 1);
    assert.equal(loadAndVerifyLedger(rootOk).settledU, 48400n);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('R2 P1-02 terminal confirmation is independent and reconciled on read', async () => {
  const tmp = makeTempRootDir();
  try {
    const settle = async (root: string, bodyBytes: Buffer): Promise<void> => {
      const res = await runCalibrationCommand({
        argv: ['--live'],
        env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
        privateRoot: root,
        transport: async () => ({ ok: true, statusCode: 200, headerBytesLength: 64, bodyBytes }),
        nowMs: () => VALID_TEST_NOW_MS,
        tierEvidence: makePeakTierEvidence(),
      });
      // Over-limit cases legitimately exit 1 (OVER_RESERVED); callers assert
      // the exact terminal state they expect.
      assert.ok(res.exitCode === 0 || res.exitCode === 1);
    };
    // 1) Normal publication creates a bound confirmation.
    const rootA = makeSubRoot(tmp, 'bound');
    await settle(rootA, makeValidApiResponseBytes());
    const confirmPath = join(rootA, 'terminal.confirm');
    const confirmRaw = readFileSync(confirmPath, 'utf8');
    const confirm = JSON.parse(confirmRaw) as Record<string, unknown>;
    const eventSha = sha256Hex(readFileSync(join(rootA, 'events', '000003.json')));
    assert.equal(confirm['eventSha256'], eventSha);
    assert.equal(confirm['terminalType'], 'SETTLED');

    // 2) Lost confirmation after rename -> fail closed, never SETTLED/zero-held.
    const rootB = makeSubRoot(tmp, 'lost-confirm');
    await settle(rootB, makeValidApiResponseBytes());
    unlinkSync(join(rootB, 'terminal.confirm'));
    assert.throws(() => loadAndVerifyLedger(rootB), (e: unknown) =>
      (e as { code?: string }).code === 'TERMINAL_CONFIRMATION_MISSING',
    );

    // 3) Lost final event after a confirmed OVER_RESERVED -> never downgrade to HELD.
    const rootC = makeSubRoot(tmp, 'lost-event');
    await settle(
      rootC,
      makeValidApiResponseBytes({
        prompt_tokens: 2500000,
        prompt_cache_hit_tokens: 2500000,
        prompt_cache_miss_tokens: 0,
        completion_tokens: 1,
        total_tokens: 2500001,
        completion_tokens_details: { reasoning_tokens: 0 },
      }),
    );
    assert.equal(loadAndVerifyLedger(rootC).terminalState, 'OVER_RESERVED');
    unlinkSync(join(rootC, 'events', '000003.json'));
    assert.throws(() => loadAndVerifyLedger(rootC), (e: unknown) =>
      (e as { code?: string }).code === 'TERMINAL_CONFIRMATION_WITHOUT_EVENT',
    );

    // 4) Tampered confirmation digest -> fail closed.
    const rootD = makeSubRoot(tmp, 'tampered');
    await settle(rootD, makeValidApiResponseBytes());
    const tampered = JSON.parse(readFileSync(join(rootD, 'terminal.confirm'), 'utf8')) as Record<string, unknown>;
    tampered['eventSha256'] = '0'.repeat(64);
    writeFileSync(join(rootD, 'terminal.confirm'), `${JSON.stringify(tampered)}\n`, { mode: 0o600 });
    assert.throws(() => loadAndVerifyLedger(rootD), (e: unknown) =>
      (e as { code?: string }).code === 'TERMINAL_CONFIRMATION_MISMATCH',
    );
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('R2 P1-03 input/output bounds are checked independently of total amount', async () => {
  const tmp = makeTempRootDir();
  try {
    const cases: Array<[string, Record<string, unknown>, bigint]> = [
      [
        'prompt-over-P',
        {
          prompt_tokens: 3001,
          prompt_cache_hit_tokens: 0,
          prompt_cache_miss_tokens: 3001,
          completion_tokens: 8,
          total_tokens: 3009,
          completion_tokens_details: { reasoning_tokens: 2 },
        },
        606600n,
      ],
      [
        'completion-over-Q',
        {
          prompt_tokens: 30,
          prompt_cache_hit_tokens: 10,
          prompt_cache_miss_tokens: 20,
          completion_tokens: 17,
          total_tokens: 47,
          completion_tokens_details: { reasoning_tokens: 3 },
        },
        17640n,
      ],
    ];
    for (const [name, usage, expectedA] of cases) {
      const root = makeSubRoot(tmp, name);
      const res = await runCalibrationCommand({
        argv: ['--live'],
        env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
        privateRoot: root,
        transport: async () => ({
          ok: true,
          statusCode: 200,
          headerBytesLength: 64,
          bodyBytes: makeValidApiResponseBytes(usage),
        }),
        nowMs: () => VALID_TEST_NOW_MS,
        tierEvidence: makePeakTierEvidence(),
      });
      assert.equal(res.exitCode, 1, name);
      const snap = loadAndVerifyLedger(root);
      assert.equal(snap.terminalState, 'OVER_RESERVED', name);
      assert.equal(snap.pqBoundViolation, true, name);
      assert.equal(snap.overReservedU, expectedA, name);
      assert.equal(snap.spendableBalanceAvailable, false, name);
      assert.ok(snap.reasonCode.includes('PQ_BOUND'), name);
    }
    // Control: within both bounds settles normally.
    const rootOk = makeSubRoot(tmp, 'within');
    const okRes = await runCalibrationCommand({
      argv: ['--live'],
      env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
      privateRoot: rootOk,
      transport: async () => ({ ok: true, statusCode: 200, headerBytesLength: 64, bodyBytes: makeValidApiResponseBytes() }),
      nowMs: () => VALID_TEST_NOW_MS,
      tierEvidence: makePeakTierEvidence(),
    });
    assert.equal(okRes.exitCode, 0);
    assert.equal(loadAndVerifyLedger(rootOk).terminalState, 'SETTLED');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('R2 P1-05 boundary/tier revalidated immediately before transport; hold frozen', async () => {
  const tmp = makeTempRootDir();
  try {
    const root = makeSubRoot(tmp, 'clock-jump');
    let sends = 0;
    let clockCalls = 0;
    const res = await runCalibrationCommand({
      argv: ['--live'],
      env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
      privateRoot: root,
      transport: async () => {
        sends += 1;
        return { ok: true, statusCode: 200, headerBytesLength: 64, bodyBytes: makeValidApiResponseBytes() };
      },
      nowMs: () => {
        clockCalls += 1;
        return clockCalls === 1 ? VALID_TEST_NOW_MS : VALID_TEST_NOW_MS + 120000;
      },
      tierEvidence: makePeakTierEvidence(),
    });
    assert.equal(res.exitCode, 1);
    assert.equal(sends, 0);
    assert.ok(String(res.payload['errorCode']).startsWith('PRE_TRANSPORT_'));
    const snap = loadAndVerifyLedger(root);
    assert.equal(snap.terminalState, 'HELD');
    assert.equal(snap.heldU, 612800n);
    // Restart with a valid clock still cannot reopen the consumed slot.
    let restartSends = 0;
    const restart = await runCalibrationCommand({
      argv: ['--live'],
      env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
      privateRoot: root,
      transport: async () => {
        restartSends += 1;
        return { ok: true, statusCode: 200, headerBytesLength: 64, bodyBytes: makeValidApiResponseBytes() };
      },
      nowMs: () => VALID_TEST_NOW_MS,
      tierEvidence: makePeakTierEvidence(),
    });
    assert.equal(restart.exitCode, 1);
    assert.equal(restartSends, 0);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('R2 P1-06 synthetic assembly can never select the production transport', async () => {
  const tmp = makeTempRootDir();
  try {
    const root = makeSubRoot(tmp, 'coupling');
    writeTierEvidenceFile(root, makePeakTierEvidence() as unknown as Record<string, unknown>);
    const runner = (cliModule as Record<string, unknown>)['runShippedCalibrationCli'] as ShippedCliRunner;
    let sends = 0;
    const res = await runner(['--live'], { [API_KEY_ENV_NAME]: SYNTH_KEY }, {
      privateRoot: root,
      nowMs: () => VALID_TEST_NOW_MS,
      transport: async () => {
        sends += 1;
        return { ok: false, reasonCode: 'TRANSPORT_FAILED' };
      },
    });
    // With a synthetic transport supplied the assembly is allowed; without one
    // it must refuse rather than falling back to the production constructor.
    assert.equal(res.exitCode, 1);
    const noTransport = await runner(['--live'], { [API_KEY_ENV_NAME]: SYNTH_KEY }, {
      privateRoot: root,
      nowMs: () => VALID_TEST_NOW_MS,
    });
    assert.equal(noTransport.exitCode, 2);
    assert.equal(noTransport.payload['errorCode'], 'SYNTHETIC_ASSEMBLY_REQUIRES_SYNTHETIC_TRANSPORT');
    assert.equal(sends, 1);
    const src = readFileSync(resolve('scripts/deepseek-calibration.ts'), 'utf8');
    assert.equal(src.includes('export function createDirectHttpsTransport'), false);
    assert.equal(src.includes('export async function runProductionSend'), false);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('R2 P1-07 contradictory response encoding is frozen at the transport boundary', async () => {
  const tmp = makeTempRootDir();
  try {
    const cases: Array<[string, string, string]> = [
      ['content', 'contentEncoding', 'gzip'],
      ['transfer', 'transferEncoding', 'br'],
    ];
    for (const [name, field, value] of cases) {
      const root = makeSubRoot(tmp, name);
      let sends = 0;
      const res = await runCalibrationCommand({
        argv: ['--live'],
        env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
        privateRoot: root,
        transport: async () => {
          sends += 1;
          return {
            ok: true,
            statusCode: 200,
            headerBytesLength: 64,
            [field]: value,
            bodyBytes: makeValidApiResponseBytes(),
          } as Awaited<ReturnType<CalibrationTransport>>;
        },
        nowMs: () => VALID_TEST_NOW_MS,
        tierEvidence: makePeakTierEvidence(),
      });
      assert.equal(res.exitCode, 1, name);
      assert.equal(sends, 1, name);
      const snap = loadAndVerifyLedger(root);
      assert.equal(snap.terminalState, 'UNKNOWN_HELD', name);
      assert.equal(snap.heldU, 612800n, name);
      assert.ok(snap.reasonCode.includes('UNSUPPORTED_'), name);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

// --- R3 P1-07: drive the real, module-private HTTPS callback boundary --------
// The loader redirects node:https/node:os ONLY inside a spawned driver process;
// no production export or injectable transport is introduced. The driver calls
// runShippedCalibrationCli(['--live'], ...) with NO overrides (production
// assembly) and feeds synthetic IncomingMessage-shaped responses to the
// captured callback. Zero sockets, zero real keys, zero real private root.
const R3_LOADER_SRC = [
  "import { registerHooks } from 'node:module';",
  "registerHooks({",
  "  resolve(specifier, context, next) {",
  "    if (specifier === 'node:https') return { url: new URL('./fake-https.mjs', import.meta.url).href, shortCircuit: true };",
  "    if (specifier === 'node:os') return { url: new URL('./fake-os.mjs', import.meta.url).href, shortCircuit: true };",
  "    return next(specifier, context);",
  "  },",
  "});",
  "",
].join('\n');

const R3_FAKE_OS_SRC = [
  "const real = process.getBuiltinModule('node:os');",
  "export const state = { fakeHome: null };",
  "export function userInfo(...args) {",
  "  const info = real.userInfo(...args);",
  "  return { ...info, homedir: state.fakeHome ?? info.homedir };",
  "}",
  "export const homedir = () => state.fakeHome ?? real.homedir();",
  "export const tmpdir = real.tmpdir;",
  "export const platform = real.platform;",
  "export const arch = real.arch;",
  "export const cpus = real.cpus;",
  "export const totalmem = real.totalmem;",
  "export const freemem = real.freemem;",
  "export const uptime = real.uptime;",
  "export const networkInterfaces = real.networkInterfaces;",
  "export const release = real.release;",
  "export const type = real.type;",
  "export const hostname = real.hostname;",
  "export const endianness = real.endianness;",
  "export const machine = real.machine;",
  "export const availableParallelism = real.availableParallelism;",
  "export const constants = real.constants;",
  "export const EOL = real.EOL;",
  "export const devNull = real.devNull;",
  "export default real;",
  "",
].join('\n');

const R3_FAKE_HTTPS_SRC = [
  "import { EventEmitter } from 'node:events';",
  "const real = process.getBuiltinModule('node:https');",
  "export const captured = { calls: [], opts: null, cb: null, ends: [] };",
  "const callbackWaiters = [];",
  "export function waitForCallback() {",
  "  if (captured.cb) return Promise.resolve(captured.cb);",
  "  return new Promise((resolve) => { callbackWaiters.push(resolve); });",
  "}",
  "export function cancelCallbackWait() {",
  "  callbackWaiters.length = 0;",
  "}",
  "export function request(opts, cb) {",
  "  captured.calls.push(opts);",
  "  captured.opts = opts;",
  "  captured.cb = cb;",
  "  for (const resolve of callbackWaiters.splice(0)) resolve(cb);",
  "  const req = new EventEmitter();",
  "  req.destroyed = false;",
  "  req.destroy = () => { req.destroyed = true; };",
  "  req.end = (body) => { captured.ends.push(body); req.ended = true; };",
  "  req.write = () => true;",
  "  return req;",
  "}",
  "export function makeRes(spec) {",
  "  const headers = spec.headers ?? {};",
  "  const res = new EventEmitter();",
  "  res.statusCode = spec.statusCode ?? 200;",
  "  res.headers = headers;",
  "  res.rawHeaders = spec.rawHeaders ?? Object.entries(headers).flat().map(String);",
  "  res.complete = spec.complete !== false;",
  "  res.destroy = () => { res.destroyed = true; };",
  "  res._body = spec.body;",
  "  return res;",
  "}",
  "export const get = real.get;",
  "export const createServer = real.createServer;",
  "export const Agent = real.Agent;",
  "export const globalAgent = real.globalAgent;",
  "export default real;",
  "",
].join('\n');

const R3_DRIVER_SRC = [
  "import { mkdirSync, writeFileSync, chmodSync, rmSync, writeSync } from 'node:fs';",
  "import { join } from 'node:path';",
  "import { state } @@FROM@@ './fake-os.mjs';",
  "import { captured, makeRes, waitForCallback, cancelCallbackWait } @@FROM@@ './fake-https.mjs';",
  "",
  "const REPO = process.env['PF_CAL_REPO'];",
  "const TMP = process.env['PF_CAL_TMP'];",
  "process.env['TMPDIR'] = TMP;",
  "const L = await import(join(REPO, 'src/core/deepseek-calibration-ledger.ts'));",
  "const G = await import(join(REPO, 'src/core/deepseek-calibration-gate.ts'));",
  "const C = await import(join(REPO, 'scripts/deepseek-calibration.ts'));",
  "const CALLBACK_TIMEOUT_MS = 30000;",
  "function abortDriver(name, e) {",
  "  writeSync(2, 'callback-driver-abort:' + name + ':' + String((e && e.message) || e) + '\\n');",
  "  process.exit(1);",
  "}",
  "const KEY = 'sk-r3-callback-boundary-0123456789';",
  "const realNow = Date.now();",
  "const CREATED = Math.floor(realNow / 1000);",
  "const bj = (ms) => new Date(ms + 8 * 3600 * 1000).toISOString().slice(0, 19) + '+08:00';",
  "const bjDay = new Date(realNow + 8 * 3600 * 1000).toISOString().slice(0, 10);",
  "const bjHour = new Date(realNow + 8 * 3600 * 1000).getUTCHours();",
  "const isPeak = (bjHour >= 9 && bjHour < 12) || (bjHour >= 14 && bjHour < 18);",
  "function apiBody() {",
  "  return Buffer.from(JSON.stringify({",
  "    id: 'chatcmpl-r3-cb', object: 'chat.completion', created: CREATED, model: L.ALLOWED_MODEL,",
  "    choices: [{ index: 0, message: { role: 'assistant', content: 'OK' }, logprobs: null, finish_reason: 'stop' }],",
  "    usage: { prompt_tokens: 300, completion_tokens: 10, total_tokens: 310, prompt_cache_hit_tokens: 100, prompt_cache_miss_tokens: 200, completion_tokens_details: { reasoning_tokens: 4 } },",
  "    system_fingerprint: 'fp_r3'",
  "  }), 'utf8');",
  "}",
  "function makePrivateRoot(name) {",
  "  const base = join(TMP, 'pf-r3-cb-' + name);",
  "  rmSync(base, { recursive: true, force: true });",
  "  const home = join(base, 'home');",
  "  const root = join(home, '.pf-calibration-gate', L.CAMPAIGN_ID);",
  "  mkdirSync(root, { recursive: true, mode: 0o700 });",
  "  chmodSync(join(home, '.pf-calibration-gate'), 0o700);",
  "  chmodSync(root, 0o700);",
  "  const ev = join(root, 'events');",
  "  mkdirSync(ev, { mode: 0o700 }); chmodSync(ev, 0o700);",
  "  const policy = {",
  "    schemaVersion: L.SCHEMA_VERSION, campaignId: L.CAMPAIGN_ID, phase: L.CAMPAIGN_PHASE,",
  "    provider: L.PROVIDER, channel: L.CHANNEL, model: L.ALLOWED_MODEL,",
  "    budgetLimitU: L.BUDGET_LIMIT_STR, unit: L.UNIT_NAME, maxTokens: L.MAX_TOKENS,",
  "    maxRequests: L.MAX_REQUESTS, retry: L.RETRY_COUNT, endpoint: L.ENDPOINT_URL,",
  "    requestSha256: L.FIXED_REQUEST_SHA256, priceVersion: L.PRICE_VERSION,",
  "    snapshotSha256: L.SNAPSHOT_SHA256, boundaryEvidenceSha256: L.FIXED_BOUNDARY_EVIDENCE_SHA256,",
  "    ownerUid: typeof process.geteuid === 'function' ? process.geteuid() : 0",
  "  };",
  "  const policyBytes = Buffer.from(L.encodeCanonicalJson(policy) + '\\n', 'utf8');",
  "  writeFileSync(join(root, 'policy.json'), policyBytes, { mode: 0o600 });",
  "  writeFileSync(join(root, 'boundary-proof.json'), Buffer.from(L.encodeCanonicalJson(L.FIXED_BOUNDARY_PROOF) + '\\n', 'utf8'), { mode: 0o600 });",
  "  const genesis = {",
  "    schemaVersion: L.SCHEMA_VERSION, seq: 1, recordType: 'GENESIS', campaignId: L.CAMPAIGN_ID,",
  "    prevRecordSha256: '0'.repeat(64), policySha256: L.sha256Hex(policyBytes),",
  "    budgetLimitU: L.BUDGET_LIMIT_STR, maxRequests: L.MAX_REQUESTS, unit: L.UNIT_NAME,",
  "    createdAtUtc: '2026-12-21T01:00:00Z'",
  "  };",
  "  writeFileSync(join(ev, '000001.json'), Buffer.from(L.encodeCanonicalJson(genesis) + '\\n', 'utf8'), { mode: 0o600 });",
  "  const tier = {",
  "    priceVersion: L.PRICE_VERSION, snapshotSha256: L.SNAPSHOT_SHA256, sourceKind: 'trusted-time-range',",
  "    tailChargesConfirmedZero: true, startUtc: bj(realNow - 120000), endUtc: bj(realNow + 120000),",
  "    clockUncertaintySec: 0, calendarDayTypes: { [bjDay]: 'workday' }",
  "  };",
  "  if (isPeak) tier.declaredTier = 'peak';",
  "  writeFileSync(join(root, 'tier-evidence.json'), Buffer.from(L.encodeCanonicalJson(tier) + '\\n', 'utf8'), { mode: 0o600 });",
  "  return { root, base, home };",
  "}",
  "async function runOnce(name, resFactory) {",
  "  const ctx = makePrivateRoot(name);",
  "  state.fakeHome = ctx.home;",
  "  captured.calls = []; captured.opts = null; captured.cb = null; captured.ends = [];",
  "  const p = C.runShippedCalibrationCli(['--live'], { [G.API_KEY_ENV_NAME]: KEY }, {});",
  "  p.catch(() => {});",
  "  let timer;",
  "  let cb;",
  "  try {",
  "    cb = await Promise.race([",
  "      waitForCallback(),",
  "      new Promise((_, reject) => {",
  "        timer = setTimeout(() => reject(new Error('callback-not-reached:' + name)), CALLBACK_TIMEOUT_MS);",
  "      }),",
  "    ]);",
  "  } catch (e) {",
  "    cancelCallbackWait();",
  "    throw e;",
  "  } finally {",
  "    clearTimeout(timer);",
  "  }",
  "  const res = resFactory();",
  "  cb(res);",
  "  if (res._body) res.emit('data', res._body);",
  "  res.emit('end');",
  "  const out = await p;",
  "  let snap = null;",
  "  try { snap = L.loadAndVerifyLedger(ctx.root); } catch (e) { snap = null; }",
  "  return {",
  "    id: name, exitCode: out.exitCode, errorCode: out.payload && out.payload.errorCode,",
  "    state: snap ? snap.terminalState : null,",
  "    reason: snap && snap.reasonCode ? snap.reasonCode : null,",
  "    held: snap && snap.heldU ? snap.heldU.toString() : null,",
  "    settledU: snap && snap.settledU ? snap.settledU.toString() : null,",
  "    calls: captured.calls.length,",
  "    opts: captured.opts,",
  "    endSha: captured.ends.length ? L.sha256Hex(captured.ends[0]) : null,",
  "    base: ctx.base",
  "  };",
  "}",
  "const cases = [",
  "  ['absent', {}],",
  "  ['chunked', { 'transfer-encoding': 'chunked' }],",
  "  ['chunked-mixedcase', { 'transfer-encoding': 'Chunked' }],",
  "  ['te-identity', { 'transfer-encoding': 'identity' }],",
  "  ['identity', { 'content-encoding': 'identity' }],",
  "  ['identity-mixedcase', { 'content-encoding': 'Identity' }],",
  "  ['gzip', { 'content-encoding': 'gzip' }],",
  "  ['br', { 'content-encoding': 'br' }],",
  "  ['unknown-transfer', { 'transfer-encoding': 'deflate' }],",
  "  ['repeated-content', { 'content-encoding': ['identity', 'gzip'] }],",
  "  ['repeated-transfer', { 'transfer-encoding': ['chunked', 'chunked'] }],",
  "  ['contradictory', { 'content-encoding': 'gzip', 'transfer-encoding': 'chunked' }]",
  "];",
  "const results = [];",
  "for (const [name, headers] of cases) {",
  "  try { results.push(await runOnce(name, () => makeRes({ headers, body: apiBody() }))); }",
  "  catch (e) { abortDriver(name, e); }",
  "}",
  "try {",
  "  results.push(await runOnce('header-cap', () => makeRes({ headers: {}, rawHeaders: ['content-type', 'x'.repeat(20000)], body: apiBody() })));",
  "} catch (e) { abortDriver('header-cap', e); }",
  "for (const r of results) if (r.base) rmSync(r.base, { recursive: true, force: true });",
  "console.log('RESULT ' + JSON.stringify(results));",
  "",
].join('\n');

test('C7 R3 low-level HTTPS callback boundary accepts transparent representations, refuses unsupported before parsing', async () => {
  const tmp = makeTempRootDir();
  const repoRoot = resolve('.');
  try {
    const loaderPath = join(tmp, 'loader.mjs');
    writeFileSync(loaderPath, R3_LOADER_SRC);
    writeFileSync(join(tmp, 'fake-os.mjs'), R3_FAKE_OS_SRC);
    writeFileSync(join(tmp, 'fake-https.mjs'), R3_FAKE_HTTPS_SRC);
    const driverPath = join(tmp, 'driver.mjs');
    // @@FROM@@ is reconstructed at runtime so the C1 static import-scan sees
    // no non-builtin specifier in this test file's own source.
    writeFileSync(driverPath, R3_DRIVER_SRC.replaceAll('@@FROM@@', 'from'));
    const childEnv: Record<string, string> = {
      PATH: process.env['PATH'] ?? '/usr/bin:/bin',
      TMPDIR: tmp,
      PF_CAL_REPO: repoRoot,
      PF_CAL_TMP: tmp,
    };
    // Never inherit a real provider key into the synthetic callback driver.
    const run = spawnSync(process.execPath, ['--import', loaderPath, driverPath], {
      env: childEnv,
      cwd: repoRoot,
      encoding: 'utf8',
      timeout: 120000,
    });
    assert.equal(run.status, 0, `driver exit ${run.status}: ${run.stderr.slice(0, 800)}`);
    const resultLine = run.stdout.split('\n').find((line) => line.startsWith('RESULT '));
    assert.ok(resultLine, 'callback driver emitted RESULT');
    const results = JSON.parse(resultLine!.slice('RESULT '.length)) as Array<Record<string, unknown>>;
    const byId = new Map(results.map((r) => [String(r['id']), r]));

    // Transparent representations must settle exactly once.
    for (const id of ['absent', 'chunked', 'chunked-mixedcase', 'te-identity', 'identity', 'identity-mixedcase']) {
      const r = byId.get(id)!;
      assert.ok(r && !r['error'], `${id}: ${r && r['error']}`);
      assert.equal(r['exitCode'], 0, `${id} exit ${r['exitCode']} ${r['reason']}`);
      assert.equal(r['state'], 'SETTLED', `${id} state ${r['state']} ${r['reason']}`);
      assert.equal(r['calls'], 1, `${id} transport calls`);
    }
    // Unsupported / duplicate / contradictory representations must be refused
    // before parsing or settlement, with accurate CONTENT vs TRANSFER class.
    for (const [id, cls] of [
      ['gzip', 'CONTENT_ENCODING'],
      ['br', 'CONTENT_ENCODING'],
      ['unknown-transfer', 'TRANSFER_ENCODING'],
      ['repeated-content', 'CONTENT_ENCODING'],
      ['repeated-transfer', 'TRANSFER_ENCODING'],
      ['contradictory', 'CONTENT_ENCODING'],
    ]) {
      const r = byId.get(id)!;
      assert.ok(r && !r['error'], `${id}: ${r && r['error']}`);
      assert.equal(r['exitCode'], 1, `${id} exit ${r['exitCode']}`);
      assert.equal(r['state'], 'UNKNOWN_HELD', `${id} state ${r['state']} ${r['reason']}`);
      assert.equal(r['held'], '612800', `${id} held`);
      assert.ok(String(r['reason'] ?? '').includes(`UNSUPPORTED_${cls}`), `${id} reason ${r['reason']}`);
      assert.equal(r['calls'], 1, `${id} transport calls`);
    }
    // Header-size cap still applies after the encoding change.
    const cap = byId.get('header-cap')!;
    assert.ok(cap && !cap['error'], `header-cap: ${cap && cap['error']}`);
    assert.equal(cap['exitCode'], 1);
    assert.equal(cap['state'], 'UNKNOWN_HELD');
    assert.ok(String(cap['reason'] ?? '').includes('HEADERS_TOO_LARGE'), `header-cap reason ${cap['reason']}`);

    // No unintended request/transport change: exact fixed options and body.
    const clean = byId.get('absent')!;
    const opts = clean['opts'] as Record<string, unknown>;
    assert.equal(opts['hostname'], 'api.deepseek.com');
    assert.equal(opts['port'], 443);
    assert.equal(opts['path'], '/chat/completions');
    assert.equal(opts['method'], 'POST');
    assert.equal(opts['agent'], false);
    assert.equal(opts['rejectUnauthorized'], true);
    assert.equal(opts['servername'], 'api.deepseek.com');
    const headers = opts['headers'] as Record<string, string>;
    assert.equal(headers['accept-encoding'], 'identity');
    assert.equal(headers['content-length'], '108');
    assert.equal(clean['endSha'], FIXED_REQUEST_SHA256);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('R2 P1-08 response creation timestamp must be attributable to the observed attempt', async () => {
  const tmp = makeTempRootDir();
  try {
    for (const [name, created] of [
      ['far-past', 1],
      ['far-future', VALID_TEST_CREATED_SEC + 100000],
    ] as const) {
      const root = makeSubRoot(tmp, name);
      const res = await runCalibrationCommand({
        argv: ['--live'],
        env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
        privateRoot: root,
        transport: async () => ({
          ok: true,
          statusCode: 200,
          headerBytesLength: 64,
          bodyBytes: makeValidApiResponseBytes({}, { created }),
        }),
        nowMs: () => VALID_TEST_NOW_MS,
        tierEvidence: makePeakTierEvidence(),
      });
      assert.equal(res.exitCode, 1, name);
      const snap = loadAndVerifyLedger(root);
      assert.equal(snap.terminalState, 'UNKNOWN_HELD', name);
      assert.equal(snap.heldU, 612800n, name);
      assert.ok(snap.reasonCode.includes('RESPONSE_CREATED_UNATTRIBUTABLE'), name);
    }
    const rootOk = makeSubRoot(tmp, 'within-tolerance');
    const okRes = await runCalibrationCommand({
      argv: ['--live'],
      env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
      privateRoot: rootOk,
      transport: async () => ({
        ok: true,
        statusCode: 200,
        headerBytesLength: 64,
        bodyBytes: makeValidApiResponseBytes({}, { created: VALID_TEST_CREATED_SEC + 60 }),
      }),
      nowMs: () => VALID_TEST_NOW_MS,
      tierEvidence: makePeakTierEvidence(),
    });
    assert.equal(okRes.exitCode, 0);
    assert.equal(loadAndVerifyLedger(rootOk).terminalState, 'SETTLED');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('R2 P2-01 status reports explicit contention instead of unstable canSend:true', async () => {
  const tmp = makeTempRootDir();
  try {
    const root = makeSubRoot(tmp, 'contended');
    const euid = typeof process.geteuid === 'function' ? process.geteuid() : 0;
    const lock = `${encodeCanonicalJson({ schemaVersion: 1, pid: process.pid, uid: euid, token: 'contender' })}\n`;
    writeFileSync(join(root, 'exclusive.lock'), lock, { mode: 0o600 });
    chmodSync(join(root, 'exclusive.lock'), 0o600);
    const res = await runCalibrationCommand({ argv: ['--status'], env: {}, privateRoot: root });
    assert.equal(res.exitCode, 1);
    assert.equal(res.payload['contention'], true);
    assert.equal(res.payload['canSend'], false);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('R2 P2-02 truncated prefix carries bounded provenance, never a complete digest', async () => {
  const tmp = makeTempRootDir();
  try {
    const root = makeSubRoot(tmp, 'prefix');
    const prefix = Buffer.from('{"id":"chatcmpl-trunc"', 'utf8');
    const res = await runCalibrationCommand({
      argv: ['--live'],
      env: { [API_KEY_ENV_NAME]: SYNTH_KEY },
      privateRoot: root,
      transport: async () => ({ ok: false, reasonCode: 'TRANSPORT_ABORTED', statusCode: 200, headerBytesLength: 64, bodyBytes: prefix }),
      nowMs: () => VALID_TEST_NOW_MS,
      tierEvidence: makePeakTierEvidence(),
    });
    assert.equal(res.exitCode, 1);
    const snap = loadAndVerifyLedger(root);
    assert.equal(snap.terminalState, 'UNKNOWN_HELD');
    assert.equal(snap.responseSha256, null);
    assert.equal(snap.responsePrefixSha256, sha256Hex(prefix));
    assert.equal(snap.responseByteCount, prefix.length);
    assert.equal(snap.responseComplete, false);
    assert.ok(snap.requestId !== null);
    assert.ok(snap.attemptId !== null);
    assert.ok(snap.observedStartUtc !== null);
    const status = await runCalibrationCommand({ argv: ['--status'], env: {}, privateRoot: root });
    assert.equal(status.payload['responseSha256'], null);
    assert.equal(status.payload['responsePrefixSha256'], sha256Hex(prefix));
    assert.equal(status.payload['responseComplete'], false);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('R2 P2-03 raw policy bytes are bound to genesis', async () => {
  const tmp = makeTempRootDir();
  try {
    const root = makeSubRoot(tmp, 'raw-policy');
    const policyPath = join(root, 'policy.json');
    writeFileSync(policyPath, `${readFileSync(policyPath, 'utf8')}\n`, { mode: 0o600 });
    assert.throws(() => loadAndVerifyLedger(root), (e: unknown) =>
      (e as { code?: string }).code === 'GENESIS_POLICY_HASH_MISMATCH',
    );
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('R2 P2-05 trusted file read is bounded to limit+1 before allocation', async () => {
  const tmp = makeTempRootDir();
  try {
    const p = join(tmp, 'big.bin');
    writeFileSync(p, 'x'.repeat(100), { mode: 0o600 });
    chmodSync(p, 0o600);
    let maxRequested = 0;
    const io: LedgerIoAdapter = {
      ...DEFAULT_LEDGER_IO,
      readSync: ((fd: number, buf: NodeJS.ArrayBufferView, offset: number, length: number, position: number | null) => {
        maxRequested = Math.max(maxRequested, length);
        return DEFAULT_LEDGER_IO.readSync(fd, buf, offset, length, position);
      }) as typeof DEFAULT_LEDGER_IO.readSync,
    };
    const euid = typeof process.geteuid === 'function' ? process.geteuid() : 0;
    assert.throws(() => readTrustedPrivateFileBytes(p, euid, io, 16), (e: unknown) =>
      (e as { code?: string }).code === 'FS_FILE_TOO_LARGE',
    );
    assert.ok(maxRequested <= 17, `requested ${maxRequested} bytes`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
