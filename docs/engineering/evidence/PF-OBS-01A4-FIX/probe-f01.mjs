#!/usr/bin/env node
/**
 * PF-OBS-01A4-FIX · F-01 policy-bypass probe (regression of the auditor's probes).
 *
 * Builds a throwaway /tmp git fixture and drives plugin/observatory-detail.mjs with the
 * out-of-index (relPath, revision) triple shapes: evidence current, evidence historical,
 * sensitive-named historical, plus an admitted-document control and the two indexed-hit
 * controls. Expectation (fixed adapter): all five rejections exit 1 with the correct code
 * and no body leak; the control serves the historical body with exit 0.
 *
 * usage: node probe-f01.mjs --plugin=<path-to-observatory-detail.mjs> [--cli=<src/cli.ts>]
 * exit 0 = contract holds, exit 1 = bypass detected or unexpected shape (never a stack).
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const argv = process.argv.slice(2);
const flag = (name) => {
  const hit = argv.find((item) => item.startsWith(`--${name}=`));
  return hit === undefined ? undefined : hit.slice(name.length + 3);
};
const REPO = fileURLToPath(new URL('../../../../', import.meta.url));
const PLUGIN = flag('plugin') ?? join(REPO, 'plugin/observatory-detail.mjs');
const CLI = flag('cli') ?? join(REPO, 'src/cli.ts');
const sha = (t) => createHash('sha256').update(t, 'utf8').digest('hex');
const docIdOf = (rel, rev) => 'doc-' + sha(rel + '#' + rev).slice(0, 10);

function write(p, text) {
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, text, 'utf8');
}
function git(cwd, args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' } });
  if (r.status !== 0) throw new Error('git ' + args.join(' ') + ': ' + r.stderr);
  return r.stdout;
}
function runDetail(args) {
  const r = spawnSync(process.execPath, [PLUGIN, ...args], {
    encoding: 'utf8',
    timeout: 120_000,
    env: { ...process.env, PROJECT_FLOW_CLI: CLI, NO_COLOR: '1', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' },
  });
  let j = null;
  try {
    j = JSON.parse(r.stdout);
  } catch {
    /* envelope missing → reported as raw status below */
  }
  return { status: r.status ?? -1, stdout: r.stdout ?? '', j };
}

const EV_CURRENT = '# evidence note\nEVIDENCE-BODY-CURRENT must stay metadata-only\n';
const EV_OLD = '# evidence changed\nEVIDENCE-BODY-OLD historical revision\n';
const EV_NEW = '# evidence changed\nEVIDENCE-BODY-NEW current revision\n';
const TOK_V1 = '# token plan\nSECRET-TOKEN-BODY-V1 rotated away\n';
const TOK_V2 = '# token plan\nSECRET-TOKEN-BODY-V2 current\n';
const T2_V1 = ['---', 'title: 交付-T2', 'doc_type: delivery_receipt', 'status: DONE', 'owner: t', 'last_verified: 2026-12-01', 'verified_against: HEAD', '---', '', '# t2', 'control-marker-v1', ''].join('\n');
const T2_V2 = T2_V1.replace('control-marker-v1', 'control-marker-v2');

const tmp = mkdtempSync(join(tmpdir(), 'fix-f01-'));
const proj = join(tmp, 'proj');
let failures = 0;
const row = (name, expect, fact) => {
  const ok = expect === fact;
  if (!ok) failures += 1;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name} :: expect ${expect} :: got ${fact}`);
};
try {
  write(join(proj, '.flow.json'), JSON.stringify({ project: 'fixprobe', kit: { path: '/kit', version: 'v4.6' } }));
  write(join(proj, 'docs/engineering/plans/token-plan.md'), TOK_V1);
  write(join(proj, 'docs/engineering/evidence/note.md'), EV_CURRENT);
  write(join(proj, 'docs/engineering/evidence/changed.md'), EV_OLD);
  write(join(proj, 'docs/engineering/tasks/交付-T2.md'), T2_V1);
  git(proj, ['init', '-q', '-b', 'main']);
  git(proj, ['config', 'user.email', 'fix@example.invalid']);
  git(proj, ['config', 'user.name', 'fix']);
  git(proj, ['add', '-A']);
  git(proj, ['commit', '-q', '-m', 'v1']);
  write(join(proj, 'docs/engineering/plans/token-plan.md'), TOK_V2);
  write(join(proj, 'docs/engineering/evidence/changed.md'), EV_NEW);
  write(join(proj, 'docs/engineering/tasks/交付-T2.md'), T2_V2);
  git(proj, ['add', '-A']);
  git(proj, ['commit', '-q', '-m', 'v2']);

  const probe = (rel, rev, marker) => {
    const r = runDetail(['get', `--root=${proj}`, `--doc=${docIdOf(rel, rev)}`, `--revision=${rev}`, `--locator=${rel}`]);
    return `exit=${r.status} ok=${r.j?.ok} code=${r.j?.error?.code ?? '-'} leaked=${r.stdout.includes(marker)}`;
  };
  // out-of-index fallback shapes (the bypass surface)
  row('P-EV-CURRENT evidence current via fallback', 'exit=1 ok=false code=evidence_metadata_only leaked=false',
    probe('docs/engineering/evidence/note.md', sha(EV_CURRENT), 'EVIDENCE-BODY-CURRENT'));
  row('P-EV-OLD evidence historical via fallback', 'exit=1 ok=false code=evidence_metadata_only leaked=false',
    probe('docs/engineering/evidence/changed.md', sha(EV_OLD), 'EVIDENCE-BODY-OLD'));
  row('P-TOK-OLD sensitive historical via fallback', 'exit=1 ok=false code=sensitive_path leaked=false',
    probe('docs/engineering/plans/token-plan.md', sha(TOK_V1), 'SECRET-TOKEN-BODY-V1'));
  // controls: indexed hits unchanged + admitted fallback still served
  const indexRun = spawnSync(process.execPath, [CLI, 'project-status', `--root=${proj}`, '--json'], { encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  const documents = JSON.parse(indexRun.stdout).projects[0].documents;
  const byRel = (rel) => documents.find((d) => d.relPath === rel);
  const evIdx = runDetail(['get', `--root=${proj}`, `--doc=${byRel('docs/engineering/evidence/note.md').docId}`]);
  row('N3 evidence indexed hit (unchanged)', `exit=1 code=evidence_metadata_only`, `exit=${evIdx.status} code=${evIdx.j?.error?.code}`);
  const tokIdx = runDetail(['get', `--root=${proj}`, `--doc=${byRel('docs/engineering/plans/token-plan.md').docId}`]);
  row('N4 sensitive indexed hit (unchanged)', `exit=1 code=sensitive_path`, `exit=${tokIdx.status} code=${tokIdx.j?.error?.code}`);
  const ctl = runDetail(['get', `--root=${proj}`, `--doc=${docIdOf('docs/engineering/tasks/交付-T2.md', sha(T2_V1))}`, `--revision=${sha(T2_V1)}`, '--locator=docs/engineering/tasks/交付-T2.md']);
  row('C1 admitted historical via fallback', 'exit=0 ok=true source=git', `exit=${ctl.status} ok=${ctl.j?.ok} source=${ctl.j?.source?.kind}`);
} finally {
  rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
}
console.log(failures === 0 ? 'RESULT: contract holds (all probes refused, control served)' : `RESULT: ${failures} probe(s) violated the contract`);
process.exit(failures === 0 ? 0 : 1);
