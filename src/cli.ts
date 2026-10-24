#!/usr/bin/env node
import { assertKit, defaultKitPath } from './kit.ts';
import { scaffold } from './commands/scaffold.ts';
import { syncIndex } from './commands/index.ts';

const VERSION = '0.0.1';

const USAGE = `project-flow ${VERSION} — 把启动包规则落到项目里的命令行

用法：
  flow scaffold <目标目录> [--name=<项目名>] [--kit=<启动包路径>] [--force]
  flow index <目录> [--out=<输出文件>] [--write] [--check] [--exclude=a,b]
  flow help | version

说明：
  scaffold  铺目录、写 .flow.json（记录启动包路径与版本）、生成 README；不复制规则正文。
  index     扫一级目录的 Markdown，生成「文件 + 标题」索引表。
            --write 写回 --out；--check 发现不一致时退出 1（给门禁用）。
`;

interface Flags {
  [key: string]: string | boolean | undefined;
}

function parseFlags(argv: string[]): { positional: string[]; flags: Flags } {
  const positional: string[] = [];
  const flags: Flags = {};
  for (const arg of argv) {
    if (!arg.startsWith('--')) {
      positional.push(arg);
      continue;
    }
    const [rawKey, ...rest] = arg.slice(2).split('=');
    const value = rest.join('=');
    flags[rawKey] = value === '' ? true : value;
  }
  return { positional, flags };
}

function fail(message: string, code = 1): never {
  console.error(message);
  process.exit(code);
}

function resolveKit(flags: Flags): string {
  return typeof flags.kit === 'string' ? flags.kit : defaultKitPath();
}

function runScaffold(argv: string[]): number {
  const { positional, flags } = parseFlags(argv);
  const target = positional[0];
  if (!target) fail('用法：flow scaffold <目标目录>', 2);

  const kitDir = resolveKit(flags);
  try {
    assertKit(kitDir);
  } catch (error) {
    fail((error as Error).message, 2);
  }

  const result = scaffold({
    target,
    kitDir,
    name: typeof flags.name === 'string' ? flags.name : undefined,
    force: flags.force === true,
  });

  console.log(`已铺到：${result.root}（启动包 ${result.kitVersion}）`);
  for (const file of result.created) console.log(`  新建  ${file}`);
  for (const file of result.skipped) console.log(`  跳过  ${file}（已存在，--force 可覆盖）`);
  return 0;
}

function runIndex(argv: string[]): number {
  const { positional, flags } = parseFlags(argv);
  const dir = positional[0];
  if (!dir) fail('用法：flow index <目录> [--out=file] [--write] [--check]', 2);

  const out = typeof flags.out === 'string' ? flags.out : undefined;
  const exclude = typeof flags.exclude === 'string' ? flags.exclude.split(',').map((s) => s.trim()).filter(Boolean) : undefined;

  if (!out) {
    // 没有 --out：只打印，不落盘
    const result = syncIndex(dir, '', { exclude });
    process.stdout.write(result.text);
    return 0;
  }

  const result = syncIndex(dir, out, { write: flags.write === true, exclude });
  if (flags.check === true) {
    if (result.changed) {
      console.error(`索引与 ${out} 不一致（共 ${result.text.split('\n').length - 3} 条）。用 --write 更新。`);
      return 1;
    }
    console.log(`索引与 ${out} 一致。`);
    return 0;
  }
  if (result.changed && flags.write === true) console.log(`已更新 ${out}。`);
  else if (!result.changed) console.log(`${out} 无变化。`);
  else process.stdout.write(result.text);
  return 0;
}

function main(): number {
  const [command, ...rest] = process.argv.slice(2);
  switch (command) {
    case 'scaffold':
      return runScaffold(rest);
    case 'index':
      return runIndex(rest);
    case 'version':
    case '--version':
      console.log(VERSION);
      return 0;
    case undefined:
    case 'help':
    case '--help':
    case '-h':
      process.stdout.write(USAGE);
      return 0;
    default:
      fail(`未知命令：${command}\n\n${USAGE}`, 2);
  }
}

process.exitCode = main();
