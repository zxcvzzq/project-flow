// Independent AUD command runner: records argv, cwd, UTC times, duration, exit code and log digests.
import { spawnSync } from 'node:child_process';
import { closeSync, openSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import os from 'node:os';

const rawDir = dirname(fileURLToPath(import.meta.url));
const [label, cwd, ...argv] = process.argv.slice(2);
if (!label || !cwd || argv.length === 0) { console.error('usage: audit-runner.mjs <label> <cwd> <argv...>'); process.exit(2); }
const stdoutPath = join(rawDir, label + '.stdout.log');
const stderrPath = join(rawDir, label + '.stderr.log');
const metaPath = join(rawDir, label + '.meta.json');
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
const so = openSync(stdoutPath, 'w');
const se = openSync(stderrPath, 'w');
const startedMs = Date.now();
const startedUtc = new Date(startedMs).toISOString();
let r;
try {
  r = spawnSync(argv[0], argv.slice(1), { cwd, stdio: ['ignore', so, se], env: process.env, maxBuffer: 0 });
} finally { closeSync(so); closeSync(se); }
const endedMs = Date.now();
const endedUtc = new Date(endedMs).toISOString();
const meta = {
  label, argv, cwd, node: process.version, platform: process.platform,
  started_utc: startedUtc, ended_utc: endedUtc, duration_ms: endedMs - startedMs,
  exit_code: r.status, signal: r.signal, error: r.error ? String(r.error.message ?? r.error) : null,
  stdout: { path: label + '.stdout.log', bytes: statSync(stdoutPath).size, sha256: sha(stdoutPath) },
  stderr: { path: label + '.stderr.log', bytes: statSync(stderrPath).size, sha256: sha(stderrPath) },
};
writeFileSync(metaPath, JSON.stringify(meta, null, 2) + '\n');
console.log(JSON.stringify(meta));
process.exit(r.status === null ? 1 : r.status);
