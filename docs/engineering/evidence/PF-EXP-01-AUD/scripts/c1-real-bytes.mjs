import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
const PF = '/tmp/pf-exp01-aud';
const REPO = '/Applications/My_everything/dsh/project-flow';
const data = JSON.parse(fs.readFileSync(PF + '/logs/c1-parse-identical.json', 'utf8'));
const picks = data.rows.filter((r) => !r.hasExperience).slice(0, 4);
const run = (root, args) => { const r = spawnSync(process.execPath, [root + '/src/cli.ts', ...args], { cwd: REPO, encoding: 'buffer', timeout: 120000 }); return { code: r.status, out: r.stdout, err: r.stderr }; };
const rows = [];
for (const { file } of picks) {
  const safe = file.replace(/[^\w.-]+/g, '_');
  const bBrief = run(PF + '/base', ['brief', '--task=' + file]);
  const dBrief = run(PF + '/delivery', ['brief', '--task=' + file]);
  const bDisp = run(PF + '/base', ['dispatch', '--task=' + file, '--executor=codex']);
  const dDisp = run(PF + '/delivery', ['dispatch', '--task=' + file, '--executor=codex']);
  rows.push({
    file,
    briefExit: [bBrief.code, dBrief.code],
    briefStdoutEqual: bBrief.out.equals(dBrief.out),
    briefStderrEqual: bBrief.err.equals(dBrief.err),
    dispatchExit: [bDisp.code, dDisp.code],
    dispatchStdoutEqual: bDisp.out.equals(dDisp.out),
    dispatchStderrEqual: bDisp.err.equals(dDisp.err),
    briefBytes: bBrief.out.length,
    dispatchBytes: bDisp.out.length,
  });
}
console.log(JSON.stringify(rows, null, 2));
fs.writeFileSync(PF + '/logs/c1-real-bytes.json', JSON.stringify(rows, null, 2) + '\n');
