// Independent zero-drift probe: --policy=off must equal no-policy default output.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const REPO = '/Applications/My_everything/dsh/project-flow-routing-02c-join-fix-aud';
const CLI = join(REPO, 'src/cli.ts');
const ROOT = mkdtempSync('/tmp/pf-fix-aud-drift-');
const dir = join(ROOT, 'proj');
mkdirSync(join(dir, 'docs/engineering/evidence'), { recursive: true });
const iso = (ms) => new Date(Date.now() - ms).toISOString();
writeFileSync(join(dir, 'models.json'), JSON.stringify({
  schemaVersion: 1,
  executors: { fake: { command: [process.execPath, '-e', 'process.exit(0)', '{model}'], agent: 'audagent' } },
  models: { m1: { executor: 'fake', model: 'aud-strong', effort: 'high' }, m2: { executor: 'fake', model: 'aud-other' } },
  profiles: { build: { adaptive: true, prefer: ['m1', 'm2'] } }, roles: { builder: 'build' }, retry: { maxAttempts: 2 },
}));
writeFileSync(join(dir, '.flow.json'), JSON.stringify({ project: 'aud-drift' }));
const row = (runId, alias, taskId) => ({ schemaVersion: 1, at: iso(86400000), runId, taskId, role: 'builder', profile: 'build', model: alias, modelName: alias === 'm1' ? 'aud-strong' : 'aud-other', agent: 'audagent', ...(alias === 'm1' ? { effort: 'high' } : {}), executor: 'fake', attempt: 1, exitCode: 0, failure: 'none', signal: '', durationMs: 5, receiptPath: 'docs/engineering/tasks/交付-' + taskId + '.md', delivered: true, ok: true });
const ledger = join(dir, 'docs/engineering/evidence/agent-runs.jsonl');
writeFileSync(ledger, [row('r1', 'm1', 'OLD-D'), row('r2', 'm2', 'OLD-D')].map((r) => JSON.stringify(r)).join('\n') + '\n');
writeFileSync(join(dir, 'T-D.task.json'), JSON.stringify({ id: 'T-D', title: 'drift', role: 'builder', objective: 'probe', repo: { path: dir, head: '411b321' }, risk: 'L1', criteria: [{ id: 'C1', statement: 'p', evidence: 'p' }] }));
const cli = (args) => spawnSync(process.execPath, [CLI, ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, FLOW_HOME: join(ROOT, 'fh') } });
const base = ['run', '--task=T-D.task.json', '--models=models.json', '--dir=' + dir, '--dry-run', '--json'];
const a = cli(base);                       // no policy
const b = cli([...base, '--policy=off']);  // explicit off
const ja = JSON.parse(a.stdout), jb = JSON.parse(b.stdout);
let fails = 0;
const check = (n, c, d) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? ' :: ' + d : '')); if (!c) fails++; };
check('both exit 0', a.status === 0 && b.status === 0, a.status + '/' + b.status);
check('no shadow key (default)', !Object.hasOwn(ja, 'shadow'), '');
check('no shadow key (off)', !Object.hasOwn(jb, 'shadow'), '');
check('selection identical', JSON.stringify(ja.selection) === JSON.stringify(jb.selection), '');
check('attempts order identical', JSON.stringify(ja.attempts) === JSON.stringify(jb.attempts), JSON.stringify(ja.attempts.map((x) => x.model)));
check('ledger untouched', readFileSync(ledger, 'utf8').split('\n').filter(Boolean).length === 2, '');
console.log(fails === 0 ? 'ALL PASS' : 'FAILURES=' + fails);
process.exit(fails ? 1 : 0);
