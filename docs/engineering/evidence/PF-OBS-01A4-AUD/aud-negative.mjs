#!/usr/bin/env node
/**
 * PF-OBS-01A4-AUD · independent negative matrix (A5) + exploratory policy probes.
 * Contract assertions (must hold) drive the exit code; exploratory probes only OBSERVE
 * and are reported as findings — they never modify the repository (fixtures in /tmp).
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const REPO = '/Applications/My_everything/dsh/project-flow-obs-a4-aud';
const CLI = join(REPO, 'src/cli.ts');
const DETAIL = join(REPO, 'plugin/observatory-detail.mjs');
const OUT = join(REPO, 'docs/engineering/evidence/PF-OBS-01A4-AUD/raw');
const sha = (t) => createHash('sha256').update(t, 'utf8').digest('hex');
const docIdOf = (relPath, rev) => 'doc-' + sha(relPath + '#' + rev).slice(0, 10);
const results = [];
function assertC(name, ok, fact) { results.push({ kind: 'contract', name, ok: !!ok, fact }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${fact ? ' :: ' + String(fact).slice(0, 240) : ''}`); }
function observe(name, fact) { results.push({ kind: 'probe', name, fact }); console.log(`OBSERVED ${name} :: ${String(fact).slice(0, 300)}`); }

function runDetail(args, env = {}) {
  const r = spawnSync(process.execPath, [DETAIL, ...args], { cwd: REPO, encoding: 'utf8', timeout: 120000, env: { ...process.env, PROJECT_FLOW_CLI: CLI, NO_COLOR: '1', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0', ...env } });
  let j = null; try { j = JSON.parse(r.stdout); } catch {}
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '', j };
}
function runIndex(root) {
  const r = spawnSync(process.execPath, [CLI, 'project-status', `--root=${root}`, '--json', '--limit=100'], { cwd: REPO, encoding: 'utf8', timeout: 120000, env: { ...process.env, NO_COLOR: '1' } });
  return { status: r.status, j: JSON.parse(r.stdout), stderr: r.stderr };
}
function git(cwd, args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' } });
  if (r.status !== 0) throw new Error('git ' + args.join(' ') + ': ' + r.stderr);
  return r.stdout;
}
function write(p, text) { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, text, 'utf8'); }
function makeProj(dir) {
  write(join(dir, '.flow.json'), JSON.stringify({ project: dir.split('/').pop(), kit: { path: '/kit', version: 'v4.6' } }));
  git(dir, ['init', '-q', '-b', 'main']);
  git(dir, ['config', 'user.email', 'aud@example.invalid']);
  git(dir, ['config', 'user.name', 'aud']);
}
const fm = (title) => ['---', `title: ${title}`, 'doc_type: plan', 'status: ACTIVE', 'owner: t', 'last_verified: 2026-12-01', 'verified_against: HEAD', '---', ''].join('\n');
const noStack = (r) => !/^\s+at\s/m.test(r.stdout) && !/^\s+at\s/m.test(r.stderr);

const tmp = mkdtempSync(join(tmpdir(), 'aud-a4-neg-'));
try {
  // ------------------------------------------------------------- F1: policy probes
  const proj = join(tmp, 'p1');
  const P1_V1 = fm('P1') + '# P1\n\nfirst step\n';
  const P1_V2 = P1_V1.replace('first step', 'first step (v2)');
  const TOK_V1 = '# token plan\nSECRET-TOKEN-BODY-V1 nothing to load\n';
  const TOK_V2 = '# token plan\nSECRET-TOKEN-BODY-V2 rotated\n';
  const EV_CURRENT = '# evidence note\nEVIDENCE-BODY-CURRENT should be metadata-only\n';
  const EV_OLD = '# evidence changed\nEVIDENCE-BODY-OLD historical\n';
  const EV_NEW = '# evidence changed\nEVIDENCE-BODY-NEW current\n';
  write(join(proj, 'docs/engineering/plans/P1.md'), P1_V1);
  write(join(proj, 'docs/engineering/plans/token-plan.md'), TOK_V1);
  write(join(proj, 'docs/engineering/evidence/note.md'), EV_CURRENT);
  write(join(proj, 'docs/engineering/evidence/changed.md'), EV_OLD);
  makeProj(proj);
  git(proj, ['add', '-A']); git(proj, ['commit', '-q', '-m', 'v1']);
  write(join(proj, 'docs/engineering/plans/P1.md'), P1_V2);
  write(join(proj, 'docs/engineering/plans/token-plan.md'), TOK_V2);
  write(join(proj, 'docs/engineering/evidence/changed.md'), EV_NEW);
  git(proj, ['add', '-A']); git(proj, ['commit', '-q', '-m', 'v2']);
  const idx = runIndex(proj);
  assertC('F1.index ok', idx.status === 0 && idx.j.ok === true, `snapshot=${idx.j.snapshotId}`);
  const docs = idx.j.projects[0].documents;
  const docBy = (rel) => docs.find((d) => d.relPath === rel);
  const root = [`--root=${proj}`];

  // controls (hit branch) — must hold
  const evIdx = docBy('docs/engineering/evidence/note.md');
  const c1 = runDetail(['get', ...root, `--doc=${evIdx.docId}`]);
  assertC('N3 evidence current indexed docId → evidence_metadata_only exit1', c1.status === 1 && c1.j?.error?.code === 'evidence_metadata_only' && !c1.stdout.includes('EVIDENCE-BODY-CURRENT'), `code=${c1.j?.error?.code}`);
  const tokIdx = docBy('docs/engineering/plans/token-plan.md');
  const c2 = runDetail(['get', ...root, `--doc=${tokIdx.docId}`]);
  assertC('N4 sensitive current indexed docId → sensitive_path exit1', c2.status === 1 && c2.j?.error?.code === 'sensitive_path' && !c2.stdout.includes('SECRET-TOKEN-BODY-V2'), `code=${c2.j?.error?.code}`);
  const p1Idx = docBy('docs/engineering/plans/P1.md');
  const revV1 = sha(P1_V1);
  const c3 = runDetail(['get', ...root, `--doc=${docIdOf('docs/engineering/plans/P1.md', revV1)}`, `--revision=${revV1}`, '--locator=docs/engineering/plans/P1.md']);
  assertC('N5 plans old revision locatable (D5 control) exit0', c3.status === 0 && c3.j?.body === P1_V1 && c3.j?.source?.kind === 'git', `exit=${c3.status}`);
  const ghost = sha('never-committed-content-xyz');
  const c4 = runDetail(['get', ...root, `--doc=${docIdOf('docs/engineering/plans/P1.md', ghost)}`, `--revision=${ghost}`, '--locator=docs/engineering/plans/P1.md']);
  assertC('N6 ghost revision → revision_unlocatable exit1', c4.status === 1 && c4.j?.error?.code === 'revision_unlocatable', `code=${c4.j?.error?.code}`);
  const c5 = runDetail(['get', ...root, `--doc=${docIdOf('docs/engineering/plans/OTHER.md', revV1)}`, `--revision=${revV1}`, '--locator=docs/engineering/plans/P1.md']);
  assertC('N7 tampered docId formula → docid_mismatch exit1', c5.status === 1 && c5.j?.error?.code === 'docid_mismatch', `code=${c5.j?.error?.code}`);
  const c6 = runDetail(['get', ...root, `--doc=${docIdOf('docs/engineering/plans/../../.flow.json', revV1)}`, `--revision=${revV1}`, '--locator=docs/engineering/plans/../../.flow.json']);
  assertC('N8 escaping locator path → not_indexed exit1', c6.status === 1 && c6.j?.error?.code === 'not_indexed', `code=${c6.j?.error?.code}`);
  const c7 = runDetail(['get', ...root, '--doc=doc-0000000000']);
  assertC('N10 unindexed docId (no rev/locator) → not_indexed exit1', c7.status === 1 && c7.j?.error?.code === 'not_indexed', `code=${c7.j?.error?.code}`);

  // exploratory: out-of-index branch has no policyGate in code — probe evidence + sensitive
  const evRev = sha(EV_CURRENT);
  const p2 = runDetail(['get', ...root, `--doc=${docIdOf('docs/engineering/evidence/note.md', evRev)}`, `--revision=${evRev}`, '--locator=docs/engineering/evidence/note.md']);
  observe('P-EV-CURRENT evidence CURRENT body via out-of-index (relPath,revision)', `exit=${p2.status} ok=${p2.j?.ok} code=${p2.j?.error?.code ?? '-'} bodyLeaked=${p2.stdout.includes('EVIDENCE-BODY-CURRENT')} category=${p2.j?.document?.category}`);
  const evOldRev = sha(EV_OLD);
  const p3 = runDetail(['get', ...root, `--doc=${docIdOf('docs/engineering/evidence/changed.md', evOldRev)}`, `--revision=${evOldRev}`, '--locator=docs/engineering/evidence/changed.md']);
  observe('P-EV-OLD evidence HISTORICAL body via out-of-index', `exit=${p3.status} ok=${p3.j?.ok} code=${p3.j?.error?.code ?? '-'} bodyLeaked=${p3.stdout.includes('EVIDENCE-BODY-OLD')} category=${p3.j?.document?.category}`);
  const tokOldRev = sha(TOK_V1);
  const p4 = runDetail(['get', ...root, `--doc=${docIdOf('docs/engineering/plans/token-plan.md', tokOldRev)}`, `--revision=${tokOldRev}`, '--locator=docs/engineering/plans/token-plan.md']);
  observe('P-TOK-OLD sensitive-named HISTORICAL body via out-of-index', `exit=${p4.status} ok=${p4.j?.ok} code=${p4.j?.error?.code ?? '-'} bodyLeaked=${p4.stdout.includes('SECRET-TOKEN-BODY-V1')} category=${p4.j?.document?.category}`);
  results.push({ kind: 'probe-raw', name: 'P-EV-CURRENT', envelope: p2.j ? { ...p2.j, body: p2.j.body ? '<' + Buffer.byteLength(p2.j.body) + ' bytes>' : undefined } : null, exit: p2.status });
  results.push({ kind: 'probe-raw', name: 'P-EV-OLD', envelope: p3.j ? { ...p3.j, body: p3.j.body ? '<' + Buffer.byteLength(p3.j.body) + ' bytes>' : undefined } : null, exit: p3.status });
  results.push({ kind: 'probe-raw', name: 'P-TOK-OLD', envelope: p4.j ? { ...p4.j, body: p4.j.body ? '<' + Buffer.byteLength(p4.j.body) + ' bytes>' : undefined } : null, exit: p4.status });

  // ------------------------------------------------------------- F2: symlink escape
  const proj2 = join(tmp, 'p2');
  const outside = join(tmp, 'outside');
  write(join(outside, 'secret-target.md'), 'TOP-SECRET-OUT-OF-ROOT-FILE\n');
  write(join(outside, 'dir', 'secret2.md'), 'TOP-SECRET-OUT-OF-ROOT-DIR\n');
  write(join(proj2, 'docs/engineering/plans/real.md'), fm('real') + '# real\nsafe body\n');
  makeProj(proj2);
  git(proj2, ['add', '-A']); git(proj2, ['commit', '-q', '-m', 'base']);
  symlinkSync(join(outside, 'secret-target.md'), join(proj2, 'docs/engineering/plans/link.md'));
  symlinkSync(join(outside, 'dir'), join(proj2, 'docs/engineering/plans/escdir'));
  const idx2 = runIndex(proj2);
  const docs2 = idx2.j.projects[0].documents;
  const symDiag = (idx2.j.diagnostics ?? []).filter((d) => d.code === 'symlink-skipped');
  assertC('N9a symlinked file+dir never indexed', !docs2.some((d) => d.relPath.includes('link.md') || d.relPath.includes('escdir')) && symDiag.length > 0, `symlink-skipped=${symDiag.map((d) => d.count).join(',')}`);
  const allOut = JSON.stringify(idx2.j);
  assertC('N9b out-of-root secret never appears in index', !allOut.includes('TOP-SECRET-OUT-OF-ROOT'), '');
  const realDoc = docs2.find((d) => d.relPath === 'docs/engineering/plans/real.md');
  const realEv = (idx2.j.evidence ?? []).find((e) => e.docId === realDoc.docId);
  const r2 = runDetail(['get', `--root=${proj2}`, `--doc=${realDoc.docId}`]);
  assertC('N9c normal doc still served; no secret in detail output', r2.status === 0 && !r2.stdout.includes('TOP-SECRET-OUT-OF-ROOT'), `exit=${r2.status}`);
  // direct traversal attempt through locator on an indexed path
  const r3 = runDetail(['get', `--root=${proj2}`, `--doc=${realDoc.docId}`, '--locator=docs/engineering/plans/../../../outside/secret-target.md']);
  assertC('N9d tampered escaping locator on indexed doc → locator_mismatch', r3.status === 1 && r3.j?.error?.code === 'locator_mismatch' && !r3.stdout.includes('TOP-SECRET'), `code=${r3.j?.error?.code}`);

  // ------------------------------------------------------------- F3: pagination / cursor
  const ws = join(tmp, 'ws');
  for (const name of ['qa', 'qb']) {
    const pd = join(ws, name);
    write(join(pd, 'docs/engineering/plans/P.md'), fm(name) + `# ${name}\nbody ${name}\n`);
    makeProj(pd);
    git(pd, ['add', '-A']); git(pd, ['commit', '-q', '-m', 'base']);
  }
  const pg1 = spawnSync(process.execPath, [CLI, 'project-status', `--root=${ws}`, '--json', '--limit=1'], { cwd: REPO, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  const pg1j = JSON.parse(pg1.stdout);
  assertC('N12a limit=1 returns page1 + nextCursor', pg1.status === 0 && pg1j.projects.length === 1 && typeof pg1j.nextCursor === 'string', `projects=${pg1j.projects.length}`);
  const pg2 = spawnSync(process.execPath, [CLI, 'project-status', `--root=${ws}`, '--json', '--limit=1', `--cursor=${pg1j.nextCursor}`], { cwd: REPO, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  const pg2j = JSON.parse(pg2.stdout);
  assertC('N12b cursor continues to page2 (different project, same snapshot)', pg2.status === 0 && pg2j.projects.length === 1 && pg2j.projects[0].projectId !== pg1j.projects[0].projectId && pg2j.snapshotId === pg1j.snapshotId, `p1=${pg1j.projects[0].projectId} p2=${pg2j.projects[0].projectId}`);
  const offCursor = Buffer.from(JSON.stringify({ v: 1, snapshotId: pg1j.snapshotId, offset: 99 }), 'utf8').toString('base64url');
  const pg3 = spawnSync(process.execPath, [CLI, 'project-status', `--root=${ws}`, '--json', '--limit=1', `--cursor=${offCursor}`], { cwd: REPO, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  let pg3j = null; try { pg3j = JSON.parse(pg3.stdout); } catch {}
  observe('N12c out-of-range offset cursor (offset=99, 2 projects)', `exit=${pg3.status} ok=${pg3j?.ok} projects=${pg3j?.projects?.length} error=${pg3j?.error?.code ?? '-'}`);
  const negOffset = Buffer.from(JSON.stringify({ v: 1, snapshotId: pg1j.snapshotId, offset: -1 }), 'utf8').toString('base64url');
  const pg4 = spawnSync(process.execPath, [CLI, 'project-status', `--root=${ws}`, '--json', `--cursor=${negOffset}`], { cwd: REPO, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  let pg4j = null; try { pg4j = JSON.parse(pg4.stdout); } catch {}
  assertC('N12d negative offset cursor refused exit2', pg4.status === 2 && pg4j?.ok === false, `exit=${pg4.status} code=${pg4j?.error?.code}`);
  write(join(ws, 'qb/docs/engineering/plans/P.md'), fm('qb') + '# qb\nbody qb CHANGED\n');
  const pg5 = spawnSync(process.execPath, [CLI, 'project-status', `--root=${ws}`, '--json', '--limit=1', `--cursor=${pg1j.nextCursor}`], { cwd: REPO, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  let pg5j = null; try { pg5j = JSON.parse(pg5.stdout); } catch {}
  assertC('N12e cross-snapshot cursor refused exit2', pg5.status === 2 && pg5j?.ok === false && /different snapshot/.test(pg5j?.error?.message ?? ''), `exit=${pg5.status}`);
  const pg6 = spawnSync(process.execPath, [CLI, 'project-status', `--root=${ws}`, '--json', '--limit=0'], { cwd: REPO, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  let pg6j = null; try { pg6j = JSON.parse(pg6.stdout); } catch {}
  assertC('N12f limit=0 refused exit2', pg6.status === 2 && pg6j?.ok === false, `exit=${pg6.status} code=${pg6j?.error?.code}`);

  // ------------------------------------------------------------- CLI input matrix (real repo root; exit 2, no stack)
  const cases = [
    ['no root (env cleared)', ['get', '--doc=doc-0000000000'], { FLOW_PROJECT_STATUS_ROOTS: '' }],
    ['traversal doc', ['get', `--root=${REPO}`, '--doc=../../etc/passwd'], {}],
    ['malformed doc', ['get', `--root=${REPO}`, '--doc=doc-ZZZ'], {}],
    ['unknown flag', ['get', `--root=${REPO}`, '--doc=doc-0000000000', '--bogus=1'], {}],
    ['duplicate doc', ['get', `--root=${REPO}`, '--doc=doc-0000000000', '--doc=doc-0000000001'], {}],
    ['bad revision', ['get', `--root=${REPO}`, '--doc=doc-0000000000', '--revision=xyz'], {}],
    ['bad snapshot-id', ['get', `--root=${REPO}`, '--doc=doc-0000000000', '--snapshot-id=123'], {}],
    ['root is a file', ['get', `--root=${join(REPO, 'package.json')}`, '--doc=doc-0000000000'], {}],
    ['root missing', ['get', `--root=${join(tmp, 'no-such-dir')}`, '--doc=doc-0000000000'], {}],
    ['unknown subcommand', ['bogus'], {}],
    ['locator control char', ['get', `--root=${REPO}`, '--doc=doc-0000000000', '--locator=a' + String.fromCharCode(1) + 'b'], {}],
    ['empty locator', ['get', `--root=${REPO}`, '--doc=doc-0000000000', '--locator='], {}],
    ['missing doc', ['get', `--root=${REPO}`], {}],
  ];
  for (const [name, args, env] of cases) {
    const r = runDetail(args, env);
    assertC(`N11 CLI exit2 no-stack: ${name}`, r.status === 2 && r.j?.ok === false && r.j?.error?.code === 'input' && noStack(r), `exit=${r.status} code=${r.j?.error?.code}`);
  }

  // ------------------------------------------------------------- oversized doc → not_readable
  const big = fm('big') + '# big\n' + 'x'.repeat(1024 * 1024 + 2048) + '\n';
  write(join(proj, 'docs/engineering/plans/big.md'), big);
  git(proj, ['add', '-A']); git(proj, ['commit', '-q', '-m', 'big']);
  const idxBig = runIndex(proj);
  const bigDoc = idxBig.j.projects[0].documents.find((d) => d.relPath === 'docs/engineering/plans/big.md');
  const bigR = runDetail(['get', ...root, `--doc=${bigDoc.docId}`]);
  assertC('N13 oversized indexed doc → not_readable exit1 (no body)', bigR.status === 1 && bigR.j?.error?.code === 'not_readable' && !bigR.stdout.includes('xxxx'), `code=${bigR.j?.error?.code}`);

  writeFileSync(join(OUT, 'aud-negative-transcript.json'), JSON.stringify({ results }, null, 2));
} finally {
  rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
}
const failed = results.filter((r) => r.kind === 'contract' && !r.ok);
const probes = results.filter((r) => r.kind === 'probe');
console.log(`\nSUMMARY contract: ${results.filter((r) => r.kind === 'contract').length - failed.length}/${results.filter((r) => r.kind === 'contract').length} pass; probes observed: ${probes.length}`);
process.exit(failed.length === 0 ? 0 : 1);
