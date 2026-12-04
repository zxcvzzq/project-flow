// PF-ROUTING-02C-JOIN-FIX evidence probe: CE-3 (write side) + CE-8 (cross-alias
// latest-wins) + dead-attempt store row (mapping side) through the real CLI.
// Temp project root only; never touches the repository's real ledgers.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const REPO = '/Applications/My_everything/dsh/project-flow-routing-02c-join-fix';
const CLI = join(REPO, 'src/cli.ts');
const ROOT = mkdtempSync('/tmp/pf-fix-probe-');
const dir = join(ROOT, 'proj');
mkdirSync(join(dir, 'docs/engineering/evidence'), { recursive: true });
const NOW = Date.now();
const iso = (ms) => new Date(NOW - ms).toISOString();
const config = {
  schemaVersion: 1,
  executors: { fake: { command: [process.execPath, '-e', 'process.exit(0)', '{model}'], agent: 'audagent' } },
  models: {
    dup1: { executor: 'fake', model: 'aud-strong', effort: 'high' },
    dup2: { executor: 'fake', model: 'aud-strong', effort: 'high' },
  },
  profiles: { build: { adaptive: true, prefer: ['dup1', 'dup2'] } },
  roles: { builder: 'build' },
  retry: { maxAttempts: 2 },
};
writeFileSync(join(dir, 'models.json'), JSON.stringify(config));
writeFileSync(join(dir, '.flow.json'), JSON.stringify({ project: 'fix-probe' }));
const row = (runId, alias) => ({
  schemaVersion: 1, at: iso(86400000), runId, taskId: 'OLD-SH', role: 'builder', profile: 'build',
  model: alias, modelName: 'aud-strong', agent: 'audagent', effort: 'high', executor: 'fake', attempt: 1,
  exitCode: 0, failure: 'none', signal: '', durationMs: 5,
  receiptPath: 'docs/engineering/tasks/交付-OLD-SH.md', delivered: true, ok: true,
});
writeFileSync(join(dir, 'docs/engineering/evidence/agent-runs.jsonl'),
  [row('r-ok', 'dup1'), row('rd2', 'dup2')].map((r) => JSON.stringify(r)).join('\n') + '\n');
writeFileSync(join(dir, 'T-SH.task.json'), JSON.stringify({
  id: 'T-SH', title: 'fix probe', role: 'builder', objective: 'probe',
  repo: { path: dir, head: '598d559' }, risk: 'L1', criteria: [{ id: 'C1', statement: 'probe', evidence: 'probe' }],
}));
const cli = (args) => spawnSync(process.execPath, [CLI, ...args], {
  cwd: dir, encoding: 'utf8', env: { ...process.env, FLOW_HOME: join(ROOT, 'flow-home') },
});
const att = (name, rec) => { const p = join(dir, name + '.json'); writeFileSync(p, JSON.stringify(rec)); return p; };

// --- CE-3 (F1): explicit attempt=99, ledger only has attempt 1 ----------------
let r = cli(['model-feedback', '--run=r-ok', '--file=' + att('ce3', {
  schemaVersion: 1, runId: 'r-ok', eventId: 'EV-CE3', kind: 'verdict', outcome: 'accepted',
  by: 'lead', state: 'confirmed', attempt: 99, adjudicatedAt: iso(3600000), evidence: 'ev',
}), '--dir=' + dir, '--json']);
console.log('F1 write attempt=99 exit=', r.status);
console.log('F1 stdout=', r.stdout.trim());
console.log('F1 stderr-has-stack=', /^\s+at\s/m.test(r.stderr));
console.log('F1 events-file-exists=', existsSync(join(dir, 'docs/engineering/evidence/model-feedback/r-ok.events.jsonl')));

// --- CE-8 (F3): dup1 accepted t-2h, dup2 changesRequested t-1h ----------------
r = cli(['model-feedback', '--run=r-ok', '--file=' + att('ev1', {
  schemaVersion: 1, runId: 'r-ok', eventId: 'EV-SH1', kind: 'verdict', outcome: 'accepted',
  by: 'lead', state: 'confirmed', attempt: 1, adjudicatedAt: iso(7200000), evidence: 'ev',
}), '--dir=' + dir, '--json']);
console.log('F3 write EV-SH1 exit=', r.status);
r = cli(['model-feedback', '--run=rd2', '--file=' + att('ev2', {
  schemaVersion: 1, runId: 'rd2', eventId: 'EV-SH2', kind: 'verdict', outcome: 'changesRequested',
  by: 'lead', state: 'confirmed', attempt: 1, adjudicatedAt: iso(3600000), evidence: 'ev',
}), '--dir=' + dir, '--json']);
console.log('F3 write EV-SH2 exit=', r.status);
r = cli(['model', 'explain', '--task=T-SH.task.json', '--models=models.json', '--dir=' + dir, '--json']);
const j = JSON.parse(r.stdout);
console.log('F3 explain exit=', r.status);
console.log('F3 candidates=', JSON.stringify(j.shadow.candidates.map((c) => ({ alias: c.alias, samples: c.samples, score: c.score }))));
console.log('F3 diagnostics=', JSON.stringify(j.shadow.diagnostics.filter((d) => /conflict|orphan/.test(d))));

// --- F2: dead-attempt store line written pre-fix (manual append) -------------
const evPath = join(dir, 'docs/engineering/evidence/model-feedback/r-ok.events.jsonl');
const dead = JSON.stringify({
  schemaVersion: 1, runId: 'r-ok', eventId: 'EV-LATE', kind: 'verdict', outcome: 'blocked',
  by: 'lead', state: 'confirmed', attempt: 99, adjudicatedAt: iso(1800000), evidence: 'ev',
});
writeFileSync(evPath, readFileSync(evPath, 'utf8') + dead + '\n');
r = cli(['model', 'explain', '--task=T-SH.task.json', '--models=models.json', '--dir=' + dir, '--json']);
const j2 = JSON.parse(r.stdout);
console.log('F2 explain exit=', r.status);
console.log('F2 orphan-diagnostic=', JSON.stringify(j2.shadow.diagnostics.filter((d) => d.startsWith('orphan_feedback_attempt'))));
console.log('F2 candidates=', JSON.stringify(j2.shadow.candidates.map((c) => ({ alias: c.alias, samples: c.samples }))));
console.log('probe root=', ROOT);
