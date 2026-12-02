/**
 * `doc` command layer: `doc init` lays out the doc scaffold idempotently;
 * `doc check` validates managed documents against `docs/.doc-system.json`.
 *
 * The CLI maps exit codes:
 * - 0: check found no errors / init succeeded;
 * - 1: check found errors (metadata, enums, replacement targets, broken links,
 *   escaped/missing/non-.md managed entries);
 * - 2: usage, project directory/config read, invalid config, unreadable managed file.
 *
 * v1 checks metadata and local links only; it does not check required doc_type
 * sections, the three generated sections, or the legacy LESSON exception. The kit
 * `check-doc-system.py` remains the full rule set.
 */

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import {
  DOC_SYSTEM_FILE,
  findLocalLinks,
  parseDocFrontMatter,
  parseDocSystemConfig,
  splitReplacedBy,
  validateDocMetadata,
} from '../core/doc-system.ts';

export type DocErrorCode = 'input' | 'config';

export class DocInputError extends Error {
  readonly hint: string;
  readonly path: string | undefined;
  readonly code: DocErrorCode;

  constructor(
    message: string,
    hint: string,
    options: { path?: string; code?: DocErrorCode } = {},
  ) {
    super(message);
    this.name = 'DocInputError';
    this.hint = hint;
    this.code = options.code ?? 'input';
    this.path = options.path;
  }
}

export interface DocCommandOptions {
  /** `--dir`: project root (docs lives under it). Defaults to the current directory. */
  dir?: string;
  /** Root for resolving relative paths; the CLI passes the current directory. */
  cwd: string;
}

export interface DocIssue {
  /** POSIX path relative to the project root (deterministic and readable). */
  path: string;
  message: string;
}

export interface DocCheckReport {
  ok: boolean;
  docsDir: string;
  checked: number;
  errors: DocIssue[];
}

export interface DocInitResult {
  ok: true;
  docsDir: string;
  /** POSIX path relative to the project root; directories end with a slash. */
  created: string[];
  skipped: string[];
}

function resolveProjectDir(cwd: string, dir: string | undefined): string {
  const raw = dir ?? '.';
  const absolute = isAbsolute(raw) ? raw : resolve(cwd, raw);
  let stats;
  try {
    stats = statSync(absolute);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new DocInputError(
        'Project directory does not exist.',
        '--dir must point to an existing project directory; relative paths resolve from the current directory.',
        { path: absolute },
      );
    }
    throw new DocInputError('Cannot read the project directory.', 'Check directory permissions, then retry.', { path: absolute });
  }
  if (!stats.isDirectory()) {
    throw new DocInputError('Project path is not a directory.', '--dir must point to a project directory, not a file.', {
      path: absolute,
    });
  }
  return absolute;
}

/** POSIX path relative to the project root; keeps `../` when outside it, for determinism. */
function displayPath(projectDir: string, absolutePath: string): string {
  const rel = relative(projectDir, absolutePath);
  if (rel === '') return '.';
  return rel.split(sep).join('/');
}

function docsDirOf(projectDir: string): string {
  return join(projectDir, 'docs');
}

function ensureDirectory(path: string): boolean {
  if (existsSync(path)) {
    if (!statSync(path).isDirectory()) {
      throw new DocInputError('Target path already exists and is not a directory.', 'Move the file with the same name aside, then retry.', {
        path,
      });
    }
    return false;
  }
  mkdirSync(path, { recursive: true });
  return true;
}

function readTextFile(path: string, label: string): string {
  try {
    return readFileSync(path, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new DocInputError(
      `Cannot read ${label}${code === undefined ? '' : ` (${code})`}.`,
      'Check that the file exists and is readable, then retry.',
      { path },
    );
  }
}

function isInside(root: string, target: string): boolean {
  return target === root || target.startsWith(`${root}${sep}`);
}

/** Same rule as the kit checker: http(s) is allowed; everything else resolves from the document directory. */
function replacementTargetExists(filePath: string, target: string): boolean {
  const local = target.split('#')[0]?.split('?')[0] ?? '';
  if (local === '') return true;
  let decoded = local;
  try {
    decoded = decodeURIComponent(local);
  } catch {
    decoded = local;
  }
  return existsSync(resolve(dirname(filePath), decoded));
}

/** Local Markdown link: resolves from the document directory; fragment/query are not part of the path. */
function linkExists(filePath: string, target: string): boolean {
  return existsSync(resolve(dirname(filePath), target));
}

export function docCheck(options: DocCommandOptions): DocCheckReport {
  const projectDir = resolveProjectDir(options.cwd, options.dir);
  const docsDir = docsDirOf(projectDir);
  const configPath = join(docsDir, DOC_SYSTEM_FILE);

  if (existsSync(docsDir) && !statSync(docsDir).isDirectory()) {
    throw new DocInputError(
      'docs path is not a directory.',
      'Restore docs as a directory, or choose another project directory.',
      { path: docsDir, code: 'config' },
    );
  }

  let configText: string;
  try {
    configText = readFileSync(configPath, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new DocInputError(
        `${DOC_SYSTEM_FILE} does not exist.`,
        'Run flow doc init to create docs/.doc-system.json (or write the file by hand).',
        { path: configPath, code: 'config' },
      );
    }
    throw new DocInputError('Cannot read the doc-system config.', 'Check file permissions, then retry.', {
      path: configPath,
      code: 'config',
    });
  }

  const parsedConfig = parseDocSystemConfig(configText);
  if (!parsedConfig.ok) {
    throw new DocInputError(
      `Invalid doc-system config: ${parsedConfig.message}`,
      'Fix format_version/project/managed_docs per the docs/.doc-system.json contract, then retry; or run flow doc init to regenerate it.',
      { path: configPath, code: 'config' },
    );
  }
  const config = parsedConfig.config;

  const errors: DocIssue[] = [];
  let checked = 0;

  for (const entry of config.managedDocs) {
    const absolute = resolve(docsDir, entry);
    const display = displayPath(projectDir, absolute);

    if (isAbsolute(entry) || !isInside(docsDir, absolute)) {
      errors.push({
        path: display,
        message: `managed path escapes docs (must be a relative path inside docs): '${entry}'`,
      });
      continue;
    }

    let stats;
    try {
      stats = statSync(absolute);
    } catch {
      errors.push({ path: display, message: `managed file does not exist: '${entry}'` });
      continue;
    }
    if (!stats.isFile()) {
      errors.push({ path: display, message: `managed path is not a file: '${entry}'` });
      continue;
    }
    if (!entry.toLowerCase().endsWith('.md')) {
      errors.push({ path: display, message: `managed file must be .md: '${entry}'` });
      continue;
    }

    const text = readTextFile(absolute, 'managed document');
    checked += 1;

    const parsed = parseDocFrontMatter(text);
    if (!parsed.ok) {
      errors.push({ path: display, message: parsed.message });
      continue;
    }
    const { fields, body } = parsed.frontMatter;

    for (const message of validateDocMetadata(fields)) {
      errors.push({ path: display, message });
    }

    if (fields.status === 'deprecated') {
      const replacedBy = (fields.replaced_by ?? '').trim();
      if (replacedBy !== '') {
        for (const target of splitReplacedBy(replacedBy)) {
          if (target.startsWith('http://') || target.startsWith('https://')) continue;
          if (!replacementTargetExists(absolute, target)) {
            errors.push({ path: display, message: `replaced_by target does not exist: '${target}'` });
          }
        }
      }
    }

    for (const link of findLocalLinks(body)) {
      if (link.path === '') {
        errors.push({ path: display, message: 'link target is empty' });
        continue;
      }
      if (!linkExists(absolute, link.path)) {
        errors.push({ path: display, message: `local link is unreachable: '${link.target}'` });
      }
    }
  }

  return { ok: errors.length === 0, docsDir, checked, errors };
}

function todayLocal(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function indexFrontMatter(title: string, sourceOfTruth: string): string {
  return [
    '---',
    `title: ${title}`,
    'doc_type: index',
    'maintenance_mode: manual',
    'status: active',
    'owner: TODO',
    'audience: new contributors + agents',
    `source_of_truth: ${sourceOfTruth}`,
    `last_verified: ${todayLocal()}`,
    'verified_against: not-version-bound',
    '---',
    '',
    '',
  ].join('\n');
}

function readmeTemplate(project: string): string {
  return `${indexFrontMatter(`${project} documentation entry`, 'this file (documentation entry); authoritative content is in the linked documents')}# ${project} documentation entry

> Generated by \`flow doc init\`. After filling in the content, set \`last_verified\` to the actual verification date.

## Scope

This file is the project's single documentation entry: what to read first, where the current state lives, and what is authoritative.

## Quick navigation

- Summaries: [summaries/README.md](summaries/README.md)
- Design docs: to be added (put them in \`docs/design/\`)

## Current state

To be added.

## Authoritative sources

- Runbook: \`docs/RUNBOOK.md\` (to be created)
- Tech debt: \`docs/TECH-DEBT.md\` (to be created)

## Documentation check

\`\`\`bash
node src/cli.ts doc check --dir=.
\`\`\`

\`docs/.doc-system.json\` is the only managed-docs list; v1 checks metadata and local links only, not sections.
`;
}

function summariesReadmeTemplate(project: string): string {
  return `${indexFrontMatter(`${project} summaries`, 'summaries are navigation only; facts come from the corresponding source documents.')}# ${project} summaries

> Generated by \`flow doc init\`; there are no summary documents yet.

## Scope

Short summaries for human readers: one page per topic, conclusion first, details linked to authoritative documents.

## Quick navigation

- Project entry: [../README.md](../README.md)

## Current state

No summaries yet. Add them when a real reader needs them; do not generate empty summaries.

## Authoritative sources

Summaries are navigation only; facts come from the corresponding source documents.

## Documentation check

\`\`\`bash
node src/cli.ts doc check --dir=.
\`\`\`
`;
}

function configTemplate(project: string): string {
  const config = {
    format_version: 1,
    project,
    allow_empty_managed_docs: false,
    managed_docs: ['README.md', 'summaries/README.md'],
    description:
      'Generated by `flow doc init`; managed_docs lists documents relative to the docs directory; add them as the project grows. An empty list is rejected unless allow_empty_managed_docs=true.',
  };
  return `${JSON.stringify(config, null, 2)}\n`;
}

function writeNewFile(path: string, content: string, created: string[], skipped: string[], label: string): void {
  const display = label;
  if (existsSync(path)) {
    if (!statSync(path).isFile()) {
      throw new DocInputError('Target path already exists and is not a file.', 'Move the directory with the same name aside, then retry.', { path });
    }
    skipped.push(display);
    return;
  }
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, 'utf8');
  created.push(display);
}

export function docInit(options: DocCommandOptions): DocInitResult {
  const projectDir = resolveProjectDir(options.cwd, options.dir);
  const docsDir = docsDirOf(projectDir);
  const project = basename(projectDir) === '' ? 'this project' : basename(projectDir);

  const created: string[] = [];
  const skipped: string[] = [];

  ensureDirectory(docsDir);

  const readmePath = join(docsDir, 'README.md');
  writeNewFile(
    readmePath,
    readmeTemplate(project),
    created,
    skipped,
    displayPath(projectDir, readmePath),
  );

  const summariesReadmePath = join(docsDir, 'summaries', 'README.md');
  writeNewFile(
    summariesReadmePath,
    summariesReadmeTemplate(project),
    created,
    skipped,
    displayPath(projectDir, summariesReadmePath),
  );

  const designDir = join(docsDir, 'design');
  if (ensureDirectory(designDir)) {
    created.push(`${displayPath(projectDir, designDir)}/`);
  } else {
    skipped.push(`${displayPath(projectDir, designDir)}/`);
  }

  const configPath = join(docsDir, DOC_SYSTEM_FILE);
  writeNewFile(
    configPath,
    configTemplate(project),
    created,
    skipped,
    displayPath(projectDir, configPath),
  );

  return { ok: true, docsDir, created, skipped };
}
