import { readFileSync, writeFileSync, mkdirSync, appendFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const ROOT='/private/tmp/pf-c5-live.fuYXhG';
const label=process.argv[2]||'live-initial';
const prompt=readFileSync(ROOT+'/work/prompt-initial.md','utf8');
const outdir=ROOT+'/raw/'+label; mkdirSync(outdir,{recursive:true});
const hostUrl=readFileSync(ROOT+'/logs/host.raw.stdout','utf8').match(/http:\/\/127\.0\.0\.1:\d+[^\s]+/)?.[0]; if(!hostUrl) throw new Error('host url missing');
const u=new URL(hostUrl); const port=u.port;
const require=createRequire(import.meta.url);
const pw=require('/Applications/My_everything/dsh/监控快速布控插件/node_modules/playwright/index.js');
const safeText=(s)=>String(s).replace(/token=[^\s&]+/g,'token=[REDACTED]');
const safeUrl=(s)=>{try{const x=new URL(s); if(x.hostname==='127.0.0.1') return x.origin+x.pathname+(x.search?' [query omitted]':''); return x.origin+x.pathname;}catch{return String(s).split('?')[0];}};
const statePath=outdir+'/progress.jsonl';
const log=(o)=>appendFileSync(statePath,JSON.stringify({at:new Date().toISOString(),...o})+'\n');
log({event:'script-start',promptSha256:null,label});
const browser=await pw.chromium.launch({headless:true});
const ctx=await browser.newContext({viewport:{width:1680,height:1100},locale:'zh-CN'});
const requests=[], blocked=[], consoleLines=[];
ctx.on('request',r=>{requests.push({at:new Date().toISOString(),method:r.method(),url:safeUrl(r.url()),type:r.resourceType()});});
await ctx.route('**/*',async route=>{const s=route.request().url(); if(s.startsWith('http://127.0.0.1:'+port+'/')||s.startsWith('data:')||s.startsWith('blob:')||s.startsWith('about:')) await route.continue(); else {blocked.push(safeUrl(s)); await route.abort();}});
const page=await ctx.newPage();
page.on('console',m=>consoleLines.push(m.type()+' '+safeText(m.text()).slice(0,500)));
page.on('pageerror',e=>consoleLines.push('PAGEERROR '+safeText(e).slice(0,500)));
let finished=false;
try {
  await page.goto(hostUrl,{waitUntil:'domcontentloaded',timeout:90000});
  await page.waitForTimeout(3000);
  await page.screenshot({path:outdir+'/01-before.png'});
  const box=page.locator('[role="textbox"]').first();
  await box.waitFor({state:'visible',timeout:20000});
  const beforeText=await page.evaluate(()=>document.body.innerText);
  writeFileSync(outdir+'/00-before.txt',beforeText);
  await box.click();
  await box.fill(prompt);
  await page.waitForTimeout(500);
  const typed=await box.innerText();
  if(!typed.includes(prompt.trim())||typed.length<prompt.length) throw new Error('prompt was not fully entered; refusing send');
  const send=page.locator('button[aria-label="发送消息"]');
  await send.waitFor({state:'visible',timeout:10000});
  if(await send.isDisabled()) throw new Error('send button still disabled after fill');
  await page.screenshot({path:outdir+'/02-ready-to-send.png'});
  const sentAt=new Date().toISOString();
  log({event:'click-send-once',sentAt,typedChars:typed.length});
  await send.click();
  finished=false;
  let lastSnap=0, lastState=''; const started=Date.now(); let shotIndex=3; let stable=0;
  const shotThresholds=[5000,15000,30000,60000,90000,120000,180000,240000,300000,420000,600000];
  let nextShot=0;
  while(Date.now()-started<660000){
    await page.waitForTimeout(1000);
    const snap=await page.evaluate(()=>{const b=[...document.querySelectorAll('button,a[href],input,textarea,[contenteditable=true],[role=option],[role=menuitem],[role=combobox]')]; const buttons=b.filter(e=>e.tagName==='BUTTON'&&!!(e.offsetWidth||e.offsetHeight)).map(e=>({text:(e.innerText||'').slice(0,100),aria:e.getAttribute('aria-label'),disabled:!!e.disabled})); return {text:document.body.innerText,buttons};});
    const elapsed=Date.now()-started; const compact=Array.from(snap.text).length;
    const hasPanelButton=snap.buttons.some(x=>(x.text||'').replace(/\s/g,'').includes('刷新PF状态'));
    const hasCompleted=/已完成/.test(snap.text);
    const signature=compact+'|'+hasPanelButton+'|'+hasCompleted;
    if(signature===lastState) stable++; else { stable=0; lastState=signature; }
    if(Date.now()-lastSnap>3000){writeFileSync(outdir+'/latest.txt',snap.text); writeFileSync(outdir+'/latest-buttons.json',JSON.stringify(snap.buttons,null,2)); log({event:'poll',elapsedMs:elapsed,chars:compact,hasPanelButton,hasCompleted,stable}); lastSnap=Date.now();}
    if(nextShot<shotThresholds.length&&elapsed>=shotThresholds[nextShot]){await page.screenshot({path:outdir+'/progress-'+shotThresholds[nextShot]+'ms.png'}); shotIndex++; nextShot++;}
    if(hasCompleted&&hasPanelButton&&stable>=2){
      await page.waitForTimeout(2000);
      const text=await page.evaluate(()=>document.body.innerText);
      const buttons=await page.evaluate(()=>[...document.querySelectorAll('button,a[href],[role=button]')].filter(e=>!!(e.offsetWidth||e.offsetHeight)).map(e=>({tag:e.tagName,text:(e.innerText||'').slice(0,160),aria:e.getAttribute('aria-label'),role:e.getAttribute('role'),disabled:!!e.disabled,rect:(()=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()})));
      writeFileSync(outdir+'/final.txt',text);
      writeFileSync(outdir+'/final-buttons.json',JSON.stringify(buttons,null,2));
      await page.screenshot({path:outdir+'/final.png'});
      await page.screenshot({path:outdir+'/final-fullpage.png',fullPage:true});
      log({event:'completed',elapsedMs:Date.now()-started,chars:Array.from(text).length});
      finished=true; break;
    }
    if(elapsed>120000&&elapsed%30000<1100) log({event:'still-waiting',elapsedMs:elapsed,chars:compact,hasPanelButton,hasCompleted});
  }
  if(!finished){ await page.screenshot({path:outdir+'/final-timeout.png'}); log({event:'timeout',elapsedMs:Date.now()-started}); process.exitCode=2; }
} catch(e){ log({event:'script-error',message:safeText(e.message)}); console.error(safeText(e.stack||e.message)); process.exitCode=1; try{await page.screenshot({path:outdir+'/script-error.png'}); writeFileSync(outdir+'/script-error.txt',await page.evaluate(()=>document.body.innerText));}catch{} }
writeFileSync(outdir+'/requests.json',JSON.stringify(requests,null,2));
writeFileSync(outdir+'/blocked.json',JSON.stringify(blocked,null,2));
writeFileSync(outdir+'/console.txt',consoleLines.join('\n')+'\n');
log({event:'script-end',finished,requests:requests.length,blocked:blocked.length,console:consoleLines.length});
await browser.close();