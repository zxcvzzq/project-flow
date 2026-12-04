import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { isAbsolute, relative } from 'node:path';
import { findUnsupportedPathDeclarations, matchesAny } from './glob.ts';
import { parseReceipt } from './receipt.ts';

export type DeliveryFailure =
  | 'missing_receipt'
  | 'invalid_receipt'
  | 'missing_commit'
  | 'invalid_commit'
  | 'verification_failed'
  | 'infrastructure_failed';

export interface DeliveryCheck {
  ok: boolean;
  failure?: DeliveryFailure;
  message: string;
}

export function resolveGitSha(repo: string, ref: string): string | undefined {
  try {
    return execFileSync('git', ['rev-parse', '--verify', `${ref}^{commit}`], {
      cwd: repo,
      encoding: 'utf8',
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    }).trim();
  } catch {
    return undefined;
  }
}

function gitText(repo: string, args: string[]): string | undefined {
  try {
    return execFileSync('git', args, {
      cwd: repo,
      encoding: 'utf8',
      maxBuffer: 10 * 1024 * 1024,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    }).trim();
  } catch {
    return undefined;
  }
}

function gitBytes(repo: string, args: string[]): Buffer | undefined {
  try {
    return execFileSync('git', args, {
      cwd: repo,
      maxBuffer: 10 * 1024 * 1024,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    });
  } catch {
    return undefined;
  }
}

export function validateAttemptReceipt(args: {
  repo: string;
  receiptAbsolute: string;
  taskId: string;
  beforeText?: string;
  text: string;
  afterLaunchText: string;
  newContract: boolean;
}): DeliveryCheck {
  if (args.afterLaunchText === '' || args.afterLaunchText.trim() === '') {
    return { ok: false, failure: 'missing_receipt', message: 'Receipt is missing or empty.' };
  }
  if (args.beforeText !== undefined && args.afterLaunchText === args.beforeText) {
    return { ok: false, failure: 'invalid_receipt', message: 'Receipt was unchanged by this attempt.' };
  }
  if (args.beforeText === undefined && args.text === args.afterLaunchText && args.afterLaunchText.trim() !== '') {
    // Valid only if the launch replaced or produced the agreed file; stdout/file callers add ownership checks.
  }
  try {
    if (!args.newContract) {
      const repoReal = realpathSync(args.repo);
      const receiptReal = realpathSync(args.receiptAbsolute);
      const fromRepo = relative(repoReal, receiptReal);
      if (fromRepo === '' || fromRepo === '..' || fromRepo.startsWith('../') || isAbsolute(fromRepo)) {
        return { ok: false, failure: 'invalid_receipt', message: 'Receipt symlink escapes the repository.' };
      }
      return { ok: true, message: 'Valid legacy receipt.' };
    }
    const receipt = parseReceipt(args.afterLaunchText);
    if (args.newContract) {
      const required = ['title', 'doc_type', 'status', 'owner', 'last_verified', 'verified_against'];
      for (const field of required) {
        if (typeof receipt.frontMatter[field] !== 'string' || receipt.frontMatter[field].trim() === '') {
          return { ok: false, failure: 'invalid_receipt', message: `Receipt is missing required field ${field}.` };
        }
      }
    }
    if (receipt.frontMatter.doc_type !== 'delivery_receipt') {
      return { ok: false, failure: 'invalid_receipt', message: 'Receipt doc_type must be delivery_receipt.' };
    }
    if (receipt.body.trim() === '') {
      return { ok: false, failure: 'invalid_receipt', message: 'Receipt body is empty.' };
    }
    if (args.newContract) {
      const belongs = `${receipt.frontMatter.title ?? ''}\n${receipt.body}`.includes(args.taskId);
      if (!belongs) {
        return { ok: false, failure: 'invalid_receipt', message: `Receipt does not belong to task ${args.taskId}.` };
      }
    }
  } catch {
    return { ok: false, failure: 'invalid_receipt', message: 'Receipt front matter is missing or malformed.' };
  }
  let repoReal: string;
  try {
    repoReal = realpathSync(args.repo);
  } catch {
    return { ok: false, failure: 'invalid_receipt', message: 'Repository is not accessible.' };
  }
  try {
    const receiptReal = realpathSync(args.receiptAbsolute);
    const fromRepo = relative(repoReal, receiptReal);
    if (fromRepo === '' || fromRepo === '..' || fromRepo.startsWith('../') || isAbsolute(fromRepo)) {
      return { ok: false, failure: 'invalid_receipt', message: 'Receipt symlink escapes the repository.' };
    }
  } catch {
    return { ok: false, failure: 'missing_receipt', message: 'Receipt path is missing.' };
  }
  return { ok: true, message: 'Valid attempt-owned receipt.' };
}

export function verifyDeliveryCommit(args: {
  repo: string;
  baseSha: string;
  receiptPath: string;
  receiptAbsolute: string;
  receiptText: string;
  allowedPaths: readonly string[];
  forbiddenPaths: readonly string[];
}): DeliveryCheck {
  // Preflight before running any git command: the single matcher in `src/core/glob.ts` is the
  // source of truth for declaration forms. A middle wildcard (e.g. `tool*.ts` or
  // `sql/*_validation_trials.sql`) must fail with the offending declaration named, not be
  // silently treated as an exact path (which used to produce a confusing "extra path" result).
  const unsupported = [
    ...findUnsupportedPathDeclarations(args.allowedPaths).map((declaration) => ({ where: 'allowed_paths', declaration })),
    ...findUnsupportedPathDeclarations(args.forbiddenPaths).map((declaration) => ({ where: 'forbidden_paths', declaration })),
  ];
  if (unsupported.length > 0) {
    const list = unsupported.map((item) => `${item.where}: \`${item.declaration}\``).join(', ');
    return {
      ok: false,
      failure: 'invalid_commit',
      message:
        `Commit scope check not run: unsupported path declaration ${list}; ` +
        'use an exact path, `<dir>/**`, `<dir>/*` or a trailing `*`.',
    };
  }

  const head = resolveGitSha(args.repo, 'HEAD');
  if (head === undefined) return { ok: false, failure: 'missing_commit', message: 'Cannot resolve HEAD.' };
  const commits = gitText(args.repo, ['rev-list', '--count', `${args.baseSha}..${head}`]);
  if (commits === undefined || Number(commits) < 1) {
    return { ok: false, failure: 'missing_commit', message: 'No new commit descendant of the delivery base.' };
  }
  const ancestor = gitText(args.repo, ['merge-base', '--is-ancestor', args.baseSha, head]);
  // git merge-base --is-ancestor is exit-status based; gitText currently loses status and returns undefined on nonzero.
  if (ancestor === undefined) {
    try {
      execFileSync('git', ['merge-base', '--is-ancestor', args.baseSha, head], {
        cwd: args.repo,
        stdio: 'ignore',
        env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
      });
    } catch {
      return { ok: false, failure: 'invalid_commit', message: 'Delivery base is not an ancestor of HEAD.' };
    }
  }
  // -z keeps non-ASCII paths (交付-*.md) raw; without it git octal-quotes them and allowed_paths never matches.
  const changed = gitText(args.repo, ['diff', '--name-only', '-z', args.baseSha, head]);
  if (changed === undefined) return { ok: false, failure: 'invalid_commit', message: 'Cannot inspect commit changes.' };
  const paths = changed.split('\0').map((value) => value.trim()).filter(Boolean);
  if (paths.length === 0) return { ok: false, failure: 'missing_commit', message: 'No changed paths in the new commit range.' };
  for (const path of paths) {
    if (!matchesAny(args.allowedPaths, path)) {
      return { ok: false, failure: 'invalid_commit', message: `Commit contains extra path outside allowed_paths: ${path}` };
    }
    if (matchesAny(args.forbiddenPaths, path)) {
      return { ok: false, failure: 'invalid_commit', message: `Commit contains forbidden path: ${path}` };
    }
  }
  if (!paths.includes(args.receiptPath.replace(/\\/g, '/'))) {
    return { ok: false, failure: 'missing_commit', message: `Committed range does not include receipt ${args.receiptPath}.` };
  }
  const blob = gitBytes(args.repo, ['show', `HEAD:${args.receiptPath.replace(/\\/g, '/')}`]);
  if (blob === undefined) return { ok: false, failure: 'invalid_commit', message: 'Cannot read committed receipt blob.' };
  if (!blob.equals(Buffer.from(args.receiptText, 'utf8'))) {
    return { ok: false, failure: 'invalid_commit', message: 'Committed receipt blob differs from the verified receipt.' };
  }
  return { ok: true, message: 'Valid descendant commit contains the verified receipt.' };
}

export function validateEscalationTemplate(text: string): DeliveryCheck {
  const receipt = parseReceipt(text);
  const section = receipt.sections.find((item) => item.title.includes('需要决定'));
  if (section === undefined) return { ok: false, failure: 'invalid_receipt', message: 'Missing ## 需要决定 section.' };
  if (/无新增|^无\s*$/.test(section.content.trim())) return { ok: true, message: 'No decisions.' };
  const entries = section.content.split(/(?=^- needs:\s*)/m).filter((entry) => entry.trim().startsWith('- needs:'));
  if (entries.length === 0) return { ok: false, failure: 'invalid_receipt', message: 'Missing needs field in ## 需要决定.' };
  for (const entry of entries) {
    for (const field of ['needs', 'blocking', 'question', 'options', 'recommendation', 'consequence']) {
      const match = new RegExp(`(?:^|\\n)- ${field}:\\s*(.+?)\\s*(?=\\n- (?:needs|blocking|question|options|recommendation|consequence):|$)`, 'm').exec(entry);
      if (!match || match[1].trim() === '') {
        return { ok: false, failure: 'invalid_receipt', message: `Missing field ${field} in ## 需要决定.` };
      }
      if (field === 'needs' && !['user', 'lead', 'astra'].includes(match[1].trim())) {
        return { ok: false, failure: 'invalid_receipt', message: 'needs must be user, lead or astra.' };
      }
      if (field === 'blocking' && !['true', 'false'].includes(match[1].trim())) {
        return { ok: false, failure: 'invalid_receipt', message: 'blocking must be true or false.' };
      }
    }
  }
  return { ok: true, message: 'Valid escalation template.' };
}
