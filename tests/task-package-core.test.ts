import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TaskPackageError, parseTaskPackageCommon } from '../src/core/task-package.ts';
const parseTaskPackage = (text: string) => parseTaskPackageCommon(text).task;

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FIXTURES = join(ROOT, 'tests/fixtures/task-package');

function taskText(dir: string): string {
  return readFileSync(join(FIXTURES, dir, 'task.json'), 'utf8');
}

function expectError(text: string, pattern: RegExp): void {
  assert.throws(
    () => parseTaskPackageCommon(text),
    (error: unknown) => {
      if (!(error instanceof TaskPackageError)) return false;
      assert.match(error.message, pattern);
      return true;
    },
  );
}

test('F0 flat task package: the shared parser reads every top-level field and reports no warnings', () => {
  const { task, warnings } = parseTaskPackageCommon(taskText('flat'));

  assert.deepEqual(warnings, []);
  assert.equal(task.id, 'P0F-FLAT');
  assert.equal(task.title, '扁平任务包贯通');
  assert.equal(task.readOnly, false);
  assert.deepEqual(task.allowedPaths, ['src/**', 'tests/**']);
  assert.deepEqual(task.forbiddenPaths, ['package.json']);
  assert.equal(task.reviewer, '主会话');
  assert.equal(task.reviewLevel, 'L2');
  assert.equal(task.criteria.length, 1);
  assert.equal(task.criteria[0]?.id, 'A1');
  assert.equal(task.criteria[0]?.statement, 'brief 与 check-return 读取同一份任务包且字段生效');
  assert.equal(task.criteria[0]?.evidence, '两个命令均 exit 0');
});

test('F0 legacy nesting: normalized to top-level fields with a visible migration warning per field', () => {
  const { task, warnings } = parseTaskPackageCommon(taskText('legacy'));

  assert.equal(task.readOnly, false);
  assert.deepEqual(task.allowedPaths, ['src/**']);
  assert.deepEqual(task.forbiddenPaths, ['package.json']);
  assert.equal(task.reviewer, '主会话');
  assert.equal(task.reviewLevel, 'L2');

  assert.equal(warnings.length, 5);
  for (const warning of warnings) {
    assert.match(warning, /^Warning: /);
    assert.match(warning, /Migrate|migrat/i);
    assert.match(warning, /legacy nested/i);
  }
  const joined = warnings.join('\n');
  for (const field of [
    'access.read_only',
    'access.allowed_paths',
    'access.forbidden_paths',
    'review.reviewer',
    'review.level',
  ]) {
    assert.ok(joined.includes(field), `migration warning should name field ${field}`);
  }
});

test('F0 conflicts: top level wins, nested values are ignored, and each one gets a conflict warning', () => {
  const { task, warnings } = parseTaskPackageCommon(taskText('conflict'));

  assert.equal(task.readOnly, false);
  assert.deepEqual(task.allowedPaths, ['src/core/**']);
  assert.deepEqual(task.forbiddenPaths, ['package.json']);
  assert.equal(task.reviewer, '主会话');
  assert.equal(task.reviewLevel, 'L2');

  assert.equal(warnings.length, 5);
  const joined = warnings.join('\n');
  for (const warning of warnings) {
    assert.match(warning, /^Warning: /);
    assert.match(warning, /conflict/i);
    assert.match(warning, /top-level wins/i);
  }
  assert.ok(joined.includes('access.allowed_paths'));
  assert.ok(joined.includes('review.level'));
});

test('F0 parser is repeatable: same input twice gives the same result', () => {
  const first = parseTaskPackageCommon(taskText('legacy'));
  const second = parseTaskPackageCommon(taskText('legacy'));

  assert.deepEqual(first, second);
});

test('F0 flat parsing: parseTaskPackageCommon reads both flat and legacy packages', () => {
  const flat = parseTaskPackage(taskText('flat'));
  assert.deepEqual(flat.allowedPaths, ['src/**', 'tests/**']);
  assert.equal(flat.reviewer, '主会话');

  const legacy = parseTaskPackage(taskText('legacy'));
  assert.deepEqual(legacy.allowedPaths, ['src/**']);
  assert.equal(legacy.reviewer, '主会话');
  assert.equal(legacy.reviewLevel, 'L2');
});

test('F0 type errors: name the field and do not silently treat it as empty', () => {
  expectError(
    JSON.stringify({ id: 'T', criteria: [{ id: 'A1' }], allowed_paths: 'src/**' }),
    /allowed_paths.*array of strings/,
  );
  expectError(
    JSON.stringify({ id: 'T', criteria: [{ id: 'A1' }], read_only: 'false' }),
    /read_only.*boolean/,
  );
  expectError(
    JSON.stringify({
      id: 'T',
      criteria: [{ id: 'A1' }],
      access: { read_only: false, allowed_paths: 7 },
    }),
    /access\.allowed_paths/,
  );
  expectError(
    JSON.stringify({ id: 'T', criteria: [{ id: 'A1' }], review: [] }),
    /review must be an object/,
  );
  expectError(JSON.stringify({ id: 'T', criteria: [] }), /criteria/);
});

function docImpactTask(docImpact?: unknown): string {
  const task: Record<string, unknown> = { id: 'T-DOC', criteria: [{ id: 'A1' }] };
  if (docImpact !== undefined) task.doc_impact = docImpact;
  return JSON.stringify(task);
}

test('DOC-IMPACT parsing: update is posix-normalized, note is trimmed; legacy packages have no field', () => {
  const { task, warnings } = parseTaskPackageCommon(
    docImpactTask({ update: ['./docs/DESIGN.md', 'docs\\RUNBOOK.md'], note: '  sync docs  ' }),
  );

  assert.deepEqual(warnings, []);
  assert.deepEqual(task.docImpact, {
    update: ['docs/DESIGN.md', 'docs/RUNBOOK.md'],
    note: 'sync docs',
  });

  const legacy = parseTaskPackageCommon(docImpactTask()).task;
  assert.equal(legacy.docImpact, undefined);
});

test('DOC-IMPACT parsing: update-only and note-only are both valid; at least one is required', () => {
  const updateOnly = parseTaskPackage(docImpactTask({ update: ['docs/DESIGN.md'] }));
  assert.deepEqual(updateOnly.docImpact, { update: ['docs/DESIGN.md'] });

  const noteOnly = parseTaskPackage(docImpactTask({ note: 'no doc updates needed' }));
  assert.deepEqual(noteOnly.docImpact, { note: 'no doc updates needed' });
});

test('DOC-IMPACT validation: empty object/empty array/bad types/blank items are each named', () => {
  expectError(docImpactTask({}), /doc_impact.*update.*note/);
  expectError(docImpactTask({ update: [] }), /doc_impact\.update must not be empty/);
  expectError(docImpactTask({ update: 'docs/DESIGN.md' }), /doc_impact\.update.*array of strings/);
  expectError(docImpactTask({ update: [42] }), /doc_impact\.update\[0\]/);
  expectError(docImpactTask({ update: ['   '] }), /doc_impact\.update\[0\].*non-empty/);
  expectError(docImpactTask({ note: 42 }), /doc_impact\.note.*string/);
  expectError(docImpactTask({ note: '   ' }), /doc_impact\.note.*non-empty/);
  expectError(docImpactTask(null), /doc_impact.*must be an object/);
  expectError(docImpactTask(['docs/DESIGN.md']), /doc_impact.*must be an object/);
});

test('DOC-IMPACT validation: absolute paths and .. segments are rejected', () => {
  for (const path of [
    '/docs/DESIGN.md',
    'C:\\docs\\DESIGN.md',
    'C:/docs/DESIGN.md',
    '\\\\server\\share\\DESIGN.md',
  ]) {
    expectError(docImpactTask({ update: [path] }), /doc_impact\.update\[0\].*absolute path/);
  }
  for (const path of ['..', '../docs/DESIGN.md', 'docs/../DESIGN.md', 'docs/..']) {
    expectError(docImpactTask({ update: [path] }), /doc_impact\.update\[0\].*\.\./);
  }
});

test('DOC-IMPACT parsing is deterministic: same input twice is byte-identical', () => {
  const text = docImpactTask({ update: ['docs/DESIGN.md'], note: 'sync' });
  assert.deepEqual(parseTaskPackageCommon(text), parseTaskPackageCommon(text));
});

const DISPATCH_CONTRACT = {
  schema_version: 1,
  plan_version: 2,
  approval_ref: 'OWNER-2',
  seal_path: '/outside/seal.json',
  seal_sha256: 'a'.repeat(64),
  protected_paths: ['./probes/**'],
  probe_ids: ['PROBE-1'],
};

function dispatchContractTask(contract: unknown): string {
  return JSON.stringify({ id: 'T-SEAL', criteria: [{ id: 'C1' }], dispatch_contract: contract });
}

test('dispatch_contract is optional and parses supported protected path declarations', () => {
  assert.equal(Object.hasOwn(parseTaskPackage(taskText('legacy')), 'dispatchContract'), false);
  assert.deepEqual(parseTaskPackage(dispatchContractTask(DISPATCH_CONTRACT)).dispatchContract, {
    schemaVersion: 1,
    planVersion: 2,
    approvalRef: 'OWNER-2',
    sealPath: '/outside/seal.json',
    sealSha256: 'a'.repeat(64),
    protectedPaths: ['probes/**'],
    probeIds: ['PROBE-1'],
  });
  const noProbes = { ...DISPATCH_CONTRACT, protected_paths: [], probe_ids: [] };
  assert.deepEqual(parseTaskPackage(dispatchContractTask(noProbes)).dispatchContract?.probeIds, []);
});

test('dispatch_contract rejects malformed fields and names each field', () => {
  expectError(dispatchContractTask(null), /dispatch_contract must be an object/);
  const cases: Array<[string, unknown[]]> = [
    ['schema_version', [undefined, '1', 2]],
    ['plan_version', [undefined, '2', 0, 1.5]],
    ['approval_ref', [undefined, 2, ' ']],
    ['seal_path', [undefined, false, ' ', 'seal\0.json']],
    ['seal_sha256', [undefined, 'a', 'A'.repeat(64), 'a'.repeat(64) + '\n']],
    ['protected_paths', [undefined, 'probe/**', [null], ['/probe'], ['../probe'], ['probe/*.ts'], ['C:probe'], ['probe\0.txt']]],
    ['probe_ids', [undefined, 'PROBE-1', [1], [' '], ['PROBE-1', 'PROBE-1']]],
  ];
  for (const [field, invalidValues] of cases) {
    for (const value of invalidValues) {
      expectError(dispatchContractTask({ ...DISPATCH_CONTRACT, [field]: value }), new RegExp(`dispatch_contract\\.${field}`));
    }
  }
});

// --- PF-EXP-01 C1: `experience` is parsed once, here, and shared by brief / dispatch / check-return ---

function experienceTask(experience: unknown): string {
  const task: Record<string, unknown> = { id: 'T-EXP', criteria: [{ id: 'C1' }] };
  if (experience !== undefined) task.experience = experience;
  return JSON.stringify(task);
}

test('PF-EXP-01 C1: an omitted experience stays absent; an explicit object keeps the four existing field types', () => {
  assert.equal(parseTaskPackage(experienceTask(undefined)).experience, undefined);
  assert.deepEqual(parseTaskPackage(experienceTask({})).experience, {});
  assert.deepEqual(
    parseTaskPackage(
      experienceTask({
        note: '  三源检索完成。  ',
        candidates: [
          { id: 'L-001', hit: 'role=builder', rule: '共享纯函数', why: '跨入口一致', evidence: 'DESIGN' },
          { id: 'L-002' },
        ],
        rejected: [{ id: 'L-007', reason: '误命中' }],
        added: [{ id: 'L-020', reason: '机器未覆盖' }],
      }),
    ).experience,
    {
      note: '三源检索完成。',
      candidates: [
        { id: 'L-001', hit: 'role=builder', rule: '共享纯函数', why: '跨入口一致', evidence: 'DESIGN' },
        { id: 'L-002' },
      ],
      rejected: [{ id: 'L-007', reason: '误命中' }],
      added: [{ id: 'L-020', reason: '机器未覆盖' }],
    },
  );
  // Zero and three candidates are legal; empty arrays are legal.
  assert.deepEqual(parseTaskPackage(experienceTask({ candidates: [], rejected: [], added: [] })).experience, {
    candidates: [],
    rejected: [],
    added: [],
  });
  assert.equal(
    parseTaskPackage(experienceTask({ candidates: [{ id: 'L-1' }, { id: 'L-2' }, { id: 'L-3' }] })).experience
      ?.candidates?.length,
    3,
  );
});

test('PF-EXP-01 C1: invalid experience shapes exit 2 via the shared parser, naming the field', () => {
  const cases: Array<[unknown, RegExp]> = [
    [null, /experience must be an object/],
    [[], /experience must be an object/],
    ['x', /experience must be an object/],
    [{ note: 1 }, /experience\.note must be a string/],
    [{ note: ['x'] }, /experience\.note must be a string/],
    [{ candidates: 'x' }, /experience\.candidates must be an array/],
    [{ candidates: [1] }, /experience\.candidates\[0\] must be an object/],
    [{ candidates: [{ id: 7 }] }, /experience\.candidates\[0\]\.id must be a string/],
    [{ candidates: [{}, {}, {}, {}] }, /experience\.candidates.*at most 3/],
    [{ rejected: 5 }, /experience\.rejected must be an array/],
    [{ rejected: ['x'] }, /experience\.rejected\[0\] must be an object/],
    [{ rejected: [{ reason: 1 }] }, /experience\.rejected\[0\]\.reason must be a string/],
    [{ added: 'x' }, /experience\.added must be an array/],
    [{ added: [{ id: false }] }, /experience\.added\[0\]\.id must be a string/],
  ];
  for (const [experience, pattern] of cases) {
    expectError(experienceTask(experience), pattern);
  }
});

// ---------------------------------------------------------------------------
// PF-AUTHOR-01A: the shared parser accepts optional top-level authoring and
// strictly validates its shape before every other optional field.
// ---------------------------------------------------------------------------

const AUTHORING_SHA = 'b'.repeat(64);

test('PF-AUTHOR-01A C1: the shared parser exposes a valid authoring declaration and plan_version', () => {
  const base = { id: 'AUTH-CORE', criteria: [{ id: 'C1' }], plan_version: 3 };
  const { task, warnings } = parseTaskPackageCommon(JSON.stringify({
    ...base,
    authoring: {
      seat: 'Astra',
      output_ref: 'session-09/AUTH-CORE/v3',
      content_sha256: AUTHORING_SHA,
    },
  }));
  assert.deepEqual(warnings, []);
  assert.equal(task.planVersion, 3);
  assert.deepEqual(task.authoring, {
    seat: 'Astra',
    outputRef: 'session-09/AUTH-CORE/v3',
    contentSha256: AUTHORING_SHA,
  });
});

test('PF-AUTHOR-01A C1: authoring shape errors name authoring.<field> through the shared parser', () => {
  const base = { id: 'AUTH-CORE', criteria: [{ id: 'C1' }], plan_version: 1 };
  const cases: Array<[unknown, RegExp]> = [
    [[], /authoring must be an object/],
    [{ seat: '', output_ref: 's/AUTH-CORE/v1', content_sha256: AUTHORING_SHA }, /authoring\.seat must be a non-empty string/],
    [{ seat: 'Astra', output_ref: 7, content_sha256: AUTHORING_SHA }, /authoring\.output_ref must be a string/],
    [{ seat: 'Astra', output_ref: 's/AUTH-CORE/v1', content_sha256: 'B'.repeat(64) }, /authoring\.content_sha256 must be 64 lowercase hexadecimal/],
    [{ seat: 'Astra', output_ref: 's/AUTH-CORE/v1', content_sha256: AUTHORING_SHA, waiver: [] }, /authoring\.waiver must be an object/],
    [{ seat: 'Astra', output_ref: 's/AUTH-CORE/v1', content_sha256: AUTHORING_SHA, waiver: { approval_ref: 'a' } }, /authoring\.waiver\.reason must be a string/],
  ];
  for (const [authoring, pattern] of cases) {
    expectError(JSON.stringify({ ...base, authoring }), pattern);
  }
});

test('PF-AUTHOR-01A C1: a legacy package keeps no authoring field and no new warning', () => {
  const { task, warnings } = parseTaskPackageCommon(taskText('flat'));
  assert.equal(task.authoring, undefined);
  assert.equal(task.planVersion, undefined);
  assert.deepEqual(warnings, []);
});
