---
title: 交付 · PF-ROUTING-02C-JOIN 反馈归因、explain 与自适应选人
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder（外部执行器子会话，claude / qwen3.8-flash）
last_verified: 2026-12-04
verified_against: 737750efa68b7753ace75ee33b83c0001194400e
risk: L2
---

# 交付 · PF-ROUTING-02C-JOIN 反馈归因、explain 与自适应选人

## 一句话结果

PF-ROUTING-02C-JOIN：把已接收的 job 事实（dispatch 台账原生行）与独立确认的反馈映射到冻结评分器 `PF-ROUTING-02C0/v1`，在真实选人入口接入影子对比（`--policy=shadow`、`flow model explain`）与可回退 opt-in（`--policy=v1`，仅 builder/ops），落地 02C-IMPL 审计四项决定于归因边界层；默认选人路径零行为漂移。

## 变更文件

- `src/cli.ts`
- `src/commands/run.ts`
- `src/commands/model-feedback.ts`
- `src/core/model-routing.ts`
- `src/core/routing-attribution.ts`
- `tests/routing-shadow.test.ts`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN/M1.md`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN/M2.md`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN/M3.md`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN/M4.md`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN/M5.md`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN/M6.md`
- `docs/engineering/experience/GEN-PF-ROUTING-02C-JOIN.md`
- `docs/engineering/tasks/交付-PF-ROUTING-02C-JOIN.md`

## 逐条判据

| 判据 | 输入和版本 | 预期 | 实际 | 命令/退出码 | 证据 |
|---|---|---|---|---|---|
| M1 | setup `346b07e` + D1 `737750e`；`src/core/routing-attribution.ts:230` 映射 | 先红后绿；归因绑定裁决/版本/根因/证据；受评方不可自签；追加更正可回放 | 红：模块缺失 exit 1；绿：17/17；自签 exit 2；revoke 后分值恢复且事件保留 | `node --test tests/routing-shadow.test.ts` → 1 后 0 | `docs/engineering/evidence/PF-ROUTING-02C-JOIN/M1.md` |
| M2 | 同上；假执行器 + 临时根 | legacy 无 delivered/ok → unknown（0 而非 +1/−5）；缺回执 −5、超时 −6、quota/auth 0；非法写入 exit 2；预览零写 | 与 02C0/02B 词表逐一对齐；写入拒绝无栈；`--preview` 与 explain 均不写台账 | 同上 + `node src/cli.ts model-feedback --file=... --preview` → 0 | `docs/engineering/evidence/PF-ROUTING-02C-JOIN/M2.md` |
| M3 | 同一输入双入口 | run --policy=shadow 与 model explain 判定一致；种子/profile/概率/顺序/替补可核对；显式 primary 冻结链不改写 | PARITY OK；64.17%/35.83% 锚点手算一致；frozen attempts=[second,first] 不变 | 见 M3 证据命令 | `docs/engineering/evidence/PF-ROUTING-02C-JOIN/M3.md` |
| M4 | 隔离配置（mkdtemp + 显式 --models） | opt-in builder 生效、审计池旧策略、切回恢复、事件保留；全量金本；默认零漂移 | attempts 随 shadow.order；auditor 保配置序+诊断；off 时 JSON 无 shadow 键；金本 29 查询/39 行 0 失配；全量 904/904 | 见 M4 证据命令 + `npm run check` → 0 | `docs/engineering/evidence/PF-ROUTING-02C-JOIN/M4.md` |
| M5 | D1 `737750e`；冻结 blob 核对 | 定向+全量+docs:check 通过；SHA、命令、退出码、契约 blob、白名单 diff 齐 | 定向 17/17、全量 904/904、docs:check 0；契约 blob 全同；diff ⊆ allowed | `npm run check` → 0；`npm run docs:check` → 0 | `docs/engineering/evidence/PF-ROUTING-02C-JOIN/M5.md` |
| M6 | `src/core/routing-attribution.ts:330`；裁决 F-AUD-01…04 | 多条裁决取最新不求和；并列/不可证 conflict/unknown+具名诊断；+4 受交付闸门；未知词表/日期不静默；asOf/knownAt 口径入注释；补夹具 | 全部由定向夹具绿；真实 CLI 演示 −3（最新胜非求和）；注释在模块头 | 见 M6 证据命令 | `docs/engineering/evidence/PF-ROUTING-02C-JOIN/M6.md` |

## 验证证据

红→绿（同一输入 `node --test tests/routing-shadow.test.ts`）：

```
# 红（实现前，routing-attribution.ts 尚不存在）
$ node --test tests/routing-shadow.test.ts
Error [ERR_MODULE_NOT_FOUND]: Cannot find module '.../src/core/routing-attribution.ts'
ℹ tests 1 ℹ pass 0 ℹ fail 1
exit=1
# 补充映射后仍红的中间态（行为断言失败）：ℹ pass 10 ℹ fail 7，exit=1

# 绿（实现后）
$ node --test tests/routing-shadow.test.ts
ℹ tests 17 ℹ pass 17 ℹ fail 0
exit=0
```

全量与文档：

```
$ npm run check        # typecheck + node --test tests/*.test.ts
ℹ tests 904 ℹ pass 904 ℹ fail 0
exit=0                 # 基线 887 + 本包 17

$ npm run docs:check
文档校验通过（启动包 v4.6，工具 0.1.0）。
exit=0
```

真实 CLI 关键负例（均无栈）：

```
$ node src/cli.ts model-feedback --run=b1 --file=att_self.json --dir=<tmp> --json   # by=被评模型别名
{"ok":false,...,"message":"Attribution rejected: record 1: self-signing is not allowed: by \"m-strong\" matches the evaluated run."}
exit=2
$ node src/cli.ts model-feedback --run=b1 --file=att_bad.json --dir=<tmp> --json    # outcome=approved
...unknown_outcome:verdict/approved...
exit=2
$ node src/cli.ts model explain --task=T.task.json --dir=<tmp> --json               # 双入口之一
...old.order=[m-strong,m-fast] shadow.order=[m-fast,m-strong] drift=true...
exit=0（运行后台账行数不变，model-feedback 目录无新增文件）
```

契约 blob（与 setup `346b07e` 逐一同）：cases.json `ddf74253aeec`、expected.json `527643454778`、policy.md `f26166d595cb`、02B events.json `f8fa79d7317a`、`src/core/routing-policy-v1.ts` `30d5cf072f31`、`src/core/delivery.ts` `f5d899ab13ac`；`models.json`/`.flow.json`/`gate.json` 未触碰（`git diff --name-only HEAD` 无禁区命中）。

## 未验证

- 真实 supervisor/时钟/进程组与 02B 受管事件端到端接入归因（本包映射器已支持 `timedOut/extensionApproved` 覆盖字段，但真实事件流接线属 JOB 后续批；材料为假执行器 + 临时 git/台账）。
- 真实供应商模型登录、调用与长期选模频率收敛；真实 DSH 宿主与 8787/8812 未触碰。
- 审计池真实权重切换：按红线保持旧策略，未启用。
- Windows/Linux 与不同 Node 24.x 未实测（本机 macOS arm64 + Node v24.14.1）。
- 正式 gate 未运行（属主会话，执行器不跑 gate）。
- 真实历史台账规模下的归因性能与坏行率（夹具均为合成临时根）。

## 自决记录

- opt-in 采用 CLI 旗标 `--policy=off|shadow|v1`（默认 off）而非 models.json 字段：models.json/models.ts 不在本包白名单；回滚点=去旗标。（影响：run.ts/cli.ts）
- 02C-IMPL 审计四项决定落在新边界层 `src/core/routing-attribution.ts` 而非改冻结评分器：冻结件不可写且"不改冻结公式"为红线。（影响：无漂移，语义由映射+夹具锁定）
- 影子抽选复用与旧加权完全相同的 `hashDraw`（role+profile+taskId 种子）：使新旧顺序/替补可直接对照。（影响：model-routing.ts 内为等式抽取，非行为变更）
- 归因存储用追加 `model-feedback/<runId>.events.jsonl`，legacy 单回执文件保留原义只读映射：兼容旧读端。（影响：model-feedback.ts）
- project 作用域读取 `.flow.json.project`（只读，失败回退 'local'）：不改配置。（影响：run.ts）
- `model explain` 内部以 `runTask(dryRun, policy:'shadow')` 实现而非另写评分路径：保证双入口同源（L-001）。（影响：cli.ts）

## 需要人工复核

- `src/cli.ts` 注册了新的 `flow model` 命令与 `--policy`/`--file` 旗标；README/DESIGN/MCP 工具清单在本包白名单外，需 lead 在其文档窗口同步说明。
- 真实环境启用 `--policy=v1`（尤其任何角色）与审计池权重切换需负责人另行授权后由 lead 操作。
- GEN 提案（`docs/engineering/experience/GEN-PF-ROUTING-02C-JOIN.md`）需启动包维护者裁决是否晋级。

## 需要决定

- needs: lead
- blocking: false
- question: 影子比对证据已可复核，后续何时、对哪些池启用 v1 加权选人（builder 正式切换与独立 auditor 自适应池是两件事）？
- options: 全部保持默认 off；或先在 builder 池开 --policy=v1；审计池须负责人另行授权。
- recommendation: 依据 M3/M4 影子与 drift 数据先按项目/角色小范围开 builder opt-in，审计池维持固定顺序。
- consequence: 决定前默认路径零漂移、随时可去旗标回滚；切换后下一次计划开始生效，运行中工单冻结链不受影响。

## 经验系统交付检查

- 采纳：任务包 `experience.candidates` 命中 L-001（对两条入口使用同一输入检验判定一致）。结果：`flow run --dry-run --policy=shadow` 与 `flow model explain` 双入口 deepEqual 断言 + CLI 对拍均通过（M3，PARITY OK），并据此把 explain 实现为复用 runTask 的同源计算而非独立路径。
- 未采纳：OP-003（任务包 rejected 已记录：本单无 Git hook 安装）。操作者台账/项目台账/通用库三源检索记录见任务包 experience.note；除 L-001 外无其他命中。
- 新增：一条通用候选，见 `## 本次发现` 六字段与 `docs/engineering/experience/GEN-PF-ROUTING-02C-JOIN.md`（仅提案，未改 docs/kit）。

## 本次发现

- 触发信号：上游裁决要求改变冻结评分/决策组件的边界语义，但该组件不在写权限白名单或明确禁止修改。
- 一句话结论：把新语义的校验与消歧放在接入边界层（映射/写侧），冻结组件保持纯计算，用定向夹具+金本回放锁定语义，不在消费方散落逻辑。
- 证据：本包 F-AUD-01/03/04 全部落在 `src/core/routing-attribution.ts` 边界层；`src/core/routing-policy-v1.ts` blob 逐字节不变（`30d5cf072f31`），金本 29 查询/39 行重放 0 失配。
- 适用范围：任何"接入已冻结公式/契约组件并需落语义决定"的合并批；纯新建组件不适用。
- 失效条件：冻结组件解禁或升版原生支持该语义；或边界层与组件出现双重消歧（此时以组件为准，边界层退化透传）。
- 复核日期：2027-03-04
