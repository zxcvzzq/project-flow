import { spawnSync } from 'node:child_process';
const ps = spawnSync('ps', ['-axo', 'pid=,ppid=,etime=,command='], { encoding: 'utf8' });
const me = process.pid;
const rows = (ps.stdout || '').split('\n').filter((line) => line.trim() !== '');
const matches = [];
for (const row of rows) {
  const m = /^\s*(\d+)\s+(\d+)\s+(\S+)\s+(.*)$/.exec(row);
  if (!m) continue;
  const pid = Number(m[1]); const ppid = Number(m[2]); const etime = m[3]; const command = m[4];
  if (pid === me) continue;
  const isTestRunner = /(?:^|\s)node(?:\s|$)/.test(command) && (/--test(?:=|\s|$)/.test(command) || /\.test\.[cm]?[jt]s(?:\s|$)/.test(command));
  const isNpmGate = /\bnpm(?:-cli\.js)?\s+(?:run\s+)?(?:test|check)\b/.test(command);
  const isOtherRunner = /\b(?:vitest|jest|mocha)\b/.test(command);
  if (isTestRunner || isNpmGate || isOtherRunner) matches.push({ pid, ppid, etime, command: command.slice(0, 500) });
}
process.stdout.write('utc=' + new Date().toISOString() + ' sample_pid=' + me + ' matches=' + matches.length + '\n');
for (const row of matches) process.stdout.write('MATCH pid=' + row.pid + ' ppid=' + row.ppid + ' etime=' + row.etime + ' command=' + row.command + '\n');
process.exitCode = 0;