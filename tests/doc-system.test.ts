/**
 * DOCSYS-01: minimal doc system (doc init + doc check).
 *
 * Failing cases first (missing fields, broken links, empty list, escaping paths), then the implementation; covers D1-D7.
 * Every case runs the real CLI in a subprocess; writes only to the system temp directory; dogfood cases only read this repository.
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
  title: 'sample document',
  doc_type: 'design',
  maintenance_mode: 'manual',
  status: 'active',
  owner: 'maintainer',
  audience: 'developer',
  source_of_truth: 'this file',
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
  assert.notEqual(trimmed, '', 'stdout must not be empty');
  assert.equal(trimmed.split('\n').length, 1, 'stdout must hold exactly one JSON object');
  return JSON.parse(trimmed) as Record<string, unknown>;
}

interface JsonError {
  schemaVersion: number;
  ok: boolean;
  error: { code: string; message: string; hint?: string; path?: string };
}

function assertErrorEnvelope(result: RunResult, code: string, exitCode: number): JsonError {
  assert.equal(result.status, exitCode);
  assert.equal(result.stderr, '', 'stderr must be empty for a JSON error');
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
// Core: config parsing
// ---------------------------------------------------------------------------

test('Core D1: a valid config parses managed_docs and allow_empty', () => {
  const result = parseDocSystemConfig(JSON.stringify(baseConfig(['README.md', 'design/a.md'])));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.config.managedDocs, ['README.md', 'design/a.md']);
  assert.equal(result.config.allowEmptyManagedDocs, false);
  assert.equal(result.config.formatVersion, 1);
});

test('Core D1: rejects invalid JSON, a non-object top level and wrong field types', () => {
  const cases: Array<[string, string]> = [
    ['invalid JSON', '{'],
    ['top-level array', '[]'],
    ['format_version missing', JSON.stringify({ project: 'x', managed_docs: ['a.md'] })],
    ['format_version invalid', JSON.stringify(baseConfig(['a.md'], { format_version: 2 }))],
    ['project missing', JSON.stringify({ format_version: 1, managed_docs: ['a.md'] })],
    ['project is not a string', JSON.stringify(baseConfig(['a.md'], { project: 1 }))],
    ['allow_empty is not a boolean', JSON.stringify(baseConfig(['a.md'], { allow_empty_managed_docs: 'true' }))],
    ['managed_docs is not an array', JSON.stringify(baseConfig([] as string[], { managed_docs: 'a.md' }))],
    ['managed_docs contains a non-string', JSON.stringify(baseConfig([] as string[], { managed_docs: ['a.md', 2] }))],
    ['managed_docs contains an empty string', JSON.stringify(baseConfig(['']))],
  ];
  for (const [name, text] of cases) {
    const result = parseDocSystemConfig(text);
    assert.equal(result.ok, false, name);
    if (result.ok) continue;
    assert.ok(result.message.length > 0, name);
  }
});

test('Core D1: an empty list is rejected unless allow is explicit', () => {
  const rejected = parseDocSystemConfig(JSON.stringify(baseConfig([])));
  assert.equal(rejected.ok, false);
  if (!rejected.ok) assert.match(rejected.message, /allow_empty_managed_docs/);

  const allowed = parseDocSystemConfig(
    JSON.stringify(baseConfig([], { allow_empty_managed_docs: true })),
  );
  assert.equal(allowed.ok, true);
});

// ---------------------------------------------------------------------------
// Core: front matter and metadata
// ---------------------------------------------------------------------------

test('Core D3: missing, unclosed and malformed front matter all fail', () => {
  const missing = parseDocFrontMatter('# body only\n');
  assert.equal(missing.ok, false);
  if (!missing.ok) assert.match(missing.message, /front matter/);

  const unterminated = parseDocFrontMatter('---\ntitle: x\n');
  assert.equal(unterminated.ok, false);

  const badLine = parseDocFrontMatter('---\ntitle: x\nnot a key-value\n---\n');
  assert.equal(badLine.ok, false);

  const duplicate = parseDocFrontMatter('---\ntitle: x\ntitle: y\n---\n');
  assert.equal(duplicate.ok, false);
});

test('Core D3: valid front matter drops the delimiters and supports quotes', () => {
  const parsed = parseDocFrontMatter('---\ntitle: "quoted"\nowner: \'jia\'\n---\nbody\n');
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.frontMatter.fields.title, 'quoted');
  assert.equal(parsed.frontMatter.fields.owner, 'jia');
  assert.match(parsed.frontMatter.body, /body/);
});

test('Core D3: each of the 9 required fields fails when missing or empty', () => {
  for (const field of Object.keys(VALID_META)) {
    const missing = { ...VALID_META } as Record<string, string | undefined>;
    delete missing[field];
    const issues = validateDocMetadata(missing as Record<string, string>);
    assert.ok(
      issues.some((issue) => issue.includes(field)),
      `missing ${field} must be reported`,
    );

    const empty = { ...VALID_META, [field]: '' };
    const emptyIssues = validateDocMetadata(empty);
    assert.ok(
      emptyIssues.some((issue) => issue.includes(field)),
      `empty ${field} must be reported`,
    );
  }
});

test('Core D3: enum and date validation', () => {
  const invalidType = validateDocMetadata({ ...VALID_META, doc_type: 'proposal' });
  assert.ok(invalidType.some((issue) => issue.includes('doc_type')));

  const invalidMode = validateDocMetadata({ ...VALID_META, maintenance_mode: 'auto' });
  assert.ok(invalidMode.some((issue) => issue.includes('maintenance_mode')));

  const invalidStatus = validateDocMetadata({ ...VALID_META, status: 'draft' });
  assert.ok(invalidStatus.some((issue) => issue.includes('status')));

  const invalidDate = validateDocMetadata({ ...VALID_META, last_verified: '2026/11/01' });
  assert.ok(invalidDate.some((issue) => issue.includes('last_verified')));
});

test('Core D3: active current-state/contract must not use a placeholder verified_against', () => {
  for (const placeholder of ['not-version-bound', 'unknown', 'pending', 'tbd', 'TBD']) {
    const issues = validateDocMetadata({
      ...VALID_META,
      doc_type: 'current-state',
      status: 'active',
      verified_against: placeholder,
    });
    assert.ok(
      issues.some((issue) => issue.includes('verified_against')),
      `active current-state with ${placeholder} must be reported`,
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

test('Core D3: deprecated documents must set replaced_by', () => {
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
// Core: link extraction
// ---------------------------------------------------------------------------

test('Core D4: only local links are collected; external ones and code blocks/inline code are ignored', () => {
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
    '[title](c.md "title")',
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
// D1: config missing, invalid, empty list and escaping paths
// ---------------------------------------------------------------------------

test('D1: a missing config exits 2 and points at flow doc init (human + JSON)', () => {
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

test('D1: invalid JSON, wrong types and non-string arrays exit 2', () => {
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

test('D1: an empty list without explicit allow exits 2; with allow the check reports checked=0', () => {
  const project = tempProject();
  writeConfig(project, baseConfig([]));

  const rejected = check(project);
  assert.equal(rejected.status, 2);
  assert.match(rejected.stderr, /allow_empty_managed_docs/);

  writeConfig(project, baseConfig([], { allow_empty_managed_docs: true }));
  const allowed = check(project);
  assert.equal(allowed.status, 0);
  assert.match(allowed.stdout, /checked=0/);
  assert.match(allowed.stdout, /Managed document list is empty/);
});

test('D1: escaping, missing and non-.md entries are check errors (exit 1), not input errors', () => {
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

test('D1: --dir pointing at a missing directory exits 2', () => {
  const missing = join(tempProject(), 'nope');
  const result = check(missing);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Project directory does not exist/);
});

// ---------------------------------------------------------------------------
// D2: doc init
// ---------------------------------------------------------------------------

test('D2: init creates two READMEs, the design directory and the config; managed lists only the two READMEs', () => {
  const project = tempProject();
  const result = run(['doc', 'init', `--dir=${project}`]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /created\s+docs\/README\.md/);
  assert.match(result.stdout, /created\s+docs\/summaries\/README\.md/);
  assert.match(result.stdout, /created\s+docs\/design\//);
  assert.match(result.stdout, /created\s+docs\/\.doc-system\.json/);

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

  // The init output itself must pass check; otherwise a fresh project starts red.
  const checked = check(project);
  assert.equal(checked.status, 0, checked.stdout + checked.stderr);
  assert.match(checked.stdout, /checked=2 errors=0/);
});

test('D2: init is idempotent: existing files are skipped, not overwritten, and an existing DESIGN is not managed automatically', () => {
  const project = tempProject();
  writeDoc(project, 'DESIGN.md', { doc_type: 'design' });
  const readme = writeFile(project, 'docs/README.md', '# hand-written entry\n');
  const first = run(['doc', 'init', `--dir=${project}`]);
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stdout, /skipped\s+docs\/README\.md/);
  assert.match(first.stdout, /created\s+docs\/summaries\/README\.md/);
  assert.equal(readFileSync(readme, 'utf8'), '# hand-written entry\n', 'init must not overwrite an existing README');

  const configText = readFileSync(join(project, 'docs', '.doc-system.json'), 'utf8');
  const config = JSON.parse(configText) as { managed_docs: string[] };
  assert.deepEqual(config.managed_docs, ['README.md', 'summaries/README.md']);
  assert.equal(config.managed_docs.includes('DESIGN.md'), false);

  const before = readFileSync(join(project, 'docs', 'summaries', 'README.md'), 'utf8');
  const second = run(['doc', 'init', `--dir=${project}`]);
  assert.equal(second.status, 0, second.stderr);
  assert.doesNotMatch(second.stdout, /created\s+docs\//);
  assert.match(second.stdout, /skipped\s+docs\/README\.md/);
  assert.match(second.stdout, /skipped\s+docs\/\.doc-system\.json/);
  assert.equal(readFileSync(join(project, 'docs', 'summaries', 'README.md'), 'utf8'), before);
  assert.equal(readFileSync(join(project, 'docs', '.doc-system.json'), 'utf8'), configText);
});

test('D2: init --json returns created/skipped and prints no human text', () => {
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

test('D2: init --dir with a missing directory exits 2', () => {
  const project = join(tempProject(), 'nope');
  const result = run(['doc', 'init', `--dir=${project}`]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Project directory does not exist/);
});

// ---------------------------------------------------------------------------
// D3: metadata (command layer)
// ---------------------------------------------------------------------------

test('D3: missing fields, empty fields, invalid enums and bad dates are each reported with the file name', () => {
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
  assert.match(joined, /docs\/missing\.md missing metadata field 'title'/);
  assert.match(joined, /docs\/empty\.md metadata field 'owner' is empty/);
  assert.match(joined, /docs\/badtype\.md invalid doc_type 'proposal'/);
  assert.match(joined, /docs\/baddate\.md last_verified must use YYYY-MM-DD/);
});

test('D3: active current-state with a placeholder verified_against fails while needs-verification passes', () => {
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

test('D3: deprecated without replaced_by or with a missing local target fails; an http target passes', () => {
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

test('D3: v1 checks no sections, generated three-section blocks or legacy LESSON files', () => {
  const project = tempProject();
  // design doc with an empty body: v1 checks no sections, so it passes.
  writeDoc(project, 'empty-body.md', { doc_type: 'design' });
  // generated doc without source/command/update sections: v1 does not check them.
  writeDoc(project, 'generated.md', {
    doc_type: 'current-state',
    maintenance_mode: 'generated',
    status: 'needs-verification',
    verified_against: 'unknown',
  });
  // an ordinary document whose name looks like a legacy LESSON gets no exemption: it is validated as normal metadata.
  writeDoc(project, '06-通用经验/LESSON-001.md', { title: 'experience' });
  writeConfig(
    project,
    baseConfig(['empty-body.md', 'generated.md', '06-通用经验/LESSON-001.md']),
  );

  const result = check(project);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /checked=3 errors=0/);
});

test('D3: no front matter and unclosed front matter are reported separately', () => {
  const project = tempProject();
  writeFile(project, 'docs/no-front.md', '# body only\n');
  writeFile(project, 'docs/unclosed.md', '---\ntitle: x\n');
  writeConfig(project, baseConfig(['no-front.md', 'unclosed.md']));

  const result = check(project, '--json');
  assert.equal(result.status, 1);
  const data = parseStdoutJson(result) as { errors: Array<{ path: string; message: string }> };
  const messages = data.errors.map((error) => `${error.path} ${error.message}`).join('\n');
  assert.match(messages, /no-front\.md.*front matter/);
  assert.match(messages, /unclosed\.md.*not closed/);
});

// ---------------------------------------------------------------------------
// D4: links
// ---------------------------------------------------------------------------

test('D4: each broken link is named; relative paths resolve from the containing directory', () => {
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

test('D4: external links, anchors and links inside inline or fenced code are ignored', () => {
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

test('D4: empty targets, image paths and title/query suffixes are all handled as links', () => {
  const project = tempProject();
  writeFile(project, 'docs/pic.png');
  writeFile(project, 'docs/target.md');
  writeDoc(
    project,
    'links.md',
    {},
    [
      '![pic](pic.png)',
      '[t](target.md "title")',
      '[q](target.md?x=1)',
      '[f](target.md#sec)',
      '[empty]()',
    ].join('\n'),
  );
  writeConfig(project, baseConfig(['links.md']));

  const result = check(project);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /link target is empty/);
  assert.doesNotMatch(result.stdout, /pic\.png/);
  assert.doesNotMatch(result.stdout, /target\.md/);
});

test('D4: percent-encoded local paths resolve to the decoded path', () => {
  const project = tempProject();
  writeFile(project, 'docs/带 空格.md');
  writeDoc(project, 'links.md', {}, '[a](%E5%B8%A6%20%E7%A9%BA%E6%A0%BC.md)');
  writeConfig(project, baseConfig(['links.md']));

  const result = check(project);
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

// ---------------------------------------------------------------------------
// D5: JSON contract and exit codes
// ---------------------------------------------------------------------------

test('D5: --json success contract: exactly schemaVersion/ok/docsDir/checked/errors', () => {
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

test('D5: --json with errors is still a report object (ok=false, exit 1) and stderr stays empty', () => {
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

test('D5: the same input produces byte-identical output twice', () => {
  const project = tempProject();
  writeDoc(project, 'a.md', { owner: '' });
  writeDoc(project, 'b.md', { doc_type: 'bad' });
  writeConfig(project, baseConfig(['a.md', 'b.md']));

  const first = check(project, '--json');
  const second = check(project, '--json');
  assert.equal(first.stdout, second.stdout);
  assert.equal(first.status, second.status);
});

test('D5: human output lists each error plus a checked/errors summary, with no stack trace', () => {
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

test('D5: usage errors (unknown subcommand or flag) exit 2', () => {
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
// D6: dogfood this repository + D7: gate dry-run
// ---------------------------------------------------------------------------

function readRepositoryManagedDocs(): string[] {
  const config = JSON.parse(
    readFileSync(join(ROOT, 'docs', '.doc-system.json'), 'utf8'),
  ) as { managed_docs: string[] };
  return config.managed_docs;
}

test('D6: doc check --dir=. validates every document in this repository manifest', () => {
  const managedDocs = readRepositoryManagedDocs();
  const result = run(['doc', 'check', '--dir=.', '--json'], ROOT);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const data = parseStdoutJson(result) as { ok: boolean; checked: number; errors: unknown[] };
  assert.equal(data.ok, true);
  assert.equal(data.checked, managedDocs.length);
  assert.deepEqual(data.errors, []);
});

test('D6: the manifest includes the canonical documents and every entry has valid metadata', () => {
  const managedDocs = readRepositoryManagedDocs();
  const requiredDocs = [
    'README.md',
    'summaries/README.md',
    'DESIGN.md',
    'RUNBOOK.md',
    'TECH-DEBT.md',
    'design/协作模型-v1-2026-10-28.md',
  ];
  for (const relativePath of requiredDocs) {
    assert.ok(managedDocs.includes(relativePath), `${relativePath} is missing from the managed document list`);
  }
  for (const relativePath of managedDocs) {
    const text = readFileSync(join(ROOT, 'docs', relativePath), 'utf8');
    const parsed = parseDocFrontMatter(text);
    assert.ok(parsed.ok, parsed.ok ? undefined : `${relativePath}: ${parsed.message}`);
    assert.deepEqual(validateDocMetadata(parsed.frontMatter.fields), [], relativePath);
  }
});

test('D7: gate --dry-run --json lists the check and doc-check steps', () => {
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

test('D7: gate.json is still a valid two-step config; stop-on-failure semantics are unchanged (config shape)', () => {
  const config = JSON.parse(readFileSync(join(ROOT, 'gate.json'), 'utf8')) as {
    steps: Array<{ id: string; command: string; timeoutMs: number }>;
  };
  assert.equal(config.steps.length, 2);
  assert.equal(config.steps[0]?.id, 'check');
  assert.equal(config.steps[1]?.id, 'doc-check');
  assert.equal(config.steps[1]?.timeoutMs, 30000);
});

test('help text covers doc init and doc check usage', () => {
  const result = run(['help']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /flow doc init/);
  assert.match(result.stdout, /flow doc check/);
});
