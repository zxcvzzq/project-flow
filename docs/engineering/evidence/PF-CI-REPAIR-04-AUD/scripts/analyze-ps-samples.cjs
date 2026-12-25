const fs=require('node:fs');
const [rootText,midPath,outPath,label]=process.argv.slice(2);
const root=Number(rootText);
const lines=fs.readFileSync(midPath,'utf8').split('\n');
let groups=[],cur=null;
for(const line of lines){
  if(/^---/.test(line)){cur={header:line,rows:[]};groups.push(cur);continue;}
  if(!line.trim())continue;
  if(!cur)throw Error('row before header');
  const m=line.match(/^\s*(\d+)\s+(\d+)\s+\S+\s+(.*)$/);
  if(!m)throw Error('bad ps row '+line);
  cur.rows.push({pid:+m[1],ppid:+m[2],args:m[3]});
}
let total=0,outside=[];const summaries=[];
for(const g of groups){
  const map=new Map(g.rows.map(r=>[r.pid,r]));
  const isDesc=(r)=>{let p=r.pid,seen=new Set();while(true){if(p===root)return true;if(seen.has(p)||!map.has(p))return false;seen.add(p);const par=map.get(p).ppid;if(par===p)return false;p=par;}};
  let desc=0;const bad=[];for(const r of g.rows){total++;if(isDesc(r))desc++;else bad.push(r);}
  if(bad.length)outside.push({header:g.header,bad});
  summaries.push({sample:g.header,rows:g.rows.length,descendantsOfRoot:desc,other:bad.length});
}
const out={label,rootPid:root,midSamples:groups.length,totalRows:total,outsideCount:outside.length,outside,summaries};
fs.writeFileSync(outPath,JSON.stringify(out,null,2)+'\n');
console.log(JSON.stringify({label,rootPid:root,midSamples:groups.length,totalRows:total,outsideCount:outside.length,perSample:summaries.map(x=>x.rows+'/'+x.descendantsOfRoot)},null,2));
if(outside.length)process.exitCode=1;