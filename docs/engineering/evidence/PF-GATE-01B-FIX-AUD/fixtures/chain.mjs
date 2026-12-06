#!/usr/bin/env node
// Independent F-02: two successful issuances on one fixture; recompute both
// entryHash rows from the documented field order, with no import of the gate hash helper.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const KEY_ORDER = ['schemaVersion', 'runId', 'issuedAt', 'credentialSha256', 'prevHash', 'entryHash'];
const git = (dir, args) => {
  const r = spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
  return r.stdout.trim();
};

function fixture(base) {
  const repo = join(base, 'repo'), custody = join(base, 'custody'), archive = join(base, 'archive');
  mkdirSync(repo); mkdirSync(custody); mkdirSync(archive);
  git(repo, ['init', '-b', 'main']);
  git(repo, ['config', 'user.name', 'audit fixture']); git(repo, ['config', 'user.email', 'audit@example.invalid']);
  git(repo, ['config', 'commit.gpgsign', 'false']);
  writeFileSync(join(repo, 'guard.txt'), 'guard-v1\n');
  mkdirSync(join(repo, 'docs'));
  writeFileSync(join(repo, 'docs', 'README.md'), 'fixture docs\n');
  const config = {
    steps: [{ id: 'only', name: 'only', command: 'node -e "process.stdout.write(\'only\')"' }],
    environment: { id: 'aud-chain-env', inheritEnv: ['PATH', 'HOME', 'TMPDIR'], vars: {}, recheckBeforeEachStep: false, checks: [{ id: 'env-probe', command: 'node -e "process.stdout.write(\'ok\')"', expectContains: ['ok'], timeoutMs: 10000 }] },
    formal: {
      schemaVersion: 1, approvalPath: join(custody, 'approval.json'), archiveDir: archive,
      approver: 'aud-approver', custodian: 'aud-custodian',
      cases: [{ stepId: 'only', checkId: 'CHECK-ONLY', caseId: 'CASE-ONLY', expectedExit: 0 }],
    },
  };
  const text = JSON.stringify(config, null, 2) + '\n';
  writeFileSync(join(repo, 'gate.json'), text);
  git(repo, ['add', '-A']); git(repo, ['commit', '-q', '-m', 'fixture baseline']);
  return { repo, custody, archive, config: join(repo, 'gate.json'), approvalPath: join(custody, 'approval.json'), head: git(repo, ['rev-parse', 'HEAD']), configHash: sha256(Buffer.from(text)) };
}

const [checkout, outPath] = process.argv.slice(2);
const base = mkdtempSync('/tmp/pf-chain-');
const f = fixture(base);
const runs = [];
for (const [index, runId] of ['11110001', '22220002'].entries()) {
  const approval = {
    schemaVersion: 1, runId, approver: 'aud-approver', custodian: 'aud-custodian', executor: 'aud-executor',
    environmentId: 'aud-chain-env', head: f.head, configHash: f.configHash,
    cases: [{ stepId: 'only', checkId: 'CHECK-ONLY', caseId: 'CASE-ONLY', expectedExit: 0 }], objects: [],
  };
  writeFileSync(f.approvalPath, JSON.stringify(approval, null, 2) + '\n');
  const env = { ...process.env }; delete env.FLOW_RUN_ID;
  const r = spawnSync(process.execPath, [join(checkout, 'src', 'cli.ts'), 'gate', '--dir', f.repo, '--config', f.config, '--formal', '--approval', f.approvalPath, '--json'], { cwd: f.repo, encoding: 'utf8', env });
  let json = null; try { json = JSON.parse(r.stdout); } catch {}
  runs.push({ index, runId, status: r.status, stdout: r.stdout, stderr: r.stderr, json });
}
if (!existsSync(join(f.archive, 'index.jsonl'))) { console.error(JSON.stringify(runs.map((r) => ({ runId: r.runId, status: r.status, stderr: r.stderr, stdout: r.stdout })), null, 2)); process.exit(3); }
const indexPath = join(f.archive, 'index.jsonl');
const raw = readFileSync(indexPath, 'utf8');
const lines = raw.split('\n').filter((l) => l.trim() !== '');
const rows = lines.map((l) => JSON.parse(l));
const recompute = rows.map((row) => {
  const payload = {};
  for (const key of KEY_ORDER) if (key !== 'entryHash') payload[key] = row[key];
  const payloadText = JSON.stringify(payload);
  return { keys: Object.keys(row), keyOrderMatches: JSON.stringify(Object.keys(row)) === JSON.stringify(KEY_ORDER), payloadText, computed: sha256(Buffer.from(payloadText, 'utf8')), recorded: row.entryHash, match: sha256(Buffer.from(payloadText, 'utf8')) === row.entryHash };
});
const credentialHashes = rows.map((row, i) => {
  const p = join(f.archive, row.runId, 'credential.json');
  return { runId: row.runId, credentialPath: p, exists: existsSync(p), fileSha256: existsSync(p) ? sha256(readFileSync(p)) : null, recordedSha256: row.credentialSha256, match: existsSync(p) && sha256(readFileSync(p)) === row.credentialSha256 };
});
const link = {
  row1PrevIsNull: rows[0].prevHash === null,
  row2PrevHash: rows[1].prevHash,
  row1EntryHash: rows[0].entryHash,
  row2PrevEqualsRow1Entry: rows[1].prevHash === rows[0].entryHash,
  row2EntryDiffers: rows[1].entryHash !== rows[0].entryHash,
  direction: 'row2 commits row1; row1 cannot commit row2',
};
writeFileSync(outPath, JSON.stringify({ checkout, head: git(checkout, ['rev-parse', 'HEAD']), base, runs, indexPath, raw, rows, recompute, credentialHashes, link }, null, 2) + '\n');
console.log(JSON.stringify({ statuses: runs.map((r) => r.status), rows: rows.length, link, recompute: recompute.map((r) => ({ keyOrderMatches: r.keyOrderMatches, match: r.match, computed: r.computed, recorded: r.recorded })), credentials: credentialHashes }, null, 2));
