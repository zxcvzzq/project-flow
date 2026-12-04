// Independent audit CLI probe (PF-ROUTING-02C-JOIN-FIX-AUD). Self-built temp root
// + fake executor + temp FLOW_HOME. Does NOT reuse builder fixtures. Aliases aa1/aa2
// share one identity triple; solo is distinct. Task id OLD-AX. Prints actual values
// and asserts the criterion expectations; exit 0 only when every assertion holds.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, existsSync, readFileSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';

const REPO = '/Applications/My_everything/dsh/project-flow-routing-02c-join-fix-aud';
const CLI = join(REPO, 'src/cli.ts');
const ROOT = mkdtempSync('/tmp/pf-fix-aud-cli-');
const dir = join(ROOT, 'proj');
mkdirSync(join(dir, 'docs/engineering/evidence'), { recursive: true });
const NOW = Date.now();
const iso = (ms) => new Date(NOW - ms).toISOString();
const H = 3600000, D = 86400000;
let fails = 0;
const check = (name, cond, detail) => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? ' :: ' + detail : '')); if (!cond) fails++; };

const config = {
  schemaVersion: 1,
  executors: { fake: { command: [process.execPath, '-e', 'process.exit(0)', '{model}'], agent: 'audagent' } },
  models: {
    aa1: { executor: 'fake', model: 'aud-strong', effort: 'high' },
    aa2: { executor: 'fake', model: 'aud-strong', effort: 'high' },
    solo: { executor: 'fake', model: 'aud-other' },
  },
  profiles: { build: { adaptive: true, prefer: ['aa1', 'aa2', 'solo'] } },
  roles: { builder: 'build' },
  retry: { maxAttempts: 2 },
};
writeFileSync(join(dir, 'models.json'), JSON.stringify(config));
writeFileSync(join(dir, '.flow.json'), JSON.stringify({ project: 'aud-probe' }));
const row = (runId, alias, extra = {}) => ({
  schemaVersion: 1, at: iso(D), runId, taskId: 'OLD-AX', role: 'builder', profile: 'build',
  model: alias, modelName: alias === 'solo' ? 'aud-other' : 'aud-strong', agent: 'audagent',
  ...(alias === 'solo' ? {} : { effort: 'high' }), executor: 'fake', attempt: 1,
  exitCode: 0, failure: 'none', signal: '', durationMs: 5,
  receiptPath: 'docs/engineering/tasks/交付-OLD-AX.md', delivered: true, ok: true, ...extra,
});
const ledgerPath = join(dir, 'docs/engineering/evidence/agent-runs.jsonl');
writeFileSync(ledgerPath, [row('r-aa1', 'aa1'), row('r-aa2', 'aa2'), row('r-solo', 'solo')].map((r) => JSON.stringify(r)).join('\n') + '\n');
writeFileSync(join(dir, 'T-AX.task.json'), JSON.stringify({
  id: 'T-AX', title: 'aud probe', role: 'builder', objective: 'probe',
  repo: { path: dir, head: '411b321' }, risk: 'L1', criteria: [{ id: 'C1', statement: 'probe', evidence: 'probe' }],
}));
const cli = (args) => spawnSync(process.execPath, [CLI, ...args], {
  cwd: dir, encoding: 'utf8', env: { ...process.env, FLOW_HOME: join(ROOT, 'flow-home') },
});
const att = (name, rec) => { const p = join(dir, name + '.json'); writeFileSync(p, JSON.stringify(rec)); return p; };
const evPath = join(dir, 'docs/engineering/evidence/model-feedback/r-aa1.events.jsonl');
const explain = () => cli(['model', 'explain', '--task=T-AX.task.json', '--models=models.json', '--dir=' + dir, '--json']);
const hasStack = (s) => /^\s+at\s/m.test(s);

// === A1 / CE-3: write side attempt=99 (ledger only has attempt 1) ===
const ce3 = { schemaVersion: 1, runId: 'r-aa1', eventId: 'EV-CE3', kind: 'verdict', outcome: 'accepted', by: 'lead', state: 'confirmed', attempt: 99, adjudicatedAt: iso(H), evidence: 'ev' };
let r = cli(['model-feedback', '--run=r-aa1', '--file=' + att('ce3', ce3), '--dir=' + dir, '--json']);
check('A1 attempt=99 exit==2', r.status === 2, 'exit=' + r.status);
check('A1 message has unknown_attempt', /unknown_attempt/.test(r.stderr + r.stdout), (r.stderr || r.stdout).trim().slice(0, 160));
check('A1 no stack', !hasStack(r.stderr), '');
check('A1 zero write (events file absent)', !existsSync(evPath), '');
// preview same rule
r = cli(['model-feedback', '--run=r-aa1', '--file=' + att('ce3p', ce3), '--preview', '--dir=' + dir, '--json']);
check('A1 --preview attempt=99 exit==2', r.status === 2, 'exit=' + r.status);
check('A1 --preview unknown_attempt', /unknown_attempt/.test(r.stderr + r.stdout), '');
check('A1 --preview zero write', !existsSync(evPath), '');
// legal attempt=1 writes
const ok1 = { schemaVersion: 1, runId: 'r-aa1', eventId: 'EV-OK1', kind: 'verdict', outcome: 'accepted', by: 'lead', state: 'confirmed', attempt: 1, adjudicatedAt: iso(2 * H), evidence: 'ev' };
r = cli(['model-feedback', '--run=r-aa1', '--file=' + att('ok1', ok1), '--dir=' + dir, '--json']);
check('A1 legal attempt=1 exit==0', r.status === 0, 'exit=' + r.status);
check('A1 legal attempt=1 wrote events', existsSync(evPath), '');
// omitted attempt anchors to highest (1 here) and writes
const okNo = { schemaVersion: 1, runId: 'r-aa1', eventId: 'EV-OKNO', kind: 'verdict', outcome: 'accepted', by: 'lead', state: 'confirmed', adjudicatedAt: iso(2 * H), evidence: 'ev' };
r = cli(['model-feedback', '--run=r-aa1', '--file=' + att('okno', okNo), '--dir=' + dir, '--json']);
check('A1 omitted attempt exit==0', r.status === 0, 'exit=' + r.status);

// === A3 / CE-8: cross-alias same triple, latest wins ===
// reset store to a clean state for CE-8
writeFileSync(evPath, '');
const ev1 = { schemaVersion: 1, runId: 'r-aa1', eventId: 'EV-SH1', kind: 'verdict', outcome: 'accepted', by: 'lead', state: 'confirmed', attempt: 1, adjudicatedAt: iso(2 * H), evidence: 'ev' };
const ev2 = { schemaVersion: 1, runId: 'r-aa2', eventId: 'EV-SH2', kind: 'verdict', outcome: 'changesRequested', by: 'lead', state: 'confirmed', attempt: 1, adjudicatedAt: iso(H), evidence: 'ev' };
cli(['model-feedback', '--run=r-aa1', '--file=' + att('ev1', ev1), '--dir=' + dir, '--json']);
const ev2Path = join(dir, 'docs/engineering/evidence/model-feedback/r-aa2.events.jsonl');
cli(['model-feedback', '--run=r-aa2', '--file=' + att('ev2', ev2), '--dir=' + dir, '--json']);
r = explain();
let j = JSON.parse(r.stdout);
const cand = j.shadow.candidates.map((c) => ({ alias: c.alias, samples: c.samples, score: c.score }));
console.log('A3 candidates=' + JSON.stringify(cand));
const aa = j.shadow.candidates.find((c) => c.alias === 'aa1');
check('A3 explain exit==0', r.status === 0, 'exit=' + r.status);
check('A3 cross-alias latest-wins [1,-4,0,-3,-3]', JSON.stringify(aa && aa.samples['OLD-AX']) === JSON.stringify([1, -4, 0, -3, -3]), JSON.stringify(aa && aa.samples['OLD-AX']));
check('A3 not summed to 0', JSON.stringify(aa && aa.samples['OLD-AX']) !== JSON.stringify([1, 0, 0, 1, 1]), '');
const conflictDiag = j.shadow.diagnostics.filter((d) => /conflict/.test(d));
check('A3 diagnostics no conflict', conflictDiag.length === 0, JSON.stringify(conflictDiag));
// dedupe: aa1/aa2 collapse to one candidate
check('A3 dedupe to one shared-triple candidate', j.shadow.candidates.filter((c) => c.alias === 'aa1' || c.alias === 'aa2').length === 1, JSON.stringify(j.shadow.candidates.map((c) => c.alias)));

// === A2: orphan_feedback_attempt on a pre-fix dead store row ===
const dead = JSON.stringify({ schemaVersion: 1, runId: 'r-aa1', eventId: 'EV-LATE', kind: 'verdict', outcome: 'blocked', by: 'lead', state: 'confirmed', attempt: 99, adjudicatedAt: iso(H / 2), evidence: 'ev' });
appendFileSync(evPath, dead + '\n');
r = explain();
j = JSON.parse(r.stdout);
const orphan = j.shadow.diagnostics.filter((d) => d.startsWith('orphan_feedback_attempt'));
console.log('A2 orphan-diagnostic=' + JSON.stringify(orphan));
const aa2 = j.shadow.candidates.find((c) => c.alias === 'aa1');
check('A2 orphan_feedback_attempt named', orphan.some((d) => d.includes('EV-LATE') && d.includes('99')), JSON.stringify(orphan));
check('A2 dead row not scored (still -4)', JSON.stringify(aa2 && aa2.samples['OLD-AX']) === JSON.stringify([1, -4, 0, -3, -3]), JSON.stringify(aa2 && aa2.samples['OLD-AX']));
check('A2 dead row does not win latest', !JSON.stringify(aa2 && aa2.samples['OLD-AX']).includes('"blocked"'), '');

// === A4: non-lead confirmed named and unscored ===
const third = { schemaVersion: 1, runId: 'r-solo', eventId: 'EV-3P', kind: 'verdict', outcome: 'accepted', by: 'someone-else', state: 'confirmed', attempt: 1, adjudicatedAt: iso(H), evidence: 'ev' };
const thirdPath = join(dir, 'docs/engineering/evidence/model-feedback/r-solo.events.jsonl');
cli(['model-feedback', '--run=r-solo', '--file=' + att('third', third), '--dir=' + dir, '--json']);
r = explain();
j = JSON.parse(r.stdout);
const nl = j.shadow.diagnostics.filter((d) => d.startsWith('non_lead_confirmed_excluded'));
console.log('A4 non_lead-diagnostic=' + JSON.stringify(nl));
const solo = j.shadow.candidates.find((c) => c.alias === 'solo');
check('A4 non_lead_confirmed_excluded named', nl.some((d) => d.includes('EV-3P')), JSON.stringify(nl));
check('A4 third-party not scored (solo Q=0)', solo && solo.samples['OLD-AX'] && solo.samples['OLD-AX'][1] === 0, JSON.stringify(solo && solo.samples['OLD-AX']));

console.log('ROOT=' + ROOT);
console.log(fails === 0 ? 'ALL PASS' : ('FAILURES=' + fails));
process.exit(fails === 0 ? 0 : 1);
