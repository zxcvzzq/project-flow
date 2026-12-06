import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SERVER = join(ROOT, 'plugin/mcp-server.mjs');
const CLI = join(ROOT, 'src/cli.ts');
const KIT = join(ROOT, 'docs/kit');
const FIXTURES = join(ROOT, 'tests/fixtures/check-return');
const BRIEF_FIXTURES = join(ROOT, 'tests/fixtures/brief');
const BRIEF_ROLE_CARD = join(BRIEF_FIXTURES, 'role-card.md');
const BRIEF_NO_EXPERIENCE = join(BRIEF_FIXTURES, 'no-experience.json');
/** Each test file gets its own FLOW_HOME so the real ~/.project-flow is never touched. */
const TEST_HOME = join(mkdtempSync(join(tmpdir(), 'flow-mcp-home-')), 'home');

function rpc(messages: unknown[], env: Record<string, string> = {}): Record<string, any>[] {
  const input = `${messages.map((message) => JSON.stringify(message)).join('\n')}\n`;
  const result = spawnSync(process.execPath, [SERVER], {
    cwd: ROOT,
    input,
    encoding: 'utf8',
    timeout: 60_000,
    env: { ...process.env, PROJECT_FLOW_CLI: CLI, FLOW_HOME: TEST_HOME, ...env },
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout
    .trim()
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => JSON.parse(line) as Record<string, any>);
}

test('MCP initialize/tools/list: protocol and read-only tool set', () => {
  const responses = rpc([
    {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'test', version: '1' },
      },
    },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/list' },
  ]);

  assert.equal(responses.length, 2);
  const init = responses[0]?.result;
  assert.equal(init?.protocolVersion, '2025-06-18');
  assert.equal(init?.serverInfo?.name, 'project-flow');

  const tools = (responses[1]?.result?.tools ?? []) as Array<{
    name: string;
    annotations?: { readOnlyHint?: boolean };
  }>;
  assert.deepEqual(
    tools.map((tool) => tool.name).sort(),
    [
      'flow_audit_brief',
      'flow_audit_check',
      'flow_audit_mark',
      'flow_audit_score',
      'flow_audit_status',
      'flow_auto_status',
      'flow_brief',
      'flow_check_return',
      'flow_doctor',
      'flow_document_body',
      'flow_evidence_add',
      'flow_evidence_repair',
      'flow_evidence_verify',
      'flow_handoff',
      'flow_lesson_add',
      'flow_lesson_suggest',
      'flow_log',
      'flow_project_status',
      'flow_score',
      'flow_scorecard',
      'flow_version',
    ],
  );
  assert.ok(!tools.some((tool) => tool.name === 'flow_gate'), 'gate is not exposed (it runs arbitrary configured commands)');
  for (const name of ['flow_evidence_add', 'flow_lesson_add', 'flow_audit_mark', 'flow_evidence_repair']) {
    assert.equal(tools.find((tool) => tool.name === name)?.annotations?.readOnlyHint, false, `${name} must be marked as a write tool`);
  }
  assert.equal(tools.find((tool) => tool.name === 'flow_doctor')?.annotations?.readOnlyHint, true);
  assert.equal(tools.find((tool) => tool.name === 'flow_project_status')?.annotations?.readOnlyHint, true, 'project status must be marked read-only');
});

test('MCP tools/call flow_version: returns schemaVersion JSON', () => {
  const responses = rpc([
    {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-06-18', capabilities: {} },
    },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: { name: 'flow_version', arguments: {} },
    },
  ]);

  const call = responses[1]?.result;
  assert.equal(call?.isError, undefined);
  const text = call?.content?.[0]?.text as string;
  const data = JSON.parse(text) as { schemaVersion: number; name: string; version: string };
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.name, 'project-flow');
  assert.match(data.version, /^\d+\.\d+\.\d+$/);
});

test('MCP tools/call read-only: audit status and log are queryable', () => {
  const responses = rpc([
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'flow_audit_status', arguments: {} } },
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'flow_log', arguments: { stats: true, limit: 3 } } },
  ]);
  const status = responses[1]?.result;
  // When the report is behind HEAD, audit status exits 1 (drift) but still returns parseable JSON; isError only means a non-zero exit code.
  const statusText = JSON.parse(status?.content?.[0]?.text) as { reportPath: string; drift: boolean };
  assert.equal(typeof statusText.reportPath, 'string');
  assert.equal(typeof statusText.drift, 'boolean');

  const log = responses[2]?.result;
  assert.equal(log?.isError, undefined);
  const logText = JSON.parse(log?.content?.[0]?.text) as { stats: unknown[] };
  assert.ok(Array.isArray(logText.stats));
});

test('MCP write tools: confirm=false previews only, executes nothing', () => {
  const responses = rpc([
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: {
        name: 'flow_audit_mark',
        arguments: { id: 'G1', na: '无登录面', review_by: '2027-04-26', confirm: false },
      },
    },
    {
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: {
        name: 'flow_evidence_add',
        arguments: { from: '/tmp/not-exist.log', topic: 'demo', confirm: false },
      },
    },
  ]);
  for (const index of [1, 2]) {
    const call = responses[index]?.result;
    assert.equal(call?.isError, undefined);
    const data = JSON.parse(call?.content?.[0]?.text) as {
      dryRun: boolean;
      tool: string;
      wouldRun: string[];
    };
    assert.equal(data.dryRun, true);
    assert.ok(data.wouldRun.length > 0);
    assert.match(data.wouldRun[0] ?? '', /audit|evidence/);
  }
});

test('MCP write tools: audit mark confirm=true really writes (temp project)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'flow-mcp-write-'));
  try {
    writeFileSync(
      join(dir, '.flow.json'),
      `${JSON.stringify({ project: 'mcp-write', kit: { path: KIT, version: 'v4.5' } }, null, 2)}\n`,
      'utf8',
    );
    const init = spawnSync(process.execPath, [CLI, 'audit', 'init', `--dir=${dir}`, '--json'], {
      encoding: 'utf8',
    });
    assert.equal(init.status, 0, init.stderr);

    const responses = rpc([
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      {
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: {
          name: 'flow_audit_mark',
          arguments: { id: 'G1', na: '无登录面', review_by: '2027-04-26', dir, confirm: true },
        },
      },
    ]);
    const call = responses[1]?.result;
    assert.equal(call?.isError, undefined);
    const evidence = JSON.parse(
      readFileSync(join(dir, 'docs/engineering/audit/evidence.json'), 'utf8'),
    ) as { items: Record<string, { na?: boolean; reason?: string }> };
    assert.equal(evidence.items.G1?.na, true);
    assert.equal(evidence.items.G1?.reason, '无登录面');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('MCP write tools: evidence add confirm=true really registers (temp project)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'flow-mcp-evidence-'));
  try {
    const source = join(dir, 'note.txt');
    writeFileSync(source, '证据内容\n', 'utf8');
    const responses = rpc([
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      {
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: {
          name: 'flow_evidence_add',
          arguments: { from: source, topic: 'mcp-evidence', dir, date: '2026-10-26', confirm: true },
        },
      },
    ]);
    const call = responses[1]?.result;
    assert.equal(call?.isError, undefined);
    const index = JSON.parse(
      readFileSync(join(dir, 'docs/engineering/evidence/index.json'), 'utf8'),
    ) as Array<{ name: string }>;
    assert.deepEqual(
      index.map((entry) => entry.name),
      ['mcp-evidence-2026-10-26.txt'],
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** Generic-library fixture: README entry table (ID/topic/when to use/maturity/scope). */
const KIT_README = [
  '# 启动包通用经验',
  '',
  '## 条目',
  '',
  '| ID | 主题 | 使用时机 | 成熟度 / 作用域 |',
  '|---|---|---|---|',
  '| LESSON-GEN-001 | 测试先证明命中目标，再验证正反路径 | 路由、配置、协议、权限和边界测试 | E1 / GLOBAL |',
  '| LESSON-GEN-006 | 派生文档与生成物要从单一来源确定性刷新 | Schema、覆盖率、权限/API 清单等变化 | E1 / GLOBAL |',
  '| LESSON-GEN-013 | 守卫/门禁自身要能证明会红，并防缓存假绿 | 新增 CI 步骤、静态守卫、类型检查 | E1 / GLOBAL |',
  '',
].join('\n');

const PROJECT_LEDGER = [
  '# 项目经验台账',
  '',
  '## L-001 · 派生文档只维护一个权威输入',
  '- 状态：CANDIDATE',
  '- 来源：docs/engineering/tasks/交付-A.md @ f807d5d',
  '- 收录日期：2026-10-20',
  '- 触发信号：文档生成与刷新',
  '- 一句话结论：派生文档只维护一个权威输入，不双写两套结论',
  '- 证据：docs/DESIGN.md',
  '- 适用范围：文档生成',
  '- 失效条件：文档不再由脚本生成',
  '- 复核日期：2026-10-20',
  '- 内容哈希：aaaaaaaaaaaa',
  '',
].join('\n');

/** Temp project + temp kit: project ledger and the starter-kit general-lessons README in place. */
function kitProject(): { base: string; dir: string } {
  const base = mkdtempSync(join(tmpdir(), 'flow-mcp-kit-'));
  const dir = join(base, 'project');
  const kitRoot = join(base, 'kit');
  const ledger = join(dir, 'docs/engineering/ledger/经验台账.md');
  mkdirSync(dirname(ledger), { recursive: true });
  writeFileSync(ledger, PROJECT_LEDGER, 'utf8');
  const kitDir = join(kitRoot, '06-通用经验');
  mkdirSync(kitDir, { recursive: true });
  writeFileSync(join(kitDir, 'README.md'), KIT_README, 'utf8');
  writeFileSync(
    join(dir, '.flow.json'),
    `${JSON.stringify({ project: 'mcp-kit', kit: { path: kitRoot, version: 'v4.5' } }, null, 2)}\n`,
    'utf8',
  );
  return { base, dir };
}

test('MCP flow_lesson_suggest: include_kit passes --include-kit, default merges operator + project', () => {
  const { base, dir } = kitProject();
  try {
    const responses = rpc([
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      {
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: {
          name: 'flow_lesson_suggest',
          arguments: { tag: '文档', dir, include_kit: true, limit: 10 },
        },
      },
      {
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: { name: 'flow_lesson_suggest', arguments: { tag: '文档', dir, limit: 10 } },
      },
      {
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: { name: 'flow_lesson_suggest', arguments: { tag: '文档', dir, include_kit: 'yes' } },
      },
    ]);

    const withKit = responses[1]?.result;
    assert.equal(withKit?.isError, undefined);
    const kitData = JSON.parse(withKit?.content?.[0]?.text) as {
      includeKit?: boolean;
      kit?: { state: string; entries: number };
      entries: Array<{ id: string; source?: string }>;
    };
    assert.equal(kitData.includeKit, true, 'include_kit must pass --include-kit through (only then does the JSON carry includeKit)');
    assert.equal(kitData.kit?.state, 'ok');
    assert.ok(kitData.entries.some((entry) => entry.id === 'L-001' && entry.source === 'project'));
    assert.ok(
      kitData.entries.some((entry) => entry.id === 'LESSON-GEN-006' && entry.source === 'kit'),
      'kit entries must carry source=kit',
    );

    const legacy = responses[2]?.result;
    assert.equal(legacy?.isError, undefined);
    const legacyData = JSON.parse(legacy?.content?.[0]?.text) as {
      includeKit?: unknown;
      kit?: unknown;
      operator?: { state: string; entries: number };
      entries: Array<{ id: string; source?: string }>;
    };
    assert.equal(legacyData.includeKit, undefined, 'default calls must not include includeKit');
    assert.equal(legacyData.kit, undefined, 'default calls must not include kit');
    assert.equal(legacyData.operator?.state, 'missing', 'a missing operator ledger must be visible');
    assert.equal(legacyData.operator?.entries, 0);
    assert.ok(legacyData.entries.length > 0);
    assert.ok(
      legacyData.entries.every((entry) => entry.source === 'project'),
      'default two-source merge: project entries carry source=project',
    );

    assert.equal(responses[3]?.error?.code, -32602, 'a non-boolean include_kit must be an argument error');
    assert.match(responses[3]?.error?.message ?? '', /include_kit/);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('MCP flow_check_return: stderr warning becomes the second content block, first block stays parseable JSON', () => {
  const responses = rpc([
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: {
        name: 'flow_check_return',
        // The good fixture task has no experience record; omitting --base also adds a limited-scope warning.
        arguments: {
          task: join(FIXTURES, 'good/task.json'),
          receipt: join(FIXTURES, 'good/receipt.md'),
        },
      },
    },
  ]);

  const call = responses[1]?.result;
  assert.equal(call?.isError, undefined, 'the good fixture has no findings; a warning does not change the exit code');
  assert.equal(call?.content?.length, 2, 'a stderr warning must append a second text block');
  const data = JSON.parse(call?.content?.[0]?.text) as { schemaVersion: number; findings: unknown[] };
  assert.equal(data.schemaVersion, 1);
  assert.ok(Array.isArray(data.findings));
  assert.doesNotMatch(call?.content?.[0]?.text ?? '', /Warning:/, 'the first block is CLI stdout only');

  const warning = call?.content?.[1];
  assert.equal(warning?.type, 'text');
  assert.match(warning?.text ?? '', /experience record/);
  assert.match(warning?.text ?? '', /lesson suggest/);

  // Error path unchanged: exit 2 is still a single JSON error envelope + isError.
  const errorResponses = rpc([
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: {
        name: 'flow_check_return',
        arguments: { task: join(tmpdir(), 'no-such-task.json'), receipt: join(FIXTURES, 'good/receipt.md') },
      },
    },
  ]);
  const errorCall = errorResponses[1]?.result;
  assert.equal(errorCall?.isError, true);
  assert.equal(errorCall?.content?.length, 1);
  const envelope = JSON.parse(errorCall?.content?.[0]?.text) as { ok: boolean };
  assert.equal(envelope.ok, false);
});

test('MCP flow_brief: no experience record passes the warning through as a second content block, first block stays the task book', () => {
  const responses = rpc([
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: {
        name: 'flow_brief',
        arguments: { task: BRIEF_NO_EXPERIENCE, role_card: BRIEF_ROLE_CARD },
      },
    },
  ]);

  const call = responses[1]?.result;
  assert.equal(call?.isError, undefined, 'a warning does not change the exit code');
  assert.equal(call?.content?.length, 2, 'a stderr warning must append a second text block');
  const markdown = call?.content?.[0]?.text ?? '';
  assert.match(markdown, /^# Task book · P0C-02-NOEXP 无经验候选$/m, 'the first block is still the task book Markdown');
  assert.match(markdown, /^## Experience$/m);
  assert.doesNotMatch(markdown, /no experience record/, 'the warning must not leak into the task-book block');

  const warning = call?.content?.[1];
  assert.equal(warning?.type, 'text');
  assert.match(warning?.text ?? '', /no experience record/);
  assert.match(warning?.text ?? '', /experience record/);
  assert.match(warning?.text ?? '', /lesson suggest/);
  assert.match(warning?.text ?? '', /06-通用经验/);

  // Input error path unchanged: a single-block JSON error envelope + isError.
  const errorResponses = rpc([
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: {
        name: 'flow_brief',
        arguments: { task: join(tmpdir(), 'no-such-brief-task.json'), role_card: BRIEF_ROLE_CARD },
      },
    },
  ]);
  const errorCall = errorResponses[1]?.result;
  assert.equal(errorCall?.isError, true);
  assert.equal(errorCall?.content?.length, 1);
});

test('MCP flow_brief: with experience.note there is still one block (default/legacy calls unchanged)', () => {
  const base = mkdtempSync(join(tmpdir(), 'flow-mcp-brief-'));
  try {
    const taskPath = join(base, 'task.json');
    writeFileSync(
      taskPath,
      `${JSON.stringify(
        {
          id: 'MCP-BRIEF-FIXTURE',
          title: '有检索记录',
          role: 'builder',
          objective: '验证有 experience.note 时 flow_brief 不追加 warning 块',
          criteria: [{ id: 'B1', statement: '只返回一个 content 块' }],
          experience: { note: '项目库无命中；通用库无命中（夹具）' },
          doc_impact: { note: '本夹具不涉及文档更新' },
        },
        null,
        2,
      )}\n`,
      'utf8',
    );

    const responses = rpc([
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      {
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: {
          name: 'flow_brief',
          arguments: { task: taskPath, role_card: BRIEF_ROLE_CARD },
        },
      },
    ]);

    const call = responses[1]?.result;
    assert.equal(call?.isError, undefined);
    assert.equal(call?.content?.length, 1, 'without warnings no second block may be appended');
    const markdown = call?.content?.[0]?.text ?? '';
    assert.match(markdown, /^# Task book · MCP-BRIEF-FIXTURE 有检索记录$/m);
    assert.match(markdown, /### Search record/);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

function git(repo: string, args: string[]): void {
  const result = spawnSync('git', args, {
    cwd: repo,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  assert.equal(result.status, 0, `git ${args.join(' ')} failed: ${result.stderr}`);
}

const NO_WARNING_TASK = {
  id: 'MCP-EM2-FIXTURE',
  title: 'MCP warning 透传夹具',
  role: 'builder',
  criteria: [{ id: 'A1', statement: '回执可校验且无 warning' }],
  allowed_paths: ['src/**'],
  forbidden_paths: [],
  reviewer: '主会话',
  experience: { note: '项目库无命中；通用库无命中（夹具）' },
  doc_impact: { note: '本夹具不涉及文档更新' },
};

const NO_WARNING_RECEIPT = `---
title: 交付记录 · MCP-EM2-FIXTURE
doc_type: record
status: READY_FOR_REVIEW
owner: 施工子会话
last_verified: 2026-10-26
verified_against: HEAD
---

# 交付记录：MCP-EM2-FIXTURE

## 一句话结果

夹具回执：验证无 warning 时 MCP 只有第一个 content 块。

## 变更文件

- \`src/app.ts\`

## 逐条判据结论

| 判据 | 结论 | 证据 |
|---|---|---|
| A1 | 通过 | 夹具 \`src/app.ts\` |

## 验证证据

先红：夹具失败（\`exit 1\`）；后绿：夹具通过（\`exit 0\`）。

## 未验证

无。

## 自决记录

无。

## 需要人工复核

无。

## 本次发现

无新增（夹具）。

## 经验系统交付检查

- 采用：无。
- 未采用：无。
- 新增：无新增经验/知识/规则。
`;

test('MCP flow_check_return: without warnings only the first content block (experience.note + base)', () => {
  const base = mkdtempSync(join(tmpdir(), 'flow-mcp-cr-'));
  const repo = join(base, 'repo');
  const fixtureDir = join(base, 'fixture');
  try {
    mkdirSync(join(repo, 'src'), { recursive: true });
    writeFileSync(join(repo, 'src/app.ts'), 'export const value = 1;\n', 'utf8');
    git(repo, ['init', '-q', '-b', 'main']);
    git(repo, ['config', 'user.name', 'MCP fixture']);
    git(repo, ['config', 'user.email', 'mcp-fixture@example.com']);
    git(repo, ['config', 'commit.gpgsign', 'false']);
    git(repo, ['add', '-A']);
    git(repo, ['commit', '-q', '-m', 'baseline']);
    // Worktree change: with --base=HEAD the actual change is src/app.ts, matching the receipt declaration.
    writeFileSync(join(repo, 'src/app.ts'), 'export const value = 2;\n', 'utf8');

    mkdirSync(fixtureDir, { recursive: true });
    const task = join(fixtureDir, 'task.json');
    const receipt = join(fixtureDir, 'receipt.md');
    writeFileSync(task, `${JSON.stringify(NO_WARNING_TASK, null, 2)}\n`, 'utf8');
    writeFileSync(receipt, NO_WARNING_RECEIPT, 'utf8');

    const responses = rpc([
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      {
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: {
          name: 'flow_check_return',
          arguments: { task, receipt, repo, base: 'HEAD' },
        },
      },
    ]);

    const call = responses[1]?.result;
    assert.equal(call?.isError, undefined);
    assert.equal(call?.content?.length, 1, 'without warnings no second block may be appended');
    const data = JSON.parse(call?.content?.[0]?.text) as { schemaVersion: number; ok: boolean };
    assert.equal(data.schemaVersion, 1);
    assert.equal(data.ok, true);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// PF-OBS-01A2 — flow_project_status: registration, dual-entry parity, isolation
// ---------------------------------------------------------------------------

const STATUS_RECEIPT = [
  '---',
  'title: 交付-T1',
  'doc_type: delivery_receipt',
  'status: DONE',
  'owner: o',
  'last_verified: 2026-11-30',
  'verified_against: abc123',
  '---',
  '',
  '# r',
  '',
  'ACCEPTED',
  '',
].join('\n');

function statusWrite(p: string, text: string): void {
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, text, 'utf8');
}

/**
 * Fixed two-project fixture (L-001/L-002 parity input): proj-a is a git repo with a task package,
 * a receipt, a ledger carrying one garbage line + a delivered run + a legacy line; proj-b is a
 * nested non-git project. Static content, so both entries scan one identical content snapshot.
 */
function statusFixture(): string {
  const ws = mkdtempSync(join(tmpdir(), 'flow-mcp-status-'));
  const a = join(ws, 'proj-a');
  statusWrite(join(a, '.flow.json'), JSON.stringify({ project: 'proj-a', kit: { path: KIT, version: 'v4.6' } }));
  statusWrite(join(a, 'docs/engineering/tasks/T1.task.json'), JSON.stringify({ id: 'T1', criteria: [{ id: 'C1' }], batch_id: 'W1' }));
  statusWrite(join(a, 'docs/engineering/tasks/交付-T1.md'), STATUS_RECEIPT);
  statusWrite(join(a, 'docs/engineering/evidence/agent-runs.jsonl'), [
    'garbage-line',
    JSON.stringify({
      schemaVersion: 1, at: '2026-11-30T10:00:00.000Z', runId: 'r1', taskId: 'T1', role: 'builder',
      profile: 'p', model: 'm', executor: 'e', attempt: 1, exitCode: 0, failure: 'none', signal: '',
      durationMs: 60000, receiptPath: 'docs/engineering/tasks/交付-T1.md', delivered: true, ok: true,
    }),
    JSON.stringify({
      schemaVersion: 1, at: '2026-11-30T11:00:00.000Z', runId: 'r1', taskId: 'T1', role: 'builder',
      profile: 'p', model: 'm', executor: 'e', attempt: 2, exitCode: 3, failure: 'other', signal: '',
      durationMs: 90000, receiptPath: 'docs/engineering/tasks/交付-T1.md',
    }),
  ].join('\n') + '\n');
  statusWrite(join(a, 'README.md'), 'x\n');
  git(a, ['init', '-q', '-b', 'main']);
  git(a, ['config', 'user.name', 'MCP status fixture']);
  git(a, ['config', 'user.email', 'status-fixture@example.com']);
  git(a, ['config', 'commit.gpgsign', 'false']);
  git(a, ['add', '-A']);
  git(a, ['commit', '-q', '-m', 'base']);
  const b = join(ws, 'sub', 'proj-b');
  statusWrite(join(b, '.flow.json'), JSON.stringify({ project: 'proj-b', kit: { path: KIT, version: 'v4.6' } }));
  statusWrite(join(b, 'docs/engineering/tasks/T2.task.json'), JSON.stringify({ id: 'T2', criteria: [{ id: 'C1' }], batch_id: 'W2' }));
  return ws;
}

/** Call the MCP tool once; returns the raw JSON-RPC response (result or error). */
function statusCall(args: Record<string, unknown>): Record<string, any> {
  const responses = rpc(
    [
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'flow_project_status', arguments: args } },
    ],
    { FLOW_PROJECT_STATUS_ROOTS: '' },
  );
  return responses[1] ?? {};
}

/** Run the CLI entry with the same semantics; the caller asserts on status/stdout. */
function cliStatusRaw(args: string[]): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync(process.execPath, [CLI, 'project-status', ...args, '--json'], {
    cwd: ROOT,
    encoding: 'utf8',
    env: { ...process.env, NO_COLOR: '1', FLOW_PROJECT_STATUS_ROOTS: '' },
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function cliStatus(args: string[]): Record<string, any> {
  const r = cliStatusRaw(args);
  assert.equal(r.status, 0, r.stderr || r.stdout);
  return JSON.parse(r.stdout) as Record<string, any>;
}

/**
 * Wall-clock fields are the only permitted difference between two entries over one content
 * snapshot (asOf is the scan moment; worktree observedAt repeats it). Everything else —
 * snapshotId, projects, evidence, diagnostics, nextCursor, scan — must stay deep-equal.
 */
function normalizeStatusEnvelope(envelope: Record<string, any>): Record<string, any> {
  const clone = structuredClone(envelope) as Record<string, any>;
  clone.asOf = 'wall-clock';
  for (const project of (clone.projects ?? []) as Array<Record<string, any>>) {
    for (const worktree of (project.worktrees ?? []) as Array<Record<string, any>>) {
      worktree.observedAt = 'wall-clock';
    }
  }
  return clone;
}

function digestStatusTree(dir: string): string {
  const hash = createHash('sha256');
  const walk = (current: string): void => {
    for (const name of readdirSync(current).sort()) {
      const absolute = join(current, name);
      if (lstatSync(absolute).isDirectory()) {
        if (name === '.git') continue;
        hash.update('dir:' + absolute.slice(dir.length) + '\n');
        walk(absolute);
      } else {
        hash.update('file:' + absolute.slice(dir.length) + ':' + createHash('sha256').update(readFileSync(absolute)).digest('hex') + '\n');
      }
    }
  };
  walk(dir);
  return hash.digest('hex');
}

test('MCP flow_project_status: envelope shape (schema=project-status.v1, first block parseable JSON)', () => {
  const ws = statusFixture();
  try {
    const response = statusCall({ root: [ws] });
    const call = response?.result;
    assert.equal(call?.isError, undefined, JSON.stringify(call ?? response));
    assert.equal(call?.content?.length, 1);
    const data = JSON.parse(call?.content?.[0]?.text) as Record<string, any>;
    assert.equal(data.schemaVersion, 1);
    assert.equal(data.schema, 'project-status.v1');
    assert.equal(data.ok, true);
    for (const key of ['asOf', 'snapshotId', 'projects', 'evidence', 'diagnostics', 'nextCursor']) {
      assert.ok(Object.hasOwn(data, key), `missing ${key}`);
    }
    assert.deepEqual((data.projects as Array<{ name: string }>).map((p) => p.name), ['proj-a', 'proj-b']);
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('MCP flow_project_status: same snapshot deep-equals flow project-status --json, paging cursor included', () => {
  const ws = statusFixture();
  try {
    const cliPage1 = cliStatus([`--root=${ws}`, '--limit=1']);
    const mcpPage1 = JSON.parse(statusCall({ root: [ws], limit: 1 }).result.content[0].text) as Record<string, any>;
    assert.equal(mcpPage1.snapshotId, cliPage1.snapshotId, 'snapshotId must be identical across entries');
    assert.deepEqual(normalizeStatusEnvelope(mcpPage1), normalizeStatusEnvelope(cliPage1));
    assert.equal(typeof cliPage1.nextCursor, 'string', 'two projects with limit=1 must page');
    assert.ok((cliPage1.nextCursor as string).length > 0);
    assert.equal(mcpPage1.nextCursor, cliPage1.nextCursor, 'the opaque cursor must be byte-identical across entries');

    const cursor = cliPage1.nextCursor as string;
    const cliPage2 = cliStatus([`--root=${ws}`, '--limit=1', `--cursor=${cursor}`]);
    const mcpPage2 = JSON.parse(statusCall({ root: [ws], limit: 1, cursor }).result.content[0].text) as Record<string, any>;
    assert.equal(mcpPage2.snapshotId, cliPage2.snapshotId);
    assert.deepEqual(normalizeStatusEnvelope(mcpPage2), normalizeStatusEnvelope(cliPage2));
    assert.equal(cliPage2.nextCursor, null);
    assert.equal(mcpPage2.nextCursor, null);
    assert.deepEqual((cliPage2.projects as Array<{ name: string }>).map((p) => p.name), ['proj-b']);
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('MCP flow_project_status: bad arguments are JSON-RPC errors naming the parameter', () => {
  const ws = statusFixture();
  try {
    const cases: Array<{ args: Record<string, unknown>; pattern: RegExp }> = [
      { args: { root: ws }, pattern: /root/ },
      { args: { root: [] }, pattern: /root/ },
      { args: { root: [''] }, pattern: /root/ },
      { args: { root: [ws], limit: 0 }, pattern: /limit/ },
      { args: { root: [ws], limit: 'ten' }, pattern: /limit/ },
      { args: { root: [ws], cursor: 42 }, pattern: /cursor/ },
      { args: { root: [ws], dir: ROOT }, pattern: /dir/ },
    ];
    for (const c of cases) {
      const response = statusCall(c.args);
      assert.equal(response?.error?.code, -32602, `expected -32602 for ${JSON.stringify(c.args)}`);
      assert.match(response?.error?.message ?? '', c.pattern);
      assert.equal(response?.result, undefined, 'an argument error must not run the CLI');
    }
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('MCP flow_project_status: CLI-level input errors surface as isError with a JSON envelope and no stack', () => {
  const ws = statusFixture();
  try {
    for (const args of [{ root: ['/nonexistent-flow-mcp-root'] }, { root: [ws], cursor: 'garbage!!' }]) {
      const response = statusCall(args);
      const call = response?.result;
      assert.equal(call?.isError, true, JSON.stringify(call ?? response));
      assert.equal(call?.content?.length, 1);
      const text = call?.content?.[0]?.text as string;
      assert.doesNotMatch(text, /^\s+at\s/m, 'a stack trace leaked into the MCP error block');
      const envelope = JSON.parse(text) as { ok: boolean; error: { code: string } };
      assert.equal(envelope.ok, false);
      assert.ok(['usage', 'input'].includes(envelope.error.code));
    }
    // Parity with the CLI process result: the same bad root exits non-zero with the same envelope code.
    const cli = cliStatusRaw([`--root=/nonexistent-flow-mcp-root`]);
    assert.equal(cli.status, 2);
    assert.equal(JSON.parse(cli.stdout).error.code, 'input');
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('MCP flow_project_status: the scan writes nothing (digests, git index and status identical)', () => {
  const ws = statusFixture();
  try {
    const a = join(ws, 'proj-a');
    const digestBefore = digestStatusTree(a);
    const statusBefore = git(a, ['status', '--porcelain', '-uall']);
    const indexBefore = createHash('sha256').update(readFileSync(join(a, '.git', 'index'))).digest('hex');
    const response = statusCall({ root: [ws] });
    assert.equal(response?.result?.isError, undefined);
    assert.ok(response?.result?.content?.[0]?.text, 'the call must return a content block');
    assert.equal(JSON.parse(response?.result?.content?.[0]?.text).schema, 'project-status.v1');
    assert.equal(digestStatusTree(a), digestBefore, 'project files changed around the MCP call');
    assert.equal(git(a, ['status', '--porcelain', '-uall']), statusBefore, 'git status changed around the MCP call');
    assert.equal(
      createHash('sha256').update(readFileSync(join(a, '.git', 'index'))).digest('hex'),
      indexBefore,
      'the git index was written',
    );
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('MCP flow_project_status: out-of-root symlinks stay unseen and no root never defaults to cwd', () => {
  const ws = mkdtempSync(join(tmpdir(), 'flow-mcp-status-'));
  const outside = mkdtempSync(join(tmpdir(), 'flow-mcp-status-out-'));
  try {
    statusWrite(join(outside, 'secret-proj', '.flow.json'), JSON.stringify({ project: 'zzq-outside-marker', kit: { path: KIT, version: 'v4.6' } }));
    statusWrite(join(ws, 'inside', '.flow.json'), JSON.stringify({ project: 'inside-proj', kit: { path: KIT, version: 'v4.6' } }));
    symlinkSync(join(outside, 'secret-proj'), join(ws, 'escape'), 'dir');
    const response = statusCall({ root: [ws] });
    const call = response?.result;
    assert.equal(call?.isError, undefined);
    const text = call?.content?.[0]?.text as string;
    const data = JSON.parse(text) as Record<string, any>;
    assert.deepEqual((data.projects as Array<{ name: string }>).map((p) => p.name), ['inside-proj']);
    assert.ok((data.diagnostics as Array<{ code: string }>).some((d) => d.code === 'symlink-skipped'), 'the skipped symlink must be reported');
    assert.ok(!text.includes('zzq-outside-marker'), 'the outside project must never appear');
    assert.ok(!text.includes(outside), 'the outside path must never appear');

    // No explicit root and no configured roots: the scan refuses instead of defaulting to the server cwd.
    const noRoot = statusCall({});
    assert.equal(noRoot?.result?.isError, true, 'a missing root must fail, never scan the cwd');
    const envelope = JSON.parse(noRoot?.result?.content?.[0]?.text) as { ok: boolean; error: { message: string } };
    assert.equal(envelope.ok, false);
    assert.match(envelope.error.message, /--root/);
  } finally {
    rmSync(ws, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// PF-OBS-01A4 — flow_document_body: lazy standalone-detail entry over the same index
// ---------------------------------------------------------------------------

const A4_PLAN = [
  '---',
  'title: DP',
  'doc_type: plan',
  'status: ACTIVE',
  'owner: t',
  'last_verified: 2026-12-01',
  'verified_against: HEAD',
  '---',
  '# DP',
  'body line',
  '',
].join('\n');

function detailFixture(): string {
  const ws = mkdtempSync(join(tmpdir(), 'flow-mcp-detail-'));
  const proj = join(ws, 'proj');
  statusWrite(join(proj, '.flow.json'), JSON.stringify({ project: 'proj', kit: { path: KIT, version: 'v4.6' } }));
  statusWrite(join(proj, 'docs/engineering/plans/DP.md'), A4_PLAN);
  statusWrite(join(proj, 'docs/engineering/evidence/x-a4.md'), '# evidence\nsecret-ish body\n');
  git(proj, ['init', '-q', '-b', 'main']);
  git(proj, ['config', 'user.name', 'MCP detail fixture']);
  git(proj, ['config', 'user.email', 'detail-fixture@example.com']);
  git(proj, ['add', '-A']);
  git(proj, ['commit', '-q', '-m', 'base']);
  return ws;
}

function detailCall(args: Record<string, unknown>, extraEnv: Record<string, string> = {}): Record<string, any> {
  const responses = rpc(
    [
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'flow_document_body', arguments: args } },
    ],
    { FLOW_PROJECT_STATUS_ROOTS: '', ...extraEnv },
  );
  return responses[1] ?? {};
}

/** The adapter invoked directly (the other entry); stdout must equal the MCP block. */
function detailDirect(args: string[], extraEnv: Record<string, string> = {}): { status: number | null; stdout: string } {
  const result = spawnSync(
    process.execPath,
    [join(ROOT, 'plugin/observatory-detail.mjs'), 'get', ...args],
    {
      cwd: ROOT,
      encoding: 'utf8',
      timeout: 120_000,
      env: { ...process.env, NO_COLOR: '1', PROJECT_FLOW_CLI: CLI, FLOW_HOME: TEST_HOME, FLOW_PROJECT_STATUS_ROOTS: '', ...extraEnv },
    },
  );
  return { status: result.status, stdout: result.stdout ?? '' };
}

function indexedDocId(ws: string, relPath: string): { docId: string; snapshotId: string } {
  const cli = cliStatus([`--root=${ws}`]);
  for (const project of cli.projects as Array<Record<string, any>>) {
    for (const doc of project.documents as Array<Record<string, any>>) {
      if (doc.relPath === relPath) return { docId: doc.docId, snapshotId: cli.snapshotId as string };
    }
  }
  throw new Error(`fixture: ${relPath} not indexed`);
}

test('MCP flow_document_body: registered read-only with a tight schema (doc_id required, additionalProperties false)', () => {
  const responses = rpc([
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/list' },
  ]);
  const tools = (responses[1]?.result?.tools ?? []) as Array<Record<string, any>>;
  const tool = tools.find((item) => item.name === 'flow_document_body');
  assert.ok(tool, 'flow_document_body must be listed');
  assert.equal(tool?.annotations?.readOnlyHint, true, 'the detail entry must be marked read-only');
  assert.deepEqual(tool?.inputSchema?.required, ['doc_id']);
  assert.equal(tool?.inputSchema?.additionalProperties, false);
});

test('MCP flow_document_body: same index, deep-equal body envelope across both entries (L-001)', () => {
  const ws = detailFixture();
  try {
    const { docId } = indexedDocId(ws, 'docs/engineering/plans/DP.md');
    const call = detailCall({ root: [ws], doc_id: docId })?.result;
    assert.equal(call?.isError, undefined, JSON.stringify(call));
    assert.equal(call?.content?.length, 1);
    const viaMcp = JSON.parse(call.content[0].text) as Record<string, any>;
    assert.equal(viaMcp.schema, 'observatory-detail.v1');
    assert.equal(viaMcp.ok, true);
    assert.equal(viaMcp.document.relPath, 'docs/engineering/plans/DP.md');
    assert.equal(viaMcp.body, A4_PLAN);

    const direct = detailDirect([`--root=${ws}`, `--doc=${docId}`]);
    assert.equal(direct.status, 0, direct.stdout);
    assert.deepEqual(viaMcp, JSON.parse(direct.stdout), 'MCP block must byte-equal the direct adapter envelope');
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('MCP flow_document_body: bad arguments are JSON-RPC -32602 before any process starts', () => {
  const ws = detailFixture();
  try {
    const cases: Array<{ args: Record<string, unknown>; pattern: RegExp }> = [
      { args: { doc_id: 'not-a-doc-id' }, pattern: /doc_id/ },
      { args: { doc_id: '../../etc/passwd' }, pattern: /doc_id/ },
      { args: { doc_id: 'doc-0000000000', revision: 'zz' }, pattern: /revision/ },
      { args: { doc_id: 'doc-0000000000', snapshot_id: 'short' }, pattern: /snapshot_id/ },
      { args: { doc_id: 'doc-0000000000', root: ws }, pattern: /root/ },
      { args: { doc_id: 'doc-0000000000', dir: ROOT }, pattern: /dir/ },
      { args: {}, pattern: /doc_id/ },
    ];
    for (const c of cases) {
      const response = detailCall(c.args, { PROJECT_FLOW_OBS_DETAIL: '/nonexistent-detail-marker.mjs' });
      assert.equal(response?.error?.code, -32602, `expected -32602 for ${JSON.stringify(c.args)}`);
      assert.match(response?.error?.message ?? '', c.pattern);
      assert.equal(response?.result, undefined, 'an argument error must not run the adapter');
    }
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('MCP flow_document_body: the adapter is lazy — nothing touches it until the tool is called', () => {
  const ws = detailFixture();
  const dir = mkdtempSync(join(tmpdir(), 'flow-mcp-lazy-'));
  const marker = join(dir, 'marker.txt');
  const stub = join(dir, 'stub-detail.mjs');
  writeFileSync(
    stub,
    [
      `import { appendFileSync } from 'node:fs';`,
      `appendFileSync(${JSON.stringify(marker)}, 'spawned\\n');`,
      `console.log(JSON.stringify({ schemaVersion: 1, ok: true, schema: 'observatory-detail.v1', stub: true }));`,
      '',
    ].join('\n'),
    'utf8',
  );
  try {
    // startup + other tools: the adapter must not be loaded or spawned at all
    rpc(
      [
        { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } },
        { jsonrpc: '2.0', method: 'notifications/initialized' },
        { jsonrpc: '2.0', id: 2, method: 'tools/list' },
        { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'flow_version', arguments: {} } },
        { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'flow_project_status', arguments: { root: [ws] } } },
      ],
      { PROJECT_FLOW_OBS_DETAIL: stub },
    );
    assert.equal(
      (() => {
        try {
          return readFileSync(marker, 'utf8');
        } catch {
          return '';
        }
      })(),
      '',
      'startup must not load or spawn the detail adapter',
    );

    const call = detailCall({ root: [ws], doc_id: 'doc-0000000000' }, { PROJECT_FLOW_OBS_DETAIL: stub })?.result;
    assert.equal(call?.isError, undefined, JSON.stringify(call));
    const data = JSON.parse(call?.content?.[0]?.text) as Record<string, any>;
    assert.equal(data.stub, true, 'the adapter stdout is copied verbatim, no second judgement');
    assert.equal(readFileSync(marker, 'utf8').trim(), 'spawned', 'exactly one lazy spawn for one call');
  } finally {
    rmSync(ws, { recursive: true, force: true });
    rmSync(dir, { recursive: true, force: true });
  }
});

test('MCP flow_document_body: a broken adapter localizes the failure; the server keeps serving other tools', () => {
  const ws = detailFixture();
  try {
    const responses = rpc(
      [
        { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } },
        { jsonrpc: '2.0', method: 'notifications/initialized' },
        { jsonrpc: '2.0', id: 2, method: 'tools/list' },
        { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'flow_document_body', arguments: { root: [ws], doc_id: 'doc-0000000000' } } },
        { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'flow_version', arguments: {} } },
      ],
      { PROJECT_FLOW_OBS_DETAIL: join(mkdtempSync(join(tmpdir(), 'flow-mcp-miss-')), 'absent.mjs') },
    );
    assert.ok(responses[1]?.result?.tools?.length > 0, 'tools/list still works');
    const call = responses[2]?.result;
    assert.equal(call?.isError, true, 'a broken adapter is an isError result, not a crash');
    assert.equal(call?.content?.length, 1);
    const text = call.content[0].text as string;
    assert.ok(text.length > 0);
    assert.doesNotMatch(text, /^\s+at\s/m, 'no stack trace in the MCP error block');
    const version = JSON.parse(responses[3]?.result?.content?.[0]?.text) as { ok?: boolean; name: string };
    assert.equal(version.name, 'project-flow', 'other tools keep working after the failed call');
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('MCP flow_document_body: refusal codes are structured and local (not_indexed, evidence metadata-only)', () => {
  const ws = detailFixture();
  try {
    const missing = detailCall({ root: [ws], doc_id: 'doc-0000000000' })?.result;
    assert.equal(missing?.isError, true);
    const missingData = JSON.parse(missing.content[0].text) as { ok: boolean; error: { code: string } };
    assert.equal(missingData.error.code, 'not_indexed');

    const { docId } = indexedDocId(ws, 'docs/engineering/evidence/x-a4.md');
    const ev = detailCall({ root: [ws], doc_id: docId })?.result;
    assert.equal(ev?.isError, true);
    const evData = JSON.parse(ev.content[0].text) as { ok: boolean; error: { code: string } };
    assert.equal(evData.error.code, 'evidence_metadata_only');
    assert.doesNotMatch(ev.content[0].text, /secret-ish body/, 'evidence body never leaves through the detail entry');
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});
