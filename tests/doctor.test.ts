import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { syncIndex } from '../src/commands/index.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');
/** 每个测试文件用独立 FLOW_HOME，避免读写开发机真实 ~/.project-flow。 */
const TEST_HOME = join(mkdtempSync(join(tmpdir(), 'flow-doctor-home-')), 'home');

const REQUIRED_DIRS = [
  'docs/engineering/tasks',
  'docs/engineering/evidence',
  'docs/engineering/ledger',
] as const;
const REVIEW_DIR = 'docs/engineering/review';
const DEFAULT_DIRS = [...REQUIRED_DIRS, REVIEW_DIR];

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

function run(
  args: string[],
  cwd = ROOT,
  env: NodeJS.ProcessEnv = { FLOW_HOME: TEST_HOME },
): RunResult {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    encoding: 'utf8',
    cwd,
    env: { ...process.env, ...env },
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function runDoctor(
  args: string[],
  cwd = ROOT,
  env?: NodeJS.ProcessEnv,
): RunResult {
  return run(['doctor', ...args], cwd, env);
}

function tempDir(prefix = 'flow-doctor-'): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

/** 最小有效启动包：版本说明.md 里有一个 ## Vx.y 标题。 */
function makeKit(version = 'v4.4'): string {
  const dir = tempDir('flow-doctor-kit-');
  const bare = version.replace(/^v/, '');
  writeFileSync(
    join(dir, '版本说明.md'),
    `# 启动包版本说明\n\n## V${bare} 测试启动包\n\n正文。\n`,
    'utf8',
  );
  return dir;
}

interface ProjectOptions {
  dirs?: readonly string[];
  kitPath?: string;
  kitVersion?: string;
  configVersion?: string;
  omitConfig?: boolean;
  configText?: string;
  config?: Record<string, unknown>;
}

/**
 * 造一个临时项目。默认：有效配置 + 假启动包 v4.4 + 三个工程目录 + review。
 * 需要反例时按选项少建目录、改版本、换 kit 路径或直接给 config 文本。
 */
function makeProject(options: ProjectOptions = {}): string {
  const root = tempDir();
  const kitVersion = options.kitVersion ?? 'v4.4';
  const kitDir = options.kitPath ?? makeKit(kitVersion);
  for (const rel of options.dirs ?? DEFAULT_DIRS) mkdirSync(join(root, rel), { recursive: true });

  if (options.configText !== undefined) {
    writeFileSync(join(root, '.flow.json'), options.configText, 'utf8');
  } else if (options.omitConfig !== true) {
    const config = options.config ?? {
      project: 'demo',
      kit: { path: kitDir, version: options.configVersion ?? kitVersion },
      generator: 'project-flow 0.0.1',
      createdAt: '2026-10-24T00:00:00.000Z',
    };
    writeFileSync(join(root, '.flow.json'), `${JSON.stringify(config, null, 2)}\n`, 'utf8');
  }
  return root;
}

function summaryOf(stdout: string): { ok: number; warn: number; fail: number } {
  const match = stdout.match(/^ok=(\d+) warn=(\d+) fail=(\d+)$/m);
  assert.ok(match, `找不到汇总行：${stdout}`);
  return { ok: Number(match[1]), warn: Number(match[2]), fail: Number(match[3]) };
}

function stackLines(text: string): string[] {
  return text.split('\n').filter((line) => /^\s+at\s+/.test(line));
}

function listFiles(dir: string, prefix = ''): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) files.push(...listFiles(join(dir, entry.name), rel));
    else files.push(rel);
  }
  return files.sort();
}

interface DoctorHomeJson {
  path: string;
  experienceDir: string;
  experienceDirExists: boolean;
  ledger: string;
  ledgerExists: boolean;
  entries: number;
}

interface DoctorJson {
  schemaVersion: number;
  ok: boolean;
  checks: Array<{ id: string; status: string; message: string; path?: string }>;
  summary: { ok: number; warn: number; fail: number };
  home: DoctorHomeJson;
}

function parseJson(stdout: string): DoctorJson {
  assert.equal(stdout.trim().split('\n').length, 1, '--json 的 stdout 只能有一个 JSON 对象');
  const data = JSON.parse(stdout) as DoctorJson;
  assert.equal(data.schemaVersion, 1, '对象型 --json 必须带顶层 schemaVersion=1');
  return data;
}

test('C1 合法项目：exit 0，D1—D5 全 ok，无 fail', () => {
  const root = makeProject();

  const result = runDoctor([`--dir=${root}`]);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  for (const id of ['D1', 'D2', 'D3', 'D4', 'D5']) {
    assert.match(result.stdout, new RegExp(`\\[ok\\] ${id} `), `缺少 ${id} 的 ok 行`);
  }
  assert.doesNotMatch(result.stdout, /\[fail\]/);
  assert.match(result.stdout, /\[warn\] D8 /);
  assert.deepEqual(summaryOf(result.stdout), { ok: 5, warn: 1, fail: 0 });
});

test('C1 --dir 省略时以当前目录为项目根', () => {
  const root = makeProject();

  const result = runDoctor([], root);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /\[ok\] D1 /);
  assert.ok(result.stdout.includes(join(root, '.flow.json')));
});

test('C2 缺 .flow.json：exit 1，D1 fail，输出里带配置绝对路径', () => {
  const root = makeProject({ omitConfig: true });

  const result = runDoctor([`--dir=${root}`]);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /\[fail\] D1 /);
  assert.ok(result.stdout.includes(join(root, '.flow.json')), '应提示缺失配置的路径');
  assert.ok(summaryOf(result.stdout).fail >= 1);
});

test('C3 JSON 损坏：exit 2，stderr 有路径与修法，无堆栈，stdout 为空', () => {
  const root = makeProject({ configText: '{ not json' });

  const result = runDoctor([`--dir=${root}`]);

  assert.equal(result.status, 2);
  assert.ok(result.stderr.includes(join(root, '.flow.json')));
  assert.match(result.stderr, /JSON/);
  assert.match(result.stderr, /修法/);
  assert.deepEqual(stackLines(result.stderr), []);
  assert.equal(result.stdout.trim(), '');
});

test('C3 必填字段缺失 / 类型错：exit 2，stderr 指出字段名、路径与修法，无堆栈', () => {
  const kit = makeKit();
  const missingVersion = makeProject({
    kitPath: kit,
    config: { project: 'demo', kit: { path: kit } },
  });
  const missing = runDoctor([`--dir=${missingVersion}`]);
  assert.equal(missing.status, 2, missing.stderr);
  assert.match(missing.stderr, /kit\.version/);
  assert.ok(missing.stderr.includes(join(missingVersion, '.flow.json')));
  assert.match(missing.stderr, /修法/);
  assert.deepEqual(stackLines(missing.stderr), []);

  const badType = makeProject({
    config: { project: 42, kit: { path: '/tmp/kit', version: 'v4.4' } },
  });
  const bad = runDoctor([`--dir=${badType}`]);
  assert.equal(bad.status, 2, bad.stderr);
  assert.match(bad.stderr, /project/);
  assert.match(bad.stderr, /修法/);
  assert.deepEqual(stackLines(bad.stderr), []);
});

test('C4 启动包目录不存在：exit 1，D2 fail，提示路径', () => {
  const missingKit = join(tempDir(), 'no-such-kit');
  const root = makeProject({ kitPath: missingKit });

  const result = runDoctor([`--dir=${root}`]);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /\[fail\] D2 /);
  assert.ok(result.stdout.includes(missingKit));
});

test('C4 启动包缺 版本说明.md：exit 1，D2 fail', () => {
  const emptyKit = tempDir('flow-doctor-empty-kit-');
  const root = makeProject({ kitPath: emptyKit });

  const result = runDoctor([`--dir=${root}`]);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /\[fail\] D2 /);
  assert.match(result.stdout, /版本说明/);
});

test('C5 版本不一致：exit 0，D3 只 warn，不修改 .flow.json', () => {
  const root = makeProject({ kitVersion: 'v4.5', configVersion: 'v4.4' });
  const configPath = join(root, '.flow.json');
  const before = readFileSync(configPath, 'utf8');

  const result = runDoctor([`--dir=${root}`]);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /\[warn\] D3 /);
  assert.match(result.stdout, /v4\.4/);
  assert.match(result.stdout, /v4\.5/);
  assert.equal(summaryOf(result.stdout).fail, 0);
  assert.equal(readFileSync(configPath, 'utf8'), before, '.flow.json 不应被自动修改');
});

test('C6 缺 tasks 目录：exit 1，D4 fail 并点名目录', () => {
  const root = makeProject({
    dirs: ['docs/engineering/evidence', 'docs/engineering/ledger', REVIEW_DIR],
  });

  const result = runDoctor([`--dir=${root}`]);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /\[fail\] D4 /);
  assert.match(result.stdout, /docs\/engineering\/tasks/);
});

test('C7 --fix 只建三个目录、不写文件、不建 review，且可重复执行', () => {
  const root = makeProject({ dirs: [] });
  const filesBefore = listFiles(root);

  const result = runDoctor([`--dir=${root}`, '--fix']);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /\[ok\] D4 /);
  for (const rel of REQUIRED_DIRS) {
    const path = join(root, rel);
    assert.equal(existsSync(path), true, `应创建 ${rel}`);
    assert.equal(statSync(path).isDirectory(), true, `${rel} 应为目录`);
    assert.deepEqual(readdirSync(path), [], `${rel} 应为空目录`);
  }
  assert.equal(existsSync(join(root, REVIEW_DIR)), false, '--fix 不应创建 review');
  assert.equal(existsSync(join(root, 'docs/engineering/review')), false);
  assert.deepEqual(listFiles(root), filesBefore, '--fix 不应新增文件');

  const again = runDoctor([`--dir=${root}`, '--fix']);
  assert.equal(again.status, 0, again.stdout + again.stderr);
  assert.match(again.stdout, /\[ok\] D4 /);
  assert.match(again.stdout, /\[warn\] D5 /);
});

test('C8 --check-index 与旧索引不一致：exit 1，D6 fail；更新后一致则 exit 0', () => {
  const root = makeProject();
  const indexDirRel = 'docs/notes';
  const indexFileRel = 'docs/INDEX.md';
  const indexDir = join(root, indexDirRel);
  const indexFile = join(root, indexFileRel);
  mkdirSync(indexDir, { recursive: true });
  writeFileSync(join(indexDir, 'a.md'), '# Alpha 标题\n', 'utf8');
  writeFileSync(indexFile, '旧索引\n', 'utf8');

  const stale = runDoctor([
    `--dir=${root}`,
    `--check-index=${indexDirRel}:${indexFileRel}`,
  ]);

  assert.equal(stale.status, 1, stale.stdout + stale.stderr);
  assert.match(stale.stdout, /\[fail\] D6 /);
  assert.match(stale.stdout, /不一致/);
  assert.ok(stale.stdout.includes(indexFile));

  const { text } = syncIndex(indexDir, indexFile);
  writeFileSync(indexFile, text, 'utf8');

  const fresh = runDoctor([
    `--dir=${root}`,
    `--check-index=${indexDirRel}:${indexFileRel}`,
  ]);

  assert.equal(fresh.status, 0, fresh.stdout + fresh.stderr);
  assert.match(fresh.stdout, /\[ok\] D6 /);
  assert.match(fresh.stdout, /一致/);
});

test('C8 --check-index 索引目录不存在：exit 1，D6 fail（不是 exit 2）', () => {
  const root = makeProject();

  const result = runDoctor([`--dir=${root}`, '--check-index=no-such-dir:INDEX.md']);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /\[fail\] D6 /);
  assert.match(result.stdout, /no-such-dir/);
});

test('C9 --json 合法项目：可解析，形状与 summary 计数一致', () => {
  const root = makeProject();

  const result = runDoctor([`--dir=${root}`, '--json']);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  const data = parseJson(result.stdout);
  assert.deepEqual(Object.keys(data).sort(), [
    'checks',
    'home',
    'ok',
    'schemaVersion',
    'summary',
  ]);
  assert.deepEqual(Object.keys(data.summary).sort(), ['fail', 'ok', 'warn']);
  assert.equal(data.ok, true);
  assert.equal(data.checks.length, 6);
  assert.deepEqual(data.checks.map((check) => check.id), ['D1', 'D2', 'D3', 'D4', 'D5', 'D8']);
  assert.equal(data.summary.ok, data.checks.filter((check) => check.status === 'ok').length);
  assert.equal(data.summary.warn, data.checks.filter((check) => check.status === 'warn').length);
  assert.equal(data.summary.fail, data.checks.filter((check) => check.status === 'fail').length);
  assert.equal(data.summary.fail, 0);
  assert.ok(data.checks.every((check) => check.message.length > 0));
  assert.ok(data.checks[0]?.path?.endsWith('.flow.json'));
});

test('C9 --json 失败项目：exit 1，ok=false，fail 计数正确，无人类可读行', () => {
  const root = makeProject({ dirs: [REVIEW_DIR] });

  const result = runDoctor([`--dir=${root}`, '--json']);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  const data = parseJson(result.stdout);
  assert.equal(data.ok, false);
  assert.equal(data.summary.fail, 1);
  assert.equal(data.summary.fail, data.checks.filter((check) => check.status === 'fail').length);
  const d4 = data.checks.find((check) => check.id === 'D4');
  assert.equal(d4?.status, 'fail');
  assert.doesNotMatch(result.stdout, /\[fail\]/);
});

test('C10 未知标志 / 多余位置参数：exit 2，打印用法，无堆栈', () => {
  const root = makeProject();
  for (const args of [
    [`--dir=${root}`, '--nope'],
    [`--dir=${root}`, 'extra'],
  ]) {
    const result = runDoctor(args);
    assert.equal(result.status, 2, result.stderr);
    assert.match(result.stderr, /--nope|extra/);
    assert.match(result.stderr, /用法/);
    assert.deepEqual(stackLines(result.stderr), []);
    assert.equal(result.stdout.trim(), '');
  }
});

test('C10 --check-index 非法组合：exit 2，无堆栈', () => {
  const root = makeProject();
  for (const raw of ['', 'no-colon', ':', ':file', 'dir:']) {
    const result = runDoctor([`--dir=${root}`, `--check-index=${raw}`]);
    assert.equal(result.status, 2, `${raw} 应 exit 2：${result.stderr}`);
    assert.match(result.stderr, /--check-index/);
    assert.match(result.stderr, /修法/);
    assert.deepEqual(stackLines(result.stderr), []);
    assert.equal(result.stdout.trim(), '');
  }
});

test('C10 --dir 不存在 / 不是目录 / 空值：exit 2，无堆栈', () => {
  const missing = join(tempDir(), 'no-such-project');
  const missingResult = runDoctor([`--dir=${missing}`]);
  assert.equal(missingResult.status, 2, missingResult.stderr);
  assert.ok(missingResult.stderr.includes(missing));
  assert.match(missingResult.stderr, /修法/);
  assert.deepEqual(stackLines(missingResult.stderr), []);

  const filePath = join(tempDir(), 'a-file');
  writeFileSync(filePath, 'not a dir\n', 'utf8');
  const fileResult = runDoctor([`--dir=${filePath}`]);
  assert.equal(fileResult.status, 2, fileResult.stderr);
  assert.ok(fileResult.stderr.includes(filePath));
  assert.match(fileResult.stderr, /修法/);
  assert.deepEqual(stackLines(fileResult.stderr), []);

  const emptyResult = runDoctor(['--dir=']);
  assert.equal(emptyResult.status, 2, emptyResult.stderr);
  assert.match(emptyResult.stderr, /--dir/);
  assert.deepEqual(stackLines(emptyResult.stderr), []);
});

test('帮助文本列出 doctor、--check-index 与 --fix', () => {
  const result = run(['help']);

  assert.equal(result.status, 0);
  assert.match(result.stdout, /flow doctor/);
  assert.match(result.stdout, /--check-index/);
  assert.match(result.stdout, /--fix/);
  assert.match(result.stdout, /--json/);
});

function operatorHome(): { home: string; ledger: string; env: NodeJS.ProcessEnv } {
  const home = join(tempDir('flow-doctor-operator-'), 'home');
  return {
    home,
    ledger: join(home, 'experience', 'ledger.md'),
    env: { FLOW_HOME: home },
  };
}

test('C11 D8 操作者库缺失：只 warn 不 fail，不创建目录；JSON 给出 home/ledger/entries', () => {
  const { home, env } = operatorHome();
  const root = makeProject();

  const result = runDoctor([`--dir=${root}`], ROOT, env);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /\[warn\] D8 操作者经验库未创建/);
  assert.doesNotMatch(result.stdout, /\[fail\] D8/);
  assert.equal(existsSync(join(home, 'experience')), false, 'doctor 不得创建操作者目录');

  const json = runDoctor([`--dir=${root}`, '--json'], ROOT, env);
  const data = parseJson(json.stdout);
  assert.equal(data.home.path, home);
  assert.equal(data.home.ledger, join(home, 'experience', 'ledger.md'));
  assert.equal(data.home.experienceDirExists, false);
  assert.equal(data.home.ledgerExists, false);
  assert.equal(data.home.entries, 0);
});

test('C11 D8 操作者库存在：ok 并报告条数；库损坏只 warn 不 fail', () => {
  const { home, ledger, env } = operatorHome();
  mkdirSync(dirname(ledger), { recursive: true });
  writeFileSync(
    ledger,
    [
      '# 操作者经验台账',
      '',
      '## OP-001 · 结论一',
      '- 触发信号：触发一',
      '',
      '## OP-002 · 结论二',
      '- 触发信号：触发二',
      '',
    ].join('\n'),
    'utf8',
  );
  const root = makeProject();

  const result = runDoctor([`--dir=${root}`], ROOT, env);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /\[ok\] D8 操作者经验库存在（2 条）/);

  const json = runDoctor([`--dir=${root}`, '--json'], ROOT, env);
  const data = parseJson(json.stdout);
  assert.equal(data.home.path, home);
  assert.equal(data.home.experienceDirExists, true);
  assert.equal(data.home.ledgerExists, true);
  assert.equal(data.home.entries, 2);

  writeFileSync(ledger, '这不是台账，只是一段损坏文本。\n', 'utf8');
  const corrupt = runDoctor([`--dir=${root}`], ROOT, env);
  assert.equal(corrupt.status, 0, corrupt.stdout + corrupt.stderr);
  assert.match(corrupt.stdout, /\[warn\] D8 操作者经验库可能损坏/);
  assert.doesNotMatch(corrupt.stdout, /\[fail\] D8/);
});

test('C11 FLOW_HOME 非法：doctor 退出 2、点名变量并给修法；JSON 是错误信封', () => {
  const root = makeProject();
  for (const value of ['', 'relative/path']) {
    const result = runDoctor([`--dir=${root}`], ROOT, { FLOW_HOME: value });
    assert.equal(result.status, 2, result.stderr);
    assert.match(result.stderr, /FLOW_HOME/);
    assert.match(result.stderr, /修法/);
    assert.deepEqual(stackLines(result.stderr), []);
    assert.equal(result.stdout.trim(), '');

    const json = runDoctor([`--dir=${root}`, '--json'], ROOT, { FLOW_HOME: value });
    assert.equal(json.status, 2);
    assert.equal(json.stderr, '');
    const envelope = JSON.parse(json.stdout) as {
      schemaVersion: number;
      ok: boolean;
      error: { code: string; message: string; hint?: string };
    };
    assert.equal(envelope.schemaVersion, 1);
    assert.equal(envelope.ok, false);
    assert.equal(envelope.error.code, 'input');
    assert.match(envelope.error.message, /FLOW_HOME/);
    assert.match(envelope.error.hint ?? '', /绝对路径/);
  }
});

test('C11 --fix 不创建操作者 home/experience；只建项目工程目录', () => {
  const { home, env } = operatorHome();
  const root = makeProject({ dirs: [] });

  const result = runDoctor([`--dir=${root}`, '--fix'], ROOT, env);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /\[ok\] D4 /);
  assert.equal(existsSync(join(home, 'experience')), false);
  assert.equal(existsSync(home), false);
});
