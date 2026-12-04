#!/usr/bin/env node
/**
 * observatory-detail.mjs — PF 观测台独立详情适配器（PF-OBS-01A4，懒加载入口）。
 *
 * 职责（只此一件）：对显式授权根内的 `project-status.v1` 快照做“按索引取正文”：
 * 只有卡片信封里已出现的 (docId, revision, locator) 三元组才能换取正文；本文件
 * 不实现任何有效性/批次/新鲜度判断（判断全部留在 `src/core/project-status.ts`，
 * 索引来自转调 `flow project-status --json` —— L-001/L-002：两入口同一投影）。
 *
 * 边界（PF-OBS-01 §三）：
 * - 只读：正文只来自授权根内的普通文件或有界 `git show`（`--no-optional-locks`）；
 *   不写文件、不动 git 索引、不跟随 symlink、绝不开白名单外的路径。
 * - 准入类型：plans/tasks/review/architecture 的 .md/.json；evidence 仅元数据
 *   （正文永不返回）；敏感名（token/secret/credential/.env/.local/台账 jsonl）拒绝。
 * - 主动内容/外部资源：正文按原文返回、只打标记（renderHint=inert），绝不抓取。
 * - 旧版本：当前索引没有该 docId 时，可按 (relPath, revision) 在有界 git 历史中
 *   定位；定位前对重建对象复跑与主路径同一套准入策略（evidence/敏感名同样拒绝，
 *   PF-OBS-01A4-FIX F-01）；定位不到返回明确的 `revision_unlocatable`（不是静默换版）。
 * - 输出恒为一行 JSON（observatory-detail.v1 信封），错误 {schemaVersion:1,ok:false,
 *   error:{code,message[,hint]}}；输入错误 exit 2、查询/拒绝错误 exit 1、成功 exit 0，
 *   均无堆栈。无墙钟字段：同一内容快照两次运行逐字节一致（两入口深相等的前提）。
 *
 * 用法：
 *   node plugin/observatory-detail.mjs get --root=<dir>[ --root=<dir>...] --doc=doc-<10hex>
 *     [--revision=<64hex>] [--locator=<indexed locator>] [--project-id=prj-<10hex>]
 *     [--batch=<id>] [--snapshot-id=<16hex>]
 *   授权根来自 --root 或环境变量 FLOW_PROJECT_STATUS_ROOTS（逗号分隔）；绝不默认 cwd。
 */

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, statSync, writeSync } from 'node:fs';
import { isAbsolute, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = process.env.PROJECT_FLOW_CLI ?? fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const SCHEMA = 'observatory-detail.v1';
/** Same 1 MiB ceiling the scan uses; bodies above it were never indexed as readable anyway. */
const MAX_BODY_BYTES = 1024 * 1024;
/** Bounded git-history probes for an out-of-index (relPath, revision) pair. */
const GIT_HISTORY_PROBES = 25;

const DOC_ID_RE = /^doc-[0-9a-f]{10}$/;
const REVISION_RE = /^[0-9a-f]{64}$/;
const SNAPSHOT_RE = /^[0-9a-f]{16}$/;
const PROJECT_ID_RE = /^prj-[0-9a-f]{10}$/;
const BATCH_RE = /^[A-Za-z0-9._-]{1,100}$/;
const ADMITTED_CATEGORIES = new Set(['plans', 'tasks', 'review', 'architecture']);
const ADMITTED_EXT = ['.md', '.json'];
/** Defense-in-depth name policy (belt on top of the index gate): never open these, ever. */
const SENSITIVE_RE =
  /(^|[/\\])\.(env|local)([/\\]|$)|[/\\](secrets?|credentials?|tokens?|private-keys?)([/\\]|$)|\.(env|local|pem|key|p12|pfx)$|id_rsa|[/\\]\.ssh[/\\]|agent-runs\.jsonl|quota\.jsonl|token[-_.]|secret[-_.]|credential|pass(word|wd)[-.]/i;

function sha256Buffer(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function emit(envelope, code) {
  // writeSync is required: when stdout is a pipe (MCP server capture), process.exit()
  // would drop the still-buffered line; the envelope must be complete at exit time.
  writeSync(1, `${JSON.stringify(envelope)}\n`);
  process.exit(code);
}

function fail(code, message, hint, extra = {}) {
  emit({ schemaVersion: 1, ok: false, error: { code, message, ...(hint ? { hint } : {}) }, ...extra }, code === 'input' ? 2 : 1);
}

// ---------------------------------------------------------------------------
// argument surface (strict: unknown keys and malformed ids never reach a process)
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const [sub, ...rest] = argv;
  if (sub !== 'get') fail('input', '未知子命令：只支持 `get`（用法见文件头注释）');
  const flags = { roots: [] };
  for (const item of rest) {
    if (item === '--json') continue;
    if (!item.startsWith('--')) fail('input', `无法识别的参数：${item}`);
    const eq = item.indexOf('=');
    if (eq < 0) fail('input', `参数需要 --name=value 形式：${item}`);
    const key = item.slice(2, eq);
    const value = item.slice(eq + 1);
    switch (key) {
      case 'root':
        flags.roots.push(value);
        break;
      case 'doc':
      case 'revision':
      case 'locator':
      case 'project-id':
      case 'batch':
      case 'snapshot-id':
        if (flags[key] !== undefined) fail('input', `参数 ${key} 重复`);
        flags[key] = value;
        break;
      default:
        fail('input', `未知参数：--${key}（只接受 root/doc/revision/locator/project-id/batch/snapshot-id）`);
    }
  }
  if (flags.doc === undefined || flags.doc === '') fail('input', '缺少 --doc（已索引的 docId，doc-<10hex>）');
  if (!DOC_ID_RE.test(flags.doc)) fail('input', `--doc 必须是 doc-<10 hex> 的已索引 ID，收到 ${flags.doc}`);
  if (flags.revision !== undefined && !REVISION_RE.test(flags.revision)) fail('input', '--revision 必须是 64 位十六进制 sha256');
  if (flags['snapshot-id'] !== undefined && !SNAPSHOT_RE.test(flags['snapshot-id'])) fail('input', '--snapshot-id 必须是 16 位十六进制快照 ID');
  if (flags['project-id'] !== undefined && !PROJECT_ID_RE.test(flags['project-id'])) fail('input', '--project-id 必须是 prj-<10hex>');
  if (flags.batch !== undefined && !BATCH_RE.test(flags.batch)) fail('input', '--batch 只允许字母/数字/._-（≤100）');
  if (flags.locator !== undefined && (flags.locator === '' || flags.locator.length > 512 || /[\u0000-\u001f]/.test(flags.locator))) {
    fail('input', '--locator 必须是非空、无控制字符、≤512 的字符串');
  }
  return flags;
}

function resolveRoots(flags) {
  let roots = flags.roots;
  if (roots.length === 0) {
    roots = (process.env.FLOW_PROJECT_STATUS_ROOTS ?? '')
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item !== '');
  }
  if (roots.length === 0) fail('input', '缺少授权根：project-status 详情只接受 --root 或 FLOW_PROJECT_STATUS_ROOTS，绝不默认 cwd');
  for (const root of roots) {
    let st;
    try {
      st = statSync(root);
    } catch {
      fail('input', `授权根不存在或不可读：${root}`);
    }
    if (!st.isDirectory()) fail('input', `授权根必须是目录：${root}`);
  }
  return roots;
}

// ---------------------------------------------------------------------------
// the one shared index: flow project-status --json (no judgement duplicated here)
// ---------------------------------------------------------------------------

function runCli(args) {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    encoding: 'utf8',
    timeout: 120_000,
    maxBuffer: 16 * 1024 * 1024,
    env: { ...process.env, NO_COLOR: '1', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' },
  });
  if (result.error !== undefined) return { status: 2, stdout: '', stderr: String(result.error.message ?? result.error) };
  return { status: result.status ?? 2, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
}

function scanIndex(roots) {
  const argv = ['project-status', '--json', '--limit=100'];
  for (const root of roots) argv.push(`--root=${root}`);
  const run = runCli(argv);
  let envelope;
  try {
    envelope = JSON.parse(run.stdout);
  } catch {
    fail('scan_failed', `flow project-status 返回不可解析输出（exit ${run.status}）`, (run.stderr || run.stdout).slice(0, 400) || undefined);
  }
  if (envelope.ok !== true) {
    fail('scan_failed', `索引扫描失败：${envelope?.error?.message ?? '未知错误'}`, envelope?.error?.code ?? undefined);
  }
  return envelope;
}

// ---------------------------------------------------------------------------
// git history (bounded, read-only): locate a revision that left the current index
// ---------------------------------------------------------------------------

function gitCall(dir, args) {
  const result = spawnSync('git', ['--no-optional-locks', ...args], {
    cwd: dir,
    encoding: 'buffer',
    timeout: 8_000,
    maxBuffer: MAX_BODY_BYTES + 1024,
    env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' },
  });
  if (result.error !== undefined || result.status !== 0) return null;
  return result.stdout;
}

/** Find (commit, content) whose sha256 equals revision within the bounded log window. */
function locateInHistory(dir, relPath, revision) {
  const log = gitCall(dir, ['log', '--format=%H', `-n${GIT_HISTORY_PROBES}`, '--', relPath]);
  if (log === null) return null;
  const commits = log.toString('utf8').split('\n').filter((line) => /^[0-9a-f]{40}$/.test(line));
  for (const commit of commits) {
    const blob = gitCall(dir, ['show', `${commit}:${relPath}`]);
    if (blob === null || blob.length > MAX_BODY_BYTES) continue;
    if (sha256Buffer(blob) === revision) return { commit, text: blob.toString('utf8') };
  }
  return null;
}

// ---------------------------------------------------------------------------
// section extraction from the indexed locator (render anchors, no second parser)
// ---------------------------------------------------------------------------

function extractSection(text, locator) {
  const secMatch = /^(.*?)#sec=(.+)$/.exec(locator);
  if (secMatch !== null && secMatch[2] !== undefined) {
    const title = secMatch[2].trim();
    const lines = text.split('\n');
    const heading = new RegExp(`^\\s{0,3}#{1,6}\\s+${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`);
    let start = -1;
    let level = 0;
    for (let i = 0; i < lines.length; i += 1) {
      if (heading.test(lines[i])) {
        start = i;
        level = (lines[i].match(/#/g) ?? []).length;
        break;
      }
    }
    if (start < 0) return { kind: 'sec', title, found: false, text: '' };
    let end = lines.length;
    for (let i = start + 1; i < lines.length; i += 1) {
      const m = /^\s{0,3}(#{1,6})\s+/.exec(lines[i]);
      if (m !== null && m[1] !== undefined && m[1].length <= level) {
        end = i;
        break;
      }
    }
    return { kind: 'sec', title, found: true, text: lines.slice(start + 1, end).join('\n').replace(/\n+$/, '') + '\n' };
  }
  const lineMatch = /^(.*?):(\d+)$/.exec(locator);
  if (lineMatch !== null && lineMatch[2] !== undefined) {
    const lineNo = Number(lineMatch[2]);
    const lines = text.split('\n');
    if (Number.isInteger(lineNo) && lineNo >= 1 && lineNo <= lines.length) {
      const from = Math.max(0, lineNo - 4);
      const to = Math.min(lines.length, lineNo + 3);
      return { kind: 'line', title: `${lineMatch[1]}:${lineNo}`, found: true, text: lines.slice(from, to).join('\n') + '\n' };
    }
    return { kind: 'line', title: String(locator), found: false, text: '' };
  }
  return null;
}

// ---------------------------------------------------------------------------
// active-content / external-resource classification (flag only, never rewrite, never fetch)
// ---------------------------------------------------------------------------

function classifyActiveContent(body) {
  const htmlActive = /<\s*(script|iframe|object|embed|form|style|link)\b|javascript:\s*|data:text\/html|\bsrcdoc\s*=/i.test(body);
  const externalLinks = (body.match(/\]\(\s*https?:\/\/[^\s)]+/gi) ?? []).length;
  const remoteImages = (body.match(/!\[[^\]]*\]\(\s*(?:https?:)?\/\/[^\s)]+/gi) ?? []).length;
  return { htmlActiveElements: htmlActive, externalLinks, remoteImages, renderHint: 'inert' };
}

// ---------------------------------------------------------------------------
// index lookup
// ---------------------------------------------------------------------------

function findIndexed(envelope, docId, projectId) {
  const projects = [...(envelope.projects ?? [])].sort((a, b) => String(a.projectId).localeCompare(String(b.projectId)));
  for (const project of projects) {
    if (projectId !== undefined && project.projectId !== projectId) continue;
    const doc = (project.documents ?? []).find((item) => item.docId === docId);
    if (doc === undefined) continue;
    const evidence = (envelope.evidence ?? []).find((item) => item.docId === docId && item.projectId === project.projectId);
    return { project, doc, evidence: evidence ?? null };
  }
  return null;
}

function findRelPathHits(envelope, relPath, projectId) {
  const hits = [];
  for (const project of envelope.projects ?? []) {
    if (projectId !== undefined && project.projectId !== projectId) continue;
    for (const doc of project.documents ?? []) {
      if (doc.relPath === relPath) {
        const evidence = (envelope.evidence ?? []).find((item) => item.docId === doc.docId && item.projectId === project.projectId);
        hits.push({ project, doc, evidence: evidence ?? null });
      }
    }
  }
  return hits;
}

function worktreePath(project, worktreeId) {
  const wt = (project.worktrees ?? []).find((item) => item.worktreeId === worktreeId);
  return wt?.path ?? project.path;
}

/** Containment + plain-file + non-symlink checks before any read (defense in depth). */
function safeRead(dir, relPath) {
  if (relPath.startsWith('/') || relPath.includes('..') || relPath.includes('\u0000')) {
    return { error: 'traversal_blocked' };
  }
  const absolute = resolve(join(dir, relPath));
  let realDir;
  let realFile;
  try {
    realDir = statSync(dir).isDirectory() ? resolve(dir) : null;
    const st = lstatSync(absolute);
    if (st.isSymbolicLink()) return { error: 'symlink_refused' };
    if (!st.isFile()) return { error: 'not_a_plain_file' };
    if (st.size > MAX_BODY_BYTES) return { error: 'oversized' };
    realFile = resolve(absolute);
  } catch {
    return { error: 'not_readable' };
  }
  if (realDir === null || !(realFile === realDir || realFile.startsWith(realDir + sep))) {
    return { error: 'traversal_blocked' };
  }
  try {
    const text = readFileSync(absolute, 'utf8');
    return { text, sha: sha256Buffer(Buffer.from(text, 'utf8')) };
  } catch {
    return { error: 'not_readable' };
  }
}

function policyGate(doc) {
  if (doc.category === 'evidence') {
    fail('evidence_metadata_only', 'evidence 文档仅投影元数据，正文不经详情入口开放', '看 documents[]/evidence[] 的 kind、docId、revision 与 locator');
  }
  if (!ADMITTED_CATEGORIES.has(doc.category)) fail('category_not_admitted', `类别 ${doc.category} 不在准入正文类型内`);
  const lower = String(doc.relPath).toLowerCase();
  if (!ADMITTED_EXT.some((ext) => lower.endsWith(ext))) fail('type_not_admitted', '正文只允许 .md/.json 准入类型');
  if (SENSITIVE_RE.test(doc.relPath)) fail('sensitive_path', '敏感命名路径不开放正文（仅元数据）');
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------

function main() {
  const flags = parseArgs(process.argv.slice(2));
  const roots = resolveRoots(flags);
  const envelope = scanIndex(roots);
  const snapshotId = String(envelope.snapshotId);
  const snapshotStale = flags['snapshot-id'] !== undefined && flags['snapshot-id'] !== snapshotId;
  const retained = {
    projectId: flags['project-id'] ?? null,
    batch: flags.batch ?? null,
    snapshotIdRequested: flags['snapshot-id'] ?? null,
    locator: flags.locator ?? null,
  };

  const hit = findIndexed(envelope, flags.doc, flags['project-id']);
  let project;
  let doc;
  let revision;
  let locator;
  let source;
  let body;
  let revisionDrift = false;

  if (hit !== null) {
    ({ project, doc } = hit);
    locator = doc.locator;
    policyGate(doc);
    if (flags.locator !== undefined && flags.locator !== doc.locator && flags.locator !== doc.relPath) {
      fail('locator_mismatch', `--locator 与索引 locator 不一致（${String(doc.locator)}）`, '只接受已索引的 (docId, revision, locator) 三元组', { retained });
    }
    if (flags.revision !== undefined && flags.revision !== (hit.evidence?.revision ?? null)) {
      // caller asked for another version of a still-indexed path: locate it in bounded git history
      const dir = worktreePath(project, hit.evidence?.worktreeId);
      const found = locateInHistory(dir, doc.relPath, flags.revision);
      if (found === null) {
        fail('revision_unlocatable', `请求的 revision 不在当前索引，也未在有界 git 历史（≤${GIT_HISTORY_PROBES} 次探针）中定位`, undefined, {
          retained,
          document: { docId: doc.docId, relPath: doc.relPath, indexedRevision: hit.evidence?.revision ?? null },
        });
      }
      revision = flags.revision;
      source = { kind: 'git', commit: found.commit };
      body = found.text;
    } else {
      revision = hit.evidence?.revision ?? null;
      if (revision === null) fail('not_readable', '索引显示该版本正文未被读取（超限/损坏），无安全正文', undefined, { retained });
      const dir = worktreePath(project, hit.evidence?.worktreeId);
      const read = safeRead(dir, doc.relPath);
      if (read.error !== undefined) {
        fail(read.error, `正文读取被拒绝：${read.error}`, undefined, { retained });
      }
      revisionDrift = read.sha !== revision;
      revision = read.sha;
      source = { kind: 'working-copy', commit: null };
      body = read.text;
    }
  } else {
    // out-of-index lookup: only an indexed relPath (authorization anchor) + the exact
    // (relPath, revision) formula may open a historical version.
    if (flags.revision === undefined || flags.locator === undefined) {
      const extra = snapshotStale ? { snapshotId, snapshotStale, retained } : { retained };
      fail(
        'not_indexed',
        'docId 不在当前授权根的 project-status.v1 索引内' + (snapshotStale ? '（且请求的 snapshot 已过期）' : ''),
        snapshotStateHint(snapshotStale),
        extra,
      );
    }
    const relPath = flags.locator.split('#')[0].replace(/:\d+$/, '');
    const anchorHits = findRelPathHits(envelope, relPath, flags['project-id']);
    if (anchorHits.length === 0) fail('not_indexed', 'locator 指向的路径不在授权根的索引内，拒绝（目录逃逸不可读）', undefined, { retained });
    const recomputed = 'doc-' + sha256Buffer(Buffer.from(relPath + '#' + flags.revision, 'utf8')).slice(0, 10);
    if (recomputed !== flags.doc) {
      fail('docid_mismatch', 'docId 与 (relPath, revision) 不一致：三元组被篡改或过期', undefined, { retained });
    }
    revision = flags.revision;
    locator = flags.locator;
    // PF-OBS-01A4-FIX (audit F-01): rebuild the historical doc BEFORE any git probe and
    // re-run the same admission gate the indexed hit path uses (category/type/sensitive).
    // Evidence stays metadata-only and sensitive names stay refused through this branch too.
    doc = {
      docId: flags.doc,
      category: anchorCategory(anchorHits, relPath),
      relPath,
      title: null,
      taskId: null,
      batchId: null,
      locator: flags.locator,
      // PF-OBS-01A3-F2 caliber: "not re-judged" is undecidable => state=unknown/value=null,
      // never a known fact carrying the string 'unknown'. The view below maps it to 'unknown'.
      freshness: { value: null, state: 'unknown', reason: 'historical version served from git; freshness of the old revision is not re-judged here' },
    };
    policyGate(doc);
    let located = null;
    for (const anchor of anchorHits) {
      const dir = worktreePath(anchor.project, anchor.evidence?.worktreeId);
      const found = locateInHistory(dir, relPath, revision);
      if (found !== null) {
        located = { ...found, project: anchor.project };
        break;
      }
    }
    if (located === null) {
      fail('revision_unlocatable', `旧 revision 无法在授权根内有界定（≤${GIT_HISTORY_PROBES} 次探针）定位`, undefined, {
        retained,
        document: { docId: flags.doc, relPath },
        snapshotId,
        snapshotStale,
      });
    }
    project = located.project;
    source = { kind: 'git', commit: located.commit };
    body = located.text;
  }

  const section = locator !== null && locator !== undefined ? extractSection(body, String(locator)) : null;
  const out = {
    schemaVersion: 1,
    ok: true,
    schema: SCHEMA,
    snapshotId,
    snapshotStale,
    retained: {
      ...retained,
      projectId: project.projectId,
      batch: flags.batch ?? doc.batchId ?? null,
      locator,
    },
    document: {
      docId: doc.docId,
      projectId: project.projectId,
      projectName: project.name ?? null,
      category: doc.category,
      relPath: doc.relPath,
      title: doc.title ?? null,
      taskId: doc.taskId ?? null,
      batchId: doc.batchId ?? null,
      revision,
      indexedRevision: hit?.evidence?.revision ?? null,
      revisionDrift,
      locator,
      // PF-OBS-01A3-F2: expose the value only for a state=known Fact; every undecidable or
      // legacy shape maps to the tri-state string 'unknown' — never null, never empty.
      freshness: doc.freshness?.state === 'known' ? (doc.freshness?.value ?? 'unknown') : 'unknown',
      freshnessReason: doc.freshness?.reason ?? null,
      docCommit: doc.docCommit ?? null,
      docBlob: doc.docBlob ?? null,
      targetHead: doc.targetHead ?? null,
    },
    source,
    section,
    body,
    activeContent: classifyActiveContent(body),
    limits: { maxBodyBytes: MAX_BODY_BYTES, gitHistoryProbes: GIT_HISTORY_PROBES },
  };
  emit(out, 0);
}

function snapshotStateHint(stale) {
  return stale
    ? '重新运行卡片数据源 flow_project_status 获取新快照；旧快照的 docId 不保证仍被索引。'
    : '用 flow_project_status 的 documents[]/evidence[] 中的三元组调用本入口。';
}

function anchorCategory(anchorHits, relPath) {
  for (const hit of anchorHits) {
    if (hit.doc.category !== undefined) return hit.doc.category;
  }
  return String(relPath).includes('/tasks/') ? 'tasks' : 'plans';
}

try {
  main();
} catch (error) {
  // any unexpected throw still yields the JSON error contract, never a stack dump
  emit({ schemaVersion: 1, ok: false, error: { code: 'internal', message: String(error?.message ?? 'unknown error').slice(0, 300) } }, 1);
}
