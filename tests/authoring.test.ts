import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AuthoringError,
  assertAuthoringDeclaration,
  validateAuthoring,
} from '../src/core/authoring.ts';
import { TaskPackageError, parseTaskPackageCommon } from '../src/core/task-package.ts';

const SHA = 'a'.repeat(64);
const BASE = {
  id: 'AUTH-01',
  role: 'builder',
  objective: 'authoring contract',
  plan_version: 2,
  criteria: [{ id: 'C1', statement: 'authoring is validated', evidence: 'tests/authoring.test.ts' }],
};

function task(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { ...BASE, ...extra };
}

function authoring(extra: Record<string, unknown> = {}): Record<string, unknown> {
  const value: Record<string, unknown> = {
    seat: 'MiniMax M4 via CodeBuddy',
    output_ref: 'session-01/AUTH-01/v2',
    content_sha256: SHA,
    waiver: {
      approval_ref: 'owner-msg-1',
      reason: 'Astra unavailable',
      substitute: 'MiniMax M4 via CodeBuddy',
    },
    ...extra,
  };
  // `undefined` in an override means "omit the key", never "present but undefined".
  for (const key of Object.keys(value)) {
    if (value[key] === undefined) delete value[key];
  }
  return value;
}

function parse(value: Record<string, unknown>) {
  return parseTaskPackageCommon(JSON.stringify(value));
}

function expectRejected(value: Record<string, unknown>, pattern: RegExp): void {
  assert.throws(
    () => parse(value),
    (error: unknown) => {
      assert.ok(error instanceof TaskPackageError, `expected TaskPackageError, got ${String(error)}`);
      assert.match(error.message, /Task package "AUTH-01"/, 'the task id must be named');
      assert.match(error.message, /field authoring/, 'the authoring field must be named');
      assert.match(error.message, pattern);
      return true;
    },
  );
}

// ---------------------------------------------------------------------------
// C1 / C3 shape matrix: authoring, seat, output_ref, content_sha256 and waiver.
// ---------------------------------------------------------------------------

test('C3 shape: authoring must be a non-array object', () => {
  for (const value of [null, [], 'x', 7, true]) {
    expectRejected(task({ authoring: value }), /authoring must be an object/);
  }
});

test('C3 shape: seat and output_ref must be non-empty strings', () => {
  expectRejected(task({ authoring: authoring({ seat: undefined }) }), /authoring\.seat must be a string/);
  expectRejected(task({ authoring: authoring({ seat: 7 }) }), /authoring\.seat must be a string/);
  expectRejected(task({ authoring: authoring({ seat: '' }) }), /authoring\.seat must be a non-empty string/);
  expectRejected(task({ authoring: authoring({ seat: '   ' }) }), /authoring\.seat must be a non-empty string/);
  expectRejected(task({ authoring: authoring({ output_ref: undefined }) }), /authoring\.output_ref must be a string/);
  expectRejected(task({ authoring: authoring({ output_ref: 7 }) }), /authoring\.output_ref must be a string/);
  expectRejected(task({ authoring: authoring({ output_ref: '' }) }), /authoring\.output_ref must be a non-empty string/);
});

test('C3 shape: content_sha256 must be exactly 64 lowercase hexadecimal characters', () => {
  for (const value of [
    undefined,
    7,
    '',
    'A'.repeat(64),
    SHA.slice(0, 63),
    `${SHA.slice(0, 63)}g`,
    `${SHA}0`,
  ]) {
    expectRejected(task({ authoring: authoring({ content_sha256: value }) }), /authoring\.content_sha256 must be 64 lowercase hexadecimal/);
  }
});

test('C3 shape: waiver must be a non-array object with three non-empty strings', () => {
  for (const value of [null, [], 'x', 7]) {
    expectRejected(task({ authoring: authoring({ waiver: value }) }), /authoring\.waiver must be an object/);
  }
  for (const key of ['approval_ref', 'reason', 'substitute'] as const) {
    const missing = { ...authoring().waiver as Record<string, unknown> };
    delete missing[key];
    expectRejected(task({ authoring: authoring({ waiver: missing }) }), new RegExp(`authoring\\.waiver\\.${key} must be a string`));
    expectRejected(
      task({ authoring: authoring({ waiver: { ...missing, [key]: 7 } }) }),
      new RegExp(`authoring\\.waiver\\.${key} must be a string`),
    );
    expectRejected(
      task({ authoring: authoring({ waiver: { ...missing, [key]: '  ' } }) }),
      new RegExp(`authoring\\.waiver\\.${key} must be a non-empty string`),
    );
  }
});

// ---------------------------------------------------------------------------
// C1 / C3 semantic matrix: seat / waiver rule and output_ref binding.
// ---------------------------------------------------------------------------

test('C3 seat: a non-Astra seat without waiver is rejected', () => {
  const value = authoring({ seat: 'MiniMax M4 via CodeBuddy', waiver: undefined });
  delete (value as Record<string, unknown>).waiver;
  expectRejected(task({ authoring: value }), /authoring\.seat must be "Astra" or be covered by authoring\.waiver\.substitute/);
});

test('C3 seat: waiver.substitute must literally equal the seat', () => {
  expectRejected(
    task({ authoring: authoring({ seat: 'MiniMax M4 via CodeBuddy', waiver: { approval_ref: 'a', reason: 'r', substitute: 'MiniMax M4' } }) }),
    /must literally equal authoring\.waiver\.substitute/,
  );
  expectRejected(
    task({ authoring: authoring({ seat: 'minimax m4 via codebuddy' }) }),
    /must literally equal authoring\.waiver\.substitute/,
  );
});

test('C3 output_ref: exactly three segments, safe session segment, no absolute path or NUL', () => {
  expectRejected(task({ authoring: authoring({ output_ref: 'session-01/AUTH-01' }) }), /exactly three slash-separated segments/);
  expectRejected(task({ authoring: authoring({ output_ref: 'session-01/AUTH-01/v2/extra' }) }), /exactly three slash-separated segments/);
  expectRejected(task({ authoring: authoring({ output_ref: '/AUTH-01/v2' }) }), /not an absolute path/);
  expectRejected(task({ authoring: authoring({ output_ref: 'C:/AUTH-01/v2' }) }), /not an absolute path/);
  expectRejected(task({ authoring: authoring({ output_ref: '.. /AUTH-01/v2' }) }), /safe single segment/);
  expectRejected(task({ authoring: authoring({ output_ref: 'a..b/AUTH-01/v2' }) }), /safe single segment/);
  expectRejected(task({ authoring: authoring({ output_ref: './AUTH-01/v2' }) }), /safe single segment/);
  expectRejected(task({ authoring: authoring({ output_ref: 'session-01/AUTH-01/v2\0' }) }), /must not contain NUL/);
});

test('C3 output_ref: the second segment is the package id and the third is v<plan_version>', () => {
  expectRejected(task({ authoring: authoring({ output_ref: 'session-01/OTHER/v2' }) }), /second segment "OTHER" must equal task package id "AUTH-01"/);
  expectRejected(task({ authoring: authoring({ output_ref: 'session-01/AUTH-01/v3' }) }), /third segment "v3" must equal v<plan_version> \("v2"\)/);
  expectRejected(task({ authoring: authoring({ output_ref: 'session-01/AUTH-01/v0' }) }), /third segment "v0"/);
  expectRejected(task({ authoring: authoring({ output_ref: 'session-01/AUTH-01/v02' }) }), /third segment "v02"/);
  expectRejected(task({ authoring: authoring({ output_ref: 'session-01/AUTH-01/V2' }) }), /third segment "V2"/);
});

test('C3 output_ref: plan_version must be a positive integer, including when it is missing', () => {
  const noPlan = task({ authoring: authoring() });
  delete noPlan.plan_version;
  expectRejected(noPlan, /requires task package plan_version to be a positive integer/);
  expectRejected(task({ plan_version: 0, authoring: authoring({ output_ref: 'session-01/AUTH-01/v0' }) }), /plan_version to be a positive integer/);
  expectRejected(task({ plan_version: 1.5, authoring: authoring({ output_ref: 'session-01/AUTH-01/v1.5' }) }), /plan_version to be a positive integer/);
  expectRejected(task({ plan_version: '2', authoring: authoring() }), /plan_version to be a positive integer/);
});

// ---------------------------------------------------------------------------
// C3 clean controls: Astra, a complete waiver and an unused Astra waiver.
// ---------------------------------------------------------------------------

test('C3 clean controls: Astra without waiver, non-Astra with a matching waiver and an unused Astra waiver pass', () => {
  const astra = parse(task({ authoring: authoring({ seat: 'Astra', waiver: undefined }) })).task;
  assert.deepEqual(astra.authoring, {
    seat: 'Astra',
    outputRef: 'session-01/AUTH-01/v2',
    contentSha256: SHA,
  });

  const substituted = parse(task({ authoring: authoring() })).task;
  assert.equal(substituted.authoring?.seat, 'MiniMax M4 via CodeBuddy');
  assert.equal(substituted.authoring?.waiver?.substitute, 'MiniMax M4 via CodeBuddy');

  const unusedWaiver = parse(task({ authoring: authoring({ seat: 'Astra' }) })).task;
  assert.equal(unusedWaiver.authoring?.seat, 'Astra');
  assert.equal(unusedWaiver.authoring?.waiver?.approvalRef, 'owner-msg-1');
});

// ---------------------------------------------------------------------------
// C2 / C3 requireDeclaration switch and error priority.
// ---------------------------------------------------------------------------

test('C2 requireDeclaration=true rejects a missing declaration; 01A callers pass false', () => {
  assert.throws(
    () => assertAuthoringDeclaration(undefined, { id: 'AUTH-01', planVersion: 1, requireDeclaration: true }),
    (error: unknown) => {
      assert.ok(error instanceof AuthoringError);
      assert.match(error.message, /Task package "AUTH-01" field authoring is required/);
      return true;
    },
  );
  assert.equal(assertAuthoringDeclaration(undefined, { id: 'AUTH-01', planVersion: 1 }), undefined);
  assert.equal(assertAuthoringDeclaration(undefined, { id: 'AUTH-01', planVersion: 1, requireDeclaration: false }), undefined);
});

test('C3 priority: a bad authoring declaration wins over bad experience and bad path declarations', () => {
  expectRejected(
    task({
      authoring: authoring({ seat: 'nobody' }),
      experience: null,
      allowed_paths: 'src/**',
    }),
    /authoring\.seat/,
  );
});

test('C1 legacy packages: no authoring means no new field, no new warning and the same parse twice', () => {
  const first = parse(task());
  assert.equal(first.task.authoring, undefined);
  assert.equal('authoring' in first.task, false);
  assert.deepEqual(first.warnings, []);
  assert.deepEqual(first, parse(task()));
});

test('C1/C3 validateAuthoring: raw shape and semantics through the one shared function', () => {
  assert.equal(validateAuthoring(undefined, { id: 'AUTH-01', planVersion: 2 }), undefined);
  assert.throws(
    () => validateAuthoring({ seat: 'Astra', output_ref: 's/AUTH-01/v1', content_sha256: SHA }, { id: 'AUTH-01', planVersion: 2 }),
    (error: unknown) => error instanceof AuthoringError && /third segment "v1"/.test(error.message),
  );
});
