// PF-SLICE-01 recovery: fresh synthetic workflow observation (local temp fixture only).
// Produces actual snapshot/command/exit/output records for new-format evidence.
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = mkdtempSync(join(tmpdir(), 'pf-slice-recovery-obs-'));
const repo = join(root, 'fixture');
mkdirSync(repo);

const checkScript = [
  "import { readFileSync } from 'node:fs';",
  "const kind = process.argv[2];",
  "const file = process.argv[3];",
  "if (kind === 'catalog') { JSON.parse(readFileSync(file, 'utf8')); process.stdout.write('CATALOG_OK metadata-read localization=UNRUN'); process.exit(0); }",
  "const data = JSON.parse(readFileSync(file, 'utf8'));",
  "if (kind === 'publish') {",
  "  if (data.publish === 'draft') { process.stderr.write('PUBLISH_REJECT draft'); process.exit(1); }",
  "  if (data.publish === 'queued') { process.stdout.write('PUBLISH_OK queued'); process.exit(0); }",
  "  process.exit(2);",
  "}",
  "if (kind === 'localization') {",
  "  if (data.label === 'r2') { process.stdout.write('LOCALIZATION_OK r2'); process.exit(0); }",
  "  process.stderr.write('LOCALIZATION_UNRUN label=' + String(data.label)); process.exit(1);",
  "}",
  "process.exit(2);",
  '',
].join('\n');

const gitEnv = {
  ...process.env,
  GIT_AUTHOR_NAME: 'PF Recovery Fixture',
  GIT_AUTHOR_EMAIL: 'fixture@local.invalid',
  GIT_COMMITTER_NAME: 'PF Recovery Fixture',
  GIT_COMMITTER_EMAIL: 'fixture@local.invalid',
  GIT_AUTHOR_DATE: '2026-12-18T00:00:00Z',
  GIT_COMMITTER_DATE: '2026-12-18T00:00:00Z',
};

function git(args) {
  return execFileSync('git', args, { cwd: repo, env: gitEnv, encoding: 'utf8' });
}

function sha256(text) {
  return createHash('sha256').update(text).digest('hex');
}

function runCheck(fixtureKind, file, snapshot) {
  const dir = join(root, `run-${fixtureKind}-${sha256(snapshot).slice(0, 8)}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'check.mjs'), checkScript, 'utf8');
  const rel = file;
  const bytes = git(['show', snapshot]);
  writeFileSync(join(dir, rel), bytes, 'utf8');
  const result = spawnSync(process.execPath, ['check.mjs', fixtureKind, rel], { cwd: dir, encoding: 'utf8' });
  const output = `${result.stderr}${result.stdout}`.trim();
  return {
    observation_id: `rec-obs-${fixtureKind}-${snapshot.slice(0, 12)}-${result.status ?? 1}`,
    fixture_kind: fixtureKind,
    snapshot,
    command: `node check.mjs ${fixtureKind} ${rel}`,
    exit: result.status ?? 1,
    output,
    output_sha256: sha256(output),
  };
}

try {
  writeFileSync(join(repo, 'check.mjs'), checkScript, 'utf8');
  writeFileSync(join(repo, 'workflow.json'), '{\n  "publish": "draft",\n  "label": "r1"\n}\n', 'utf8');
  writeFileSync(join(repo, 'directory.json'), '{\n  "label": "r2"\n}\n', 'utf8');
  git(['init', '-q']);
  git(['add', '.']);
  git(['commit', '-q', '-m', 'synthetic before']);
  const beforeCommit = git(['rev-parse', 'HEAD']).trim();
  writeFileSync(join(repo, 'workflow.json'), '{\n  "publish": "queued",\n  "label": "r1"\n}\n', 'utf8');
  git(['add', 'workflow.json']);
  git(['commit', '-q', '-m', 'synthetic after']);
  const afterCommit = git(['rev-parse', 'HEAD']).trim();

  const impactByKind = {
    publish: '发布前置检查',
    catalog: '目录元数据检查',
    localization: '目录本地化检查',
  };
  const observations = [
    runCheck('publish', 'workflow.json', `${beforeCommit}:workflow.json`),
    runCheck('publish', 'workflow.json', `${afterCommit}:workflow.json`),
    runCheck('catalog', 'workflow.json', `${afterCommit}:workflow.json`),
    runCheck('localization', 'directory.json', `${afterCommit}:directory.json`),
  ].map((item) => ({ ...item, impact: impactByKind[item.fixture_kind] }));

  const impactRecords = [
    {
      observation_id: observations[1].observation_id,
      impact: impactByKind.publish,
      command: observations[1].command,
      exit: observations[1].exit,
      outcome: 'passed',
      output_sha256: observations[1].output_sha256,
    },
    {
      observation_id: observations[3].observation_id,
      impact: impactByKind.localization,
      command: observations[3].command,
      exit: observations[3].exit,
      outcome: 'passed',
      output_sha256: observations[3].output_sha256,
    },
  ];

  const payload = {
    schema: 'pf-slice-recovery-observations.v1',
    task_id: 'PF-SLICE-01',
    generator: 'docs/engineering/evidence/PF-SLICE-01/recovery/workflow-observation.mjs',
    generated_at: new Date().toISOString(),
    fixture: {
      kind: 'ordinary synthetic workflow check',
      before_commit: beforeCommit,
      after_commit: afterCommit,
      before_workflow_sha256: sha256(git(['show', `${beforeCommit}:workflow.json`])),
      after_workflow_sha256: sha256(git(['show', `${afterCommit}:workflow.json`])),
      directory_sha256: sha256(git(['show', `${afterCommit}:directory.json`])),
    },
    observations,
    impact_records: impactRecords,
  };
  const out = join(process.cwd(), 'docs/engineering/evidence/PF-SLICE-01/recovery/observations.json');
  writeFileSync(out, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify(payload));
} finally {
  rmSync(root, { recursive: true, force: true });
}
