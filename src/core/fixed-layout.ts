import { execFileSync } from 'node:child_process';
import { realpathSync, statSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';

export type LayoutRoot = 'C' | 'W' | 'H' | 'J' | 'R' | 'K' | 'G' | 'D' | 'O';
export type LayoutState = 'existing' | 'proposed' | 'legacy';
export type LayoutCapability = 'resolvable' | 'describe-only';
export type LayoutParams = Readonly<Record<string, string | number>>;

export interface LayoutRegistryEntry {
  readonly id: string;
  readonly root: LayoutRoot;
  readonly template: string;
  readonly owner: string;
  readonly read: readonly string[];
  readonly write: readonly string[] | 'none';
  readonly git: string;
  readonly policy: string;
  readonly state: LayoutState;
  readonly constraint?: string;
  readonly version: number;
  readonly capability: LayoutCapability;
  readonly note: string;
  readonly rejectionReason?: string;
}

export interface LayoutRegistry {
  readonly schemaVersion: number;
  readonly contract: string;
  readonly status: string;
  readonly scope: string;
  readonly roots: Readonly<Record<string, string>>;
  readonly policy: Readonly<Record<string, readonly string[]>>;
  readonly policyFields: readonly string[];
  readonly roles: Readonly<Record<string, string>>;
  readonly semantics: unknown;
  readonly entries: readonly LayoutRegistryEntry[];
}

export class LayoutPathError extends Error {
  readonly code: string;
  readonly stage: string;
  constructor(code: string, stage: string, message: string) {
    super(stage + ': ' + message);
    this.name = 'LayoutPathError';
    this.code = code;
    this.stage = stage;
  }
}

export interface LayoutPathLocation {
  readonly id: string;
  readonly root: LayoutRoot;
  readonly template: string;
  readonly path: string;
  readonly kind: 'file' | 'directory';
  readonly params: LayoutParams;
}

export interface LayoutPathFailure {
  readonly ok: false;
  readonly reason: 'invalid' | 'unknown' | 'ambiguous';
  readonly code: string;
  readonly message: string;
  readonly candidates?: readonly string[];
}

export type LayoutPathClassification = ({ readonly ok: true } & LayoutPathLocation) | LayoutPathFailure;

const REGISTRY_SOURCE = {
  "schemaVersion": 1,
  "contract": "PF-FIXED-LAYOUT-v2",
  "status": "draft_unsigned",
  "scope": "审查附件。每行是一类资产，模板均相对 root。禁止装载为运行配置或写入授权。",
  "roots": {
    "C": "当前 checkout 根，版本文件随该 checkout",
    "W": "Git 主项目工作区根，只有这里拟建 .pf",
    "H": "现行 FLOW_HOME，默认 ~/.project-flow",
    "J": "现行 job ledgerRoot，默认 H/job-ledger，尊重显式覆盖及冻结 stateDir",
    "G": "Git 解析出的管理根，具体基准见每行",
    "K": "逐对象批准的独立保管根或文件绑定，不能由调用者拼绝对路径",
    "R": "既有接收器指定目录，按实例冻结",
    "D": "从已登记目标派生的同目录临时物，继承目标信任域",
    "O": "既有外部引用绑定的只读历史根"
  },
  "policy": {
    "V": [
      "保留版本历史及引用",
      "Git 对象与独立镜像",
      "按变更评审修订，禁止自动清"
    ],
    "A": [
      "原件和变更链长期保留",
      "独立受控副本、清单与恢复复验",
      "仅追加或升版，禁止自动清"
    ],
    "J": [
      "按事件及恢复窗口保留，争议冻结",
      "一致性快照与增量回放验证",
      "按原事务或归档协议处置，禁止通用清理"
    ],
    "F": [
      "保留至验收、申诉与恢复关闭，失败未归档永久冻结清理",
      "独立保全失败和唯一材料",
      "归档复验后逐项批准，工作树经 Git 注销"
    ],
    "S": [
      "保留到替代或规定到期",
      "受控备份，敏感配置单独加密或重新配置",
      "所有者确认替代和无引用后逐项退役"
    ],
    "T": [
      "仅限活跃事务或租期",
      "不备份运行锁和令牌，另存审计事件",
      "原持有者按协议释放，异常先核实，禁止按年龄强删"
    ],
    "X": [
      "可重建且无活动引用时可过期",
      "无唯一材料方可免备份",
      "按登记身份、到期与无租约逐项回收，失败材料先转保全"
    ],
    "B": [
      "至少保留已验证恢复点，具体窗口待批",
      "项目外独立副本和恢复演练",
      "替代恢复点已验证并获批准后逐份淘汰"
    ]
  },
  "policyFields": [
    "retention",
    "backup",
    "cleanup"
  ],
  "roles": {
    "P": "负责人",
    "L": "DSH 的 PF 主会话",
    "A": "Astra",
    "B": "获派 builder",
    "U": "独立 auditor",
    "M": "运行管理器及对应服务",
    "K": "获授权保管人或受信写者",
    "O": "操作者或获批运维",
    "G": "Git 或获授权的 Git 管理流程",
    "T": "获准测试席",
    "R": "获授权的项目读者",
    "V": "受信核验器"
  },
  "semantics": "owner 是责任席，read 和 write 是候选角色上限，仍需逐对象授权。none 表示 PF 无写权。existing 保留原合同，proposed 仅为目标，legacy 只读兼容。policy 引用 retention/backup/cleanup 三元组。模板中的 <...> 为有类型的槽，禁止原样代入不可信路径。",
  "entries": [
    {
      "id": "project-config",
      "root": "C",
      "template": ".flow.json",
      "owner": "L",
      "read": [
        "R",
        "L",
        "M"
      ],
      "write": [
        "L",
        "O"
      ],
      "git": "tracked",
      "policy": "V",
      "state": "existing",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "gate-config",
      "root": "C",
      "template": "gate.json",
      "owner": "L",
      "read": [
        "R",
        "L",
        "V"
      ],
      "write": [
        "L"
      ],
      "git": "tracked",
      "policy": "V",
      "state": "existing",
      "constraint": "需独立授权",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：需独立授权。"
    },
    {
      "id": "models-example",
      "root": "C",
      "template": "models.example.json",
      "owner": "L",
      "read": [
        "R",
        "O"
      ],
      "write": [
        "L"
      ],
      "git": "tracked",
      "policy": "V",
      "state": "existing",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "readme",
      "root": "C",
      "template": "README.md",
      "owner": "L",
      "read": [
        "R"
      ],
      "write": [
        "L"
      ],
      "git": "tracked",
      "policy": "V",
      "state": "existing",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "ignore",
      "root": "C",
      "template": ".gitignore",
      "owner": "L",
      "read": [
        "R"
      ],
      "write": [
        "L",
        "O"
      ],
      "git": "tracked",
      "policy": "V",
      "state": "existing",
      "constraint": "保留项目自有段",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：保留项目自有段。"
    },
    {
      "id": "doc-config",
      "root": "C",
      "template": "docs/.doc-system.json",
      "owner": "L",
      "read": [
        "R"
      ],
      "write": [
        "L"
      ],
      "git": "tracked",
      "policy": "V",
      "state": "existing",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "doc-home",
      "root": "C",
      "template": "docs/README.md",
      "owner": "L",
      "read": [
        "R"
      ],
      "write": [
        "L"
      ],
      "git": "tracked",
      "policy": "V",
      "state": "existing",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "summary-index",
      "root": "C",
      "template": "docs/summaries/README.md",
      "owner": "L",
      "read": [
        "R"
      ],
      "write": [
        "L"
      ],
      "git": "tracked",
      "policy": "V",
      "state": "existing",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "design",
      "root": "C",
      "template": "docs/design/<file>",
      "owner": "L",
      "read": [
        "R"
      ],
      "write": [
        "L",
        "B"
      ],
      "git": "tracked",
      "policy": "V",
      "state": "existing",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "kit",
      "root": "C",
      "template": "docs/kit/",
      "owner": "K",
      "read": [
        "R"
      ],
      "write": "none",
      "git": "tracked",
      "policy": "V",
      "state": "existing",
      "constraint": "只读快照",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：只读快照。"
    },
    {
      "id": "engineering",
      "root": "C",
      "template": "docs/engineering/README.md",
      "owner": "L",
      "read": [
        "R"
      ],
      "write": [
        "L"
      ],
      "git": "tracked",
      "policy": "V",
      "state": "existing",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "task-index",
      "root": "C",
      "template": "docs/engineering/tasks/README.md",
      "owner": "L",
      "read": [
        "R"
      ],
      "write": [
        "L"
      ],
      "git": "tracked",
      "policy": "V",
      "state": "existing",
      "constraint": "人工维护",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：人工维护。"
    },
    {
      "id": "task",
      "root": "C",
      "template": "docs/engineering/tasks/<taskId>.task.json",
      "owner": "L",
      "read": [
        "R",
        "B",
        "U"
      ],
      "write": [
        "L"
      ],
      "git": "tracked",
      "policy": "V",
      "state": "existing",
      "constraint": "Astra起草，lead提交精确版本",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：Astra起草，lead提交精确版本。"
    },
    {
      "id": "book",
      "root": "C",
      "template": "docs/engineering/tasks/任务书-<taskId>.md",
      "owner": "L",
      "read": [
        "R",
        "B",
        "U"
      ],
      "write": [
        "L"
      ],
      "git": "tracked",
      "policy": "V",
      "state": "existing",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "receipt",
      "root": "C",
      "template": "docs/engineering/tasks/交付-<taskId>.md",
      "owner": "L",
      "read": [
        "R",
        "B",
        "U"
      ],
      "write": [
        "B",
        "M",
        "K"
      ],
      "git": "tracked",
      "policy": "V",
      "state": "existing",
      "constraint": "仅本任务，审计由只读席交文、受控写者归档",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：仅本任务，审计由只读席交文、受控写者归档。"
    },
    {
      "id": "plan",
      "root": "C",
      "template": "docs/engineering/plans/<file>",
      "owner": "L",
      "read": [
        "R"
      ],
      "write": [
        "L",
        "B"
      ],
      "git": "tracked",
      "policy": "V",
      "state": "existing",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "review",
      "root": "C",
      "template": "docs/engineering/review/<file>",
      "owner": "L",
      "read": [
        "R",
        "U"
      ],
      "write": [
        "L",
        "K"
      ],
      "git": "tracked",
      "policy": "V",
      "state": "existing",
      "constraint": "原始独审与裁决分记",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：原始独审与裁决分记。"
    },
    {
      "id": "risk",
      "root": "C",
      "template": "docs/engineering/risk-exceptions.md",
      "owner": "P",
      "read": [
        "R",
        "L"
      ],
      "write": [
        "L"
      ],
      "git": "tracked",
      "policy": "V",
      "state": "existing",
      "constraint": "需负责人批准",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：需负责人批准。"
    },
    {
      "id": "project-lessons",
      "root": "C",
      "template": "docs/engineering/ledger/经验台账.md",
      "owner": "L",
      "read": [
        "R"
      ],
      "write": [
        "L"
      ],
      "git": "tracked",
      "policy": "V",
      "state": "existing",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "proposal",
      "root": "C",
      "template": "docs/engineering/experience/GEN-<taskId>.md",
      "owner": "L",
      "read": [
        "R"
      ],
      "write": [
        "B"
      ],
      "git": "tracked",
      "policy": "V",
      "state": "existing",
      "constraint": "另须任务写集授权",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：另须任务写集授权。"
    },
    {
      "id": "audit-plan",
      "root": "C",
      "template": "docs/engineering/audit/plan.json",
      "owner": "L",
      "read": [
        "R",
        "U"
      ],
      "write": [
        "L",
        "K"
      ],
      "git": "tracked",
      "policy": "V",
      "state": "existing",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "audit-evidence",
      "root": "C",
      "template": "docs/engineering/audit/evidence.json",
      "owner": "K",
      "read": [
        "R",
        "U"
      ],
      "write": [
        "K"
      ],
      "git": "tracked",
      "policy": "V",
      "state": "existing",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "audit-report",
      "root": "C",
      "template": "docs/engineering/audit/<report>.md",
      "owner": "L",
      "read": [
        "R",
        "U"
      ],
      "write": [
        "L",
        "K"
      ],
      "git": "tracked",
      "policy": "V",
      "state": "existing",
      "constraint": "含报告、改进方案与审计任务书",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：含报告、改进方案与审计任务书。"
    },
    {
      "id": "evidence-index",
      "root": "C",
      "template": "docs/engineering/evidence/index.json",
      "owner": "K",
      "read": [
        "R",
        "V"
      ],
      "write": [
        "K"
      ],
      "git": "tracked",
      "policy": "V",
      "state": "existing",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "evidence-flat",
      "root": "C",
      "template": "docs/engineering/evidence/<topic>-<date>.<ext>",
      "owner": "K",
      "read": [
        "R",
        "V"
      ],
      "write": [
        "K"
      ],
      "git": "tracked",
      "policy": "V",
      "state": "existing",
      "constraint": "只认现行证据命名",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：只认现行证据命名。"
    },
    {
      "id": "task-evidence",
      "root": "C",
      "template": "docs/engineering/evidence/<taskId>/",
      "owner": "B",
      "read": [
        "R",
        "L",
        "U",
        "V"
      ],
      "write": [
        "B",
        "K"
      ],
      "git": "tracked",
      "policy": "V",
      "state": "existing",
      "constraint": "保留字排除model-feedback，按本任务清单核对",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：保留字排除model-feedback，按本任务清单核对。"
    },
    {
      "id": "feedback",
      "root": "C",
      "template": "docs/engineering/evidence/model-feedback/<runId>.json",
      "owner": "L",
      "read": [
        "R",
        "L",
        "M"
      ],
      "write": [
        "L"
      ],
      "git": "tracked",
      "policy": "V",
      "state": "existing",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "feedback-events",
      "root": "C",
      "template": "docs/engineering/evidence/model-feedback/<runId>.events.jsonl",
      "owner": "L",
      "read": [
        "R",
        "L",
        "M"
      ],
      "write": [
        "L"
      ],
      "git": "tracked",
      "policy": "V",
      "state": "existing",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "task-manifest",
      "root": "C",
      "template": "docs/engineering/evidence/<taskId>/manifest.json",
      "owner": "B",
      "read": [
        "R",
        "L",
        "U",
        "V"
      ],
      "write": [
        "B",
        "K"
      ],
      "git": "tracked",
      "policy": "V",
      "state": "proposed",
      "constraint": "本片拟采用，尚无通用递归核验",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：本片拟采用，尚无通用递归核验。"
    },
    {
      "id": "models",
      "root": "C",
      "template": "models.json",
      "owner": "O",
      "read": [
        "O",
        "M"
      ],
      "write": [
        "O"
      ],
      "git": "ignored",
      "policy": "S",
      "state": "existing",
      "constraint": "依本仓忽略规则，禁入发布包",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：依本仓忽略规则，禁入发布包。"
    },
    {
      "id": "latest-gate",
      "root": "C",
      "template": "docs/engineering/evidence/gate-latest.json",
      "owner": "M",
      "read": [
        "R",
        "L",
        "V"
      ],
      "write": [
        "M"
      ],
      "git": "ignored",
      "policy": "S",
      "state": "existing",
      "constraint": "可替换快照，不能代替正式归档",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：可替换快照，不能代替正式归档。"
    },
    {
      "id": "command-log",
      "root": "C",
      "template": "docs/engineering/evidence/runs.jsonl",
      "owner": "M",
      "read": [
        "L",
        "O",
        "M"
      ],
      "write": [
        "M"
      ],
      "git": "ignored",
      "policy": "J",
      "state": "existing",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 C，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "old-runs",
      "root": "C",
      "template": "docs/engineering/evidence/agent-runs.jsonl",
      "owner": "M",
      "read": [
        "L",
        "M",
        "V"
      ],
      "write": "none",
      "git": "preserve",
      "policy": "J",
      "state": "legacy",
      "constraint": "Git项目仅兼容读，确认非Git的原有写路独立保留",
      "version": 1,
      "capability": "describe-only",
      "note": "仅描述：旧版 Git 项目内账本只作迁移兼容描述；新写入由已独立登记的 Runner Ledger 分区承接，不能按本模板重写旧账本。 本模块拒绝解析此登记路径。",
      "rejectionReason": "旧版 Git 项目内账本只作迁移兼容描述；新写入由已独立登记的 Runner Ledger 分区承接，不能按本模板重写旧账本。"
    },
    {
      "id": "old-quota",
      "root": "C",
      "template": "docs/engineering/evidence/quota.jsonl",
      "owner": "M",
      "read": [
        "L",
        "M",
        "V"
      ],
      "write": "none",
      "git": "preserve",
      "policy": "J",
      "state": "legacy",
      "constraint": "Git项目仅兼容读，确认非Git的原有写路独立保留",
      "version": 1,
      "capability": "describe-only",
      "note": "仅描述：旧版 Git 项目内账本只作迁移兼容描述；新写入由已独立登记的 Runner Ledger 分区承接，不能按本模板重写旧账本。 本模块拒绝解析此登记路径。",
      "rejectionReason": "旧版 Git 项目内账本只作迁移兼容描述；新写入由已独立登记的 Runner Ledger 分区承接，不能按本模板重写旧账本。"
    },
    {
      "id": "layout",
      "root": "W",
      "template": ".pf/layout.json",
      "owner": "O",
      "read": [
        "L",
        "O",
        "M",
        "V"
      ],
      "write": [
        "O"
      ],
      "git": "ignored",
      "policy": "S",
      "state": "proposed",
      "constraint": "版本和稳定身份绑定，非运行状态",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：版本和稳定身份绑定，非运行状态。"
    },
    {
      "id": "history-manifest",
      "root": "W",
      "template": ".pf/authoring/history/<sourceId>/manifest.json",
      "owner": "K",
      "read": [
        "K",
        "L",
        "V"
      ],
      "write": [
        "K"
      ],
      "git": "ignored",
      "policy": "A",
      "state": "proposed",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "history",
      "root": "W",
      "template": ".pf/authoring/history/<sourceId>/originals/",
      "owner": "K",
      "read": [
        "K",
        "L",
        "V"
      ],
      "write": [
        "K"
      ],
      "git": "ignored",
      "policy": "A",
      "state": "proposed",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "draft-task",
      "root": "W",
      "template": ".pf/authoring/drafts/<sessionId>/<taskId>/v<n>/<taskId>.task.json",
      "owner": "A",
      "read": [
        "A",
        "L",
        "K"
      ],
      "write": [
        "A"
      ],
      "git": "ignored",
      "policy": "A",
      "state": "proposed",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "draft-book",
      "root": "W",
      "template": ".pf/authoring/drafts/<sessionId>/<taskId>/v<n>/任务书-<taskId>.md",
      "owner": "A",
      "read": [
        "A",
        "L",
        "K"
      ],
      "write": [
        "A"
      ],
      "git": "ignored",
      "policy": "A",
      "state": "proposed",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "draft-manifest",
      "root": "W",
      "template": ".pf/authoring/drafts/<sessionId>/<taskId>/v<n>/manifest.json",
      "owner": "A",
      "read": [
        "A",
        "L",
        "K"
      ],
      "write": [
        "A"
      ],
      "git": "ignored",
      "policy": "A",
      "state": "proposed",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "issued-task",
      "root": "W",
      "template": ".pf/authoring/issued/<taskId>/v<n>/<taskId>.task.json",
      "owner": "L",
      "read": [
        "L",
        "K",
        "V",
        "B",
        "U",
        "M"
      ],
      "write": [
        "L"
      ],
      "git": "ignored",
      "policy": "A",
      "state": "proposed",
      "constraint": "仅获准精确版本",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：仅获准精确版本。"
    },
    {
      "id": "issued-book",
      "root": "W",
      "template": ".pf/authoring/issued/<taskId>/v<n>/任务书-<taskId>.md",
      "owner": "L",
      "read": [
        "L",
        "K",
        "V",
        "B",
        "U",
        "M"
      ],
      "write": [
        "L"
      ],
      "git": "ignored",
      "policy": "A",
      "state": "proposed",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "issued-manifest",
      "root": "W",
      "template": ".pf/authoring/issued/<taskId>/v<n>/manifest.json",
      "owner": "L",
      "read": [
        "L",
        "K",
        "V"
      ],
      "write": [
        "L"
      ],
      "git": "ignored",
      "policy": "A",
      "state": "proposed",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "issuance",
      "root": "W",
      "template": ".pf/authoring/issued/<taskId>/v<n>/issuance.json",
      "owner": "L",
      "read": [
        "P",
        "L",
        "K",
        "V"
      ],
      "write": [
        "L"
      ],
      "git": "ignored",
      "policy": "A",
      "state": "proposed",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "approval",
      "root": "W",
      "template": ".pf/authoring/approvals/<approvalId>/approval.json",
      "owner": "P",
      "read": [
        "P",
        "L",
        "K",
        "V"
      ],
      "write": [
        "P",
        "K"
      ],
      "git": "ignored",
      "policy": "A",
      "state": "proposed",
      "constraint": "仅凭负责人真实决定登记",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：仅凭负责人真实决定登记。"
    },
    {
      "id": "approval-source",
      "root": "W",
      "template": ".pf/authoring/approvals/<approvalId>/originals/",
      "owner": "P",
      "read": [
        "P",
        "L",
        "K"
      ],
      "write": [
        "K"
      ],
      "git": "ignored",
      "policy": "A",
      "state": "proposed",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "legacy-manifest",
      "root": "W",
      "template": ".pf/authoring/legacy/<taskId>/<revisionId>/manifest.json",
      "owner": "L",
      "read": [
        "P",
        "L",
        "K",
        "V"
      ],
      "write": [
        "L",
        "K"
      ],
      "git": "ignored",
      "policy": "A",
      "state": "proposed",
      "constraint": "获准单项",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：获准单项。"
    },
    {
      "id": "legacy-bytes",
      "root": "W",
      "template": ".pf/authoring/legacy/<taskId>/<revisionId>/originals/",
      "owner": "K",
      "read": [
        "L",
        "K",
        "V",
        "B",
        "U",
        "M"
      ],
      "write": [
        "K"
      ],
      "git": "ignored",
      "policy": "A",
      "state": "proposed",
      "constraint": "仅获准原字节",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：仅获准原字节。"
    },
    {
      "id": "fixture-manifest",
      "root": "W",
      "template": ".pf/authoring/fixtures/<fixtureId>/<revisionId>/manifest.json",
      "owner": "T",
      "read": [
        "T",
        "V"
      ],
      "write": [
        "T"
      ],
      "git": "ignored",
      "policy": "S",
      "state": "proposed",
      "constraint": "测试专域",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：测试专域。"
    },
    {
      "id": "fixture-files",
      "root": "W",
      "template": ".pf/authoring/fixtures/<fixtureId>/<revisionId>/originals/",
      "owner": "T",
      "read": [
        "T",
        "V"
      ],
      "write": [
        "T"
      ],
      "git": "ignored",
      "policy": "S",
      "state": "proposed",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "sources-index",
      "root": "W",
      "template": ".pf/authoring/indexes/sources.jsonl",
      "owner": "K",
      "read": [
        "L",
        "K",
        "V"
      ],
      "write": [
        "K"
      ],
      "git": "ignored",
      "policy": "A",
      "state": "proposed",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "drafts-index",
      "root": "W",
      "template": ".pf/authoring/indexes/drafts.jsonl",
      "owner": "L",
      "read": [
        "A",
        "L",
        "K",
        "V"
      ],
      "write": [
        "L"
      ],
      "git": "ignored",
      "policy": "A",
      "state": "proposed",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "issuances-index",
      "root": "W",
      "template": ".pf/authoring/indexes/issuances.jsonl",
      "owner": "L",
      "read": [
        "P",
        "L",
        "K",
        "V"
      ],
      "write": [
        "L"
      ],
      "git": "ignored",
      "policy": "A",
      "state": "proposed",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "approvals-index",
      "root": "W",
      "template": ".pf/authoring/indexes/approvals.jsonl",
      "owner": "K",
      "read": [
        "P",
        "L",
        "K",
        "V"
      ],
      "write": [
        "K"
      ],
      "git": "ignored",
      "policy": "A",
      "state": "proposed",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "legacy-index",
      "root": "W",
      "template": ".pf/authoring/indexes/legacy.jsonl",
      "owner": "L",
      "read": [
        "P",
        "L",
        "K",
        "V"
      ],
      "write": [
        "L"
      ],
      "git": "ignored",
      "policy": "A",
      "state": "proposed",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "revocations-index",
      "root": "W",
      "template": ".pf/authoring/indexes/revocations.jsonl",
      "owner": "L",
      "read": [
        "P",
        "L",
        "K",
        "V"
      ],
      "write": [
        "L",
        "K"
      ],
      "git": "ignored",
      "policy": "A",
      "state": "proposed",
      "constraint": "只记有权席撤销",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：只记有权席撤销。"
    },
    {
      "id": "external-index",
      "root": "W",
      "template": ".pf/authoring/indexes/external.jsonl",
      "owner": "K",
      "read": [
        "L",
        "K",
        "V"
      ],
      "write": [
        "K"
      ],
      "git": "ignored",
      "policy": "A",
      "state": "proposed",
      "constraint": "最小化引用，禁止复制独立权威",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：最小化引用，禁止复制独立权威。"
    },
    {
      "id": "tree",
      "root": "W",
      "template": ".pf/worktrees/<runId>/<attempt>/",
      "owner": "M",
      "read": [
        "M",
        "L",
        "B",
        "U"
      ],
      "write": [
        "M",
        "B"
      ],
      "git": "ignored",
      "policy": "F",
      "state": "proposed",
      "constraint": "M建管，B仅任务写集，U只读",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：M建管，B仅任务写集，U只读。"
    },
    {
      "id": "run",
      "root": "W",
      "template": ".pf/runs/<runId>/run.json",
      "owner": "M",
      "read": [
        "M",
        "L",
        "K",
        "V"
      ],
      "write": [
        "M"
      ],
      "git": "ignored",
      "policy": "F",
      "state": "proposed",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "attempt",
      "root": "W",
      "template": ".pf/runs/<runId>/attempts/<attempt>/manifest.json",
      "owner": "M",
      "read": [
        "M",
        "L",
        "K",
        "V"
      ],
      "write": [
        "M"
      ],
      "git": "ignored",
      "policy": "F",
      "state": "proposed",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "inputs",
      "root": "W",
      "template": ".pf/runs/<runId>/attempts/<attempt>/inputs/",
      "owner": "M",
      "read": [
        "M",
        "L",
        "B",
        "U",
        "V"
      ],
      "write": [
        "M"
      ],
      "git": "ignored",
      "policy": "F",
      "state": "proposed",
      "constraint": "核对并冻结只读副本",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：核对并冻结只读副本。"
    },
    {
      "id": "stdout",
      "root": "W",
      "template": ".pf/runs/<runId>/attempts/<attempt>/stdout.log",
      "owner": "M",
      "read": [
        "M",
        "L",
        "K",
        "U"
      ],
      "write": [
        "M"
      ],
      "git": "ignored",
      "policy": "F",
      "state": "proposed",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "stderr",
      "root": "W",
      "template": ".pf/runs/<runId>/attempts/<attempt>/stderr.log",
      "owner": "M",
      "read": [
        "M",
        "L",
        "K",
        "U"
      ],
      "write": [
        "M"
      ],
      "git": "ignored",
      "policy": "F",
      "state": "proposed",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "quarantine",
      "root": "W",
      "template": ".pf/runs/<runId>/attempts/<attempt>/quarantine/",
      "owner": "M",
      "read": [
        "M",
        "L",
        "K"
      ],
      "write": [
        "M"
      ],
      "git": "ignored",
      "policy": "F",
      "state": "proposed",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "close",
      "root": "W",
      "template": ".pf/runs/<runId>/attempts/<attempt>/close.json",
      "owner": "M",
      "read": [
        "M",
        "L",
        "K",
        "V"
      ],
      "write": [
        "M"
      ],
      "git": "ignored",
      "policy": "F",
      "state": "proposed",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "lease",
      "root": "W",
      "template": ".pf/leases/<kind>/<resourceId>.json",
      "owner": "M",
      "read": [
        "M",
        "L"
      ],
      "write": [
        "M"
      ],
      "git": "ignored",
      "policy": "T",
      "state": "proposed",
      "constraint": "持有者和代次绑定，释放事件另存",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：持有者和代次绑定，释放事件另存。"
    },
    {
      "id": "operation",
      "root": "W",
      "template": ".pf/operations/<operationId>/manifest.json",
      "owner": "O",
      "read": [
        "L",
        "O",
        "K",
        "V"
      ],
      "write": [
        "O"
      ],
      "git": "ignored",
      "policy": "F",
      "state": "proposed",
      "constraint": "无run的初始化、导出、备份、恢复和重建",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：无run的初始化、导出、备份、恢复和重建。"
    },
    {
      "id": "export",
      "root": "W",
      "template": ".pf/exports/<batchId>/<exportId>/",
      "owner": "L",
      "read": [
        "L",
        "K",
        "O"
      ],
      "write": [
        "L",
        "M"
      ],
      "git": "ignored",
      "policy": "S",
      "state": "proposed",
      "constraint": "含manifest.json及定名输出",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：含manifest.json及定名输出。"
    },
    {
      "id": "backup",
      "root": "W",
      "template": ".pf/backups/<backupId>/",
      "owner": "K",
      "read": [
        "K",
        "O",
        "P"
      ],
      "write": [
        "K"
      ],
      "git": "ignored",
      "policy": "B",
      "state": "proposed",
      "constraint": "含manifest.json及备份载荷",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：含manifest.json及备份载荷。"
    },
    {
      "id": "cache",
      "root": "W",
      "template": ".pf/cache/<kind>/<key>/",
      "owner": "M",
      "read": [
        "M",
        "B",
        "U"
      ],
      "write": [
        "M",
        "B"
      ],
      "git": "ignored",
      "policy": "X",
      "state": "proposed",
      "constraint": "key含执行身份，审计席不获得写权",
      "version": 1,
      "capability": "describe-only",
      "note": "仅描述：缓存 key 含不透明执行身份，目录由执行域持有，无法以安全可逆模板展开。 本模块拒绝解析此登记路径。",
      "rejectionReason": "缓存 key 含不透明执行身份，目录由执行域持有，无法以安全可逆模板展开。"
    },
    {
      "id": "tmp",
      "root": "W",
      "template": ".pf/tmp/<runId>/<attempt>/",
      "owner": "M",
      "read": [
        "M",
        "B",
        "U"
      ],
      "write": [
        "M",
        "B"
      ],
      "git": "ignored",
      "policy": "X",
      "state": "proposed",
      "constraint": "独占短命材料",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：独占短命材料。"
    },
    {
      "id": "operation-tmp",
      "root": "W",
      "template": ".pf/tmp/operations/<operationId>/",
      "owner": "O",
      "read": [
        "O",
        "K"
      ],
      "write": [
        "O"
      ],
      "git": "ignored",
      "policy": "X",
      "state": "proposed",
      "constraint": "保留operations为命名空间",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：保留operations为命名空间。"
    },
    {
      "id": "operator-lessons",
      "root": "H",
      "template": "experience/ledger.md",
      "owner": "O",
      "read": [
        "O",
        "L",
        "V"
      ],
      "write": [
        "O"
      ],
      "git": "external",
      "policy": "J",
      "state": "existing",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 H，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "runner",
      "root": "H",
      "template": "runner-ledger/projects/<cloneKey>/docs/engineering/evidence/agent-runs.jsonl",
      "owner": "M",
      "read": [
        "M",
        "L",
        "V"
      ],
      "write": [
        "M"
      ],
      "git": "external",
      "policy": "J",
      "state": "existing",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 H，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "quota",
      "root": "H",
      "template": "runner-ledger/projects/<cloneKey>/docs/engineering/evidence/quota.jsonl",
      "owner": "M",
      "read": [
        "M",
        "L",
        "V"
      ],
      "write": [
        "M"
      ],
      "git": "external",
      "policy": "J",
      "state": "existing",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 H，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "provenance",
      "root": "H",
      "template": "provenance/projects/<cloneKey>/<objectVersion>.json",
      "owner": "K",
      "read": [
        "K",
        "L",
        "V"
      ],
      "write": [
        "K"
      ],
      "git": "external",
      "policy": "A",
      "state": "existing",
      "constraint": "无封本模式，独立来源根及同根引用",
      "version": 1,
      "capability": "describe-only",
      "note": "仅描述：来源模式未封印，克隆键与对象版本无独立可证根，只描述而不扩张。 本模块拒绝解析此登记路径。",
      "rejectionReason": "来源模式未封印，克隆键与对象版本无独立可证根，只描述而不扩张。"
    },
    {
      "id": "accepting",
      "root": "J",
      "template": "state/accepting.json",
      "owner": "M",
      "read": [
        "M",
        "O"
      ],
      "write": [
        "M"
      ],
      "git": "external",
      "policy": "J",
      "state": "existing",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 J，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "events",
      "root": "J",
      "template": "projects/<projectKey>/events.jsonl",
      "owner": "M",
      "read": [
        "M",
        "L",
        "V"
      ],
      "write": [
        "M"
      ],
      "git": "external",
      "policy": "J",
      "state": "existing",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 J，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "acks",
      "root": "J",
      "template": "projects/<projectKey>/acks.jsonl",
      "owner": "M",
      "read": [
        "M",
        "L",
        "V"
      ],
      "write": [
        "M"
      ],
      "git": "external",
      "policy": "J",
      "state": "existing",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 J，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "outbox",
      "root": "J",
      "template": "projects/<projectKey>/outbox/<notificationEventId>.json",
      "owner": "M",
      "read": [
        "M"
      ],
      "write": [
        "M"
      ],
      "git": "external",
      "policy": "J",
      "state": "existing",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 J，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "tx",
      "root": "J",
      "template": "projects/<projectKey>/tx/<txId>.json",
      "owner": "M",
      "read": [
        "M"
      ],
      "write": [
        "M"
      ],
      "git": "external",
      "policy": "J",
      "state": "existing",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 J，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "projection",
      "root": "J",
      "template": "projects/<projectKey>/projections/runs.json",
      "owner": "M",
      "read": [
        "M",
        "L",
        "V"
      ],
      "write": [
        "M"
      ],
      "git": "external",
      "policy": "J",
      "state": "existing",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 J，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "transport",
      "root": "J",
      "template": "projects/<projectKey>/dsh-transport/deliveries.jsonl",
      "owner": "M",
      "read": [
        "M",
        "L"
      ],
      "write": [
        "M"
      ],
      "git": "external",
      "policy": "J",
      "state": "existing",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 J，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "job-lock",
      "root": "J",
      "template": "projects/<projectKey>/journal.lock",
      "owner": "M",
      "read": [
        "M"
      ],
      "write": [
        "M"
      ],
      "git": "external",
      "policy": "T",
      "state": "existing",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 J，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "managed-state",
      "root": "J",
      "template": "runs/<runId>/",
      "owner": "M",
      "read": [
        "M",
        "L",
        "K"
      ],
      "write": [
        "M"
      ],
      "git": "external",
      "policy": "F",
      "state": "existing",
      "constraint": "已冻结stateDir优先，禁止重推改址；仅登记根，子项按具体模板",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 J，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：已冻结stateDir优先，禁止重推改址；仅登记根，子项按具体模板。"
    },
    {
      "id": "managed-tree",
      "root": "J",
      "template": "runs/<runId>/worktrees/<prefix8>-a<attempt>/",
      "owner": "M",
      "read": [
        "M",
        "L",
        "B",
        "U"
      ],
      "write": [
        "M",
        "B"
      ],
      "git": "external",
      "policy": "F",
      "state": "existing",
      "constraint": "managed-job取runId前8位",
      "version": 1,
      "capability": "describe-only",
      "note": "仅描述：运行管理器冻结 stateDir 下的私有布局，短 runId 前缀与命名形态可能重叠，解析位置归管理器。 本模块拒绝解析此登记路径。",
      "rejectionReason": "运行管理器冻结 stateDir 下的私有布局，短 runId 前缀与命名形态可能重叠，解析位置归管理器。"
    },
    {
      "id": "supervisor-tree",
      "root": "J",
      "template": "runs/<runId>/worktrees/<runId>-a<attempt>/",
      "owner": "M",
      "read": [
        "M",
        "L",
        "B",
        "U"
      ],
      "write": [
        "M",
        "B"
      ],
      "git": "external",
      "policy": "F",
      "state": "existing",
      "constraint": "job-supervisor路径形式",
      "version": 1,
      "capability": "describe-only",
      "note": "仅描述：运行管理器冻结 stateDir 下的私有布局，短 runId 前缀与命名形态可能重叠，解析位置归管理器。 本模块拒绝解析此登记路径。",
      "rejectionReason": "运行管理器冻结 stateDir 下的私有布局，短 runId 前缀与命名形态可能重叠，解析位置归管理器。"
    },
    {
      "id": "managed-log",
      "root": "J",
      "template": "runs/<runId>/attempt-<attempt>.log",
      "owner": "M",
      "read": [
        "M",
        "L",
        "K"
      ],
      "write": [
        "M"
      ],
      "git": "external",
      "policy": "F",
      "state": "existing",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 J，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "managed-quarantine",
      "root": "J",
      "template": "runs/<runId>/quarantine/",
      "owner": "M",
      "read": [
        "M",
        "L",
        "K"
      ],
      "write": [
        "M"
      ],
      "git": "external",
      "policy": "F",
      "state": "existing",
      "version": 1,
      "capability": "resolvable",
      "note": "已登记词法模板（existing）：根 J，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "receiver-seen",
      "root": "R",
      "template": "seen.json",
      "owner": "M",
      "read": [
        "M"
      ],
      "write": [
        "M"
      ],
      "git": "external",
      "policy": "J",
      "state": "existing",
      "version": 1,
      "capability": "describe-only",
      "note": "仅描述：接收者已冻结目录中的观察文件，冻结目录由接收者独立提供，不与项目工作区混算。 本模块拒绝解析此登记路径。",
      "rejectionReason": "接收者已冻结目录中的观察文件，冻结目录由接收者独立提供，不与项目工作区混算。"
    },
    {
      "id": "receiver-log",
      "root": "R",
      "template": "processed.jsonl",
      "owner": "M",
      "read": [
        "M",
        "L"
      ],
      "write": [
        "M"
      ],
      "git": "external",
      "policy": "J",
      "state": "existing",
      "version": 1,
      "capability": "describe-only",
      "note": "仅描述：接收者已冻结目录中的观察文件，冻结目录由接收者独立提供，不与项目工作区混算。 本模块拒绝解析此登记路径。",
      "rejectionReason": "接收者已冻结目录中的观察文件，冻结目录由接收者独立提供，不与项目工作区混算。"
    },
    {
      "id": "seal",
      "root": "K",
      "template": "<sealFile>",
      "owner": "K",
      "read": [
        "K",
        "L",
        "V"
      ],
      "write": [
        "K"
      ],
      "git": "external",
      "policy": "A",
      "state": "existing",
      "constraint": "dispatch_contract.seal_path绑定仓外普通文件",
      "version": 1,
      "capability": "describe-only",
      "note": "仅描述：封本文件名是仓外逐对象绑定符号，不是可通用展开的相对路径。 本模块拒绝解析此登记路径。",
      "rejectionReason": "封本文件名是仓外逐对象绑定符号，不是可通用展开的相对路径。"
    },
    {
      "id": "sealed-source",
      "root": "K",
      "template": "<sealFile>.sources/<objectVersion>.json",
      "owner": "K",
      "read": [
        "K",
        "L",
        "V"
      ],
      "write": [
        "K"
      ],
      "git": "external",
      "policy": "A",
      "state": "existing",
      "constraint": "同根引用逐个核验",
      "version": 1,
      "capability": "describe-only",
      "note": "仅描述：来源引用依赖具体封本绑定与对象版本，不能由通用根安全展开。 本模块拒绝解析此登记路径。",
      "rejectionReason": "来源引用依赖具体封本绑定与对象版本，不能由通用根安全展开。"
    },
    {
      "id": "formal-approval",
      "root": "K",
      "template": "<approvalFile>",
      "owner": "P",
      "read": [
        "P",
        "K",
        "V"
      ],
      "write": [
        "K"
      ],
      "git": "external",
      "policy": "A",
      "state": "existing",
      "constraint": "formal.approvalPath与--approval同一实路径",
      "version": 1,
      "capability": "describe-only",
      "note": "仅描述：正式审批路径是与 --approval 同一实路径的对象级绑定，单凭模板不能定位或授权。 本模块拒绝解析此登记路径。",
      "rejectionReason": "正式审批路径是与 --approval 同一实路径的对象级绑定，单凭模板不能定位或授权。"
    },
    {
      "id": "formal-index",
      "root": "K",
      "template": "<archiveDir>/index.jsonl",
      "owner": "K",
      "read": [
        "K",
        "L",
        "V"
      ],
      "write": [
        "K"
      ],
      "git": "external",
      "policy": "A",
      "state": "existing",
      "constraint": "formal.archiveDir预建仓外目录",
      "version": 1,
      "capability": "describe-only",
      "note": "仅描述：正式归档根与凭据域由仓外归档流程绑定，需逐对象核验，不能通用展开。 本模块拒绝解析此登记路径。",
      "rejectionReason": "正式归档根与凭据域由仓外归档流程绑定，需逐对象核验，不能通用展开。"
    },
    {
      "id": "formal-copy",
      "root": "K",
      "template": "<archiveDir>/<runId>/approval.json",
      "owner": "K",
      "read": [
        "K",
        "L",
        "V"
      ],
      "write": [
        "K"
      ],
      "git": "external",
      "policy": "A",
      "state": "existing",
      "version": 1,
      "capability": "describe-only",
      "note": "仅描述：正式归档根与凭据域由仓外归档流程绑定，需逐对象核验，不能通用展开。 本模块拒绝解析此登记路径。",
      "rejectionReason": "正式归档根与凭据域由仓外归档流程绑定，需逐对象核验，不能通用展开。"
    },
    {
      "id": "formal-report",
      "root": "K",
      "template": "<archiveDir>/<runId>/report.json",
      "owner": "K",
      "read": [
        "K",
        "L",
        "V"
      ],
      "write": [
        "K"
      ],
      "git": "external",
      "policy": "A",
      "state": "existing",
      "version": 1,
      "capability": "describe-only",
      "note": "仅描述：正式归档根与凭据域由仓外归档流程绑定，需逐对象核验，不能通用展开。 本模块拒绝解析此登记路径。",
      "rejectionReason": "正式归档根与凭据域由仓外归档流程绑定，需逐对象核验，不能通用展开。"
    },
    {
      "id": "formal-credential",
      "root": "K",
      "template": "<archiveDir>/<runId>/credential.json",
      "owner": "K",
      "read": [
        "K",
        "L",
        "V"
      ],
      "write": [
        "K"
      ],
      "git": "external",
      "policy": "A",
      "state": "existing",
      "version": 1,
      "capability": "describe-only",
      "note": "仅描述：正式归档根与凭据域由仓外归档流程绑定，需逐对象核验，不能通用展开。 本模块拒绝解析此登记路径。",
      "rejectionReason": "正式归档根与凭据域由仓外归档流程绑定，需逐对象核验，不能通用展开。"
    },
    {
      "id": "recovery",
      "root": "K",
      "template": "<recoveryDir>/<backupId>/",
      "owner": "K",
      "read": [
        "K",
        "O",
        "P"
      ],
      "write": [
        "K"
      ],
      "git": "external",
      "policy": "B",
      "state": "proposed",
      "constraint": "与项目故障域独立",
      "version": 1,
      "capability": "describe-only",
      "note": "仅描述：恢复目录位于独立故障域，须先获得明确绑定后核验，不能从项目根猜测。 本模块拒绝解析此登记路径。",
      "rejectionReason": "恢复目录位于独立故障域，须先获得明确绑定后核验，不能从项目根猜测。"
    },
    {
      "id": "issued-offsite",
      "root": "K",
      "template": "<approvedRoot>/issued/<taskId>/v<n>/",
      "owner": "K",
      "read": [
        "K",
        "L",
        "V",
        "B",
        "U",
        "M"
      ],
      "write": [
        "K"
      ],
      "git": "external",
      "policy": "A",
      "state": "proposed",
      "constraint": "仅获批替代保管，同版唯一权威",
      "version": 1,
      "capability": "describe-only",
      "note": "仅描述：获批替代保管根是独立配置绑定，词法位置不等于同版权威，须另有批准。 本模块拒绝解析此登记路径。",
      "rejectionReason": "获批替代保管根是独立配置绑定，词法位置不等于同版权威，须另有批准。"
    },
    {
      "id": "hooks",
      "root": "G",
      "template": "hooks/pre-push",
      "owner": "G",
      "read": [
        "G",
        "O"
      ],
      "write": [
        "G",
        "O"
      ],
      "git": "git-managed",
      "policy": "S",
      "state": "existing",
      "constraint": "以Git有效hooks目录为准，保留core.hooksPath语义",
      "version": 1,
      "capability": "describe-only",
      "note": "仅描述：Git 有效 hooks 目录受 core.hooksPath 等解析影响，必须由 Git 管理边界确认，不能用仓库相对路径替代。 本模块拒绝解析此登记路径。",
      "rejectionReason": "Git 有效 hooks 目录受 core.hooksPath 等解析影响，必须由 Git 管理边界确认，不能用仓库相对路径替代。"
    },
    {
      "id": "hook-backup",
      "root": "G",
      "template": "hooks/pre-push.bak",
      "owner": "O",
      "read": [
        "G",
        "O"
      ],
      "write": [
        "O"
      ],
      "git": "git-managed",
      "policy": "S",
      "state": "existing",
      "constraint": "同有效hooks目录",
      "version": 1,
      "capability": "describe-only",
      "note": "仅描述：Git 有效 hooks 目录受 core.hooksPath 等解析影响，必须由 Git 管理边界确认，不能用仓库相对路径替代。 本模块拒绝解析此登记路径。",
      "rejectionReason": "Git 有效 hooks 目录受 core.hooksPath 等解析影响，必须由 Git 管理边界确认，不能用仓库相对路径替代。"
    },
    {
      "id": "push-token",
      "root": "G",
      "template": "flow-push-token",
      "owner": "G",
      "read": [
        "G",
        "O"
      ],
      "write": [
        "G"
      ],
      "git": "git-managed",
      "policy": "T",
      "state": "existing",
      "constraint": "当前git-dir，0600、300秒、结束清除",
      "version": 1,
      "capability": "describe-only",
      "note": "仅描述：推送令牌位于当前 git-dir 且为短命凭据，本模块不解析或暴露其位置。 本模块拒绝解析此登记路径。",
      "rejectionReason": "推送令牌位于当前 git-dir 且为短命凭据，本模块不解析或暴露其位置。"
    },
    {
      "id": "git-worktrees",
      "root": "G",
      "template": "worktrees/<gitId>/",
      "owner": "G",
      "read": [
        "G",
        "M"
      ],
      "write": [
        "G"
      ],
      "git": "git-managed",
      "policy": "J",
      "state": "existing",
      "constraint": "common-dir注册元数据，仅经Git管理",
      "version": 1,
      "capability": "describe-only",
      "note": "仅描述：common-dir 注册元数据仅由 Git 管理；本模块只读 worktree list 验证，不将它解作普通路径。 本模块拒绝解析此登记路径。",
      "rejectionReason": "common-dir 注册元数据仅由 Git 管理；本模块只读 worktree list 验证，不将它解作普通路径。"
    },
    {
      "id": "exclude",
      "root": "G",
      "template": "info/exclude",
      "owner": "G",
      "read": [
        "G",
        "O"
      ],
      "write": [
        "G",
        "O"
      ],
      "git": "git-managed",
      "policy": "S",
      "state": "proposed",
      "constraint": "按Git实际解析，未来仅授权增补根锚定规则",
      "version": 1,
      "capability": "describe-only",
      "note": "仅描述：有效 exclude 受 Git 实际解析影响，未来增补需独立授权，不作为普通文件位置。 本模块拒绝解析此登记路径。",
      "rejectionReason": "有效 exclude 受 Git 实际解析影响，未来增补需独立授权，不作为普通文件位置。"
    },
    {
      "id": "sibling-lock",
      "root": "D",
      "template": "<basename>.lock",
      "owner": "M",
      "read": [
        "M",
        "K",
        "L",
        "O"
      ],
      "write": [
        "M",
        "K",
        "L",
        "O"
      ],
      "git": "transient",
      "policy": "T",
      "state": "existing",
      "constraint": "仅原协议支持的目标，包括索引、账本、运行日志",
      "version": 1,
      "capability": "describe-only",
      "note": "仅描述：锁仅由原协议在目标卷派生；名称、存活与释放依赖持有者，不属于可定位持久布局。 本模块拒绝解析此登记路径。",
      "rejectionReason": "锁仅由原协议在目标卷派生；名称、存活与释放依赖持有者，不属于可定位持久布局。"
    },
    {
      "id": "atomic-temp",
      "root": "D",
      "template": "<basename>.tmp-<pid>-<nonce>",
      "owner": "M",
      "read": [
        "M",
        "K",
        "L",
        "O"
      ],
      "write": [
        "M",
        "K",
        "L",
        "O"
      ],
      "git": "transient",
      "policy": "T",
      "state": "existing",
      "constraint": "限原子写同目录派生，按原实现命名，失败残留先核实",
      "version": 1,
      "capability": "describe-only",
      "note": "仅描述：原子写临时名依赖原实现、pid、随机数及同目录约束，不登记为持久可定位路径。 本模块拒绝解析此登记路径。",
      "rejectionReason": "原子写临时名依赖原实现、pid、随机数及同目录约束，不登记为持久可定位路径。"
    },
    {
      "id": "old-worktrees",
      "root": "W",
      "template": ".worktrees/",
      "owner": "M",
      "read": [
        "M",
        "L",
        "K"
      ],
      "write": "none",
      "git": "preserve",
      "policy": "F",
      "state": "legacy",
      "version": 1,
      "capability": "describe-only",
      "note": "仅描述：旧运行目录只保留历史兼容描述，不能从当前工作区根推导或作为回退定位。 本模块拒绝解析此登记路径。",
      "rejectionReason": "旧运行目录只保留历史兼容描述，不能从当前工作区根推导或作为回退定位。"
    },
    {
      "id": "old-scratch",
      "root": "W",
      "template": ".scratch/",
      "owner": "O",
      "read": [
        "O",
        "L",
        "K"
      ],
      "write": "none",
      "git": "preserve",
      "policy": "F",
      "state": "legacy",
      "version": 1,
      "capability": "describe-only",
      "note": "仅描述：旧运行目录只保留历史兼容描述，不能从当前工作区根推导或作为回退定位。 本模块拒绝解析此登记路径。",
      "rejectionReason": "旧运行目录只保留历史兼容描述，不能从当前工作区根推导或作为回退定位。"
    },
    {
      "id": "old-backups",
      "root": "W",
      "template": ".backups/",
      "owner": "K",
      "read": [
        "K",
        "O",
        "L"
      ],
      "write": "none",
      "git": "preserve",
      "policy": "B",
      "state": "legacy",
      "version": 1,
      "capability": "describe-only",
      "note": "仅描述：旧运行目录只保留历史兼容描述，不能从当前工作区根推导或作为回退定位。 本模块拒绝解析此登记路径。",
      "rejectionReason": "旧运行目录只保留历史兼容描述，不能从当前工作区根推导或作为回退定位。"
    },
    {
      "id": "old-external",
      "root": "O",
      "template": "<sourceId>/",
      "owner": "K",
      "read": [
        "K",
        "L"
      ],
      "write": "none",
      "git": "preserve",
      "policy": "A",
      "state": "legacy",
      "constraint": "引用登记，不从ID推测实际旧目录",
      "version": 1,
      "capability": "describe-only",
      "note": "仅描述：旧外部来源根由显式登记引用，不得从 sourceId 推导实际旧目录。 本模块拒绝解析此登记路径。",
      "rejectionReason": "旧外部来源根由显式登记引用，不得从 sourceId 推导实际旧目录。"
    },
    {
      "id": "receipt-temp",
      "root": "D",
      "template": "<receipt>.<pid>.<uuid>.tmp",
      "owner": "M",
      "read": [
        "M"
      ],
      "write": [
        "M"
      ],
      "git": "transient",
      "policy": "T",
      "state": "existing",
      "constraint": "stdout收件同目录暂存",
      "version": 1,
      "capability": "describe-only",
      "note": "仅描述：暂存名与随机许可由原写协议绑定，本模块不构造、不清理也不据此授权写入。 本模块拒绝解析此登记路径。",
      "rejectionReason": "暂存名与随机许可由原写协议绑定，本模块不构造、不清理也不据此授权写入。"
    },
    {
      "id": "feedback-temp",
      "root": "D",
      "template": ".pending-<nonce>/review.json",
      "owner": "L",
      "read": [
        "L"
      ],
      "write": [
        "L"
      ],
      "git": "transient",
      "policy": "T",
      "state": "existing",
      "constraint": "同模型反馈目录暂存",
      "version": 1,
      "capability": "describe-only",
      "note": "仅描述：暂存名与随机许可由原写协议绑定，本模块不构造、不清理也不据此授权写入。 本模块拒绝解析此登记路径。",
      "rejectionReason": "暂存名与随机许可由原写协议绑定，本模块不构造、不清理也不据此授权写入。"
    },
    {
      "id": "export-manifest",
      "root": "W",
      "template": ".pf/exports/<batchId>/<exportId>/manifest.json",
      "owner": "L",
      "read": [
        "L",
        "K",
        "O"
      ],
      "write": [
        "L",
        "M"
      ],
      "git": "ignored",
      "policy": "S",
      "state": "proposed",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "review-pack",
      "root": "W",
      "template": ".pf/exports/<batchId>/<exportId>/review.md",
      "owner": "L",
      "read": [
        "L",
        "K",
        "O"
      ],
      "write": [
        "L",
        "M"
      ],
      "git": "ignored",
      "policy": "S",
      "state": "proposed",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "handoff",
      "root": "W",
      "template": ".pf/exports/<batchId>/<exportId>/handoff.md",
      "owner": "L",
      "read": [
        "L",
        "K",
        "O"
      ],
      "write": [
        "L",
        "M"
      ],
      "git": "ignored",
      "policy": "S",
      "state": "proposed",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "dispatch-output",
      "root": "W",
      "template": ".pf/exports/<batchId>/<exportId>/dispatch.md",
      "owner": "L",
      "read": [
        "L",
        "M"
      ],
      "write": [
        "L",
        "M"
      ],
      "git": "ignored",
      "policy": "S",
      "state": "proposed",
      "constraint": "受限提示词，禁含凭据",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：受限提示词，禁含凭据。"
    },
    {
      "id": "export-payload",
      "root": "W",
      "template": ".pf/exports/<batchId>/<exportId>/payload/",
      "owner": "L",
      "read": [
        "L",
        "K",
        "O"
      ],
      "write": [
        "L",
        "M"
      ],
      "git": "ignored",
      "policy": "S",
      "state": "proposed",
      "constraint": "其他获准导出按清单列名",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：其他获准导出按清单列名。"
    },
    {
      "id": "backup-manifest",
      "root": "W",
      "template": ".pf/backups/<backupId>/manifest.json",
      "owner": "K",
      "read": [
        "K",
        "O",
        "P"
      ],
      "write": [
        "K"
      ],
      "git": "ignored",
      "policy": "B",
      "state": "proposed",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "backup-payload",
      "root": "W",
      "template": ".pf/backups/<backupId>/payload/",
      "owner": "K",
      "read": [
        "K",
        "O",
        "P"
      ],
      "write": [
        "K"
      ],
      "git": "ignored",
      "policy": "B",
      "state": "proposed",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。"
    },
    {
      "id": "legacy-inventory",
      "root": "W",
      "template": ".pf/operations/<operationId>/legacy-candidates.jsonl",
      "owner": "L",
      "read": [
        "P",
        "L",
        "K"
      ],
      "write": [
        "L",
        "K"
      ],
      "git": "ignored",
      "policy": "A",
      "state": "proposed",
      "constraint": "只读盘点快照，不得据此放行",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：只读盘点快照，不得据此放行。"
    },
    {
      "id": "migration-map",
      "root": "W",
      "template": ".pf/operations/<operationId>/mapping.jsonl",
      "owner": "K",
      "read": [
        "P",
        "L",
        "K",
        "V"
      ],
      "write": [
        "K"
      ],
      "git": "ignored",
      "policy": "A",
      "state": "proposed",
      "constraint": "原引用与双端摘要",
      "version": 1,
      "capability": "resolvable",
      "note": "拟议词法占位（proposed）：根 W，只在纯词法层生成/分类相对 POSIX 路径；不检查磁盘存在，不授权读写，不代表已创建、已启用、受 Git 忽略或受清理保护。 原约束须另行满足：原引用与双端摘要。"
    }
  ]
} as unknown as LayoutRegistry;


function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    if (Array.isArray(value)) {
      for (const item of value) deepFreeze(item);
    } else {
      for (const key of Object.keys(value as Record<string, unknown>)) {
        deepFreeze((value as Record<string, unknown>)[key]);
      }
    }
    Object.freeze(value);
  }
  return value;
}

export const PATH_REGISTRY: LayoutRegistry = deepFreeze(REGISTRY_SOURCE);
const ROOT_CODES = new Set(Object.keys(PATH_REGISTRY.roots));
const ENTRY_BY_ID = new Map<string, LayoutRegistryEntry>();
for (const entry of PATH_REGISTRY.entries) ENTRY_BY_ID.set(entry.id, entry);

function cloneEntry(entry: LayoutRegistryEntry): LayoutRegistryEntry {
  return structuredClone(entry);
}

export function getLayoutEntry(id: string): LayoutRegistryEntry | undefined {
  const entry = ENTRY_BY_ID.get(id);
  return entry === undefined ? undefined : cloneEntry(entry);
}

export function listLayoutEntries(root?: LayoutRoot): readonly LayoutRegistryEntry[] {
  return PATH_REGISTRY.entries.filter((entry) => root === undefined || entry.root === root).map((entry) => cloneEntry(entry));
}

export function getLayoutPolicy(code: string): Readonly<Record<string, string>> | undefined {
  const triple = PATH_REGISTRY.policy[code];
  if (triple === undefined) return undefined;
  return { retention: triple[0], backup: triple[1], cleanup: triple[2] };
}

interface TextToken { readonly kind: 'text'; readonly value: string; }
interface SlotToken { readonly kind: 'slot'; readonly name: string; }
type TemplateToken = TextToken | SlotToken;

interface CompiledTemplate {
  readonly entry: LayoutRegistryEntry;
  readonly tokens: readonly TemplateToken[];
  readonly uniqueSlots: readonly string[];
  readonly slotSet: ReadonlySet<string>;
  readonly directory: boolean;
  readonly body: string;
  readonly regex: RegExp | null;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function tokenizeTemplate(template: string): TemplateToken[] {
  const tokens: TemplateToken[] = [];
  const matcher = /<([^>]+)>/g;
  let last = 0;
  let match = matcher.exec(template);
  while (match !== null) {
    if (match.index > last) tokens.push({ kind: 'text', value: template.slice(last, match.index) });
    tokens.push({ kind: 'slot', name: match[1] });
    last = matcher.lastIndex;
    match = matcher.exec(template);
  }
  if (last < template.length) tokens.push({ kind: 'text', value: template.slice(last) });
  return tokens;
}

function slotPattern(slot: string): string {
  if (slot === 'date') return '([0-9]{4}-[0-9]{2}-[0-9]{2})';
  if (slot === 'ext') return '([a-z0-9]{1,10})';
  return '([^/]+)';
}

function compileTemplate(entry: LayoutRegistryEntry): CompiledTemplate {
  const directory = entry.template.endsWith('/');
  const body = directory ? entry.template.slice(0, -1) : entry.template;
  const tokens = tokenizeTemplate(body);
  const uniqueSlots: string[] = [];
  for (const token of tokens) {
    if (token.kind === 'slot' && !uniqueSlots.includes(token.name)) uniqueSlots.push(token.name);
  }
  let source = '^';
  for (const token of tokens) {
    source += token.kind === 'text' ? escapeRegex(token.value) : slotPattern(token.name);
  }
  source += '$';
  return {
    entry,
    tokens,
    uniqueSlots,
    slotSet: new Set(uniqueSlots),
    directory,
    body,
    regex: uniqueSlots.length === 0 ? null : new RegExp(source, 'u'),
  };
}

const COMPILED_BY_ID = new Map<string, CompiledTemplate>();
const STATIC_TEMPLATES = new Map<string, CompiledTemplate>();
const DYNAMIC_TEMPLATES: CompiledTemplate[] = [];
for (const entry of PATH_REGISTRY.entries) {
  if (entry.capability !== 'resolvable') continue;
  const compiled = compileTemplate(entry);
  COMPILED_BY_ID.set(entry.id, compiled);
  if (compiled.uniqueSlots.length === 0) STATIC_TEMPLATES.set(compiled.body, compiled);
  else DYNAMIC_TEMPLATES.push(compiled);
}

interface SlotGood { readonly ok: true; readonly value: string | number; }
interface SlotBad { readonly ok: false; readonly code: string; readonly message: string; }
type SlotVerdict = SlotGood | SlotBad;

function badSlot(slot: string, code: string, detail: string): SlotBad {
  return { ok: false, code, message: 'Slot <' + slot + '> ' + detail };
}

function typeLabel(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

function realDate(year: number, month: number, day: number): boolean {
  if (year < 1 || year > 9999 || month < 1 || month > 12 || day < 1) return false;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day <= days[month - 1];
}

function validateSlot(slot: string, raw: unknown, fromPath: boolean): SlotVerdict {
  if (slot === 'n' || slot === 'attempt') {
    if (fromPath) {
      if (typeof raw !== 'string' || !/^[1-9][0-9]*$/.test(raw)) {
        return badSlot(slot, 'INVALID_PARAM_VALUE', 'must be a positive safe integer without leading zeros.');
      }
      const parsed = Number(raw);
      if (!Number.isSafeInteger(parsed) || parsed <= 0 || String(parsed) !== raw) {
        return badSlot(slot, 'INVALID_PARAM_VALUE', 'must be a positive safe integer without leading zeros.');
      }
      return { ok: true, value: parsed };
    }
    if (typeof raw !== 'number') {
      return badSlot(slot, 'INVALID_PARAM_TYPE', 'must be provided as a number, not ' + typeLabel(raw) + '.');
    }
    if (!Number.isSafeInteger(raw) || raw <= 0) {
      return badSlot(slot, 'INVALID_PARAM_VALUE', 'must be a positive safe integer.');
    }
    return { ok: true, value: raw };
  }
  if (typeof raw !== 'string') {
    return badSlot(slot, 'INVALID_PARAM_TYPE', 'must be provided as a string, not ' + typeLabel(raw) + '.');
  }
  if (slot === 'date') {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
    if (match === null || !realDate(Number(match[1]), Number(match[2]), Number(match[3]))) {
      return badSlot(slot, 'INVALID_PARAM_VALUE', 'must be a real YYYY-MM-DD date.');
    }
    return { ok: true, value: raw };
  }
  if (slot === 'ext') {
    if (!/^[a-z0-9]{1,10}$/.test(raw)) {
      return badSlot(slot, 'INVALID_PARAM_VALUE', 'must be a lowercase alphanumeric extension of at most 10 characters.');
    }
    return { ok: true, value: raw };
  }
  if (slot === 'file' || slot === 'report') {
    if (Array.from(raw).length === 0 || Array.from(raw).length > 128 || raw.includes('..') || raw.endsWith('.')) {
      return badSlot(slot, 'INVALID_PARAM_VALUE', 'must be a controlled filename of at most 128 code points without .. or a trailing dot.');
    }
    if (!/^[\p{L}\p{N}_-][\p{L}\p{N}_.-]*$/u.test(raw)) {
      return badSlot(slot, 'INVALID_PARAM_VALUE', 'must be a controlled filename (letters, numbers, underscore, hyphen and safe inner dots).');
    }
    return { ok: true, value: raw };
  }
  if (slot === 'cloneKey') {
    if (/^[0-9a-f]{16}$/.test(raw)) return { ok: true, value: raw };
    const match = /^(.+)-([0-9a-f]{16})$/.exec(raw);
    if (match === null) {
      return badSlot(slot, 'INVALID_PARAM_VALUE', 'must be a lowercase 16-hex key, optionally prefixed by a sanitized name and hyphen.');
    }
    const name = match[1];
    if (name.length > 40 || !/^[A-Za-z0-9_][A-Za-z0-9._-]*$/.test(name) || name.endsWith('.') || name.endsWith('-')) {
      return badSlot(slot, 'INVALID_PARAM_VALUE', 'has an invalid sanitized clone-name prefix.');
    }
    return { ok: true, value: raw };
  }
  if (slot === 'projectKey') {
    if (!/^[0-9a-f]{64}$/.test(raw)) {
      return badSlot(slot, 'INVALID_PARAM_VALUE', 'must be exactly 64 lowercase hexadecimal characters.');
    }
    return { ok: true, value: raw };
  }
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(raw)) {
    return badSlot(slot, 'INVALID_PARAM_VALUE', 'must be a non-empty ASCII identifier of at most 128 letters, digits, underscore or hyphen.');
  }
  return { ok: true, value: raw };
}

const RESERVED_VALUES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  'task-evidence': { taskId: 'model-feedback' },
  'task-manifest': { taskId: 'model-feedback' },
  'tmp': { runId: 'operations' },
};

function reservedProblem(template: CompiledTemplate, values: ReadonlyMap<string, string | number>): SlotBad | undefined {
  const rules = RESERVED_VALUES[template.entry.id];
  if (rules === undefined) return undefined;
  for (const [slot, reserved] of Object.entries(rules)) {
    if (values.get(slot) === reserved) {
      return { ok: false, code: 'RESERVED_NAME', message: 'Slot <' + slot + '> uses reserved namespace value ' + JSON.stringify(reserved) + ' for template ' + template.entry.id + '.' };
    }
  }
  return undefined;
}

function freezeLocation(template: CompiledTemplate, path: string, params: Record<string, string | number>): LayoutPathLocation {
  return Object.freeze({
    id: template.entry.id,
    root: template.entry.root,
    template: template.entry.template,
    path,
    kind: template.directory ? 'directory' as const : 'file' as const,
    params: Object.freeze(params),
  });
}

function failure(reason: 'invalid' | 'unknown' | 'ambiguous', code: string, message: string, candidates?: readonly string[]): LayoutPathClassification {
  if (candidates !== undefined) {
    return Object.freeze({ ok: false as const, reason, code, message, candidates: Object.freeze([...candidates]) });
  }
  return Object.freeze({ ok: false as const, reason, code, message });
}

function success(template: CompiledTemplate, path: string, params: Record<string, string | number>): LayoutPathClassification {
  const location = freezeLocation(template, path, params);
  return Object.freeze({ ok: true as const, ...location });
}

export function generateLayoutPath(templateId: string, params: LayoutParams = {}): LayoutPathLocation {
  if (typeof templateId !== 'string' || templateId.trim() === '') {
    throw new LayoutPathError('INVALID_TEMPLATE_ID', 'generate', 'Template id must be a non-empty string.');
  }
  const entry = ENTRY_BY_ID.get(templateId);
  if (entry === undefined) {
    throw new LayoutPathError('UNKNOWN_TEMPLATE', 'generate', 'Unknown template id ' + JSON.stringify(templateId) + '.');
  }
  if (entry.capability === 'describe-only') {
    throw new LayoutPathError('DESCRIBE_ONLY', 'generate', 'Template ' + entry.id + ' is describe-only and cannot be expanded: ' + (entry.rejectionReason ?? 'independent binding is required') );
  }
  const template = COMPILED_BY_ID.get(entry.id);
  if (template === undefined) {
    throw new LayoutPathError('UNKNOWN_TEMPLATE', 'generate', 'Template ' + entry.id + ' has no compiled resolvable template.');
  }
  if (typeof params !== 'object' || params === null || Array.isArray(params)) {
    throw new LayoutPathError('INVALID_PARAMS', 'generate', 'Template ' + entry.id + ' requires a plain object of named parameters.');
  }
  const rawParams = params as unknown as Record<string, unknown>;
  for (const key of Object.keys(rawParams)) {
    if (!template.slotSet.has(key)) {
      throw new LayoutPathError('UNKNOWN_PARAM', 'generate', 'Template ' + entry.id + ' does not accept parameter <' + key + '>.');
    }
  }
  for (const slot of template.uniqueSlots) {
    if (!Object.hasOwn(rawParams, slot)) {
      throw new LayoutPathError('MISSING_PARAM', 'generate', 'Template ' + entry.id + ' is missing required parameter <' + slot + '>.');
    }
  }
  const values = new Map<string, string | number>();
  for (const slot of template.uniqueSlots) {
    const verdict = validateSlot(slot, rawParams[slot], false);
    if (!verdict.ok) throw new LayoutPathError(verdict.code, 'generate', verdict.message + ' (template ' + entry.id + ')');
    values.set(slot, verdict.value);
  }
  const reserved = reservedProblem(template, values);
  if (reserved !== undefined) throw new LayoutPathError(reserved.code, 'generate', reserved.message);
  let path = '';
  for (const token of template.tokens) {
    path += token.kind === 'text' ? token.value : String(values.get(token.name));
  }
  if (template.directory) path += '/';
  const resultParams: Record<string, string | number> = {};
  for (const slot of template.uniqueSlots) resultParams[slot] = values.get(slot)!;
  return freezeLocation(template, path, resultParams);
}

export function classifyLayoutPath(root: string, inputPath: string): LayoutPathClassification {
  if (typeof root !== 'string' || !ROOT_CODES.has(root)) {
    return failure('invalid', 'INVALID_ROOT', 'Root must be one of the nine registered root codes.');
  }
  if (typeof inputPath !== 'string') {
    return failure('invalid', 'INVALID_PATH', 'Path must be a string.');
  }
  if (inputPath.length === 0) return failure('invalid', 'EMPTY_PATH', 'Path must not be empty.');
  if (/[\u0000-\u001f\u007f]/.test(inputPath)) {
    return failure('invalid', 'CONTROL_CHARACTER', 'Path must not contain NUL or control characters.');
  }
  if (/\s/u.test(inputPath)) {
    return failure('invalid', 'WHITESPACE_PATH', 'Path must not contain whitespace; no trimming or normalization is performed.');
  }
  if (inputPath.includes('\\')) {
    return failure('invalid', 'BACKSLASH_PATH', 'Path must use POSIX separators, not backslashes.');
  }
  if (inputPath.startsWith('//')) {
    return failure('invalid', 'UNC_PATH', 'UNC-like and double-leading-slash paths are not relative POSIX paths.');
  }
  if (inputPath.startsWith('/')) {
    return failure('invalid', 'ABSOLUTE_PATH', 'Path must be relative to an explicitly selected registered root.');
  }
  if (/^[A-Za-z]:/.test(inputPath)) {
    return failure('invalid', 'DRIVE_PATH', 'Drive-letter paths are not accepted.');
  }
  const dirRequested = inputPath.endsWith('/');
  let body = inputPath;
  if (dirRequested) body = body.slice(0, -1);
  if (body.endsWith('/')) {
    return failure('invalid', 'EMPTY_SEGMENT', 'Path has an empty segment (including a double trailing slash).');
  }
  for (const segment of body.split('/')) {
    if (segment === '') return failure('invalid', 'EMPTY_SEGMENT', 'Path has an empty segment.');
    if (segment === '.') return failure('invalid', 'DOT_SEGMENT', 'Path has a . segment; no lexical normalization is performed.');
    if (segment === '..') return failure('invalid', 'PARENT_SEGMENT', 'Path has a .. segment; no lexical normalization is performed.');
  }
  const staticCandidate = STATIC_TEMPLATES.get(body);
  const staticMatch = staticCandidate !== undefined && staticCandidate.entry.root === root ? staticCandidate : undefined;
  if (staticMatch !== undefined) {
    if (staticMatch.directory !== dirRequested) {
      if (staticMatch.directory) return failure('invalid', 'MISSING_TRAILING_SLASH', 'Registered directory path requires exactly one trailing slash.');
      return failure('invalid', 'TRAILING_SLASH_FOR_FILE', 'Registered file path must not end with a slash.');
    }
    return success(staticMatch, body + (staticMatch.directory ? '/' : ''), {});
  }
  let firstInvalid: { readonly code: string; readonly message: string } | undefined;
  let firstMissingSlash: { readonly code: string; readonly message: string } | undefined;
  const wins: Array<{ readonly template: CompiledTemplate; readonly values: Map<string, string | number> }> = [];
  for (const template of DYNAMIC_TEMPLATES) {
    if (template.entry.root !== root) continue;
    if (template.regex === null) continue;
    const match = template.regex.exec(body);
    if (match === null) continue;
    const missingDirectorySlash = template.directory && !dirRequested;
    // Only the broad task-evidence directory wildcard shares its namespace with
    // unregistered file-shaped paths (for example an unsupported extension or a
    // missing date). Worktrees and tmp have no such file-family ambiguity and keep
    // INVALID_PARAM_VALUE even when their invalid slot contains a dot.
    const ambiguousEvidenceFileShape = missingDirectorySlash && template.entry.id === 'task-evidence' && /\.[^/]+$/u.test(body);
    if (template.directory !== dirRequested && !template.directory) {
      if (firstInvalid === undefined) {
        firstInvalid = { code: 'TRAILING_SLASH_FOR_FILE', message: 'Registered file path must not end with a slash.' };
      }
      continue;
    }
    const rawCaptures = new Map<string, string>();
    let captureIndex = 1;
    let bad: { readonly code: string; readonly message: string } | undefined;
    for (const token of template.tokens) {
      if (token.kind !== 'slot') continue;
      const raw = match[captureIndex++] ?? '';
      const prior = rawCaptures.get(token.name);
      if (prior !== undefined && prior !== raw) {
        bad = { code: 'DUPLICATE_SLOT_MISMATCH', message: 'Repeated slot <' + token.name + '> captured different values.' };
        break;
      }
      if (prior === undefined) rawCaptures.set(token.name, raw);
    }
    if (bad !== undefined) {
      if (!ambiguousEvidenceFileShape && firstInvalid === undefined) firstInvalid = bad;
      continue;
    }
    const values = new Map<string, string | number>();
    for (const slot of template.uniqueSlots) {
      const verdict = validateSlot(slot, rawCaptures.get(slot), true);
      if (!verdict.ok) {
        bad = { code: verdict.code, message: verdict.message + ' (template ' + template.entry.id + ')' };
        break;
      }
      values.set(slot, verdict.value);
    }
    if (bad !== undefined) {
      if (!ambiguousEvidenceFileShape && firstInvalid === undefined) firstInvalid = bad;
      continue;
    }
    const reserved = reservedProblem(template, values);
    if (reserved !== undefined) {
      if (!ambiguousEvidenceFileShape && firstInvalid === undefined) firstInvalid = { code: reserved.code, message: reserved.message };
      continue;
    }
    if (missingDirectorySlash) {
      if (firstMissingSlash === undefined) firstMissingSlash = { code: 'MISSING_TRAILING_SLASH', message: 'Registered directory path requires exactly one trailing slash.' };
      continue;
    }
    wins.push({ template, values });
  }
  if (wins.length > 1) {
    return failure('ambiguous', 'AMBIGUOUS_PATH', 'Path matches more than one resolvable template; no location is authorized.', wins.map((win) => win.template.entry.id));
  }
  if (wins.length === 1) {
    const win = wins[0];
    const resultParams: Record<string, string | number> = {};
    for (const slot of win.template.uniqueSlots) resultParams[slot] = win.values.get(slot)!;
    return success(win.template, body + (win.template.directory ? '/' : ''), resultParams);
  }
  if (firstInvalid !== undefined) return failure('invalid', firstInvalid.code, firstInvalid.message);
  if (firstMissingSlash !== undefined) return failure('invalid', firstMissingSlash.code, firstMissingSlash.message);
  return failure('unknown', 'UNKNOWN_PATH', 'Path is not registered by a resolvable template; describe-only entries and similar prefixes are never expanded.');
}

export interface LayoutGitProbeRequest {
  readonly args: readonly string[];
  readonly cwd: string;
  readonly env: NodeJS.ProcessEnv;
  readonly timeoutMs: number;
  readonly maxBuffer: number;
}
export type LayoutGitProbe = (request: LayoutGitProbeRequest) => string;

export interface LayoutWorkspaceLocation {
  readonly checkoutRoot: string;
  readonly workspaceRoot: string;
  readonly gitDir: string;
  readonly commonDir: string;
  readonly isLinked: boolean;
}

export interface LayoutLocatorOptions {
  readonly probe?: LayoutGitProbe;
  readonly env?: NodeJS.ProcessEnv;
  readonly timeoutMs?: number;
  readonly maxBuffer?: number;
}

export class LayoutLocatorError extends Error {
  readonly code: string;
  readonly stage: string;
  readonly reason: string;
  constructor(code: string, stage: string, reason: string) {
    super(stage + ': ' + reason);
    this.name = 'LayoutLocatorError';
    this.code = code;
    this.stage = stage;
    this.reason = reason;
  }
}

export const LAYOUT_GIT_TIMEOUT_MS = 5000;
export const LAYOUT_GIT_MAX_BUFFER = 1024 * 1024;

interface LocatorContext {
  readonly probe: LayoutGitProbe;
  readonly env: NodeJS.ProcessEnv;
  readonly timeoutMs: number;
  readonly maxBuffer: number;
}

interface ProbeErrorLike {
  readonly code?: unknown;
  readonly killed?: unknown;
  readonly signal?: unknown;
  readonly name?: unknown;
  readonly status?: unknown;
  readonly stderr?: unknown;
  readonly message?: unknown;
}

function textOf(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Buffer.isBuffer(value)) return value.toString('utf8');
  if (value instanceof Uint8Array) return Buffer.from(value).toString('utf8');
  return '';
}

function errorCode(error: unknown): string {
  if (error !== null && typeof error === 'object' && 'code' in error) {
    return String((error as { readonly code?: unknown }).code);
  }
  return error instanceof Error ? error.message : String(error);
}

export function defaultLayoutGitProbe(request: LayoutGitProbeRequest): string {
  return execFileSync('git', [...request.args], {
    cwd: request.cwd,
    env: request.env,
    encoding: 'utf8',
    timeout: request.timeoutMs,
    maxBuffer: request.maxBuffer,
    shell: false,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

const POISONED_GIT_ENV = [
  'GIT_DIR', 'GIT_WORK_TREE', 'GIT_COMMON_DIR', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY',
  'GIT_ALTERNATE_OBJECT_DIRECTORIES', 'GIT_NAMESPACE', 'GIT_PREFIX', 'GIT_CEILING_DIRECTORIES',
  'GIT_DISCOVERY_ACROSS_FILESYSTEM', 'GIT_SHALLOW_FILE', 'GIT_QUARANTINE_PATH', 'GIT_GRAFT_FILE',
  'GIT_REPLACE_REF_BASE', 'GIT_NO_REPLACE_OBJECTS', 'GIT_CONFIG_PARAMETERS', 'GIT_CONFIG_COUNT',
];

function sanitizeGitEnv(input: NodeJS.ProcessEnv | undefined): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...(input ?? process.env) };
  for (const key of Object.keys(env)) {
    if (POISONED_GIT_ENV.includes(key) || key.startsWith('GIT_CONFIG_KEY_') || key.startsWith('GIT_CONFIG_VALUE_')) {
      delete env[key];
    }
  }
  env.GIT_TERMINAL_PROMPT = '0';
  env.GIT_OPTIONAL_LOCKS = '0';
  env.GIT_PAGER = 'cat';
  env.PAGER = 'cat';
  env.LC_ALL = 'C';
  return env;
}

function mapProbeError(error: unknown, stage: string): LayoutLocatorError {
  const probeError = (error !== null && typeof error === 'object' ? error : {}) as ProbeErrorLike;
  const code = probeError.code;
  const message = textOf(probeError.message);
  const stderr = textOf(probeError.stderr);
  const combined = (message + '\n' + stderr).toLowerCase();
  const signal = probeError.signal;
  if (code === 'ETIMEDOUT' || probeError.killed === true || signal === 'SIGTERM' || signal === 'SIGKILL' || probeError.name === 'TimeoutError') {
    return new LayoutLocatorError('GIT_TIMEOUT', stage, 'git probe timed out' + (message !== '' ? ': ' + message : '') );
  }
  if (code === 'ENOENT' || code === 'EACCES' || code === 'EPERM') {
    return new LayoutLocatorError('GIT_UNAVAILABLE', stage, 'cannot start git (' + String(code) + ')' + (message !== '' ? ': ' + message : '') );
  }
  if (code === 'ENOBUFS' || combined.includes('maxbuffer')) {
    return new LayoutLocatorError('GIT_OUTPUT_LIMIT', stage, 'git probe exceeded its output budget.');
  }
  if (combined.includes('not a git repository') || combined.includes('invalid gitfile') || combined.includes('not a gitfile') || combined.includes('gitfile does not point to a valid repository')) {
    return new LayoutLocatorError('NOT_A_REPOSITORY', stage, 'git reported no usable repository or gitfile' + (stderr.trim() !== '' ? ': ' + stderr.trim().slice(0, 300) : '') );
  }
  const status = probeError.status;
  let reason = 'git probe failed';
  if (typeof status === 'number') reason += ' with exit status ' + String(status);
  if (stderr.trim() !== '') reason += ': ' + stderr.trim().slice(0, 300);
  else if (message !== '') reason += ': ' + message;
  return new LayoutLocatorError('GIT_PROBE_FAILED', stage, reason);
}

function probeText(context: LocatorContext, stage: string, args: readonly string[], cwd: string): string {
  const fullArgs = ['--no-optional-locks', '-c', 'core.quotePath=false', ...args];
  let output: unknown;
  try {
    output = context.probe({ args: fullArgs, cwd, env: context.env, timeoutMs: context.timeoutMs, maxBuffer: context.maxBuffer });
  } catch (error) {
    throw mapProbeError(error, stage);
  }
  if (typeof output !== 'string') {
    throw new LayoutLocatorError('MALFORMED_GIT_OUTPUT', stage, 'git probe did not return text.');
  }
  return output;
}

function parseScalar(raw: string, stage: string, label: string): string {
  let value = raw;
  if (value.includes('\0')) throw new LayoutLocatorError('MALFORMED_GIT_OUTPUT', stage, label + ' output contains NUL.');
  if (value.endsWith('\r\n')) value = value.slice(0, -2);
  else if (value.endsWith('\n')) value = value.slice(0, -1);
  if (value.length === 0 || value.includes('\n') || value.includes('\r')) {
    throw new LayoutLocatorError('MALFORMED_GIT_OUTPUT', stage, label + ' output must be exactly one non-empty line.');
  }
  return value;
}

function canonicalDirectory(input: string, base: string, stage: string, label: string): string {
  const absolute = isAbsolute(input) ? input : resolve(base, input);
  let real: string;
  try {
    real = realpathSync(absolute);
  } catch (error) {
    throw new LayoutLocatorError('OUTPUT_PATH_UNRESOLVABLE', stage, label + ' path cannot be resolved: ' + errorCode(error));
  }
  try {
    if (!statSync(real).isDirectory()) {
      throw new LayoutLocatorError('OUTPUT_PATH_NOT_DIRECTORY', stage, label + ' is not a directory.');
    }
  } catch (error) {
    if (error instanceof LayoutLocatorError) throw error;
    throw new LayoutLocatorError('OUTPUT_PATH_UNRESOLVABLE', stage, label + ' directory cannot be inspected: ' + errorCode(error));
  }
  return real;
}

function canonicalOutputDirectory(raw: string, base: string, stage: string, label: string): string {
  const scalar = parseScalar(raw, stage, label);
  return canonicalDirectory(scalar, base, stage, label);
}

function booleanOutput(raw: string, stage: string, label: string): boolean {
  const value = parseScalar(raw, stage, label);
  if (value === 'true') return true;
  if (value === 'false') return false;
  throw new LayoutLocatorError('MALFORMED_GIT_OUTPUT', stage, label + ' output was not true or false.');
}

interface RawWorktree { path: string; bare: boolean; }

function parseWorktreeRecords(raw: string, nul: boolean, stage: string): RawWorktree[] {
  if (typeof raw !== 'string') throw new LayoutLocatorError('MALFORMED_GIT_OUTPUT', stage, 'worktree list did not return text.');
  const records: RawWorktree[] = [];
  let current: RawWorktree | null = null;
  const finish = (): void => {
    if (current === null) return;
    if (current.path === '') throw new LayoutLocatorError('MALFORMED_GIT_OUTPUT', stage, 'worktree list record has no worktree path.');
    records.push(current);
    current = null;
  };
  const consume = (line: string): void => {
    if (line === '') {
      finish();
      return;
    }
    if (current === null) current = { path: '', bare: false };
    const space = line.indexOf(' ');
    const key = space === -1 ? line : line.slice(0, space);
    const value = space === -1 ? '' : line.slice(space + 1);
    if (key === 'worktree') current.path = value;
    else if (key === 'bare') current.bare = true;
  };
  if (nul) {
    for (const token of raw.split('\0')) consume(token);
  } else {
    if (raw.includes('\0')) throw new LayoutLocatorError('MALFORMED_GIT_OUTPUT', stage, 'plain worktree list contains NUL.');
    for (const line of raw.split(/\r?\n/)) consume(line);
  }
  finish();
  if (records.length === 0) throw new LayoutLocatorError('MALFORMED_GIT_OUTPUT', stage, 'worktree list returned no worktree records.');
  return records;
}

function worktreeRecords(context: LocatorContext, cwd: string): RawWorktree[] {
  try {
    const raw = probeText(context, 'worktree-list', ['worktree', 'list', '--porcelain', '-z'], cwd);
    return parseWorktreeRecords(raw, true, 'worktree-list');
  } catch (error) {
    if (error instanceof LayoutLocatorError && error.code === 'GIT_PROBE_FAILED' && /unknown switch.*z|unknown option.*z/i.test(error.reason)) {
      const raw = probeText(context, 'worktree-list', ['worktree', 'list', '--porcelain'], cwd);
      return parseWorktreeRecords(raw, false, 'worktree-list');
    }
    throw error;
  }
}

function existingWorktreeDirectory(rawPath: string, cwd: string): string | null {
  try {
    const absolute = isAbsolute(rawPath) ? rawPath : resolve(cwd, rawPath);
    const real = realpathSync(absolute);
    return statSync(real).isDirectory() ? real : null;
  } catch {
    return null;
  }
}

function verifyMainWorktree(context: LocatorContext, workspaceRoot: string, commonDir: string): void {
  const check = (args: readonly string[], label: string, expected: string): void => {
    let raw: string;
    try {
      raw = probeText(context, 'main-verification', args, workspaceRoot);
    } catch (error) {
      if (error instanceof LayoutLocatorError) {
        throw new LayoutLocatorError('MAIN_WORKTREE_UNPROVABLE', 'main-verification', 'cannot verify registered main worktree for ' + label + ': ' + error.code + ': ' + error.reason);
      }
      throw error;
    }
    let actual: string;
    try {
      actual = canonicalOutputDirectory(raw, workspaceRoot, 'main-verification', label);
    } catch (error) {
      if (error instanceof LayoutLocatorError) {
        throw new LayoutLocatorError('MAIN_WORKTREE_UNPROVABLE', 'main-verification', 'cannot verify registered main worktree for ' + label + ': ' + error.code + ': ' + error.reason);
      }
      throw error;
    }
    if (actual !== expected) {
      throw new LayoutLocatorError('IDENTITY_CONTRADICTION', 'main-verification', label + ' expected ' + expected + ' but git reported ' + actual + '.');
    }
  };
  check(['rev-parse', '--path-format=absolute', '--show-toplevel'], 'main show-toplevel', workspaceRoot);
  check(['rev-parse', '--absolute-git-dir'], 'main git dir', commonDir);
  check(['rev-parse', '--path-format=absolute', '--git-common-dir'], 'main common dir', commonDir);
}

export function locateLayoutWorkspace(startDir: string, options: LayoutLocatorOptions = {}): LayoutWorkspaceLocation {
  if (typeof startDir !== 'string' || startDir.length === 0 || startDir.includes('\0')) {
    throw new LayoutLocatorError('INVALID_START_DIRECTORY', 'start', 'start directory must be a non-empty path string without NUL.');
  }
  let startReal: string;
  try {
    startReal = realpathSync(resolve(startDir));
  } catch (error) {
    throw new LayoutLocatorError('START_DIRECTORY_UNAVAILABLE', 'start', 'cannot resolve start directory: ' + errorCode(error));
  }
  try {
    if (!statSync(startReal).isDirectory()) {
      throw new LayoutLocatorError('NOT_A_DIRECTORY', 'start', 'start path is not a directory.');
    }
  } catch (error) {
    if (error instanceof LayoutLocatorError) throw error;
    throw new LayoutLocatorError('START_DIRECTORY_UNAVAILABLE', 'start', 'cannot inspect start directory: ' + errorCode(error));
  }
  const timeoutMs = options.timeoutMs ?? LAYOUT_GIT_TIMEOUT_MS;
  const maxBuffer = options.maxBuffer ?? LAYOUT_GIT_MAX_BUFFER;
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || !Number.isSafeInteger(maxBuffer) || maxBuffer <= 0) {
    throw new LayoutLocatorError('INVALID_OPTIONS', 'start', 'probe timeoutMs and maxBuffer must be positive bounded values.');
  }
  const probe = options.probe ?? defaultLayoutGitProbe;
  if (typeof probe !== 'function') {
    throw new LayoutLocatorError('INVALID_OPTIONS', 'start', 'probe must be a function.');
  }
  const context: LocatorContext = { probe, env: sanitizeGitEnv(options.env), timeoutMs, maxBuffer };
  const bare = booleanOutput(probeText(context, 'bootstrap', ['rev-parse', '--is-bare-repository'], startReal), 'bootstrap', 'is-bare-repository');
  if (bare) throw new LayoutLocatorError('BARE_REPOSITORY', 'bootstrap', 'git reports a bare repository; no main worktree root exists.');
  const inside = booleanOutput(probeText(context, 'bootstrap', ['rev-parse', '--is-inside-work-tree'], startReal), 'bootstrap', 'is-inside-work-tree');
  if (!inside) throw new LayoutLocatorError('NOT_A_WORKTREE', 'bootstrap', 'start directory is inside a git directory but not inside a worktree.');
  const checkoutRoot = canonicalOutputDirectory(
    probeText(context, 'checkout-root', ['rev-parse', '--path-format=absolute', '--show-toplevel'], startReal),
    startReal, 'checkout-root', 'checkout root',
  );
  const gitDir = canonicalOutputDirectory(
    probeText(context, 'git-dir', ['rev-parse', '--absolute-git-dir'], startReal),
    startReal, 'git-dir', 'git dir',
  );
  const commonDir = canonicalOutputDirectory(
    probeText(context, 'common-dir', ['rev-parse', '--path-format=absolute', '--git-common-dir'], startReal),
    startReal, 'common-dir', 'common dir',
  );
  const rawRecords = worktreeRecords(context, startReal);
  if (rawRecords[0].bare) {
    throw new LayoutLocatorError('UNSUPPORTED_TOPOLOGY', 'worktree-list', 'the registered main worktree is bare; this topology is unsupported.');
  }
  const firstPath = rawRecords[0].path;
  const workspaceRoot = firstPath === '' ? null : existingWorktreeDirectory(firstPath, startReal);
  if (workspaceRoot === null) {
    throw new LayoutLocatorError('MAIN_WORKTREE_UNPROVABLE', 'worktree-list', 'git worktree list did not provide a resolvable main worktree directory.');
  }
  if (workspaceRoot === commonDir) {
    throw new LayoutLocatorError('UNSUPPORTED_TOPOLOGY', 'worktree-list', 'the main worktree path equals the common git directory; this topology is unsupported.');
  }
  const currentMatches = rawRecords.filter((record) => existingWorktreeDirectory(record.path, startReal) === checkoutRoot);
  if (currentMatches.length === 0) {
    throw new LayoutLocatorError('CURRENT_WORKTREE_UNREGISTERED', 'worktree-list', 'git did not register the current checkout root in its worktree list.');
  }
  if (currentMatches.length > 1) {
    throw new LayoutLocatorError('IDENTITY_CONTRADICTION', 'worktree-list', 'git registered the current checkout root more than once.');
  }
  const isLinked = gitDir !== commonDir;
  if ((checkoutRoot === workspaceRoot) !== !isLinked) {
    throw new LayoutLocatorError('IDENTITY_CONTRADICTION', 'identity', 'checkout root, git dir and common dir contradict main versus linked worktree identity.');
  }
  verifyMainWorktree(context, workspaceRoot, commonDir);
  const fromCheckout = relative(checkoutRoot, startReal);
  if (fromCheckout !== '' && (fromCheckout.startsWith('..') || isAbsolute(fromCheckout))) {
    throw new LayoutLocatorError('IDENTITY_CONTRADICTION', 'identity', 'resolved start directory is outside the git-reported checkout root.');
  }
  return Object.freeze({ checkoutRoot, workspaceRoot, gitDir, commonDir, isLinked });
}
