// A3: evidence one-level recursion, caps, hidden/symlink skips, id uniqueness; 132->144 baseline; current tree.
import { join } from 'node:path';
import { check, finish, sha256, write, symlink, rmrf, flowConfig, scan, REPO, WS } from './lib.mjs';
const CLI = REPO + '/src/cli.ts';

// --- synthetic recursion fixture (non-git: metadata scan only) ---
const root = join(WS, 'a3'); rmrf(root);
flowConfig(root, 'a3proj');
const E = 'docs/engineering/evidence';
write(join(root, E, 'top.md'), '# top\n');
write(join(root, E, 'child-note.md'), '# top child-note\n');
write(join(root, E, 'flat.json'), '{"kind":"evidence"}\n');
write(join(root, E, 'TASKX/child-note.md'), '# child same basename\n');
write(join(root, E, 'TASKX/second.md'), '# second\n');
write(join(root, E, 'TASKX/deep/grand.md'), '# two levels down\n');
write(join(root, E, 'TASKX/note.txt'), 'not md\n');
write(join(root, E, 'TASKX/note.json'), '{}\n');
write(join(root, E, '.hidden.md'), '# hidden\n');
write(join(root, E, 'TASKX/.hidden.md'), '# hidden child\n');
write(join(root, E, '.hiddendir/x.md'), '# hidden dir\n');
write(join(root, E, 'agent-runs.jsonl'), '{"schemaVersion":1}\n');
write(join(root, E, 'quota.jsonl'), '{}\n');
symlink(join(root, E, 'top.md'), join(root, E, 'link.md'));
symlink(join(root, E, 'TASKX'), join(root, E, 'LINKDIR'));
const env = scan(CLI, root);
const docs = env.projects[0].documents;
const ev = docs.filter((d) => d.category === 'evidence');
const paths = ev.map((d) => d.relPath).sort();
check('A3.one-level-children-enter', paths.includes(E + '/TASKX/child-note.md') && paths.includes(E + '/TASKX/second.md'), JSON.stringify(paths));
check('A3.two-levels-excluded', !paths.some((p) => p.includes('/deep/')));
check('A3.hidden-excluded', !paths.some((p) => p.split('/').pop().startsWith('.')) && !paths.some((p) => p.includes('.hiddendir')));
check('A3.subdir-only-md', !paths.some((p) => p.startsWith(E + '/TASKX/') && !p.endsWith('.md')));
check('A3.ledger-names-skipped', !paths.some((p) => p.endsWith('agent-runs.jsonl') || p.endsWith('quota.jsonl')));
check('A3.symlinks-skipped-named', !paths.some((p) => p.endsWith('link.md') || p.includes('LINKDIR')) && env.diagnostics.some((d) => d.code === 'symlink-skipped' && d.count >= 2),
  JSON.stringify(env.diagnostics.find((d) => d.code === 'symlink-skipped')));
const topChild = ev.find((d) => d.relPath === E + '/child-note.md');
const subChild = ev.find((d) => d.relPath === E + '/TASKX/child-note.md');
check('A3.same-basename-distinct-ids', !!topChild && !!subChild && topChild.docId !== subChild.docId, `${topChild?.docId} vs ${subChild?.docId}`);
check('A3.metadata-only-no-body', ev.every((d) => d.freshness.state === 'unknown' && d.freshness.value === null) && !JSON.stringify(env).includes('child same basename'));
// git-backed variant: the notRead reason must surface verbatim in freshness
import { initRepo, commitAll } from './lib.mjs';
const groot = join(WS, 'a3-git'); rmrf(groot);
initRepo(groot); flowConfig(groot, 'a3git');
write(join(groot, E, 'GITTASK/note.md'), '# git-backed evidence child\n');
commitAll(groot, 'base');
const gEnv = scan(CLI, groot);
const gDoc = gEnv.projects[0].documents.find((d) => d.relPath === E + '/GITTASK/note.md');
check('A3.git-backed-notread-reason', !!gDoc && gDoc.freshness.state === 'unknown' && /document content not read: evidence content is summarized, not opened/.test(String(gDoc.freshness.reason)), String(gDoc?.freshness.reason));
const ids = docs.map((d) => d.docId);
check('A3.fixture-ids-unique', new Set(ids).size === ids.length, `docs=${ids.length}`);

// --- shared 200 budget: 5 flat + 200 children requested -> cap at 200, visible scan-doc-cap ---
const bud = join(WS, 'a3-budget'); rmrf(bud);
flowConfig(bud, 'a3budget');
for (let i = 0; i < 5; i++) write(join(bud, E, `flat-${i}.md`), `# flat ${i}\n`);
for (let i = 0; i < 205; i++) write(join(bud, E, `BUD/${String(i).padStart(3, '0')}.md`), `# bud ${i}\n`);
const bEnv = scan(CLI, bud);
const bEv = bEnv.projects[0].documents.filter((d) => d.category === 'evidence');
const bCap = bEnv.diagnostics.find((d) => d.code === 'scan-doc-cap');
check('A3.budget-shared-200', bEv.length === 200, `evidence=${bEv.length}`);
check('A3.budget-cap-visible', bEnv.scan.truncated === true && !!bCap && /recursive level/.test(bCap.reason), bCap ? bCap.reason.slice(0, 100) : 'missing');

// --- 132 baseline: pre-FOLLOWUP CLI vs current CLI on the c662687 archive tree ---
const base = '/tmp/pf-aud2/base132';
const oldEnv = scan('/tmp/pf-aud2/old-followup/src/cli.ts', base);
const newEnv = scan(CLI, base);
const count = (e) => { const c = {}; for (const d of e.projects[0].documents) c[d.category] = (c[d.category] ?? 0) + 1; return c; };
const oldC = count(oldEnv), newC = count(newEnv);
const oldTotal = oldEnv.projects[0].documents.length, newTotal = newEnv.projects[0].documents.length;
check('A3.baseline-old-132', oldTotal === 132, JSON.stringify(oldC));
check('A3.baseline-new-144', newTotal === 144 && newC.evidence === 16 && oldC.evidence === 4, JSON.stringify(newC));
const oldPaths = new Set(oldEnv.projects[0].documents.map((d) => d.relPath));
const added = newEnv.projects[0].documents.filter((d) => !oldPaths.has(d.relPath));
check('A3.baseline-plus-12-all-evidence-children', added.length === 12 && added.every((d) => d.category === 'evidence' && /^docs\/engineering\/evidence\/[^/]+\/[^/]+\.md$/.test(d.relPath)),
  added.map((d) => d.relPath.replace('docs/engineering/evidence/', '')).join(','));
const removed = [...oldPaths].filter((p) => !newEnv.projects[0].documents.some((d) => d.relPath === p));
check('A3.baseline-removed-zero', removed.length === 0, JSON.stringify(removed));
const diagKey = (e) => JSON.stringify(e.diagnostics.map((d) => [d.code, d.count]).sort());
check('A3.baseline-diagnostics-identical', diagKey(oldEnv) === diagKey(newEnv), `old=${diagKey(oldEnv)} new=${diagKey(newEnv)}`);
const bIds = newEnv.projects[0].documents.map((d) => d.docId);
check('A3.baseline-ids-unique', new Set(bIds).size === bIds.length);

// --- current tree (this worktree, before audit artifacts are written) ---
const selfEnv = scan(CLI, REPO);
const selfDocs = selfEnv.projects[0].documents;
const selfIds = selfDocs.map((d) => d.docId);
const selfEv = selfDocs.filter((d) => d.category === 'evidence');
const selfCap = selfEnv.diagnostics.find((d) => d.code === 'scan-doc-cap');
console.log(`# current-tree: total=${selfDocs.length} categories=${JSON.stringify(count(selfEnv))} evidence=${selfEv.length} truncated=${selfEnv.scan.truncated}`);
check('A3.current-tree-ids-unique', new Set(selfIds).size === selfIds.length, `docs=${selfIds.length} unique=${new Set(selfIds).size}`);
check('A3.current-tree-count-around-411', selfDocs.length >= 400 && selfDocs.length <= 425, `total=${selfDocs.length}`);
check('A3.current-tree-cap-visible', selfEnv.scan.truncated === true && !!selfCap, selfCap ? selfCap.reason.slice(0, 110) : 'no cap');
check('A3.current-tree-evidence-capped-200', selfEv.length === 200, `evidence=${selfEv.length}`);
const baseNames = new Map();
for (const d of selfEv) { const b = d.relPath.split('/').pop(); baseNames.set(b, (baseNames.get(b) ?? 0) + 1); }
const dupNames = [...baseNames.entries()].filter(([, c]) => c > 1);
check('A3.current-tree-cross-dir-same-basename-coexist', dupNames.length > 0 && new Set(selfIds).size === selfIds.length, `shared basenames=${dupNames.length}`);
finish();
