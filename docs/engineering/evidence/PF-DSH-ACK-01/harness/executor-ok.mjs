// Fixture executor for the isolated C7 harness: writes a minimal valid PF delivery receipt.
import fs from 'node:fs';
import path from 'node:path';
const worktree = process.env.PF_WORKTREE ?? process.cwd();
const taskId = process.env.PF_TASK_ID;
const receipt = process.env.PF_RECEIPT;
const baseSha = process.env.PF_BASE_SHA ?? 'setup';
if (!taskId || !receipt) { process.stderr.write('fixture executor: missing PF_TASK_ID/PF_RECEIPT\n'); process.exit(2); }
fs.mkdirSync(path.dirname(receipt), { recursive: true });
fs.writeFileSync(path.join(worktree, 'out.txt'), 'done\n');
const lines = [
  '---',
  'title: 交付-' + taskId,
  'doc_type: delivery_receipt',
  'status: DONE',
  'owner: c7-fixture-executor',
  'last_verified: 2026-12-04',
  'verified_against: ' + String(baseSha).slice(0, 12),
  '---',
  '',
  '# 交付-' + taskId,
  '',
  '## 一句话结果',
  '',
  '受管夹具工单 ' + taskId + ' 写入最小有效回执。',
  '',
  '## 变更文件',
  '',
  '- `out.txt`',
  '',
  '## 逐条判据',
  '',
  '| 判据 | 输入和版本 | 预期 | 实际 | 命令/退出码 | 证据 |',
  '|---|---|---|---|---|---|',
  '| C1 | fixture | 回执有效 | 有效 | c7-fixture-executor / 0 | 本回执 |',
  '',
  '## 验证证据',
  '',
  '夹具执行器退出码 0，已写 out.txt 与本回执。',
  '',
  '## 未验证',
  '',
  '无',
  '',
  '## 自决记录',
  '',
  '无',
  '',
  '## 需要人工复核',
  '',
  '无',
  '',
  '## 需要决定',
  '',
  '无',
  '',
  '## 经验系统交付检查',
  '',
  '无新增',
  '',
  '## 本次发现',
  '',
  '无新增',
  '',
];
fs.writeFileSync(receipt, lines.join('\n'));
process.stdout.write('fixture executor OK for ' + taskId + '\n');
