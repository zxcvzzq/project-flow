---
title: "PF-DSH-ACK-01 · 隔离真实 DSH 宿主通知与重连取证"
doc_type: task
status: PREPARED
author: Astra
owner: builder
reviewer: lead
risk: L2
review_level: L2
plan_version: 1
last_verified: 2026-12-20
verified_against: 14de2fe92abf77c6541bb01d6cf2d0239b2ebd21
authoring:
  seat: Astra
  output_ref: 01a28fb5-6930-7ca2-ab17-d6d01f52d2ab/PF-DSH-ACK-01/v1
  content_sha256: af44168d82438a19533b6f654951898ee52a5fbdb1843119ae496d07267f4b3e
---

# PF-DSH-ACK-01 · C7 正式证据任务书

**2026-12-20 重编译，待 lead 审阅签发。** 本书只规定未来 builder 的动作。`prepared` 和作者摘要均不启动窗口。签发后交付到待审为止，独立审计、独立证据、lead 采纳与正式 gate 由后续角色完成。审计仍可因接收端资格或证据不足阻断 M3。

## 背景与目标

02B3 已接好持久 outbox、ACK 和 fail-closed transport。原 M3 未获点名接收端，保留 BLOCKED。12 月 19 日的隔离试验在旧 `7acce50` 上证明了一条可行路径，旧 lead 仅采纳技术前提。旧时间窗已过，旧脚本、276 项读数和三次历史运行均不能抵本次证据。

负责人 2026-12-20 原文如下。

> 放开、确认，做完以后就合。另外你每次6小时左右（可以做个定时任务）做完全量检查就可以push了

本片只使用有限隔离窗口的 C7 联调权限。用当前基线的正式 PF CLI 驱动本地合成任务，观察真实安装的 DSH NEXT 进程内专用测试插件有没有持久接收、只产生一次 effect 并回传匹配 ACK。执行器只制造三种终态。点名的接收端是独立 `DSH_HOME` 内 `pf-c7-receiver` profile 通过隔离 patch 加载的 `pf-c7-host-plugin`，由 `receiver-bridge.mjs` 将命令式 wire 消息转到 `127.0.0.1` 动态端口的 `/__pf_c7__/notify`，以 `/__pf_c7__/status`、进程和磁盘互证。桥收到真实宿主 2xx、同 ID 和有效接收时间才可输出一行 ACK。

不新增实现，不改宿主、产品配置、代码或测试。不使用聊天文本、echo、独立假 HTTP 服务或 PF 进程内接收器补齐链路。不得外推到默认产品订阅、用户界面、真实会话、面板 C5 或生产。禁止模型调用、外网、业务请求、真实数据与凭据、交易、常驻、共享 profile、删会话、改主线、合入、发布、push、定时任务、代写审计或 gate。

## 派单预算

- **唯一 builder 窗口为 lead 签发时刻 T0 至 T0 + 45 分钟，墙钟硬上限。** 仅限 `/private/tmp/pf-real-cycle.UOL4YI` 下签发指定的隔离仓。原 25 分软限、30 分硬限由本轮窗口替代。估算 40 分钟处理取证和整理，末 5 分钟预留清场、终检与报告，合计不得超过 45 分钟。派发延迟、暂停、预检、归档、本地提交都计时。
- 启动前记 T0、时区、绝对截止、当前时刻、余额、受控进程、隔离路径、观察项和终止办法。用已有本地执行器按剩余秒数设超时并预留清场时间，无法看守或余额不足则不启动。记录 builder、harness 各自实际开始、结束、耗时和停止原因。结束未形成的事实交最终报告。独审不计入该窗口。
- **只执行一次 `node run-c7.mjs`**，预计远短于施工窗口。脚本内故障注入、同 ID 恢复、多个宿主的启动与退出属于这同一次。启动命令一经发出即耗用机会，内部预检失败也不再启动。非预期错误、超时、隔离疑点、证据缺失或需扩权立即终止实验，仅安全清场、封存已有事实并报 lead。不得调参求绿、删除失败、从头再跑或越期补做。另一次真实取证必须由 lead 另立窗口并留痕。

## 输入、必读与开工条件

1. `I = 14de2fe92abf77c6541bb01d6cf2d0239b2ebd21`，tree `fb4e69fd5217d1baa8363a85a62f5e2178fe34b4`，起草时 `/private/tmp/pf-real-cycle.UOL4YI/repo` 为 detached HEAD。已继承 `7acce50` 的离线集成、CI 修复和后续 E1 preflight。原包的 `1a682b6` 仅为旧 planning basis。核对本次 `planning_source.inputs` 的路径和原始 SHA-256，读完 `required_reading`。只读主仓 `/Applications/My_everything/dsh/project-flow/HANDOFF.md` 的“全盘基线”“负责人决定（2026-12-20）”“其它关键前件”，及 `/private/tmp/pf-c2-evidence.ve8Mmy/owner-decisions/OWNER-DECISION-20261220-AUTHORIZATIONS-C2-C7-E1-MERGE-PUSH.md`。
2. 原 C7 包 `/Users/zhuzhaoqi/Documents/PF-Overnight-20261218/reassign-0704/resume-1227/C7/input/PF-DSH-ACK-01.task.json`。在 I 读 `AGENTS.md`、`skills/project-flow-builder/SKILL.md`、计划 58、`PF-OWNER-DECISIONS-2026-12-06.md`、`交付-PF-ATTEMPT-OBS-01.md`、02B3 任务书 M3、`docs/engineering/evidence/PF-ROUTING-02B3/M3.md` 与对应审查。读 `src/cli.ts`、`src/commands/managed-job.ts`、`src/core/` 下 `managed-job.ts`、`job-dsh-transport.ts`、`job-notifications.ts`、`job-journal.ts` 相关路径，以及 `tests/managed-job-cli.test.ts` 和 `tests/job-journal.test.ts` 的 M3 对照。
3. 只读 `/private/tmp/pf-c7-bridge.I5HnM3` 的 `LEAD-ACCEPTANCE-C7.md`、`LEAD-RERUN-REVIEW.md`、`grok-audit/PF-C7-HOST-RECEIVER-AUD.unsigned.md`，及下列命令点名的 `harness/` 六脚本。不得在旧目录运行、带入旧 work/evidence 或回写任何历史对象。
4. lead 签发前核直接前件 `PF-ATTEMPT-OBS-01` 在 I 的版本、独立意见和采纳边界，点名 PF/DSH 两端责任人、上述测试接收端、宿主版本、根目录和单写租约。由 lead 单独 setup，S 唯一父为 I，仅原字节新增本包与本书。按 `src/commands/auto.ts` 约定置于 `docs/engineering/tasks/PF-DSH-ACK-01.task.json` 及 `docs/engineering/tasks/任务书-PF-DSH-ACK-01.md`，作者说明不入仓。签发记录在包外绑定本次 S 的完整 OID、tree、两 blob 与原件指纹、实际工作仓和分支状态、执行席/会话、预算、窗口、撤销状态与本地 D/F 权限。未绑定、已撤销或不一致即在写入前停报。
5. builder 核读 S 的两件。受测 PF 源来自 I，运行时仓头是 S。逐项证实 S 仅新增包书且相关源与 I 一致。`--base` 全程取签发的 S，不用 I、短哈希、移动 HEAD 或旧试验仓。无需逐项索要普通施工批准。

## 唯一写集与文档影响

| 允许新增的仓相对路径 | 用途 |
|---|---|
| `docs/engineering/evidence/PF-DSH-ACK-01/**` | 下称 E。运行、原件、核对表、脚本副本与清单 |
| `docs/engineering/review/PF-DSH-ACK-01-READOUT.md` | builder 读数，分列实测、推断、限制和停止位置 |
| `docs/engineering/tasks/交付-PF-DSH-ACK-01.md` | 十节回执 |

其余全部禁止。既有 `src/**`（含 `src/core`）、`tests/**`、`scripts/**`、`plugin/**`、技能、包书、旧证据和所有台账、HANDOFF、`.flow.json`、`models*.json`、`gate.json`、`docs/kit/**`、模板、计划、`package*` 均只读。不得改忽略规则、Git 配置、依赖、原始夹具或历史审计。拒绝路径逃逸、链接到仓外、覆盖已有目录及借缓存或日志越界。脚本内在 E 下创建的空白夹具 Git 仓仅供模拟任务，夹具分支名 `main` 与 PF 主线无关。

## Experience

lead 已执行 `node src/cli.ts lesson suggest --role=builder --path=docs/engineering/evidence/PF-DSH-ACK-01 --tag=证据 --include-kit --json`。operator 为 ok，库内 7 条，唯一候选 OP-006。project 无候选。kit 为 unavailable，目录不存在，未检索。采纳 OP-006，按 `doc_impact.note` 人工将上表、回执与实际 diff 逐件核对，含回执的单独提交。未声明 `update`，不能把 DOC-01 当作这项核对的证明。未改产品行为，无其他文档同步。无拒绝项。

## 先只读核验

从 lead 指定的隔离仓根执行，以下为分步命令。先用干净的本地环境，禁用外部 Git 配置、凭证助手和可写共享缓存。每步核实退出码和输出再继续。只读阶段由会话留痕，核准后存入 E。`PF_C7_BASE` 只从签发记录取全长值。

```sh
I=14de2fe92abf77c6541bb01d6cf2d0239b2ebd21
S="${PF_C7_BASE:?缺少签发基线}"
E=docs/engineering/evidence/PF-DSH-ACK-01
P=docs/engineering/tasks/PF-DSH-ACK-01.task.json
B=docs/engineering/tasks/任务书-PF-DSH-ACK-01.md
FREC=docs/engineering/tasks/交付-PF-DSH-ACK-01.md
R=docs/engineering/review/PF-DSH-ACK-01-READOUT.md
O=/private/tmp/pf-c7-bridge.I5HnM3/harness
M=/Applications/My_everything/dsh/project-flow
APP='/Applications/DSH NEXT.app/Contents'
W="$PWD/$E/.scratch"
H="$W/harness"
export GIT_OPTIONAL_LOCKS=0 GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_TERMINAL_PROMPT=0
pwd -P
git rev-parse --show-toplevel --git-common-dir
git rev-parse HEAD "HEAD^{tree}" "$I^{tree}"
git rev-list --parents -n 1 "$S"
git branch --show-current
git -c core.quotePath=false diff --name-status --no-renames "$I" "$S"
git ls-tree "$S" -- "$P" "$B"
shasum -a 256 "$P" "$B"
git status --porcelain=v1 --untracked-files=all --ignored
git check-ignore -v "$E/.scratch/harness/run-c7.mjs"
command -v node
node --version
if [ -e node_modules ] || [ -L node_modules ]; then ls -ld node_modules; fi
git -C "$M" rev-parse HEAD
git -C "$M" status --porcelain=v1 --untracked-files=all
shasum -a 256 "$M/HANDOFF.md" "$APP/MacOS/DSH NEXT" "$APP/Resources/app.asar"
stat -f '%i %p %z %m %c' /Users/zhuzhaoqi/.dsh /Users/zhuzhaoqi/.dsh/profiles
lsof -nP -iTCP -sTCP:LISTEN
node src/cli.ts auto status --task="$P" --base="$S" --json
```

- 对照签发值核实物理目录、独立 Git 存储、HEAD=S、唯一父 I、两个 A、原字节与模式、工作区和暂存区干净、三处新路径均不存在、忽略项逐一可解释。`auto status` 只读流程提示，不执行 `auto next/run`。Node 需与脚本锁定的 `v24.14.1` 一致。I 的 `node_modules` 观察为指向主仓的链接，禁止沿它写入、安装或使用共享可写缓存。需要依赖的回归仅用隔离的离线副本。
- 旧脚本另锁主仓 HEAD `1a682b60a2e49841a7cb8d91f397b1dea0b154f6`、状态仅 `?? HANDOFF.md`。只允许无锁只读指纹，不在主仓执行 PF。补记主仓分支、状态、HANDOFF 哈希、安装路径与版本、两个安装文件的 stat 和 SHA-256。共享 `~/.dsh` 及 profiles 仅取元数据，递归对相对路径、类型、inode、大小、mtimeNs、ctimeNs 排序取摘要，不跟链接、不读凭据内容、不输出敏感名称。监听表仅留相关 PID、端口与地址。运行后按相同口径复算，目录 stat 一致不能证明每个文件字节一致。
- 核实网络隔离只准回环，禁固定 8787/8812。确认当前系统限制、进程观测和清场权限有效。预核脚本完整启动链，安装入口为 `/Applications/DSH NEXT.app/Contents/MacOS/DSH NEXT` 以 `ELECTRON_RUN_AS_NODE=1` 读取 `Contents/Resources/app.asar/node_modules/@deepseek-ai/dsh/lib/bin.js`，宿主参数含 `--profile pf-c7-receiver --patch <本轮隔离文件> --no-open --host 127.0.0.1 --port 0`。脚本的代理值与端口快照单独不足以证明没有外联。无法保证隔离、需动共享设置或原断言与实况不匹配时立即停报。

## 六件副本和唯一一次真实运行

确认窗口有效且上述检查通过后才写入。利用既有 `.gitignore` 的 `.scratch/` 规则，在 E 内的私有 W 暂存运行文件，防止产物在运行中破坏原脚本两次 clean 断言。前后另查 `--ignored` 并盘点 W。不得减弱 clean 检查，归档后必须有可审的非忽略交付物。

```sh
umask 077
mkdir "$E" && mkdir "$W" "$H" "$W/home" "$W/tmp" "$W/flow" "$W/log"
for f in run-c7.mjs host-plugin.mjs receiver-bridge.mjs executor-ok.mjs executor-auth.mjs executor-noop.mjs
do
  shasum -a 256 "$O/$f"
  cp -p "$O/$f" "$H/$f" && cmp "$O/$f" "$H/$f" || exit 1
  shasum -a 256 "$H/$f"
done
```

复制前核六件为普通文件并与包内 pins、旧审计源哈希一致。仅在 `$H/run-c7.mjs` 副本将 `PF_REPO` 设为本次物理仓根、`PF_EXPECTED_HEAD` 设为已核 S 的完整常量，前后两处旧分支常量换为签发的精确分支值（detached 时为空串，另以 `git symbolic-ref -q HEAD` 返回 1 及 HEAD 成功解析互证）。输出本已相对脚本定位，无需再改。禁止动态取现场 HEAD 当期望、取消断言、改主仓预期、改执行器/桥/插件/协议/用例或清场。保留原件、初拷、适配后和运行后各自哈希，五件无差异也逐项写明。

```sh
diff -U0 "$O/run-c7.mjs" "$H/run-c7.mjs" > "$W/log/run-c7.patch"
shasum -a 256 "$H"/*.mjs
git status --porcelain=v1 --untracked-files=all
```

`diff` 有预期差异返回 1，须逐行审阅并在 `adaptation.md` 记录用途和行号，其他错误即停。核对旧仓路径和旧 HEAD 已退出实际执行路径。启动前将窗口、指纹、命令、观察和停止条件写入 `$W/log`，再次核时。确认脚本子环境隔离 HOME、TMPDIR、DSH_HOME、DSH_AGENTS_HOME、FLOW_HOME 和 ledger。仅由已安装 DSH 使用随附 `web` 模板在空的隔离目录创建 profile，唯一附加插件为本轮副本。由受限执行器监督以下单次命令，日志文件必须全新。

```sh
date -u '+%Y-%m-%dT%H:%M:%SZ' > "$W/log/run.start"
rc=0
( cd "$H" && env -i PATH=/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin \
  HOME="$W/home" TMPDIR="$W/tmp" FLOW_HOME="$W/flow" \
  GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_TERMINAL_PROMPT=0 \
  LANG=C.UTF-8 node run-c7.mjs ) > "$W/log/run.stdout" 2> "$W/log/run.stderr" || rc=$?
printf '%s\n' "$rc" > "$W/log/run.exit"
date -u '+%Y-%m-%dT%H:%M:%SZ' > "$W/log/run.end"
```

不另发 `job notify`、真实请求或手工 ACK。正常路径在脚本内完成 `run --managed --cmd`（仅三个本地 executor）、`job recover/status/notify` 与探针。预期整次 exit 0，`RESULT.json` 的 `ok=true`、`checks.failed=0`，场景完整且无 fatal、采集或清场错误。无论成败，先确认每个本轮 PID、执行器进程组和动态端口已释放，再做后置指纹。以运行目录、子进程关系、就绪日志和端口核对归属，只定向终止已确认属于本轮的残留，禁止按应用名批量杀进程。记录信号、退出码、`kill -0` 结果及 `lsof -nP -iTCP:"$port" -sTCP:LISTEN`，与原有监听分列。残留、强杀、无法判明或前后漂移均停报。仅按脚本原有机制擦除临时测试 token，保留脱敏记录，不清空运行目录。

## Acceptance criteria

### C1 · 正向链路与恢复

在 `E/positive.md` 为 A 三单和 B、C 各列一行以上。每行标注本轮 runId、场景、taskId、projectKey、PF runId、txId、通知 eventId、kind、终态、尝试序号、观察时间、发出/首次接收/确认时间、有效与重复 ACK 数、effect 数和原件相对路径及行号或 JSON 指针。PF 的 `notificationEventId` 对应 CLI 的 `eventId`，不要误用任意事件行 ID。按各自时钟原值记录，勿用事后时间填补缺口。

| 路径 | 必须由本轮原件证明的结果 |
|---|---|
| A 同一新宿主 | OK 为 `succeeded / terminal`，MISS 为 `needs_assignment / intervention`，AUTH 为 `stopped_auth / terminal`。三 ID 互异，各自原终态不变，一条终态通知。初始 pending，notify 各 exit 0、acked，宿主累计 3 inbox、3 唯一 effect，逐单 payload 与初始 outbox 规范值相符。 |
| B 宿主先停 | 无提名后再点名已停宿主，失败时宿主零收据和 effect。恢复后仍是同一通知，运输日志按 `in_flight → failed → in_flight → acked`，最终一次 effect、一次有效 ACK。对比初始与重投 payload，实列 `lastReceiver` 差异，不能以同 ID 推导字节相同。 |
| C 落盘后断连 | 首次 inbox 和 effect 已持久化，ACK 前断开，发送端未获 ACK。同一 stateDir 重启，沿用原 ID，宿主 attempts=2、droppedAcks=1、dedupeAcks=1，inbox/effect 仍各一份。首次接收与 effect 创建时间保持不变，PF 最终仅一条有效 ACK。 |
| probes 直连桥 | 首次非零退出且 stdout 空。重启后 exit 0，仅一行同 ID 的 ACK，receivedAt 保持首次值，effect 一次。单列为桥探针，不计入三单或 PF 账本闭环。 |

对照原始 outbox 快照、`events.jsonl`、`dsh-transport/deliveries.jsonl`、`acks.jsonl`、CLI、宿主 HTTP、磁盘及日志。宿主 `message.deliveredAt` 对应实际到达的投递尝试，ACK 的 `receivedAt` 等于 `firstReceivedAt`。每个有效 ACK 必须匹配 ID、关联原 txId，生效后该 ID 才能移出待投集合。恢复不重跑任务、不增终态，`activePolls=0`。真实宿主必须有已安装可执行文件及 asar 入口、隔离 patch、就绪行、子 PID 与插件 status PID 一致、profile 路径和回环监听的共同证明。只看到 `RESULT.ok` 不足以判定。

### C2 · 失败保真与拒绝依据

`E/negative.md` 按输入、预期、实得、命令与退出码、停止位置、outbox 游标、ACK/effect、副作用、依据和验证类型逐项列示。区分脚本内预期失败与整次实验异常。

- **无窗口**只做授权规则核对。把缺失、已过期或超预算的时间条件逐项代入开工规则，判为不得启动，不触投递、不改任何既有 pending。不得为负例越窗运行。无账本时记录未创建，不虚构 pending 或退出码。
- **无接收端**看 B 的 `notify-without-nomination`，预期 exit 1、`blocked`、结果 ID 为 `*`。在快照核对原通知仍 pending、outbox 有该 ID、投递和有效 ACK 均 0。B 停机及 C 丢 ACK 时各自 notify 非零、failed，记录为 `in_flight` 且仍在待投集合，ACK 行数为零。保存恢复前的真实停止位置和恢复后的原件。即便 `deliveries[].ackReturned` 为 true，仍以 ACK 原始行、transport、status 与宿主事实互证。
- **替身、孤证和重复**做可复查的证据取舍对照。在只读视图分别只给出进程内 journal 夹具、只给出发送日志、只给出重复 ACK 或同一 ACK 的重复引用，逐项标出缺少的宿主 PID、磁盘、同 ID 或首次有效行，结论均为不足以关闭 M3。不改原件，不向真实账本注入行。用既有 `tests/job-journal.test.ts` 的 `M3 ack loss` 案例核对首次 ACK 生效、第二次标 duplicate、状态版本不变。接收端对重放回复去重 ACK 与 PF 收到第二个 ACK 是两个事实，C/probes 不能证明后者在真链路出现过。
- 预期故障与恢复按实际时间写“先红”“后绿”，链接同一 ID 的原始输出与命令退出码。这是故障恢复证据，无产品修复。若未恢复，明确只见失败、未见成功，保留部分产物和未验证，不能为满足 CR-06 补造通过。规则对照不能写成程序实测。若正式口径还要求新增动态负例或其他接收端，保留缺口，停交 lead。

### C3 · 原件、清单和回执

1. 原位保留 `$H/evidence/runs/<runId>`、`$H/work/<runId>` 及外层日志。核验 `RESULT.json`、`REPORT.md` 与运行内对应文件相同，读 preflight、postflight、profile 创建、work-scrub、secretScan、各场景错误与检查明细。按本轮实际计数报告，不预填历史总数。保存 `hosts/` 脱敏 patch、endpoint、进程元数据和日志，`scenarios/{A,B,C,probes}/` 下 CLI 三件、scenario、快照、host-snapshots、pf-files、ledger 与探针。另从本轮 `runtime/host-state/{A,B,C,probes-D}/` 逐字节保留 `inbox.json`、`effects.jsonl`，比对快照哈希。缺文件、截断、重复键或采集错误如实单列。桥的直连输出和宿主 ACK 日志按实际保存，未捕获的 HTTP 原始报文不得补写。
2. 经泄密和路径检查后，六个实际执行文件原字节复制到 `E/harness/`，保存 `E/adaptation.md` 和零上下文补丁。将本次可交付原件按相对路径放入 `E/raw/`。可用下列无损封装，避免 Git 文本转换、空行告警或数百个路径混入回执。先逐件检查仅普通文件，无链接、越界、秘密或嵌套 Git。`RUN` 只取本轮核实的单个目录名。命令示例限完整、安全的成功采集，缺项不得用空文件替代。

```sh
mkdir "$E/harness" "$E/raw"
cp -p "$H"/*.mjs "$E/harness/"
cp -p "$W/log/run-c7.patch" "$E/run-c7.patch"
COPYFILE_DISABLE=1 tar -cf "$E/raw/observations.tar" -C "$W" log \
  harness/evidence "harness/work/$RUN/runtime/host-state"
tar -tf "$E/raw/observations.tar"
shasum -a 256 "$E/raw/observations.tar" "$E/harness"/*.mjs
```

不得整体复制 `work`、`runtime/dsh`、profile、自生成的凭据、匿名标识、未脱敏 endpoint/patch、用户环境或嵌套仓。内置扫描跳过部分目录，须再核交付集合。发现敏感或不安全材料就地限制访问、保留并报阻断，仅记录安全定位与缺项原因。失败原件同等保留，不能改写、覆盖或清理。历史试验的报告措辞若仍出现在副本输出，保留原文并在 READOUT 解释来源和本轮身份。
3. `verification.md` 写实际命令、cwd、环境边界、起止/耗时、退出码或信号、关键输出、原件索引、影响面回归及明确的“未验证”。用 I/S 和脚本补丁定位前后版本，说明无产品修复。独立于真实 run，在 E 内隔离验证副本执行已有离线对照和仓规提交前检查。副本须与 S 受测源相同，只用本地已有的独立依赖、私有 HOME/FLOW_HOME/TMPDIR、npm 离线缓存，所有临时输出均在 W。用分开的新日志保存下列各命令 stdout、stderr、退出码和耗时，逐件收进 `E/raw/` 或单独无损归档并编入清单。核对检查不会调用模型、访问外网、另启真实 DSH 或写主仓。不得在交付树执行会写范围外的检查。无安全条件、失败或超限保留日志停报，不能补装、另开窗口或跳过后声称通过。

```sh
node --test --test-name-pattern='M3' tests/job-journal.test.ts tests/managed-job-cli.test.ts
npm run check
```

4. `manifest.json` 写任务、计划版本、尝试、I、实得 S、runId、时间范围、actor 和逐件 `files`。逐条给仓相对路径、原始 bytes、SHA-256 小写 64 位、来源路径及 actor、采集时间和目标提交（实测 S，另列原来源版本）。涵盖 D 的每一交付文件和 READOUT，排除 manifest 自身。封装时另以 `members` 为每个原件记录容器路径、成员路径及同样字段，对照源和 `tar -xOf` 字节数及哈希。以实际文件反查清单，拒绝漏项、多项、重复、路径漂移和原件不符。缺项列原因与影响，不作通过。清单自身 bytes、哈希和实得 D 留给回执，回执 bytes、哈希和实得 F 留给最终报告。不得自引用未来 OID。
5. READOUT 汇总窗口、宿主身份、三单与 B/C/probes 表、实测计数、双边索引、限制、遗留 pending 与停止位置。`verification.md` 和回执至少披露未覆盖的生产订阅、真实用户/模型、并发、断电或崩溃一致性、TLS、跨平台、其他 profile、未做的 HTTP 异常输入，以及独审和 gate 状态。旧调试失败目录不可复核，不能沿用为本次成功记录。

### C4 · 隔离与清场

`E/isolation.md` 对照签发与实际时段、唯一启动次数、运行根和限制，附前后同口径主仓、安装、共享 profile、PF 源与六件哈希和比较结果。逐宿主列实际 PID、路径、profile、端口、就绪、监听、停止、退出与残留，关联 preflight/postflight 和独立后查。留受限网络与本地 executor 的证据及观察盲区。无授权窗口、错进程、假 ACK、外网、真实模型或凭据、共享写入、越界改动、未确认清场均不得判通过。停止后冻结在途，移交未确认 ID、最后命令和证据目录，不清账、不重新投递。

## 本地 D/F 与十节回执

只在有效签发和本地提交权限内操作。运行完成、证据安全且提交前检查通过，才按下列顺序建立单父链。每步查实际暂存文件，拒绝改删、重命名、gitlink、符号链接、隐含输出及写集外文件。不要 `git add -A`、强制加入运行区、amend、重置或改写失败提交。

```sh
git -c core.quotePath=false status --porcelain=v1 --untracked-files=all --ignored
git add -- "$E" "$R"
git -c core.quotePath=false diff --cached --name-status --no-renames "$S"
git diff --cached --check "$S"
git commit -m 'PF-DSH-ACK-01: record isolated C7 evidence and readout'
D=$(git rev-parse HEAD)
git rev-list --parents -n 1 "$D"
git diff --check "$S" "$D"
git -c core.quotePath=false diff --name-status --no-renames "$S" "$D"
```

D 唯一父为 S，只增 E 中可交付文件与 READOUT。复算 D 各 blob 与 manifest，再写 `$FREC`。前言六项为 `title`、`doc_type: delivery_receipt`、`status`、`owner`（实际 builder，不能为 lead）、`last_verified`（实际日期）、`verified_against`（实际 D 全长）。仅用 `READY_FOR_REVIEW` 或 `BLOCKED`。未到 D 就停时，原位封存，由最终回复交阻断事实，不能预造提交。正文严格使用下列十个二级标题，顺序不变。

| 标题 | 内容 |
|---|---|
| `## 一句话结果` | 本轮能证明什么、止于何处，是否待审 |
| `## 变更文件` | S→D 的全部实际仓相对文件，每行一个反引号路径，不写目录或通配符。按 CR-12 排除回执自身，F 的唯一新增另核 |
| `## 逐条判据结论` | C1–C4 各自的输入版本、预期、实际、结论、证据定位和缺口 |
| `## 验证证据` | 窗口、实际命令、退出码、关键输出、先红与后绿的真实顺序、原件位置、清单指纹和回归 |
| `## 未验证` | 未执行、不可证明、未关闭、失败余项与限制。不得以未发现代替排除 |
| `## 自决记录` | 每行一项决定、原因与影响，无则写无 |
| `## 需要人工复核` | 测试插件资格、证据链与其他待复核处，无则写无 |
| `## 需要决定` | 无则仅写无。有则按下节六行记录 |
| `## 经验系统交付检查` | 写采纳 OP-006 的实际核对结果，或未采纳及理由，并交代新增情况 |
| `## 本次发现` | 无则仅写无新增。有则每条严格按下方六字段，逐行非空，不使用编号或表格 |

```text
- 触发信号: 实际观察
- 一句话结论: 可复核做法
- 证据: 具体定位
- 适用范围: 适用边界
- 失效条件: 不再适用的条件
- 复核日期: YYYY-MM-DD
```

通用候选只在回执提出，交 lead 另处置。禁止越界新增 GEN 文件、写台账或修改 kit。

## 需要决定

仅在确有阻断或取舍时，在回执该节按以下格式逐项填写，不复制示意值。普通施工无需另请负责人审批。

```text
- needs: lead
- blocking: true
- question: 待决定的问题
- options: 可选处理
- recommendation: 有依据的建议
- consequence: 各选项的影响
```

`needs` 只能填 `user`、`lead` 或 `astra`，`blocking` 只能填 `true` 或 `false`。F 唯一父为 D，只增回执。提交前复核回执与 D，F 后再做终检。

```sh
git add -- "$FREC"
git -c core.quotePath=false diff --cached --name-status --no-renames "$D"
git diff --cached --check "$D"
node src/cli.ts check-return --task="$P" --receipt="$FREC" --base="$S" --json
git commit -m 'PF-DSH-ACK-01: deliver builder receipt for D'
F=$(git rev-parse HEAD)
git rev-list --parents -n 1 "$F"
git rev-parse "$F^{tree}" "$F:$FREC"
shasum -a 256 "$FREC"
git diff --check "$S" "$F"
git -c core.quotePath=false diff --name-status --no-renames "$D" "$F"
git -c core.quotePath=false diff --name-status --no-renames "$S" "$F"
git diff --exit-code "$S" "$F" -- "$P" "$B"
git status --porcelain=v1 --untracked-files=all --ignored
node src/cli.ts check-return --task="$P" --receipt="$FREC" --base="$S" --json
```

终检要求自检 exit 0、ok=true，无错误，逐项披露并解释警告与 stderr。复核工作树和暂存区干净，忽略项仅限已解释的初始项及 E 内运行留存。清单、源文件、提交 blob 与回执字节相符。回执不预言 F 或终检。终检留在会话，由 lead 另行保管，不在 F 后追加仓库文件。任一异常如实报告 BLOCKED，停在实际对象。

**最终回复用三句话。** 第一句给回执路径、状态、窗口实耗和真实运行次数。第二句列变更范围、实得 I/S/D/F、回执 blob 与 SHA-256、清单和读数位置、diff 与 check-return 结果。第三句说明未验证、失败停止点、pending、清场与需 lead 处理的事项。没有形成的对象明确写未形成。不得自行宣告 ACCEPTED、关闭 M3 或放行后继。
