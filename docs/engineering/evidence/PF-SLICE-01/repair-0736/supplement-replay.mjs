import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const {checkRepairTemplateText,buildSlicePlan}=await import(pathToFileURL(join(process.cwd(),'tests/slice-template.test.ts')));
const dir=process.argv[2];
const claim=JSON.parse(readFileSync(join(dir,'results.json'),'utf8'));
const rows=claim.rows.map(({id,expected})=>{
  if(id.startsWith('F01')) {
    const errors=checkRepairTemplateText(readFileSync(join(dir,id+'.md'),'utf8'));
    return {id,expected,actual:errors.length===0,errors};
  }
  const {docs,frozen}=JSON.parse(readFileSync(join(dir,id+'.json'),'utf8'));
  const result=buildSlicePlan(docs,frozen);
  const actual=Array.isArray(expected)?[result.ok,result.writers.flatMap(x=>x.slices),result.parallelQueries,result.deferredQueries]:result.ok;
  return {id,expected,actual,errors:result.errors};
}).map(x=>({...x,matched:JSON.stringify(x.expected)===JSON.stringify(x.actual)}));
console.log(JSON.stringify({total:rows.length,matched:rows.filter(x=>x.matched).length,rows},null,2));
process.exitCode=rows.every(x=>x.matched)?0:1;
