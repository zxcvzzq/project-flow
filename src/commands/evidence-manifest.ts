/**
 * 'flow evidence manifest create|verify' command layer: a thin product CLI over
 * the pure evidence-manifest core in src/core/evidence-manifest.ts.
 *
 * Offline only: no models, no network, no new dependencies. Only create writes,
 * and only its --out path via writeFileAtomic. verify is strictly read-only.
 * Exit codes: 0 ok/help; 1 verify findings; 2 usage, IO, invalid manifest
 * schema, invalid exclude, output conflict, or disallowed entry on create.
 * No stack trace is ever printed; --json keeps stderr empty and prints one JSON
 * line on stdout.
 */

import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { writeFileAtomic } from '../core/atomic.ts';
import {
  EvidenceManifestError,
  createEvidenceManifest as createEvidenceManifestWithIo,
  verifyEvidenceManifest as verifyEvidenceManifestWithIo,
  type CreateEvidenceManifestResult,
  type EvidenceManifestIo,
  type VerifyEvidenceManifestResult,
} from '../core/evidence-manifest.ts';

export const EVIDENCE_MANIFEST_USAGE = [
  'Usage: flow evidence manifest create --root=<dir> --out=<manifest.json> [--exclude=<pattern>]... [--force] [--json]',
  '       flow evidence manifest verify --root=<dir> --manifest=<manifest.json> [--json]',
  '       flow evidence manifest --help',
  '',
  'Deterministic evidence-directory manifest: recursive regular-file scan using lstatSync only',
  '(symbolic links are never followed), relative POSIX paths sorted by Unicode codepoint, real',
  'byte size plus raw-byte sha256 per file, and entriesSha256 over the canonical entries array.',
  'No wall-clock time and no host absolute path is written into the manifest.',
  '',
  'create   Scan --root and write the manifest atomically (writeFileAtomic). Without --force an',
  '         existing --out is refused (exit 2) and left byte-for-byte untouched. When --out is',
  '         inside --root that single manifest path is selfExcluded; outside --root it is null.',
  '         Only explicit --exclude patterns and the manifest self path are excluded: hidden',
  '         dot files are never skipped implicitly.',
  'verify   Read-only. Validates manifest JSON/schema and recomputes entriesSha256, then rescans',
  '         --root with the manifest excludes plus the --manifest self path. Reports ALL findings:',
  '         MANIFEST_DIGEST_MISMATCH, MISSING_FILE, EXTRA_FILE, SIZE_MISMATCH, SHA256_MISMATCH,',
  '         SYMLINK_NOT_ALLOWED, NON_REGULAR_FILE. Writes nothing.',
  '',
  '--exclude=<pattern> may be repeated. Supported forms reuse src/core/glob.ts: an exact path,',
  '<dir>/** (the whole subtree), <dir>/* (direct children only) and a trailing * in the last',
  'segment. Middle wildcards, ?, absolute paths and .. are rejected (exit 2) before any write.',
  'Patterns are matched against each scanned leaf path; directories are always traversed',
  '(use <dir>/** to cover a whole subtree). Excludes are stored normalized, deduplicated, sorted.',
  '',
  'Exit codes: 0 ok/help; 1 verify findings; 2 usage, IO, invalid manifest schema, invalid',
  'exclude, existing --out without --force, or SYMLINK_NOT_ALLOWED / NON_REGULAR_FILE on create.',
  '--json prints a single JSON line on stdout with empty stderr; exit-2 errors are',
  '{schemaVersion:1,ok:false,command:"evidence-manifest",error:{code,message}} without a stack.',
].join('\n');

class UsageError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'UsageError';
    this.code = code;
  }
}

const OPTION_SPEC = {
  root: { type: 'string' },
  out: { type: 'string' },
  manifest: { type: 'string' },
  exclude: { type: 'string', multiple: true },
  force: { type: 'boolean' },
  json: { type: 'boolean' },
} as const;

export interface EvidenceManifestCreateCliOptions {
  root: string;
  out: string;
  excludes?: readonly string[];
  force?: boolean;
  cwd?: string;
}

export interface EvidenceManifestVerifyCliOptions {
  root: string;
  manifest: string;
  cwd?: string;
}

function nodeIo(): EvidenceManifestIo {
  return {
    lstat: (path) => lstatSync(path),
    readdir: (path) => readdirSync(path),
    readFile: (path) => readFileSync(path),
    writeFileAtomic: (path, content, options) => writeFileAtomic(path, content, options ?? {}),
  };
}

/** Path-based create: resolves relative paths against cwd and supplies the real Node IO adapter. */
export function createEvidenceManifest(options: EvidenceManifestCreateCliOptions): CreateEvidenceManifestResult {
  const cwd = options.cwd ?? process.cwd();
  return createEvidenceManifestWithIo({
    root: resolve(cwd, options.root),
    out: resolve(cwd, options.out),
    excludes: options.excludes ?? [],
    force: options.force === true,
    io: nodeIo(),
  });
}

/** Path-based verify: strictly read-only (uses no write operation). */
export function verifyEvidenceManifest(options: EvidenceManifestVerifyCliOptions): VerifyEvidenceManifestResult {
  const cwd = options.cwd ?? process.cwd();
  return verifyEvidenceManifestWithIo({
    root: resolve(cwd, options.root),
    manifest: resolve(cwd, options.manifest),
    io: nodeIo(),
  });
}

type ParsedCommand =
  | { action: 'create'; root: string; out: string; excludes: string[]; force: boolean; json: boolean }
  | { action: 'verify'; root: string; manifest: string; json: boolean };

function nonEmptyValue(values: Record<string, unknown>, name: string): string {
  const value = values[name];
  if (value === undefined) throw new UsageError('MISSING_ARGUMENT', 'missing required --' + name + '=<value>');
  if (typeof value !== 'string') throw new UsageError('INVALID_ARGUMENT', '--' + name + ' requires a value');
  if (value.trim() === '') throw new UsageError('EMPTY_ARGUMENT', '--' + name + ' must not be empty');
  return value;
}

function parseCli(argv: string[]): ParsedCommand {
  const action = argv[0];
  if (action === undefined || action.startsWith('-')) {
    throw new UsageError('MISSING_SUBCOMMAND', 'missing evidence manifest subcommand (create / verify)');
  }
  if (action !== 'create' && action !== 'verify') {
    throw new UsageError('UNKNOWN_SUBCOMMAND', 'unknown evidence manifest subcommand: ' + action);
  }
  const rest = argv.slice(1);
  let parsed;
  try {
    parsed = parseArgs({ args: rest, options: OPTION_SPEC, strict: true, allowPositionals: false, tokens: true });
  } catch (error) {
    throw new UsageError('INVALID_ARGUMENT', error instanceof Error ? error.message : String(error));
  }
  const counts = new Map<string, number>();
  for (const token of parsed.tokens) {
    if (token.kind !== 'option') continue;
    counts.set(token.name, (counts.get(token.name) ?? 0) + 1);
  }
  for (const [name, count] of counts) {
    if (name === 'exclude' && action === 'create') continue;
    if (count > 1) {
      throw new UsageError('DUPLICATE_ARGUMENT', 'option --' + name + ' was provided more than once');
    }
  }
  const values = parsed.values as Record<string, unknown>;
  if (action === 'create') {
    if (values.manifest !== undefined) {
      throw new UsageError('UNKNOWN_ARGUMENT', 'unknown option for create: --manifest');
    }
    if (values.root === undefined && values.out === undefined) {
      throw new UsageError('MISSING_ARGUMENT', 'missing required --root=<dir> and --out=<manifest.json>');
    }
    if (values.out === undefined) throw new UsageError('MISSING_ARGUMENT', 'missing required --out=<manifest.json>');
    if (values.root === undefined) throw new UsageError('MISSING_ARGUMENT', 'missing required --root=<dir>');
    const root = nonEmptyValue(values, 'root');
    const out = nonEmptyValue(values, 'out');
    const rawExclude = values.exclude;
    const excludes: string[] = [];
    if (rawExclude !== undefined) {
      if (!Array.isArray(rawExclude)) throw new UsageError('INVALID_ARGUMENT', '--exclude requires a value');
      for (const item of rawExclude) {
        if (typeof item !== 'string') throw new UsageError('INVALID_ARGUMENT', '--exclude requires a value');
        if (item.trim() === '') throw new UsageError('EMPTY_ARGUMENT', '--exclude must not be empty');
        excludes.push(item);
      }
    }
    return { action: 'create', root, out, excludes, force: values.force === true, json: values.json === true };
  }
  if (values.out !== undefined || values.exclude !== undefined || values.force !== undefined) {
    const extra = values.out !== undefined ? '--out' : values.exclude !== undefined ? '--exclude' : '--force';
    throw new UsageError('UNKNOWN_ARGUMENT', 'unknown option for verify: ' + extra);
  }
  if (values.root === undefined && values.manifest === undefined) {
    throw new UsageError('MISSING_ARGUMENT', 'missing required --root=<dir> and --manifest=<manifest.json>');
  }
  if (values.manifest === undefined) {
    throw new UsageError('MISSING_ARGUMENT', 'missing required --manifest=<manifest.json>');
  }
  if (values.root === undefined) throw new UsageError('MISSING_ARGUMENT', 'missing required --root=<dir>');
  return {
    action: 'verify',
    root: nonEmptyValue(values, 'root'),
    manifest: nonEmptyValue(values, 'manifest'),
    json: values.json === true,
  };
}

function writeJson(value: Record<string, unknown>): void {
  process.stdout.write(JSON.stringify(value) + '\n');
}

function wantsHelp(argv: string[]): boolean {
  if (argv.includes('--help') || argv.includes('-h')) return true;
  if (argv[0] === 'help') return true;
  return (argv[0] === 'create' || argv[0] === 'verify') && argv[1] === 'help';
}

export function runEvidenceManifest(argv: string[]): number {
  if (wantsHelp(argv)) {
    process.stdout.write(EVIDENCE_MANIFEST_USAGE + '\n');
    return 0;
  }
  let action: 'create' | 'verify' | undefined;
  let json = argv.includes('--json');
  try {
    const parsed = parseCli(argv);
    action = parsed.action;
    json = parsed.json;
    if (parsed.action === 'create') {
      const result = createEvidenceManifest({
        root: parsed.root,
        out: parsed.out,
        excludes: parsed.excludes,
        force: parsed.force,
      });
      if (json) {
        writeJson({
          schemaVersion: 1,
          ok: true,
          command: 'evidence-manifest',
          action: 'create',
          out: result.out,
          fileCount: result.manifest.fileCount,
          totalBytes: result.manifest.totalBytes,
          entriesSha256: result.manifest.entriesSha256,
          excludes: result.manifest.excludes,
          selfExcluded: result.selfExcluded,
        });
      } else {
        process.stdout.write(
          'evidence manifest created: out=' + parsed.out +
            ' files=' + result.manifest.fileCount +
            ' bytes=' + result.manifest.totalBytes +
            ' entriesSha256=' + result.manifest.entriesSha256 +
            ' selfExcluded=' + (result.selfExcluded === null ? 'null' : result.selfExcluded) + '\n',
        );
      }
      return 0;
    }
    const verified = verifyEvidenceManifest({ root: parsed.root, manifest: parsed.manifest });
    if (json) {
      writeJson({
        schemaVersion: 1,
        ok: verified.ok,
        command: 'evidence-manifest',
        action: 'verify',
        fileCount: verified.manifest.fileCount,
        totalBytes: verified.manifest.totalBytes,
        entriesSha256: verified.manifest.entriesSha256,
        selfExcluded: verified.selfExcluded,
        findings: verified.findings,
      });
    } else if (verified.ok) {
      process.stdout.write(
        'evidence manifest verified: files=' + verified.manifest.fileCount +
          ' bytes=' + verified.manifest.totalBytes +
          ' entriesSha256=' + verified.manifest.entriesSha256 +
          ' findings=0\n',
      );
    } else {
      for (const finding of verified.findings) {
        process.stdout.write(
          finding.code + ' ' + (finding.path === null ? '-' : finding.path) + ': ' + finding.message + '\n',
        );
      }
      process.stdout.write('evidence manifest verification failed: findings=' + verified.findings.length + '\n');
    }
    return verified.ok ? 0 : 1;
  } catch (error) {
    const code =
      error instanceof EvidenceManifestError
        ? error.code
        : error instanceof UsageError
          ? error.code
          : 'INTERNAL_ERROR';
    const message = error instanceof Error ? error.message : String(error);
    if (json) {
      const envelope: Record<string, unknown> = {
        schemaVersion: 1,
        ok: false,
        command: 'evidence-manifest',
      };
      if (action !== undefined) envelope.action = action;
      const errorValue: Record<string, unknown> = { code, message };
      if (error instanceof EvidenceManifestError && error.violations !== undefined) {
        errorValue.violations = error.violations;
      }
      envelope.error = errorValue;
      writeJson(envelope);
    } else {
      process.stderr.write('evidence-manifest: ' + code + ': ' + message + '\n');
    }
    return 2;
  }
}
