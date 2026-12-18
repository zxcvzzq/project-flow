import { closeSync, lstatSync, openSync, readFileSync, realpathSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { AdjudicationError, adjudicationWorktree, addDecision, parseDecision, parseJson, readLedger, showCandidate, verifyDecision } from '../core/adjudication.ts';

const MAX_BYTES = 2 * 1024 * 1024;
const BOUNDARY = { releaseAuthorization: 'not-issued' as const, actorIdentity: 'unverified-metadata' as const };

function inputBytes(path: string, missingAllowed = false): Buffer | null {
  let stat: ReturnType<typeof lstatSync>;
  try { stat = lstatSync(path); }
  catch (e) {
    if (missingAllowed && (e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw new AdjudicationError('Cannot read input file: ' + path);
  }
  if (!stat.isFile() || stat.size > MAX_BYTES) throw new AdjudicationError('Input must be a regular file up to 2 MiB: ' + path);
  const bytes = readFileSync(path);
  if (bytes.length > MAX_BYTES) throw new AdjudicationError('Input exceeded 2 MiB: ' + path);
  return bytes;
}
function ledgerPath(repo: string, input: string): string {
  const full = resolve(input);
  const parent = realpathSync(dirname(full));
  const path = join(parent, basename(full));
  const descendant = relative(repo, path);
  if (descendant === '' || (!isAbsolute(descendant) && descendant !== '..' && !descendant.startsWith('..' + sep))) {
    throw new AdjudicationError('Select a local bookkeeping ledger outside the delivery checkout.');
  }
  return path;
}
function readRows(path: string) {
  const bytes = inputBytes(path, true);
  return bytes === null ? [] : readLedger(parseJson(bytes, 'ledger'));
}

export function recordAdjudication(options: { repo: string; ledger: string; record: string }) {
  const repo = realpathSync(adjudicationWorktree(realpathSync(resolve(options.repo))));
  const path = ledgerPath(repo, options.ledger);
  const decision = parseDecision(parseJson(inputBytes(resolve(options.record))!, 'decision'));
  const auditDetails = verifyDecision(repo, decision);
  const lock = path + '.lock';
  const staging = path + '.' + randomUUID() + '.tmp';
  let fd: number;
  try { fd = openSync(lock, 'wx', 0o600); }
  catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'EEXIST') throw new AdjudicationError('Another ledger writer holds the local lock.', 1);
    throw new AdjudicationError('Cannot create the local ledger lock.');
  }
  let staged = false;
  try {
    const result = addDecision(readRows(path), decision);
    if (!result.replayed) {
      const bytes = Buffer.from(JSON.stringify({ schema: 'pf-adjudication.v1', records: result.rows }, null, 2) + '\n');
      if (bytes.length > MAX_BYTES || result.rows.length > 10000) throw new AdjudicationError('Ledger capacity reached; preserve this file.');
      const stagedFd = openSync(staging, 'wx', 0o600);
      staged = true;
      try { writeFileSync(stagedFd, bytes); } finally { closeSync(stagedFd); }
      renameSync(staging, path);
      staged = false;
    }
    return { ok: true, ...BOUNDARY, replayed: result.replayed, recordCount: result.rows.length, decision, auditDetails };
  } finally {
    if (staged) unlinkSync(staging);
    closeSync(fd);
    unlinkSync(lock);
  }
}
export function readAdjudication(options: { repo: string; ledger: string; taskId: string; candidate: string }) {
  const repo = realpathSync(adjudicationWorktree(realpathSync(resolve(options.repo))));
  const path = ledgerPath(repo, options.ledger);
  const result = showCandidate(repo, readRows(path), options.taskId, options.candidate);
  return { ok: true, ...BOUNDARY, ...result };
}
