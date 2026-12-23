{
  "schemaVersion": 1,
  "contractKind": "project-flow-exec-contract",
  "task": {
    "id": "PF-TOKEN-02-EVAL-01-T2",
    "title": "JSONL 记录汇总 core 与只读 CLI",
    "plan_version": 1,
    "preparation_status": "prepared",
    "role": "builder",
    "owner": "evaluation-builder",
    "reviewer": "lead",
    "risk": "L2",
    "review_level": "L2",
    "read_only": false,
    "repo": {
      "path": "/Applications/My_everything/dsh/project-flow",
      "branch": "main",
      "head": "b2a25d567ec485b719eb5f4426d7b8f4795c12d2",
      "tree": "a83656aba98232b438eb17b6d41430a1e27f6c7d"
    },
    "planning_source": {
      "proposal": "docs/engineering/plans/next-phase-20261222/PLAN.md",
      "note": "PF-TOKEN-02-EVAL-01 的四道冻结评估题之一；Astra 起草待 lead 审签；仅供隔离评估，不得在 main 落实施。"
    },
    "objective": "新增 src/core/jsonl-summary.ts 与 src/tools/jsonl-summary.ts：逐行汇总 JSON 对象记录和键集合，并实现可脚本读取的只读 CLI；tests/jsonl-summary.test.ts 覆盖正反例。",
    "dependencies": [
      "供 PF-TOKEN-02-EVAL-01 的真实工具多题对照使用；D2 harness 负责执行/判分，本任务只定义题面与期望代码行为。"
    ],
    "required_reading": [
      {
        "path": "skills/project-flow-builder/SKILL.md",
        "section": "builder 交付与回执约定"
      },
      {
        "path": "AGENTS.md",
        "section": "角色、路径与硬规则"
      }
    ]
  },
  "sources": {
    "task": {
      "sha256": "b5df6025129f47619abc210a7907fa15fa0b7a4f6675eeb70c96ed71e8bf71ad",
      "byteLength": 6491,
      "scope": "complete raw task-package JSON bytes; no summarization"
    },
    "book": {
      "sha256": "23fd17bac4cfd8f968fa944529d9ce489e76a787bee3e8d4e070d7921513de66",
      "byteLength": 4003,
      "scope": "complete raw task-book Markdown bytes including frontmatter"
    },
    "integrity": {
      "algorithm": "sha256",
      "digest_function": "canonicalAuthoringTaskBookDigest",
      "joint_digest": "f017313b177f9d3a2cb238cade6749192683859db2624896833c8bccd120e2ad",
      "declared_digest": "f017313b177f9d3a2cb238cade6749192683859db2624896833c8bccd120e2ad",
      "planning_digest": "a88227f6f5b7d571cc6f13c055ffeb389ad43c2690d0cfcdc11fd0308b465829",
      "planning_only_authority": false,
      "legacy_planning_only_accepted": false,
      "scope": "joint authority over task package and task book; planning-only digest is never authority"
    }
  },
  "criteria": [
    {
      "id": "C1",
      "statement": "src/core/jsonl-summary.ts 导出纯函数 summarizeJsonl(text: string)，返回 {nonEmptyLines,validObjects,invalidLines,keys}：按 \n 分行、删每行末尾至多一个 \\r、trim 后空的行忽略；JSON.parse 后仅非 null 非数组对象计 validObjects 并把其自有顶层 key 加入 keys；解析失败/数组/null/标量计 invalidLines；keys 去重并默认字典序排序。空输入四值为 0,0,0,[]。",
      "evidence": "node --test tests/jsonl-summary.test.ts"
    },
    {
      "id": "C2",
      "statement": "src/tools/jsonl-summary.ts 仅支持 `--file=<path>` 与可选 `--json`；成功读取一个 JSONL 文件并 exit 0（即使含无效行）；--json stdout 为一行 JSON {schemaVersion:1,ok:true,nonEmptyLines,validObjects,invalidLines,keys}。缺参数/未知或重复选项/读文件失败 exit 2，不打印堆栈；--json 时给出带 USAGE 或 IO code 的 JSON error。",
      "evidence": "docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T2/C2.md"
    },
    {
      "id": "C3",
      "statement": "tests/jsonl-summary.test.ts 使用 node:test + strict assert 且至少 8 个用例，覆盖空/CRLF/合法对象/数组/null/标量/坏 JSON/键排序/CLI 成功及 IO 失败的退出行为；node --test、npm run typecheck、npm run docs:check exit 0；只改 allowed_paths 并交十节回执。",
      "evidence": "docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T2/C3.md"
    }
  ],
  "allowed_paths": [
    "src/core/jsonl-summary.ts",
    "src/tools/jsonl-summary.ts",
    "tests/jsonl-summary.test.ts",
    "docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T2/**",
    "docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-T2.md"
  ],
  "forbidden_paths": [
    ".git/**",
    ".worktrees/**",
    ".flow.json",
    "gate.json",
    "package.json",
    "package-lock.json",
    "tsconfig.json",
    "models.json",
    "models.example.json",
    "docs/kit/**",
    "docs/engineering/plans/**",
    "docs/engineering/review/**",
    "docs/engineering/ledger/**",
    "docs/engineering/experience/**",
    "docs/engineering/audit/**",
    "docs/engineering/evidence/agent-runs.jsonl",
    "docs/engineering/evidence/quota.jsonl",
    "docs/engineering/evidence/runs.jsonl",
    "docs/engineering/evidence/index.json",
    "docs/engineering/evidence/gate-latest.json",
    "docs/engineering/tasks/PF-TOKEN-02-EVAL-01.task.json",
    "docs/engineering/tasks/任务书-PF-TOKEN-02-EVAL-01.md",
    "docs/engineering/evidence/PF-TOKEN-02-EVAL-01/**",
    "PF-TOKEN-02-EVAL-01-T2.task.json",
    "docs/engineering/tasks/PF-TOKEN-02-EVAL-01-T2.task.json",
    "docs/engineering/tasks/任务书-PF-TOKEN-02-EVAL-01-T2.md"
  ],
  "non_goals": [
    "不实现或交付其它题目；不修改非 allowed 的既有源码/测试/文档；不联网、不调用真实模型/宿主；不把此评估题并入产品或正式任务账本。"
  ],
  "red_lines": [
    "只写 allowed_paths；task JSON/书答案是只读评估输入，不得改写。",
    "不得造测试通过或更改评分器/答案；本任务的 grader 在隔离控制目录，不在本仓库可读范围。",
    "无网络、无真实模型、无依赖；失败留证不掩盖。"
  ],
  "self_check": [
    "node --test tests/jsonl-summary.test.ts",
    "npm run typecheck && npm run docs:check && npm run check",
    "node src/cli.ts task validate --task=docs/engineering/tasks/PF-TOKEN-02-EVAL-01-T2.task.json --json",
    "node src/cli.ts check-return --task=docs/engineering/tasks/PF-TOKEN-02-EVAL-01-T2.task.json --receipt=docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-T2.md --base=\"${PF_SETUP_OID:?}\" --json",
    "git diff --check \"${PF_SETUP_OID:?}\" && git status --short"
  ],
  "experience": {
    "note": "此评估题不使用注入经验，以免不同于另一臂或引入外部提示；candidates/rejected/added 均空。",
    "candidates": [],
    "rejected": [],
    "added": []
  },
  "doc_impact": {
    "note": "只新增题面要求的源/测试文件和评估所需证据/回执，不改既有产品文档。"
  },
  "output_schema": {
    "sections": [
      "一句话结果",
      "变更文件",
      "逐条判据结论",
      "验证证据",
      "未验证",
      "自决记录",
      "需要人工复核",
      "需要决定",
      "经验系统交付检查",
      "本次发现"
    ],
    "receipt": "docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-T2.md",
    "format": "delivery_receipt",
    "status_values": [
      "READY_FOR_REVIEW",
      "DONE_WITH_UNVERIFIED",
      "BLOCKED"
    ]
  },
  "estimate": {
    "minutes": 30,
    "extensionMinutes": 15,
    "confidence": "medium",
    "basis": "评估用小型多文件实现题；只供 D2 的隔离真实运行比较，不是产品交付。",
    "calls": null,
    "tokens": null
  },
  "delivery": {
    "requireCommit": true,
    "checkReturn": true,
    "base": "HEAD"
  },
  "receipt_obligations": {
    "receipt": "docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-T2.md",
    "format": "delivery_receipt",
    "required_sections": [
      "一句话结果",
      "变更文件",
      "逐条判据结论",
      "验证证据",
      "未验证",
      "自决记录",
      "需要人工复核",
      "需要决定",
      "经验系统交付检查",
      "本次发现"
    ],
    "status_values": [
      "READY_FOR_REVIEW",
      "DONE_WITH_UNVERIFIED",
      "BLOCKED"
    ],
    "require_commit": true,
    "require_check_return": true,
    "delivery_base": "HEAD",
    "obligations": [
      "Write the delivery receipt to docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-T2.md with exactly these required sections in declared order: 一句话结果, 变更文件, 逐条判据结论, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现.",
      "Receipt frontmatter must contain six non-empty fields: title, doc_type, status, owner, last_verified, verified_against (the full tested commit OID).",
      "Use only the declared status values: READY_FOR_REVIEW, DONE_WITH_UNVERIFIED, BLOCKED.",
      "Under 变更文件 list every changed repository-relative path once per line in backticks; every path must be inside allowed_paths.",
      "Under 逐条判据结论 cover every criterion ID and state its observable verdict and evidence; never omit or summarize away a criterion.",
      "Under 验证证据 include real commands, exit codes, key outputs and a genuine red-before-green pair; never claim independent review or gate outcomes.",
      "Run check-return against the fixed delivery base before handoff; requireCommit=true means local commits only and no push.",
      "Do not run gate, do not push, and do not edit the frozen task package, task book, authoring digest or runtime facts to force success.",
      "Record experience adoption/rejection, six-field new findings and every decision needed from lead in the receipt.",
      "Any supplement is an appendix only: it cannot remove, relax or override a condition in the complete frozen core contract."
    ]
  },
  "authoring": {
    "seat": "Astra",
    "output_ref": "astra-01/PF-TOKEN-02-EVAL-01-T2/v1",
    "content_sha256": "f017313b177f9d3a2cb238cade6749192683859db2624896833c8bccd120e2ad"
  },
  "runtime": {
    "schemaVersion": 1,
    "taskId": "PF-TOKEN-02-EVAL-01-T2",
    "planVersion": 1,
    "dispatchId": "pf-token-02-eval-01-r2-T2-ROLE_VIEW",
    "role": "builder",
    "workdir": "/private/tmp/pf-token-02-eval-01-r2/clones/T2-V",
    "sourceHead": "b2a25d567ec485b719eb5f4426d7b8f4795c12d2",
    "sourceTree": "a83656aba98232b438eb17b6d41430a1e27f6c7d",
    "baseline": "b2a25d567ec485b719eb5f4426d7b8f4795c12d2",
    "budget": {
      "approvedMinutes": 30,
      "approvedExtensionMinutes": 15,
      "approvalRef": "LEAD-P3-BUDGET-R2-2026-12-23"
    },
    "budget_is_recorded_fact_only": true,
    "budget_grants_permission": false,
    "actual": {
      "head": "b2a25d567ec485b719eb5f4426d7b8f4795c12d2",
      "tree": "a83656aba98232b438eb17b6d41430a1e27f6c7d",
      "branch": null,
      "clean": true
    },
    "checks": {
      "sourceHeadResolves": true,
      "sourceHeadTree": "a83656aba98232b438eb17b6d41430a1e27f6c7d",
      "sourceHeadTreeEqualsDeclaredSourceTree": true,
      "sourceHeadIsAncestorOfActualHead": true,
      "baselineResolves": true,
      "baselineIsAncestorOfActualHead": true
    }
  },
  "stopping_rules": [
    "Stop and report whenever any validation finding has severity error; never emit an authoritative contract over a failed preflight.",
    "Write only inside allowed_paths; forbidden_paths are read-only and must never be touched.",
    "Do not run gate, review, push, merge or rebase, and do not widen task scope; sign-off and independent audit belong to lead.",
    "Do not call networks or real models, read credentials, install dependencies, or infer any budget from the environment.",
    "Never edit the frozen task package, task book, authoring digest or runtime facts to make a check pass.",
    "On runtime drift, wrong role or path conflict, stop and report to lead instead of fabricating runtime or identity values.",
    "A human supplement is an appendix only and cannot delete, override or weaken any part of the frozen core contract.",
    "If required runtime, authoring or git facts cannot be verified, leave the state unresolved and reject with a finding rather than guessing."
  ]
}
