// Independent auditor probe bridge (not imported from repository code).
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const envelope = JSON.parse(fs.readFileSync(0, 'utf8'));
const cfg = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
fs.mkdirSync(cfg.recordDir, { recursive: true });
fs.writeFileSync(path.join(cfg.recordDir, envelope.dispatchId + '.envelope.json'), JSON.stringify(envelope, null, 2));
function git(args) { return execFileSync('git', args, { cwd: envelope.workdir, encoding: 'utf8' }).trim(); }
function write(rel, text) { const p = path.join(envelope.workdir, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); }
function receiptFor(taskId) {
  const isAudit = envelope.role === 'auditor' || envelope.role === 'reviewer';
  if (isAudit) {
    const conclusion = cfg.conclusions && cfg.conclusions[taskId] !== undefined ? cfg.conclusions[taskId] : 'CHANGES_REQUESTED';
    return ['---','title: Audit receipt ' + taskId,'doc_type: delivery_receipt','status: READY_FOR_REVIEW','owner: auditor-probe-auditor','last_verified: 2026-12-25','verified_against: ' + envelope.targetCommit + '','---','','# Audit receipt '+taskId,'','## Review conclusion','',conclusion,'','## 验证证据','','Independent offline probe audit of the reworkRound flow.','','## 未验证','','Offline mock only.',''].join('\n');
  }
  const base = envelope.setupCommit;
  return ['---','title: Delivery receipt ' + taskId,'doc_type: delivery_receipt','status: READY_FOR_REVIEW','owner: auditor-probe-builder','last_verified: 2026-12-25','verified_against: ' + base,'','---','','# Delivery receipt '+taskId,'','## 一句话结果','','Independent offline probe builder delivery.','','## 变更文件','','- `src/'+taskId.toLowerCase()+'.ts`','- `'+envelope.receiptPath+'`','','## 逐条判据结论','','| Criterion | Verdict | Evidence |','|---|---|---|','| C1 | met | independent probe |','','## 验证证据','','先红：exit 1；后绿：exit 0。','','Independent probe bridge delivery.','','## 未验证','','Offline mock only.','','## 自决记录','','无','','## 需要人工复核','','无','','## 需要决定','','无','','## 经验系统交付检查','','无新增','','## 本次发现','','无新增',''].join('\n');
}
const audit = envelope.role === 'auditor' || envelope.role === 'reviewer';
write(envelope.receiptPath, receiptFor(envelope.taskId));
let deliveryCommit = null;
if (!audit) {
  const outRel = 'src/' + envelope.taskId.toLowerCase() + '.ts';
  fs.mkdirSync(path.dirname(path.join(envelope.workdir, outRel)), { recursive: true });
  fs.appendFileSync(path.join(envelope.workdir, outRel), '// independent probe delivery attempt\n');
  git(['add', '-A']);
  git(['commit', '-q', '-m', 'probe deliver ' + envelope.taskId]);
  deliveryCommit = git(['rev-parse', 'HEAD']);
}
const outcome = { schemaVersion: 1, dispatchId: envelope.dispatchId, transport: 'bridge-command', executorLabel: 'auditor-independent-probe', modelServed: envelope.modelHint || 'probe-model', sessionId: envelope.resumeSessionId || ('probe-session-' + envelope.taskId), exitCode: 0, signal: '', timedOut: false, failureKind: 'none', stdoutSnippet: 'probe ' + envelope.role + ' ok', stderrSnippet: '', receiptPresent: true, deliveryCommit, usage: { elapsedMs: 1, tokens: 1, turns: 1 } };
fs.writeFileSync(path.join(cfg.recordDir, envelope.dispatchId + '.outcome.json'), JSON.stringify(outcome, null, 2));
process.stdout.write(JSON.stringify({ schemaVersion: 1, protocol: 'pf-sched-bridge.v1', dispatchId: envelope.dispatchId, accepted: true, mode: 'sync', outcome }) + '\n');