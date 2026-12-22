const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const crypto = require('node:crypto');
const wd = process.argv[2];
const D='5f107de0fae926fed8c6780ad19a7197fffdfcac', S6='0b81fe08c5f3294eb130714141d9d494e0c0b795', I='762f431c0d57eac77df7a06487720c392cd44c24';
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const git = (args) => execFileSync('git', ['-C', wd, ...args]);
const paths = git(['-c','core.quotePath=false','diff','--name-only','--no-renames',S6+'..'+D]).toString().trim().split('\n');
paths.push('docs/engineering/tasks/PF-RUN-CONTINUE-02.task.json','docs/engineering/tasks/任务书-PF-RUN-CONTINUE-02.md');
let bad=0;
for (const p of paths) {
  const show = git(['show', D+':'+p]);
  const disk = fs.readFileSync(wd+'/'+p);
  const blob = git(['rev-parse', D+':'+p]).toString().trim();
  const equal = Buffer.compare(show,disk)===0; if(!equal) bad++;
  console.log([equal?'MATCH':'MISMATCH', blob, sha(show), sha(disk), p].join('\t'));
}
console.log('TOTAL', paths.length, 'MISMATCHES', bad);
for (const r of [S6,I,D]) console.log(r, 'type='+git(['cat-file','-t',r]).toString().trim(), 'commit='+git(['rev-parse',r+'^{commit}']).toString().trim(), 'tree='+git(['rev-parse',r+'^{tree}']).toString().trim(), 'parents='+git(['rev-list','--parents','-n','1',r]).toString().trim());
console.log('task_blob S6='+git(['rev-parse',S6+':docs/engineering/tasks/PF-RUN-CONTINUE-02.task.json']).toString().trim(), 'D='+git(['rev-parse',D+':docs/engineering/tasks/PF-RUN-CONTINUE-02.task.json']).toString().trim());
console.log('book_blob S6='+git(['rev-parse',S6+':docs/engineering/tasks/任务书-PF-RUN-CONTINUE-02.md']).toString().trim(), 'D='+git(['rev-parse',D+':docs/engineering/tasks/任务书-PF-RUN-CONTINUE-02.md']).toString().trim());
console.log('I_IS_ANCESTOR_OF_D', (()=>{try{git(['merge-base','--is-ancestor',I,D]);return true;}catch{return false;}})());
console.log('D_IS_ANCESTOR_OF_D', (()=>{try{git(['merge-base','--is-ancestor',D,D]);return true;}catch{return false;}})());