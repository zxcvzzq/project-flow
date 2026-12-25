#!/usr/bin/env node
const cp=require('node:child_process');
const root=Number(process.argv[2]);
if(!Number.isInteger(root)||root<=0)throw new Error('missing root pid');
const text=cp.execFileSync('ps',['-ww','-axo','pid=,ppid=,etime=,comm=,args='],{encoding:'utf8'});
const rows=text.split('\n').filter(Boolean).map(line=>{const m=line.match(/^\s*(\d+)\s+(\d+)\s+\S+\s+.*$/);return m?{pid:+m[1],ppid:+m[2],line}:null;}).filter(Boolean);
const map=new Map(rows.map(r=>[r.pid,r.ppid]));
const memo=new Map();
function isDesc(pid,seen=new Set()){if(pid===root)return true;if(memo.has(pid))return memo.get(pid);if(seen.has(pid)||!map.has(pid))return false;seen.add(pid);const par=map.get(pid);const ok=isDesc(par,seen);memo.set(pid,ok);return ok;}
const sel=rows.filter(r=>isDesc(r.pid));
process.stdout.write(sel.map(r=>r.line).join('\n')+(sel.length?'\n':''));
