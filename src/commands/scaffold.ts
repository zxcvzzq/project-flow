import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { readKitVersion } from '../kit.ts';

export interface ScaffoldOptions {
  target: string;
  name?: string;
  /** Kit directory (already resolved to an absolute path by the CLI). */
  kitDir: string;
  force?: boolean;
}

export interface ScaffoldResult {
  root: string;
  kitVersion: string;
  /** Files created in this run (including a newly created `.gitignore`). */
  created: string[];
  /** Files appended to in this run (currently only the managed block in `.gitignore`). */
  appended: string[];
  /** Files that already existed and were not changed; only files `--force` may overwrite land here, and `.gitignore` is not one. */
  skipped: string[];
}

const DIRS = ['docs/engineering/tasks', 'docs/engineering/evidence', 'docs/engineering/ledger'];

/**
 * managed `.gitignore` block: only project-flow's own gate local artifacts.
 * Project-specific paths such as `.scratch/` or `dist/` stay outside the block.
 */
const MANAGED_IGNORE_ENTRIES = [
  'docs/engineering/evidence/gate-latest.json',
  'docs/engineering/evidence/runs.jsonl',
] as const;

const MANAGED_IGNORE_MARKER =
  '# project-flow: gate local artifacts (managed block; do not edit inside; put project-specific ignores outside)';

function managedIgnoreBlock(entries: readonly string[], eol: string, withMarker: boolean): string {
  const lines = withMarker ? [MANAGED_IGNORE_MARKER, ...entries] : [...entries];
  return `${lines.join(eol)}${eol}`;
}

function detectEol(content: string): string {
  return content.includes('\r\n') ? '\r\n' : '\n';
}

/**
 * Append missing ignore entries after the original text: existing content is kept byte for byte
 * and not reordered, and existing entries are not duplicated. Only missing lines are added; an
 * existing marker comment is not repeated.
 */
function appendManagedIgnore(
  content: string,
  missing: readonly string[],
  withMarker: boolean,
): string {
  const eol = detectEol(content);
  let separator = '';
  if (content !== '') {
    if (!content.endsWith('\n')) separator = `${eol}${eol}`;
    else if (!content.endsWith(`${eol}${eol}`)) separator = eol;
  }
  return `${content}${separator}${managedIgnoreBlock(missing, eol, withMarker)}`;
}

/**
 * `.gitignore` is append-only: a new file gets the managed block; an existing file only gains
 * missing entries; when both are present, nothing changes. `--force` does not apply: project
 * rules must not be overwritten.
 */
function ensureGitignore(root: string, created: string[], appended: string[]): void {
  const path = join(root, '.gitignore');
  if (!existsSync(path)) {
    writeFileSync(path, managedIgnoreBlock(MANAGED_IGNORE_ENTRIES, '\n', true), 'utf8');
    created.push('.gitignore');
    return;
  }

  const content = readFileSync(path, 'utf8');
  const lines = content.split(/\r?\n/).map((line) => line.trim());
  const present = new Set(lines);
  const missing = MANAGED_IGNORE_ENTRIES.filter((entry) => !present.has(entry));
  if (missing.length === 0) return;

  // Skip the marker when it is already there; add only entries, keeping the block small.
  const withMarker = !lines.includes(MANAGED_IGNORE_MARKER);
  writeFileSync(path, appendManagedIgnore(content, missing, withMarker), 'utf8');
  appended.push('.gitignore');
}

function readme(name: string, kitVersion: string, kitPath: string): string {
  return `# ${name}

> This project's **rules are not written here**: see kit \`${kitVersion}\` (\`${kitPath}\`).
> Task orders, delivery records, review must-haves and red lines live in the kit; this project holds facts and evidence only.

## Directories

- \`docs/engineering/tasks/\`: task orders and delivery records (copy the kit template, then fill it in)
- \`docs/engineering/evidence/\`: evidence (command output, screenshots, logs; date in the filename)
- \`docs/engineering/ledger/\`: defect and risk ledger
- \`.flow.json\`: flow config (kit path and version)

## Next steps

- [ ] Write the first requirement: an id plus observable acceptance criteria
- [ ] Copy the kit's "task order" template and fill in the **5-line builder self-check** first
- [ ] Wire this project into the gate (kit \`03-脚本\`); red means no commit
- [ ] Before the first commit, complete the repository / requirements / engineering-quality sections per the "project baseline checklist"
`;
}

function engineeringReadme(kitVersion: string, kitPath: string): string {
  return `# Engineering docs

All rules and templates live in kit \`${kitVersion}\`: \`${kitPath}\`. This directory holds **this project's facts** only.

| What | Where |
|---|---|
| Task orders / delivery records / review checklist | kit \`01-模板\` |
| Project baseline / metrics templates | kit \`02-工程模板\` |
| Red lines and gate | kit \`00-核心规范\` |
| Audit baseline (the ruler) | kit \`07-基准\` |

Convention: evidence goes in \`evidence/\` with the date in the filename; conclusions and verdicts go in the task order or delivery record, not in evidence.

## Before dispatch / close-out

- **Commit the baseline first**: commit \`.flow.json\`, \`docs/engineering/\`, the task package and the task book as one setup commit; \`check-return\` uses it as \`--base\`. Do not use \`--base=HEAD\` before that setup commit, or orchestration artifacts are counted as implementation changes.
- **Write the review package to an ignored directory or outside the repository**: committing it invalidates \`as_of\`; if it is inside the repository, do not commit it.
- **Do not delete gate artifacts just to get a clean worktree**: \`gate-latest.json\` and \`runs.jsonl\` are already excluded by the \`.gitignore\` managed block.
`;
}

/**
 * Lay out a project skeleton. **Does not copy kit content**: only the path and version are
 * recorded (single source of truth). Existing files are skipped by default and not overwritten
 * (use --force). `.gitignore` is the exception: always append-only.
 */
export function scaffold(options: ScaffoldOptions): ScaffoldResult {
  const root = resolve(options.target);
  const kitDir = resolve(options.kitDir);
  const kitVersion = readKitVersion(kitDir);
  if (!kitVersion) {
    throw new Error(`Cannot read the kit version: ${kitDir}/版本说明.md`);
  }

  for (const dir of DIRS) mkdirSync(join(root, dir), { recursive: true });

  const name = options.name?.trim() || basename(root);
  const created: string[] = [];
  const appended: string[] = [];
  const skipped: string[] = [];

  const write = (relative: string, content: string): void => {
    const path = join(root, relative);
    if (existsSync(path) && !options.force) {
      skipped.push(relative);
      return;
    }
    writeFileSync(path, content, 'utf8');
    created.push(relative);
  };

  write('README.md', readme(name, kitVersion, kitDir));
  write('docs/engineering/README.md', engineeringReadme(kitVersion, kitDir));
  write(
    '.flow.json',
    `${JSON.stringify(
      {
        project: name,
        kit: { path: kitDir, version: kitVersion },
        generator: 'project-flow 0.0.1',
        createdAt: new Date().toISOString(),
      },
      null,
      2,
    )}\n`,
  );
  ensureGitignore(root, created, appended);

  return { root, kitVersion, created, appended, skipped };
}
