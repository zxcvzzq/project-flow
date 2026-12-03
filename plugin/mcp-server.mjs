#!/usr/bin/env node
/**
 * project-flow MCP stdio server（只读 17 工具 + 4 安全写）。
 *
 * 零依赖，手写 MCP JSON-RPC；每个工具都转调 `src/cli.ts` 的 `--json` 输出。
 * 只读命令：version / doctor / auto status / brief（不写文件）/ check-return /
 * score / handoff / lesson suggest / project-status（PF 观测，与 CLI 共用
 * `src/core/project-status.ts` 同一投影核，本文件不复制任何判断）/
 * document-body（观测台独立详情，懒加载转调 `plugin/observatory-detail.mjs`：
 * 服务器启动与其余工具都不读取、不加载该适配器，只有实际调用详情入口时才 spawn）/
 * scorecard（scorecard.v1，与 CLI 共用 `src/core/scorecard.ts`+`src/commands/scorecard.ts`
 * 同一入口与授权根解析，本文件不复制任何判断）。
 * 不暴露 gate/audit init 等写操作或执行任意命令的操作。
 *
 * 由 DSH 的 @deepseek-ai/dsh-mcp-client 以 stdio 方式启动：
 *   command: node
 *   args: ["<repo>/plugin/mcp-server.mjs"]
 *   cwd: <repo>
 */

import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const CLI = process.env.PROJECT_FLOW_CLI ?? fileURLToPath(new URL('../src/cli.ts', import.meta.url));
/** Lazy detail adapter; resolved at call time and overridable for tests/isolated hosts. */
const OBS_DETAIL = process.env.PROJECT_FLOW_OBS_DETAIL ?? fileURLToPath(new URL('./observatory-detail.mjs', import.meta.url));
const PROTOCOL_VERSION = '2025-06-18';
const SERVER_NAME = 'project-flow';
const SERVER_VERSION = '0.3.0';

const READ_ONLY = { readOnlyHint: true };
const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false };
const REPAIR = { readOnlyHint: false, destructiveHint: true, idempotentHint: false };

const TOOLS = [
  {
    name: 'flow_version',
    description: '返回 project-flow 版本与 build 信息（commit/dirty）。',
    annotations: READ_ONLY,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'flow_doctor',
    description: '检查项目配置、启动包版本、工程目录、gate 新鲜度（D7）；只读。',
    annotations: READ_ONLY,
    inputSchema: {
      type: 'object',
      properties: {
        dir: { type: 'string', description: '项目目录，默认 server cwd' },
        check_index: { type: 'string', description: '可选 <目录>:<文件>，校验索引漂移' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'flow_auto_status',
    description: '查看任务流程状态（config→task→brief→receipt→check-return→gate→evidence→handoff）；只读。',
    annotations: READ_ONLY,
    inputSchema: {
      type: 'object',
      properties: {
        dir: { type: 'string', description: '项目目录，默认 server cwd' },
        task: { type: 'string', description: '可选任务包 JSON 路径；缺省最新 *.task.json' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'flow_brief',
    description: '按任务包 JSON 生成 Markdown 任务书；默认只输出到结果，不写文件。',
    annotations: READ_ONLY,
    inputSchema: {
      type: 'object',
      properties: {
        task: { type: 'string', description: '任务包 JSON 路径（顶层扁平模型）' },
        role_card: { type: 'string', description: '可选角色卡路径；缺省按 role 查找' },
      },
      required: ['task'],
      additionalProperties: false,
    },
  },
  {
    name: 'flow_check_return',
    description: '校验交付记录形式（CR-01—CR-12）；提供 base 时用真实 git diff 对照声明。只读。',
    annotations: READ_ONLY,
    inputSchema: {
      type: 'object',
      properties: {
        task: { type: 'string', description: '任务包 JSON 路径' },
        receipt: { type: 'string', description: '交付记录 Markdown 路径' },
        repo: { type: 'string', description: 'file:line 解析根，默认 server cwd' },
        base: { type: 'string', description: '可选 git 基线，如 HEAD 或 main' },
      },
      required: ['task', 'receipt'],
      additionalProperties: false,
    },
  },
  {
    name: 'flow_score',
    description: '按标准与审计清单复算 16 维加权分、封顶、覆盖率；只读。',
    annotations: READ_ONLY,
    inputSchema: {
      type: 'object',
      properties: {
        evidence: { type: 'string', description: '证据 JSON 路径' },
        standard: { type: 'string', description: '可选标准 Markdown 路径' },
        checklist: { type: 'string', description: '可选审计清单 Markdown 路径' },
      },
      required: ['evidence'],
      additionalProperties: false,
    },
  },
  {
    name: 'flow_audit_check',
    description: '校验审计证据 JSON（未知 ID/分数/有分无据/缺失）；strict 时缺失即 exit 1。只读。',
    annotations: READ_ONLY,
    inputSchema: {
      type: 'object',
      properties: {
        dir: { type: 'string', description: '项目目录，默认 server cwd' },
        strict: { type: 'boolean', description: '有缺失时返回错误（exit 1）' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'flow_audit_score',
    description: '按标准/清单重算审计总分、维度分、覆盖率、封顶；只读。',
    annotations: READ_ONLY,
    inputSchema: {
      type: 'object',
      properties: { dir: { type: 'string', description: '项目目录，默认 server cwd' } },
      additionalProperties: false,
    },
  },
  {
    name: 'flow_audit_status',
    description: '看最近审计报告与当前 HEAD 的漂移、上次复核日与建议复核日；只读。',
    annotations: READ_ONLY,
    inputSchema: {
      type: 'object',
      properties: { dir: { type: 'string', description: '项目目录，默认 server cwd' } },
      additionalProperties: false,
    },
  },
  {
    name: 'flow_audit_brief',
    description: '生成某维度审计任务书，或只列缺失/未验证条目的补证清单；不写文件。',
    annotations: READ_ONLY,
    inputSchema: {
      type: 'object',
      properties: {
        dir: { type: 'string', description: '项目目录，默认 server cwd' },
        dimension: { type: 'string', description: '可选 A—P；缺省配合 missing' },
        missing: { type: 'boolean', description: '只列缺失/未验证条目' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'flow_log',
    description: '读运行台账：最近 N 次、按人/命令/日期过滤，或 --stats 聚合；只读。',
    annotations: READ_ONLY,
    inputSchema: {
      type: 'object',
      properties: {
        dir: { type: 'string', description: '项目目录，默认 server cwd' },
        limit: { type: 'integer', minimum: 1, maximum: 200, description: '默认 20' },
        all: { type: 'boolean', description: '不截断（与 limit 二选一）' },
        since: { type: 'string', description: 'YYYY-MM-DD 或 ISO' },
        actor: { type: 'string', description: '按 actor 过滤' },
        command: { type: 'string', description: '按命令过滤，如 gate' },
        stats: { type: 'boolean', description: '输出按命令的成功率/P50/P95' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'flow_evidence_verify',
    description: '校验证据索引与文件（缺失/孤儿/sha256），只读；修复请用 flow_evidence_repair。',
    annotations: READ_ONLY,
    inputSchema: {
      type: 'object',
      properties: { dir: { type: 'string', description: '项目目录，默认 server cwd' } },
      additionalProperties: false,
    },
  },
  {
    name: 'flow_handoff',
    description: '生成交接事实 Markdown（判断/下一步留空），并读取最近 gate 报告适用性。只读。',
    annotations: READ_ONLY,
    inputSchema: {
      type: 'object',
      properties: {
        dir: { type: 'string', description: '项目目录，默认 server cwd' },
        gate_report: { type: 'string', description: '可选 gate 报告路径' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'flow_lesson_suggest',
    description:
      '按角色/路径/标签从经验台账检索候选，给命中原因；include_kit=true 时同时查启动包通用库（等同 CLI --include-kit）；只读。',
    annotations: READ_ONLY,
    inputSchema: {
      type: 'object',
      properties: {
        role: { type: 'string', description: '角色，如 builder/auditor/reviewer/ops' },
        path: { type: 'string', description: '代码路径，如 src/core/score.ts' },
        tag: { type: 'string', description: '自由标签/关键词' },
        limit: { type: 'integer', minimum: 1, maximum: 20, description: '条数，默认 3' },
        include_kit: {
          type: 'boolean',
          description: 'true 时加 --include-kit：同时检索 .flow.json 的 kit.path/06-通用经验；默认 false',
        },
        dir: { type: 'string', description: '项目目录，默认 server cwd' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'flow_project_status',
    description:
      'PF 观测台：对显式授权根内的 .flow.json 项目返回 project-status.v1 只读信封（schema/asOf/snapshotId/projects/evidence/diagnostics/nextCursor）。与 flow project-status --json 共用同一投影核：同一输入快照两入口深相等（仅墙钟 asOf/observedAt 允许差）。输入只接受 root/limit/cursor；root 只能来自显式授权根（绝不默认 cwd），扫描有界、只读、不写文件、不跟随 symlink、不打开白名单外路径；游标绑定快照，越界/坏参数返回 JSON-RPC error 或 CLI exit 2 错误信封（无栈）。',
    annotations: READ_ONLY,
    inputSchema: {
      type: 'object',
      properties: {
        root: {
          type: 'array',
          items: { type: 'string', minLength: 1 },
          description: '授权根目录（≥1，建议绝对路径）；省略时仅 CLI 的 FLOW_PROJECT_STATUS_ROOTS 环境变量可授权，绝不默认 cwd',
        },
        limit: { type: 'integer', minimum: 1, description: '每页项目数，默认 20' },
        cursor: { type: 'string', description: '上一页 nextCursor 的不透明游标；快照已变时整体拒绝' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'flow_document_body',
    description:
      '观测台独立详情的懒加载正文入口：只按 flow_project_status 信封已索引的 (docId, revision, locator) 三元组取安全正文（plans/tasks/review/architecture 的 .md/.json；evidence 仅元数据；敏感名拒绝）。root 授权规则与 flow_project_status 完全一致（绝不默认 cwd）；旧 revision 在有界 git 历史内定位，否则明确 revision_unlocatable。返回 observatory-detail.v1 信封（含 snapshotId/snapshotStale/保留键/activeContent 标记，renderHint=inert：主动内容与外链只标记、不改写、不抓取）。只读，不写文件，不跟随 symlink；坏 ID/越界/坏文档局部返回 {ok:false,error}（无栈）。',
    annotations: READ_ONLY,
    inputSchema: {
      type: 'object',
      properties: {
        root: {
          type: 'array',
          items: { type: 'string', minLength: 1 },
          description: '授权根目录（≥1）；省略时用 FLOW_PROJECT_STATUS_ROOTS，绝不默认 cwd',
        },
        doc_id: { type: 'string', pattern: '^doc-[0-9a-f]{10}$', description: '当前（或旧快照）索引中的 docId' },
        revision: { type: 'string', pattern: '^[0-9a-f]{64}$', description: '已索引的正文 sha256；旧版本需与 locator 一起提供' },
        locator: { type: 'string', maxLength: 512, description: '已索引 locator（relPath[#sec=…|:line]）' },
        snapshot_id: { type: 'string', pattern: '^[0-9a-f]{16}$', description: '卡片携带的 snapshotId；与当前不一致时返回 snapshotStale=true' },
        project_id: { type: 'string', pattern: '^prj-[0-9a-f]{10}$', description: '保留键：限定项目' },
        batch: { type: 'string', maxLength: 100, description: '保留键：批次筛选（原样回显，不猜测）' },
      },
      required: ['doc_id'],
      additionalProperties: false,
    },
  },
  {
    name: 'flow_scorecard',
    description:
      'scorecard.v1 只读信封（schema/asOf/snapshotId/projects/evidence/diagnostics/nextCursor）：从宿主注入的授权根（FLOW_SCORECARD_ROOTS=id=path,…）有界扫描实际回执、裁决与运行台账，消费模型卡（scorecard-model）与 lead 卡（scorecard-lead）。与 flow scorecard --json 共用同一入口：同一授权集与同一 asOf 两入口深相等。输入只接受 roots/role/window/asOf/cursor：roots 只能是不透明授权根 id（路径/URL/额外键整体拒绝，绝不默认 cwd），window 左闭右开、缺省 [asOf−30d, asOf)，cursor 绑定快照；未知不当 0，无总分/排名/路由权重，不写任何文件。',
    annotations: READ_ONLY,
    inputSchema: {
      type: 'object',
      properties: {
        roots: {
          type: 'array',
          items: { type: 'string', minLength: 1 },
          description: '授权根不透明标识（来自宿主注入集）；省略时使用全部授权根；绝不接受路径',
        },
        role: { type: 'string', enum: ['builder', 'auditor', 'planner', 'reviewer'], description: '可选：只保留该角色的模型卡' },
        window: {
          type: 'object',
          properties: {
            from: { type: 'string', description: 'ISO-8601 UTC 起点（含）' },
            to: { type: 'string', description: 'ISO-8601 UTC 终点（不含）' },
          },
          additionalProperties: false,
          description: '统计窗口；默认 [asOf−30d, asOf)，左闭右开',
        },
        asOf: { type: 'string', description: '评估冻结时刻（ISO-8601 UTC）；省略时用材料内 asOf，绝不读宿主实时钟做等待计算' },
        cursor: { type: 'string', description: '上一页 nextCursor 的不透明游标；快照已变时整体拒绝（无栈）' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'flow_evidence_add',
    description: '写操作（预览/确认两步）：把文件复制进 docs/engineering/evidence 并登记 sha256。confirm=false 只返回将执行的命令。',
    annotations: WRITE,
    inputSchema: {
      type: 'object',
      properties: {
        from: { type: 'string', description: '源文件绝对路径或相对 dir 的路径' },
        topic: { type: 'string', description: '证据主题' },
        date: { type: 'string', description: '可选 YYYY-MM-DD；缺省本机当天' },
        command: { type: 'string', description: '可选产生证据的命令' },
        dir: { type: 'string', description: '项目目录，默认 server cwd' },
        force: { type: 'boolean', description: '覆盖同名证据（会先备份旧文件）' },
        confirm: { type: 'boolean', description: '必须显式 true 才执行；false/省略只预览' },
      },
      required: ['from', 'topic', 'confirm'],
      additionalProperties: false,
    },
  },
  {
    name: 'flow_lesson_add',
    description: '写操作（预览/确认两步）：把交付记录「本次发现」收进经验台账；重复内容 exit 1。confirm=false 只预览。',
    annotations: WRITE,
    inputSchema: {
      type: 'object',
      properties: {
        from: { type: 'string', description: '交付记录 Markdown 路径' },
        ledger: { type: 'string', description: '可选台账路径；缺省 docs/engineering/ledger/经验台账.md' },
        dir: { type: 'string', description: '项目目录，默认 server cwd' },
        confirm: { type: 'boolean', description: '必须显式 true 才执行；false/省略只预览' },
      },
      required: ['from', 'confirm'],
      additionalProperties: false,
    },
  },
  {
    name: 'flow_audit_mark',
    description: '写操作（预览/确认两步）：写单条审计证据（na/unverified/score 三选一）；N/A 必须有理由。confirm=false 只预览。',
    annotations: WRITE,
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '条目 ID，如 G1' },
        na: { type: 'string', description: '不适用理由；与 unverified/score 三选一' },
        unverified: { type: 'string', description: '未验证原因；与 na/score 三选一' },
        score: { type: 'integer', minimum: 0, maximum: 4, description: '0—4；与 na/unverified 三选一' },
        evidence: { type: 'string', description: '分数对应证据；score>0 必填' },
        review_by: { type: 'string', description: 'N/A/未验证复核日 YYYY-MM-DD' },
        dir: { type: 'string', description: '项目目录，默认 server cwd' },
        confirm: { type: 'boolean', description: '必须显式 true 才执行；false/省略只预览' },
      },
      required: ['id', 'confirm'],
      additionalProperties: false,
    },
  },
  {
    name: 'flow_evidence_repair',
    description: '写操作（预览/确认两步）：evidence verify --fix，丢弃缺失索引项、补登可解析孤儿；不删文件。confirm=false 只预览。',
    annotations: REPAIR,
    inputSchema: {
      type: 'object',
      properties: {
        dir: { type: 'string', description: '项目目录，默认 server cwd' },
        confirm: { type: 'boolean', description: '必须显式 true 才执行；false/省略只预览' },
      },
      required: ['confirm'],
      additionalProperties: false,
    },
  },
];

function textResult(text, isError = false) {
  return { content: [{ type: 'text', text }], ...(isError ? { isError: true } : {}) };
}

/**
 * 把 CLI 子进程结果摊成 MCP content。
 *
 * `flow_check_return` 与 `flow_brief` 的产物在 stdout、warning 在 stderr：
 * 前者是 JSON 报告、后者是 Markdown 任务书；此时追加第二个文本块透传 warning，
 * 第一个块仍是 CLI stdout 原文（JSON 可 `JSON.parse`，Markdown 可直接读）。
 * exit 2 是输入错误信封，维持单块 + isError，避免把错误文本混进产物块。
 * 其他工具仍只返回单块，行为不变。
 */
function flowResult(result, appendStderrWarning = false) {
  const stdout = result.stdout.trim();
  const stderr = result.stderr.trim();
  if (
    appendStderrWarning &&
    stdout !== '' &&
    stderr !== '' &&
    (result.status === 0 || result.status === 1)
  ) {
    return {
      content: [
        { type: 'text', text: stdout },
        { type: 'text', text: stderr },
      ],
      ...(result.status === 0 ? {} : { isError: true }),
    };
  }
  const text = stdout || stderr || `exit ${result.status}`;
  if (result.status === 0) return textResult(text);
  return textResult(text, true);
}

function runFlow(args) {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    encoding: 'utf8',
    timeout: 120_000,
    maxBuffer: 10 * 1024 * 1024,
    env: { ...process.env, NO_COLOR: '1' },
  });
  return {
    status: result.status ?? 2,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
    error: result.error,
  };
}

function parsedJson(text) {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false };
  }
}

function requireString(args, key) {
  const value = args[key];
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`参数 ${key} 必须是非空字符串`);
  }
  return value;
}

function optionalString(args, key) {
  const value = args[key];
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`参数 ${key} 必须是非空字符串`);
  }
  return value;
}

function previewResult(tool, argv, note) {
  return textResult(
    JSON.stringify(
      {
        schemaVersion: 1,
        dryRun: true,
        tool,
        wouldRun: argv,
        note: note ?? '未执行；先向用户说明目标并取得确认，再用 confirm=true 调用。',
      },
      null,
      2,
    ),
  );
}

function assertBoolean(value, key) {
  if (value === undefined) return undefined;
  if (typeof value !== 'boolean') throw new Error(`参数 ${key} 必须是布尔值`);
  return value;
}

function callTool(name, args) {
  const argv = [];
  switch (name) {
    case 'flow_version':
      argv.push('version', '--json');
      break;
    case 'flow_doctor': {
      argv.push('doctor', '--json');
      const dir = optionalString(args, 'dir');
      if (dir !== undefined) argv.push(`--dir=${dir}`);
      const checkIndex = optionalString(args, 'check_index');
      if (checkIndex !== undefined) argv.push(`--check-index=${checkIndex}`);
      break;
    }
    case 'flow_auto_status': {
      argv.push('auto', 'status', '--json');
      const dir = optionalString(args, 'dir');
      if (dir !== undefined) argv.push(`--dir=${dir}`);
      const task = optionalString(args, 'task');
      if (task !== undefined) argv.push(`--task=${task}`);
      break;
    }
    case 'flow_brief': {
      argv.push('brief', `--task=${requireString(args, 'task')}`);
      const roleCard = optionalString(args, 'role_card');
      if (roleCard !== undefined) argv.push(`--role-card=${roleCard}`);
      break;
    }
    case 'flow_check_return': {
      argv.push(
        'check-return',
        `--task=${requireString(args, 'task')}`,
        `--receipt=${requireString(args, 'receipt')}`,
        '--json',
      );
      const repo = optionalString(args, 'repo');
      if (repo !== undefined) argv.push(`--repo=${repo}`);
      const base = optionalString(args, 'base');
      if (base !== undefined) argv.push(`--base=${base}`);
      break;
    }
    case 'flow_score': {
      argv.push('score', `--evidence=${requireString(args, 'evidence')}`, '--json');
      const standard = optionalString(args, 'standard');
      if (standard !== undefined) argv.push(`--standard=${standard}`);
      const checklist = optionalString(args, 'checklist');
      if (checklist !== undefined) argv.push(`--checklist=${checklist}`);
      break;
    }
    case 'flow_audit_check': {
      argv.push('audit', 'check', '--json');
      const dir = optionalString(args, 'dir');
      if (dir !== undefined) argv.push(`--dir=${dir}`);
      if (assertBoolean(args.strict, 'strict') === true) argv.push('--strict');
      break;
    }
    case 'flow_audit_score': {
      argv.push('audit', 'score', '--json');
      const dir = optionalString(args, 'dir');
      if (dir !== undefined) argv.push(`--dir=${dir}`);
      break;
    }
    case 'flow_audit_status': {
      argv.push('audit', 'status', '--json');
      const dir = optionalString(args, 'dir');
      if (dir !== undefined) argv.push(`--dir=${dir}`);
      break;
    }
    case 'flow_audit_brief': {
      argv.push('audit', 'brief', '--json');
      const dir = optionalString(args, 'dir');
      if (dir !== undefined) argv.push(`--dir=${dir}`);
      const dimension = optionalString(args, 'dimension');
      if (dimension !== undefined) argv.push(`--dimension=${dimension}`);
      if (assertBoolean(args.missing, 'missing') === true) argv.push('--missing');
      if (dimension === undefined && args.missing !== true) {
        throw new Error('参数 dimension 与 missing 至少给一个');
      }
      break;
    }
    case 'flow_log': {
      argv.push('log', '--json');
      const dir = optionalString(args, 'dir');
      if (dir !== undefined) argv.push(`--dir=${dir}`);
      if (args.limit !== undefined) {
        if (!Number.isInteger(args.limit) || args.limit < 1 || args.limit > 200) {
          throw new Error('参数 limit 必须是 1—200 的整数');
        }
        argv.push(`--limit=${args.limit}`);
      }
      if (assertBoolean(args.all, 'all') === true) argv.push('--all');
      const since = optionalString(args, 'since');
      if (since !== undefined) argv.push(`--since=${since}`);
      const actor = optionalString(args, 'actor');
      if (actor !== undefined) argv.push(`--actor=${actor}`);
      const command = optionalString(args, 'command');
      if (command !== undefined) argv.push(`--command=${command}`);
      if (assertBoolean(args.stats, 'stats') === true) argv.push('--stats');
      break;
    }
    case 'flow_evidence_verify': {
      argv.push('evidence', 'verify', '--json');
      const dir = optionalString(args, 'dir');
      if (dir !== undefined) argv.push(`--dir=${dir}`);
      break;
    }
    case 'flow_handoff': {
      argv.push('handoff', '--json');
      const dir = optionalString(args, 'dir');
      if (dir !== undefined) argv.push(`--dir=${dir}`);
      const gateReport = optionalString(args, 'gate_report');
      if (gateReport !== undefined) argv.push(`--gate-report=${gateReport}`);
      break;
    }
    case 'flow_lesson_suggest': {
      argv.push('lesson', 'suggest', '--json');
      const role = optionalString(args, 'role');
      if (role !== undefined) argv.push(`--role=${role}`);
      const path = optionalString(args, 'path');
      if (path !== undefined) argv.push(`--path=${path}`);
      const tag = optionalString(args, 'tag');
      if (tag !== undefined) argv.push(`--tag=${tag}`);
      if (args.limit !== undefined) {
        if (!Number.isInteger(args.limit) || args.limit < 1) {
          throw new Error('参数 limit 必须是正整数');
        }
        argv.push(`--limit=${args.limit}`);
      }
      if (assertBoolean(args.include_kit, 'include_kit') === true) argv.push('--include-kit');
      const dir = optionalString(args, 'dir');
      if (dir !== undefined) argv.push(`--dir=${dir}`);
      break;
    }
    case 'flow_project_status': {
      // 输入面只接受 root/limit/cursor；未知键整体拒绝，避免悄悄接受任意路径参数（PF-OBS-01 红线）。
      const unknown = Object.keys(args).filter((key) => key !== 'root' && key !== 'limit' && key !== 'cursor');
      if (unknown.length > 0) {
        throw new Error(`参数 ${unknown.join(', ')} 不被 flow_project_status 接受（只接受 root/limit/cursor）`);
      }
      argv.push('project-status', '--json');
      if (args.root !== undefined) {
        if (!Array.isArray(args.root) || args.root.length === 0 || args.root.some((item) => typeof item !== 'string' || item.trim() === '')) {
          throw new Error('参数 root 必须是非空字符串组成的非空数组（显式授权根；绝不默认 cwd）');
        }
        for (const item of args.root) argv.push(`--root=${item}`);
      }
      if (args.limit !== undefined) {
        if (!Number.isInteger(args.limit) || args.limit < 1) {
          throw new Error('参数 limit 必须是正整数');
        }
        argv.push(`--limit=${args.limit}`);
      }
      const cursor = optionalString(args, 'cursor');
      if (cursor !== undefined) argv.push(`--cursor=${cursor}`);
      break;
    }
    case 'flow_document_body': {
      // Lazy standalone-detail entry (PF-OBS-01A4): the adapter is only spawned here —
      // nothing in initialize/tools/list/other tools reads or runs plugin/observatory-detail.mjs.
      const unknown = Object.keys(args).filter(
        (key) => ['root', 'doc_id', 'revision', 'locator', 'snapshot_id', 'project_id', 'batch'].indexOf(key) < 0,
      );
      if (unknown.length > 0) {
        throw new Error(`参数 ${unknown.join(', ')} 不被 flow_document_body 接受（只接受 root/doc_id/revision/locator/snapshot_id/project_id/batch）`);
      }
      const docId = requireString(args, 'doc_id');
      if (!/^doc-[0-9a-f]{10}$/.test(docId)) {
        throw new Error(`参数 doc_id 必须是已索引的 docId（doc-<10hex>），收到 ${docId}`);
      }
      const revision = optionalString(args, 'revision');
      if (revision !== undefined && !/^[0-9a-f]{64}$/.test(revision)) {
        throw new Error('参数 revision 必须是 64 位十六进制 sha256');
      }
      const snapshotId = optionalString(args, 'snapshot_id');
      if (snapshotId !== undefined && !/^[0-9a-f]{16}$/.test(snapshotId)) {
        throw new Error('参数 snapshot_id 必须是 16 位十六进制快照 ID');
      }
      const projectId = optionalString(args, 'project_id');
      if (projectId !== undefined && !/^prj-[0-9a-f]{10}$/.test(projectId)) {
        throw new Error('参数 project_id 必须是 prj-<10hex>');
      }
      const batch = optionalString(args, 'batch');
      if (batch !== undefined && !/^[A-Za-z0-9._-]{1,100}$/.test(batch)) {
        throw new Error('参数 batch 只允许字母/数字/._-（≤100）');
      }
      const locator = optionalString(args, 'locator');
      if (locator !== undefined && (locator.length > 512 || /[\u0000-\u001f]/.test(locator))) {
        throw new Error('参数 locator 必须是无控制字符、≤512 的字符串');
      }
      if (args.root !== undefined) {
        if (!Array.isArray(args.root) || args.root.length === 0 || args.root.some((item) => typeof item !== 'string' || item.trim() === '')) {
          throw new Error('参数 root 必须是非空字符串组成的非空数组（显式授权根；绝不默认 cwd）');
        }
      }
      const argv = ['get', '--json', `--doc=${docId}`];
      if (args.root !== undefined) for (const item of args.root) argv.push(`--root=${item}`);
      if (revision !== undefined) argv.push(`--revision=${revision}`);
      if (snapshotId !== undefined) argv.push(`--snapshot-id=${snapshotId}`);
      if (projectId !== undefined) argv.push(`--project-id=${projectId}`);
      if (batch !== undefined) argv.push(`--batch=${batch}`);
      if (locator !== undefined) argv.push(`--locator=${locator}`);
      const detail = spawnSync(process.execPath, [OBS_DETAIL, ...argv], {
        encoding: 'utf8',
        timeout: 120_000,
        maxBuffer: 16 * 1024 * 1024,
        env: { ...process.env, NO_COLOR: '1', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' },
      });
      const detailStatus = detail.status ?? 2;
      const detailOut = (detail.stdout ?? '').trim();
      const detailErr = (detail.stderr ?? '').trim();
      // Only the adapter's own JSON envelope passes through. Anything else (crash, module
      // not found, stderr stack) becomes a sanitized envelope — the host never sees a stack.
      let parsed = null;
      if (detailOut !== '') {
        try {
          parsed = JSON.parse(detailOut);
        } catch {
          parsed = null;
        }
      }
      if (parsed !== null && typeof parsed === 'object' && parsed.schemaVersion === 1 && Object.hasOwn(parsed, 'ok')) {
        if (detailStatus === 0) return textResult(detailOut);
        return textResult(detailOut, true);
      }
      const firstLine = (detailErr.split('\n')[0] ?? '').slice(0, 200);
      const brokenCode = detail.error !== undefined ? 'adapter_unavailable' : detailOut === '' ? 'adapter_unavailable' : 'adapter_output_invalid';
      const brokenMsg = detailOut === '' && firstLine !== '' ? firstLine : `详情适配器返回了非信封输出（exit ${detailStatus}）`;
      return textResult(
        JSON.stringify({ schemaVersion: 1, ok: false, error: { code: brokenCode, message: brokenMsg } }),
        true,
      );
    }
    case 'flow_scorecard': {
      // 输入面只接受 roots/role/window/asOf/cursor（契约 §二 additionalProperties:false）；
      // 未知键或路径形态的 root 在这里就整体拒绝，CLI 层再按授权集解析（双入口同一实现）。
      const allowed = new Set(['roots', 'role', 'window', 'asOf', 'cursor']);
      const unknown = Object.keys(args).filter((key) => !allowed.has(key));
      if (unknown.length > 0) {
        throw new Error(`参数 ${unknown.join(', ')} 不被 flow_scorecard 接受（只接受 roots/role/window/asOf/cursor）`);
      }
      argv.push('scorecard', '--json');
      if (args.roots !== undefined) {
        if (!Array.isArray(args.roots) || args.roots.length === 0 || args.roots.some((item) => typeof item !== 'string' || item.trim() === '')) {
          throw new Error('参数 roots 必须是非空字符串组成的非空数组（不透明授权根 id；绝不默认 cwd）');
        }
        for (const item of args.roots) {
          if (item.includes('/') || item.includes('\\') || item.includes(':') || item.startsWith('.')) {
            throw new Error(`roots 条目 ${JSON.stringify(item)} 像路径/URL；flow_scorecard 只接宿主授权集里的不透明 id`);
          }
          argv.push(`--root=${item}`);
        }
      }
      const role = optionalString(args, 'role');
      if (role !== undefined) argv.push(`--role=${role}`);
      if (args.window !== undefined) {
        if (args.window === null || typeof args.window !== 'object' || Array.isArray(args.window)) {
          throw new Error('参数 window 必须是 {from?,to?} 对象');
        }
        const windowKeys = Object.keys(args.window).filter((key) => key !== 'from' && key !== 'to');
        if (windowKeys.length > 0) throw new Error(`参数 window.${windowKeys.join(', ')} 不被接受（只有 from/to）`);
        const from = optionalString(args.window, 'from');
        const to = optionalString(args.window, 'to');
        if (from === undefined && to === undefined) throw new Error('参数 window 至少要给 from 或 to');
        if (from !== undefined) argv.push(`--from=${from}`);
        if (to !== undefined) argv.push(`--to=${to}`);
      }
      const asOf = optionalString(args, 'asOf');
      if (asOf !== undefined) argv.push(`--as-of=${asOf}`);
      const cursor = optionalString(args, 'cursor');
      if (cursor !== undefined) argv.push(`--cursor=${cursor}`);
      break;
    }
    case 'flow_evidence_add': {
      argv.push(
        'evidence',
        'add',
        `--from=${requireString(args, 'from')}`,
        `--topic=${requireString(args, 'topic')}`,
        '--json',
      );
      const date = optionalString(args, 'date');
      if (date !== undefined) argv.push(`--date=${date}`);
      const command = optionalString(args, 'command');
      if (command !== undefined) argv.push(`--command=${command}`);
      const dir = optionalString(args, 'dir');
      if (dir !== undefined) argv.push(`--dir=${dir}`);
      if (assertBoolean(args.force, 'force') === true) argv.push('--force');
      if (assertBoolean(args.confirm, 'confirm') !== true) return previewResult(name, argv);
      break;
    }
    case 'flow_lesson_add': {
      argv.push('lesson', 'add', `--from=${requireString(args, 'from')}`);
      const ledger = optionalString(args, 'ledger');
      if (ledger !== undefined) argv.push(`--ledger=${ledger}`);
      const dir = optionalString(args, 'dir');
      if (dir !== undefined) argv.push(`--dir=${dir}`);
      if (assertBoolean(args.confirm, 'confirm') !== true) return previewResult(name, argv);
      break;
    }
    case 'flow_audit_mark': {
      const modes = [args.na, args.unverified, args.score].filter((value) => value !== undefined);
      if (modes.length !== 1) {
        throw new Error('参数 na / unverified / score 必须三选一');
      }
      argv.push('audit', 'mark', `--id=${requireString(args, 'id')}`, '--json');
      const na = optionalString(args, 'na');
      if (na !== undefined) argv.push(`--na=${na}`);
      const unverified = optionalString(args, 'unverified');
      if (unverified !== undefined) argv.push(`--unverified=${unverified}`);
      if (args.score !== undefined) {
        if (!Number.isInteger(args.score) || args.score < 0 || args.score > 4) {
          throw new Error('参数 score 必须是 0—4 的整数');
        }
        argv.push(`--score=${args.score}`);
      }
      const evidence = optionalString(args, 'evidence');
      if (evidence !== undefined) argv.push(`--evidence=${evidence}`);
      const reviewBy = optionalString(args, 'review_by');
      if (reviewBy !== undefined) argv.push(`--review-by=${reviewBy}`);
      const dir = optionalString(args, 'dir');
      if (dir !== undefined) argv.push(`--dir=${dir}`);
      if (assertBoolean(args.confirm, 'confirm') !== true) return previewResult(name, argv);
      break;
    }
    case 'flow_evidence_repair': {
      argv.push('evidence', 'verify', '--fix', '--json');
      const dir = optionalString(args, 'dir');
      if (dir !== undefined) argv.push(`--dir=${dir}`);
      if (assertBoolean(args.confirm, 'confirm') !== true) return previewResult(name, argv);
      break;
    }
    default:
      throw new Error(`未知工具：${name}`);
  }

  const result = runFlow(argv);
  return flowResult(result, name === 'flow_check_return' || name === 'flow_brief');
}

function handle(message) {
  const id = message.id;
  if (message.method === undefined) return null;
  switch (message.method) {
    case 'initialize':
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion:
            typeof message.params?.protocolVersion === 'string'
              ? message.params.protocolVersion
              : PROTOCOL_VERSION,
          capabilities: { tools: {} },
          serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
        },
      };
    case 'notifications/initialized':
      return null;
    case 'ping':
      return { jsonrpc: '2.0', id, result: {} };
    case 'tools/list':
      return { jsonrpc: '2.0', id, result: { tools: TOOLS } };
    case 'tools/call': {
      const name = message.params?.name;
      const args = message.params?.arguments ?? {};
      if (typeof name !== 'string') {
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32602, message: 'tools/call 缺少 name' },
        };
      }
      if (args === null || typeof args !== 'object' || Array.isArray(args)) {
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32602, message: 'arguments 必须是对象' },
        };
      }
      try {
        return { jsonrpc: '2.0', id, result: callTool(name, args) };
      } catch (error) {
        return { jsonrpc: '2.0', id, error: { code: -32602, message: error.message } };
      }
    }
    default:
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `未知方法：${message.method}` },
      };
  }
}

let buffer = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buffer += chunk;
  for (;;) {
    const index = buffer.indexOf('\n');
    if (index < 0) break;
    const line = buffer.slice(0, index).trim();
    buffer = buffer.slice(index + 1);
    if (line === '') continue;
    let message;
    try {
      message = JSON.parse(line);
    } catch (error) {
      process.stdout.write(
        `${JSON.stringify({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32700, message: `JSON 解析失败：${error.message}` },
        })}\n`,
      );
      continue;
    }
    const response = handle(message);
    if (response !== null) process.stdout.write(`${JSON.stringify(response)}\n`);
  }
});
