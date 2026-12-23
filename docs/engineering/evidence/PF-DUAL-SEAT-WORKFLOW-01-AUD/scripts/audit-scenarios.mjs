import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, lstatSync, realpathSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { buildFixture, runCli, events, snapshot, sha256, git } from './audit-lib.mjs';
const D = process.env.AUDIT_D_CLI;
const results = {};
function runArgs(fx, extra=[], withModels=true){ return ['dual-seat','run',`--plan=${fx.planPath}`,`--state-dir=${fx.stateDir}`,...(withModels?[`--models=${fx.modelsPath}`]:[]),...extra,'--json']; }
function parse(r){ let j=null; try{ j=JSON.parse(r.stdout); }catch{} return j; }
function noStack(r){ return !(/\n\s+at .*:\d+:\d+/.test(r.stdout+r.stderr) || /TypeError:|ReferenceError:|SyntaxError:|RangeError:/.test(r.stdout+r.stderr)); }
function summarizeRun(name, fx, r, extra={}){
  const j = parse(r); const statePath = join(fx.stateDir,'state.json');
  let state=null; try{ state=JSON.parse(readFileSync(statePath,'utf8')); }catch{}
  const out = { name, exit:r.exit, stdoutOk:j?.ok ?? null, stdoutStatus:j?.status ?? null, stdoutCommand:j?.command ?? null, error:j?.error ?? null, stateExists: existsSync(fx.stateDir), stateStatus: state?.status ?? null, stateCode: state?.code ?? null, statePhase: state?.phase ?? null, reviewDecision: state?.reviewDecision ?? null, events: events(fx), noStack: noStack(r), stderr: r.stderr.trim().slice(0,500), ...extra };
  results[name]=out; return { out, state, j };
}

async function successScenario(){
  const fx = buildFixture({ sleepMs: 300 });
  const statePath = join(fx.stateDir,'state.json');
  const child = spawn(process.execPath,[D,'dual-seat','run',`--plan=${fx.planPath}`,`--state-dir=${fx.stateDir}`,`--models=${fx.modelsPath}`,'--json'],{cwd:fx.root,env:{...process.env,FLOW_HOME:fx.flowHome,GIT_TERMINAL_PROMPT:'0'}});
  let stdout='', stderr=''; child.stdout.on('data',d=>stdout+=d); child.stderr.on('data',d=>stderr+=d);
  const observed=[]; let reads=0; let parseErrors=0;
  const timer=setInterval(()=>{ try{ const t=readFileSync(statePath,'utf8'); reads++; try{ const j=JSON.parse(t); if(observed[observed.length-1]!==j.status) observed.push(j.status); }catch{ parseErrors++; } }catch{} }, 4);
  const exit = await new Promise((res,rej)=>{ child.on('close',res); child.on('error',rej); });
  clearInterval(timer);
  const r={exit,stdout,stderr}; const j=parse(r); const state=JSON.parse(readFileSync(statePath,'utf8'));
  const ev=events(fx);
  const builderResult=JSON.parse(readFileSync(join(fx.stateDir,'builder-result.json'),'utf8'));
  const reviewerResult=JSON.parse(readFileSync(join(fx.stateDir,'reviewer-result.json'),'utf8'));
  const builderHead=git(fx.builderDir,['rev-parse','HEAD']);
  const reviewerHead=git(fx.reviewerDir,['rev-parse','HEAD']);
  const builderCommon=realpathSync(join(fx.builderDir,git(fx.builderDir,['rev-parse','--git-common-dir'])));
  const reviewerCommon=realpathSync(join(fx.reviewerDir,git(fx.reviewerDir,['rev-parse','--git-common-dir'])));
  const builderStatus=git(fx.builderDir,['status','--porcelain=v1','--untracked-files=all']);
  const builderResultSha=sha256(readFileSync(join(fx.stateDir,'builder-result.json')));
  const reviewerResultSha=sha256(readFileSync(join(fx.stateDir,'reviewer-result.json')));
  const builderReceiptAbs=join(fx.builderDir,state.builder.receiptPath); const reviewerReceiptAbs=join(fx.reviewerDir,state.reviewer.receiptPath);
  const builderReceiptText=readFileSync(builderReceiptAbs,'utf8'); const reviewerReceiptText=readFileSync(reviewerReceiptAbs,'utf8');
  const all = spy => spy.every(x=>x);
  results.success = {
    root: fx.root, fixture: { builderDir: fx.builderDir, reviewerDir: fx.reviewerDir, stateDir: fx.stateDir, projectRoot: fx.root, baseSha: fx.baseSha },
    exit, stdoutOk:j.ok, command:j.command, status:j.status, phase:j.phase, reviewDecision:j.reviewDecision, noStack:noStack(r), stderr:r.stderr.trim(),
    observedStatusSequence: observed, pollReads: reads, pollParseErrors: parseErrors,
    stateStatus: state.status, statePhase: state.phase, stateCode: state.code, stateReviewDecision: state.reviewDecision, stateEndedAt: state.endedAt, statePath: state.statePath,
    stateSha256: sha256(readFileSync(statePath)),
    events: ev,
    builderSeat: { seatId: state.builder.seatId, role: state.builder.role, taskId: state.builder.taskId, runId: state.builder.runId, profile: state.builder.profile, model: state.builder.model, modelKnown: state.builder.modelKnown, attemptsLen: state.builder.attempts?.length, usageSummary: state.builder.usageSummary, usageKnown: state.builder.usageKnown, usageSource: state.builder.usageSource, receiptPath: state.builder.receiptPath, receiptSha256: state.builder.receiptSha256, resultFile: state.builder.resultFile, resultSha256: state.builder.resultSha256, startedAt: state.builder.startedAt, endedAt: state.builder.endedAt, workdir: state.builder.workdir, gitCommonDir: state.builder.gitCommonDir, head: state.builder.head, commit: state.builder.commit, baseHead: state.builder.baseHead, reviewHead: state.builder.reviewHead, session: state.builder.session, invocationId: state.builder.invocationId, sessionId: state.builder.sessionId },
    reviewerSeat: { seatId: state.reviewer.seatId, role: state.reviewer.role, taskId: state.reviewer.taskId, runId: state.reviewer.runId, profile: state.reviewer.profile, model: state.reviewer.model, modelKnown: state.reviewer.modelKnown, attemptsLen: state.reviewer.attempts?.length, usageSummary: state.reviewer.usageSummary, usageKnown: state.reviewer.usageKnown, usageSource: state.reviewer.usageSource, receiptPath: state.reviewer.receiptPath, receiptSha256: state.reviewer.receiptSha256, resultFile: state.reviewer.resultFile, resultSha256: state.reviewer.resultSha256, startedAt: state.reviewer.startedAt, endedAt: state.reviewer.endedAt, workdir: state.reviewer.workdir, gitCommonDir: state.reviewer.gitCommonDir, head: state.reviewer.head, commit: state.reviewer.commit, baseHead: state.reviewer.baseHead, reviewHead: state.reviewer.reviewHead, session: state.reviewer.session, invocationId: state.reviewer.invocationId, sessionId: state.reviewer.sessionId },
    handoff: state.handoff, protectedBaseline: state.protectedBaseline, seatsBySeatIdKeys: Object.keys(state.seatsBySeatId || {}),
    checks: {
      exit0: exit===0, stdoutOk: j.ok===true, completed: state.status==='completed', legalDecision: state.reviewDecision==='ACCEPTED_WITH_LIMITATION',
      builderResultEqualsState: builderResult.runId===state.builder.runId && builderResult.taskId===state.builder.taskId && builderResult.profile===state.builder.profile && builderResult.model===state.builder.model && builderResult.receiptPath===state.builder.receiptPath && JSON.stringify(builderResult.attempts)===JSON.stringify(state.builder.attempts) && JSON.stringify(builderResult.usageSummary)===JSON.stringify(state.builder.usageSummary),
      reviewerResultEqualsState: reviewerResult.runId===state.reviewer.runId && reviewerResult.taskId===state.reviewer.taskId && reviewerResult.profile===state.reviewer.profile && reviewerResult.model===state.reviewer.model && reviewerResult.receiptPath===state.reviewer.receiptPath && JSON.stringify(reviewerResult.attempts)===JSON.stringify(state.reviewer.attempts) && JSON.stringify(reviewerResult.usageSummary)===JSON.stringify(state.reviewer.usageSummary),
      builderResultShaMatches: builderResultSha===state.builder.resultSha256, reviewerResultShaMatches: reviewerResultSha===state.reviewer.resultSha256,
      builderReceiptShaMatches: sha256(readFileSync(builderReceiptAbs))===state.builder.receiptSha256, reviewerReceiptShaMatches: sha256(readFileSync(reviewerReceiptAbs))===state.reviewer.receiptSha256,
      builderHasCheckReturn0: builderResult.checkReturn?.exitCode===0 && builderResult.ok===true && builderResult.delivered===true,
      reviewerHasCheckReturn0: reviewerResult.checkReturn?.exitCode===0 && reviewerResult.ok===true && reviewerResult.delivered===true,
      runIdsPresentDistinct: !!state.builder.runId && !!state.reviewer.runId && state.builder.runId!==state.reviewer.runId,
      taskIdsRolesReceiptsDistinct: state.builder.taskId!==state.reviewer.taskId && state.builder.role!==state.reviewer.role && state.builder.receiptPath!==state.reviewer.receiptPath,
      builderHeadIsCommit: builderHead===state.builder.commit && builderHead===state.handoff.builderCommit && builderHead!==state.baseSha && builderHead===reviewerHead && reviewerHead===state.handoff.reviewHead,
      builderWorktreeClean: builderStatus==='',
      commonDirsDistinct: builderCommon!==reviewerCommon, builderCommonMatches: builderCommon===state.builder.gitCommonDir, reviewerCommonMatches: reviewerCommon===state.reviewer.gitCommonDir && reviewerCommon.startsWith(realpathSync(fx.reviewerDir)),
      reviewerSawBuilderChange: ev.some(x=>x.seat==='reviewer' && x.seen==='built by fake builder' && x.head===state.builder.commit),
      reviewerStartedAfterBuilder: ev.map(x=>x.seat).join(',')==='builder,reviewer',
      statusesAtStart: { builder: ev.find(x=>x.seat==='builder')?.statusAtStart, reviewer: ev.find(x=>x.seat==='reviewer')?.statusAtStart },
      reviewerSawBuilderUnchanged: (()=>{ const rv=ev.find(x=>x.seat==='reviewer'); return rv.builderHead===state.builder.commit && rv.builderReceiptSha===state.builder.receiptSha256 && rv.builderResultSha===state.builder.resultSha256; })(),
      reviewerReceiptContainsConclusion: reviewerReceiptText.includes('## Review conclusion'),
      modelsPassed: state.builder.model==='builder-model' && state.reviewer.model==='reviewer-model',
      noStack: noStack(r),
      observedOrder: observed.join(','),
    },
  };
  // status read-only
  const st1 = runCli(fx, fx.root, ['dual-seat','status',`--state-dir=${fx.stateDir}`,'--json']);
  const stateAfterStatus = readFileSync(statePath,'utf8');
  const stj = parse(st1);
  results.status_completed = { exit: st1.exit, ok: stj?.ok, status: stj?.status, command: stj?.command, stateBytesUnchanged: stateAfterStatus===readFileSync(statePath,'utf8') && sha256(stateAfterStatus)===results.success.stateSha256, noStack: noStack(st1), hasBuilder: !!stj?.builder, hasReviewer: !!stj?.reviewer, hasSeatsBySeatId: !!stj?.seatsBySeatId };
  // rerun same state-dir
  const before = readFileSync(statePath,'utf8'); const evBefore = events(fx).length;
  const rr = runCli(fx, fx.root, runArgs(fx));
  results.rerun_same_state_dir = { exit: rr.exit, ok: parse(rr)?.ok, code: parse(rr)?.error?.code, stateBytesUnchanged: readFileSync(statePath,'utf8')===before, noNewEvents: events(fx).length===evBefore, noStack: noStack(rr) };
  return fx;
}

function scenario(name, opts, expect){
  const fx = buildFixture(opts);
  const r = runCli(fx, fx.root, opts.noModels ? runArgs(fx,[],false) : runArgs(fx));
  const { out, state } = summarizeRun(name, fx, r);
  out.expect = expect;
  if(expect.exit !== undefined) out.checks = { exit: r.exit===expect.exit, code: expect.code ? state?.code===expect.code || out.error?.code===expect.code : true, reviewerEvents: expect.reviewerStarted===undefined ? true : (events(fx).some(x=>x.seat==='reviewer')===expect.reviewerStarted) };
  return fx;
}

// success
const successFx = await successScenario();
// --models omitted -> default from cwd/models.json
scenario('success_no_models_flag', { noModels:true, sleepMs:0 }, { exit:0, reviewerStarted:true });
// reviewer role reviewer (allowed)
scenario('reviewer_role_reviewer', { reviewerRole:'reviewer' }, { exit:0, reviewerStarted:true });
// builder negatives
scenario('builder_no_receipt', { builderAction:'no-receipt' }, { exit:1, code:'builder_not_delivered', reviewerStarted:false });
scenario('builder_write_no_commit', { builderAction:'write-no-commit' }, { exit:1, code:'builder_not_delivered', reviewerStarted:false });
scenario('builder_commit_then_dirty', { builderAction:'commit-then-dirty' }, { exit:1, reviewerStarted:false });
// reviewer negatives
scenario('reviewer_writable', { reviewerReadOnly:false }, { exit:1, code:'reviewer_readonly_gate', reviewerStarted:false });
scenario('reviewer_write_source', { reviewerAction:'write-source' }, { exit:1, code:'reviewer_boundary_violation', reviewerStarted:true });
scenario('reviewer_write_other', { reviewerAction:'write-other' }, { exit:1, code:'reviewer_boundary_violation', reviewerStarted:true });
scenario('reviewer_delete_seed', { reviewerAction:'delete-seed' }, { exit:1, code:'reviewer_boundary_violation', reviewerStarted:true });
scenario('reviewer_mutate_builder', { reviewerAction:'mutate-builder' }, { exit:1, code:'builder_workdir_mutated', reviewerStarted:true });
scenario('reviewer_mutate_builder_result', { reviewerAction:'mutate-builder-result' }, { exit:1, code:'builder_artifact_mutated', reviewerStarted:true });
scenario('reviewer_commits', { reviewerAction:'commit' }, { exit:1, code:'reviewer_head_changed', reviewerStarted:true });
scenario('reviewer_exit_nonzero', { reviewerAction:'exit-nonzero' }, { exit:1, code:'reviewer_not_delivered', reviewerStarted:true });
scenario('reviewer_no_conclusion', { reviewerConclusion:null }, { exit:1, code:'review_conclusion_invalid', reviewerStarted:true });
scenario('reviewer_changes_requested', { reviewerConclusion:'CHANGES_REQUESTED' }, { exit:0, reviewerStarted:true });
scenario('reviewer_blocked', { reviewerConclusion:'BLOCKED' }, { exit:0, reviewerStarted:true });
// additional checks on failure-state status/rerun using builder_no_receipt fixture? create fresh
{
  const fx = buildFixture({ builderAction:'write-no-commit' });
  const r = runCli(fx, fx.root, runArgs(fx));
  const statePath = join(fx.stateDir,'state.json'); const s1 = readFileSync(statePath,'utf8');
  const st = runCli(fx, fx.root, ['dual-seat','status',`--state-dir=${fx.stateDir}`,'--json']);
  const stj = parse(st);
  const s2 = readFileSync(statePath,'utf8');
  const rr = runCli(fx, fx.root, runArgs(fx));
  results.status_failed = { exit: st.exit, ok: stj?.ok, status: stj?.status, command: stj?.command, error: stj?.error ?? null, noStack: noStack(st), stateBytesUnchanged: s1===s2, stateCodeAfter: JSON.parse(s2).code };
  results.rerun_failed_state = { exit: rr.exit, code: parse(rr)?.error?.code, stateBytesUnchanged: readFileSync(statePath,'utf8')===s1, noNewEvents: events(fx).length===1 };
}
// status missing/corrupt
{
  const root = mkdtempSync(join(tmpdir(),'pf-ds-status-')); const flowHome = root;
  const run = (args)=>{ const r=spawnSyncSimple(args, root, flowHome); return { exit:r.status, stdout:r.stdout, stderr:r.stderr }; };
  const { spawnSync } = await import('node:child_process');
  function spawnSyncSimple(args,cwd,fh){ return spawnSync(process.execPath,[D,...args],{cwd,encoding:'utf8',env:{...process.env,FLOW_HOME:fh}}); }
  const missing = run(['dual-seat','status',`--state-dir=${join(root,'none')}`,'--json']);
  const dir = join(root,'bad'); mkdirSync(dir); writeFileSync(join(dir,'state.json'),'{not json');
  const bad = run(['dual-seat','status',`--state-dir=${dir}`,'--json']);
  const dir2 = join(root,'shape'); mkdirSync(dir2); writeFileSync(join(dir2,'state.json'),JSON.stringify({schemaVersion:1,kind:'wrong'}));
  const shape = run(['dual-seat','status',`--state-dir=${dir2}`,'--json']);
  results.status_missing_corrupt = { missing: { exit:missing.exit, code: JSON.parse(missing.stdout).error?.code, noStack: noStack(missing) }, badJson: { exit:bad.exit, code: JSON.parse(bad.stdout).error?.code, noStack: noStack(bad) }, badShape: { exit:shape.exit, code: JSON.parse(shape.stdout).error?.code, noStack: noStack(shape) } };
}

console.log(JSON.stringify(results,null,2));