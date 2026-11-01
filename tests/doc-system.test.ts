/**
 * DOCSYS-01：文档系统最小版（doc init + doc check）。
 *
 * 先写会红的反例（缺字段/坏链接/空清单/越界），再实现；覆盖 D1—D7。
 * 全部真子进程调用 CLI；只写系统临时目录；狗粮用例只读本仓库。
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  findLocalLinks,
  parseDocFrontMatter,
  parseDocSystemConfig,
  validateDocMetadata,
} from '../src/core/doc-system.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src', 'cli.ts');

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

function run(args: string[], cwd = ROOT): RunResult {
  const result = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', cwd });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function tempProject(): string {
  return mkdtempSync(join(tmpdir(), 'flow-doc-'));
}

const VALID_META: Record<string, string> = {
  title: '示例文档',
  doc_type: 'design',
  maintenance_mode: 'manual',
  status: 'active',
  owner: '维护者',
  audience: '开发者',
  source_of_truth: '本文件',
  last_verified: '2026-11-01',
  verified_against: 'not-version-bound',
};

function frontMatter(meta: Record<string, string | undefined>): string {
  const fields: Record<string, string | undefined> = { ...VALID_META, ...meta };
  const lines: string[] = [];
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    lines.push(`${key}: ${value}`);
  }
  return `---\n${lines.join('\n')}\n---\n`;
}

function writeDoc(
  project: string,
  relativePath: string,
  meta: Record<string, string | undefined> = {},
  body = '',
): string {
  const path = join(project, 'docs', relativePath);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${frontMatter(meta)}${body === '' ? '' : `\n${body}\n`}`, 'utf8');
  return path;
}

function writeFile(project: string, relativePath: string, text = 'x\n'): string {
  const path = join(project, relativePath);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text, 'utf8');
  return path;
}

function baseConfig(managed: string[], extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    format_version: 1,
    project: 'demo',
    allow_empty_managed_docs: false,
    managed_docs: managed,
    ...extra,
  };
}

function writeConfig(project: string, config: unknown): string {
  const path = join(project, 'docs', '.doc-system.json');
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(config, null, 2)}\n`, 'utf8');
  return path;
}

function check(project: string, ...extra: string[]): RunResult {
  return run(['doc', 'check', `--dir=${project}`, ...extra]);
}

function parseStdoutJson(result: RunResult): Record<string, unknown> {
  const trimmed = result.stdout.trim();
  assert.notEqual(trimmed, '', 'stdout 不应为空');
  assert.equal(trimmed.split('\n').length, 1, 'stdout 必须只有一个 JSON 对象');
  return JSON.parse(trimmed) as Record<string, unknown>;
}

interface JsonError {
  schemaVersion: number;
  ok: boolean;
  error: { code: string; message: string; hint?: string; path?: string };
}

function assertErrorEnvelope(result: RunResult, code: string, exitCode: number): JsonError {
  assert.equal(result.status, exitCode);
  assert.equal(result.stderr, '', 'JSON 错误时 stderr 必须为空');
  const data = result.stdout.trim().length === 0
    ? null
    : (JSON.parse(result.stdout) as JsonError);
  assert.ok(data !== null);
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.ok, false);
  assert.equal(data.error.code, code);
  assert.equal(typeof data.error.message, 'string');
  assert.ok(data.error.message.length > 0);
  return data;
}

// ---------------------------------------------------------------------------
// 核心：配置解析
// ---------------------------------------------------------------------------

test('核心 D1：合法配置解析 managed_docs 与 allow_empty', () => {
  const result = parseDocSystemConfig(JSON.stringify(baseConfig(['README.md', 'design/a.md'])));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.config.managedDocs, ['README.md', 'design/a.md']);
  assert.equal(result.config.allowEmptyManagedDocs, false);
  assert.equal(result.config.formatVersion, 1);
});

test('核心 D1：非法 JSON / 顶层非对象 / 字段类型错都拒绝', () => {
  const cases: Array<[string, string]> = [
    ['非法 JSON', '{'],
    ['顶层数组', '[]'],
    ['format_version 缺失', JSON.stringify({ project: 'x', managed_docs: ['a.md'] })],
    ['format_version 非法', JSON.stringify(baseConfig(['a.md'], { format_version: 2 }))],
    ['project 缺失', JSON.stringify({ format_version: 1, managed_docs: ['a.md'] })],
    ['project 非字符串', JSON.stringify(baseConfig(['a.md'], { project: 1 }))],
    ['allow_empty 非布尔', JSON.stringify(baseConfig(['a.md'], { allow_empty_managed_docs: 'true' }))],
    ['managed_docs 非数组', JSON.stringify(baseConfig([] as string[], { managed_docs: 'a.md' }))],
    ['managed_docs 含非字符串', JSON.stringify(baseConfig([] as string[], { managed_docs: ['a.md', 2] }))],
    ['managed_docs 含空串', JSON.stringify(baseConfig(['']))],
  ];
  for (const [name, text] of cases) {
    const result = parseDocSystemConfig(text);
    assert.equal(result.ok, false, name);
    if (result.ok) continue;
    assert.ok(result.message.length > 0, name);
  }
});

test('核心 D1：空清单默认拒绝，显式 allow 才接受', () => {
  const rejected = parseDocSystemConfig(JSON.stringify(baseConfig([])));
  assert.equal(rejected.ok, false);
  if (!rejected.ok) assert.match(rejected.message, /allow_empty_managed_docs/);

  const allowed = parseDocSystemConfig(
    JSON.stringify(baseConfig([], { allow_empty_managed_docs: true })),
  );
  assert.equal(allowed.ok, true);
});

// ---------------------------------------------------------------------------
// 核心：front matter 与元数据
// ---------------------------------------------------------------------------

test('核心 D3：front matter 缺失/未闭合/坏行都报错', () => {
  const missing = parseDocFrontMatter('# 只有正文\n');
  assert.equal(missing.ok, false);
  if (!missing.ok) assert.match(missing.message, /front matter/);

  const unterminated = parseDocFrontMatter('---\ntitle: x\n');
  assert.equal(unterminated.ok, false);

  const badLine = parseDocFrontMatter('---\ntitle: x\n不是键值\n---\n');
  assert.equal(badLine.ok, false);

  const duplicate = parseDocFrontMatter('---\ntitle: x\ntitle: y\n---\n');
  assert.equal(duplicate.ok, false);
});

test('核心 D3：合法 front matter 去掉分隔行、支持引号', () => {
  const parsed = parseDocFrontMatter('---\ntitle: "带引号"\nowner: \'甲\'\n---\n正文\n');
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.frontMatter.fields.title, '带引号');
  assert.equal(parsed.frontMatter.fields.owner, '甲');
  assert.match(parsed.frontMatter.body, /正文/);
});

test('核心 D3：9 个必需字段缺失/空都报错', () => {
  for (const field of Object.keys(VALID_META)) {
    const missing = { ...VALID_META } as Record<string, string | undefined>;
    delete missing[field];
    const issues = validateDocMetadata(missing as Record<string, string>);
    assert.ok(
      issues.some((issue) => issue.includes(field)),
      `缺 ${field} 应报错`,
    );

    const empty = { ...VALID_META, [field]: '' };
    const emptyIssues = validateDocMetadata(empty);
    assert.ok(
      emptyIssues.some((issue) => issue.includes(field)),
      `空 ${field} 应报错`,
    );
  }
});

test('核心 D3：枚举与日期校验', () => {
  const invalidType = validateDocMetadata({ ...VALID_META, doc_type: 'proposal' });
  assert.ok(invalidType.some((issue) => issue.includes('doc_type')));

  const invalidMode = validateDocMetadata({ ...VALID_META, maintenance_mode: 'auto' });
  assert.ok(invalidMode.some((issue) => issue.includes('maintenance_mode')));

  const invalidStatus = validateDocMetadata({ ...VALID_META, status: 'draft' });
  assert.ok(invalidStatus.some((issue) => issue.includes('status')));

  const invalidDate = validateDocMetadata({ ...VALID_META, last_verified: '2026/11/01' });
  assert.ok(invalidDate.some((issue) => issue.includes('last_verified')));
});

test('核心 D3：active current-state/contract 不得用占位 verified_against', () => {
  for (const placeholder of ['not-version-bound', 'unknown', 'pending', 'tbd', 'TBD']) {
    const issues = validateDocMetadata({
      ...VALID_META,
      doc_type: 'current-state',
      status: 'active',
      verified_against: placeholder,
    });
    assert.ok(
      issues.some((issue) => issue.includes('verified_against')),
      `active current-state 的 ${placeholder} 应报错`,
    );

    const contract = validateDocMetadata({
      ...VALID_META,
      doc_type: 'contract',
      status: 'active',
      verified_against: placeholder,
    });
    assert.ok(contract.some((issue) => issue.includes('verified_against')));
  }

  const needsVerification = validateDocMetadata({
    ...VALID_META,
    doc_type: 'current-state',
    status: 'needs-verification',
    verified_against: 'unknown',
  });
  assert.deepEqual(needsVerification, []);

  const design = validateDocMetadata({ ...VALID_META, verified_against: 'not-version-bound' });
  assert.deepEqual(design, []);

  const activeBound = validateDocMetadata({
    ...VALID_META,
    doc_type: 'contract',
    status: 'active',
    verified_against: 'v1.2',
  });
  assert.deepEqual(activeBound, []);
});

test('核心 D3：deprecated 必须有 replaced_by', () => {
  const issues = validateDocMetadata({ ...VALID_META, status: 'deprecated' });
  assert.ok(issues.some((issue) => issue.includes('replaced_by')));

  const withReplacement = validateDocMetadata({
    ...VALID_META,
    status: 'deprecated',
    replaced_by: 'b.md',
  });
  assert.deepEqual(withReplacement, []);
});

// ---------------------------------------------------------------------------
// 核心：链接提取
// ---------------------------------------------------------------------------

test('核心 D4：只取本地链接，忽略外部与代码块/行内代码', () => {
  const body = [
    '[a](a.md)',
    '[b](https://example.com)',
    '[c](http://example.com)',
    '[d](mailto:a@b.c)',
    '[e](#anchor)',
    '[f](data:text/plain,x)',
    '`[bad](nope.md)`',
    '```md',
    '[also-bad](nope2.md)',
    '```',
    '![img](img.png)',
    '[title](c.md "标题")',
    '[frag](d.md#sec)',
  ].join('\n');
  const links = findLocalLinks(body);
  assert.deepEqual(
    links.map((link) => link.target),
    ['a.md', 'img.png', 'c.md', 'd.md#sec'],
  );
  assert.deepEqual(
    links.map((link) => link.path),
    ['a.md', 'img.png', 'c.md', 'd.md'],
  );
});

// ---------------------------------------------------------------------------
// D1：配置缺失/非法/空清单/路径越界
// ---------------------------------------------------------------------------

test('D1：配置缺失 exit 2 并提示 flow doc init（人类 + JSON）', () => {
  const project = tempProject();

  const human = check(project);
  assert.equal(human.status, 2);
  assert.match(human.stderr, /flow doc init/);

  const json = check(project, '--json');
  assert.equal(json.status, 2);
  const envelope = assertErrorEnvelope(json, 'config', 2);
  assert.match(envelope.error.hint ?? '', /flow doc init/);
  assert.match(envelope.error.path ?? '', /\.doc-system\.json/);
});

test('D1：非法 JSON / 类型错误 / 非字符串数组 exit 2', () => {
  const project = tempProject();
  writeConfig(project, { format_version: 1 });
  assert.equal(check(project).status, 2);

  writeFileSync(join(project, 'docs', '.doc-system.json'), '{', 'utf8');
  assert.equal(check(project).status, 2);

  writeConfig(project, baseConfig([] as string[], { managed_docs: 'README.md' }));
  assert.equal(check(project).status, 2);

  writeConfig(project, baseConfig([] as string[], { managed_docs: ['README.md', 1] }));
  assert.equal(check(project).status, 2);

  writeConfig(project, baseConfig([] as string[], { allow_empty_managed_docs: 'yes' }));
  assert.equal(check(project).status, 2);
});

test('D1：空清单未显式 allow exit 2；显式 allow 时 checked 0', () => {
  const project = tempProject();
  writeConfig(project, baseConfig([]));

  const rejected = check(project);
  assert.equal(rejected.status, 2);
  assert.match(rejected.stderr, /allow_empty_managed_docs/);

  writeConfig(project, baseConfig([], { allow_empty_managed_docs: true }));
  const allowed = check(project);
  assert.equal(allowed.status, 0);
  assert.match(allowed.stdout, /checked=0/);
  assert.match(allowed.stdout, /纳管清单为空/);
});

test('D1：越界/缺失/非 .md 是 error（exit 1），不是输入错误', () => {
  const project = tempProject();
  writeFile(project, 'outside.md');
  writeDoc(project, 'ok.md');
  writeFile(project, 'docs/notes.txt');
  writeConfig(project, baseConfig(['ok.md', 'missing.md', 'notes.txt', '../outside.md']));

  const result = check(project);
  assert.equal(result.status, 1);
  const messages = result.stdout;
  assert.match(messages, /missing\.md/);
  assert.match(messages, /notes\.txt/);
  assert.match(messages, /outside\.md/);
  assert.match(messages, /checked=1 errors=3/);
});

test('D1：--dir 指向不存在目录 exit 2', () => {
  const missing = join(tempProject(), 'nope');
  const result = check(missing);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /项目目录不存在/);
});

// ---------------------------------------------------------------------------
// D2：doc init
// ---------------------------------------------------------------------------

test('D2：init 新建两个 README、design 目录与配置，managed 只含两个 README', () => {
  const project = tempProject();
  const result = run(['doc', 'init', `--dir=${project}`]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /新建\s+docs\/README\.md/);
  assert.match(result.stdout, /新建\s+docs\/summaries\/README\.md/);
  assert.match(result.stdout, /新建\s+docs\/design\//);
  assert.match(result.stdout, /新建\s+docs\/\.doc-system\.json/);

  assert.ok(existsSync(join(project, 'docs', 'README.md')));
  assert.ok(existsSync(join(project, 'docs', 'summaries', 'README.md')));
  assert.ok(existsSync(join(project, 'docs', 'design')));
  const config = JSON.parse(readFileSync(join(project, 'docs', '.doc-system.json'), 'utf8')) as {
    format_version: number;
    managed_docs: string[];
    allow_empty_managed_docs: boolean;
  };
  assert.equal(config.format_version, 1);
  assert.deepEqual(config.managed_docs, ['README.md', 'summaries/README.md']);
  assert.equal(config.allow_empty_managed_docs, false);

  // init 的产物自身必须通过 check（否则新项目一 init 就红）。
  const checked = check(project);
  assert.equal(checked.status, 0, checked.stdout + checked.stderr);
  assert.match(checked.stdout, /checked=2 errors=0/);
});

test('D2：init 幂等：已存在文件跳过、不覆盖、不自动纳管已有 DESIGN', () => {
  const project = tempProject();
  writeDoc(project, 'DESIGN.md', { doc_type: 'design' });
  const readme = writeFile(project, 'docs/README.md', '# 手写入口\n');
  const first = run(['doc', 'init', `--dir=${project}`]);
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stdout, /跳过\s+docs\/README\.md/);
  assert.match(first.stdout, /新建\s+docs\/summaries\/README\.md/);
  assert.equal(readFileSync(readme, 'utf8'), '# 手写入口\n', 'init 不得覆盖已存在的 README');

  const configText = readFileSync(join(project, 'docs', '.doc-system.json'), 'utf8');
  const config = JSON.parse(configText) as { managed_docs: string[] };
  assert.deepEqual(config.managed_docs, ['README.md', 'summaries/README.md']);
  assert.equal(config.managed_docs.includes('DESIGN.md'), false);

  const before = readFileSync(join(project, 'docs', 'summaries', 'README.md'), 'utf8');
  const second = run(['doc', 'init', `--dir=${project}`]);
  assert.equal(second.status, 0, second.stderr);
  assert.doesNotMatch(second.stdout, /新建\s+docs\//);
  assert.match(second.stdout, /跳过\s+docs\/README\.md/);
  assert.match(second.stdout, /跳过\s+docs\/\.doc-system\.json/);
  assert.equal(readFileSync(join(project, 'docs', 'summaries', 'README.md'), 'utf8'), before);
  assert.equal(readFileSync(join(project, 'docs', '.doc-system.json'), 'utf8'), configText);
});

test('D2：init --json 返回 created/skipped，且不打印人类文案', () => {
  const project = tempProject();
  const first = run(['doc', 'init', `--dir=${project}`, '--json']);
  assert.equal(first.status, 0, first.stderr);
  const data = parseStdoutJson(first);
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.ok, true);
  assert.ok(Array.isArray(data.created));
  assert.ok((data.created as string[]).includes('docs/README.md'));

  const second = run(['doc', 'init', `--dir=${project}`, '--json']);
  assert.equal(second.status, 0);
  const again = parseStdoutJson(second);
  assert.deepEqual(again.created, []);
  assert.ok((again.skipped as string[]).includes('docs/.doc-system.json'));
});

test('D2：init --dir 不存在 exit 2', () => {
  const project = join(tempProject(), 'nope');
  const result = run(['doc', 'init', `--dir=${project}`]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /项目目录不存在/);
});

// ---------------------------------------------------------------------------
// D3：元数据（命令层）
// ---------------------------------------------------------------------------

test('D3：缺字段/空字段/非法枚举/坏日期逐条报错并点名文件', () => {
  const project = tempProject();
  writeDoc(project, 'missing.md', { title: undefined });
  writeDoc(project, 'empty.md', { owner: '' });
  writeDoc(project, 'badtype.md', { doc_type: 'proposal' });
  writeDoc(project, 'baddate.md', { last_verified: '2026/11/01' });
  writeConfig(project, baseConfig(['missing.md', 'empty.md', 'badtype.md', 'baddate.md']));

  const result = check(project, '--json');
  assert.equal(result.status, 1);
  const data = parseStdoutJson(result) as {
    ok: boolean;
    checked: number;
    errors: Array<{ path: string; message: string }>;
  };
  assert.equal(data.ok, false);
  assert.equal(data.checked, 4);
  const joined = data.errors.map((error) => `${error.path} ${error.message}`).join('\n');
  assert.match(joined, /docs\/missing\.md 缺少元数据字段 'title'/);
  assert.match(joined, /docs\/empty\.md 元数据字段 'owner' 为空/);
  assert.match(joined, /docs\/badtype\.md 非法 doc_type 'proposal'/);
  assert.match(joined, /docs\/baddate\.md last_verified 必须使用 YYYY-MM-DD/);
});

test('D3：active current-state 占位 verified_against 报错，needs-verification 放行', () => {
  const project = tempProject();
  writeDoc(project, 'current.md', { doc_type: 'current-state', verified_against: 'unknown' });
  writeDoc(project, 'pending.md', {
    doc_type: 'contract',
    status: 'needs-verification',
    verified_against: 'pending',
  });
  writeConfig(project, baseConfig(['current.md', 'pending.md']));

  const result = check(project);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /current\.md/);
  assert.match(result.stdout, /verified_against/);
  assert.doesNotMatch(result.stdout, /pending\.md/);
});

test('D3：deprecated 缺 replaced_by 或本地目标不存在报错，http 放行', () => {
  const project = tempProject();
  writeDoc(project, 'a.md', { status: 'deprecated' });
  writeDoc(project, 'b.md', { status: 'deprecated', replaced_by: 'nope.md' });
  writeDoc(project, 'c.md', { status: 'deprecated', replaced_by: 'target.md' });
  writeFile(project, 'docs/target.md');
  writeDoc(project, 'd.md', { status: 'deprecated', replaced_by: 'https://example.com/new' });
  writeConfig(project, baseConfig(['a.md', 'b.md', 'c.md', 'd.md']));

  const result = check(project);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /a\.md/);
  assert.match(result.stdout, /replaced_by/);
  assert.match(result.stdout, /b\.md/);
  assert.match(result.stdout, /nope\.md/);
  assert.doesNotMatch(result.stdout, /c\.md/);
  assert.doesNotMatch(result.stdout, /d\.md/);
});

test('D3：v1 不检查章节、generated 三节与 legacy LESSON', () => {
  const project = tempProject();
  // design 类型正文为空：v1 不做章节检查，应通过。
  writeDoc(project, 'empty-body.md', { doc_type: 'design' });
  // generated 文档没有 生成来源/生成命令/更新方式：v1 不检查。
  writeDoc(project, 'generated.md', {
    doc_type: 'current-state',
    maintenance_mode: 'generated',
    status: 'needs-verification',
    verified_against: 'unknown',
  });
  // 文件名像 legacy LESSON 的普通文档：不走例外，按普通元数据校验。
  writeDoc(project, '06-通用经验/LESSON-001.md', { title: '经验' });
  writeConfig(
    project,
    baseConfig(['empty-body.md', 'generated.md', '06-通用经验/LESSON-001.md']),
  );

  const result = check(project);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /checked=3 errors=0/);
});

test('D3：完全没有 front matter / 未闭合逐条报错', () => {
  const project = tempProject();
  writeFile(project, 'docs/no-front.md', '# 只有正文\n');
  writeFile(project, 'docs/unclosed.md', '---\ntitle: x\n');
  writeConfig(project, baseConfig(['no-front.md', 'unclosed.md']));

  const result = check(project, '--json');
  assert.equal(result.status, 1);
  const data = parseStdoutJson(result) as { errors: Array<{ path: string; message: string }> };
  const messages = data.errors.map((error) => `${error.path} ${error.message}`).join('\n');
  assert.match(messages, /no-front\.md.*front matter/);
  assert.match(messages, /unclosed\.md.*未闭合/);
});

// ---------------------------------------------------------------------------
// D4：链接
// ---------------------------------------------------------------------------

test('D4：断链逐条点名，按文件所在目录解析相对路径', () => {
  const project = tempProject();
  writeFile(project, 'docs/RUNBOOK.md');
  writeDoc(
    project,
    'design/a.md',
    {},
    ['[ok](../RUNBOOK.md)', '[bad](missing.md)', '[ok2](../RUNBOOK.md#sec)'].join('\n'),
  );
  writeConfig(project, baseConfig(['design/a.md']));

  const result = check(project, '--json');
  assert.equal(result.status, 1);
  const data = parseStdoutJson(result) as { errors: Array<{ path: string; message: string }> };
  assert.equal(data.errors.length, 1);
  assert.equal(data.errors[0]?.path, 'docs/design/a.md');
  assert.match(data.errors[0]?.message ?? '', /missing\.md/);
});

test('D4：外部链接、锚点、行内代码/围栏代码里的链接都忽略', () => {
  const project = tempProject();
  const body = [
    '[a](https://example.com) [b](mailto:x@y.z) [c](#top) [d](data:text/plain,x)',
    '`[bad](nope.md)`',
    '```md',
    '[bad2](nope2.md)',
    '```',
    '~~~',
    '[bad3](nope3.md)',
    '~~~',
  ].join('\n');
  writeDoc(project, 'links.md', {}, body);
  writeConfig(project, baseConfig(['links.md']));

  const result = check(project);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /checked=1 errors=0/);
});

test('D4：空目标、图片路径与标题/查询串都按链接处理', () => {
  const project = tempProject();
  writeFile(project, 'docs/pic.png');
  writeFile(project, 'docs/target.md');
  writeDoc(
    project,
    'links.md',
    {},
    [
      '![pic](pic.png)',
      '[t](target.md "标题")',
      '[q](target.md?x=1)',
      '[f](target.md#sec)',
      '[empty]()',
    ].join('\n'),
  );
  writeConfig(project, baseConfig(['links.md']));

  const result = check(project);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /链接目标为空/);
  assert.doesNotMatch(result.stdout, /pic\.png/);
  assert.doesNotMatch(result.stdout, /target\.md/);
});

test('D4：百分号编码的本地路径按解码后路径解析', () => {
  const project = tempProject();
  writeFile(project, 'docs/带 空格.md');
  writeDoc(project, 'links.md', {}, '[a](%E5%B8%A6%20%E7%A9%BA%E6%A0%BC.md)');
  writeConfig(project, baseConfig(['links.md']));

  const result = check(project);
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

// ---------------------------------------------------------------------------
// D5：JSON 契约与退出码
// ---------------------------------------------------------------------------

test('D5：--json 成功契约：恰好 schemaVersion/ok/docsDir/checked/errors', () => {
  const project = tempProject();
  writeDoc(project, 'a.md');
  writeConfig(project, baseConfig(['a.md']));

  const result = check(project, '--json');
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  const data = parseStdoutJson(result);
  assert.deepEqual(Object.keys(data).sort(), [
    'checked',
    'docsDir',
    'errors',
    'ok',
    'schemaVersion',
  ]);
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.ok, true);
  assert.equal(data.checked, 1);
  assert.deepEqual(data.errors, []);
  assert.ok(String(data.docsDir).endsWith(join('docs')));
});

test('D5：--json 有 error 时仍是报告对象（ok=false、退出 1），stderr 为空', () => {
  const project = tempProject();
  writeDoc(project, 'a.md', { status: 'deprecated' });
  writeConfig(project, baseConfig(['a.md']));

  const result = check(project, '--json');
  assert.equal(result.status, 1);
  assert.equal(result.stderr, '');
  const data = parseStdoutJson(result) as {
    ok: boolean;
    errors: Array<{ path: string; message: string }>;
  };
  assert.equal(data.ok, false);
  assert.equal(data.errors.length, 1);
  assert.deepEqual(Object.keys(data.errors[0] ?? {}).sort(), ['message', 'path']);
});

test('D5：同一输入两次输出逐字一致', () => {
  const project = tempProject();
  writeDoc(project, 'a.md', { owner: '' });
  writeDoc(project, 'b.md', { doc_type: 'bad' });
  writeConfig(project, baseConfig(['a.md', 'b.md']));

  const first = check(project, '--json');
  const second = check(project, '--json');
  assert.equal(first.stdout, second.stdout);
  assert.equal(first.status, second.status);
});

test('D5：人类输出逐条列出 + checked/errors 汇总，不打印堆栈', () => {
  const project = tempProject();
  writeDoc(project, 'a.md', { owner: '' });
  writeConfig(project, baseConfig(['a.md']));

  const result = check(project);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /docs\/a\.md/);
  assert.match(result.stdout, /checked=1 errors=1/);
  assert.doesNotMatch(result.stdout, /\n\s+at /);
  assert.doesNotMatch(result.stderr, /\n\s+at /);
});

test('D5：用法错误（未知子命令/未知标志）exit 2', () => {
  const unknownSub = run(['doc', 'nope']);
  assert.equal(unknownSub.status, 2);
  assert.match(unknownSub.stderr, /doc/);

  const unknownFlag = check(ROOT, '--nope');
  assert.equal(unknownFlag.status, 2);
  assert.match(unknownFlag.stderr, /--nope/);

  const noSub = run(['doc']);
  assert.equal(noSub.status, 2);

  const json = check(ROOT, '--nope', '--json');
  assert.equal(json.status, 2);
  assertErrorEnvelope(json, 'usage', 2);
});

// ---------------------------------------------------------------------------
// D6：本仓库狗粮 + D7：gate dry-run
// ---------------------------------------------------------------------------

test('D6：本仓库 doc check --dir=. 通过，且纳管 6 篇', () => {
  const result = run(['doc', 'check', '--dir=.', '--json'], ROOT);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const data = parseStdoutJson(result) as { ok: boolean; checked: number; errors: unknown[] };
  assert.equal(data.ok, true);
  assert.equal(data.checked, 6);
  assert.deepEqual(data.errors, []);
});

test('D6：本仓库 .doc-system.json 纳管清单与 front matter 齐备', () => {
  const config = JSON.parse(
    readFileSync(join(ROOT, 'docs', '.doc-system.json'), 'utf8'),
  ) as { managed_docs: string[] };
  assert.deepEqual(config.managed_docs, [
    'README.md',
    'summaries/README.md',
    'DESIGN.md',
    'RUNBOOK.md',
    'TECH-DEBT.md',
    'design/协作模型-v1-2026-10-28.md',
  ]);
  for (const relativePath of config.managed_docs) {
    const text = readFileSync(join(ROOT, 'docs', relativePath), 'utf8');
    assert.match(text, /^---\r?\n/, `${relativePath} 缺 front matter`);
  }
});

test('D7：gate --dry-run --json 列出 check 与 doc-check 两步', () => {
  const result = run(['gate', '--dry-run', '--dir=.', '--json'], ROOT);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const data = parseStdoutJson(result) as {
    dryRun: boolean;
    steps: Array<{ id: string; command: string; timeoutMs: number }>;
  };
  assert.equal(data.dryRun, true);
  assert.equal(data.steps.length, 2);
  const ids = data.steps.map((step) => step.id);
  assert.deepEqual(ids, ['check', 'doc-check']);
  const docStep = data.steps.find((step) => step.id === 'doc-check');
  assert.equal(docStep?.command, 'node src/cli.ts doc check --json');
  assert.equal(docStep?.timeoutMs, 30000);
});

test('D7：gate.json 仍是合法两步配置，失败即停语义未改（配置形状）', () => {
  const config = JSON.parse(readFileSync(join(ROOT, 'gate.json'), 'utf8')) as {
    steps: Array<{ id: string; command: string; timeoutMs: number }>;
  };
  assert.equal(config.steps.length, 2);
  assert.equal(config.steps[0]?.id, 'check');
  assert.equal(config.steps[1]?.id, 'doc-check');
  assert.equal(config.steps[1]?.timeoutMs, 30000);
});

test('帮助文本包含 doc init / doc check 用法', () => {
  const result = run(['help']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /flow doc init/);
  assert.match(result.stdout, /flow doc check/);
});
