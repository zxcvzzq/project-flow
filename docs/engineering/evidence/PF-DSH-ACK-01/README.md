# PF-DSH-ACK-01 · 隔离真实 DSH 通知/ACK 取证包

任务 PF-DSH-ACK-01（标称 C7 隔离 builder 试验，attempt 1）。执行者：唯一 builder `pf-dsh-ack-01-builder`。授权窗口 **2026-12-19T19:20:00Z–20:05:00Z**（CST 2026-12-20 03:20–04:05）；唯一一次真实 harness 启动 19:21:02Z，退出 19:21:32Z（exit 0，stderr 空）；内部 run **run-202612191921030-3bd974**，`startedAt=19:21:03.021Z`，`finishedAt=19:21:24.922Z`、21,901ms。父 I=`14de2fe92abf77c6541bb01d6cf2d0239b2ebd21`，受测 S=`2054f42019b688ba3e06ff8b0572d30ae60844e7`。**首轮**在 branch `layout/pf-dsh-ack-01-setup` 仅 D（交付证据+READOUT，父 S）与 F（十节回执，父 D）两个本地提交，旧对象不动；**R1 包装返修**见下节，必须读当前 clean 归档及其 manifest，不得援引首轮脏归档的包装计数。无 amend/push/gate/正式验收。

`RESULT.json` 实证：`status=all_checks_passed, ok=true`，276 项全过（A 105、B 57、C 59、probes 23），`failed=0`、`errors={runError:null,postflightError:null,fatal:null}`、`warnings=[]`。这只是隔离 builder 的取证事实，**不是 ACCEPTED、独立审计、gate、产品修复或 M3 关闭**。

## R1 纯离线包装返修（不改真实读数）

- **原因与边界**：lead 裁定首轮审计的 ACCEPTED 不采纳；首轮 `raw/observations.tar` 用了本机 bsdtar，归档内出现 365 个 `._*` AppleDouble sidecar（各 163 B）和 **368 个 PAX 扩展头**，而旧 manifest 只列 730 个 tarfile 逻辑成员中的 365 个（365+5 `.git`+其余真实件中的不一致：物理含 641 regular+89 dir，manifest 276 regular+89 dir）；89 个旧目录成员在 manifest 有尾 `/`、原始 tar 头却没有。PAX 外原始头共 1,098。该包装不能视为 C3 通过。
- **R1 只从原冻结 run/`.scratch` 和仓外保留的旧 D 资料重封，不重跑**：未启动真实 DSH/harness、未开新窗口、未用模型或网络、未执行全量或任何新一轮测试；真实 harness 次数仍是 **1**，276/276、七宿主和离线 7 pass/0 fail 读数原样保留。新 D2/F2 从 S 建在 `layout/pf-dsh-ack-01-rework`，旧 I/S/D/F 及仓外原件 `ROOT/r1-original/oldD` 未改。
- **当前归档**：`raw/observations.tar` 是单一固定头的 POSIX USTAR（magic `ustar\0`/version `00`），**SHA-256 `f5b980d34fec45714e63a1e6dc638f63b6a53088c6df6b0a9439e5ef9d662978`、2,764,800 bytes**；实际 **360 个物理成员（271 regular + 89 directory）**，无 PAX/GNU 扩展、无 AppleDouble/`._*`/`.DS_Store`、无任何 `.git` 元数据、无链接/设备/重复/绝对或穿越路径。固定归档元数据：文件 0644、目录 0755、uid/gid=0、uname/gname 空、mtime=0（原文件字节、哈希与真实运行输出不变）。默认 `/usr/bin/tar -tf` 的 360 行与 manifest 的 `members` 顺序及成员字符串全等（目录名含尾 `/`）；独立物理头解析和 tarfile 复读也全等。目录成员 `bytes=0, sha256=null`（无文件 payload）。
- **排除而不删原件**：365 个 AppleDouble 从未在 canonical manifest 中，只是首轮 bsdtar 从 xattr 物化出的 sidecar，全部从 clean tar 排除，未改 `.scratch`；**5 个 180 B 的 fixture worktree gitdir 指针文件（basename `.git`）**从 archive/`members` 排除并逐件列在顶层 `excluded_members`（原 member 路径、bytes、SHA-256、source_path、原因、旧轮证据）。这 5 件并非真实业务结果，仍留在原 `.scratch` 和仓外旧 D 归档（`ROOT/r1-original/oldD/.../raw/observations.tar`，旧 SHA-256 `82c94b30...`）可核。排除对 runId、场景终态、计数、时间、预期失败或读数的解释无影响；不得把排除写成 `runtime/dsh` 被读取或原件被删除。
- **清单与差异**：当前 `manifest.json` 的 `files` 列除 manifest 自身外 22 件交付（含 READOUT 和当前 tar），逐项新 bytes/SHA-256；`members` 按 tar 物理顺序逐项含 member_path、kind/type、tar_typeflag、mode、bytes、sha256、source_path（并附相对路径/source hash）、matches_source；`excluded_members` 5 件，`exclusion_rules`/`repackaging`/`coverage` 明列规则、数量、旧/新归档与校验结果。与首轮差异**仅包装及必要说明**：归档字节、manifest、README/隔离/验证说明/READOUT；六 harness 脚本、patch、`raw/offline/`、positive/negative/adaptation 及真实结果均不改。首轮 manifest SHA-256 `4501d1f0...`、旧 tar 3,516,928 bytes 等仅在 r1-original/旧对象中作历史对照。

## 怎么读（双证据入口）

1. **`positive.md`**：A 三单 + B/C 各一行大表，每行给 runId、taskId、projectKey、runId/txId/eventId、kind/终态/尝试序号、各记录时钟、有效/重复 ACK、effect、宿主计数和 **PF JSON 指针 + host state JSON 指针**；随后写 A payload/时间/计数对账、B 重投 lastReceiver 差异、C 重放读账与边界、probes 独立证明。PF 原件在 `E/.scratch/harness/evidence/runs/<run>/scenarios/<name>/scenario.json`；宿主原件在 `.../runtime/host-state/<state>/{inbox.json,effects.jsonl}` 与 `scenario.json#/hostSnapshots`。
2. **`negative.md`**：窗口外仅规则核对（未实跑）；无提名/停机/落盘丢 ACK/直连断连的预期失败表；停止位置、outbox 游标、ACK/effect、为什么替身/孤证/重复不能关 M3；原行与 CLI 退出码。
3. **`isolation.md`**：窗口/一次启动/7 个宿主 PID、路径、profile、端口、就绪、监听、SIGTERM、退出与残留；源/主仓/共享状态/安装指纹；网络与执行器边界、脱敏。
4. **`verification.md`**：实际命令、cwd/env、起止、退出码、关键输出、原件索引；离线 M3 与 typecheck 的限定；未验证清单。
5. **`adaptation.md`、`run-c7.patch`、`harness/`**：六脚本原件/适配后哈希，仅四处路径/提交/分支适配的 diff。**`raw/observations.tar`** 是 R1 干净脱敏 USTAR 原件归档（上节 360 物理成员）；**`raw/offline/`** 是离线验证日志。`manifest.json` 按实际 tar 顺序逐物理成员含类型/模式/bytes/SHA-256/源路径，并另列 5 个被排除 `.git` 指针；首轮 D/F 保留为旧对象，R1 的 D2/F2 完整 OID/提交统计在新回执。

## 宿主汇总（一次 harness 启动内的七个真实 DSH 子进程）

| host | 场景/用途 | PID | loopback 端口 | 终局 |
|---|---|---|---|---|
| A-host | A 同宿主三单 | 28657 | 63463 | 就绪/3 事件 3 effect，SIGTERM exit0 未强杀 |
| B-host-1 | B 停机对照 | 28747 | 63472 | 就绪后正常停；停机通知 ECONNREFUSED，0 effect |
| B-host-2 | B 同 stateDir 恢复 | 28783 | 63478 | 同 eventId 重投成功，attempts=1,dropped=0,effect=1 |
| C-host-1 | C 落盘后断 ACK | 28856 | 63483 | SIGTERM exit0；attempts=1,dropped=1,effect=1 |
| C-host-2 | C 重启去重 | 28889 | 63494 | attempts=2,dropped=1,dedupe=1,effect=1；首收/创建时间未改 |
| D-host-1 | probes 直连断连 | 28939 | 63509 | 桥 exit1、stdout 空；宿主 effect=1,dropped=1 |
| D-host-2 | probes 重启直连 | 28978 | 63513 | 桥 exit0 单行 ACK；attempts=2,dedupe=1,effect=1 |

七者同一安装 DSH、私有 `DSH_HOME`/shell HOME、私有 profile `pf-c7-receiver`、`--host 127.0.0.1 --port 0`；全部就绪行 2、lsof 仅 loopback，全部 SIGTERM exit0、forcedKill=false、端口关闭/无残留进程。详见 `isolation.md`；其后未再有真实宿主启动。

## 三组计数摘要（按各自时钟，精确时刻/指针见 positive）

- **A（3 单 × 3 CLI job run/recover/notify 链）**：`C7H-3BD974-A-OK` → `succeeded/terminal`；`…-MISS` → `needs_assignment/intervention`；`…-AUTH` → `stopped_auth/terminal`。各 `counts.attempts=1, terminalNotifications=1,outboxDeliveries=1,acks=1,duplicateEventsIgnored=0`；各终局通知 acked、outbox 空；PF 3 条 non-duplicate ACK（无重复）；A-host 累计 eventCount=3、unique=3、effectCount=3、totalAttempts=3、dedupe=0、dropped=0。3 个送达 message.payload 的规范 SHA-256 等初始 outbox payload；ACK record payload 因加 `lastReceiver` 是不同哈希对象。
- **B（同 ID 恢复）**：无提名 exit1 blocked/eventId=`*`/pending、deliveries=0；停机 notify exit1 failed/in_flight、0 有效 ACK、outboxDeliveries=1；恢复 notify exit0 acked。最终 `attempts=1, outboxDeliveries=2, acks=1, terminalNotifications=1, stateVersion=3`，PF ACK 一条 non-duplicate；B-host-2 `eventCount=1,effectCount=1,totalAttempts=1,dedupe=0,dropped=0`。重投 payload 在初始 `{notificationEventId,kind}` 上加 `lastReceiver`，初始哈希 a45d…；重投/ACK 哈希 a2ad…；宿主收件等于重试实际 outbox payload。
- **C（落盘丢 ACK）**：首投 exit1 failed/in_flight、PF acks=0/outboxDeliveries=1；host 已 event/effect=1、attempts=1、droppedAcks=1、首收=19:21:18.744Z=effect.createdAt。同 stateDir 重启同 ID 重试 exit0 acked：PF 一条 non-duplicate ACK、receivedAt=18.744Z、ackedAt=20.570Z、deliveries=2、outbox 空；host attempts=2、dropped=1、dedupe=1、effect 仍 1、首收/effect创建未改。**PF 从未收到第二条有效 ACK**；宿主 dedupe 计数不是 PF 重复 ACK 入账。
- **probes（不计 PF）**：直连桥首试 exit1、stdout 0 字节；D-host-1 已落盘 effect=1/dropped=1。重启 D-host-2 后直连调用 exit0/stdout 恰一行 ACK（receivedAt=首值），宿主 attempts=2、dedupe=1、effect=1；PF `rawAtEnd` 全空（eventCount=0）。它不替代 PF 闭环。

## 窗口、限制、停止位置与未验证（builder 不说 ACCEPTED）

- **检查节流**：补充 01 说上一全量 2026-12-20 02:07 CST 完成、约每 6 小时最多一次；本窗截至 04:05 CST 不到约 08:07 CST 的下一全量。本窗**没有跑 `npm run check`/npm test 全套**；仅在私有 `S` 快照跑指定 M3 定向 `node --test --test-name-pattern='M3' …`（7 pass/0 fail，exit0）与 `npm run typecheck`（exit0）。不得写全量通过或补一个替代来冒充全量。
- **未验证**：生产/真实模型/真实用户凭据/共享 profile/current GUI/外网/TLS/非 loopback；并发、多实例、崩溃/断电/存储损坏、取消、长稳；跨平台/其它 profile/其它 DSH 版本/HTTP 畸形输入；独立审计、reviewer gate、正式验收与 M3 关闭。无产品修复。确切条目/原因见 `verification.md` 与 `negative.md`。
- **停止位置**：无意外超时/阻断停止，整次 harness exit0。预定负例分别停在无提名分支、宿主停机 ECONNREFUSED、host 落盘后 socket ECONNRESET、直连桥 socket ECONNRESET；保留失败/in_flight 与重试用原 eventId，未重跑 run-c7、未删失败。顶层 exit0 不代表这些受控失败 CLI 为 0。
- **待 lead 处理**：审阅首轮 R/S/D/F 及 R1 D2/F2，复核当前 clean 归档/manifest 与排除项、证据、定向测试/未跑全量之声明、实际 diff/check-return；决定是否另排独立审计/gate/验收。本 builder 不填 gate、不做 review 裁决、不推送到任何远端。原位 scratch 保留供复核；clean tracked worktree 在提交后只含允许交付，忽略的保留项见新回执终检与 `isolation.md`。
