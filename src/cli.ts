#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { assertKit, defaultKitPath } from './kit.ts';
import { scaffold } from './commands/scaffold.ts';
import { syncIndex } from './commands/index.ts';
import {
  CheckReturnInputError,
  checkReturn,
  type CheckReturnData,
  describeInputError,
  renderCheckReturn,
} from './commands/check-return.ts';

const VERSION = '0.0.1';

const SCAFFOLD_USAGE =
  '用法：flow scaffold <目标目录> [--name=<项目名>] [--kit=<启动包路径>] [--force]';
const INDEX_USAGE =
  '用法：flow index <目录> [--out=<输出文件>] [--write] [--check] [--exclude=<文件名或逗号分隔列表>]';
const CHECK_RETURN_USAGE =
  '用法：flow check-return --task=<任务包.json> --receipt=<交付记录.md> [--repo=<目录>] [--json]';

const USAGE = `project-flow ${VERSION} — 把启动包规则落到项目里的命令行

用法：
  flow scaffold <目标目录> [--name=<项目名>] [--kit=<启动包路径>] [--force]
  flow index <目录> [--out=<输出文件>] [--write] [--check] [--exclude=<文件名或逗号分隔列表>]
  flow check-return --task=<任务包.json> --receipt=<交付记录.md> [--repo=<目录>] [--json]
  flow help | version

说明：
  scaffold  铺目录、写 .flow.json（记录启动包路径与版本）、生成 README；不复制规则正文。
  index     扫一级目录的 Markdown，生成「文件 + 标题」索引表。
            --write 写回 --out；--check 发现不一致时退出 1（给门禁用）。
  check-return  按任务契约校验交付记录（只查形式），退出 0/1/2。
            --json 时 stdout 只输出一个 JSON 对象；--repo 为 file:line 的解析根（默认当前目录）。
            CR-03（证据分级）、CR-10（建议与结论分离）不在 v0.1，留给人抽样。

参数：
  --kit 支持 --kit=路径 与 --kit 路径 两种写法；--exclude 可重复。
  未知标志、缺值、非法组合一律退出 2，打印用法，不回落默认行为。
`;

/** 统一失败出口：只写 stderr、带用法与修法，不打印堆栈。 */
function fail(message: string, usage: string, code = 2): never {
  console.error(message);
  console.error('');
  console.error(usage);
  console.error('修法：修正参数后重试；运行 flow help 查看完整用法。');
  process.exit(code);
}

function isParseArgsError(error: unknown): error is Error & { code: string } {
  if (!(error instanceof Error)) return false;
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' && code.startsWith('ERR_PARSE_ARGS_');
}

function runScaffold(argv: string[]): number {
  const { positionals, values } = parseArgs({
    args: argv,
    options: {
      name: { type: 'string' },
      kit: { type: 'string' },
      force: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: true,
  });

  const target = positionals[0];
  if (!target) fail('缺少目标目录。', SCAFFOLD_USAGE);
  if (values.kit === '') fail('--kit 需要一个非空路径。', SCAFFOLD_USAGE);

  const kitDir = values.kit ?? defaultKitPath();
  try {
    assertKit(kitDir);
  } catch (error) {
    fail((error as Error).message, SCAFFOLD_USAGE);
  }

  const result = scaffold({
    target,
    kitDir,
    name: values.name,
    force: values.force,
  });

  console.log(`已铺到：${result.root}（启动包 ${result.kitVersion}）`);
  for (const file of result.created) console.log(`  新建  ${file}`);
  for (const file of result.skipped) console.log(`  跳过  ${file}（已存在，--force 可覆盖）`);
  return 0;
}

function runIndex(argv: string[]): number {
  const { positionals, values } = parseArgs({
    args: argv,
    options: {
      out: { type: 'string' },
      write: { type: 'boolean' },
      check: { type: 'boolean' },
      exclude: { type: 'string', multiple: true },
    },
    strict: true,
    allowPositionals: true,
  });

  const dir = positionals[0];
  if (!dir) fail('缺少要索引的目录。', INDEX_USAGE);
  if (values.out === '') fail('--out 需要一个非空文件路径。', INDEX_USAGE);

  const write = values.write === true;
  const check = values.check === true;
  if (write && check) {
    fail('--write 与 --check 不能同时使用：一个写回文件，一个只做校验。', INDEX_USAGE);
  }
  if (check && values.out === undefined) {
    fail('--check 必须配合 --out 使用：--check 需要知道与哪个文件比对。', INDEX_USAGE);
  }

  const out = values.out;
  const excludeValues = values.exclude
    ?.flatMap((item) => item.split(','))
    .map((item) => item.trim())
    .filter(Boolean);
  // 传空数组会关掉 syncIndex 的默认 README 排除，这里仍然视为“未指定”。
  const exclude = excludeValues && excludeValues.length > 0 ? excludeValues : undefined;

  if (out === undefined) {
    // 没有 --out：只打印，不落盘
    const result = syncIndex(dir, '', { exclude });
    process.stdout.write(result.text);
    return 0;
  }

  const result = syncIndex(dir, out, { write, exclude });
  if (check) {
    if (result.changed) {
      console.error(`索引与 ${out} 不一致（共 ${result.text.split('\n').length - 3} 条）。用 --write 更新。`);
      return 1;
    }
    console.log(`索引与 ${out} 一致。`);
    return 0;
  }
  if (result.changed && write) console.log(`已更新 ${out}。`);
  else if (!result.changed) console.log(`${out} 无变化。`);
  else process.stdout.write(result.text);
  return 0;
}

function reportCheckReturnError(error: CheckReturnInputError): number {
  const report = describeInputError(error);
  console.error(`check-return：${report.message}`);
  if (report.path !== undefined) console.error(`路径：${report.path}`);
  console.error(`修法：${report.hint}`);
  return 2;
}

function runCheckReturn(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      task: { type: 'string' },
      receipt: { type: 'string' },
      repo: { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  const taskPath = values.task;
  if (taskPath === undefined) fail('缺少 --task（任务包 JSON 路径）。', CHECK_RETURN_USAGE);
  if (taskPath === '') fail('--task 需要一个非空路径。', CHECK_RETURN_USAGE);

  const receiptPath = values.receipt;
  if (receiptPath === undefined) fail('缺少 --receipt（交付记录 Markdown 路径）。', CHECK_RETURN_USAGE);
  if (receiptPath === '') fail('--receipt 需要一个非空路径。', CHECK_RETURN_USAGE);

  const repo = values.repo;
  if (repo === '') fail('--repo 需要一个非空目录路径。', CHECK_RETURN_USAGE);

  let data: CheckReturnData;
  try {
    data = checkReturn({
      taskPath,
      receiptPath,
      repo: repo ?? process.cwd(),
    });
  } catch (error) {
    if (error instanceof CheckReturnInputError) return reportCheckReturnError(error);
    // 兜底：任何未预期异常都不打印堆栈，避免把内部细节甩给用户。
    const message = error instanceof Error ? error.message : String(error);
    console.error(`check-return：内部错误：${message}`);
    console.error('修法：请把这段输出反馈给维护者；本次未产生任何文件修改。');
    return 2;
  }

  if (values.json === true) {
    process.stdout.write(`${JSON.stringify(data)}\n`);
  } else {
    for (const line of renderCheckReturn(data)) console.log(line);
  }

  return data.ok ? 0 : 1;
}

function main(): number {
  const [command, ...rest] = process.argv.slice(2);
  try {
    switch (command) {
      case 'scaffold':
        return runScaffold(rest);
      case 'index':
        return runIndex(rest);
      case 'check-return':
        return runCheckReturn(rest);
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
        fail(`未知命令：${command}`, USAGE);
    }
  } catch (error) {
    if (!isParseArgsError(error)) throw error;
    const usage =
      command === 'scaffold'
        ? SCAFFOLD_USAGE
        : command === 'index'
          ? INDEX_USAGE
          : command === 'check-return'
            ? CHECK_RETURN_USAGE
            : USAGE;
    fail(error.message, usage);
  }
}

process.exitCode = main();
