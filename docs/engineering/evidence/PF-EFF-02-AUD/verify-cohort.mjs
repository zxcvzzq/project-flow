#!/usr/bin/env node
/**
 * PF-EFF-02-AUD C1 cohort verifier (read-only).
 *
 * Re-derives the 12-batch cohort facts from git and the committed tree instead
 * of trusting docs/engineering/evidence/PF-EFF-02/C1.md. For every included
 * batch it checks:
 *   - each claimed commit exists and is a real commit;
 *   - the receipt file exists in the committed tree at HEAD;
 *   - the decision/review file exists at HEAD and carries a verdict;
 *   - the git commit date equals the manifest date;
 *   - the risk label equals the task package risk (or the review/receipt risk
 *     for batches that have no .task.json).
 *
 * It also reports where the manifest's single "delivery commit" does not
 * contain the receipt (protocol §1.1(2) wants implementation+receipt in a
 * commit), and which commit actually added the receipt.
 *
 * Writes nothing. Exit 0 = every inclusion fact reproduced (warnings still
 * printed); exit 1 = a hard inclusion fact failed; exit 2 = bad environment.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const git = (...args) =>
  execFileSync('git', ['-c', 'core.quotepath=false', ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });

const ROWS = [
  {
    id: 'PF-EFF-01',
    commits: ['2350eb0'],
    receipt: 'docs/engineering/tasks/交付-PF-EFF-01.md',
    decision: 'docs/engineering/review/PF-EFF-01-FIX-DECISION-2026-12-04.md',
    date: '2026-12-04',
    risk: 'L2',
    riskFrom: 'task',
    sample: ['docs/engineering/plans/PF-EFF-LANE-PROTOCOL.md', 'tests/fixtures/pf-eff-lane/lane-rules.json'],
  },
  {
    id: 'PF-EFF-03',
    commits: ['ba6785b'],
    receipt: 'docs/engineering/tasks/交付-PF-EFF-03.md',
    decision: 'docs/engineering/review/PF-EFF-03-DECISION-2026-12-04.md',
    date: '2026-12-04',
    risk: 'L2',
    riskFrom: 'task',
    sample: ['src/core/glob.ts', 'src/core/rules.ts'],
  },
  {
    id: 'PF-EFF-05',
    commits: ['9351465'],
    receipt: 'docs/engineering/tasks/交付-PF-EFF-05.md',
    decision: 'docs/engineering/review/PF-EFF-05-FIX-DECISION-2026-12-04.md',
    date: '2026-12-04',
    risk: 'L2',
    riskFrom: 'task',
    sample: ['src/core/receipt.ts', 'src/commands/check-return.ts'],
  },
  {
    id: 'PF-EFF-07',
    commits: ['8e1ad71'],
    receipt: 'docs/engineering/tasks/交付-PF-EFF-07.md',
    decision: 'docs/engineering/review/PF-EFF-07-DECISION-2026-12-04.md',
    date: '2026-12-04',
    risk: 'L2',
    riskFrom: 'task',
    sample: ['tests/fixtures/pf-eff-calibration/manifest.json', 'docs/engineering/plans/PF-EFF-CALIBRATION.md'],
  },
  {
    id: 'PF-ROUTING-02',
    commits: ['bca8e90'],
    receipt: 'docs/engineering/tasks/交付-PF-ROUTING-02.md',
    decision: 'docs/engineering/review/审查-PF-ROUTING-02-2026-12-03.md',
    date: '2026-12-03',
    risk: 'L1',
    riskFrom: 'task',
    sample: ['src/core/model-routing.ts', 'models.example.json'],
  },
  {
    id: 'PF-ROUTING-02A',
    commits: ['9394cb9'],
    receipt: 'docs/engineering/tasks/交付-PF-ROUTING-02A.md',
    decision: 'docs/engineering/review/审查-PF-ROUTING-02A-2026-12-03.md',
    date: '2026-12-03',
    risk: 'L1',
    riskFrom: 'task',
    sample: ['src/core/delivery.ts', 'src/commands/run.ts'],
  },
  {
    id: 'PF-ROUTING-02B1',
    commits: ['35af192', 'eac76a8'],
    receipt: 'docs/engineering/tasks/交付-PF-ROUTING-02B1.md',
    decision: 'docs/engineering/review/审查-PF-ROUTING-02B1-2026-12-04.md',
    date: '2026-12-04',
    risk: 'L2',
    riskFrom: 'task',
    sample: ['src/commands/job-supervisor.ts', 'tests/job-supervisor.test.ts'],
  },
  {
    id: 'PF-ROUTING-02B2',
    commits: ['a2d9c75', '012b28f'],
    receipt: 'docs/engineering/tasks/交付-PF-ROUTING-02B2.md',
    decision: 'docs/engineering/review/审查-PF-ROUTING-02B2-2026-12-04.md',
    date: '2026-12-04',
    risk: 'L2',
    riskFrom: 'task',
    sample: ['src/core/job-journal.ts', 'tests/job-journal.test.ts'],
  },
  {
    id: 'PF-OBS-01A1',
    commits: ['eae3c41', 'dd03709'],
    receipt: 'docs/engineering/tasks/交付-PF-OBS-01A1.md',
    decision: 'docs/engineering/review/审查-PF-OBS-01A1-2026-12-04.md',
    date: '2026-12-04',
    risk: 'L2',
    riskFrom: 'task',
    sample: ['src/core/project-status.ts', 'tests/fixtures/project-status/golden.json'],
  },
  {
    id: 'PF-OBS-01A3',
    commits: ['637d7f1'],
    receipt: 'docs/engineering/tasks/交付-PF-OBS-01A3.md',
    decision: 'docs/engineering/review/审查-PF-OBS-01A3-2026-12-04.md',
    date: '2026-12-04',
    risk: 'L2',
    riskFrom: 'task',
    sample: ['src/core/project-status.ts'],
  },
  {
    id: 'PF-OBS-01B1',
    commits: ['867173b', '0a4a6e7'],
    receipt: 'docs/engineering/tasks/交付-PF-OBS-01B1.md',
    decision: 'docs/engineering/review/审查-PF-OBS-01B1-2026-12-04.md',
    date: '2026-12-04',
    risk: 'L2',
    riskFrom: 'task',
    sample: ['src/commands/scorecard.ts', 'plugin/mcp-server.mjs'],
  },
  {
    id: 'P0B-01',
    commits: ['f807d5d'],
    receipt: 'docs/engineering/tasks/交付-P0B-01-check-return.md',
    decision: 'docs/engineering/review/审查-P0B-2026-10-24.md',
    date: '2026-10-24',
    risk: 'L2',
    riskFrom: 'review',
    sample: ['src/commands/check-return.ts', 'src/core/rules.ts'],
  },
];

const existsInHead = (path) => {
  try {
    git('cat-file', '-e', `HEAD:${path}`);
    return true;
  } catch {
    return false;
  }
};
const commitExists = (sha) => {
  try {
    git('cat-file', '-e', `${sha}^{commit}`);
    return true;
  } catch {
    return false;
  }
};
const commitDate = (sha) => git('show', '-s', '--format=%ad', '--date=short', sha).trim();
const commitHasPath = (sha, path) => {
  try {
    git('cat-file', '-e', `${sha}:${path}`);
    return true;
  } catch {
    return false;
  }
};
const changedFilesCache = new Map();
const changedFiles = (sha) => {
  if (!changedFilesCache.has(sha)) {
    changedFilesCache.set(
      sha,
      new Set(git('show', '--pretty=format:', '--name-only', sha).split('\n').filter(Boolean)),
    );
  }
  return changedFilesCache.get(sha);
};
const changedInAny = (commits, path) => commits.some((sha) => commitExists(sha) && changedFiles(sha).has(path));
const firstAdd = (path) => {
  try {
    return git('log', '--diff-filter=A', '--format=%h', '--', path).trim().split('\n').filter(Boolean).at(-1) ?? null;
  } catch {
    return null;
  }
};
const verdict = (path) => {
  const text = readFileSync(path, 'utf8');
  // Prefer the declared verdict (front-matter status or the first 裁决 line),
  // not any later mention of the opposite verdict in the body.
  const declared =
    /^status:\s*(\S+)/m.exec(text)?.[1] ?? /^-\s*裁决[：:]\s*(\S+)/m.exec(text)?.[1] ?? '';
  if (declared.includes('CHANGES_REQUESTED')) return 'CHANGES_REQUESTED';
  if (declared.includes('ACCEPTED')) return 'ACCEPTED';
  return `NO_VERDICT(${declared || 'none'})`;
};
const riskOf = (row) => {
  if (row.riskFrom === 'task') {
    const pkg = `docs/engineering/tasks/${row.id}.task.json`;
    if (!existsSync(pkg)) return `MISSING_TASK(${pkg})`;
    return JSON.parse(readFileSync(pkg, 'utf8')).risk ?? 'MISSING_RISK';
  }
  const text = readFileSync(row.decision, 'utf8');
  const m = /^risk:\s*(\S+)/m.exec(text);
  return m ? m[1] : 'MISSING_RISK';
};

if (git('rev-parse', '--is-inside-work-tree').trim() !== 'true') {
  process.stdout.write(JSON.stringify({ ok: false, error: 'not a git worktree' }) + '\n');
  process.exit(2);
}

let hardFailures = 0;
const warnings = [];
const rows = [];

for (const row of ROWS) {
  const problems = [];
  for (const sha of row.commits) {
    if (!commitExists(sha)) problems.push(`missing commit ${sha}`);
  }
  const receiptInHead = existsInHead(row.receipt);
  if (!receiptInHead) problems.push(`receipt missing at HEAD: ${row.receipt}`);
  const decisionInHead = existsInHead(row.decision);
  if (!decisionInHead) problems.push(`decision missing at HEAD: ${row.decision}`);
  const decisionVerdict = decisionInHead ? verdict(row.decision) : 'NO_FILE';
  if (!['ACCEPTED', 'CHANGES_REQUESTED'].includes(decisionVerdict)) {
    problems.push(`decision has no ACCEPTED/CHANGES_REQUESTED: ${decisionVerdict}`);
  }
  const dates = row.commits.map((sha) => (commitExists(sha) ? commitDate(sha) : 'MISSING'));
  const dateOk = dates.every((d) => d === row.date);
  if (!dateOk) problems.push(`commit dates ${JSON.stringify(dates)} != manifest ${row.date}`);
  const risk = riskOf(row);
  const riskOk = risk === row.risk;
  if (!riskOk) problems.push(`risk ${risk} != manifest ${row.risk}`);

  // Does the manifest's own commit set contain the receipt (protocol §1.1(2))?
  const receiptInListedCommit = row.commits.some((sha) => commitExists(sha) && commitHasPath(sha, row.receipt));
  if (!receiptInListedCommit) {
    warnings.push(
      `${row.id}: none of the manifest commits ${row.commits.join('+')} contains the receipt; first-add commit is ${firstAdd(row.receipt)}`,
    );
  }
  // Is the implementation actually in the listed commit(s)?
  const sampleMissing = row.sample.filter((p) => !changedInAny(row.commits, p));
  if (sampleMissing.length > 0) {
    warnings.push(
      `${row.id}: listed commit(s) ${row.commits.join('+')} do not change sampled implementation file(s) ${sampleMissing.join(', ')}`,
    );
  }

  if (problems.length > 0) hardFailures += 1;
  rows.push({
    id: row.id,
    commits: row.commits,
    date: row.date,
    dates,
    risk: row.risk,
    riskFrom: row.riskFrom,
    actualRisk: risk,
    receiptInHead,
    receiptInListedCommit,
    receiptFirstAdd: firstAdd(row.receipt),
    decisionInHead,
    decisionVerdict,
    sampleFilesPresent: sampleMissing.length === 0,
    problems,
  });
}

process.stdout.write(
  JSON.stringify(
    {
      ok: hardFailures === 0,
      schemaVersion: 1,
      included: rows.length,
      hardFailures,
      warnings,
      rows,
    },
    null,
    2,
  ) + '\n',
);
process.exit(hardFailures === 0 ? 0 : 1);
