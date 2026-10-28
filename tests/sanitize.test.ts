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
  trigger: '改 CLI 参数解析与 src/core/score.ts 的错误处理',
  conclusion: '非法参数必须显式失败，不能回落默认值',
  evidence: 'DESIGN §10.1；tests/cli.test.ts；LESSON-GEN-001',
  scope: '所有 CLI 命令与 builder 角色',
  invalidation: '参数解析换成库且库自身抛错',
  reviewDate: '2026-10-28',
};

test('H4 正常中文/技术词/相对路径不误伤', () => {
  assert.deepEqual(scanSensitiveFinding(BENIGN), []);
  for (const text of [
    'src/core/score.ts',
    'docs/engineering/ledger/经验台账.md',
    'FLOW_HOME / .project-flow',
    'LESSON-GEN-001 与 E1_EVIDENCED',
    'builder 修改 tests/cli.test.ts',
    '2026-10-28',
  ]) {
    assert.deepEqual(scanSensitiveText('证据', text), [], `不应命中：${text}`);
  }
});

test('H4 绝对路径：七个根目录都命中，并给出字段/类型/原文', () => {
  for (const root of ['Users', 'home', 'private', 'var', 'opt', 'srv', 'Volumes']) {
    const text = `复现路径 /${root}/demo/app.log 结束`;
    const hits = scanSensitiveText('触发信号', text);
    assert.equal(hits.length, 1, `${root} 应命中`);
    assert.equal(hits[0]?.kind, 'absolute-path');
    assert.equal(hits[0]?.label, '绝对路径');
    assert.equal(hits[0]?.field, '触发信号');
    assert.equal(hits[0]?.match, `/${root}/demo/app.log`);
  }
  // 相对路径、URL 路径、变量名不误伤。
  assert.deepEqual(scanSensitiveText('证据', 'docs/Users/demo.md'), []);
  assert.deepEqual(scanSensitiveText('证据', 'https://example.com/Users/demo'), [
    { field: '证据', kind: 'url', label: '非本地 URL', match: 'https://example.com/Users/demo' },
  ]);
  assert.deepEqual(scanSensitiveText('证据', 'variable=/homepage'), []);
});

test('H4 Windows 盘符路径命中', () => {
  const hits = scanSensitiveText('证据', String.raw`C:\Users\alice\demo.log`);
  assert.deepEqual(
    hits.map((hit) => [hit.kind, hit.match]),
    [['windows-path', String.raw`C:\Users\alice\demo.log`]],
  );
});

test('H4 IPv4：127.0.0.1 除外，非法八位组不命中', () => {
  assert.deepEqual(
    scanSensitiveText('证据', '服务 10.1.2.3:8080').map((hit) => [hit.kind, hit.match]),
    [['ipv4', '10.1.2.3']],
  );
  assert.deepEqual(scanSensitiveText('证据', '本机 127.0.0.1'), []);
  assert.deepEqual(scanSensitiveText('证据', '版本 999.999.999.999'), []);
});

test('H4 邮箱与非本地 URL 命中；localhost URL 放行', () => {
  assert.deepEqual(
    scanSensitiveText('证据', '联系 alice@example.com').map((hit) => [hit.kind, hit.match]),
    [['email', 'alice@example.com']],
  );
  assert.deepEqual(
    scanSensitiveText('证据', '见 http://example.com/issue 与 https://docs.example.org/a')
      .map((hit) => [hit.kind, hit.match]),
    [
      ['url', 'http://example.com/issue'],
      ['url', 'https://docs.example.org/a'],
    ],
  );
  assert.deepEqual(scanSensitiveText('证据', '本机 http://localhost:3000/api'), []);
  assert.deepEqual(scanSensitiveText('证据', '本机 http://127.0.0.1:8080/api'), []);
});

test('H4 16 位以上 hex / UUID 命中；12 位内容哈希不命中', () => {
  assert.deepEqual(scanSensitiveText('证据', '哈希 191d9f2eda8a'), []);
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
    { field: '证据', kind: 'hex', label: '长十六进制串/UUID', match: 'deadbeefcafebabe' },
  ]);
});

test('H4 六字段逐字段扫描：命中按字段顺序汇总，同类同文只留一条', () => {
  const finding: LessonFinding = {
    trigger: '在 /Users/alice/app 复现',
    conclusion: '联系 alice@example.com',
    evidence: '服务 10.1.2.3，另见 /Users/alice/app',
    scope: '所有 CLI 命令',
    invalidation: '改用脱敏地址',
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
  assert.deepEqual(formatSensitiveHit(hits[1]!), '- 字段「一句话结论」类型「邮箱」：alice@example.com');
  assert.equal(formatSensitiveHits(hits).length, hits.length);
});
