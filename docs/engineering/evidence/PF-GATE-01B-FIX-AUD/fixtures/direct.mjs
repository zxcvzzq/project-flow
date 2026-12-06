import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const [checkout, base, runId] = process.argv.slice(2);
const repo = join(base, 'repo');
const approvalPath = join(base, 'custody', 'approval.json');
const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).stdout.trim();
spawnSync('git', ['checkout', '--', '.'], { cwd: repo });
spawnSync('git', ['clean', '-fd'], { cwd: repo });
const approval = JSON.parse(readFileSync(approvalPath, 'utf8'));
approval.runId = runId; approval.head = head;
writeFileSync(approvalPath, JSON.stringify(approval, null, 2) + '\n');
const mod = await import(pathToFileURL(join(checkout, 'src', 'commands', 'gate.ts')).href);
try {
  const out = mod.runGateFormal({ dir: repo, configPath: join(repo, 'gate.json'), approvalPath, reportPath: join(repo, 'docs'), cwd: repo });
  console.log(JSON.stringify({ ok: true, status: 0, credentialPath: out.credentialPath }));
} catch (error) {
  const stack = String(error.stack ?? '').split('\n').slice(0, 14);
  console.log(JSON.stringify({ ok: false, name: error.name, message: error.message, path: error.path, stack }, null, 2));
}
