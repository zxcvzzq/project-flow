import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatSensitiveHit,
  formatSensitiveHits,
  scanSensitiveFinding,
  scanSensitiveText,
} from '../src/core/sanitize.ts';
import type { LessonFinding } from '../src/core/lesson.ts';

const BENIGN: LessonFinding = {
  trigger: 'change CLI argument parsing and error handling in src/core/score.ts',
  conclusion: 'invalid arguments must fail loudly, never fall back to defaults',
  evidence: 'DESIGN §10.1；tests/cli.test.ts；LESSON-GEN-001',
  scope: 'all CLI commands and the builder role',
  invalidation: 'argument parsing moves to a library that throws on its own',
  reviewDate: '2026-10-28',
};

test('H4 ordinary prose/technical terms/relative paths are not flagged', () => {
  assert.deepEqual(scanSensitiveFinding(BENIGN), []);
  for (const text of [
    'src/core/score.ts',
    'docs/engineering/ledger/经验台账.md',
    'FLOW_HOME / .project-flow',
    'LESSON-GEN-001 and E1_EVIDENCED',
    'builder edits tests/cli.test.ts',
    '2026-10-28',
  ]) {
    assert.deepEqual(scanSensitiveText('证据', text), [], `must not match: ${text}`);
  }
});

test('H4 absolute paths: all seven roots hit, field/kind/match are reported', () => {
  for (const root of ['Users', 'home', 'private', 'var', 'opt', 'srv', 'Volumes']) {
    const text = `reproduce at /${root}/demo/app.log end`;
    const hits = scanSensitiveText('触发信号', text);
    assert.equal(hits.length, 1, `${root} must match`);
    assert.equal(hits[0]?.kind, 'absolute-path');
    assert.equal(hits[0]?.label, 'absolute path');
    assert.equal(hits[0]?.field, '触发信号');
    assert.equal(hits[0]?.match, `/${root}/demo/app.log`);
  }
  // Relative paths, URL paths and variable names are not flagged.
  assert.deepEqual(scanSensitiveText('证据', 'docs/Users/demo.md'), []);
  assert.deepEqual(scanSensitiveText('证据', 'https://example.com/Users/demo'), [
    { field: '证据', kind: 'url', label: 'non-local URL', match: 'https://example.com/Users/demo' },
  ]);
  assert.deepEqual(scanSensitiveText('证据', 'variable=/homepage'), []);
});

test('H4 Windows drive paths hit', () => {
  const hits = scanSensitiveText('证据', String.raw`C:\Users\alice\demo.log`);
  assert.deepEqual(
    hits.map((hit) => [hit.kind, hit.match]),
    [['windows-path', String.raw`C:\Users\alice\demo.log`]],
  );
});

test('H4 IPv4: 127.0.0.1 is exempt, invalid octets do not hit', () => {
  assert.deepEqual(
    scanSensitiveText('证据', 'service 10.1.2.3:8080').map((hit) => [hit.kind, hit.match]),
    [['ipv4', '10.1.2.3']],
  );
  assert.deepEqual(scanSensitiveText('证据', 'local 127.0.0.1'), []);
  assert.deepEqual(scanSensitiveText('证据', 'version 999.999.999.999'), []);
});

test('H4 email and non-local URL hit; localhost URLs pass', () => {
  assert.deepEqual(
    scanSensitiveText('证据', 'contact alice@example.com').map((hit) => [hit.kind, hit.match]),
    [['email', 'alice@example.com']],
  );
  assert.deepEqual(
    scanSensitiveText('证据', 'see http://example.com/issue and https://docs.example.org/a')
      .map((hit) => [hit.kind, hit.match]),
    [
      ['url', 'http://example.com/issue'],
      ['url', 'https://docs.example.org/a'],
    ],
  );
  assert.deepEqual(scanSensitiveText('证据', 'local http://localhost:3000/api'), []);
  assert.deepEqual(scanSensitiveText('证据', 'local http://127.0.0.1:8080/api'), []);
});

test('H4 hex runs of 16+ chars / UUIDs hit; a 12-char content hash does not', () => {
  assert.deepEqual(scanSensitiveText('证据', 'hash 191d9f2eda8a'), []);
  assert.deepEqual(
    scanSensitiveText('证据', 'SHA 0123456789abcdef0123456789abcdef01234567').map((hit) => [
      hit.kind,
      hit.match,
    ]),
    [['hex', '0123456789abcdef0123456789abcdef01234567']],
  );
  assert.deepEqual(
    scanSensitiveText('证据', 'UUID 550e8400-e29b-41d4-a716-446655440000').map((hit) => [
      hit.kind,
      hit.match,
    ]),
    [['hex', '550e8400-e29b-41d4-a716-446655440000']],
  );
  assert.deepEqual(scanSensitiveText('证据', 'id deadbeefcafebabe'), [
    { field: '证据', kind: 'hex', label: 'long hex string/UUID', match: 'deadbeefcafebabe' },
  ]);
});

test('H4 scans all six fields: hits are ordered by field, deduplicated per kind and text', () => {
  const finding: LessonFinding = {
    trigger: 'reproduce at /Users/alice/app',
    conclusion: 'contact alice@example.com',
    evidence: 'service 10.1.2.3, see also /Users/alice/app',
    scope: 'all CLI commands',
    invalidation: 'switch to redacted addresses',
    reviewDate: '2026-10-28',
  };
  const hits = scanSensitiveFinding(finding);
  assert.deepEqual(
    hits.map((hit) => [hit.field, hit.kind, hit.match]),
    [
      ['触发信号', 'absolute-path', '/Users/alice/app'],
      ['一句话结论', 'email', 'alice@example.com'],
      ['证据', 'ipv4', '10.1.2.3'],
      ['证据', 'absolute-path', '/Users/alice/app'],
    ],
  );
  assert.deepEqual(formatSensitiveHit(hits[1]!), '- field "一句话结论" type "email address": alice@example.com');
  assert.equal(formatSensitiveHits(hits).length, hits.length);
});
