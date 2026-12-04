import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_AUTH_PATTERNS,
  DEFAULT_QUOTA_PATTERNS,
  ModelsConfigError,
  classifyFailure,
  firstMatchingLine,
  parseModelsConfig,
  renderCommand,
  resolveProfile,
  resolveRoleProfile,
} from '../src/core/models.ts';
import type { ModelsConfig } from '../src/core/models.ts';

const BASE = {
  schemaVersion: 1,
  executors: {
    fake: { command: ['node', '-e', 'process.exit(0)'] },
    stdout: { command: ['node', '-e', 'x'], promptVia: 'arg' },
  },
  models: {
    strong: { executor: 'fake', model: 'model-strong', effort: 'xhigh', tier: 'high' },
    weak: { executor: 'fake', model: 'model-weak', tier: 'fast' },
  },
  profiles: {
    planner: { prefer: ['strong', 'weak'] },
  },
};

function clone(): typeof BASE {
  return JSON.parse(JSON.stringify(BASE)) as typeof BASE;
}

function parse(value: unknown): ModelsConfig {
  return parseModelsConfig(JSON.stringify(value));
}

test('parseModelsConfig accepts a valid config and fills in the default retry policy', () => {
  const config = parse(clone());
  assert.equal(config.schemaVersion, 1);
  assert.deepEqual(config.retry.quotaPatterns, DEFAULT_QUOTA_PATTERNS);
  assert.deepEqual(config.retry.authPatterns, DEFAULT_AUTH_PATTERNS);
  assert.equal(config.retry.maxAttempts, 3);
  assert.deepEqual(resolveProfile(config, 'planner'), ['strong', 'weak']);
});

test('parseModelsConfig rejects an undeclared executor and names the field', () => {
  const raw = clone();
  raw.models.strong = { executor: 'nope', model: 'm' } as never;
  assert.throws(() => parse(raw), /models\.strong\.executor references undeclared executor "nope"/);
});

test('parseModelsConfig rejects a profile that references an undeclared model', () => {
  const raw = clone();
  (raw.profiles.planner as { prefer: string[] }).prefer = ['ghost'];
  assert.throws(() => parse(raw), /profiles\.planner\.prefer references undeclared model "ghost"/);
});

test('parseModelsConfig rejects an invalid tier', () => {
  const raw = clone();
  (raw.models.weak as { tier?: string }).tier = 'ultra';
  assert.throws(() => parse(raw), /models\.weak\.tier must be one of high \/ standard \/ fast/);
});

test('parseModelsConfig preserves readOnly and rejects a non-boolean', () => {
  const raw = clone();
  (raw.executors.fake as { readOnly?: boolean }).readOnly = true;
  assert.equal(parse(raw).executors.fake?.readOnly, true);

  const invalid = clone();
  (invalid.executors.fake as { readOnly?: unknown }).readOnly = 'yes';
  assert.throws(() => parse(invalid), /executors\.fake\.readOnly must be a boolean/);
});

test('parseModelsConfig rejects an invalid promptVia and timeoutMs', () => {
  const raw = clone();
  (raw.executors.stdout as { promptVia?: string }).promptVia = 'file';
  assert.throws(() => parse(raw), /executors\.stdout\.promptVia must be stdin or arg/);

  const raw2 = clone();
  (raw2.executors.fake as { timeoutMs?: number }).timeoutMs = 0;
  assert.throws(() => parse(raw2), /executors\.fake\.timeoutMs must be a positive number/);
});

test('parseModelsConfig rejects a schemaVersion other than 1 and invalid JSON', () => {
  const raw = clone() as { schemaVersion: number };
  raw.schemaVersion = 2;
  assert.throws(() => parse(raw), /schemaVersion must be 1/);
  assert.throws(() => parseModelsConfig('{'), ModelsConfigError);
});

test('renderCommand delivers the prompt on stdin by default and fills placeholders', () => {
  const raw = clone();
  raw.executors.fake = {
    command: ['node', '--dir={dir}', '--model={model}', '-c', 'effort={effort}'],
  };
  const config = parse(raw);
  const rendered = renderCommand(config, 'strong', 'line1\nline2', { dir: '/repo' });
  assert.deepEqual(rendered.argv, ['node', '--dir=/repo', '--model=model-strong', '-c', 'effort=xhigh']);
  assert.equal(rendered.stdin, 'line1\nline2');
  assert.equal(rendered.executor, 'fake');
});

test('renderCommand supports promptVia=arg and an explicit {prompt}', () => {
  const rawArg = clone();
  rawArg.models.weak = { executor: 'stdout', model: 'model-weak', tier: 'fast' };
  const byArg = renderCommand(parse(rawArg), 'weak', 'hello', { dir: '/repo' });
  assert.deepEqual(byArg.argv, ['node', '-e', 'x', 'hello']);
  assert.equal(byArg.stdin, '');

  const raw = clone();
  raw.executors.fake = { command: ['node', '-p', '{prompt}'] };
  const inline = renderCommand(parse(raw), 'weak', 'hello', { dir: '/repo' });
  assert.deepEqual(inline.argv, ['node', '-p', 'hello']);
  assert.equal(inline.stdin, '');
});

test('renderCommand names the error when the command uses {effort} but the model has no effort', () => {
  const raw = clone();
  raw.executors.fake = { command: ['node', '--effort={effort}'] };
  const config = parse(raw);
  assert.throws(
    () => renderCommand(config, 'weak', 'x', { dir: '/repo' }),
    /Model "weak" has no effort.*\{effort\}/,
  );
});

test('renderCommand fills {receipt} and names the error when the path is missing', () => {
  const raw = clone();
  raw.executors.fake = { command: ['node', '-o', '{receipt}'] };
  const config = parse(raw);
  const receipt = '/repo/docs/engineering/tasks/交付-X-9.md';
  const rendered = renderCommand(config, 'weak', 'x', { dir: '/repo', receipt });
  assert.deepEqual(rendered.argv, ['node', '-o', receipt]);
  assert.throws(
    () => renderCommand(config, 'weak', 'x', { dir: '/repo' }),
    /\{receipt\}.*receipt path/,
  );
});

test('classifyFailure distinguishes quota, auth and other; quota wins', () => {
  const config = parse(clone());
  assert.equal(classifyFailure('HTTP 429 Too Many Requests', config.retry), 'quota');
  assert.equal(classifyFailure('usage limit reached for today', config.retry), 'quota');
  assert.equal(classifyFailure('401 unauthorized: not logged in', config.retry), 'auth');
  assert.equal(classifyFailure('executor crashed: command not found', config.retry), 'other');
  // When both signals appear, classify as quota (the one a model switch can fix).
  assert.equal(classifyFailure('429 too many requests / not logged in', config.retry), 'quota');
});

test('classifyFailure ignores source line numbers and code constants in executor stdout', () => {
  const config = parse(clone());
  // MiMo's JSON event stream includes read-tool output with source line numbers.
  assert.equal(classifyFailure('429:   if (tolerance === 0 && minEffect === 0) {', config.retry), 'other');
  assert.equal(classifyFailure('const code = "RATE_LIMITED";', config.retry), 'other');
  // A real HTTP 429 still classifies as quota.
  assert.equal(classifyFailure('HTTP 429 Too Many Requests', config.retry), 'quota');
});

test('classifyFailure uses custom patterns instead of the defaults', () => {
  const raw = clone() as Record<string, unknown>;
  // Custom patterns may be Chinese because executors can emit Chinese errors;
  // keep this CJK case as compatibility coverage.
  raw.retry = { maxAttempts: 2, quotaPatterns: ['余额'], authPatterns: ['过期'] };
  const config = parse(raw);
  assert.equal(classifyFailure('您的余额不足', config.retry), 'quota');
  assert.equal(classifyFailure('429 rate limit', config.retry), 'other');
  assert.equal(config.retry.maxAttempts, 2);
});

test('a roles mapping points a role at a profile; without one the role name is the profile name', () => {
  const raw = clone() as Record<string, unknown>;
  raw.roles = { builder: 'planner' };
  const config = parse(raw);
  assert.equal(resolveRoleProfile(config, 'builder'), 'planner');

  const noRoles = parse(clone());
  assert.equal(resolveRoleProfile(noRoles, 'planner'), 'planner');
});

test('parseModelsConfig rejects roles that reference an undeclared profile and empty/bad shapes', () => {
  const unknown = clone() as Record<string, unknown>;
  unknown.roles = { builder: 'ghost' };
  assert.throws(() => parse(unknown), /roles\.builder references undeclared profile "ghost"/);

  const empty = clone() as Record<string, unknown>;
  empty.roles = {};
  assert.throws(() => parse(empty), /roles must be a non-empty object/);

  const bad = clone() as Record<string, unknown>;
  bad.roles = ['builder'];
  assert.throws(() => parse(bad), /roles must be an object/);
});

test('resolveRoleProfile names both lists when there is no mapping and no same-name profile', () => {
  const config = parse(clone());
  assert.throws(
    () => resolveRoleProfile(config, 'auditor'),
    /Role "auditor" has no matching profile.*roles: not declared.*profiles: planner/,
  );
});

test('firstMatchingLine returns the matching line and caps it at 200 characters', () => {
  const config = parse(clone());
  const text = 'noise\n429 too many requests\n' + 'x'.repeat(300);
  assert.equal(firstMatchingLine(text, config.retry, 'quota'), '429 too many requests');
  assert.equal(firstMatchingLine('nothing here', config.retry, 'auth'), '');
  assert.equal(firstMatchingLine('  401 unauthorized   ', config.retry, 'auth'), '401 unauthorized');
});

test('adaptive per-profile configuration is opt-in and requires a boolean', () => {
  const raw = clone();
  assert.equal(parse(raw).profiles.planner?.adaptive, undefined);
  const profile: typeof raw.profiles.planner & { adaptive?: unknown } = raw.profiles.planner;
  profile.adaptive = false;
  assert.equal(parse(raw).profiles.planner?.adaptive, false);
  profile.adaptive = true;
  assert.equal(parse(raw).profiles.planner?.adaptive, true);
  profile.adaptive = 'true';
  assert.throws(() => parse(raw), /profiles\.planner\.adaptive must be a boolean/);
});

test('Agent IDs and weighted strategy validate with a backward-compatible default', () => {
  const raw = clone();
  const executor = raw.executors.fake as { agent?: unknown };
  const profile = raw.profiles.planner as { strategy?: unknown; adaptive?: unknown };
  assert.equal(parse(raw).executors.fake?.agent, undefined);
  assert.equal(parse(raw).profiles.planner?.strategy, undefined);
  executor.agent = ' ';
  assert.throws(() => parse(raw), /executors\.fake\.agent must be a non-empty string/);
  executor.agent = ' fake-cli ';
  profile.strategy = 'random';
  assert.throws(() => parse(raw), /profiles\.planner\.strategy must be weighted/);
  profile.strategy = 'weighted';
  assert.throws(() => parse(raw), /profiles\.planner\.strategy requires adaptive: true/);
  profile.adaptive = true;
  const valid = parse(raw);
  assert.equal(valid.executors.fake?.agent, 'fake-cli');
  assert.equal(valid.profiles.planner?.strategy, 'weighted');
});

test('receiptVia=stdout validates, renders, and cannot be combined with {receipt}', () => {
  const raw = clone();
  raw.executors.stdout = { command: ['node', '-e', 'x'], promptVia: 'arg', receiptVia: 'stdout' } as never;
  raw.models.weak = { executor: 'stdout', model: 'model-weak' } as never;
  const rendered = renderCommand(parse(raw), 'weak', 'hello', { dir: '/repo' });
  assert.equal(rendered.receiptVia, 'stdout');

  const invalid = clone();
  invalid.executors.stdout = { command: ['node', '-e', 'x'], receiptVia: 'file' } as never;
  assert.throws(() => parse(invalid), /executors\.stdout\.receiptVia must be stdout/);

  const conflict = clone();
  conflict.executors.stdout = { command: ['node', '-o', '{receipt}'], receiptVia: 'stdout' } as never;
  assert.throws(() => parse(conflict), /cannot combine receiptVia=stdout with a \{receipt\} placeholder/);
});
