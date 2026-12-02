#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { assertKit, defaultKitPath } from './kit.ts';
import { VERSION } from './version.ts';
import { createRunId, computeRunStats, filterRunRecords, takeRecentRunRecords } from './core/run-log.ts';
import { ConfigError } from './core/config.ts';
import { scaffold } from './commands/scaffold.ts';
import { syncIndex } from './commands/index.ts';
import {
  DoctorInputError,
  doctor,
  renderDoctor,
  type DoctorReport,
} from './commands/doctor.ts';
import {
  CheckReturnInputError,
  checkReturn,
  type CheckReturnResult,
  describeInputError,
  renderCheckReturn,
} from './commands/check-return.ts';
import { BriefInputError, generateBrief } from './commands/brief.ts';
import { DispatchInputError, buildDispatchPrompt } from './commands/dispatch.ts';
import {
  RunInputError,
  renderRunReport,
  runTask,
  serializeRunResult,
} from './commands/run.ts';
import {
  AgentRunsInputError,
  DEFAULT_AGENT_RUNS_LIMIT,
  filterAgentRunRecords,
  orderAgentRunRecordsNewestFirst,
  readAgentRunRecords,
  renderAgentRunLine,
  takeAgentRunRecords,
} from './commands/agent-runs.ts';
import { EvidenceError } from './core/score.ts';
import {
  ScoreInputError,
  renderScore,
  score,
  type ScoreResult,
} from './commands/score.ts';
import {
  LessonInputError,
  addLesson,
  listLessons,
  promoteLesson,
  suggestLessons,
} from './commands/lesson.ts';
import {
  LessonConflictError,
  LessonContentError,
  suggestQueryWords,
} from './core/lesson.ts';
import {
  HandoffInputError,
  generateHandoff,
} from './commands/handoff.ts';
import {
  ReviewInputError,
  generateReview,
  parseTaskIds,
} from './commands/review.ts';
import {
  GuardConflictError,
  GuardInputError,
  guardStatus,
  installGuard,
} from './commands/guard.ts';
import {
  PushInputError,
  push,
  renderPushDryRun,
  renderPushResult,
} from './commands/push.ts';
import { GateInputError, runGate, runGateDryRun } from './commands/gate.ts';
import { renderGateDryRunHuman, renderGateHuman } from './core/gate.ts';
import {
  EvidenceConflictError,
  EvidenceInputError,
  addEvidence,
  listEvidence,
  verifyEvidence,
} from './commands/evidence.ts';
import { renderEvidenceLine } from './core/evidence.ts';
import {
  AuditInputError,
  auditBrief,
  auditCheck,
  auditInit,
  auditMark,
  auditScore,
  auditStatus,
  renderAuditResult,
} from './commands/audit.ts';
import { DocInputError, docCheck, docInit } from './commands/doc.ts';
import {
  AutoInputError,
  buildAutoStatus,
  renderAutoStatus,
  runAutoNext,
  runAutoRun,
} from './commands/auto.ts';
import {
  RunLogInputError,
  pruneRunRecordsFile,
  readRunRecords,
  resolveProjectDir as resolveLogProjectDir,
} from './commands/run-log.ts';

/** 成功 JSON 的冻结版本：只增字段，不删不改既有字段（数组包装是新形状）。 */
const JSON_SCHEMA_VERSION = 1;

/**
 * `--json` 是无值旗标，可能出现在 argv 任意位置；用裸 argv 判断，
 * 保证用法错误（parseArgs 抛错前）也能走 JSON 错误出口。
 */
const JSON_MODE = process.argv.includes('--json');

/** 本次调用的短 runId；与 gate 报告/运行台账共用（gate 读同一个环境变量）。 */
const RUN_ID = process.env.FLOW_RUN_ID ?? createRunId();
process.env.FLOW_RUN_ID = RUN_ID;

type JsonErrorCode = 'usage' | 'input' | 'config' | 'evidence' | 'conflict' | 'internal';

interface JsonErrorBody {
  code: JsonErrorCode;
  message: string;
  hint?: string;
  path?: string;
}

/** 对象型成功输出：原对象字段不变，顶层只增 schemaVersion。 */
function withSchema<T extends object>(value: T): T & { schemaVersion: number } {
  return { schemaVersion: JSON_SCHEMA_VERSION, ...value };
}

/**
 * `--json` 失败出口：stdout 恰好一个错误信封，stderr 保持空，退出码由调用方给。
 * hint/path 无值时不输出，避免出现 `"hint":""` 之类的假字段。
 */
/** 读构建信息（dist/build-info.json）；从 src 或安装态 dist 都可能运行。 */
function readBuildInfo(): Record<string, unknown> | null {
  const candidates = [
    new URL('./build-info.json', import.meta.url),
    new URL('../dist/build-info.json', import.meta.url),
  ];
  for (const url of candidates) {
    try {
      const parsed: unknown = JSON.parse(readFileSync(fileURLToPath(url), 'utf8'));
      if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // 没构建过 / 安装态没有 build-info：不报错，version 仍可用。
    }
  }
  return null;
}

function emitJsonError(
  code: JsonErrorCode,
  message: string,
  exitCode: number,
  hint?: string,
  path?: string,
): number {
  const error: JsonErrorBody = { code, message };
  if (hint !== undefined) error.hint = hint;
  if (path !== undefined) error.path = path;
  process.stdout.write(
    `${JSON.stringify({ schemaVersion: JSON_SCHEMA_VERSION, ok: false, runId: RUN_ID, error })}\n`,
  );
  return exitCode;
}

const SCAFFOLD_USAGE =
  '用法：flow scaffold <目标目录> [--name=<项目名>] [--kit=<启动包路径>] [--force]\n  启动包用 --kit 或环境变量 FLOW_KIT 指定；两者都没有时退出 2，不创建目标目录（不再内置个人路径）。';
const INDEX_USAGE =
  '用法：flow index <目录> [--out=<输出文件>] [--write] [--check] [--exclude=<文件名或逗号分隔列表>]';
const CHECK_RETURN_USAGE =
  '用法：flow check-return --task=<任务包.json> --receipt=<交付记录.md> [--repo=<目录>] [--base=<ref>] [--json]';
const BRIEF_USAGE =
  '用法：flow brief --task=<任务包.json> [--role-card=<角色卡.md>] [--out=<文件>] [--force]';
const DISPATCH_USAGE =
  '用法：flow dispatch --task=<任务包.json> [--role-card=<角色卡.md>] [--executor=<名字>] [--out=<文件>] [--force]\n  把任务书 + 角色边界 + 角色规程拼成可直接交给 codex/mimo/copilot/人工的 prompt；审核角色加载审核者规程；不派单、不写回执。';
const RUN_USAGE =
  '用法：flow run --task=<任务包.json> [--profile=<模型组>] [--models=<文件>] [--dir=<目录>] [--role-card=<角色卡.md>] [--dry-run] [--json]\n  按任务包 role 选 profile（roles 映射或同名 profile；--profile 可覆盖），生成派单 prompt、调用执行器；额度失败换下一个候选，登录问题立即停。';
const RUNS_USAGE =
  '用法：flow runs [--dir=<项目目录>] [--task=<任务ID>] [--role=<角色>] [--limit=20] [--json]\n  只读查询 docs/engineering/evidence/agent-runs.jsonl；默认按 at 倒序（同一时间按文件顺序反转），最多 20 条；--task/--role 精确过滤。台账缺失按空结果 exit 0，坏行计入 invalid 并提示，不阻断。';
const DOCTOR_USAGE =
  '用法：flow doctor [--dir=<项目目录>] [--check-index=<目录>:<文件>] [--fix] [--json]';
const SCORE_USAGE =
  '用法：flow score --evidence=<证据.json> [--standard=<标准.md>] [--checklist=<清单.md>] [--json]';
const LESSON_ADD_USAGE =
  '用法：flow lesson add --from=<交付记录.md> [--to=operator|project] [--allow-unsafe] [--ledger=<台账.md>] [--dir=<项目目录>] [--break-lock] [--no-wait]（默认写操作者库）';
const LESSON_LIST_USAGE =
  '用法：flow lesson list [--source=operator|project|all] [--ledger=<台账.md>] [--dir=<项目目录>] [--limit=100] [--all] [--json]';
const LESSON_PROMOTE_USAGE =
  '用法：flow lesson promote --id=<OP-001|L-001> [--ledger=<台账.md>] [--dir=<项目目录>] [--out=<提案.md>] [--force]';
const LESSON_SUGGEST_USAGE =
  '用法：flow lesson suggest [--role=<角色>] [--path=<路径>] [--tag=<文本>] [--limit=3] [--include-kit] [--dir=<项目目录>] [--json]（--role/--path/--tag 至少一个）';
const LESSON_USAGE = `${LESSON_ADD_USAGE}\n${LESSON_LIST_USAGE}\n${LESSON_PROMOTE_USAGE}\n${LESSON_SUGGEST_USAGE}`;
const HANDOFF_USAGE =
  '用法：flow handoff [--dir=<项目目录>] [--out=<文件>] [--force] [--gate-report=<文件>] [--json]';
const REVIEW_USAGE =
  '用法：flow review --tasks=<ID[,ID]> [--dir=<项目目录>] [--out=<文件>] [--force] [--json]\n  读 docs/engineering/tasks/<ID>.task.json 与 交付-<ID>.md，聚合成人读的「变更批次复核包」；不编造判断、不写当前时间。';
const GUARD_INSTALL_USAGE =
  '用法：flow guard install [--force] [--dir=<项目目录>] [--json]';
const GUARD_STATUS_USAGE =
  '用法：flow guard status [--dir=<项目目录>] [--json]';
const GUARD_USAGE = `${GUARD_INSTALL_USAGE}\n${GUARD_STATUS_USAGE}`;
const PUSH_USAGE =
  '用法：flow push (<--review=<复核包.md> | --now --reason="理由">) [--dry-run] [--dir=<项目目录>] [--json] [-- <git push 参数...>]';
const GATE_USAGE =
  '用法：flow gate [--config=<gate.json>] [--dir=<项目目录>] [--report=<文件>] [--dry-run] [--json]\n  --dry-run 只预览将执行的步骤，不执行命令、不写报告/台账；非法配置仍退出 2。';
const EVIDENCE_ADD_USAGE =
  '用法：flow evidence add --from=<文件> --topic=<主题> [--date=YYYY-MM-DD] [--command="命令"] [--dir=<项目目录>] [--force] [--break-lock] [--no-wait] [--json]';
const EVIDENCE_LIST_USAGE =
  '用法：flow evidence list [--dir=<项目目录>] [--limit=100] [--all] [--json]';
const EVIDENCE_VERIFY_USAGE =
  '用法：flow evidence verify [--dir=<项目目录>] [--fix] [--break-lock] [--json]';
const EVIDENCE_USAGE = `${EVIDENCE_ADD_USAGE}\n${EVIDENCE_LIST_USAGE}\n${EVIDENCE_VERIFY_USAGE}`;
const LOG_USAGE =
  '用法：flow log [--dir=<项目目录>] [--limit=20] [--all] [--since=YYYY-MM-DD] [--actor=<人>] [--command=<命令>] [--stats] [--json]\n       flow log prune [--keep=500] [--dir=<项目目录>] [--json]';
const AUDIT_USAGE =
  '用法：flow audit <init|brief|check|score|mark|status> [--dir=<项目目录>] [...] [--json]\n  init 生成 187 条计划；brief --dimension=A—P 出该维任务书，--missing 出补证清单；\n  check 校验证据；score 复用现有评分；mark 写单条 na/unverified/score；status 看报告漂移。';
const AUTO_USAGE =
  '用法：flow auto <status|next|run> [--task=<任务包.json>] [--dir=<项目目录>] [--base=<ref>] [--yes] [--max-steps=10] [--json]\n  status 只读列出步骤；next 只推进一个安全步骤；run 连续推进到人工步骤；gate 需 --yes；不自动写回执/证据。';
const DOC_INIT_USAGE =
  '用法：flow doc init [--dir=<项目目录>] [--json]\n  幂等创建 docs/README.md、docs/summaries/README.md、docs/design/ 与 docs/.doc-system.json；已存在文件跳过、不覆盖，不自动纳管已有文档。';
const DOC_CHECK_USAGE =
  '用法：flow doc check [--dir=<项目目录>] [--json]\n  以 <--dir>/docs/.doc-system.json 为唯一纳管清单，校验 9 项元数据、枚举/日期、deprecated replaced_by 与本地 Markdown 链接；v1 不检查章节。';
const DOC_USAGE = `${DOC_INIT_USAGE}\n${DOC_CHECK_USAGE}`;

const USAGE = `project-flow ${VERSION} — 把启动包规则落到项目里的命令行

用法：
  flow scaffold <目标目录> [--name=<项目名>] [--kit=<启动包路径>] [--force]
  flow index <目录> [--out=<输出文件>] [--write] [--check] [--exclude=<文件名或逗号分隔列表>]
  flow check-return --task=<任务包.json> --receipt=<交付记录.md> [--repo=<目录>] [--base=<ref>] [--json]
  flow brief --task=<任务包.json> [--role-card=<角色卡.md>] [--out=<文件>] [--force]
  flow dispatch --task=<任务包.json> [--role-card=<角色卡.md>] [--executor=<名字>] [--out=<文件>] [--force]
  flow run --task=<任务包.json> [--profile=<模型组>] [--models=<文件>] [--dir=<目录>] [--dry-run] [--json]
  flow runs [--dir=<项目目录>] [--task=<任务ID>] [--role=<角色>] [--limit=20] [--json]
  flow doctor [--dir=<项目目录>] [--check-index=<目录>:<文件>] [--fix] [--json]
  flow score --evidence=<证据.json> [--standard=<标准.md>] [--checklist=<清单.md>] [--json]
  flow lesson add --from=<交付记录.md> [--to=operator|project] [--allow-unsafe] [--ledger=<台账.md>] [--dir=<项目目录>]
  flow lesson list [--source=operator|project|all] [--ledger=<台账.md>] [--dir=<项目目录>] [--json]
  flow lesson promote --id=<OP-001|L-001> [--ledger=<台账.md>] [--dir=<项目目录>] [--out=<提案.md>] [--force]
  flow lesson suggest [--role=<角色>] [--path=<路径>] [--tag=<文本>] [--limit=3] [--include-kit] [--dir=<项目目录>] [--json]
  flow handoff [--dir=<项目目录>] [--out=<文件>] [--force] [--gate-report=<文件>] [--json]
  flow review --tasks=<ID[,ID]> [--dir=<项目目录>] [--out=<文件>] [--force] [--json]
  flow guard install [--force] [--dir=<项目目录>] [--json]
  flow guard status [--dir=<项目目录>] [--json]
  flow push (<--review=<复核包.md> | --now --reason="理由">) [--dry-run] [--dir=<项目目录>] [--json] [-- <git push 参数...>]
  flow gate [--config=<gate.json>] [--dir=<项目目录>] [--report=<文件>] [--dry-run] [--json]
  flow evidence add --from=<文件> --topic=<主题> [--date=YYYY-MM-DD] [--command="命令"] [--dir=<项目目录>] [--force] [--json]
  flow evidence list [--dir=<项目目录>] [--json]
  flow evidence verify [--dir=<项目目录>] [--fix] [--break-lock] [--json]
  flow log [--dir=<项目目录>] [--limit=20] [--all] [--since=YYYY-MM-DD] [--actor=<人>] [--command=<命令>] [--stats] [--json]
  flow log prune [--keep=500] [--dir=<项目目录>] [--json]
  flow auto <status|next|run> [--task=<任务包.json>] [--dir=<项目目录>] [--base=<ref>] [--yes] [--max-steps=10] [--json]
  flow audit <init|brief|check|score|mark|status> [--dir=<项目目录>] [--dimension=A—P] [--missing] [--out=<文件>] [--strict] [--force] [--json]
  flow doc init [--dir=<项目目录>] [--json]
  flow doc check [--dir=<项目目录>] [--json]
  flow help | version [--json]

说明：
  scaffold  铺目录、写 .flow.json（记录启动包路径与版本）、生成 README；不复制规则正文。
            启动包用 --kit=<路径> 或环境变量 FLOW_KIT 指定；两者都没有时退出 2，不创建目标目录。
            不再内置个人路径；已有 .flow.json 的项目不受影响。
  index     扫一级目录的 Markdown，生成「文件 + 标题」索引表。
            --write 写回 --out；--check 发现不一致时退出 1（给门禁用）。
  check-return  按任务契约校验交付记录（只查形式），共 11 条规则（10 条 CR + DOC-01），退出 0/1/2。
            --json 成功时 stdout 只输出一个带 schemaVersion=1 的报告对象；检查跑完但有 findings 仍是报告。
            --repo 为 file:line 的解析根（默认当前目录）。
            --base=<ref> 时用 git diff <ref>...HEAD + git status --porcelain 对照实际改动，
            要求实际改动 ⊆ 回执 ## 变更文件 声明（CR-12）；声明多余只 warning。
            未提供 --base 时只按声明检查，stderr 提示范围受限；--base 非法或非 git 仓库退出 2。
            CR-03（证据分级）、CR-10（建议与结论分离）不在 v0.1，留给人抽样。
            CR-11 已加入：要求回执写 ## 本次发现（没有发现就写“无”）。
            CR-12 已加入：--base 时核对实际改动，漏报实际改动退出 1（仅 CR-12）。
            DOC-01：任务包 doc_impact.update 的每个路径必须出现在回执 ## 变更文件
            （posix 归一化后精确比较），缺失逐条报 error、退出 1；note-only 不产生 finding；
            任务包没写 doc_impact 只在 stderr 提醒（不改 findings/summary/退出码）。
  brief     按任务包 JSON 生成可复现的 Markdown 任务书，注入角色卡与经验 top-3。
            任务书固定包含 ## 文档影响：doc_impact.update 逐条列出、note 显示为说明；
            没写 doc_impact 时正文写“未声明”，并在 stderr 提醒（不改退出码）。
            --role-card 缺省时按 role 到启动包 08-角色卡/ 查找，读不到只警告“无角色卡”。
            --out 写文件（已存在需 --force），否则写 stdout；同一输入两次输出逐字一致。
  任务包    顶层扁平模型是唯一规范：id、criteria、role、objective、allowed_paths、
            forbidden_paths、reviewer、read_only、review_level、doc_impact 等都在同一层。
            doc_impact 可选，形状 {update?: string[], note?: string}：update 是非空数组，
            条目必须是仓库相对路径（拒绝绝对路径与 .. 段）；note 非空字符串；两者至少一个；
            字段存在但为空/类型错 → 任务包解析退出 2；不写该字段的旧任务包行为不变。
            brief 与 check-return 共用同一解析器；旧 access.{read_only,allowed_paths,
            forbidden_paths} 与 review.{reviewer,level} 仍可读，但 stderr 会打印迁移警告。
            顶层与旧嵌套同时存在时顶层优先并打印冲突警告；新任务包请直接用顶层字段。
  dispatch  把任务书、角色边界与角色规程拼成一段 prompt，
            可直接粘给 codex / mimo / copilot / 人工执行者；只读，不派单、不起进程、不写回执。
            prompt 内含：审核角色的只读边界、角色规程（审核位用审核者规程）、flow brief 生成的任务书、
            回执六字段与判据 ID 清单、allowed/forbidden 边界、check-return 自检命令。
            所有角色的回执路径统一为 docs/engineering/tasks/交付-<任务ID>.md；
            角色只影响 prompt 边界与权限，不影响回执位置。
            --out 写文件（已存在需 --force）。--executor 只是抬头标签，不做能力校验。
  run       按任务包 role 选 profile、生成派单 prompt、调用执行器并失败降级。
            --task 任务包；--profile 可省略，缺省用 models.json 的 roles[role]，
            没有映射时用与角色同名的 profile；--models 默认 ./models.json；
            --dir 执行器工作目录（默认当前目录）。
            每次尝试写 quota.jsonl（失败原因）与 agent-runs.jsonl（谁在哪个任务上做了什么），
            均在 <--dir>/docs/engineering/evidence/ 下。
            逐个候选启动子进程（prompt 走 stdin 或显式 {prompt} 参数）；
            输出命中额度模式 → 换下一个候选；命中登录/密钥模式 → 立即停并提示先修登录；
            其它失败 → 停。最多尝试 retry.maxAttempts 个。
            --dry-run 只打印将执行的命令与候选顺序，不起进程、不写台账。
            不主动探测额度，也不自动切回：额度恢复后重跑同一命令即可。
  runs      只读查询派单台账 docs/engineering/evidence/agent-runs.jsonl，供主会话/auditor
            判断谁执行、谁审核、是否同一模型；不写台账、不启动执行器、不改任务包。
            默认按 at 倒序（同一时间反转文件顺序），--limit 默认 20（正整数）；
            --task/--role 精确过滤；台账缺失按空结果 exit 0 并在 stderr 说明；
            非 JSON/缺 schemaVersion/字段类型不符计入 invalid，stderr 提示但不阻断。
            人读每行含 runId/taskId/role/profile/model/executor/attempt/exitCode，
            failure 非 none 与 reviewer 存在时一并显示。
            --json 输出 {schemaVersion:1,ok:true,path,total,invalid,records}：
            total 是过滤后命中数（截断前），records 是截断后的 AgentRunEntry 投影。
            退出 0（读到/空结果）/2（用法或读取错误）。
  doctor    检查 .flow.json、启动包路径与版本、工程目录，可选校验索引漂移。
            --fix 只创建 docs/engineering/{tasks,evidence,ledger} 空目录；版本不一致只警告。
            --json 输出带 schemaVersion=1 的报告对象；退出 0（无 fail）/1（有 fail）/2（用法或读取错误）。
  score     读证据 JSON，按启动包标准与配对审计清单算 16 维加权分、总分、等级与封顶；只算数，不给人打分。
            --standard 缺省时按 .flow.json 的 kit.path 找 07-基准/基准-软件工程质量标准-v1.0.md。
            --checklist 缺省时按 .flow.json 的 kit.path 找 07-基准/基准-软件工程审计清单-v1.0.md。
            分母固定为清单条数：证据只能给清单内 ID；清单有、证据没给的条目记缺条目（0 分、计入分母）。
            覆盖率只计“有 score 且 evidence 非空”的条目；有分数无证据指针记证据缺失并标暂定。
            证据 standard.version 与标准文件版本不一致 → exit 1（不再只警告）。
            报告含标准/清单原文 sha256：--json 为完整 64 位，人类输出显示前 12 位。
            --json 成功时 stdout 只输出一个带 schemaVersion=1 的报告对象；
            退出 0（算完）/1（证据非法、含清单外 ID 或版本不兼容）/2（用法、读取、标准或清单解析失败）。
            证据非法时 --json 输出错误信封（code=evidence），不输出报告对象。
  lesson    把交付记录的「## 本次发现」收进经验库，并生成启动包晋级提案（不写启动包）。
            add 默认写操作者库 $FLOW_HOME/experience/ledger.md（OP-xxx）；--to=project 写项目台账（L-xxx）。
            显式 --ledger 且未给 --to 时按 project 处理（保留旧用法）；--to=operator 与 --ledger 同时出现退出 2。
            操作者收录前做脱敏扫描（绝对路径/Windows 路径/IPv4/邮箱/非本地 URL/长 hex）；
            命中逐条列出并退出 1；--allow-unsafe 显式覆盖并打印「未脱敏，待复核」；项目收录不扫描。
            内容为无/无新增/无新增经验时退出 0 不写；重复内容哈希退出 1。
            list 默认合并操作者库 + 项目台账，逐条带 [operator]/[project]；--source 可只列一源。
            --json 输出 {schemaVersion:1,entries:[{id,status,conclusion,source,date,hash,sourceDomain?}]}。
            promote 生成 E1_EVIDENCED / GLOBAL / PROPOSED 提案；OP-xxx 读操作者库并标「操作者经验库/跨项目证据」。
            suggest 按 role/path/tag 检索候选并输出命中原因；只读，不自动采用、不改台账与启动包。
            默认合并操作者库 + 项目台账；--include-kit 再加启动包通用经验，三源合并后统一 limit；
            条目带 source=operator|project|kit；操作者库缺失不是错误（JSON 带 operator 状态）。
            --role/--path/--tag 至少一个；--limit 默认 3（正整数）；无命中退出 0 输出“无命中”。
            --json 默认输出 {schemaVersion:1,entries:[...],limit,operator}；--include-kit 时额外输出 includeKit、kit、warnings。
            台账默认 <--dir>/docs/engineering/ledger/经验台账.md；--from/--ledger/--out 相对当前目录。
            退出 0（成功/无新增/无命中）/1（缺节、缺字段、重复、ID 不存在）/2（用法、读取、坏台账（含操作者库）、FLOW_HOME 非法）。
  handoff   从 git 与项目文件取交接事实，生成 Markdown；判断与下一步只留标题、不写建议。
            --dir 默认当前目录；--out 写文件（已存在需 --force），否则写 stdout。
            --gate-report 默认 <--dir>/docs/engineering/evidence/gate-latest.json。
            Markdown 追加「交付记录自决与待复核」：只展开至少一节有内容的交付记录，
            缺节写“未提供”；两节都缺/空的旧记录省略并在节尾汇总条数；
            --json 仍只输出带 schemaVersion=1 的事实对象（字段不变）。
            非 git 仓库或 git 读取失败退出 2（JSON 模式为错误信封）。
  review    把一批任务的回执聚合成人读的「变更批次复核包」：批次信息（as_of=HEAD 或 unknown）、
            逐任务的一句话结果/自决记录/需要人工复核/未验证、最近闸门事实（ok/head/ranAt
            与对当前 HEAD 的 current|stale|unknown），最后留白「建议下一步（待人工判断）」。
            读 <--dir>/docs/engineering/tasks/<ID>.task.json 与 交付-<ID>.md，缺任一个退出 2 并点名；
            ID 只允许字母、数字、下划线、短横线。不编造判断、不写当前时间（同输入逐字一致）。
            默认只写 stdout；--out 写文件（已存在需 --force）。--json 输出
            {schemaVersion:1, ok, asOf, tasks[], gate{state,head,ranAt,ok}}；与 --out 同用时时
            JSON 走 stdout、Markdown 写文件。退出 0 成功 / 2 输入读取或 --out 冲突。
  guard     管理本地默认推送护栏（pre-push hook）：install 写入 git 实际读取的 hooks 目录
            （0755，幂等；已有不同 hook 需 --force，先备份 pre-push.bak；非 git 退出 2），
            status 报 installed/outdated/missing/not-git（--json 带 schemaVersion=1）。
            hook 是 POSIX sh、不依赖 Node：只放行 \`flow push\` 写出的一次性令牌
            （<git-dir>/flow-push-token，一行 <HEAD> <epoch>，TTL 300s）。
            默认护栏不是硬保证：--no-verify、未安装 hook、其他工作树都能绕开。
  push      推送前做默认校验并调用 git push：工作区要干净、gate 报告要通过且适用当前
            HEAD 与工作区哈希；推送依据二选一——--review=<复核包.md>（as_of 必须是当前
            HEAD 的完整 SHA 或前缀）或 --now --reason="理由"（跳过复核并留痕）。
            \`--\` 之后的参数原样传给 git push，git 退出码原样返回；真实推送前写 0600
            一次性令牌、结束后（成败都）删除，并追加 runs.jsonl（command=push，含 argv 理由）。
            --dry-run 只校验并打印将执行的命令，不写令牌、不推送、不记台账。
            护栏可被 --no-verify 绕过；硬保证应来自远端保护或人工审批。
  gate      读 gate.json，按顺序执行本地命令；失败即停，后续记 skipped，并写报告。
            --config 默认 <--dir>/gate.json；--report 默认 <--dir>/docs/engineering/evidence/gate-latest.json。
            --dry-run 只预览将执行的步骤（id/name/command/timeoutMs），不执行命令、不写报告、不追加 runs.jsonl；
            非法配置仍退出 2；不带 --dry-run 时行为不变。
            --json 只输出带 schemaVersion=1 的报告对象（--dry-run 时是 {dryRun:true,configPath,reportPath,steps}）；
            退出 0（全过/预览）/1（有失败）/2（配置、读取或写入错误）。
            有失败步骤时仍是报告对象（ok:false），不是错误信封。
  evidence  把证据文件复制到 docs/engineering/evidence/，按 <主题>-<日期>.<ext> 命名并登记 sha256。
            add 同名已存在退出 1（--force 覆盖并更新索引）；list 按 name 升序输出。
            日期缺省本机当天；主题中的空白与斜杠替换为 -。
            --json 时 stdout 只输出 JSON：add 为 {schemaVersion:1,entry}，list 为 {schemaVersion:1,entries}。

  evidence  verify 校验索引 ↔ 文件：缺失、大小/哈希不一致、孤儿文件；--fix 只做可逆修复（丢缺失项、补登可解析孤儿），不删文件。
            锁被占用默认等待 2s；确认无进程后加 --break-lock 删除陈旧锁。
  log       读运行台账 docs/engineering/evidence/runs.jsonl；默认最近 20 条。
            --stats 按命令统计次数/成功率/P50/P95/最近失败；--since/--actor/--command 过滤。
            prune 保留最近 N 条（默认 500），坏行丢弃、好行保留。
  audit     按启动包审计清单/质量标准做审计自动化：init 生成 187 条计划与证据骨架；
            brief --dimension=<A—P> 出该维任务书；check 校验证据（未知 ID/分数/有分无证据）；
            score 复用现有 score。判断与取证仍由人/模型完成，工具不编造分数。
  auto      按启动包顺序把现有命令串成状态机：config → task → brief → receipt → check-return → gate → evidence → handoff。
            status 只读：列出每一步 done/todo/blocked 与下一步；next 只推进一步；run 连续推进到人工步骤。
            next 可自动生成任务书、跑 check-return；gate 会执行 gate.json 命令，必须 --yes。
            不自动改代码、不自动写回执/证据、不自动 commit/push。
            --task 缺省取 docs/engineering/tasks 下最新的 *.task.json；--dir 默认当前目录。
            --json 输出带 schemaVersion=1 的状态/推进对象；输入错误走错误信封。
  doc       文档系统最小版：init 幂等铺 docs 骨架与纳管清单（已存在跳过、不覆盖、不扫描已有文档）；
            check 校验纳管文档的 9 项 front matter、枚举/日期、active current-state/contract 的
            verified_against、deprecated replaced_by 与本地 Markdown 链接（忽略外部/锚点/代码块示例）。
            v1 不检查 doc_type 必需章节、generated 三节、legacy LESSON 例外；完整规则以启动包
            check-doc-system.py 为准。--json 输出 {schemaVersion:1,ok,docsDir,checked,errors[]}；
            有 error 时仍是报告对象（ok:false）；退出 0（无 error）/1（有 error）/2（输入或配置错误）。

JSON 契约（--json）：
  成功：stdout 恰好一个对象，顶层 schemaVersion=1；对象型在原字段上增加 schemaVersion，
        数组型为 {schemaVersion,entries}，单条型为 {schemaVersion,entry}。
  失败：stdout 只输出 {schemaVersion:1,ok:false,error:{code,message,hint?,path?}}，
        stderr 为空，退出码仍为 1/2；code 取 usage/input/config/evidence/conflict/internal；
        hint/path 无值时不输出。
  报告不是错误：check-return 有 findings、doctor 有 fail、gate 有失败步骤、doc check 有 error
        时仍是报告对象（ok:false）；只有输入/读取/解析失败、score 证据非法、lesson 内容不合规
        才走错误信封。

参数：
  --kit 支持 --kit=路径 与 --kit 路径 两种写法；--exclude 可重复。
  启动包也可用环境变量 FLOW_KIT 指定；显式 --kit 优先于 FLOW_KIT。
  未知标志、缺值、非法组合一律退出 2，打印用法，不回落默认行为。
`;

/**
 * 统一失败出口：人类模式只写 stderr（用法 + 修法），`--json` 模式只写
 * stdout 的错误信封（stderr 为空），两种模式都不打印堆栈。
 */
function fail(message: string, usage: string, code = 2): never {
  if (JSON_MODE) {
    process.exit(
      emitJsonError('usage', message, code, '修正参数后重试；运行 flow help 查看完整用法。'),
    );
  }
  console.error(message);
  console.error('');
  console.error(usage);
  console.error('修法：修正参数后重试；运行 flow help 查看完整用法。');
  process.exit(code);
}

function isParseArgsError(error: unknown): error is Error & { code: string } {
  if (!(error instanceof Error)) return false;
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' && code.startsWith('ERR_PARSE_ARGS_');
}

function runScaffold(argv: string[]): number {
  const { positionals, values } = parseArgs({
    args: argv,
    options: {
      name: { type: 'string' },
      kit: { type: 'string' },
      force: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: true,
  });

  const target = positionals[0];
  if (!target) fail('缺少目标目录。', SCAFFOLD_USAGE);
  if (values.kit === '') fail('--kit 需要一个非空路径。', SCAFFOLD_USAGE);

  const kitDir = values.kit ?? defaultKitPath();
  if (kitDir === undefined) {
    fail(
      '未指定启动包：用 --kit 或 FLOW_KIT 指定启动包；不再内置个人路径。',
      SCAFFOLD_USAGE,
    );
  }
  try {
    assertKit(kitDir);
  } catch (error) {
    fail((error as Error).message, SCAFFOLD_USAGE);
  }

  const result = scaffold({
    target,
    kitDir,
    name: values.name,
    force: values.force,
  });

  console.log(`已铺到：${result.root}（启动包 ${result.kitVersion}）`);
  for (const file of result.created) console.log(`  新建  ${file}`);
  for (const file of result.appended) console.log(`  追加 ${file}（managed 块）`);
  for (const file of result.skipped) console.log(`  跳过  ${file}（已存在，--force 可覆盖）`);
  return 0;
}

function runIndex(argv: string[]): number {
  const { positionals, values } = parseArgs({
    args: argv,
    options: {
      out: { type: 'string' },
      write: { type: 'boolean' },
      check: { type: 'boolean' },
      exclude: { type: 'string', multiple: true },
    },
    strict: true,
    allowPositionals: true,
  });

  const dir = positionals[0];
  if (!dir) fail('缺少要索引的目录。', INDEX_USAGE);
  if (values.out === '') fail('--out 需要一个非空文件路径。', INDEX_USAGE);

  const write = values.write === true;
  const check = values.check === true;
  if (write && check) {
    fail('--write 与 --check 不能同时使用：一个写回文件，一个只做校验。', INDEX_USAGE);
  }
  if (check && values.out === undefined) {
    fail('--check 必须配合 --out 使用：--check 需要知道与哪个文件比对。', INDEX_USAGE);
  }

  const out = values.out;
  const excludeValues = values.exclude
    ?.flatMap((item) => item.split(','))
    .map((item) => item.trim())
    .filter(Boolean);
  // 传空数组会关掉 syncIndex 的默认 README 排除，这里仍然视为“未指定”。
  const exclude = excludeValues && excludeValues.length > 0 ? excludeValues : undefined;

  if (out === undefined) {
    // 没有 --out：只打印，不落盘
    const result = syncIndex(dir, '', { exclude });
    process.stdout.write(result.text);
    return 0;
  }

  const result = syncIndex(dir, out, { write, exclude });
  if (check) {
    if (result.changed) {
      console.error(`索引与 ${out} 不一致（共 ${result.text.split('\n').length - 3} 条）。用 --write 更新。`);
      return 1;
    }
    console.log(`索引与 ${out} 一致。`);
    return 0;
  }
  if (result.changed && write) console.log(`已更新 ${out}。`);
  else if (!result.changed) console.log(`${out} 无变化。`);
  else process.stdout.write(result.text);
  return 0;
}

function reportCheckReturnError(error: CheckReturnInputError): number {
  const report = describeInputError(error);
  if (JSON_MODE) return emitJsonError('input', report.message, 2, report.hint, report.path);
  console.error(`check-return：${report.message}`);
  if (report.path !== undefined) console.error(`路径：${report.path}`);
  console.error(`修法：${report.hint}`);
  return 2;
}

function runCheckReturn(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      task: { type: 'string' },
      receipt: { type: 'string' },
      repo: { type: 'string' },
      base: { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  const taskPath = values.task;
  if (taskPath === undefined) fail('缺少 --task（任务包 JSON 路径）。', CHECK_RETURN_USAGE);
  if (taskPath === '') fail('--task 需要一个非空路径。', CHECK_RETURN_USAGE);

  const receiptPath = values.receipt;
  if (receiptPath === undefined) fail('缺少 --receipt（交付记录 Markdown 路径）。', CHECK_RETURN_USAGE);
  if (receiptPath === '') fail('--receipt 需要一个非空路径。', CHECK_RETURN_USAGE);

  const repo = values.repo;
  if (repo === '') fail('--repo 需要一个非空目录路径。', CHECK_RETURN_USAGE);

  const base = values.base;
  if (base === '') fail('--base 需要一个非空 git 引用。', CHECK_RETURN_USAGE);

  let result: CheckReturnResult;
  try {
    result = checkReturn({
      taskPath,
      receiptPath,
      repo: repo ?? process.cwd(),
      ...(base !== undefined ? { base } : {}),
    });
  } catch (error) {
    if (error instanceof CheckReturnInputError) return reportCheckReturnError(error);
    // 兜底：任何未预期异常都不打印堆栈，避免把内部细节甩给用户。
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) {
      return emitJsonError(
        'internal',
        message,
        2,
        '请把这段输出反馈给维护者；本次未产生任何文件修改。',
      );
    }
    console.error(`check-return：内部错误：${message}`);
    console.error('修法：请把这段输出反馈给维护者；本次未产生任何文件修改。');
    return 2;
  }

  // 迁移/冲突警告只走 stderr，--json 的 stdout 仍只有一个 JSON 对象。
  for (const warning of result.warnings) console.error(warning);
  const data = result.data;

  if (values.json === true) {
    process.stdout.write(`${JSON.stringify(withSchema(data))}\n`);
  } else {
    for (const line of renderCheckReturn(data)) console.log(line);
  }

  return data.ok ? 0 : 1;
}

function reportBriefInputError(error: BriefInputError): number {
  if (JSON_MODE) return emitJsonError('input', error.message, 2, error.hint, error.path);
  console.error(`brief：${error.message}`);
  if (error.path !== undefined) console.error(`路径：${error.path}`);
  console.error(`修法：${error.hint}`);
  return 2;
}

function countTextLines(text: string): number {
  if (text === '') return 0;
  return text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
}

function runBrief(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      task: { type: 'string' },
      'role-card': { type: 'string' },
      out: { type: 'string' },
      force: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  const taskPath = values.task;
  if (taskPath === undefined) fail('缺少 --task（任务包 JSON 路径）。', BRIEF_USAGE);
  if (taskPath === '') fail('--task 需要一个非空路径。', BRIEF_USAGE);

  const roleCardPath = values['role-card'];
  if (roleCardPath === '') fail('--role-card 需要一个非空路径。', BRIEF_USAGE);
  const outPath = values.out;
  if (outPath === '') fail('--out 需要一个非空文件路径。', BRIEF_USAGE);
  if (values.force === true && outPath === undefined) {
    fail('--force 只能配合 --out 使用：没有 --out 时不会写文件。', BRIEF_USAGE);
  }

  try {
    const result = generateBrief({
      taskPath,
      ...(roleCardPath !== undefined ? { roleCardPath } : {}),
      ...(outPath !== undefined ? { outPath } : {}),
      force: values.force === true,
      cwd: process.cwd(),
    });

    for (const warning of result.warnings) console.error(warning);
    if (result.outPath === undefined) {
      process.stdout.write(result.markdown);
    } else {
      console.log(
        `已写入 ${result.outPath}（任务书 · ${result.taskId}，${countTextLines(result.markdown)} 行）。`,
      );
    }
    return 0;
  } catch (error) {
    if (error instanceof BriefInputError) return reportBriefInputError(error);
    // 兜底：未预期异常也不打印堆栈。
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) {
      return emitJsonError(
        'internal',
        message,
        2,
        '请把这段输出反馈给维护者；本次未修改已有文件。',
      );
    }
    console.error(`brief：内部错误：${message}`);
    console.error('修法：请把这段输出反馈给维护者；本次未修改已有文件。');
    return 2;
  }
}

function reportDispatchInputError(error: DispatchInputError): number {
  if (JSON_MODE) return emitJsonError('input', error.message, 2, error.hint, error.path);
  console.error(`dispatch：${error.message}`);
  if (error.path !== undefined) console.error(`路径：${error.path}`);
  console.error(`修法：${error.hint}`);
  return 2;
}

function runDispatch(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      task: { type: 'string' },
      'role-card': { type: 'string' },
      executor: { type: 'string' },
      out: { type: 'string' },
      force: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  const taskPath = values.task;
  if (taskPath === undefined) fail('缺少 --task（任务包 JSON 路径）。', DISPATCH_USAGE);
  if (taskPath === '') fail('--task 需要一个非空路径。', DISPATCH_USAGE);

  const roleCardPath = values['role-card'];
  if (roleCardPath === '') fail('--role-card 需要一个非空路径。', DISPATCH_USAGE);
  const executor = values.executor;
  if (executor === '') fail('--executor 需要一个非空名字。', DISPATCH_USAGE);
  const outPath = values.out;
  if (outPath === '') fail('--out 需要一个非空文件路径。', DISPATCH_USAGE);
  if (values.force === true && outPath === undefined) {
    fail('--force 只能配合 --out 使用：没有 --out 时不会写文件。', DISPATCH_USAGE);
  }

  try {
    const result = buildDispatchPrompt({
      taskPath,
      ...(roleCardPath !== undefined ? { roleCardPath } : {}),
      ...(executor !== undefined ? { executor } : {}),
      ...(outPath !== undefined ? { outPath } : {}),
      force: values.force === true,
      cwd: process.cwd(),
    });

    for (const warning of result.warnings) console.error(warning);
    if (result.outPath === undefined) {
      process.stdout.write(result.prompt);
    } else {
      console.log(
        `已写入 ${result.outPath}（派单 prompt · ${result.taskId} · ${result.executor}，${countTextLines(result.prompt)} 行）。`,
      );
    }
    return 0;
  } catch (error) {
    if (error instanceof DispatchInputError) return reportDispatchInputError(error);
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) {
      return emitJsonError(
        'internal',
        message,
        2,
        '请把这段输出反馈给维护者；本次未修改已有文件。',
      );
    }
    console.error(`dispatch：内部错误：${message}`);
    console.error('修法：请把这段输出反馈给维护者；本次未修改已有文件。');
    return 2;
  }
}

function reportRunInputError(error: RunInputError): number {
  if (JSON_MODE) return emitJsonError('input', error.message, 2, error.hint, error.path);
  console.error(`run：${error.message}`);
  if (error.path !== undefined) console.error(`路径：${error.path}`);
  console.error(`修法：${error.hint}`);
  return 2;
}

function runRun(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      task: { type: 'string' },
      profile: { type: 'string' },
      models: { type: 'string' },
      dir: { type: 'string' },
      'role-card': { type: 'string' },
      'dry-run': { type: 'boolean' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  const taskPath = values.task;
  if (taskPath === undefined) fail('缺少 --task（任务包 JSON 路径）。', RUN_USAGE);
  if (taskPath === '') fail('--task 需要一个非空路径。', RUN_USAGE);
  const profile = values.profile;
  if (profile === '') fail('--profile 需要一个非空名字。', RUN_USAGE);
  for (const [flag, value] of [
    ['--models', values.models],
    ['--dir', values.dir],
    ['--role-card', values['role-card']],
  ] as const) {
    if (value === '') fail(`${flag} 需要一个非空路径。`, RUN_USAGE);
  }

  let result;
  try {
    result = runTask({
      taskPath,
      ...(profile !== undefined ? { profile } : {}),
      ...(values.models !== undefined ? { modelsPath: values.models } : {}),
      dir: values.dir ?? '.',
      ...(values['role-card'] !== undefined ? { roleCardPath: values['role-card'] } : {}),
      dryRun: values['dry-run'] === true,
      cwd: process.cwd(),
    });
  } catch (error) {
    if (error instanceof RunInputError) return reportRunInputError(error);
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) {
      return emitJsonError('internal', message, 2, '请把这段输出反馈给维护者；本次未启动执行器。');
    }
    console.error(`run：内部错误：${message}`);
    console.error('修法：请把这段输出反馈给维护者；本次未启动执行器。');
    return 2;
  }

  if (values.json === true) {
    process.stdout.write(`${serializeRunResult(result)}\n`);
  } else {
    process.stdout.write(renderRunReport(result, values.dir ?? '.', values['dry-run'] === true));
  }
  return result.ok ? 0 : 1;
}

function reportRunsInputError(error: AgentRunsInputError | RunLogInputError): number {
  if (JSON_MODE) return emitJsonError('input', error.message, 2, error.hint, error.path);
  console.error(`runs：${error.message}`);
  if (error.path !== undefined) console.error(`路径：${error.path}`);
  console.error(`修法：${error.hint}`);
  return 2;
}

function runRuns(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      dir: { type: 'string' },
      task: { type: 'string' },
      role: { type: 'string' },
      limit: { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });
  if (values.dir === '') fail('--dir 需要一个非空目录路径。', RUNS_USAGE);
  if (values.task === '') fail('--task 需要一个非空任务 ID。', RUNS_USAGE);
  if (values.role === '') fail('--role 需要一个非空角色。', RUNS_USAGE);
  if (values.limit === '') fail('--limit 需要一个正整数。', RUNS_USAGE);
  const limit =
    values.limit === undefined ? DEFAULT_AGENT_RUNS_LIMIT : parseCount(values.limit, '--limit', RUNS_USAGE);

  let result: ReturnType<typeof readAgentRunRecords>;
  try {
    const projectDir = resolveLogProjectDir(process.cwd(), values.dir);
    result = readAgentRunRecords(projectDir);
  } catch (error) {
    if (error instanceof AgentRunsInputError || error instanceof RunLogInputError) {
      return reportRunsInputError(error);
    }
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) {
      return emitJsonError('internal', message, 2, '请把这段输出反馈给维护者；本次未写台账。');
    }
    console.error(`runs：内部错误：${message}`);
    console.error('修法：请把这段输出反馈给维护者；本次未写台账。');
    return 2;
  }

  if (!result.exists) {
    console.error(`未找到派单台账：${result.path}（先跑 flow run 生成台账，或检查 --dir）。`);
  } else if (result.invalid > 0) {
    console.error(`警告：派单台账有 ${result.invalid} 行无法解析，已跳过。`);
  }

  const filtered = filterAgentRunRecords(result.records, {
    ...(values.task !== undefined ? { taskId: values.task } : {}),
    ...(values.role !== undefined ? { role: values.role } : {}),
  });
  const ordered = orderAgentRunRecordsNewestFirst(filtered);
  const records = takeAgentRunRecords(ordered, limit);

  if (values.json === true) {
    process.stdout.write(
      `${JSON.stringify(
        withSchema({
          ok: true,
          path: result.path,
          total: filtered.length,
          invalid: result.invalid,
          records,
        }),
      )}\n`,
    );
    return 0;
  }

  if (records.length === 0) {
    console.log('派单台账为空或没有匹配记录');
  } else {
    for (const record of records) console.log(renderAgentRunLine(record));
    if (records.length < filtered.length) {
      console.log(`另有 ${filtered.length - records.length} 条；加大 --limit 查看。`);
    }
  }
  return 0;
}

const CONFIG_HINT =
  '按 .flow.json 契约补齐 project、kit.path、kit.version（非空字符串），或运行 flow scaffold 重新生成；doctor 不回落默认值。';

function reportConfigError(error: ConfigError): number {
  if (JSON_MODE) return emitJsonError('config', error.message, 2, CONFIG_HINT, error.path);
  console.error(`doctor：配置不可用：${error.message}`);
  console.error(`路径：${error.path}`);
  console.error(`修法：${CONFIG_HINT}`);
  return 2;
}

function reportDoctorInputError(error: DoctorInputError): number {
  if (JSON_MODE) return emitJsonError('input', error.message, 2, error.hint, error.path);
  console.error(`doctor：${error.message}`);
  if (error.path !== undefined) console.error(`路径：${error.path}`);
  console.error(`修法：${error.hint}`);
  return 2;
}

function runDoctor(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      dir: { type: 'string' },
      'check-index': { type: 'string' },
      fix: { type: 'boolean' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  if (values.dir === '') fail('--dir 需要一个非空目录路径。', DOCTOR_USAGE);

  let checkIndex: { dir: string; file: string } | undefined;
  const rawCheckIndex = values['check-index'];
  if (rawCheckIndex !== undefined) {
    if (rawCheckIndex === '') {
      fail('--check-index 需要 <目录>:<文件> 组合。', DOCTOR_USAGE);
    }
    // 按最后一处冒号切分，兼容目录/文件名里本身带冒号的场景。
    const separator = rawCheckIndex.lastIndexOf(':');
    if (separator <= 0 || separator === rawCheckIndex.length - 1) {
      fail('--check-index 需要 <目录>:<文件> 组合，且两侧都不能为空。', DOCTOR_USAGE);
    }
    checkIndex = {
      dir: rawCheckIndex.slice(0, separator),
      file: rawCheckIndex.slice(separator + 1),
    };
  }

  let report: DoctorReport;
  try {
    report = doctor({
      dir: values.dir ?? process.cwd(),
      fix: values.fix === true,
      checkIndex,
    });
  } catch (error) {
    if (error instanceof ConfigError) return reportConfigError(error);
    if (error instanceof DoctorInputError) return reportDoctorInputError(error);
    // 兜底：未预期异常也不打印堆栈，避免把内部细节甩给用户。
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) {
      return emitJsonError(
        'internal',
        message,
        2,
        '请把这段输出反馈给维护者；doctor 不修改文件（--fix 只创建目录）。',
      );
    }
    console.error(`doctor：内部错误：${message}`);
    console.error('修法：请把这段输出反馈给维护者；doctor 不修改文件（--fix 只创建目录）。');
    return 2;
  }

  if (values.json === true) {
    process.stdout.write(`${JSON.stringify(withSchema(report))}\n`);
  } else {
    for (const line of renderDoctor(report)) console.log(line);
  }
  return report.ok ? 0 : 1;
}

function reportScoreInputError(error: ScoreInputError): number {
  if (JSON_MODE) return emitJsonError('input', error.message, 2, error.hint, error.path);
  console.error(`score：${error.message}`);
  if (error.path !== undefined) console.error(`路径：${error.path}`);
  console.error(`修法：${error.hint}`);
  return 2;
}

const EVIDENCE_INPUT_HINT =
  '按证据 JSON 契约修正：items 非空且键首字母 A—P；每项三选一——score（0—4 整数，可选非空 evidence 指针）、na:true + 非空 reason、unverified:true + 非空 reason（next 可选，na/unverified 不接受 evidence）；每个维度至少一个条目或 dimensions.<X>.na=true + 非空 reason；gates[].hit 为布尔；standard.version 必须与标准文件版本一致（不一致请用匹配版本的标准/证据重跑）。';

function reportEvidenceError(error: EvidenceError): number {
  if (JSON_MODE) return emitJsonError('evidence', error.message, 1, EVIDENCE_INPUT_HINT, error.path);
  console.error(`score：证据非法：${error.message}`);
  if (error.path !== undefined) console.error(`条目：${error.path}`);
  console.error(`修法：${EVIDENCE_INPUT_HINT}`);
  return 1;
}

function runScore(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      evidence: { type: 'string' },
      standard: { type: 'string' },
      checklist: { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  const evidencePath = values.evidence;
  if (evidencePath === undefined) fail('缺少 --evidence（证据 JSON 路径）。', SCORE_USAGE);
  if (evidencePath === '') fail('--evidence 需要一个非空路径。', SCORE_USAGE);

  const standardPath = values.standard;
  if (standardPath === '') fail('--standard 需要一个非空文件路径。', SCORE_USAGE);

  const checklistPath = values.checklist;
  if (checklistPath === '') fail('--checklist 需要一个非空文件路径。', SCORE_USAGE);

  let result: ScoreResult;
  try {
    result = score({
      evidencePath,
      ...(standardPath !== undefined ? { standardPath } : {}),
      ...(checklistPath !== undefined ? { checklistPath } : {}),
      cwd: process.cwd(),
    });
  } catch (error) {
    if (error instanceof EvidenceError) return reportEvidenceError(error);
    if (error instanceof ScoreInputError) return reportScoreInputError(error);
    // 兜底：未预期异常也不打印堆栈。
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) {
      return emitJsonError(
        'internal',
        message,
        2,
        '请把这段输出反馈给维护者；score 不修改任何文件。',
      );
    }
    console.error(`score：内部错误：${message}`);
    console.error('修法：请把这段输出反馈给维护者；score 不修改任何文件。');
    return 2;
  }

  if (values.json === true) {
    process.stdout.write(`${JSON.stringify(withSchema(result.report))}\n`);
  } else {
    for (const line of renderScore(result.report, result.dimensionNames)) console.log(line);
  }
  return 0;
}

function reportLessonContentError(error: LessonContentError): number {
  if (JSON_MODE) {
    const code = error instanceof LessonConflictError ? 'conflict' : 'input';
    return emitJsonError(code, error.message, 1, error.hint, error.path);
  }
  console.error(`lesson：${error.message}`);
  if (error.path !== undefined) console.error(`路径：${error.path}`);
  console.error(`修法：${error.hint}`);
  return 1;
}

function reportLessonInputError(error: LessonInputError): number {
  if (JSON_MODE) return emitJsonError('input', error.message, 2, error.hint, error.path);
  console.error(`lesson：${error.message}`);
  if (error.path !== undefined) console.error(`路径：${error.path}`);
  console.error(`修法：${error.hint}`);
  return 2;
}

function reportLessonInternalError(error: unknown): number {
  // 兜底：未预期异常也不打印堆栈，避免把内部细节甩给用户。
  const message = error instanceof Error ? error.message : String(error);
  if (JSON_MODE) {
    return emitJsonError(
      'internal',
      message,
      2,
      '请把这段输出反馈给维护者；本次 add 未写入半条，promote 未覆盖已有文件。',
    );
  }
  console.error(`lesson：内部错误：${message}`);
  console.error('修法：请把这段输出反馈给维护者；本次 add 未写入半条，promote 未覆盖已有文件。');
  return 2;
}

function runLessonAdd(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      from: { type: 'string' },
      to: { type: 'string' },
      'allow-unsafe': { type: 'boolean' },
      ledger: { type: 'string' },
      dir: { type: 'string' },
      'break-lock': { type: 'boolean' },
      'no-wait': { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  const fromPath = values.from;
  if (fromPath === undefined) fail('缺少 --from（交付记录 Markdown 路径）。', LESSON_ADD_USAGE);
  if (fromPath === '') fail('--from 需要一个非空路径。', LESSON_ADD_USAGE);
  if (values.to === '') fail('--to 需要 operator 或 project。', LESSON_ADD_USAGE);
  if (values.to !== undefined && values.to !== 'operator' && values.to !== 'project') {
    fail(`--to 非法：${values.to}（只接受 operator / project）。`, LESSON_ADD_USAGE);
  }
  if (values.ledger === '') fail('--ledger 需要一个非空路径。', LESSON_ADD_USAGE);
  if (values.dir === '') fail('--dir 需要一个非空目录路径。', LESSON_ADD_USAGE);

  try {
    const result = addLesson({
      fromPath,
      ...(values.to !== undefined ? { to: values.to } : {}),
      ...(values['allow-unsafe'] === true ? { allowUnsafe: true } : {}),
      ...(values.ledger !== undefined ? { ledgerPath: values.ledger } : {}),
      ...(values.dir !== undefined ? { dir: values.dir } : {}),
      ...(values['break-lock'] === true ? { breakLock: true } : {}),
      ...(values['no-wait'] === true ? { noWait: true } : {}),
      cwd: process.cwd(),
    });

    if (result.kind === 'none') {
      console.log('无新增，不收录');
      return 0;
    }
    for (const warning of result.warnings ?? []) console.error(warning);
    console.log(`已收录 ${result.id}：${result.conclusion}`);
    return 0;
  } catch (error) {
    if (error instanceof LessonContentError) return reportLessonContentError(error);
    if (error instanceof LessonInputError) return reportLessonInputError(error);
    return reportLessonInternalError(error);
  }
}

function runLessonList(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      ledger: { type: 'string' },
      dir: { type: 'string' },
      source: { type: 'string' },
      limit: { type: 'string' },
      all: { type: 'boolean' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  if (values.ledger === '') fail('--ledger 需要一个非空路径。', LESSON_LIST_USAGE);
  if (values.dir === '') fail('--dir 需要一个非空目录路径。', LESSON_LIST_USAGE);
  if (values.source === '') fail('--source 需要 operator、project 或 all。', LESSON_LIST_USAGE);
  if (
    values.source !== undefined &&
    values.source !== 'operator' &&
    values.source !== 'project' &&
    values.source !== 'all'
  ) {
    fail(`--source 非法：${values.source}（只接受 operator / project / all）。`, LESSON_LIST_USAGE);
  }
  if (values.limit === '') fail('--limit 需要一个正整数。', LESSON_LIST_USAGE);
  const limit = values.limit === undefined ? undefined : parseCount(values.limit, '--limit', LESSON_LIST_USAGE);

  let result: ReturnType<typeof listLessons>;
  try {
    result = listLessons({
      ...(values.ledger !== undefined ? { ledgerPath: values.ledger } : {}),
      ...(values.dir !== undefined ? { dir: values.dir } : {}),
      ...(values.source !== undefined
        ? { source: values.source as 'operator' | 'project' | 'all' }
        : {}),
      ...(limit !== undefined ? { limit } : {}),
      ...(values.all === true ? { all: true } : {}),
      cwd: process.cwd(),
    });
  } catch (error) {
    if (error instanceof LessonContentError) return reportLessonContentError(error);
    if (error instanceof LessonInputError) return reportLessonInputError(error);
    return reportLessonInternalError(error);
  }

  // --json 优先：台账不存在时也必须输出合法 JSON（[]），不混人类文案。
  if (values.json === true) {
    process.stdout.write(`${result.json}\n`);
    return 0;
  }
  if (result.entries.length === 0 && result.total === 0) {
    const source = values.source ?? 'all';
    if (source === 'operator') {
      console.log(
        result.operator.exists
          ? '操作者经验库为空'
          : `操作者经验库为空（${result.operator.path} 不存在）`,
      );
      return 0;
    }
    if (source === 'project') {
      console.log(
        result.project.exists
          ? '台账为空'
          : `台账为空（${result.project.path} 不存在）`,
      );
      return 0;
    }
    if (!result.operator.exists && !result.project.exists) {
      console.log(
        `台账为空（操作者库 ${result.operator.path} 不存在；项目台账 ${result.project.path} 不存在）`,
      );
    } else {
      console.log('台账为空');
    }
    return 0;
  }
  for (const line of result.lines) console.log(line);
  if (result.truncated) console.log(`另有 ${result.total - result.entries.length} 条；用 --all 查看。`);
  return 0;
}

function runLessonPromote(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      id: { type: 'string' },
      ledger: { type: 'string' },
      dir: { type: 'string' },
      out: { type: 'string' },
      force: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  const id = values.id;
  if (id === undefined) fail('缺少 --id（经验条目 ID，如 OP-001 / L-001）。', LESSON_PROMOTE_USAGE);
  if (id === '') fail('--id 需要一个非空 ID，如 OP-001 / L-001。', LESSON_PROMOTE_USAGE);
  if (values.ledger === '') fail('--ledger 需要一个非空路径。', LESSON_PROMOTE_USAGE);
  if (values.dir === '') fail('--dir 需要一个非空目录路径。', LESSON_PROMOTE_USAGE);
  if (values.out === '') fail('--out 需要一个非空文件路径。', LESSON_PROMOTE_USAGE);
  if (values.force === true && values.out === undefined) {
    fail('--force 只能配合 --out 使用：没有 --out 时提案写 stdout。', LESSON_PROMOTE_USAGE);
  }

  let result: ReturnType<typeof promoteLesson>;
  try {
    result = promoteLesson({
      id,
      ...(values.ledger !== undefined ? { ledgerPath: values.ledger } : {}),
      ...(values.dir !== undefined ? { dir: values.dir } : {}),
      ...(values.out !== undefined ? { outPath: values.out } : {}),
      force: values.force === true,
      cwd: process.cwd(),
    });
  } catch (error) {
    if (error instanceof LessonContentError) return reportLessonContentError(error);
    if (error instanceof LessonInputError) return reportLessonInputError(error);
    return reportLessonInternalError(error);
  }

  if (result.outPath === undefined) {
    process.stdout.write(result.markdown);
  } else {
    console.log(`已写入 ${result.outPath}（提案 · ${result.id}，未修改台账与启动包）。`);
  }
  return 0;
}

/** `--limit`：缺省 3；只接受十进制正整数（0、负数、小数、非数字都退出 2）。 */
function parseSuggestLimit(raw: string | undefined): number {
  if (raw === undefined) return 3;
  if (!/^\d+$/.test(raw)) {
    fail('--limit 必须是正整数（默认 3）；小数或非数字不接受。', LESSON_SUGGEST_USAGE);
  }
  const limit = Number(raw);
  if (!Number.isSafeInteger(limit) || limit <= 0) {
    fail('--limit 必须是正整数（默认 3）；0 与负数不接受。', LESSON_SUGGEST_USAGE);
  }
  return limit;
}

function runLessonSuggest(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      role: { type: 'string' },
      path: { type: 'string' },
      tag: { type: 'string' },
      limit: { type: 'string' },
      'include-kit': { type: 'boolean' },
      dir: { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  if (values.role === '') fail('--role 需要一个非空角色，如 builder。', LESSON_SUGGEST_USAGE);
  if (values.path === '') fail('--path 需要一个非空路径。', LESSON_SUGGEST_USAGE);
  if (values.tag === '') fail('--tag 需要一个非空文本。', LESSON_SUGGEST_USAGE);
  if (values.dir === '') fail('--dir 需要一个非空目录路径。', LESSON_SUGGEST_USAGE);
  if (values.role === undefined && values.path === undefined && values.tag === undefined) {
    fail('缺少检索条件：--role、--path、--tag 至少给一个。', LESSON_SUGGEST_USAGE);
  }

  const limit = parseSuggestLimit(values.limit);
  const query = {
    ...(values.role !== undefined ? { role: values.role } : {}),
    ...(values.path !== undefined ? { path: values.path } : {}),
    ...(values.tag !== undefined ? { tag: values.tag } : {}),
  };
  const words = suggestQueryWords(query);
  if (words.role.length + words.path.length + words.tag.length === 0) {
    fail(
      '检索条件为空：--role/--path/--tag 至少给出一个非空检索词。',
      LESSON_SUGGEST_USAGE,
    );
  }

  const includeKit = values['include-kit'] === true;
  let result: ReturnType<typeof suggestLessons>;
  try {
    result = suggestLessons({
      query,
      limit,
      ...(includeKit ? { includeKit: true } : {}),
      ...(values.dir !== undefined ? { dir: values.dir } : {}),
      cwd: process.cwd(),
    });
  } catch (error) {
    if (error instanceof LessonContentError) return reportLessonContentError(error);
    if (error instanceof LessonInputError) return reportLessonInputError(error);
    return reportLessonInternalError(error);
  }

  // 通用库不可用/未解析到条目等非致命状态只走 stderr，不污染 JSON stdout。
  for (const warning of result.warnings) console.error(warning);

  // --json 优先：台账缺失/无命中都必须只输出合法 JSON，不混人类文案。
  if (values.json === true) {
    process.stdout.write(`${result.json}\n`);
    return 0;
  }
  // 默认模式合并操作者 + 项目两源；--include-kit 时再加通用库。
  if (result.lines.length === 0) {
    if (!result.exists && result.operator.state === 'missing') {
      console.log(
        `台账为空（操作者库 ${result.operator.path} 不存在；项目台账 ${result.ledgerPath} 不存在）`,
      );
    } else {
      console.log('无命中');
    }
    return 0;
  }
  for (const line of result.lines) console.log(line);
  return 0;
}

function runLesson(argv: string[]): number {
  const [subcommand, ...rest] = argv;
  switch (subcommand) {
    case 'add':
      return runLessonAdd(rest);
    case 'list':
      return runLessonList(rest);
    case 'promote':
      return runLessonPromote(rest);
    case 'suggest':
      return runLessonSuggest(rest);
    case undefined:
      fail('缺少 lesson 子命令（add / list / promote / suggest）。', LESSON_USAGE);
      break;
    default:
      fail(`未知 lesson 子命令：${subcommand}`, LESSON_USAGE);
      break;
  }
  return 2;
}

function reportHandoffInputError(error: HandoffInputError): number {
  if (JSON_MODE) return emitJsonError('input', error.message, 2, error.hint, error.path);
  console.error(`handoff：${error.message}`);
  if (error.path !== undefined) console.error(`路径：${error.path}`);
  console.error(`修法：${error.hint}`);
  return 2;
}

function runHandoff(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      dir: { type: 'string' },
      out: { type: 'string' },
      force: { type: 'boolean' },
      'gate-report': { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  if (values.dir === '') fail('--dir 需要一个非空目录路径。', HANDOFF_USAGE);
  if (values.out === '') fail('--out 需要一个非空文件路径。', HANDOFF_USAGE);
  if (values['gate-report'] === '') {
    fail('--gate-report 需要一个非空文件路径。', HANDOFF_USAGE);
  }
  if (values.force === true && values.out === undefined) {
    fail('--force 只能配合 --out 使用：没有 --out 时交接内容写 stdout。', HANDOFF_USAGE);
  }

  let result: ReturnType<typeof generateHandoff>;
  try {
    result = generateHandoff({
      ...(values.dir !== undefined ? { dir: values.dir } : {}),
      ...(values.out !== undefined ? { outPath: values.out } : {}),
      ...(values['gate-report'] !== undefined ? { gateReportPath: values['gate-report'] } : {}),
      force: values.force === true,
      cwd: process.cwd(),
    });
  } catch (error) {
    if (error instanceof HandoffInputError) return reportHandoffInputError(error);
    // 兜底：未预期异常也不打印堆栈。
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) {
      return emitJsonError(
        'internal',
        message,
        2,
        '请把这段输出反馈给维护者；handoff 只读 git 与项目文件，只在 --out 时写文件。',
      );
    }
    console.error(`handoff：内部错误：${message}`);
    console.error('修法：请把这段输出反馈给维护者；handoff 只读 git 与项目文件，只在 --out 时写文件。');
    return 2;
  }

  if (values.json === true) {
    process.stdout.write(`${JSON.stringify(withSchema(result.facts))}\n`);
  } else if (result.outPath !== undefined) {
    console.log(
      `已写入 ${result.outPath}（交接事实：未验证 ${result.facts.unverified.length} 项；判断与下一步留空）。`,
    );
  } else {
    process.stdout.write(result.markdown);
  }
  return 0;
}

function reportReviewInputError(error: ReviewInputError): number {
  if (JSON_MODE) return emitJsonError('input', error.message, 2, error.hint, error.path);
  console.error(`review：${error.message}`);
  if (error.path !== undefined) console.error(`路径：${error.path}`);
  console.error(`修法：${error.hint}`);
  return 2;
}

function runReview(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      tasks: { type: 'string' },
      dir: { type: 'string' },
      out: { type: 'string' },
      force: { type: 'boolean' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  const tasksRaw = values.tasks;
  if (tasksRaw === undefined) {
    fail('缺少 --tasks（逗号分隔的任务 ID，如 REVIEW-01,TASK-02）。', REVIEW_USAGE);
  }
  if (tasksRaw === '') fail('--tasks 需要至少一个任务 ID。', REVIEW_USAGE);
  if (values.dir === '') fail('--dir 需要一个非空目录路径。', REVIEW_USAGE);
  if (values.out === '') fail('--out 需要一个非空文件路径。', REVIEW_USAGE);
  if (values.force === true && values.out === undefined) {
    fail('--force 只能配合 --out 使用：没有 --out 时复核包写 stdout。', REVIEW_USAGE);
  }

  const parsedTasks = parseTaskIds(tasksRaw);
  if (parsedTasks.invalid !== undefined) {
    fail(
      `任务 ID 非法：${parsedTasks.invalid}（只允许字母、数字、下划线、短横线）。`,
      REVIEW_USAGE,
    );
  }

  let result: ReturnType<typeof generateReview>;
  try {
    result = generateReview({
      taskIds: parsedTasks.ids,
      ...(values.dir !== undefined ? { dir: values.dir } : {}),
      ...(values.out !== undefined ? { outPath: values.out } : {}),
      force: values.force === true,
      cwd: process.cwd(),
    });
  } catch (error) {
    if (error instanceof ReviewInputError) return reportReviewInputError(error);
    // 兜底：未预期异常也不打印堆栈。
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) {
      return emitJsonError(
        'internal',
        message,
        2,
        '请把这段输出反馈给维护者；review 只读任务包/回执/闸门报告，只在 --out 时写文件。',
      );
    }
    console.error(`review：内部错误：${message}`);
    console.error('修法：请把这段输出反馈给维护者；review 只读任务包/回执/闸门报告，只在 --out 时写文件。');
    return 2;
  }

  if (values.json === true) {
    const data = {
      ok: true,
      asOf: result.pack.asOf,
      tasks: result.pack.tasks,
      gate: result.pack.gate,
    };
    process.stdout.write(`${JSON.stringify(withSchema(data))}\n`);
  } else if (result.outPath !== undefined) {
    console.log(
      `已写入 ${result.outPath}（变更批次复核包：${result.pack.tasks.length} 个任务；建议下一步留白）。`,
    );
  } else {
    process.stdout.write(result.markdown);
  }
  return 0;
}

function reportGuardInputError(error: GuardInputError): number {
  if (JSON_MODE) return emitJsonError('input', error.message, 2, error.hint, error.path);
  console.error(`guard：${error.message}`);
  if (error.path !== undefined) console.error(`路径：${error.path}`);
  console.error(`修法：${error.hint}`);
  return 2;
}

function reportGuardConflictError(error: GuardConflictError): number {
  if (JSON_MODE) return emitJsonError('conflict', error.message, 1, error.hint, error.path);
  console.error(`guard：${error.message}`);
  if (error.path !== undefined) console.error(`路径：${error.path}`);
  console.error(`修法：${error.hint}`);
  return 1;
}

function runGuardInstall(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      force: { type: 'boolean' },
      dir: { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });
  if (values.dir === '') fail('--dir 需要一个非空目录路径。', GUARD_INSTALL_USAGE);

  let result: ReturnType<typeof installGuard>;
  try {
    result = installGuard({
      cwd: process.cwd(),
      ...(values.dir !== undefined ? { dir: values.dir } : {}),
      force: values.force === true,
    });
  } catch (error) {
    if (error instanceof GuardConflictError) return reportGuardConflictError(error);
    if (error instanceof GuardInputError) return reportGuardInputError(error);
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) {
      return emitJsonError(
        'internal',
        message,
        2,
        '请把这段输出反馈给维护者；guard install 只写 hooks 目录与备份文件。',
      );
    }
    console.error(`guard：内部错误：${message}`);
    return 2;
  }

  if (values.json === true) {
    process.stdout.write(`${JSON.stringify(withSchema(result))}\n`);
  } else if (result.action === 'unchanged') {
    console.log(`pre-push：已是最新（幂等），${result.hookPath}`);
  } else if (result.action === 'overwritten') {
    console.log(
      `pre-push：已覆盖 ${result.hookPath}（旧 hook 备份：${result.backupPath ?? '无'}）`,
    );
  } else {
    console.log(`pre-push：已安装 ${result.hookPath}（0755）`);
  }
  return 0;
}

function runGuardStatus(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      dir: { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });
  if (values.dir === '') fail('--dir 需要一个非空目录路径。', GUARD_STATUS_USAGE);

  let result: ReturnType<typeof guardStatus>;
  try {
    result = guardStatus({
      cwd: process.cwd(),
      ...(values.dir !== undefined ? { dir: values.dir } : {}),
    });
  } catch (error) {
    if (error instanceof GuardInputError) return reportGuardInputError(error);
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) {
      return emitJsonError('internal', message, 2, '请把这段输出反馈给维护者。');
    }
    console.error(`guard：内部错误：${message}`);
    return 2;
  }

  if (values.json === true) {
    process.stdout.write(`${JSON.stringify(withSchema(result))}\n`);
    return 0;
  }
  if (result.status === 'not-git') {
    console.log('pre-push：not-git（不是 git 仓库，无法检查/安装）');
  } else if (result.status === 'missing') {
    console.log('pre-push：missing（未安装；运行 flow guard install）');
  } else if (result.status === 'outdated') {
    console.log(
      `pre-push：outdated（与内置 hook 不同；flow guard install --force 会先备份再覆盖）：${result.hookPath ?? ''}`,
    );
  } else {
    console.log(`pre-push：installed（${result.executable ? '0755' : '不可执行'}）：${result.hookPath ?? ''}`);
  }
  return 0;
}

function runGuard(argv: string[]): number {
  const [subcommand, ...rest] = argv;
  if (subcommand === 'install') return runGuardInstall(rest);
  if (subcommand === 'status') return runGuardStatus(rest);
  if (subcommand === undefined) fail('缺少 guard 子命令（install / status）。', GUARD_USAGE);
  fail(`未知 guard 子命令：${subcommand}（可用 install / status）`, GUARD_USAGE);
}

function reportPushInputError(error: PushInputError): number {
  if (JSON_MODE) return emitJsonError('input', error.message, error.exitCode, error.hint, error.path);
  console.error(`push：${error.message}`);
  if (error.path !== undefined) console.error(`路径：${error.path}`);
  console.error(`修法：${error.hint}`);
  return error.exitCode;
}

function runPush(argv: string[]): number {
  // `--` 之后是 git push 参数：先切出来，避免被本命令的选项解析器吞掉。
  const separator = argv.indexOf('--');
  const optionArgs = separator === -1 ? argv : argv.slice(0, separator);
  const passThrough = separator === -1 ? [] : argv.slice(separator + 1);

  const { values } = parseArgs({
    args: optionArgs,
    options: {
      review: { type: 'string' },
      now: { type: 'boolean' },
      reason: { type: 'string' },
      'dry-run': { type: 'boolean' },
      dir: { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  if (values.review === '') fail('--review 需要一个非空文件路径。', PUSH_USAGE);
  if (values.dir === '') fail('--dir 需要一个非空目录路径。', PUSH_USAGE);

  let result: ReturnType<typeof push>;
  try {
    result = push({
      cwd: process.cwd(),
      ...(values.dir !== undefined ? { dir: values.dir } : {}),
      ...(values.review !== undefined ? { reviewPath: values.review } : {}),
      now: values.now === true,
      ...(values.reason !== undefined ? { reason: values.reason } : {}),
      dryRun: values['dry-run'] === true,
      passThrough,
      captureGitOutput: values.json === true,
    });
  } catch (error) {
    if (error instanceof PushInputError) return reportPushInputError(error);
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) {
      return emitJsonError(
        'internal',
        message,
        2,
        '请把这段输出反馈给维护者；本次未推送或已清理令牌。',
      );
    }
    console.error(`push：内部错误：${message}`);
    console.error('修法：请把这段输出反馈给维护者；本次未推送或已清理令牌。');
    return 2;
  }

  if (values.json === true) {
    const { ok, dryRun, mode, head, gitDir, tokenPath, token, argv: recorded, command, cwd, runId, durationMs, gitExitCode, runLog, reviewAsOf, reason, stdoutTail, stderrTail } = result;
    process.stdout.write(
      `${JSON.stringify(
        withSchema({
          ok,
          dryRun,
          mode,
          head,
          gitDir,
          tokenPath,
          token,
          argv: recorded,
          command,
          cwd,
          runId,
          durationMs,
          gitExitCode,
          runLog,
          ...(reviewAsOf === undefined ? {} : { reviewAsOf }),
          ...(reason === undefined ? {} : { reason }),
          ...(stdoutTail === undefined ? {} : { stdoutTail }),
          ...(stderrTail === undefined ? {} : { stderrTail }),
        }),
      )}\n`,
    );
  } else if (result.dryRun) {
    for (const line of renderPushDryRun(result)) console.log(line);
  } else if (result.ok) {
    console.log(renderPushResult(result));
  } else {
    console.error(renderPushResult(result));
  }

  if (result.runLog.warning !== undefined) {
    console.error(`push：警告：运行台账未写入（${result.runLog.warning}）；推送结果不受影响。`);
  }
  return result.dryRun ? 0 : (result.gitExitCode ?? 1);
}

function reportGateInputError(error: GateInputError): number {
  if (JSON_MODE) return emitJsonError('config', error.message, 2, error.hint, error.path);
  console.error(`gate：${error.message}`);
  if (error.path !== undefined) console.error(`路径：${error.path}`);
  console.error(`修法：${error.hint}`);
  return 2;
}

function runGateCommand(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      config: { type: 'string' },
      dir: { type: 'string' },
      report: { type: 'string' },
      'dry-run': { type: 'boolean' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  if (values.config === '') fail('--config 需要一个非空文件路径。', GATE_USAGE);
  if (values.dir === '') fail('--dir 需要一个非空目录路径。', GATE_USAGE);
  if (values.report === '') fail('--report 需要一个非空文件路径。', GATE_USAGE);

  const options = {
    ...(values.config !== undefined ? { configPath: values.config } : {}),
    ...(values.dir !== undefined ? { dir: values.dir } : {}),
    ...(values.report !== undefined ? { reportPath: values.report } : {}),
    cwd: process.cwd(),
  };

  try {
    if (values['dry-run'] === true) {
      const plan = runGateDryRun(options);
      if (values.json === true) {
        process.stdout.write(`${JSON.stringify(withSchema(plan))}\n`);
      } else {
        for (const line of renderGateDryRunHuman(plan)) console.log(line);
      }
      return 0;
    }

    const result = runGate(options);
    if (values.json === true) {
      process.stdout.write(`${JSON.stringify(withSchema(result.report))}\n`);
    } else {
      for (const line of renderGateHuman(result.report)) console.log(line);
    }
    return result.report.ok ? 0 : 1;
  } catch (error) {
    if (error instanceof GateInputError) return reportGateInputError(error);
    // 兜底：未预期异常也不打印堆栈。
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) {
      return emitJsonError(
        'internal',
        message,
        2,
        '请把这段输出反馈给维护者；gate 不自动修、不重试。',
      );
    }
    console.error(`gate：内部错误：${message}`);
    console.error('修法：请把这段输出反馈给维护者；gate 不自动修、不重试。');
    return 2;
  }
}

function reportEvidenceInputError(error: EvidenceInputError): number {
  if (JSON_MODE) return emitJsonError('input', error.message, 2, error.hint, error.path);
  console.error(`evidence：${error.message}`);
  if (error.path !== undefined) console.error(`路径：${error.path}`);
  console.error(`修法：${error.hint}`);
  return 2;
}

function reportEvidenceConflictError(error: EvidenceConflictError): number {
  if (JSON_MODE) return emitJsonError('conflict', error.message, 1, error.hint, error.path);
  console.error(`evidence：${error.message}`);
  if (error.path !== undefined) console.error(`路径：${error.path}`);
  console.error(`修法：${error.hint}`);
  return 1;
}

function reportEvidenceInternalError(error: unknown): number {
  // 兜底：未预期异常也不打印堆栈。
  const message = error instanceof Error ? error.message : String(error);
  if (JSON_MODE) {
    return emitJsonError(
      'internal',
      message,
      2,
      '请把这段输出反馈给维护者；add 失败时索引不会更新。',
    );
  }
  console.error(`evidence：内部错误：${message}`);
  console.error('修法：请把这段输出反馈给维护者；add 失败时索引不会更新。');
  return 2;
}

function runEvidenceAdd(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      from: { type: 'string' },
      topic: { type: 'string' },
      date: { type: 'string' },
      command: { type: 'string' },
      dir: { type: 'string' },
      force: { type: 'boolean' },
      'break-lock': { type: 'boolean' },
      'no-wait': { type: 'boolean' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  const fromPath = values.from;
  if (fromPath === undefined) fail('缺少 --from（证据源文件路径）。', EVIDENCE_ADD_USAGE);
  if (fromPath === '') fail('--from 需要一个非空路径。', EVIDENCE_ADD_USAGE);

  const topic = values.topic;
  if (topic === undefined) fail('缺少 --topic（证据主题）。', EVIDENCE_ADD_USAGE);
  if (topic === '') fail('--topic 需要一个非空主题。', EVIDENCE_ADD_USAGE);

  if (values.date === '') fail('--date 需要 YYYY-MM-DD；不传则取本机当天。', EVIDENCE_ADD_USAGE);
  if (values.command === '') {
    fail('--command 需要一个非空命令说明；不传则不登记命令。', EVIDENCE_ADD_USAGE);
  }
  if (values.dir === '') fail('--dir 需要一个非空目录路径。', EVIDENCE_ADD_USAGE);

  let result: ReturnType<typeof addEvidence>;
  try {
    result = addEvidence({
      fromPath,
      topic,
      ...(values.date !== undefined ? { date: values.date } : {}),
      ...(values.command !== undefined ? { command: values.command } : {}),
      ...(values.dir !== undefined ? { dir: values.dir } : {}),
      force: values.force === true,
      ...(values['break-lock'] === true ? { breakLock: true } : {}),
      ...(values['no-wait'] === true ? { noWait: true } : {}),
      cwd: process.cwd(),
    });
  } catch (error) {
    if (error instanceof EvidenceConflictError) return reportEvidenceConflictError(error);
    if (error instanceof EvidenceInputError) return reportEvidenceInputError(error);
    return reportEvidenceInternalError(error);
  }

  if (values.json === true) {
    process.stdout.write(
      `${JSON.stringify({ schemaVersion: JSON_SCHEMA_VERSION, entry: result.entry })}\n`,
    );
  } else {
    console.log(
      `已登记 ${result.entry.name}（sha256 ${result.entry.sha256.slice(0, 8)}…，${result.entry.size} 字节）`,
    );
  }
  return 0;
}

function runEvidenceList(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      dir: { type: 'string' },
      limit: { type: 'string' },
      all: { type: 'boolean' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  if (values.dir === '') fail('--dir 需要一个非空目录路径。', EVIDENCE_LIST_USAGE);
  if (values.limit === '') fail('--limit 需要一个正整数。', EVIDENCE_LIST_USAGE);
  const limit = values.limit === undefined ? undefined : parseCount(values.limit, '--limit', EVIDENCE_LIST_USAGE);

  let result: ReturnType<typeof listEvidence>;
  try {
    result = listEvidence({
      ...(values.dir !== undefined ? { dir: values.dir } : {}),
      ...(limit !== undefined ? { limit } : {}),
      ...(values.all === true ? { all: true } : {}),
      cwd: process.cwd(),
    });
  } catch (error) {
    if (error instanceof EvidenceInputError) return reportEvidenceInputError(error);
    return reportEvidenceInternalError(error);
  }

  if (values.json === true) {
    process.stdout.write(
      `${JSON.stringify({
        schemaVersion: JSON_SCHEMA_VERSION,
        entries: result.entries,
        total: result.total,
        truncated: result.truncated,
      })}\n`,
    );
  } else if (result.entries.length === 0) {
    console.log('证据为空');
  } else {
    for (const entry of result.entries) console.log(renderEvidenceLine(entry));
    if (result.truncated) console.log(`另有 ${result.total - result.entries.length} 条；用 --all 查看。`);
  }
  return 0;
}


function reportRunLogError(error: RunLogInputError): number {
  if (JSON_MODE) return emitJsonError('input', error.message, 2, error.hint, error.path);
  console.error(`log：${error.message}`);
  if (error.path !== undefined) console.error(`路径：${error.path}`);
  console.error(`修法：${error.hint}`);
  return 2;
}

function parseCount(text: string, option: string, usage: string, allowZero = false): number {
  if (!/^\d+$/.test(text)) {
    fail(`${option} 必须是${allowZero ? '非负' : '正'}整数。`, usage);
  }
  const value = Number(text);
  if (!Number.isSafeInteger(value) || (!allowZero && value <= 0)) {
    fail(`${option} 必须是${allowZero ? '非负' : '正'}整数。`, usage);
  }
  return value;
}

function runLogPrune(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      dir: { type: 'string' },
      keep: { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });
  if (values.dir === '') fail('--dir 需要一个非空目录路径。', LOG_USAGE);
  if (values.keep === '') fail('--keep 需要一个非负整数。', LOG_USAGE);
  const keep = values.keep === undefined ? 500 : parseCount(values.keep, '--keep', LOG_USAGE, true);

  let result: ReturnType<typeof pruneRunRecordsFile>;
  try {
    const projectDir = resolveLogProjectDir(process.cwd(), values.dir);
    result = pruneRunRecordsFile(projectDir, keep);
  } catch (error) {
    if (error instanceof RunLogInputError) return reportRunLogError(error);
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) {
      return emitJsonError('internal', message, 2, '请把这段输出反馈给维护者；本次未替换台账。');
    }
    console.error(`log：内部错误：${message}`);
    return 2;
  }

  if (values.json === true) {
    process.stdout.write(`${JSON.stringify(withSchema(result))}\n`);
  } else {
    console.log(`运行台账：${result.before} 条 → ${result.after} 条（保留 ${keep} 条）`);
    if (result.invalid > 0) console.error(`警告：丢弃 ${result.invalid} 行无法解析的记录。`);
  }
  return 0;
}

function runLogList(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      dir: { type: 'string' },
      limit: { type: 'string' },
      all: { type: 'boolean' },
      since: { type: 'string' },
      actor: { type: 'string' },
      command: { type: 'string' },
      stats: { type: 'boolean' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });
  if (values.dir === '') fail('--dir 需要一个非空目录路径。', LOG_USAGE);
  if (values.limit === '') fail('--limit 需要一个正整数。', LOG_USAGE);
  if (values.since === '') fail('--since 需要 YYYY-MM-DD 或 ISO 时间。', LOG_USAGE);
  if (values.actor === '') fail('--actor 需要非空值。', LOG_USAGE);
  if (values.command === '') fail('--command 需要非空值。', LOG_USAGE);
  const limit = values.limit === undefined ? 20 : parseCount(values.limit, '--limit', LOG_USAGE);

  let result: ReturnType<typeof readRunRecords>;
  try {
    const projectDir = resolveLogProjectDir(process.cwd(), values.dir);
    result = readRunRecords(projectDir);
  } catch (error) {
    if (error instanceof RunLogInputError) return reportRunLogError(error);
    const message = error instanceof Error ? error.message : String(error);
    if (JSON_MODE) {
      return emitJsonError('internal', message, 2, '请把这段输出反馈给维护者。');
    }
    console.error(`log：内部错误：${message}`);
    return 2;
  }

  const filtered = filterRunRecords(result.records, {
    ...(values.since !== undefined ? { since: values.since } : {}),
    ...(values.actor !== undefined ? { actor: values.actor } : {}),
    ...(values.command !== undefined ? { command: values.command } : {}),
  });

  if (values.stats === true) {
    const stats = computeRunStats(filtered);
    if (values.json === true) {
      process.stdout.write(
        `${JSON.stringify(withSchema({ stats, total: filtered.length, invalid: result.invalid }))}\n`,
      );
    } else if (filtered.length === 0) {
      console.log('运行台账为空或没有匹配记录');
    } else {
      for (const item of stats) {
        console.log(
          `${item.command}  n=${item.total}  ok=${item.ok}  ${item.successRate}%  p50=${item.p50Ms}ms  p95=${item.p95Ms}ms  lastFail=${item.lastFailureAt ?? '-'}`,
        );
      }
      if (result.invalid > 0) console.error(`警告：台账有 ${result.invalid} 行无法解析，已跳过。`);
    }
    return 0;
  }

  const effective = values.all === true ? filtered.length : limit;
  const entries = takeRecentRunRecords(filtered, effective);
  const truncated = entries.length < filtered.length;

  if (values.json === true) {
    process.stdout.write(
      `${JSON.stringify(withSchema({ entries, total: filtered.length, truncated, invalid: result.invalid }))}\n`,
    );
  } else if (entries.length === 0) {
    console.log('运行台账为空或没有匹配记录');
  } else {
    for (const entry of entries) {
      console.log(
        `${entry.ts}  ${entry.runId}  ${entry.ok ? 'ok' : 'FAIL'}  ${entry.command}  ${entry.durationMs}ms  ${entry.actor}${entry.ci ? ' (CI)' : ''}`,
      );
    }
    if (truncated) console.log(`另有 ${filtered.length - entries.length} 条；用 --all 查看。`);
    if (result.invalid > 0) console.error(`警告：台账有 ${result.invalid} 行无法解析，已跳过。`);
  }
  return 0;
}

function runLog(argv: string[]): number {
  const [subcommand, ...rest] = argv;
  if (subcommand === 'prune') return runLogPrune(rest);
  if (subcommand !== undefined && subcommand !== '' && !subcommand.startsWith('-')) {
    fail(`未知 log 子命令：${subcommand}（可用 prune）`, LOG_USAGE);
  }
  return runLogList(argv);
}

function runEvidenceVerify(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      dir: { type: 'string' },
      fix: { type: 'boolean' },
      'break-lock': { type: 'boolean' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });
  if (values.dir === '') fail('--dir 需要一个非空目录路径。', EVIDENCE_VERIFY_USAGE);

  let result: ReturnType<typeof verifyEvidence>;
  try {
    result = verifyEvidence({
      ...(values.dir !== undefined ? { dir: values.dir } : {}),
      ...(values.fix === true ? { fix: true } : {}),
      ...(values['break-lock'] === true ? { breakLock: true } : {}),
      cwd: process.cwd(),
    });
  } catch (error) {
    if (error instanceof EvidenceInputError) return reportEvidenceInputError(error);
    return reportEvidenceInternalError(error);
  }

  if (values.json === true) {
    process.stdout.write(`${JSON.stringify(withSchema(result))}\n`);
  } else if (result.issues.length === 0) {
    console.log(`证据一致：${result.entries} 条`);
    if (result.fixed) console.log(`已修复 ${result.fixedCount} 项`);
  } else {
    console.log(`证据问题：${result.issues.length} 项`);
    for (const issue of result.issues) {
      console.log(`[${issue.kind}] ${issue.name}：${issue.detail}`);
    }
    if (result.fixed) console.log(`已修复 ${result.fixedCount} 项；剩余问题需人工处理。`);
  }
  return result.issues.length === 0 ? 0 : 1;
}

function runEvidence(argv: string[]): number {
  const [subcommand, ...rest] = argv;
  switch (subcommand) {
    case 'add':
      return runEvidenceAdd(rest);
    case 'list':
      return runEvidenceList(rest);
    case 'verify':
      return runEvidenceVerify(rest);
    case undefined:
      fail('缺少 evidence 子命令（add / list / verify）。', EVIDENCE_USAGE);
      break;
    default:
      fail(`未知 evidence 子命令：${subcommand}`, EVIDENCE_USAGE);
      break;
  }
  return 2;
}

function reportAutoError(error: AutoInputError): number {
  if (JSON_MODE) {
    return emitJsonError('input', error.message, 2, error.hint, error.path);
  }
  console.error(`auto：${error.message}`);
  console.error(`修法：${error.hint}`);
  return 2;
}

function runAuto(argv: string[]): number {
  const [subcommand, ...rest] = argv;
  if (subcommand === undefined) fail('缺少 auto 子命令（status / next）。', AUTO_USAGE);
  if (subcommand !== 'status' && subcommand !== 'next' && subcommand !== 'run') {
    fail(`未知 auto 子命令：${subcommand}`, AUTO_USAGE);
  }

  const { values } = parseArgs({
    args: rest,
    options: {
      task: { type: 'string' },
      dir: { type: 'string' },
      base: { type: 'string' },
      yes: { type: 'boolean' },
      'max-steps': { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  if (values.task === '') fail('--task 需要一个非空路径。', AUTO_USAGE);
  if (values.dir === '') fail('--dir 需要一个非空目录路径。', AUTO_USAGE);
  if (values.base === '') fail('--base 需要一个非空 git 引用。', AUTO_USAGE);
  const maxStepsText = values['max-steps'];
  if (maxStepsText === '') fail('--max-steps 需要一个正整数。', AUTO_USAGE);
  const maxSteps = maxStepsText === undefined ? 10 : Number(maxStepsText);
  if (!Number.isInteger(maxSteps) || maxSteps < 1) {
    fail('--max-steps 必须是正整数。', AUTO_USAGE);
  }

  const options = {
    cwd: process.cwd(),
    yes: values.yes === true,
    ...(values.task !== undefined ? { taskPath: values.task } : {}),
    ...(values.dir !== undefined ? { dir: values.dir } : {}),
    ...(values.base !== undefined ? { base: values.base } : {}),
  };

  try {
    if (subcommand === 'status') {
      const status = buildAutoStatus(options);
      if (JSON_MODE) {
        process.stdout.write(`${JSON.stringify(withSchema(status))}\n`);
      } else {
        for (const line of renderAutoStatus(status)) console.log(line);
      }
      return 0;
    }

    if (subcommand === 'run') {
      const result = runAutoRun(options, maxSteps);
      if (JSON_MODE) {
        process.stdout.write(`${JSON.stringify(withSchema(result))}\n`);
      } else {
        for (const item of result.steps) console.log(`auto：${item.message}`);
        console.log(
          result.complete
            ? 'auto：已完成。'
            : result.needsApproval
              ? 'auto：停在需要确认的步骤（门禁加 --yes 后重试）。'
              : `auto：停在 ${result.stoppedBecause}。`,
        );
        if (result.output !== undefined && result.output !== '') console.log(result.output);
        if (result.status.next !== null) {
          console.log(`下一步：${result.status.next.label} — ${result.status.next.detail}`);
        }
      }
      return 0;
    }

    const result = runAutoNext(options);
    if (JSON_MODE) {
      process.stdout.write(`${JSON.stringify(withSchema(result))}\n`);
    } else {
      console.log(`auto：${result.message}`);
      if (result.output !== undefined && result.output !== '') console.log(result.output);
      if (result.status.next !== null && result.status.next.id !== result.action) {
        console.log(`下一步：${result.status.next.label} — ${result.status.next.detail}`);
      }
    }
    return 0;
  } catch (error) {
    if (error instanceof AutoInputError) return reportAutoError(error);
    if (JSON_MODE) {
      const message = error instanceof Error ? error.message : String(error);
      return emitJsonError('internal', message, 2, '请把这段输出反馈给维护者；本次未产生新的写入。');
    }
    throw error;
  }
}

function reportAuditError(error: AuditInputError): number {
  if (JSON_MODE) {
    return emitJsonError('input', error.message, 2, error.hint, error.path);
  }
  console.error(`audit：${error.message}`);
  console.error(`修法：${error.hint}`);
  return 2;
}

function runAudit(argv: string[]): number {
  const [subcommand, ...rest] = argv;
  if (subcommand === undefined) {
    fail('缺少 audit 子命令（init / brief / check / score / mark / status）。', AUDIT_USAGE);
  }
  if (!['init', 'brief', 'check', 'score', 'mark', 'status'].includes(subcommand)) {
    fail(`未知 audit 子命令：${subcommand}`, AUDIT_USAGE);
  }

  const { values } = parseArgs({
    args: rest,
    options: {
      dir: { type: 'string' },
      scope: { type: 'string' },
      dimension: { type: 'string' },
      missing: { type: 'boolean' },
      out: { type: 'string' },
      force: { type: 'boolean' },
      strict: { type: 'boolean' },
      id: { type: 'string' },
      na: { type: 'string' },
      unverified: { type: 'string' },
      score: { type: 'string' },
      evidence: { type: 'string' },
      'review-by': { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });

  if (values.dir === '') fail('--dir 需要一个非空目录路径。', AUDIT_USAGE);
  if (values.scope === '') fail('--scope 需要一个非空描述。', AUDIT_USAGE);
  if (values.out === '') fail('--out 需要一个非空文件路径。', AUDIT_USAGE);
  if (values.id === '') fail('--id 需要一个非空条目 ID。', AUDIT_USAGE);
  if (values.na === '') fail('--na 需要一个非空理由。', AUDIT_USAGE);
  if (values.unverified === '') fail('--unverified 需要一个非空原因。', AUDIT_USAGE);
  if (values.evidence === '') fail('--evidence 不能是空字符串；score=0 时可省略。', AUDIT_USAGE);
  if (values.score === '') fail('--score 需要 0—4 的整数。', AUDIT_USAGE);
  if (values['review-by'] === '') fail('--review-by 需要 YYYY-MM-DD。', AUDIT_USAGE);

  const cwd = process.cwd();
  const dir = values.dir;
  try {
    if (subcommand === 'init') {
      const result = auditInit({
        cwd,
        ...(dir !== undefined ? { dir } : {}),
        ...(values.scope !== undefined ? { scope: values.scope } : {}),
        force: values.force === true,
      });
      if (JSON_MODE) {
        process.stdout.write(`${JSON.stringify(withSchema(result))}\n`);
      } else {
        console.log(`审计计划：${result.planPath}`);
        console.log(`证据骨架：${result.evidencePath}`);
        console.log(`条目：${result.plan.totalItems} 条 / ${result.plan.dimensions.length} 维`);
      }
      return 0;
    }

    if (subcommand === 'brief') {
      if (values.missing !== true && values.dimension === undefined) {
        fail('缺少 --dimension（A—P）；或加 --missing 生成补证清单。', AUDIT_USAGE);
      }
      const result = auditBrief({
        cwd,
        ...(dir !== undefined ? { dir } : {}),
        ...(values.dimension !== undefined ? { dimension: values.dimension } : {}),
        ...(values.missing === true ? { missing: true } : {}),
        ...(values.out !== undefined ? { outPath: values.out } : {}),
        force: values.force === true,
      });
      if (JSON_MODE) {
        process.stdout.write(`${JSON.stringify(withSchema(result))}\n`);
      } else if (result.outPath !== undefined) {
        console.log(`审计任务书：${result.outPath}`);
      } else {
        process.stdout.write(result.markdown);
      }
      return 0;
    }

    if (subcommand === 'check') {
      const result = auditCheck({ cwd, ...(dir !== undefined ? { dir } : {}), strict: values.strict === true });
      if (JSON_MODE) {
        process.stdout.write(`${JSON.stringify(withSchema(result))}\n`);
      } else {
        for (const line of renderAuditResult(result)) console.log(line);
      }
      if (!result.validation.ok) return 1;
      if (result.strict && result.validation.missing.length > 0) return 1;
      return 0;
    }

    if (subcommand === 'mark') {
      if (values.id === undefined) fail('缺少 --id（条目 ID，如 G1）。', AUDIT_USAGE);
      let score: number | undefined;
      if (values.score !== undefined) {
        if (!/^\d+$/.test(values.score)) fail('--score 需要 0—4 的整数。', AUDIT_USAGE);
        score = Number(values.score);
      }
      const result = auditMark({
        cwd,
        ...(dir !== undefined ? { dir } : {}),
        id: values.id,
        ...(values.na !== undefined ? { na: values.na } : {}),
        ...(values.unverified !== undefined ? { unverified: values.unverified } : {}),
        ...(score !== undefined ? { score } : {}),
        ...(values.evidence !== undefined ? { evidence: values.evidence } : {}),
        ...(values['review-by'] !== undefined ? { reviewBy: values['review-by'] } : {}),
      });
      if (JSON_MODE) {
        process.stdout.write(`${JSON.stringify(withSchema(result))}\n`);
      } else {
        console.log(`已写入 ${result.id}：${JSON.stringify(result.entry)}`);
        console.log(`证据：${result.evidencePath}`);
      }
      return 0;
    }

    if (subcommand === 'status') {
      const result = auditStatus({ cwd, ...(dir !== undefined ? { dir } : {}) });
      if (JSON_MODE) {
        process.stdout.write(`${JSON.stringify(withSchema(result))}\n`);
      } else if (result.reportPath === null) {
        console.log('审计状态：还没有报告');
      } else {
        console.log(`报告：${result.reportPath}`);
        console.log(`报告 HEAD：${result.reportHead ?? '未知'}  当前 HEAD：${result.currentHead ?? '未知'}`);
        console.log(`漂移：${result.drift === null ? '无法判断' : result.drift ? '是' : '否'}`);
        console.log(`上次复核：${result.lastVerified ?? '未填'}  建议复核：${result.nextReview ?? '未填'}`);
      }
      return result.ok ? 0 : 1;
    }

    const result = auditScore({ cwd, ...(dir !== undefined ? { dir } : {}) });
    if (JSON_MODE) {
      process.stdout.write(`${JSON.stringify(withSchema(result.score.report))}\n`);
    } else {
      for (const line of renderScore(result.score.report, result.score.dimensionNames)) console.log(line);
    }
    return 0;
  } catch (error) {
    if (error instanceof AuditInputError) return reportAuditError(error);
    if (error instanceof ConfigError) return reportConfigError(error);
    if (error instanceof EvidenceError) return reportEvidenceError(error);
    if (error instanceof ScoreInputError) return reportScoreInputError(error);
    throw error;
  }
}

function reportDocError(error: DocInputError): number {
  if (JSON_MODE) return emitJsonError(error.code, error.message, 2, error.hint, error.path);
  console.error(`doc：${error.message}`);
  if (error.path !== undefined) console.error(`路径：${error.path}`);
  console.error(`修法：${error.hint}`);
  return 2;
}

function reportDocInternalError(error: unknown, action: string): number {
  const message = error instanceof Error ? error.message : String(error);
  if (JSON_MODE) {
    return emitJsonError('internal', message, 2, '请把这段输出反馈给维护者；doc 只读写 docs/ 下的文件。');
  }
  console.error(`doc：内部错误：${message}`);
  console.error(`修法：请把这段输出反馈给维护者；${action}`);
  return 2;
}

function runDocInit(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      dir: { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });
  if (values.dir === '') fail('--dir 需要一个非空目录路径。', DOC_INIT_USAGE);

  let result: ReturnType<typeof docInit>;
  try {
    result = docInit({
      ...(values.dir !== undefined ? { dir: values.dir } : {}),
      cwd: process.cwd(),
    });
  } catch (error) {
    if (error instanceof DocInputError) return reportDocError(error);
    return reportDocInternalError(error, 'doc init 不覆盖已存在文件。');
  }

  if (values.json === true) {
    process.stdout.write(`${JSON.stringify(withSchema(result))}\n`);
  } else {
    for (const created of result.created) console.log(`新建 ${created}`);
    for (const skipped of result.skipped) console.log(`跳过 ${skipped}`);
    console.log(
      `doc init 完成：新建 ${result.created.length} 项，跳过 ${result.skipped.length} 项。`,
    );
  }
  return 0;
}

function runDocCheck(argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: {
      dir: { type: 'string' },
      json: { type: 'boolean' },
    },
    strict: true,
    allowPositionals: false,
  });
  if (values.dir === '') fail('--dir 需要一个非空目录路径。', DOC_CHECK_USAGE);

  let report: ReturnType<typeof docCheck>;
  try {
    report = docCheck({
      ...(values.dir !== undefined ? { dir: values.dir } : {}),
      cwd: process.cwd(),
    });
  } catch (error) {
    if (error instanceof DocInputError) return reportDocError(error);
    return reportDocInternalError(error, 'doc check 只读文件、不改文档。');
  }

  if (values.json === true) {
    process.stdout.write(`${JSON.stringify(withSchema(report))}\n`);
  } else {
    for (const issue of report.errors) {
      console.log(`[error] ${issue.path}：${issue.message}`);
    }
    console.log(`checked=${report.checked} errors=${report.errors.length}`);
    if (report.checked === 0 && report.errors.length === 0) {
      console.log('纳管清单为空（allow_empty_managed_docs=true）。');
    }
  }
  return report.errors.length === 0 ? 0 : 1;
}

function runDoc(argv: string[]): number {
  const [subcommand, ...rest] = argv;
  switch (subcommand) {
    case 'init':
      return runDocInit(rest);
    case 'check':
      return runDocCheck(rest);
    case undefined:
      fail('缺少 doc 子命令（init / check）。', DOC_USAGE);
      break;
    default:
      fail(`未知 doc 子命令：${subcommand}`, DOC_USAGE);
      break;
  }
  return 2;
}

function main(): number {
  const [command, ...rest] = process.argv.slice(2);
  try {
    switch (command) {
      case 'scaffold':
        return runScaffold(rest);
      case 'index':
        return runIndex(rest);
      case 'check-return':
        return runCheckReturn(rest);
      case 'brief':
        return runBrief(rest);
      case 'dispatch':
        return runDispatch(rest);
      case 'run':
        return runRun(rest);
      case 'runs':
        return runRuns(rest);
      case 'doctor':
        return runDoctor(rest);
      case 'score':
        return runScore(rest);
      case 'lesson':
        return runLesson(rest);
      case 'handoff':
        return runHandoff(rest);
      case 'review':
        return runReview(rest);
      case 'guard':
        return runGuard(rest);
      case 'push':
        return runPush(rest);
      case 'gate':
        return runGateCommand(rest);
      case 'evidence':
        return runEvidence(rest);
      case 'log':
        return runLog(rest);
      case 'auto':
        return runAuto(rest);
      case 'audit':
        return runAudit(rest);
      case 'doc':
        return runDoc(rest);
      case 'version':
      case '--version': {
        const { values } = parseArgs({
          args: rest,
          options: { json: { type: 'boolean' } },
          strict: true,
          allowPositionals: false,
        });
        if (values.json === true) {
          const build = readBuildInfo();
          process.stdout.write(
            `${JSON.stringify({
              schemaVersion: JSON_SCHEMA_VERSION,
              name: 'project-flow',
              version: VERSION,
              ...(build !== null ? { build } : {}),
            })}\n`,
          );
        } else {
          console.log(VERSION);
        }
        return 0;
      }
      case undefined:
      case 'help':
      case '--help':
      case '-h':
        process.stdout.write(USAGE);
        return 0;
      default:
        fail(`未知命令：${command}`, USAGE);
    }
  } catch (error) {
    if (!isParseArgsError(error)) {
      // 兜底：JSON 模式下未预期异常也必须是错误信封，不把堆栈甩到 stdout。
      if (JSON_MODE) {
        const message = error instanceof Error ? error.message : String(error);
        process.exit(emitJsonError('internal', message, 2, '请把这段输出反馈给维护者。'));
      }
      throw error;
    }
    const usage =
      command === 'scaffold'
        ? SCAFFOLD_USAGE
        : command === 'index'
          ? INDEX_USAGE
          : command === 'check-return'
            ? CHECK_RETURN_USAGE
            : command === 'brief'
              ? BRIEF_USAGE
              : command === 'doctor'
                ? DOCTOR_USAGE
                : command === 'score'
                  ? SCORE_USAGE
                  : command === 'lesson'
                    ? rest[0] === 'add'
                      ? LESSON_ADD_USAGE
                      : rest[0] === 'list'
                        ? LESSON_LIST_USAGE
                        : rest[0] === 'promote'
                          ? LESSON_PROMOTE_USAGE
                          : rest[0] === 'suggest'
                            ? LESSON_SUGGEST_USAGE
                            : LESSON_USAGE
                    : command === 'handoff'
                      ? HANDOFF_USAGE
                      : command === 'review'
                        ? REVIEW_USAGE
                      : command === 'guard'
                        ? GUARD_USAGE
                      : command === 'push'
                        ? PUSH_USAGE
                      : command === 'gate'
                        ? GATE_USAGE
                        : command === 'evidence'
                          ? rest[0] === 'add'
                            ? EVIDENCE_ADD_USAGE
                            : rest[0] === 'list'
                              ? EVIDENCE_LIST_USAGE
                              : EVIDENCE_USAGE
                          : command === 'log'
                            ? LOG_USAGE
                            : command === 'auto'
                              ? AUTO_USAGE
                            : command === 'audit'
                              ? AUDIT_USAGE
                              : command === 'run'
                                ? RUN_USAGE
                              : command === 'runs'
                                ? RUNS_USAGE
                              : command === 'doc'
                                ? DOC_USAGE
                                : USAGE;
    fail(error.message, usage);
  }
}

process.exitCode = main();
