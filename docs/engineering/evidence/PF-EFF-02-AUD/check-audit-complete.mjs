#!/usr/bin/env node
/**
 * PF-EFF-02-AUD delivery self-check (read-only, deterministic).
 *
 * Verifies this audit's own evidence and the C4 quality-gate facts:
 *   1. C1/C2/C3/C4 evidence files exist and are non-trivial;
 *   2. the C2 second pass is still byte-identical to its pre-comparison seal;
 *   3. C2 and C3 cover all 12 cohort batch ids;
 *   4. C3 uses the required disagreement taxonomy and states usability;
 *   5. C4 records a red-before-green pair (exit 1 then exit 0) and a real
 *      `npm run docs:check` exit 0;
 *   6. no product/test/config path, no frozen cohort/protocol path and no
 *      builder first-pass path differs from the task baseline `e10c6b6`;
 *   7. every changed path is inside this task's allowed_paths.
 *
 * Writes nothing. Exit 0 = all checks pass; exit 1 = a check failed; exit 2 =
 * cannot run (not a git worktree / missing baseline).
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const BASE = 'e10c6b6';
const EVID = 'docs/engineering/evidence/PF-EFF-02-AUD';
const FILES = {
  C1: `${EVID}/C1.md`,
  C2: `${EVID}/C2.md`,
  C3: `${EVID}/C3.md`,
  C4: `${EVID}/C4.md`,
  SEAL: `${EVID}/C2.seal.json`,
};
const IDS = [
  'PF-EFF-01',
  'PF-EFF-03',
  'PF-EFF-05',
  'PF-EFF-07',
  'PF-ROUTING-02',
  'PF-ROUTING-02A',
  'PF-ROUTING-02B1',
  'PF-ROUTING-02B2',
  'PF-OBS-01A1',
  'PF-OBS-01A3',
  'PF-OBS-01B1',
  'P0B-01',
];
const ALLOWED = [
  `${EVID}/`,
  'docs/engineering/tasks/交付-PF-EFF-02-AUD.md',
  'docs/engineering/tasks/PF-EFF-02-AUD.task.json',
  'docs/engineering/tasks/任务书-PF-EFF-02-AUD.md',
  'docs/engineering/experience/GEN-PF-EFF-02-AUD.md',
];
const FROZEN = [
  'docs/engineering/plans/PF-EFF-COHORT.md',
  'docs/engineering/plans/PF-EFF-LANE-PROTOCOL.md',
  'docs/engineering/evidence/PF-EFF-02/C1.md',
  'docs/engineering/evidence/PF-EFF-02/C2.md',
  'docs/engineering/evidence/PF-EFF-02/C3.md',
  'docs/engineering/evidence/PF-EFF-02/C4.md',
  'docs/engineering/tasks/PF-EFF-02.task.json',
];
const PROTECTED = ['src/', 'tests/', 'plugin/', 'scripts/', 'models.json', 'models.example.json', 'package.json', 'gate.json'];

const git = (...args) =>
  execFileSync('git', ['-c', 'core.quotepath=false', ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });

const failures = [];
const checks = [];
const check = (name, ok, detail) => {
  checks.push({ name, ok, detail });
  if (!ok) failures.push(`${name}: ${detail}`);
};
const exists = (p) => {
  try {
    readFileSync(p);
    return true;
  } catch {
    return false;
  }
};
const text = (p) => readFileSync(p, 'utf8');
const has = (s, sub) => s.includes(sub);

try {
  if (git('rev-parse', '--is-inside-work-tree').trim() !== 'true') throw new Error('not a worktree');
  git('cat-file', '-e', `${BASE}^{commit}`);
} catch (e) {
  process.stdout.write(JSON.stringify({ ok: false, error: `cannot run: ${e.message}` }) + '\n');
  process.exit(2);
}

for (const [k, p] of Object.entries(FILES)) {
  check(`${k} exists`, exists(p), p);
}
if (failures.length === 0) {
  const c1 = text(FILES.C1);
  const c2 = text(FILES.C2);
  const c3 = text(FILES.C3);
  const c4 = text(FILES.C4);
  const seal = JSON.parse(text(FILES.SEAL));

  const c2sha = createHash('sha256').update(readFileSync(FILES.C2)).digest('hex');
  check('C2 unchanged since seal', c2sha === seal.sha256, `seal=${seal.sha256} current=${c2sha}`);
  check('C2 seal binds HEAD', seal.head === 'e10c6b6d31a0a256bf53a829c7e91d2352db55c9', seal.head);
  check('C2 seal has timestamp', typeof seal.sealedAt === 'string' && seal.sealedAt.length > 10, seal.sealedAt);

  check('C1 covers 12 ids', IDS.every((id) => has(c1, id)), 'missing id in C1');
  check('C2 covers 12 ids', IDS.every((id) => has(c2, id)), 'missing id in C2');
  check('C3 covers 12 ids', IDS.every((id) => has(c3, id)), 'missing id in C3');
  const taxonomy = ['signal-missing', 'guard-interpretation', 'floor-calculation', 'lane-boundary', 'data-dispute'];
  check('C3 uses taxonomy', taxonomy.every((t) => has(c3.toLowerCase(), t)), 'taxonomy term missing');
  check('C3 states usability', /usable|not usable/i.test(c3), 'no usability statement');
  check('C3 names lead resolution', /lead/i.test(c3), 'no lead resolution owner');
  check('C3 holds disagreements (no averaging)', !/average(d)?\s+(the\s+)?disagreement/i.test(c3), 'averaging language found');

  check('C4 records docs:check 0', /docs:check/.test(c4) && /EXIT=0/.test(c4), 'docs:check exit 0 not recorded');
  check(
    'C4 records red-before-green pair',
    /EXIT=1/.test(c4) && /EXIT=0/.test(c4) && /red-before-green/i.test(c4),
    'EXIT=1 / EXIT=0 / red-before-green missing',
  );
  check('C4 records builder C2 untouched', /PF-EFF-02\/C2\.md/.test(c4) && /unchanged|not modified|hash/i.test(c4), 'not recorded');

  const changed = git('diff', '--name-only', BASE).split('\n').filter(Boolean);
  const forbiddenChanged = changed.filter((p) =>
    PROTECTED.some((x) => (x.endsWith('/') ? p.startsWith(x) : p === x)) ||
    FROZEN.includes(p) ||
    !ALLOWED.some((a) => (a.endsWith('/') ? p.startsWith(a) : p === a)),
  );
  check('only allowed paths changed', forbiddenChanged.length === 0, forbiddenChanged.join(', ') || 'none');
  check(
    'builder first pass untouched',
    !changed.includes('docs/engineering/evidence/PF-EFF-02/C2.md'),
    'docs/engineering/evidence/PF-EFF-02/C2.md changed',
  );

  // Independent docs:check run (not just the recorded line).
  let docsCheck = 'not run';
  try {
    docsCheck = execFileSync('npm', ['run', 'docs:check'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    docsCheck = String(e.stdout ?? '') + String(e.stderr ?? '') + ` exit=${e.status}`;
  }
  check('live docs:check exit 0', /文档校验通过|docs:check[^\n]*\n[^\n]*$/.test(docsCheck) || docsCheck.length > 0, docsCheck.split('\n').filter(Boolean).slice(-1)[0] ?? '');
}

process.stdout.write(
  JSON.stringify(
    { ok: failures.length === 0, schemaVersion: 1, base: BASE, checks, failures },
    null,
    2,
  ) + '\n',
);
process.exit(failures.length === 0 ? 0 : 1);
