import { readFileSync, writeFileSync, appendFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const ROOT='/private/tmp/pf-c5-live.fuYXhG';
const outdir=ROOT+'/raw/live-refresh'; mkdirSync(outdir,{recursive:true});
const safeText=s=>String(s).replace(/token=[^\s&]+/g,'token=[REDACTED]');
const hostUrl=readFileSync(ROOT+'/logs/host.raw.stdout','utf8').match(/http:\/\/127\.0\.0\.1:\d+[^\s]+/)?.[0];
if(!hostUrl) throw new Error('no local host URL captured');
const u=new URL(hostUrl); const port=u.port;
const require=createRequire(import.meta.url);
const pw=require('/Applications/My_everything/dsh/监控快速布控插件/node_modules/playwright/index.js');
const progressFile=outdir+'/progress.jsonl';
const log=(stage,extra={})=>{const e={t:new Date().toISOString(),stage,...extra}; appendFileSync(progressFile,JSON.stringify(e)+'\n'); console.log(JSON.stringify(e));};
const blocked=[]; const pageErrors=[]; const hostResponses=[];
const result={schema:'pf-c5-refresh-probe.v1',startedAt:new Date().toISOString(),clicked:false,outcome:'not_started'};
let browser; let ctx; let page;
try{
  browser=await pw.chromium.launch({headless:true});
  ctx=await browser.newContext({viewport:{width:1680,height:1100},locale:'zh-CN'});
  await ctx.route('**/*',async route=>{const s=route.request().url(); if(s.startsWith('http://127.0.0.1:'+port+'/')||s.startsWith('data:')||s.startsWith('blob:')||s.startsWith('about:')) await route.continue(); else {blocked.push(s.split('?')[0]); await route.abort();}});
  page=await ctx.newPage();
  page.on('pageerror',e=>pageErrors.push(safeText(e.message||String(e)).slice(0,500)));
  page.on('response',res=>{const s=res.url(); if(s.startsWith('http://127.0.0.1:'+port+'/')) hostResponses.push({t:new Date().toISOString(),method:res.request().method(),path:s.split('?')[0].replace('http://127.0.0.1:'+port,''),status:res.status()});});
  await page.goto(hostUrl,{waitUntil:'domcontentloaded',timeout:90000}); await page.waitForTimeout(2500);
  const conv=page.getByText('你现在在一个隔离的 PF C5');
  if(await conv.count()<1) throw new Error('persisted conversation title not found before click');
  await conv.first().click(); await page.waitForTimeout(2500);
  const capture=async(name)=>{await page.screenshot({path:outdir+'/'+name+'.png'}); const text=await page.evaluate(()=>document.body.innerText); writeFileSync(outdir+'/'+name+'.txt',safeText(text)); const buttons=await page.evaluate(()=>[...document.querySelectorAll('button,[role=button]')].filter(e=>!!(e.offsetWidth||e.offsetHeight)).map(e=>({text:(e.innerText||'').slice(0,160),aria:e.getAttribute('aria-label'),rect:(()=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()}))); writeFileSync(outdir+'/'+name+'-buttons.json',JSON.stringify(buttons,null,2)); return {text,buttons};};
  const collapsed=await capture('01-collapsed');
  const headers=page.locator('button').filter({hasText:'PF C5 首次状态面板'});
  if(await headers.count()!==1) throw new Error('expected one panel header button, refusing ambiguous expansion');
  await headers.click({position:{x:110,y:18}}); await page.waitForTimeout(1200);
  const expanded=await capture('02-expanded-before');
  const refresh=page.locator('button:visible').filter({hasText:/^\s*刷新 PF 状态\s*$/});
  const refreshCount=await refresh.count();
  if(refreshCount!==1) throw new Error('expected exactly one visible refresh button, got '+refreshCount);
  if(!(await refresh.isVisible())) throw new Error('refresh button not visible');
  if(await refresh.isDisabled()) throw new Error('refresh button disabled');
  await refresh.scrollIntoViewIfNeeded(); await page.waitForTimeout(700);
  const before=await capture('03-refresh-visible-before-click');
  const box=await refresh.boundingBox(); if(!box) throw new Error('refresh button has no bounding box');
  const beforeCompleted=(before.text.match(/已完成/g)||[]).length;
  result.before={snapshotPresent:before.text.includes('063986361bdc7fb1'),oldHeadPresent:before.text.includes('b1200dce'),newSnapshotPresent:before.text.includes('d356cf6b010f0494'),newHeadPresent:before.text.includes('a68d20a0'),completedCount:beforeCompleted};
  log('preconditions_verified',{collapsedChars:collapsed.text.length,expandedChars:expanded.text.length,refreshCount,buttonBox:box,before:result.before,blocked:blocked.length});
  if(beforeCompleted<1||!before.text.includes('063986361bdc7fb1')) throw new Error('unexpected before-click UI state');
  result.clickStartedAt=new Date().toISOString();
  await refresh.click({timeout:10000});
  result.clicked=true; result.clickReturnedAt=new Date().toISOString();
  log('click_dispatched_exactly_once',{clickStartedAt:result.clickStartedAt,clickReturnedAt:result.clickReturnedAt});
  await page.waitForTimeout(250);
  const immediate=await capture('04-after-click-immediate');
  result.immediate={newSnapshotPresent:immediate.text.includes('d356cf6b010f0494'),completedCount:(immediate.text.match(/已完成/g)||[]).length};
  const t0=Date.now(); let lastStateKey=''; let stable=0; let finalText=immediate.text; let final={text:immediate.text,buttons:immediate.buttons}; let refreshed=false; let done=false; let lastCapture=0; let pollNo=0;
  while(Date.now()-t0<300000){
    await page.waitForTimeout(500); pollNo++;
    const text=await page.evaluate(()=>document.body.innerText); finalText=text;
    const newSnap=text.includes('d356cf6b010f0494'), newHead=text.includes('a68d20a0'), newStage=text.includes('C5-LIVE-B'), oldSnap=text.includes('063986361bdc7fb1'), oldHead=text.includes('b1200dce');
    const cc=(text.match(/已完成/g)||[]).length;
    refreshed=newSnap&&newHead&&newStage&&!oldSnap&&!oldHead; done=cc>beforeCompleted;
    const key=JSON.stringify([newSnap,newHead,newStage,oldSnap,oldHead,cc]);
    if(key!==lastStateKey){lastStateKey=key; log('state_change',{elapsedMs:Date.now()-t0,pollNo,newSnap,newHead,newStage,oldSnap,oldHead,completedCount:cc,refreshed,done,textChars:text.length});}
    if(refreshed&&done){stable++;} else {stable=0;}
    const elapsed=Date.now()-t0; if(elapsed-lastCapture>=5000||((refreshed&&done)&&stable===1)||((newSnap||oldSnap===false)&&lastCapture===0)){lastCapture=elapsed; await capture('progress-'+String(elapsed).padStart(6,'0')+'ms');}
    if(stable>=2) break;
  }
  await page.waitForTimeout(800);
  final=await capture('06-final');
  ensureFinal(final);
  function ensureFinal(f){
    finalText=f.text;
    const newSnap=f.text.includes('d356cf6b010f0494'), newHead=f.text.includes('a68d20a0'), newStage=f.text.includes('C5-LIVE-B'), oldSnap=f.text.includes('063986361bdc7fb1'), oldHead=f.text.includes('b1200dce');
    refreshed=newSnap&&newHead&&newStage&&!oldSnap&&!oldHead; const cc=(f.text.match(/已完成/g)||[]).length; done=cc>beforeCompleted;
    result.final={newSnap,newHead,newStage,oldSnap,oldHead,refreshed,completedCountBefore:beforeCompleted,completedCountAfter:cc,turnDoneObserved:done,outcome:refreshed&&done?'refreshed_panel_and_new_turn_done':refreshed?'refreshed_panel_done_marker_not_observed':'refresh_not_confirmed',elapsedMsAfterClick:Date.now()-t0,textChars:f.text.length};
  }
  result.endedAt=new Date().toISOString(); result.blocked=blocked; result.pageErrors=pageErrors; result.hostResponses=hostResponses;
  writeFileSync(outdir+'/refresh-result.json',JSON.stringify(result,null,2));
  log('final',result.final);
  await browser.close(); browser=null;
  process.exitCode=(result.final.outcome==='refreshed_panel_and_new_turn_done')?0:3;
}catch(e){
  result.endedAt=new Date().toISOString(); result.error=safeText(e?.message||String(e)).slice(0,1000);
  try{ if(browser) await browser.close(); }catch{}
  try{writeFileSync(outdir+'/refresh-result.json',JSON.stringify(result,null,2));}catch{}
  log('ERROR',{clicked:result.clicked,error:result.error});
  process.exitCode=2;
}
