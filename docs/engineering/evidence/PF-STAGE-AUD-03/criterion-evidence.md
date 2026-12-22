# PF-STAGE-AUD-03 / C4 24 条判据证据抽验与四支新增测试

- 日期：2026-12-22；工作目录：各支 final worktree；Node v24.14.1。
- 方法：对每包 task JSON `criteria[].statement`（唯一判据）与 `criteria[].evidence`（实际指向 `docs/engineering/evidence/<ID>/C1.md`…`C6.md`）、被审回执逐条结论、实现/测试与真实 diff 逐条读回；执行四支新增测试并保存原始日志。

## 新增测试实跑（本席独立执行）

命令（各支 cwd=其 final worktree 根）：`node --test tests/<name>.test.ts`，原始日志 `test-*.log`，退出码 `tests-exit.txt`。

| 包 | 测试文件 | exit | tests | pass | fail | cancelled | skipped | todo | duration_ms |
|---|---|---|---|---|---|---|---|---|---|
| PF-TOKEN-02 | `tests/role-view.test.ts` | 0 | 30 | 30 | 0 | 0 | 0 | 0 | 2121.116209 |
| PF-BUDGET-GATE-01 | `tests/budget-gate.test.ts` | 0 | 37 | 37 | 0 | 0 | 0 | 0 | 17105.874583 |
| PF-RUN-EVIDENCE-01 | `tests/run-evidence.test.ts` | 0 | 33 | 33 | 0 | 0 | 0 | 0 | 27459.05375 |
| PF-RUN-CONTINUE-01 | `tests/run-continue.test.ts` | 0 | 42 | 42 | 0 | 0 | 0 | 0 | 1477.738 |

与起草申报 30/37/33/42 相符；四份 `tests-exit.txt` 均 `exit=0`。

## 4 × 6 逐条核对表

### PF-TOKEN-02

| 判据 | 声明/定位（file:line） | 本席执行的只读命令或读回（exit/关键输出） | 判定 |
|---|---|---|---|
| C1 | `C1.md`：核心导出、完整 view、无损哨兵、源哈希限制；`src/core/role-view.ts:281-334`（compileRoleView，对象 315-323，序列化 324）、`41-51`（非权威 guidance）。测试 `tests/role-view.test.ts:121-188`（7 个 C1）。 | 读回实现；`node --test tests/role-view.test.ts` exit 0，30/30；测试逐值 deepEqual 全部字段并独立重算 sha256/字节长度。 | met |
| C2 | `C2.md`：四角色同合同、仅 role/guidance 差异、重编译逐字节校验 `ROLE_VIEW_DRIFT`；`src/core/role-view.ts:46-51,336-372`；测试 `:190-319`。 | 读回 `checkRoleView` 先 `compileRoleView` 再 `viewRaw !== compiled.view` → `ROLE_VIEW_DRIFT`；测试断言四角色与改 objective/条件/路径/role/guidance/hash/一字节均拒；套件 exit 0。 | met |
| C3 | `C3.md`：坏输入/缺字段/占位/未知 role 拒；`digest_function`、联合/声明/authoring 同值、两个 planning 布尔 false；旧摘要拒；错误不产 view；`src/core/role-view.ts:69-86,168-276,281-313`；测试 `:321-444`。 | 读回 `validateShape`/`validateIntegrity`：`planning_only_authority!==false` 或 `legacy...!==false` 或任一 digest 等于 planning → `LEGACY_PLANNING_DIGEST`；`joint!==declared || declared!==authoring` → `AUTHORING_DIGEST_MISMATCH`；失败 `view:null`。测试覆盖全部反例并跑绿。 | met |
| C4 | `C4.md`：独立 CLI、退出码 0/1/2、确定性、覆盖保护、失败不留 out、原子写、check 不改文件、字节改动拒；`src/tools/role-view.ts:96-145,205-248`；测试 `:446-559`。 | 读回：先 exists 拒 `OUTPUT_EXISTS`（exit 2），写入同目录 tmp `wx`→写→fsync→close→rename，失败 unlink；语义失败在写之前返回 exit 1；check 逐字节；测试 `C4 CLI...` 6 个全部跑绿。 | met |
| C5 | `C5.md:9-37,70-88`：30 个测试、exec-contract 26/26、typecheck/docs:check 0；builder 自跑全量 exit 1 保留；lead 独占代跑 2084/2084。 | 本席实跑 `tests/role-view.test.ts` exit 0，30/30；`C5.md` 与 `/tmp/pf-lead-recheck-pf-token-02.log` 实读数值一致（见 C5 证据）；本席未重跑全量或复跑 exec-contract/typecheck，属证据读回。 | met |
| C6 | `C6.md`：S2→final 仅 allowed 内 10 个新增普通文件；无 task/book 等改动；validate、diff-check、check-return 通过；`I=52d23630…`。 | `scope-pf-token-02.log`：10 路径全 A、100644、outside/forbidden=0、binary=0、`diff --check` exit 0、status 空；`task-validate` exit 0 errors=[]/warnings=[]；check-return exit 0（0/0）；回执 `## 变更文件` ↔ diff 相符。 | met |

### PF-BUDGET-GATE-01

| 判据 | 声明/定位（file:line） | 本席执行的只读命令或读回（exit/关键输出） | 判定 |
|---|---|---|---|
| C1 | `C1.md`：显式 approval-ref/unit/total-cap/per-request-cap，无默认/环境 fallback；非法 exit 2 不建账本；re-init 拒且不改字节；status 只读；仅四命令。`src/core/budget-gate.ts:222-282,800-862`。 | 读回 `validateApproval`（缺/0/负/非整数/超前 total 均拒，无默认值）、`createLedgerDurable` `wx`+fsync、`status` 仅读；测试 1-7、34、36 跑绿；源码 grep 无 `process.env`/DEFAULT cap。 | met |
| C2 | `C2.md`：reserve 固定 per-request-cap、单 active、重复/不足/超支拒且不改账、无执行入口；`src/core/budget-gate.ts:509-549,864-928`。 | 读回 `planReserve` 顺序：非法 id→重复→active→exceeded→remaining<cap；成功事件 reserved=perRequestCap；`planSettle`；测试 8-11、19、33、35、36 跑绿；grep 无 child_process/http/spawn 等。 | met |
| C3 | `C3.md`：仅 active 可结算；仅 `complete`+合法 usage 按 usage，否则全额 cap 并记 reason；usage>cap 如实记并 exceeded 阻断后续；幂等/冲突；`authority:'local-only'`；`src/core/budget-gate.ts:284-300,551-599`。 | 读回 `settleExpectation` 与 `planSettle`：incomplete / !complete / usage null → charged=cap，分别记 reason；complete+usage → charged=usage，exceeded=usage>cap；重复同参 `idempotent`、异参 `SETTLE_CONFLICT`；测试 12-24 跑绿。 | met |
| C4 | `C4.md`：append-only JSONL 纯重放；锁内重读→追加单行→fsync 后返回；失败回滚本次；坏件/截断/冲突 fail closed；并发恰一成功。`src/core/budget-gate.ts:320-508,666-787,864-1028`。 | 读回 `withLock` 包裹 reserve/settle，`readLedger` 后 `appendEventDurable`（open 'a'→write→fsync；异常 `ftruncateSync` 回滚并报 rolledBack）；测试 25-33 跑绿（零字节/截断/冲突/fsync 注入/双进程）；套件 exit 0 37/37。 | met |
| C5 | `C5.md:12-41`：37 个测试、typecheck/docs:check/validate 0；lead 独占代跑 2091/2091/0, 270091.398583ms。 | 本席实跑 `tests/budget-gate.test.ts` exit 0，37/37；读 `C5.md` 与 `/tmp/pf-lead-recheck-pf-budget-gate-01.log`（2091/2091/0，duration 一致，exit 0）。全量/typecheck/docs:check 为证据读回，非本席重跑。 | met |
| C6 | `C6.md`：S2→final 17 个新增普通文件全 allowed；validate/diff-check/check-return 通过；`I=63f4c0e1…`。 | `scope-pf-budget-gate-01.log`：17 路径全 A、100644、outside/forbidden=0、binary=0、diff-check exit 0、status 空；task validate exit 0；check-return exit 0（0/0）；回执 16 路径 ↔ diff（除回执）一致。 | met |

### PF-RUN-EVIDENCE-01

| 判据 | 声明/定位（file:line） | 本席执行的只读命令或读回（exit/关键输出） | 判定 |
|---|---|---|---|
| C1 | `C1.md`：label 单路径段、`mkdirSync(root/label)` 独占、claim `wx`、并发仅一；seal 仅一次、残包不成功。`src/tools/run-evidence.ts:339-470,531-678`。 | 读回 begin label 校验/realpath/独立 checkout/clean/HEAD；`mkdirSync` + claim `writeBytesExclusive`；seal 先查 `ALREADY_SEALED` 与 `.seal-lock` `wx`、写 manifest 用 tmp+`linkSync` 独占发布；测试 `:311-514`（C1 9 个）跑绿；套件 33/33。 | met |
| C2 | `C2.md`：manifest 七种 raw 角色路径/长度/sha256，missing 显式带原因；原字节保存；verify 从磁盘重算文件集合/长度/sha256；派生件不写回。`src/core/run-evidence.ts:37-45,217-235,827-995`；`src/tools/run-evidence.ts:625-655,771-835`。 | 读回 `RAW_ROLES` 七项、seal 逐角色 `readFileSync` Buffer 原样写、verify 建 expected 集合、比较 byteLength 与重算 sha256、`unexpected-file`/`missing-file`、自摘要重算、路径安全；测试 `:516-724`（C2 9 个）跑绿。 | met |
| C3 | `C3.md`：begin 真实 git 核对独立 checkout/HEAD=baseline/clean；seal/verify 用 `git diff --name-status -z --no-renames baseline` + untracked；复用 `matchesAny`、forbidden 优先；temp/toolPermissions 未知不得当干净；固定 observation-only。`src/tools/run-evidence.ts:199-227,504-529`；`src/core/run-evidence.ts:480-598,311-396`。 | 读回 collectGitScope 两条 git 命令与合并排序；evaluateScope 调 `src/core/glob.ts` 的 `matchesAny`，forbidden 先判；temp 缺失→unverified；`toolPermissions.enforced:false`、`claimedEnforcement` 仅记录；测试 `:726-894`（C3 6 个）跑绿。 | met |
| C4 | `C4.md`：classification 只 success/failure/unknown，从原件/重算/真实 scope 判定，不读 `claimedSuccess`；缺数据 unknown，usage 缺失不当 0；summary 字段/派生件/--out 保护。`src/core/run-evidence.ts:625-687,1072-1116`；`src/tools/run-evidence.ts:738-835`。 | 读回 classify：integrityOk 先判；缺角色/exitCode/completion/outputComplete/usage/scope→unknown；failure=非零/incomplete/output false/scope 违规；success 要求全部有效；assembleSummary isolation 固定 observation-only/false；verify 不改原件，out 已存在 `OUTPUT_EXISTS`、包内 `OUT_PROTECTED`；测试 `:896-1106`（C4 7 个）跑绿。 | met |
| C5 | `C5.md:32-41`：33 个离线 fake harness 测试；lead 独占代跑 2087/2087/0，duration 264181.963292ms。 | 本席实跑 `tests/run-evidence.test.ts` exit 0，33/33；读 C5.md 与 `/tmp/pf-lead-recheck-pf-run-evidence-01.log` 数值一致（exit 0）。全量/typecheck/docs:check 为读回，非本席重跑。 | met |
| C6 | `C6.md`：S2→final 仅 10 个 allowed 新增普通文件；validate/diff-check/check-return 通过；`I=52f87961…`。 | `scope-pf-run-evidence-01.log`：10 路径全 A、100644、outside/forbidden=0、binary=0、diff-check exit 0、status 空；task validate exit 0；check-return exit 0（0/0）；回执 9 路径 ↔ diff（除回执）一致。 | met |

**OP-009 封存锁顺序实核（不只看通过数）**：`src/tools/run-evidence.ts:644-655` 先 `writeFileAtomicExclusive(manifest.json, manifestBytes)`（645），随后 `unlinkSync(lockPath)` 并置 `locked=false`（646-652），之后才 `readPackSnapshot`（654）与 `verifyPackIntegrity`（655）；`finally`（667-674）在 `locked` 时兜底删除。若锁未在快照前删除，`verifyPackIntegrity` 的 `unexpected-file:.seal-lock`（`src/core/run-evidence.ts:969-971`）会使正常封存失败；回归由真实 seal→verify 的测试 `C2: manifest lists all seven raw roles with exact paths, lengths and sha256`（`tests/run-evidence.test.ts:516`）覆盖，本席实跑 33/33 全绿。

### PF-RUN-CONTINUE-01

| 判据 | 声明/定位（file:line） | 本席执行的只读命令或读回（exit/关键输出） | 判定 |
|---|---|---|---|
| C1 | `C1.md`：runner 现状（fresh invocation、FLOW_SESSION_ID 只记录、timeout 归 other、role-session 未接入）；只新增离线核心/工具，不改 runner/cli，不宣称真实续写。 | 本席独立读回：`src/commands/run.ts:276-282` runnerSessionSource；`:754` 调用；`:809` spawnSync；`:833-848` timedOut→`failure='other'`；`src/core/models.ts:483` FailureKind=`quota|auth|other`；`grep -n role-session src/commands/run.ts` 无输出 exit 1；`git diff --name-status S2 -- src/commands/run.ts src/cli.ts` 空 exit 0。 | met |
| C2 | `C2.md`：显式 schema；十类分类 success/output_truncated/format_invalid/progress_only/budget_cutoff/quota_error/auth_error/timeout/failed/unknown；缺/错/矛盾 fail closed；硬停止优先于截断。`src/core/run-continue.ts:139-395,447-559`。 | 读回 `validateState`/`validateObservation`（必填、类型/枚举/有限非负、信号布尔齐全）与 `decideValid` 优先级（quota→auth→timeout→budgetGate denied→budgetCutoff→hardCap→矛盾→invalid-format/progress-only→success→usage/次数帽→…）；测试 C2 用例跑绿，42/42；逐一覆盖十类。 | met |
| C3 | `C3.md`：仅明确 truncated + 同 session + 无硬错误 + used+delta 严格小于三项 cap + count<max 才 `continue_same_session`；保持 sampleId/attemptId/sessionId、count+1、累计 usage、caps 不变、记录原因/上限、nextState。`src/core/run-continue.ts:482-555`。 | 读回：truncated 分支要求 exitCode 0、completion 非 missing、未 halted、两 sessionId 非空且严格相等、budgetGate 非 unknown；任一 usage/caps 为 null→CAP_UNKNOWN；计算三 used 和并复查 `>= cap`→LIMIT_REACHED；nextState 保留原 ids/ caps、count+1、log 追加；测试 C3 全部跑绿。 | met |
| C4 | `C4.md`：quota/auth/timeout/budget（含硬帽/预算闸拒绝）立即 stop、停止粘滞、无 reset/recharge/retry；缺证明 stop/unknown。`src/core/run-continue.ts:462-480,577-594`。 | 读回硬停止最高优先且 return stop（无 nextState）；`usageLimitReached` 对三项 cap 任一 `used/delta/used+delta >= cap` 判 LIMIT_REACHED；`haltState` 在已 halted 时保留原 state/haltReason；测试 C4 全部跑绿（连续 3 次后 sticky、每类错误、截断共存优先级）。 | met |
| C5 | `C5.md:38-87`：独立只读 CLI `decide`、合法 exit 0/非法 exit 2、不写文件/不 spawn/不联网；42 用例；lead 独占代跑 2096/2096/0，duration 263501.110583ms。 | 读回 `src/tools/run-continue.ts:1-109` 仅 import `readFileSync` 与核心，校验失败 exit 2、成功 exit 0 并单行 JSON；本席实跑 `tests/run-continue.test.ts` exit 0，42/42；读 `/tmp/pf-lead-recheck-pf-run-continue-01.log` 2096/2096/0 一致。全量/typecheck/docs:check 为读回，非本席重跑。 | met |
| C6 | `C6.md`：S2→final 仅 10 个 allowed 新增普通文件；validate/diff-check/check-return 通过；`I=cf89ba85…`。 | `scope-pf-run-continue-01.log`：10 路径全 A、100644、outside/forbidden=0、binary=0、diff-check exit 0、status 空；task validate exit 0；check-return exit 0（0/0）；回执 9 路径 ↔ diff（除回执）一致。 | met |

## 证据指针核对与记录陈旧（非阻断）

- 四包 `criteria[].evidence` 均按 C1→C1.md…C6→C6.md 对应，逐文件内容与判据一致，无错位或缺口。
- **O-1（P2，文档计数陈旧，仅记录不阻断）**：PF-RUN-CONTINUE-01 的 `C2.md` 第 4 节、`C3.md` 第 4 节、`C4.md` 第 4 节仍写「40 tests / 40 pass」；最终 `C5.md`、回执与本次实跑均为 **42 tests / 42 pass / 0 fail**（新增 2 个 C5 CLI 用例）。C2–C4 的覆盖与断言实际存在于最终 42 用例套件且全绿，故不影响判据 met；建议后续仅刷新证据文字，不改代码/判据。
- 其余包证据/测试计数与实跑一致；PF-TOKEN-02 C2 等个别测试标题数量与测试计数无矛盾。

结论：24/24 被审 C1–C6 判据本席抽验为 met；四支新增测试均独立实跑 exit 0（30/30、37/37、33/33、42/42）。
