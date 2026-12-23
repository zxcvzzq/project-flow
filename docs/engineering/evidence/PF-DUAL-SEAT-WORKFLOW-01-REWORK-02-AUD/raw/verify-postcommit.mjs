import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
const dir = process.argv[2];
const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
const refs = [];
for (const [k, v] of Object.entries(manifest.external_files ?? {})) refs.push([k, v]);
for (const run of manifest.runs ?? []) for (const key of ['stdout_log','stderr_log','exit_file']) if (run[key]) refs.push([run.id + '.' + key, run[key]]);
for (const key of ['stdout_log','stderr_log','exit_file']) if (manifest.check_return_postcommit?.[key]) refs.push(['check_return_postcommit.' + key, manifest.check_return_postcommit[key]]);
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
const results = [];
let mismatches = 0;
for (const [name, ref] of refs) {
  const p = join(dir, ref.path);
  const st = statSync(p);
  const h = sha(p);
  const ok = st.size === ref.bytes && h === ref.sha256;
  if (!ok) mismatches++;
  results.push({ name, path: ref.path, expected_bytes: ref.bytes, actual_bytes: st.size, expected_sha256: ref.sha256, actual_sha256: h, ok });
}
const listed = new Set(['manifest.json', 'manifest.json.sha256', ...refs.map(([, r]) => r.path)]);
const present = readdirSync(dir);
const undeclared = present.filter((f) => !listed.has(f));
const missing = [...listed].filter((f) => !present.includes(f));
const out = { manifest_sha256: sha(join(dir, 'manifest.json')), manifest_bytes: statSync(join(dir, 'manifest.json')).size, refs_checked: results.length, mismatches, undeclared, missing, results };
console.log(JSON.stringify(out, null, 2));
process.exit(mismatches === 0 && undeclared.length === 0 && missing.length === 0 ? 0 : 1);
