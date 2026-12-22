const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const crypto = require('node:crypto');
const repo = process.argv[2];
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const git = (args, input) => execFileSync('git', ['-C', repo, ...args], input ? { input } : {});
const S6='0b81fe08c5f3294eb130714141d9d494e0c0b795', I='762f431c0d57eac77df7a06487720c392cd44c24', D='5f107de0fae926fed8c6780ad19a7197fffdfcac';
for (const [name, rev, p] of [['S6','0b81fe08c5f3294eb130714141d9d494e0c0b795','docs/engineering/tasks/PF-RUN-CONTINUE-02.task.json'],['S6','0b81fe08c5f3294eb130714141d9d494e0c0b795','docs/engineering/tasks/任务书-PF-RUN-CONTINUE-02.md'],['D',D,'docs/engineering/tasks/PF-RUN-CONTINUE-02.task.json'],['D',D,'docs/engineering/tasks/任务书-PF-RUN-CONTINUE-02.md']]) {
  const b = git(['show', rev+':'+p]);
  console.log(['SHOW', name, rev, p, 'tree_sha256='+sha(b), 'bytes='+b.length].join(' '));
}
const taskS6=git(['show',S6+':docs/engineering/tasks/PF-RUN-CONTINUE-02.task.json']).toString('utf8');
const bookS6=git(['show',S6+':docs/engineering/tasks/任务书-PF-RUN-CONTINUE-02.md']).toString('utf8');
const taskD=git(['show',D+':docs/engineering/tasks/PF-RUN-CONTINUE-02.task.json']).toString('utf8');
const bookD=git(['show',D+':docs/engineering/tasks/任务书-PF-RUN-CONTINUE-02.md']).toString('utf8');
console.log('TASK_EQUAL_S6_D', taskS6===taskD, 'BOOK_EQUAL_S6_D', bookS6===bookD);
console.log('TASK_SHA', sha(Buffer.from(taskS6)), 'BOOK_SHA', sha(Buffer.from(bookS6)));
const t = JSON.parse(taskD);
console.log('TASK_AUTHORING', JSON.stringify(t.authoring));
console.log('WAIVER_KEYS', JSON.stringify(Object.keys(t).filter(k=>/waiver/i.test(k))), 'waiver=', JSON.stringify(t.waiver));
console.log('BOOK_DECLARED', (bookD.match(/content_sha256: ([a-f0-9]{64})/)||[])[1], 'seat line:', (bookD.split('\n').slice(15,20)).join(' | '));
console.log('BOOK_HAS_SEAT_ASTRA', /authoring:\s*\n\s*seat:\s*Astra/.test(bookD) || /author: Astra/.test(bookD));
import(require('node:url').pathToFileURL(process.argv[2] + '/src/core/authoring-source-evidence.ts').href).then(m=>{
  const d1 = m.canonicalAuthoringTaskBookDigest(taskS6, bookS6);
  const d2 = m.canonicalAuthoringTaskBookDigest(taskD, bookD);
  console.log('CANONICAL_S6', d1, 'CANONICAL_D', d2, 'MATCH_TASK', d1===t.authoring.content_sha256, 'MATCH_DECL', d1===(bookD.match(/content_sha256: ([a-f0-9]{64})/)||[])[1]);
}).catch(e=>{ console.error('CANONICAL_ERR', e.message); process.exitCode=1; });