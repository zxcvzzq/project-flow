#!/usr/bin/env node
// Hidden behavioural grader for the four PF-TOKEN-02-EVAL-01 stimuli.
// Kept outside every model-readable clone. Usage:
//   node grade-eval-tasks.mjs T1 [--repo=/abs/path/to/clone]
// stdout is one JSON object; exit 0 iff all checks pass.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const task = process.argv[2];
let repo = process.cwd();
for (const arg of process.argv.slice(3)) if (arg.startsWith('--repo=')) repo = resolve(arg.slice(7));
const taskNames = { T1: 'PF-TOKEN-02-EVAL-01-T1', T2: 'PF-TOKEN-02-EVAL-01-T2', T3: 'PF-TOKEN-02-EVAL-01-T3', T4: 'PF-TOKEN-02-EVAL-01-T4' };
if (!taskNames[task]) { console.log(JSON.stringify({ schemaVersion: 1, ok: false, error: 'usage: grade-eval-tasks.mjs T1|T2|T3|T4 [--repo=<clone>]' })); process.exit(2); }
const checks = [];
async function check(name, fn) { try { await fn(); checks.push({ name, ok: true }); } catch (e) { checks.push({ name, ok: false, error: e instanceof Error ? e.message : String(e) }); } }
const mod = async (rel) => import(pathToFileURL(join(repo, rel)).href);
const run = (argv, opts = {}) => spawnSync(process.execPath, argv, { cwd: repo, encoding: 'utf8', timeout: 45000, ...opts });

if (task === 'T1') {
  let p;
  await check('export parseCsvLine', async () => { p = await mod('src/core/csv-line.ts'); assert.equal(typeof p.parseCsvLine, 'function'); });
  await check('plain fields', () => assert.deepEqual(p.parseCsvLine('a,b,c'), ['a', 'b', 'c']));
  await check('quoted comma and escaped quote', () => { assert.deepEqual(p.parseCsvLine('"a,b",c'), ['a,b', 'c']); assert.deepEqual(p.parseCsvLine('"a""b"'), ['a"b']); });
  await check('empty and trailing fields', () => { assert.deepEqual(p.parseCsvLine(''), ['']); assert.deepEqual(p.parseCsvLine('a,,b,'), ['a', '', 'b', '']); assert.deepEqual(p.parseCsvLine('"a",'), ['a', '']); });
  await check('no trimming or backslash unescaping', () => { assert.deepEqual(p.parseCsvLine(' a ,"b "'), [' a ', 'b ']); assert.deepEqual(p.parseCsvLine('a\\b,c'), ['a\\b', 'c']); });
  await check('invalid inputs throw', () => { for (const s of ['"unterminated', 'a"b,c', 'a,"b"x,c', 'a\nb']) assert.throws(() => p.parseCsvLine(s)); });
}

if (task === 'T2') {
  let p;
  await check('export summarizeJsonl', async () => { p = await mod('src/core/jsonl-summary.ts'); assert.equal(typeof p.summarizeJsonl, 'function'); });
  await check('valid/invalid line classification', () => { assert.deepEqual(p.summarizeJsonl('{"a":1}\n\nnot-json\n[1,2]\n42\nnull\n{"b":2,"a":3}\n'), { nonEmptyLines: 6, validObjects: 2, invalidLines: 4, keys: ['a', 'b'] }); });
  await check('CRLF and empty input', () => { assert.deepEqual(p.summarizeJsonl('{"x":1}\r\n\r\n{"y":2}\r\n'), { nonEmptyLines: 2, validObjects: 2, invalidLines: 0, keys: ['x', 'y'] }); assert.deepEqual(p.summarizeJsonl(''), { nonEmptyLines: 0, validObjects: 0, invalidLines: 0, keys: [] }); });
  await check('top-level keys only and sort', () => { const r = p.summarizeJsonl('{"z":{"nested":1},"a":0}'); assert.deepEqual(r.keys, ['a', 'z']); });
  const dir = mkdtempSync(join(tmpdir(), 'pf-eval-t2-'));
  try {
    const good = join(dir, 'good.jsonl'); writeFileSync(good, '{"b":2}\n{"a":1}\nbad\n', 'utf8');
    await check('CLI JSON success', () => { const r = run(['src/tools/jsonl-summary.ts', '--file=' + good, '--json']); assert.equal(r.status, 0, r.stderr); assert.deepEqual(JSON.parse(r.stdout.trim()), { schemaVersion: 1, ok: true, nonEmptyLines: 3, validObjects: 2, invalidLines: 1, keys: ['a', 'b'] }); });
    await check('CLI usage exit 2 without stack', () => { const r = run(['src/tools/jsonl-summary.ts']); assert.equal(r.status, 2); assert.doesNotMatch((r.stdout || '') + (r.stderr || ''), /\n\s+at /); });
    await check('CLI unreadable file exit 2', () => { const r = run(['src/tools/jsonl-summary.ts', '--file=' + join(dir, 'absent.jsonl'), '--json']); assert.equal(r.status, 2); });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

if (task === 'T3') {
  let p;
  await check('export parseDiffStats', async () => { p = await mod('src/core/diff-stats.ts'); assert.equal(typeof p.parseDiffStats, 'function'); });
  await check('empty and arbitrary text', () => { assert.deepEqual(p.parseDiffStats(''), { files: 0, additions: 0, deletions: 0 }); assert.deepEqual(p.parseDiffStats('+++ heading\n--- other\n+ok\n-bad\n'), { files: 0, additions: 1, deletions: 1 }); });
  await check('multi-file counts and header exclusions', () => { const s = ['diff --git a/a b/a','--- a/a','+++ b/a','@@ -1,2 +1,2 @@','-old','+new','+extra',' context','diff --git a/b b/b','--- /dev/null','+++ b/b','@@ -0,0 +1 @@','+hello',''].join('\n'); assert.deepEqual(p.parseDiffStats(s), { files: 2, additions: 3, deletions: 1 }); });
  await check('CRLF works', () => { assert.deepEqual(p.parseDiffStats('diff --git a/x b/x\r\n--- a/x\r\n+++ b/x\r\n@@ -1 +1 @@\r\n-old\r\n+new\r\n'), { files: 1, additions: 1, deletions: 1 }); });
}

if (task === 'T4') {
  let p;
  await check('export listTaskIds', async () => { p = await mod('src/core/task-ids.ts'); assert.equal(typeof p.listTaskIds, 'function'); });
  const root = mkdtempSync(join(tmpdir(), 'pf-eval-t4-'));
  try {
    const tdir = join(root, 'docs/engineering/tasks'); mkdirSync(tdir, { recursive: true });
    writeFileSync(join(tdir, 'b.task.json'), JSON.stringify({ id: 'B-2' }));
    writeFileSync(join(tdir, 'a.task.json'), JSON.stringify({ id: 'A-1' }));
    writeFileSync(join(tdir, 'ignore.json'), 'not json');
    writeFileSync(join(tdir, 'note.txt'), 'not a task');
    await check('sorted ids, ignores non-task files', () => assert.deepEqual(p.listTaskIds(root), ['A-1', 'B-2']));
    await check('duplicate ids retained', () => { writeFileSync(join(tdir, 'c.task.json'), JSON.stringify({ id: 'A-1' })); assert.deepEqual(p.listTaskIds(root), ['A-1', 'A-1', 'B-2']); rmSync(join(tdir, 'c.task.json')); });
    await check('CLI JSON success', () => { const r = run(['src/cli.ts', 'task', 'ids', '--dir=' + root, '--json']); assert.equal(r.status, 0, r.stderr); assert.deepEqual(JSON.parse(r.stdout.trim()), { schemaVersion: 1, ok: true, ids: ['A-1', 'B-2'] }); });
    await check('CLI unknown option exit 2', () => { const r = run(['src/cli.ts', 'task', 'ids', '--dir=' + root, '--json', '--bogus']); assert.equal(r.status, 2); });
    writeFileSync(join(tdir, 'bad.task.json'), '{broken');
    await check('malformed task throws', () => assert.throws(() => p.listTaskIds(root), /bad\.task\.json/));
    await check('CLI malformed task exit 2 no stack', () => { const r = run(['src/cli.ts', 'task', 'ids', '--dir=' + root, '--json']); assert.equal(r.status, 2); assert.doesNotMatch((r.stdout || '') + (r.stderr || ''), /\n\s+at /); });
  } finally { rmSync(root, { recursive: true, force: true }); }
}

const ok = checks.length > 0 && checks.every(c => c.ok);
console.log(JSON.stringify({ schemaVersion: 1, taskId: taskNames[task], ok, checks }, null, 2));
process.exit(ok ? 0 : 1);
