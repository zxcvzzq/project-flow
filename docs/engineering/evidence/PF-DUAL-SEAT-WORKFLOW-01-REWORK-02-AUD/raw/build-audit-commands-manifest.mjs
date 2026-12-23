import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const raw = dirname(fileURLToPath(import.meta.url));
const metas = readdirSync(raw).filter(f => f.endsWith('.meta.json')).sort().map(f => JSON.parse(readFileSync(join(raw, f), 'utf8')));
const out = { schemaVersion: 1, generated_at_utc: new Date().toISOString(), runner: 'audit-runner.mjs', runs: metas.map(m => ({ label: m.label, argv: m.argv, cwd: m.cwd, node: m.node, started_utc: m.started_utc, ended_utc: m.ended_utc, duration_ms: m.duration_ms, exit_code: m.exit_code, signal: m.signal, stdout: m.stdout, stderr: m.stderr })) };
writeFileSync(join(raw, 'audit-commands-manifest.json'), JSON.stringify(out, null, 2) + '\n');
console.log(JSON.stringify(out.runs.map(r => ({label:r.label,exit:r.exit_code,duration_ms:r.duration_ms,argv:r.argv.join(' ').slice(0,120),stdout_sha:r.stdout.sha256.slice(0,12)})), null, 1));
