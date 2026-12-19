# PF-DSH-ACK-01 · builder 读数（READOUT）

- **任务/尝试/计划版本**：PF-DSH-ACK-01，attempt 1，plan_version 1。唯一 builder/actor：`pf-dsh-ack-01-builder`。
- **范围**：隔离真实安装 DSH 的本地 loopback 三单通知、无提名/停机失败、落盘后丢 ACK、重启同 eventId 重放与直连桥 probes。没有产品修复；这册是证据读数，不是独立审计结论、不是 gate、不是 ACCEPTED 或 M3 关闭。
- **窗口**：授权 2026-12-19T19:20:00Z–20:05:00Z（CST 2026-12-20 03:20–04:05）。一次实际 harness 调用 19:21:02Z 起、19:21:32Z 返回，exit=0、stderr 空；内部 `startedAt=19:21:03.021Z` 到 `finishedAt=19:21:24.922Z`（21,901ms）。**实际真实 harness 次数=1**，未重跑；运行后没有另起真实宿主。取证后仍完成补充 01 允许的离线定向验证与交付，不能用那些耗时冒充真实验证。
- **Git/隔离身份**：I=`14de2fe92abf77c6541bb01d6cf2d0239b2ebd21`；实得且取证前后一致的 S=`2054f42019b688ba3e06ff8b0572d30ae60844e7`；branch `layout/pf-dsh-ack-01-setup`；根 `/private/tmp/pf-real-cycle.UOL4YI/repo`。主仓 `/Applications/My_everything/dsh/project-flow` 取证前后 HEAD `1a682b60a2e49841a7cb8d91f397b1dea0b154f6`、branch main、原已存在 `?? HANDOFF.md`；未写主仓。共享 `~/.dsh`、profiles、`~/.grok` stat 前后未变；安装 DSH exe SHA-256 `b02f5039…40934`、asar `45a049e7…cc77` 只读登记。详见 `docs/engineering/evidence/PF-DSH-ACK-01/isolation.md`。
- **脚本实证**：runId `run-202612191921030-3bd974`，结果 `status=all_checks_passed, ok=true`，checks 276/276、failed=0、failedNames=[]、warnings=[]、errors 均 null。A 105/105、B 57/57、C 59/59、probes 23/23。该结果只说明这份已适配脚本的断言全过；所有原件/原件路径在 `evidence/PF-DSH-ACK-01/positive.md`、`negative.md`、`verification.md`。

## R1 纯离线包装返修（不改实测）

- lead 裁定首轮审计 ACCEPTED 不采纳：首轮归档使用了本机 bsdtar，730 个 tarfile 逻辑成员里有 365 个 `._*` AppleDouble（163 B）和 5 个 `.git` fixture 指针，原始头另有 368 个 PAX；旧 manifest 的 365 成员及目录尾 `/` 也未与实际 tar 头全等。上述是包装/元数据缺陷，不是实测结果变化。
- R1 只从原冻结 run、`.scratch` 和仓外 `ROOT/r1-original/oldD` 纯离线重封：没有新 harness/DSH/新窗口/模型/网络/测试/全量。**真实 harness 次数仍为 1，276/276、七宿主和离线 7 pass/0 fail 仍是原读数**。原 I/S/D/F 保留；R1 从 S 建 `layout/pf-dsh-ack-01-rework`，D2/F2 OID 以新回执/仓外日志为准。
- 当前 clean `raw/observations.tar` 为无扩展单头 POSIX USTAR：SHA-256 `f5b980d34fec45714e63a1e6dc638f63b6a53088c6df6b0a9439e5ef9d662978`，2,764,800 B，**360 物理成员=271 regular+89 directory**，mode 0644/0755，mtime 0；无 PAX/GNU/AppleDouble/`.DS_Store`/任何 `.git`/链接/重复/绝对或穿越。默认 tar 列表与 manifest 顺序及成员字符串（目录尾 `/`）全等；271 文件字节/SHA 与旧 tar 和 `.scratch` 相同。排除规则、旧归档路径和 5 个 `.git` 指针逐件字段在 `manifest.json.excluded_members`/`repackaging`/`exclusion_rules`，原件未删。
- 这轮修改仅 packaging（tar/manifest）和所需说明（README/isolation/verification/本 READOUT），不改脚本、patch、raw/offline、实测数据；当前 D2/F2 仍只是本地 `READY_FOR_REVIEW`，不 gate、不称 ACCEPTED 或关闭 M3。

## 实测（非事后补写）

### 宿主身份与生命周期（七者都是这一次 harness 内的真实 DSH 子进程）

| host | PID | loopback port | 私有 stateDir（相对 `…/work/run-…/runtime/host-state`） | 就绪/停止终局 |
|---|---|---|---|---|
| A-host | 28657 | 63463 | A | loadedAt 19:21:09.140Z，SIGTERM exit0，forcedKill=false；最终 event=3/effect=3/attempts=3 |
| B-host-1 | 28747 | 63472 | B | loadedAt 19:21:13.431Z，SIGTERM exit0，forcedKill=false；停机后通知 ECONNREFUSED，0 effect |
| B-host-2 | 28783 | 63478 | B（同 stateDir 重启） | loadedAt 19:21:15.334Z，SIGTERM exit0；attempts=1,effect=1 |
| C-host-1 | 28856 | 63483 | C | loadedAt 19:21:18.252Z，SIGTERM exit0；丢 ACK 后 attempts=1,dropped=1,effect=1 |
| C-host-2 | 28889 | 63494 | C（同 stateDir 重启） | loadedAt 19:21:20.187Z，SIGTERM exit0；attempts=2,dedupe=1,dropped=1,effect=1 |
| D-host-1 | 28939 | 63509 | probes-D | loadedAt 19:21:22.214Z，SIGTERM exit0；effect=1,dropped=1 |
| D-host-2 | 28978 | 63513 | probes-D（同 stateDir 重启） | loadedAt 19:21:23.721Z，SIGTERM exit0；attempts=2,dedupe=1,effect=1 |

全部就绪行 2、`plugin=pf-c7-host-plugin` 且 status.pid 等于子进程 pid；启动 `ps` 见 PID 行、lsof 仅 `127.0.0.1`；七个都 portClosed=true、kill(0) alive=false、postflight listening=[]、无 forcedKill。真实 profile 名 `pf-c7-receiver`，私有 DSH_HOME/HOME/agents，命令用安装的 `DSH NEXT` asar bin，`--no-open --host 127.0.0.1 --port 0`；profile 从 shipped web 模板在私有域创建。环境固定 loopback、代理 127.0.0.1:9、执行器为无模型 SDK 的本地 fixture；无真实模型/凭据。逐项详见 isolation/adaptation。旧 RESULT disclaimer 的“ps EPERM”是继承模板，本轮 hosts 有实际 ps/exit/lsof 结果，按原件写而不援引旧话。

### A 三单与 B/C

| 场景 | taskId 尾 / 短名 | eventId | PF txId / runId | 终态 | PF 有效/重复 ACK | host 尝试/丢ACK/去重ACK；effect |
|---|---|---|---|---|---|---|
| A1 | C7H-3BD974-A-OK | 204d6dd0-28a5-4ac1-867e-0fde1cb3ee6b | TX-…-ok / 11dc9698-2c9a-41db-9929-d21d07f2bc6b | succeeded / terminal | 1 / 0 | 1/0/0；1 |
| A2 | …-A-MISS | f3e4fe7d-5419-4209-bd35-28dbb07fffc5 | TX-…-park / bbf624f0-3793-4db8-a85f-84c299b7155c | needs_assignment / intervention | 1 / 0 | 1/0/0；1 |
| A3 | …-A-AUTH | 84d2ef4f-c9e4-4fbd-a6bd-d7776a49f48d | TX-…-auth / 6e009b39-f4a8-4bd8-b8c0-ff766ff68679 | stopped_auth / terminal | 1 / 0 | 1/0/0；1 |
| B | C7H-3BD974-B-B-OK | ca1b0275-479c-4931-b617-525c5a928a72 | TX-…-ok / bc8081e0-837b-4b77-8345-f2fdb0864380 | succeeded（重试后 acked） | 1 / 0 | 1/0/0；1 |
| C | C7H-3BD974-C-C-OK | 454a206b-e983-4a1f-9bba-3e38fb6390ae | TX-…-ok / 32b4de50-cddd-4f21-b69e-0dc85a36cac5 | succeeded（重放去重） | 1 / 0（PF 只一条非重复行） | 2/1/1；1 |

完整 taskId、projectKey、PF runId/txId、观察时间、sentAt/receivedAt/ackedAt 与 JSON 指针逐行在 `positive.md`，不从本短表做时钟推断。A 三单各 stateVersion=3、attempts=1、terminalNotifications=1、outboxDeliveries=1、acks=1、duplicateEventsIgnored=0，终局 outbox 空；3 个送达 payload 的规范哈希分别等于各自初始 outbox payload（不是对含 lastReceiver 的 ACK record 哈希）。A-host 累计 eventCount=unique=effectCount=attempts=3、dedupe=dropped=0；三个有效 ACK 的 `receivedAt` 各自等于 host `firstReceivedAt=effect.createdAt`（09.634Z、10.097Z、10.562Z）。

**B**：无提名 CLI exit1/`status=blocked`/`eventId="*"`，原 pending、outboxDeliveries=0、acks=0，停止在无提名分支（未起 B-host-1）。B-host-1 正常停后 notify exit1/failed，outbox in_flight、deliveries=1、有效的 ACK=0；磁盘无 inbox/effect。用**同一 stateDir/eventId**重启 B-host-2 后 notify exit0/acked：PF outboxDeliveries=2、acks=1、重复0、stateVersion=3、attempts=1、terminalNotifications=1、outbox 空；host attempts=1、effect=1、dedupe=0、dropped=0，firstReceivedAt=15.799Z=effect.createdAt。首次 pending payload 哈希 a45d…（只 eventId/kind）；重投/ACK record payload 加 `lastReceiver`，规范哈希 a2ad…；宿主收到的是实际重试 outbox 同一 payload a2ad…，不是伪造初始字节相等。transport 原行 blocked→in_flight→failed→in_flight→acked。

**C**：首先 C-host-1 在 faultEventId 下收到通知；notify exit1/failed，delivery in_flight→failed（ECONNRESET），PF ACK 行空、outbox in_flight/deliveries=1、acks=0；而 host 已 inbox=1/effect=1、attempts=1、dropped=1、dedupe=0，firstReceivedAt=effect.createdAt=18.744Z。stopped SIGTERM 后这两条落盘仍在。C-host-2 加载同 stateDir 后重试同 ID exit0/acked；PF ACK 行唯独一条 duplicate=false，record 保留首投 sentAt18.677Z，receivedAt=18.744Z，ackedAt=20.570Z，PF deliveries=2、outboxDeliveries=2、acks=1、outbox 空；host attempts=2、dropped=1、dedupe=1、effect 仍 1、首收/effect createdAt 未改，lastReceivedAt=20.630Z。C-host stdout 自报 first `ack_dropped_after_persist` 再 `dedupe_acked`。**宿主 dedupe 计数不是 PF 真链路收到第二个有效 ACK 的证据**；PF 重复 ACK 拒绝只在既有临时-journal 测试中核对。

**probes（独立直连桥，不计 PF）**：eventId `pf-c7-direct-probe-disconnect-3BD974`。首试 19:21:22.503Z，exit1、stdout 0 字节、stderr ECONNRESET、ack=null，D-host-1 effect 已落盘 attempts=1,dropped=1,effect=1、首收/创建 22.472Z。正常停 + 重启 D-host-2 后，19:21:23.994Z 的直连调用 exit0、stdout 恰一行 ACK {`receivedAt=22.472Z`}，host attempts=2,dedupe=1,effect=1、首收/创建未改，lastReceivedAt=23.980Z；PF `rawAtEnd` 的 outbox/acks/deliveries/eventLines 全空、eventCount=0。

### 实测计数与判读边界

- 实测：以上字段取自 R/RESULT、scenario snapshots/rawSnapshots/hostSnapshots、host-state 文件及 CLI meta/stdout/stderr；原件在 `docs/engineering/evidence/PF-DSH-ACK-01/.scratch/harness/evidence/runs/run-202612191921030-3bd974/` 和同 run 的 `work/.../runtime/host-state`。R1 clean 字节安全副本在 `raw/observations.tar`，逐物理成员清单在 `manifest.json`（旧脏 archive 仅在仓外/旧 D 对照）。
- 推断/非推断：本册只报被记录到的事实（例如“重试后 PF 一条 non-duplicate ACK、host dedupeAcks=1、effect=1”），不据单机一次运行证明并发安全、断电一致性、所有网络行为或产品已完成。时间比较按各记录原值列示，不把跨进程绝对时钟当成因果证明。
- 限制/未验证：没有跑 `npm run check` 或全套（补充 01 节流；上一全量 02:07 CST、下一约 08:07 CST，本窗 04:05 前不到）；只在隔离 `S` 副本跑了 M3 定向 7 项（7 pass）和 typecheck（exit0）。未做独立审计/gate/正式验收；未覆盖真实生产订阅/真实用户模型/真实凭据；未覆盖并发、多实例、取消、外力 kill、断电或崩溃一致性/存储损坏/长稳；未覆盖 TLS/非 loopback/外网/其它平台/其它 profile/其它 DSH 版本/HTTP 异常或畸形输入。无原始 HTTP 报文捕获，不把脱敏日志当抓包。
- pending、停止位置：无意外失败停止。预定失败/停止在（1）B 无提名分支 exit1，outbox 原 pending；（2）B 停机 ECONNREFUSED exit1，PF in_flight/0 ACK、host 无 effect；（3）C 落盘后 ECONNRESET exit1，PF in_flight/0 ACK、host 1 effect；（4）probes 直连 ECONNRESET exit1/stdout 空。全部保留，未重跑、未清理失败行；同 ID 重试为正式记录的恢复步骤。**pending lead**：复核首轮 R/S/D/F 及 R1 D2/F2、当前 clean 归档/manifest/排除项与证据、未全量声明/实际 diff/check-return，决定是否另排独立审计/gate/验收。builder 不填 gate、不称 ACCEPTED/M3 关闭，不推送远端。
