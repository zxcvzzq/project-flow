import { spawnSync, execFileSync } from 'node:child_process';
import { writeFileSync, mkdtempSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
const MAIN = resolve(process.argv[2]); const D = resolve(process.argv[3]);
const flowHome = mkdtempSync(join(tmpdir(), 'pf-ds-c1-home-'));
function run(cwd, args) { const r = spawnSync(process.execPath, [join(cwd,'src/cli.ts'), ...args], { cwd, encoding:'utf8', env:{...process.env, FLOW_HOME: flowHome, GIT_TERMINAL_PROMPT:'0'} }); return { exit: r.status, stdout: r.stdout, stderr: r.stderr }; }
const cases = [
  ['task-validate', ['task','validate','--task=docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01.task.json','--json']],
  ['dispatch-original', ['dispatch','--task=docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01.task.json']],
  ['run-dryrun-original', ['run','--task=docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01.task.json','--dry-run','--json']],
  ['roleview-bad-mode', ['dispatch','--task=docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01.task.json','--prompt-format=role-view','--json']],
  ['help', ['help']],
];
const out = { flowHome, cases: [] };
for (const [name, args] of cases) { const a = run(MAIN,args); const b = run(D,args); out.cases.push({ name, args, mainExit:a.exit, dExit:b.exit, sameStdout:a.stdout===b.stdout, sameStderr:a.stderr===b.stderr, exitSame:a.exit===b.exit, mainStdoutSha: (await import('node:crypto')).createHash('sha256').update(a.stdout).digest('hex'), dStdoutSha:(await import('node:crypto')).createHash('sha256').update(b.stdout).digest('hex'), mainStderrSha:(await import('node:crypto')).createHash('sha256').update(a.stderr).digest('hex'), dStderrSha:(await import('node:crypto')).createHash('sha256').update(b.stderr).digest('hex'), mainHead: a.stdout.split('\n').filter(l=>/help|dual-seat/.test(l)).length, diffLines: a.stdout===b.stdout?[]: (()=>{const al=a.stdout.split('\n'),bl=b.stdout.split('\n'); const onlyA=al.filter(x=>!bl.includes(x)); const onlyB=bl.filter(x=>!al.includes(x)); return {onlyA:onlyA.slice(0,10),onlyB:onlyB.slice(0,10)};})() }); }
console.log(JSON.stringify(out,null,2));