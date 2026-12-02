import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

function rpc(messages: unknown[]): Record<string, any>[] {
  const input = `${messages.map((message) => JSON.stringify(message)).join('\n')}\n`;
  const result = spawnSync(process.execPath, [SERVER], {
    cwd: ROOT,
    input,
    encoding: 'utf8',
    timeout: 60_000,
    env: { ...process.env, PROJECT_FLOW_CLI: CLI, FLOW_HOME: TEST_HOME },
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
      'flow_evidence_add',
      'flow_evidence_repair',
      'flow_evidence_verify',
      'flow_handoff',
      'flow_lesson_add',
      'flow_lesson_suggest',
      'flow_log',
      'flow_score',
      'flow_version',
    ],
  );
  assert.ok(!tools.some((tool) => tool.name === 'flow_gate'), 'gate is not exposed (it runs arbitrary configured commands)');
  for (const name of ['flow_evidence_add', 'flow_lesson_add', 'flow_audit_mark', 'flow_evidence_repair']) {
    assert.equal(tools.find((tool) => tool.name === name)?.annotations?.readOnlyHint, false, `${name} must be marked as a write tool`);
  }
  assert.equal(tools.find((tool) => tool.name === 'flow_doctor')?.annotations?.readOnlyHint, true);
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

无。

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
