import fs from 'node:fs';
import crypto from 'node:crypto';
import { canonicalAuthoringTaskBookDigest } from '/Applications/My_everything/dsh/project-flow/.worktrees/pf-run-budget-01/src/core/authoring-source-evidence.ts';
const root='/Applications/My_everything/dsh/project-flow/.worktrees/pf-run-budget-01/';
const taskRaw=fs.readFileSync(root+'docs/engineering/tasks/PF-RUN-BUDGET-01.task.json','utf8');
const bookRaw=fs.readFileSync(root+'docs/engineering/tasks/任务书-PF-RUN-BUDGET-01.md','utf8');
const task=JSON.parse(taskRaw);
const digest=canonicalAuthoringTaskBookDigest(taskRaw,bookRaw);
const sha=(s)=>crypto.createHash('sha256').update(s).digest('hex');
const fm=bookRaw.split('---')[1]??'';
console.log(JSON.stringify({
 task_authoring: task.authoring,
 waiver: task.waiver ?? null,
 task_waiver: task.authoring.waiver ?? null,
 digest,
 equals_task: digest===task.authoring.content_sha256,
 book_frontmatter: fm.trim(),
 book_has_digest_line: fm.includes(digest),
 taskRaw_sha256: sha(taskRaw), bookRaw_sha256: sha(bookRaw),
 book_strict_lf: !bookRaw.includes('\r'),
}, null, 2));
