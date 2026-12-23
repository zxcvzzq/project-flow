
// Independent offline dual-seat fixture for AUD-C2/C3.
// Usage: node fixture-c2.cjs --cli=<root> --role=auditor|reviewer --readonly=1|0 --estimate=0|1 --label=<name> [--cli-cwd-extra]
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const os = require('node:os');
const crypto = require('node:crypto');

const argv = Object.fromEntries(process.argv.slice(2).map(a => {
  const m = a.match(/^--([^=]+)=(.*)$/); return m ? [m[1], m[2]] : [a.replace(/^--/, ''), '1'];
}));
const cliRoot = argv.cli;
const role = argv.role || 'auditor';
const readOnly = argv.readonly !== '0';
const estimate = argv.estimate === '1';
const mixed = argv.mixed === '1';
const fallback = argv.fallback === '1';
const label = argv.label || 'run';
const baseOut = '/private/tmp/aud-rew-01/fixtures';
const root = fs.mkdtempSync(path.join(baseOut, label + '-'));

const GIT_ENV = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_ASKPASS: 'true', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' };
delete GIT_ENV.GIT_DIR; delete GIT_ENV.GIT_WORK_TREE;
function git(cwd, a) { return cp.execFileSync('git', a, { cwd, encoding: 'utf8', env: GIT_ENV }).trim(); }
function write(p, s) { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); }
function sha256(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }

// seed repo
const seed = path.join(root, 'seed'); fs.mkdirSync(seed);
git(seed, ['init', '--quiet']); git(seed, ['config', 'user.name', 'Fixture']); git(seed, ['config', 'user.email', 'fixture@example.invalid']);
write(path.join(seed, 'README.md'), 'seed repository\n');
write(path.join(seed, 'src', 'feature.ts'), 'export const feature = 1;\n');
write(path.join(seed, '.gitignore'), 'node_modules\n');
git(seed, ['add', '-A']); git(seed, ['commit', '--quiet', '-m', 'seed baseline']);
const baseSha = git(seed, ['rev-parse', 'HEAD']);

const builderDir = path.join(root, 'builder'); const reviewerDir = path.join(root, 'reviewer');
git(root, ['clone', '--quiet', '--no-local', '--no-hardlinks', seed, builderDir]);
// reviewer.workdir must not exist yet: dual-seat clones it itself.
git(builderDir, ['config', 'user.name', 'Fixture']); git(builderDir, ['config', 'user.email', 'fixture@example.invalid']);

const flowHome = path.join(root, 'flow-home'); fs.mkdirSync(flowHome);
const stateDir = path.join(root, 'state'); const eventLog = path.join(root, 'events.jsonl');
const builderId = 'DS-FAKE-BUILD'; const reviewerId = 'DS-FAKE-REVIEW';
const builderTaskPath = path.join(root, 'builder-task.json');
const reviewerTaskPath = path.join(root, 'reviewer-task.json');
const builderBookPath = path.join(root, 'builder-book.md');
const reviewerBookPath = path.join(root, 'reviewer-book.md');
const planPath = path.join(root, 'plan.json');
const modelsPath = path.join(root, 'models.json');

function receipt(id, changed, extra) {
  return [
    '---', 'title: ' + id, 'doc_type: delivery_receipt', 'status: READY_FOR_REVIEW', 'owner: fixture',
    'last_verified: 2026-12-23', 'verified_against: fixture-base', '---', '',
    '# Delivery ' + id, '', 'Fixture receipt for the offline dual-seat workflow test.', '',
    '## 验证证据', '', '- 先红: exit 1 (fixture placeholder)', '- 后绿: exit 0 (fixture placeholder)', '',
    '## 逐条判据结论', '', '- C1: fixture criterion satisfied.', '',
    '## 变更文件', '', ...changed.map(c => '- \`' + c + '\`'), '',
    '## 未验证', '', 'Real model execution is not verified by this offline fixture.', '',
    '## 自决记录', '', '无', '',
    '## 需要人工复核', '', '无', '',
    '## 本次发现', '', '无新增', '',
    '## 经验系统交付检查', '', '无新增经验/知识/规则', '',
    '## 需要决定', '', '- needs: lead', '- blocking: false', '- question: Is the fixture ready?', '- options: Accept or defer', '- recommendation: Accept', '- consequence: Fixture review can proceed', '',
    '## 派单预算', '', '- note: offline fixture only', '',
  ].join(String.fromCharCode(10)) + (extra ? String.fromCharCode(10) + extra : '');
}

const builderChanged = 'builder-change.txt';
const builderTask = {
  id: builderId, title: 'Fixture builder ' + builderId, role: 'builder', owner: 'fixture', reviewer: 'lead',
  risk: 'L1', review_level: 'L1', objective: 'Create a committed fixture change for dual-seat orchestration.',
  criteria: [{ id: 'C1', statement: 'The builder change and receipt are committed.' }],
  allowed_paths: [builderChanged, 'docs/engineering/evidence/' + builderId + '/**', 'docs/engineering/tasks/交付-' + builderId + '.md'],
  forbidden_paths: ['src/**'], experience: { note: 'Offline fixture; no experience lookup needed.' },
  doc_impact: { note: 'Fixture only; no documentation update.' },
  delivery: { requireCommit: true, checkReturn: true, base: 'HEAD' },
};
const reviewerTask = {
  id: reviewerId, title: 'Fixture reviewer ' + reviewerId, role, owner: 'fixture', reviewer: 'lead',
  risk: 'L1', review_level: 'L1', read_only: true,
  objective: 'Review the committed fixture change in an isolated clone.',
  criteria: [{ id: 'C1', statement: 'The review receipt records a conclusion.' }],
  allowed_paths: ['docs/engineering/evidence/' + reviewerId + '/**', 'docs/engineering/tasks/交付-' + reviewerId + '.md'],
  forbidden_paths: ['src/**'], experience: { note: 'Offline fixture; no experience lookup needed.' },
  doc_impact: { note: 'Fixture only; no documentation update.' },
  delivery: { requireCommit: false, checkReturn: true, base: 'HEAD' },
};
if (estimate) {
  reviewerTask.estimate = {
    minutes: 10, basis: 'Offline fixture estimate.',
    primary: fallback ? 'reviewer-ro-model' : 'reviewer-model',
    ...(fallback ? { fallback: ['reviewer-model'] } : {}),
  };
}

const builderReceipt = receipt(builderId, [builderChanged, 'docs/engineering/evidence/' + builderId + '/change.md', 'docs/engineering/tasks/交付-' + builderId + '.md']);
const reviewerReceipt = receipt(reviewerId, ['docs/engineering/evidence/' + reviewerId + '/review.md', 'docs/engineering/tasks/交付-' + reviewerId + '.md'],
  '## Review conclusion\n\nACCEPTED_WITH_LIMITATION\n\nFixture review.\n');

const builderScript = [
  "const fs=require('node:fs');const path=require('node:path');const cp=require('node:child_process');",
  'const receipt=process.argv[process.argv.length-1];',
  "fs.appendFileSync(" + JSON.stringify(eventLog) + ",JSON.stringify({seat:'builder',cwd:process.cwd()})+'\\n');",
  "fs.writeFileSync(" + JSON.stringify(builderChanged) + ",'fixture builder change\\n');",
  "fs.mkdirSync(" + JSON.stringify(path.join(builderDir, 'docs/engineering/evidence', builderId)) + ",{recursive:true});",
  "fs.writeFileSync(" + JSON.stringify(path.join(builderDir, 'docs/engineering/evidence', builderId, 'change.md')) + ",'builder evidence\\n');",
  'fs.mkdirSync(path.dirname(receipt),{recursive:true});',
  'fs.writeFileSync(receipt,' + JSON.stringify(builderReceipt) + ');',
  "cp.execFileSync('git',['add','-A']);cp.execFileSync('git',['commit','--quiet','-m','fixture builder change']);",
].join('\n');

const reviewerScript = [
  "const fs=require('node:fs');const path=require('node:path');const cp=require('node:child_process');",
  'const receipt=process.argv[process.argv.length-1];',
  'const statePath=' + JSON.stringify(path.join(stateDir, 'state.json')) + ';',
  "let stateStatus=null;try{stateStatus=JSON.parse(fs.readFileSync(statePath,'utf8')).status;}catch{}",
  "let head='';try{head=cp.execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();}catch{}",
  "let seen='';try{seen=fs.readFileSync('builder-change.txt','utf8');}catch{}",
  "fs.appendFileSync(" + JSON.stringify(eventLog) + ",JSON.stringify({seat:'reviewer',statusAtStart:stateStatus,cwd:process.cwd(),head,seen:seen.trim()})+'\\n');",
  "fs.mkdirSync('docs/engineering/evidence/" + reviewerId + "',{recursive:true});",
  "fs.writeFileSync('docs/engineering/evidence/" + reviewerId + "/review.md','head='+head+'\\nseen='+seen);",
  'fs.mkdirSync(path.dirname(receipt),{recursive:true});',
  'fs.writeFileSync(receipt,' + JSON.stringify(reviewerReceipt) + ');',
].join('\n');

const modelsConfig = {
  schemaVersion: 1,
  executors: {
    'builder-exec': { command: [process.execPath, '-e', builderScript, '--', '{receipt}'] },
    'reviewer-exec': { command: [process.execPath, '-e', reviewerScript, '--', '{receipt}'], ...(readOnly ? { readOnly: true } : {}) },
    'reviewer-ro-exec': { command: [process.execPath, '-e', reviewerScript, '--', '{receipt}'], readOnly: true },
  },
  models: {
    'builder-model': { executor: 'builder-exec', model: 'fake-builder-model' },
    'reviewer-model': { executor: 'reviewer-exec', model: 'fake-reviewer-model' },
    'reviewer-ro-model': { executor: 'reviewer-ro-exec', model: 'fake-reviewer-ro-model' },
  },
  profiles: {
    builder: { prefer: ['builder-model'] },
    auditor: { prefer: (mixed || fallback) ? ['reviewer-ro-model', 'reviewer-model'] : ['reviewer-model'] },
    reviewer: { prefer: (mixed || fallback) ? ['reviewer-ro-model', 'reviewer-model'] : ['reviewer-model'] },
  },
  roles: { builder: 'builder', auditor: 'auditor', reviewer: 'reviewer' },
  retry: { maxAttempts: 1 },
};
const plan = {
  schemaVersion: 1, kind: 'project-flow-dual-seat-plan', workflowId: 'wf-fixture', baseSha,
  builder: { seatId: 'seat-builder', workdir: builderDir, taskPath: builderTaskPath, bookPath: builderBookPath },
  reviewer: { seatId: 'seat-reviewer', workdir: reviewerDir, taskPath: reviewerTaskPath, bookPath: reviewerBookPath },
};
write(builderTaskPath, JSON.stringify(builderTask, null, 2));
write(reviewerTaskPath, JSON.stringify(reviewerTask, null, 2));
write(builderBookPath, '# builder fixture book\n');
write(reviewerBookPath, '# reviewer fixture book\n');
write(planPath, JSON.stringify(plan, null, 2));
write(modelsPath, JSON.stringify(modelsConfig, null, 2));

const payload = {
  label, cli: cliRoot, role, reviewerExecutorReadOnly: readOnly, reviewerTaskHasEstimate: estimate, mixed, fallback,
  root, baseSha, planPath, stateDir, modelsPath, eventLog, builderDir, reviewerDir,
};
write(path.join(root, 'fixture.json'), JSON.stringify(payload, null, 2));
process.stdout.write(JSON.stringify(payload) + '\n');
