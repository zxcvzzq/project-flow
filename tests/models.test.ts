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

test('parseModelsConfig 接受合法配置并补默认 retry', () => {
  const config = parse(clone());
  assert.equal(config.schemaVersion, 1);
  assert.deepEqual(config.retry.quotaPatterns, DEFAULT_QUOTA_PATTERNS);
  assert.deepEqual(config.retry.authPatterns, DEFAULT_AUTH_PATTERNS);
  assert.equal(config.retry.maxAttempts, 3);
  assert.deepEqual(resolveProfile(config, 'planner'), ['strong', 'weak']);
});

test('parseModelsConfig 拒绝未声明的执行器并点名', () => {
  const raw = clone();
  raw.models.strong = { executor: 'nope', model: 'm' } as never;
  assert.throws(() => parse(raw), /models\.strong\.executor 指向未声明的执行器 "nope"/);
});

test('parseModelsConfig 拒绝 profile 引用未声明模型', () => {
  const raw = clone();
  (raw.profiles.planner as { prefer: string[] }).prefer = ['ghost'];
  assert.throws(() => parse(raw), /profiles\.planner\.prefer 引用了未声明的模型 "ghost"/);
});

test('parseModelsConfig 拒绝非法 tier', () => {
  const raw = clone();
  (raw.models.weak as { tier?: string }).tier = 'ultra';
  assert.throws(() => parse(raw), /models\.weak\.tier 只能是 high \/ standard \/ fast/);
});

test('parseModelsConfig 拒绝非法 promptVia 与 timeoutMs', () => {
  const raw = clone();
  (raw.executors.stdout as { promptVia?: string }).promptVia = 'file';
  assert.throws(() => parse(raw), /executors\.stdout\.promptVia 只能是 stdin 或 arg/);

  const raw2 = clone();
  (raw2.executors.fake as { timeoutMs?: number }).timeoutMs = 0;
  assert.throws(() => parse(raw2), /executors\.fake\.timeoutMs 必须是正数/);
});

test('parseModelsConfig 拒绝非 1 的 schemaVersion 与坏 JSON', () => {
  const raw = clone() as { schemaVersion: number };
  raw.schemaVersion = 2;
  assert.throws(() => parse(raw), /schemaVersion 必须是 1/);
  assert.throws(() => parseModelsConfig('{'), ModelsConfigError);
});

test('renderCommand 默认把 prompt 投到 stdin 并替换占位符', () => {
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

test('renderCommand 支持 promptVia=arg 与显式 {prompt}', () => {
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

test('renderCommand 在命令用到 {effort} 而模型没声明时点名报错', () => {
  const raw = clone();
  raw.executors.fake = { command: ['node', '--effort={effort}'] };
  const config = parse(raw);
  assert.throws(
    () => renderCommand(config, 'weak', 'x', { dir: '/repo' }),
    /模型 "weak" 未声明 effort.*\{effort\}/,
  );
});

test('renderCommand 替换 {receipt} 并在缺路径时点名报错', () => {
  const raw = clone();
  raw.executors.fake = { command: ['node', '-o', '{receipt}'] };
  const config = parse(raw);
  const receipt = '/repo/docs/engineering/tasks/交付-X-9.md';
  const rendered = renderCommand(config, 'weak', 'x', { dir: '/repo', receipt });
  assert.deepEqual(rendered.argv, ['node', '-o', receipt]);
  assert.throws(
    () => renderCommand(config, 'weak', 'x', { dir: '/repo' }),
    /\{receipt\}.*回执路径/,
  );
});

test('classifyFailure 区分额度、登录与其它，额度优先', () => {
  const config = parse(clone());
  assert.equal(classifyFailure('HTTP 429 Too Many Requests', config.retry), 'quota');
  assert.equal(classifyFailure('usage limit reached for today', config.retry), 'quota');
  assert.equal(classifyFailure('401 unauthorized: not logged in', config.retry), 'auth');
  assert.equal(classifyFailure('命令不存在：command not found', config.retry), 'other');
  // 同时出现两类信号时按额度处理（换模型能解决的那类）。
  assert.equal(classifyFailure('429 too many requests / not logged in', config.retry), 'quota');
});

test('classifyFailure 使用自定义模式替换默认值', () => {
  const raw = clone() as Record<string, unknown>;
  raw.retry = { maxAttempts: 2, quotaPatterns: ['余额'], authPatterns: ['过期'] };
  const config = parse(raw);
  assert.equal(classifyFailure('您的余额不足', config.retry), 'quota');
  assert.equal(classifyFailure('429 rate limit', config.retry), 'other');
  assert.equal(config.retry.maxAttempts, 2);
});

test('roles 映射把角色指到 profile；缺省时角色名即 profile 名', () => {
  const raw = clone() as Record<string, unknown>;
  raw.roles = { builder: 'planner' };
  const config = parse(raw);
  assert.equal(resolveRoleProfile(config, 'builder'), 'planner');

  const noRoles = parse(clone());
  assert.equal(resolveRoleProfile(noRoles, 'planner'), 'planner');
});

test('parseModelsConfig 拒绝 roles 引用未声明 profile 与空/坏形状', () => {
  const unknown = clone() as Record<string, unknown>;
  unknown.roles = { builder: 'ghost' };
  assert.throws(() => parse(unknown), /roles\.builder 引用了未声明的 profile "ghost"/);

  const empty = clone() as Record<string, unknown>;
  empty.roles = {};
  assert.throws(() => parse(empty), /roles 必须是非空对象/);

  const bad = clone() as Record<string, unknown>;
  bad.roles = ['builder'];
  assert.throws(() => parse(bad), /roles 必须是对象/);
});

test('resolveRoleProfile 在无映射且无同名 profile 时点名两边清单', () => {
  const config = parse(clone());
  assert.throws(
    () => resolveRoleProfile(config, 'auditor'),
    /角色 "auditor" 没有对应的 profile.*roles：未声明.*profiles：planner/,
  );
});

test('firstMatchingLine 返回命中那条并截断到 200 字符', () => {
  const config = parse(clone());
  const text = 'noise\n429 too many requests\n' + 'x'.repeat(300);
  assert.equal(firstMatchingLine(text, config.retry, 'quota'), '429 too many requests');
  assert.equal(firstMatchingLine('nothing here', config.retry, 'auth'), '');
  assert.equal(firstMatchingLine('  401 unauthorized   ', config.retry, 'auth'), '401 unauthorized');
});
