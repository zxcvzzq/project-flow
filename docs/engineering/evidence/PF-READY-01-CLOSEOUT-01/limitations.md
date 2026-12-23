# C4 · 限制、未验证与旧证据适用性

## 1. 旧回执 `## 未验证` 原文（`docs/engineering/tasks/交付-PF-READY-01.md:48-50`）

> 未独审，未运行实际派发、环境准入、原生 TCP、生产/真实环境、混合版本切换与回滚测试，也没有验证真实来源数据的真实性、即时性或授权。B3 C1 仍部分验证，C2 仅匹配的离线样本；本交付不改变 B3 结论。全量回归未运行。

旧 `non_goals` 原文：本包只覆盖标题所列行为与 C1–C3；相邻功能由范围矩阵中的对应包交付；且「负责人单独签正式授权；禁止真实 gate、push、发布、删真实资源、常驻、跨渠道自动替换、写个人配置或改在飞合同…」。旧 receipt 自报状态 `DONE_WITH_UNVERIFIED`，不是审席通过。

## 2. 逐项归因：旧范围外（a） vs 当前新发现/仍未验证（b）

| 项 | 类别 | 说明 | 本轮处置 |
|---|---|---|---|
| 旧 builder 未独审 | (a) 旧流程缺口，本轮由独立 auditor 补独立复核 | 本席不是实现者，对当前 HEAD=S 独立读回/实跑；见 `verdict-and-independence.md` | 已在本轮范围内补独立审阅；不把旧未独审抹成旧证据通过 |
| 实际派发、环境准入、原生 TCP、生产/真实环境 | (a) 超出旧 C1–C3 的实现诉求 | `ready` 只读显式本地 JSON，不探测真实端口/DB、不派发、不入环境；旧 C2 的「查询不加锁/不开进程/不通知/不改文件」只要求查询自身不做这些 | 非本批功能硬门槛；不据此宣称真实环境验收 |
| 混合版本切换与回滚、真实来源数据真实性/即时性/授权 | (a) 超出旧 C1–C3 的实现诉求 | 旧 contract 明言不认证来源、不推断事实；`ready` 仅投影调用人给的声明事实（`src/core/ready.ts:36-57,144`） | 非本批硬门槛；仅验证离线投影语义 |
| B3 C1 部分验证、C2 仅匹配离线样本、B3 结论 | (a) 其他包的验收状态 | 旧回执明确说「本交付不改变 B3 结论」 | 不纳入本收口；不裁决 B3 |
| 全量回归未运行（旧） | (a)/(b) 旧未跑；本轮也未被要求跑 | 本轮按任务书及 lead 口径只跑定向 `node --test tests/ready.test.ts`、`npm run typecheck`、`npm run docs:check`；OP-008 全量需独占，本次未安排。旧 `raw/regression.log` 是旧时点的 59/59，不是当前全量 | 记为「未验证」；不宣称当前全量通过 |
| 旧 manifest `baseCommit=10e10c…` 与当前 HEAD 不同 | (b) 当前事实 | 旧 manifest 14 项中 13 项在当前 S 同字节同大小；`src/cli.ts` DIFF（旧 159487 B/`acbc…` → 当前 181521 B/`e539…`），该文件已被后来工作改动。当前 ready 接线在 S 的 `src/cli.ts:2,1451-1485,3643-3644` 独立读回，并由当前 CLI 测试和本席临时夹具验证 | 旧 manifest 仅作历史证据；不用于证明当前 CLI；记录为限制/偏差说明，不构成旧 C1–C3 缺口 |
| 旧 raw logs / 旧 worktree `/tmp/pf-20261215-worktrees/PF-READY-01` 不能原样重演 | (b) 当前复核环境的限制 | 旧文件在仓库内可按 manifest 校验；旧回执指的工作树路径不在当前环境。旧 replacement 提交 `ef5384e`（父 `10e10c`）与当前同仓历史可只读定位并核对 diff，但本席不能证明旧时点 cwd/环境/工具版本 | 记录为受限；以当前实跑支撑当前结论 |
| 旧 raw logs 只含结果尾部（如 `exit=0`），未保存完整命令行/stdout/stderr 文件分离 | (b) 旧证据形式的限制 | 旧 receipt 文本给出命令/自检表；raw/targeted.log、raw/regression.log、raw/typecheck.log 等给出结果和 exit；键值散列/大小/actor/时间在 manifest | 记录为旧原件证明力限制；不因此新增旧 C3 未要求的门槛 |
| 当前仅定向测试，不做完整 CLI 回归/全仓库回归 | (b) 本轮新事实 | 实跑范围见 `spot-checks.md`：11/11、typecheck、docs:check exit 0；未跑 `npm run check` | 未验证项，不影响旧 C1–C3 的离线功能判定 |

## 3. 当前实现是否仅离线 advisory 投影、不执行/不授权

- `src/core/ready.ts:75-77,144`：注释 `Pure advice on supplied facts only. It does not discover facts, authorize or reserve anything.`；返回 `authority: "advisory-only"`。函数体无 `fs`、网络、进程、定时器、锁、通知调用，无异步副作用。
- `src/commands/ready.ts:1,58-71`：唯一 I/O 是 `statSync`+`readFileSync` 读取调用者显式传入的单个本地普通 JSON（≤1 MiB）；无写文件、无目录扫描、无子进程、无网络。`src/cli.ts:1453-1485` 只解析参数、调用 `readReady`、打印到 stdout/stderr；:1470 明示 `Advisory only. No dispatch, authorization or reservation.`；无效输入返回 2 且不抛栈。
- 这与旧 `docs/engineering/evidence/PF-READY-01/contract.md:3,5,9,11` 的「read-only diagnostic projection, not the scheduler, router, lease manager, signer or gate」「does not authenticate the source」「never represents actual capacity, real-environment safety, or authorization」一致，也与旧 non_goals 不执行真实 gate/push/发布/真实资源操作一致。
- 结论：当前实现只给离线 advisory 投影；接受建议也必须限定为旧 C4 C1–C3 离线功能收口，**不是** E1 整项、E3/E4、真实宿主/真实授权验收。

## 4. 未验证清单（回执同步）

- 未运行 `npm run check`/全量回归；未重演旧 raw logs 的原始运行；未访问真实模型/网络/外部宿主/凭据/生产资源。
- 未认证真实任务状态、裁决来源真实性/时效性/授权，未验证实际资源容量、安全或跨版本切换/回滚。
- 未验证 E1 整项、E3/E4 或其它包；未修改/未请求旧 owner 信任根。

## 5. Finding 判定

在旧 C1–C3 范围内未发现可定位行为缺口，故无 P1/P2 Finding；以上限制不属于旧 C1–C3 功能断言，不升格为门槛，也不被抹成已通过。
