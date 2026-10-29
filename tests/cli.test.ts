import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../src/cli.ts', import.meta.url));

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

interface RunOptions {
  env?: NodeJS.ProcessEnv;
}

/** 以子进程方式调用 CLI，测试的就是真实退出码与两个输出流。 */
function run(args: string[], options: RunOptions = {}): RunResult {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    encoding: 'utf8',
    ...(options.env !== undefined ? { env: options.env } : {}),
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

/** 显式清掉 FLOW_KIT，避免开发机环境变量让“无启动包”用例失真。 */
function envWithoutKit(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  delete env.FLOW_KIT;
  return env;
}

function readFlowConfig(target: string): { kit: { path: string; version: string } } {
  return JSON.parse(readFileSync(join(target, '.flow.json'), 'utf8')) as {
    kit: { path: string; version: string };
  };
}

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), 'flow-cli-'));
}

/** 最小有效启动包：只要「版本说明.md」里有 ## V4.4 即可。 */
function fakeKit(): string {
  const dir = mkdtempSync(join(tmpdir(), 'flow-cli-kit-'));
  writeFileSync(join(dir, '版本说明.md'), '# 启动包版本说明\n\n## V4.4 测试启动包\n', 'utf8');
  return dir;
}

test('C1 index --check 缺 --out：退出 2，stderr 指出 --out，不打印索引表', () => {
  const dir = tempDir();
  writeFileSync(join(dir, 'a.md'), '# Alpha 标题\n', 'utf8');

  const result = run(['index', dir, '--check']);

  assert.equal(result.status, 2);
  assert.match(result.stderr, /--out/);
  assert.doesNotMatch(result.stdout, /\| 文件 \| 标题 \|/);
});

test('C2 scaffold --kit 空格形式指向不存在路径：退出 2，目标目录不被创建', () => {
  const base = tempDir();
  const target = join(base, 'new');

  const result = run(['scaffold', target, '--kit', '/nope']);

  assert.equal(result.status, 2);
  assert.equal(existsSync(target), false);
});

test('C3 index 未知标志：退出 2，stderr 含 --nope', () => {
  const dir = tempDir();
  writeFileSync(join(dir, 'a.md'), '# Alpha 标题\n', 'utf8');

  const result = run(['index', dir, '--nope']);

  assert.equal(result.status, 2);
  assert.match(result.stderr, /--nope/);
});

test('C4 index --write 与 --check 互斥：退出 2', () => {
  const dir = tempDir();
  writeFileSync(join(dir, 'a.md'), '# Alpha 标题\n', 'utf8');
  const out = join(dir, 'index.md');

  const result = run(['index', dir, `--out=${out}`, '--write', '--check']);

  assert.equal(result.status, 2);
});

test('C5 version：退出 0 并打印版本号', () => {
  const result = run(['version']);

  assert.equal(result.status, 0);
  assert.match(result.stdout.trim(), /^\d+\.\d+\.\d+$/);
});

test('C5b version --json：schemaVersion 1 + name/version', () => {
  const result = run(['version', '--json']);

  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  const data = JSON.parse(result.stdout) as {
    schemaVersion: number;
    name: string;
    version: string;
  };
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.name, 'project-flow');
  assert.match(data.version, /^\d+\.\d+\.\d+$/);
});

test('C6 scaffold --kit=<有效启动包>：退出 0，目录被创建', () => {
  const base = tempDir();
  const kit = fakeKit();
  const target = join(base, 'ok');

  const result = run(['scaffold', target, `--kit=${kit}`]);

  assert.equal(result.status, 0);
  assert.ok(existsSync(join(target, '.flow.json')));
});

test('C13 scaffold 追加 managed 块有输出、幂等无输出、新建不误报追加', () => {
  const base = tempDir();
  const kit = fakeKit();

  // 新建：由“新建 .gitignore”覆盖，不应出现追加行。
  const fresh = join(base, 'fresh');
  const created = run(['scaffold', fresh, `--kit=${kit}`]);
  assert.equal(created.status, 0, created.stdout + created.stderr);
  assert.match(created.stdout, /新建\s+\.gitignore/);
  assert.doesNotMatch(created.stdout, /追加\s+\.gitignore/);

  // 已有 .gitignore 且缺条目：打印追加行。
  const target = join(base, 'append');
  mkdirSync(target, { recursive: true });
  writeFileSync(join(target, '.gitignore'), 'node_modules/\n', 'utf8');
  const appended = run(['scaffold', target, `--kit=${kit}`]);
  assert.equal(appended.status, 0, appended.stdout + appended.stderr);
  assert.match(appended.stdout, /追加 \.gitignore（managed 块）/);
  assert.doesNotMatch(appended.stdout, /新建\s+\.gitignore/);

  // 幂等：两条已在，第二次没有追加行。
  const again = run(['scaffold', target, `--kit=${kit}`]);
  assert.equal(again.status, 0, again.stdout + again.stderr);
  assert.doesNotMatch(again.stdout, /追加 \.gitignore（managed 块）/);
});

test('C7 index --out 先 --write 再 --check：均退出 0', () => {
  const base = tempDir();
  const dir = join(base, 'docs');
  mkdirSync(dir);
  writeFileSync(join(dir, 'a.md'), '# Alpha 标题\n', 'utf8');
  // 输出文件放在被扫描目录之外，避免索引把自身当成新条目。
  const out = join(base, 'index.md');

  const write = run(['index', dir, `--out=${out}`, '--write']);
  assert.equal(write.status, 0);

  const check = run(['index', dir, `--out=${out}`, '--check']);
  assert.equal(check.status, 0);
  assert.match(check.stdout, /一致/);
});

test('C8 scaffold 无 --kit 且无 FLOW_KIT：退出 2，提示指定启动包，目标目录不创建', () => {
  const base = tempDir();
  const target = join(base, 'no-kit');

  const result = run(['scaffold', target], { env: envWithoutKit() });

  assert.equal(result.status, 2);
  assert.match(result.stderr, /--kit/);
  assert.match(result.stderr, /FLOW_KIT/);
  assert.match(result.stderr, /不再内置个人路径/);
  assert.equal(existsSync(target), false, '未指定启动包时不得创建目标目录');
  assert.deepEqual(readdirSync(base), [], 'base 下不应出现任何目标目录内容');
});

test('C8 scaffold FLOW_KIT 为空串：视为未指定，退出 2 且不建目录', () => {
  const base = tempDir();
  const target = join(base, 'empty-kit');
  const env = { ...envWithoutKit(), FLOW_KIT: '' };

  const result = run(['scaffold', target], { env });

  assert.equal(result.status, 2);
  assert.equal(existsSync(target), false);
});

test('C9 FLOW_KIT / --kit：两者都成功，显式 --kit 优先于 FLOW_KIT', () => {
  const base = tempDir();
  const envKit = fakeKit();
  const flagKit = fakeKit();
  const env = { ...envWithoutKit(), FLOW_KIT: envKit };

  const viaEnv = join(base, 'via-env');
  assert.equal(run(['scaffold', viaEnv], { env }).status, 0);
  assert.equal(readFlowConfig(viaEnv).kit.path, envKit);

  const viaFlag = join(base, 'via-flag');
  const flagResult = run(['scaffold', viaFlag, `--kit=${flagKit}`], { env });
  assert.equal(flagResult.status, 0);
  assert.equal(readFlowConfig(viaFlag).kit.path, flagKit);
});

test('C10 help 说明 scaffold 的 --kit / FLOW_KIT，不再内置个人路径', () => {
  const result = run(['help']);

  assert.equal(result.status, 0);
  assert.match(result.stdout, /FLOW_KIT/);
  assert.match(result.stdout, /不再内置个人路径/);
  assert.match(result.stdout, /flow scaffold <目标目录>/);
});

test('C11 help 列出 review 的变更批次复核包，且不声称 stage/phase 已实现', () => {
  const result = run(['help']);

  assert.equal(result.status, 0);
  assert.match(result.stdout, /flow review --tasks=<ID\[,ID\]>/);
  assert.match(result.stdout, /变更批次复核包/);
  assert.match(result.stdout, /建议下一步（待人工判断）/);
  assert.match(result.stdout, /自决记录/);
  assert.match(result.stdout, /需要人工复核/);
  assert.doesNotMatch(result.stdout, /phases\.json|阶段关闭|stage close/);
});

test('C12 help 列出 guard/push，并写明默认护栏不是硬保证', () => {
  const result = run(['help']);

  assert.equal(result.status, 0);
  assert.match(result.stdout, /flow guard install/);
  assert.match(result.stdout, /flow guard status/);
  assert.match(result.stdout, /flow push/);
  assert.match(result.stdout, /--now --reason/);
  assert.match(result.stdout, /默认护栏/);
  assert.match(result.stdout, /不是硬保证/);
  assert.match(result.stdout, /--no-verify/);
  assert.doesNotMatch(result.stdout, /phases\.json|阶段关闭|stage close/);
});
