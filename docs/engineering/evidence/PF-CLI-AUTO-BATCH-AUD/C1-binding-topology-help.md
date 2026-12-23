# C1 — 整批基线绑定、合并拓扑、CLI 发现与只读边界

审计时刻(UTC): 2026-12-23T17:17:42Z

## lead 显式绑定（来源：Wave 3 统一独立审计派工补充）

| 绑定 | OID |
|---|---|
| D_BATCH（PF_BATCH_D_OID） | 1528e24b68782064be8d921c2476e6e075880d4c |
| D_BATCH tree（PF_BATCH_D_TREE） | 686379a9e239104593bff1b0ff2ba09c245abefd |
| S_BATCH（原始 setup, PF_BATCH_S_OID；=PF_BATCH_AUD_SETUP_OID） | 41516468a44798ece62f02f488a00a416d39df2d |
| S_W2（Wave 2 基线, PF_W2_SETUP_OID） | 376e85834cf0da4eb1a829e046251ff7a00a5b35 |
| Wave1 delivery | 8f53f762773d9c995d70f3033fef2c44f03b7067 |
| Wave1 manifest | 103199f00d5126ba1b91486e6b2ce2c08262b319 |
| Wave1 adapters | b79aa8949fbd8eda242b442ca66ad825e11b2e5d |
| Wave1 preflight | 1d77d910b843ad5d959b730976a0677ed36dbb2a |
| PF_BATCH_WORKTREE | /Applications/My_everything/dsh/project-flow/.worktrees/pf-cli-auto-wave2 |

## 对象与拓扑实读
```
$ git -C WT rev-parse HEAD HEAD^{tree}
1528e24b68782064be8d921c2476e6e075880d4c
686379a9e239104593bff1b0ff2ba09c245abefd
$ git -C WT branch --show-current
pf-cli-auto-wave2
$ git -C WT status --porcelain=v1
[porcelain lines=0]
$ git -C main rev-parse HEAD HEAD^{tree}
41516468a44798ece62f02f488a00a416d39df2d
0fe51e1c3081f1450fbfae9e620f0d5a1deb9cbf
$ git merge-base --is-ancestor D main
exit=1
$ for each binding: git merge-base --is-ancestor <oid> D_BATCH
41516468a44798ece62f02f488a00a416d39df2d -> exit=0
376e85834cf0da4eb1a829e046251ff7a00a5b35 -> exit=0
8f53f762773d9c995d70f3033fef2c44f03b7067 -> exit=0
103199f00d5126ba1b91486e6b2ce2c08262b319 -> exit=0
b79aa8949fbd8eda242b442ca66ad825e11b2e5d -> exit=0
1d77d910b843ad5d959b730976a0677ed36dbb2a -> exit=0
$ git log --format=... --first-parent D_BATCH (top)
1528e24 376e858 feat(cli): wire five CLI automation entry points
376e858 3edc5c4 8f53f76 merge(pf): Wave 1 delivery into CLI automation integration
3edc5c4 9215261 1d77d91 merge(pf): Wave 1 preflight into CLI automation integration
9215261 6973011 b79aa89 merge(pf): Wave 1 adapters into CLI automation integration
6973011 4151646 103199f merge(pf): Wave 1 manifest into CLI automation integration
4151646 0f67955 chore(pf): freeze CLI automation parallel batch and unified audit tasks
0f67955 b2e4a86 9d6c7d3 merge(pf): integrate accepted dual-seat offline workflow and rework chain
b2e4a86 2a3ec17 docs(pf): adopt dual-seat rework acceptance and record ACCEPTED_WITH_LIMITATION
2a3ec17 37af6af chore(pf): widen dual-seat rework-02 scope to sync custody digest
37af6af 35910fb chore(pf): freeze dual-seat rework-02 paired task
35910fb f233a63 docs(pf): record dual-seat rework re-audit CHANGES_REQUESTED
f233a63 f97c107 chore(pf): widen dual-seat rework scope for readonly routing tests
$ parents of Wave1 commits (expect unique parent=S_BATCH)
8f53f762773d9c995d70f3033fef2c44f03b7067 parents: 41516468a44798ece62f02f488a00a416d39df2d
103199f00d5126ba1b91486e6b2ce2c08262b319 parents: 41516468a44798ece62f02f488a00a416d39df2d
b79aa8949fbd8eda242b442ca66ad825e11b2e5d parents: 41516468a44798ece62f02f488a00a416d39df2d
1d77d910b843ad5d959b730976a0677ed36dbb2a parents: 41516468a44798ece62f02f488a00a416d39df2d
1528e24b68782064be8d921c2476e6e075880d4c parents: 376e85834cf0da4eb1a829e046251ff7a00a5b35
```

## CLI 发现与帮助（只读，全部 exit 0，stdout 非空，stderr=空）

实测 summary:

```
node src/cli.ts help => exit=0 stdout_bytes=35108 stderr_bytes=0
node src/cli.ts help delivery => exit=0 stdout_bytes=1449 stderr_bytes=0
node src/cli.ts help contract => exit=0 stdout_bytes=1514 stderr_bytes=0
node src/cli.ts help receipt => exit=0 stdout_bytes=1686 stderr_bytes=0
node src/cli.ts task preflight --help => exit=0 stdout_bytes=2248 stderr_bytes=0
node src/cli.ts evidence manifest --help => exit=0 stdout_bytes=2169 stderr_bytes=0
```

帮助中只读/机械边界关键行（grep，全量见 logs/C1-help.log）:
```
12:  flow role-view: offline product entry over the accepted role-view core; it does not run models, access the network or call host services.
15:  flow dual-seat: offline builder-to-read-only-reviewer workflow over the existing runTask path; isolation is a path/process/role capability layer, not an OS sandbox (it cannot prevent chmod or host-level access); no real model, network, signature identity, concurrency or automatic retry.
20:  flow run run-continue flags: --run-continue-state=<file> and --run-continue-observation=<file> must be paired and non-empty; the state JSON is read and validated read-only before any attempt, the observation sidecar is read once after the attempt/fallback loop, and an advisory decision summary is reported only (never re-spawns, never writes nextState/state/observation, never changes ok or exit code); mutually exclusive with --dry-run, --budget-ledger/--budget-approval-ref, --run-evidence-root/--run-evidence-label and --managed; missing or malformed observation reports unknown/stop.
66:  ready      Explain read-only task readiness from an explicit local JSON snapshot; never dispatches.
67:  loop       Explicit offline event journal: flow loop init --journal=<file> --loop-id=<id> --task-id=<id> --builder=<id> --reviewer=<id> [--json];
69:             Bounded one-round receipt -> mechanical check -> review -> rework/requester receipt state machine; five separate evidence kinds:
70:             process_exit, delivery_received, mechanical_check, review_opinion, requester_receipt.
71:             builder/reviewer are caller-supplied labels (not authenticated); record is idempotent and fail-closed; status is read-only;
72:             no spawn, no model, no network. Dispatch ids: <loopId>:review:1 and <loopId>:rework:1, each emitted at most once.
73:  planner intake  Read-only projection of one explicit JSON snapshot (schemaVersion=1): requirements[],
79:             Reads only --snapshot; writes no files and calls no model, network or host.
106:            that can be pasted directly to codex / mimo / copilot / a human executor; read-only: no dispatch, no process, no receipt.
107:            The prompt contains: the read-only boundary for review roles, the role playbook (auditor playbook for review roles), the task book generated by flow brief,
137:  runs      Read-only query of the dispatch ledger docs/engineering/evidence/agent-runs.jsonl, for the lead/auditor
157:            plus the attribution diagnostics and the reproducible draw seed. Read-only: no ledger, no processes.
180:            suggest searches candidates by role/path/tag and prints hit reasons; read-only, does not adopt, change ledgers or touch the kit.
202:  project-status  Read-only PF observation envelope (schema=project-status.v1): discover .flow.json projects inside
208:            paths are never opened; the git probe is read-only (--no-optional-locks rev-parse); nothing is written.
213:  scorecard Read-only scorecard.v1 envelope (schema=scorecard.v1; contract: docs/engineering/plans/PF-OBS-02S-scorecard-v1.md):
257:            status is read-only: list each step as done/todo/blocked and the next step; next advances one step; run advances to a manual step.
264:            and refuses to overwrite an existing output file (original preserved); validate is read-only and reuses the shared
269:  task preflight  Read-only author preflight before dispatch: task validate, authoring canonical digest and book binding, placeholder and stale-id
270:            scanning, and optional frozen read-only input sha256 checks. It needs no runtime.json, never writes, never executes a task-book command,
274:            create writes atomically and refuses an existing --out without --force; verify is read-only and reports all missing/extra/size/sha mismatch/symlink findings.
278:            --force exits 2 and leaves the file untouched); check reports byte/line mechanical findings only (not acceptance). Exit 0 no findings / 1 findings / 2 usage, IO or input error.
279:  delivery  Read-only mechanical delivery preflight in one call: taskValidate, receiptPreflight, checkReturn and git --no-optional-locks diff --check <base>.
280:            Exit 0 all executed checks pass / 1 a mechanical check failed / 2 usage, input or environment error. Mechanical preflight only: it does not
310:boundary: "mechanical-preflight-only"
312:Run four read-only mechanical preflight checks in one call:
319:            1 at least one executed mechanical check failed;
327:This boundary is mechanical preflight only: it does not replace independent audit, gate, or ACCEPTED.
329:This command is read-only and never writes files, locks, or git state.
339:Local git facts are gathered read-only with git --no-optional-locks, exactly as the
349:  Read-only: recompiles from the supplied task/book/runtime/supplement sources and
361:Mechanical receipt product CLI: deterministic skeleton and read-only preflight.
377:mechanical findings (not acceptance), 1 means findings (including STDOUT_MISMATCH
391:Read-only author preflight for a task package before dispatch (boundary: "author-preflight-only").
394:placeholders and stale other-task ids, and can verify optional frozen read-only inputs.
403:  --frozen-inputs=<file.json>  Extra frozen read-only inputs: { "schemaVersion": 1, "inputs": [{ "path", "sha256", "note?" }] }.
434:verify   Read-only. Validates manifest JSON/schema and recomputes entriesSha256, then rescans
```
