# C3 · 当前 main（HEAD=S）的独立实跑与源码读回

环境：cwd `/Applications/My_everything/dsh/project-flow`；`node v24.14.1`、`npm 11.11.0`、`git version 2.34.0`；HEAD `8fdfbba921622952f8c1a3c7964fc72c0bff4d66`（S），`git status --porcelain=v1 --untracked-files=all` 写入前为空。以下命令均由本席执行，退出码单独捕获（不经会吞码的管道）。

## 1. 要求的实跑命令与输出

| 命令 | 退出码 | 关键输出 |
|---|---|---|
| `node --test tests/ready.test.ts`（cwd 同上） | **0** | `tests 11`、`suites 0`、`pass 11`、`fail 0`、`cancelled 0`、`skipped 0`、`todo 0`、`duration_ms 1132.031459` |
| `npm run typecheck` | **0** | `> tsc --noEmit`，无诊断输出 |
| `npm run docs:check` | **0** | `> node scripts/check-docs.mjs`；`文档校验通过（启动包 v4.6，工具 0.1.0）。` |

`node --test tests/ready.test.ts` 的 11 个通过用例（与当前 `tests/ready.test.ts` 对应）：

1. `B independently ready with A pending, while C observes a sourced wait`
2. `old candidate acceptance is not used for current A or C`
3. `missing fact types distinguish absent dependency, OID, and exact decision`
4. `cycles, including self cycles, never appear ready even with accepted facts`
5. `accepted direct dependency does not hide invalid deeper graph structure`
6. `one exact current candidate with conflicting statuses never gives ready`
7. `port/database/critical-section comparisons are literal, typed and observational`
8. `unknown occupancy is distinct from an observed complete empty list; demands unknown is separate`
9. `without a recorded time projection does not synthesize one; matching candidates require full OID`
10. `projection does not mutate its snapshot and resolves repeated wait evidence conservatively`
11. `actual CLI reads only explicit literal data, emits advice, and leaves synthetic files unchanged`

**未运行** `npm run check`（任务书 OP-008：全量测试需独占而本次未安排；不宣称全量当前回归）。

## 2. 审核席自己的临时夹具观察（不是旧日志转抄）

命令：在 `/tmp/pf-c4-closeout-c0Lv3r` 用当前 `node src/cli.ts ready` 查询合成快照。夹具为任务书/测试同构的 A/B/C：A 是 40 个 `a` 的候选，B 独立、C 只依赖 A；待审快照 A=`pending-review`、`observedAt=2026-12-18T00:05:00.000Z`、`basis=fictional review recorded`；接受快照只把 A 改为 `accepted`。

- 待审：`node src/cli.ts ready --why --snapshot=/tmp/pf-c4-closeout-c0Lv3r/pending.json --json` → **exit 0**。输出：`authority: advisory-only`；A=`waiting`；**B=`ready`**、`waitSince:null`；**C=`waiting`**、`waitSince=2026-12-18T00:05:00.000Z`、`reasons=[{code:"pending-review", subject:"A", candidate:"aaaa…", observedAt:"2026-12-18T00:05:00.000Z", basis:"fictional review recorded"}]`。
- 已接受：`node src/cli.ts ready --why --snapshot=/tmp/pf-c4-closeout-c0Lv3r/accepted.json --json --task=C` → **exit 0**，输出 `{"schemaVersion":1,"authority":"advisory-only","rows":[{"task":"C","candidate":null,"status":"ready","waitSince":null,"reasons":[]}]}`。
- 负输入：`node src/cli.ts ready --why --snapshot=/tmp/pf-c4-closeout-c0Lv3r/pending.json --json --task=ABSENT` → **exit 2**，stdout 为 `{schemaVersion:1,ok:false,runId:"…",error:{code:"input",message:"Requested task is absent from the snapshot.",hint:"Usage: flow ready …"}}`，stderr 空，无 stack。
- 无副作用：查询前后目录相同（仅 `accepted.json`、`pending.json`），SHA-256 前后一致：`pending.json=9fa0c08171bfdcef2a790876afdb5bdf1bb4218a42ff06ce822f0e86d215c924`，`accepted.json=399259a59a94fde97c6a8cb6feb5b71169012f4f9b52438eca5f7970de79978f`；查询后 `git status --porcelain=v1 | wc -l` = 0。

## 3. 源码读回（当前 HEAD=S，行号对应当前文件）

### 3.1 `src/core/ready.ts`（145 行，SHA-256 `988c81ad9e95…`）

- **三态**：`ReadyRow.status` 为 `ready | waiting | already-accepted`（:26-32）；计算在 :140-142：有 reasons → `waiting`；否则自己当前候选已 accepted → `already-accepted`；否则 `ready`。返回值固定 `authority: "advisory-only"`（:144）。
- **当前版本裁决**：`decisionFor`（:36-57）先按 `row.candidate === task.candidate` 过滤（要求完整 OID，候选 null 时不匹配）；无精确行区分 `stale-decision`（只有别的候选裁决）与 `decision-missing`（无任何裁决），`observedAt:null`（:38-42）；同一候选多状态不一致 → `conflicting-decisions` 且 null（:43-47）；精确 accepted 才算接受（:49）；相同重复行可容错，若观察时间/依据不齐 → `observedAt:null`（:50-56）。无“旧接受覆盖当前”的路径；测试 `:40-48` 直接验证旧候选 accepted 令 A/C 得 `stale-decision`。
- **依赖图**：`cycleMembers` 逐任务迭代 DFS 找自环/环（:59-73）；`assess` 对每个可达节点遍历依赖，缺节点 `missing-dependency`，属环 `cycle`，并保留跨过已接受直接依赖的更深结构异常（:99-108；测试 :69-77）；直接依赖缺候选 `dependency-candidate-unknown`（:109-115），有候选但未接受 `decisionFor` 的 reason（:116-117），自身未接受同样入 reasons（:119-120）。
- **资源冲突**：`key` = `JSON.stringify([kind,label])`（:34），kind 限定 `port|database|critical-section`（:1）；activeClaims 先按 key 建表（:87-92）；只有任务未 accepted 时比较（:121-135）；`resources===null` → `resource-requirements-unknown`；非空需求而 `activeClaims===null` → `active-claims-unknown`；空需求/空占用 → 无冲突（:123-127，测试 :108-117）。冲突按声明 exact kind+label，不探测不推断；即使 claim.owner 与任务同名也算冲突（:130 注释）；资源需求先 `new Set(...map(key))` 去重（:128）；同键 claims 不去重，各产生 reason。测试 :89-106 验证三类、无关标签忽略、最早观测、null 时间。
- **等待时间**：`waitSince` 仅当 `reasons` 非空且**每个** reason 的 `observedAt !== null` 时取最早（:137-139），否则 **null**；`Date.parse` 对由解析器保证的 UTC ISO 串排序。`reason` 工厂对结构/缺失/未知原因明确 `observedAt:null`（:94-95）。它只描述当前 reasons 的最早记录时刻，不合成历史开始时间（contract :10）。
- **去重与输入保护**：重复 task.id 直接 `TypeError("Duplicate task IDs.")`（:79-80）；依赖去重 `new Set(task.dependencies)`（:109）；资源去重（:128）；`Reasons` 可重复（不同 subject），测试 :132-140 验证多份同状态但观察时间不同时保守置 null，且 `structuredClone` 比对证明不修改入参（:135-137）。
- **纯投影**：文件顶部无 Node `fs`/`child_process`/`net`/通知导入（:1-32 只有类型定义）；`assess` 无 I/O，无锁、无 await、无定时器、无 spawn，仅用传入快照数据（:76-145）。

### 3.2 `src/commands/ready.ts`（71 行，SHA-256 `cd82cf2b85bb…`）

- **显式快照解析**：唯一 import 是 `readFileSync, statSync`（:1）与纯投影（:2）。`ReadyInputError` 专门承载输入错误（:4-6）。`parseReadiness`（:35-56）验证 `schemaVersion===1`；task.id/task.candidate（null 或完整小写 40/64 hex OID）/依赖 id/资源列表（null 或 ≤1024 项）；重复 task.id 拒绝（:44）；decision.status 只三态（:48）、task/candidate 精确绑定（:49）；`activeClaims` 为 null 或列表且 resource.kind 只三类（:18-23,51-54）；字符串 label 限制非空/trim/≤1024/无控制字符（:13-15）；`observedAt` 为 null/缺省或 `YYYY-MM-DDTHH:MM:SS(.sss)?Z` 且 `Date.parse` 有限并往返校验（:24-34）；`basis` 非空（:33）。
- **显式本地读取、无落盘/无进程**：`readReady`（:58-71）`statSync` 确认普通文件且 ≤1 MiB（:61-62），`readFileSync` 只读一次字节并再验长度（:63-64），`JSON.parse`（:65）后 `projectReadiness(parseReadiness(value))`（:70）。catch 把 I/O/解析错误统一转 `ReadyInputError`（:66-69）。整个文件没有 `writeFile*`、`mkdir*`、`spawn*`、`fetch`、`net`、timers、加锁或通知调用。
- **CLI 接线**（`src/cli.ts` 当前）：`runReady`（:1453-1485）`parseArgs(strict:true, allowPositionals:false)` 只认 `--why --snapshot --task --json`（:1459-1461），要求 `--why` 且 snapshot 非空、task 不能为空（:1462-1464）；`readReady`（:1465）；可选精确 task 过滤，缺任务报错（:1466-1467）；输出前加 `schemaVersion:1`（:1468）；stderr 错误与 exit 2（:1479-1484），无 stack；`case "ready"` 分派（:3643-3644）。`src/cli.ts:1470` 明示 `Advisory only. No dispatch, authorization or reservation.`

## 4. 旧 contract / positive / negative 与当前测试的实际对应

| 旧材料主张 | 当前测试/代码落点 | 核验 |
|---|---|---|
| positive：A 待审时 B 独立 ready、C 等且带来源/时刻；A 接受后 C 就绪、不等 B、A 不再作为新建议 | `tests/ready.test.ts:14-38`（fixture 与断言）；本席临时夹具实跑 | 有直接断言，非只数 test 名 |
| positive：文本/JSON 同投影；CLI 观察夹具字节与目录不变 | `tests/ready.test.ts:142-162`（真实 `src/cli.ts ready` 子进程；JSON 全对象等值、文本正则、缺任务/目录/漏参 status=2、目录与字节）；本席独立夹具 | 覆盖 |
| negative：旧候选 accepted 不放行当前版本 | `tests/ready.test.ts:40-48` + `src/core/ready.ts:36-42` | 覆盖（`stale-decision`，旧接受行不用于当前 A/C） |
| negative：同候选冲突 accepted/pending 永不 ready、与顺序无关 | `tests/ready.test.ts:79-87`（正反顺序 deepEqual 同一结果） | 覆盖 |
| negative：缺依赖、缺候选 OID、缺当前 decision 分型 | `tests/ready.test.ts:50-59`；`src/core/ready.ts:103,109-117` | 覆盖 |
| negative：环、自环、祖先缺失/成环不被已接受中间层遮蔽 | `tests/ready.test.ts:61-77`；`src/core/ready.ts:59-73,99-108` | 覆盖 |
| negative：端口/数据库/临界区三类冲突按字面 kind+label；无关标签忽略 | `tests/ready.test.ts:89-106`；`src/core/ready.ts:34,128-134` | 覆盖 |
| negative：未知需求 vs 未知占用 vs 空占用可区分 | `tests/ready.test.ts:108-117`；`src/core/ready.ts:123-127` | 覆盖 |
| negative：无时间不补推、非法日期/OID/重复 id/非法 kind 拒绝 | `tests/ready.test.ts:119-130`；`src/commands/ready.ts:24-34,35-55`；本席缺任务失败 exit 2 | 覆盖 |
| negative：查询不加锁、不开进程、不发通知、不改文件 | 源码读回：`src/core/ready.ts` 无 I/O/并发/子进程；`src/commands/ready.ts` 只 `statSync/readFileSync`；本席夹具前后字节/目录一致 | 覆盖（查询代码本身；测试的 spawnSync 只是测试桩） |
| contract：只读显式本地 JSON，不发现/升级事实，不是调度器/租约/门禁 | `src/commands/ready.ts:58-71` 不扫描仓库；`src/core/ready.ts:75-77,144`；`src/cli.ts:1455,1470` | 覆盖 |

## 5. 观察与边界

- 测试覆盖与代码读回相互一致；旧 `contract.md` 的离线声明与当前实现吻合。未发现旧 C1–C3 缺口。
- 未验证项（旧日志原件不重放、真实资源/授权、全量回归等）见 `limitations.md`；C1/C2 的结论仅限输入快照内的离线投影，不证明真实容量、真实审批或调用者后续行为。
