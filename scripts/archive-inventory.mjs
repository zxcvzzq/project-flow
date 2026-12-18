#!/usr/bin/env node
/**
 * User CLI entry point for the read-only archive inventory.
 *
 * Usage:
 *   node scripts/archive-inventory.mjs --root=<dir> [--root=<dir>...]
 *     [--sessions=<file>]... [--ledger=<file>]... [--as-of=<ISO>] [--json]
 *
 * The tool writes nothing: it only prints the report to stdout. Unknown/write-like flags
 * (including --out/--write/--fix/--prune/--delete) are rejected with exit 2 before any read.
 */
import {
  ArchiveInventoryInputError,
  renderArchiveInventoryHuman,
  scanArchiveInventory,
} from '../src/core/archive-inventory.ts';

const USAGE =
  'Usage: node scripts/archive-inventory.mjs --root=<dir> [--root=<dir>...] [--sessions=<file>]... [--ledger=<file>]... [--as-of=<ISO>] [--json]\n' +
  '  Read-only inventory of explicit git roots: branches, worktrees, merge relations, unique commits,\n' +
  '  untracked evidence, in-use sessions and external ledger references; classifies keep / pending-archive /\n' +
  '  manual-review. Never writes, never recommends deletion, never follows symlinks outside explicit roots.';

function isJsonMode(argv) {
  return argv.includes('--json');
}

function emitUsageError(message, usage, jsonMode) {
  if (jsonMode) {
    process.stdout.write(
      `${JSON.stringify({
        schemaVersion: 1,
        ok: false,
        error: { code: 'usage', message, hint: 'Run with --help for usage.' },
      })}\n`,
    );
  } else {
    process.stderr.write(`Error: ${message}\n${USAGE}\n`);
  }
  return 2;
}

function parseCli(argv) {
  const roots = [];
  const sessions = [];
  const ledgers = [];
  let json = false;
  let help = false;
  let asOf;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] ?? '';
    if (arg === '--json') {
      json = true;
      continue;
    }
    if (arg === '--help' || arg === '-h') {
      help = true;
      continue;
    }
    const valueOf = (name) => {
      if (arg.startsWith(`${name}=`)) {
        return arg.slice(name.length + 1);
      }
      if (arg === name) {
        const next = argv[i + 1];
        if (next === undefined || next.startsWith('--')) {
          throw new Error(`${name} requires a value`);
        }
        i += 1;
        return next;
      }
      return null;
    };
    const root = valueOf('--root');
    if (root !== null) {
      if (root.length === 0) throw new Error('--root requires a non-empty path');
      roots.push(root);
      continue;
    }
    const sessionFile = valueOf('--sessions');
    if (sessionFile !== null) {
      if (sessionFile.length === 0) throw new Error('--sessions requires a non-empty path');
      sessions.push(sessionFile);
      continue;
    }
    const ledgerFile = valueOf('--ledger');
    if (ledgerFile !== null) {
      if (ledgerFile.length === 0) throw new Error('--ledger requires a non-empty path');
      ledgers.push(ledgerFile);
      continue;
    }
    const asOfValue = valueOf('--as-of');
    if (asOfValue !== null) {
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(asOfValue)) {
        throw new Error('--as-of must be an ISO-8601 UTC timestamp ending in Z');
      }
      asOf = asOfValue;
      continue;
    }
    throw new Error(`unknown option: ${arg}`);
  }
  if (help) return { help, json, roots, sessions, ledgers, asOf };
  if (roots.length === 0) throw new Error('at least one --root=<dir> is required');
  return { help, json, roots, sessions, ledgers, asOf };
}

const argv = process.argv.slice(2);
const jsonMode = isJsonMode(argv);
let parsed;
try {
  parsed = parseCli(argv);
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  process.exit(emitUsageError(message, USAGE, jsonMode));
}

if (parsed.help) {
  process.stdout.write(`${USAGE}\n`);
  process.exit(0);
}

try {
  const report = scanArchiveInventory({
    roots: parsed.roots,
    ...(parsed.sessions.length > 0 ? { sessionsFiles: parsed.sessions } : {}),
    ...(parsed.ledgers.length > 0 ? { ledgerFiles: parsed.ledgers } : {}),
    ...(parsed.asOf !== undefined ? { asOf: parsed.asOf } : {}),
  });
  if (parsed.json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(renderArchiveInventoryHuman(report));
  }
  process.exit(report.readOnlyCheck.unchanged ? 0 : 1);
} catch (error) {
  if (error instanceof ArchiveInventoryInputError) {
    if (parsed.json) {
      process.stdout.write(
        `${JSON.stringify({
          schemaVersion: 1,
          ok: false,
          error: { code: error.code, message: error.message },
        })}\n`,
      );
    } else {
      process.stderr.write(`Error [${error.code}]: ${error.message}\n`);
    }
    process.exit(2);
  }
  const message = error instanceof Error ? error.message : 'unexpected error';
  if (parsed.json) {
    process.stdout.write(
      `${JSON.stringify({
        schemaVersion: 1,
        ok: false,
        error: { code: 'internal', message },
      })}\n`,
    );
  } else {
    process.stderr.write(`Error [internal]: ${message}\n`);
  }
  process.exit(1);
}
