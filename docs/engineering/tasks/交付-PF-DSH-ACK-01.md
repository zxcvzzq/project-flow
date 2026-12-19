---
title: "PF-DSH-ACK-01 · 隔离真实 DSH 宿主通知与重连取证交付回执（R1 纯离线包装返修）"
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: pf-dsh-ack-01-builder
last_verified: 2026-12-20
verified_against: f916e1eb4a34f7caa418a76796b0999ee23dc305
---

## 一句话结果

首轮审计的 ACCEPTED 未被 lead 采纳，原因是归档物理条目与清单不符并有 AppleDouble、PAX 与 .git 污染；R1 只对同一冻结运行原件作纯离线重封和说明/清单更正，没有新开窗口、没有重跑真实 DSH harness 或任何测试，唯一一次真实运行的证据读数保持不变（脚本断言 276/276、七个自建宿主 exit 0 且无残留、隔离离线 M3 定向测试 7 pass/0 fail、typecheck exit 0）。当前提交为单父 D2，产出仅 READY_FOR_REVIEW，不宣称正式 ACCEPTED、不关闭 M3，也不代表全量检查通过。

## 变更文件

`docs/engineering/evidence/PF-DSH-ACK-01/.gitattributes`
`docs/engineering/evidence/PF-DSH-ACK-01/README.md`
`docs/engineering/evidence/PF-DSH-ACK-01/adaptation.md`
`docs/engineering/evidence/PF-DSH-ACK-01/harness/executor-auth.mjs`
`docs/engineering/evidence/PF-DSH-ACK-01/harness/executor-noop.mjs`
`docs/engineering/evidence/PF-DSH-ACK-01/harness/executor-ok.mjs`
`docs/engineering/evidence/PF-DSH-ACK-01/harness/host-plugin.mjs`
`docs/engineering/evidence/PF-DSH-ACK-01/harness/receiver-bridge.mjs`
`docs/engineering/evidence/PF-DSH-ACK-01/harness/run-c7.mjs`
`docs/engineering/evidence/PF-DSH-ACK-01/isolation.md`
`docs/engineering/evidence/PF-DSH-ACK-01/manifest.json`
`docs/engineering/evidence/PF-DSH-ACK-01/negative.md`
`docs/engineering/evidence/PF-DSH-ACK-01/positive.md`
`docs/engineering/evidence/PF-DSH-ACK-01/raw/observations.tar`
`docs/engineering/evidence/PF-DSH-ACK-01/raw/offline/m3.meta`
`docs/engineering/evidence/PF-DSH-ACK-01/raw/offline/m3.stderr`
`docs/engineering/evidence/PF-DSH-ACK-01/raw/offline/m3.stdout`
`docs/engineering/evidence/PF-DSH-ACK-01/raw/offline/typecheck.meta`
`docs/engineering/evidence/PF-DSH-ACK-01/raw/offline/typecheck.stderr`
`docs/engineering/evidence/PF-DSH-ACK-01/raw/offline/typecheck.stdout`
`docs/engineering/evidence/PF-DSH-ACK-01/run-c7.patch`
`docs/engineering/evidence/PF-DSH-ACK-01/verification.md`
`docs/engineering/review/PF-DSH-ACK-01-READOUT.md`

以上为 S→D2 全部 23 个新增普通文件。相对首轮 D，只有六个文件变化：README、isolation、manifest、raw/observations.tar、verification、READOUT；其余 17 个文件与首轮树逐字节相同。F2 只新增本回执；旧 D/F 及其对象未改写。

## 逐条判据结论

### C1 · 正向链路与恢复

- 输入/基线：I=14de2fe92abf77c6541bb01d6cf2d0239b2ebd21，实测 S=2054f42019b688ba3e06ff8b0572d30ae60844e7，运行源文件与 S 一致，无产品修复。R1 从同一冻结 run 原件重封，未再启动任何宿主。
- 预期：A 同一新宿主三单的终态/kind 互异且各一条终态通知；B 无提名保持 pending，停机失败保 in_flight，重启同 stateDir 沿用原 eventId 恢复；C 落盘 inbox+effect 后丢 ACK，重启同 stateDir 同 ID 去重确认；probes 与 PF 账本隔离。
- 实际：A OK succeeded/terminal、MISS needs_assignment/intervention、AUTH stopped_auth/terminal，各一条通知、各有效 ACK=1、宿主累计 3 inbox/3 唯一 effect 且逐单 payload 规范哈希与初始 outbox 相符，ACK.receivedAt=host.firstReceivedAt。B 的无提名 exit 1/blocked、eventId *，仍 pending、deliveries=0、有效 ACK=0；停机 notify exit 1/failed/in_flight、0 ACK、0 宿主收据或 effect；同 eventId 重启后 exit 0/acked，attempts=1、dedupe=0、effect=1、有效 ACK=1，transport 经 in_flight→failed→in_flight→acked，初始与重投 payload 唯一差异为追加 lastReceiver。C 首投 exit 1/failed/in_flight、0 有效 ACK，宿主落盘 attempts=1/droppedAcks=1/effect=1；同 stateDir 重启同 ID 后 exit 0/acked，attempts=2/droppedAcks=1/dedupeAcks=1/effect=1、仅一条有效 ACK，firstReceivedAt 与 effect.createdAt 保持首投值；probes 首败 exit 1/stdout 空，重启后 exit 0/单行同 ID ACK/receivedAt 保持首次值/effect=1，不计 PF 闭环。
- 结论：C1 的实得证据与首轮一致，满足任务书正向项，待独立复核；逐单字段、时间和 JSON 指针见 docs/engineering/evidence/PF-DSH-ACK-01/positive.md，主机/原件定位见 READOUT。R1 只改归档容器及说明，不改变这些读数。

### C2 · 失败保真与拒绝依据

- 输入/基线：同 S 固件和六件脚本；无窗口项只按签发规则核对，没有为负例启动程序；四个受控非零调用均来自唯一真实运行。R1 未重跑这些负例或其恢复。
- 实际：无窗口时不得启动且无账本、未创建 pending/无虚构退出码；B 无提名 exit 1/blocked 且仍 pending/outbox 有原 ID/投递与有效 ACK 为 0；B 停机和 C 丢 ACK 的 notify 均 exit 1/failed、通知 in_flight 仍在待投集合、ACK 行零；恢复后分别 exit 0/acked，按原始 ACK 行、transport、status、宿主磁盘互证，不以 ackReturned 单字段定案。既有 tests/job-journal.test.ts:526-573 的 M3 ack loss 只在隔离临时 journal 核对首 ACK 生效、第二 ACK 标 duplicate、stateVersion 不变；未注入真实账本。C/探针的宿主去重 ACK 与 PF 收到第二个 ACK 分开，本窗没有证明后者。
- 结论：C2 满足；分类、停止位置、outbox 游标、副作用、退出码与不可外推边界见 docs/engineering/evidence/PF-DSH-ACK-01/negative.md。替身/孤证/重复不足以关闭 M3，没有产品修复；未新增动态负例或其他接收端。R1 未变更原始失败输出或退出状态。

### C3 · 原件、清单和回执

- 原件：R=docs/engineering/evidence/PF-DSH-ACK-01/.scratch/harness/evidence/runs/run-202612191921030-3bd974，HS 同 run 的 harness/work 下 runtime/host-state，外层 W/log 均原位保留且 R1 未改 .scratch。RESULT、运行内 RESULT 和外层报告哈希一致；preflight/postflight/profile creation/work-scrub/secretScan/各场景/CLI/hosts/磁盘快照与探针齐备。仓外另留完整首轮 D 只读树（含旧归档）于 /private/tmp/pf-real-cycle.UOL4YI/r1-original/oldD。
- 首轮包装缺陷及裁定：物理重读旧 observations.tar 得 1,098 个原始 tar 头=641 普通文件+89 目录+368 个 PAX x 扩展头；库视图为 730 个逻辑成员，其中 365 个 ._* AppleDouble（各 163 bytes）、5 个 180-byte fixture .git gitdir 指针。旧 manifest 只列 365 成员（276 文件含 5 个 .git，加 89 目录），且目录 member_path 带尾 / 而旧 tar 头不带；首轮声称 ustar 不实。这些是包装缺陷，R1 不抹去旧提交、不称其合规。
- R1 干净归档：docs/engineering/evidence/PF-DSH-ACK-01/raw/observations.tar 为 2,764,800 bytes，SHA-256 f5b980d34fec45714e63a1e6dc638f63b6a53088c6df6b0a9439e5ef9d662978，D2 blob 43aad7db38dbff5478d37631b1f4fc8014d38bcd。POSIX.1-1988 USTAR，360 个物理头=271 普通文件（type 0、mode 0644）+89 目录（type 5、mode 0755、member_path 尾 /、bytes 0、SHA-256 null）；uid/gid=0、uname/gname 空、mtime=0；无 PAX/GNU 扩展、无 ._*、无 .DS_Store、无任何 .git、无链接/设备/FIFO、无重复/绝对/穿越；默认 /usr/bin/tar -tf 的 360 行与 manifest.members 同序逐字相等，独立原始头解析与 Python tarfile 双向复读全等。
- R1 清单：docs/engineering/evidence/PF-DSH-ACK-01/manifest.json 为 572,606 bytes，SHA-256 82a79a9ceb539abe4e59a22539a97eb45d749011e54bcc8ac6140d36be9fb068，D2 blob c08244325128e4dd1fa9d7ca27cba14ee681e446。package_revision=R1-offline-repack；files 列出 22 个 D2 交付文件（含 READOUT 与新归档，排除 manifest 自身，实际 bytes/SHA-256 均符）；members 按实际 tar 顺序完整列 360 个物理成员，每项有 member_path、kind/type/tar_typeflag、mode、bytes、sha256（目录 null）、source_path/source_path_relative、matches_source 等，逐项与 tar 和源路径双向全等。未改真实读数、未重算结果（results_recalculated=false）、271 个入档文件逐字节等同旧 tar payload、旧 manifest 哈希及 .scratch 源；89 目录确为真实源目录并在内容前。
- 排除规则与影响：旧归档 368 个 PAX 元数据头已去掉（仅重封包装元数据）；365 个 AppleDouble 是首轮 bsdtar 把扩展属性物化为 sidecar，不在旧 manifest.members、也不在新归档；5 个 .git 是 B 的 1 个、C 的 1 个、A 的 3 个 fixture worktree gitdir 普通文件（各 180 bytes，旧 mode 0600），均完整列在 manifest.excluded_members，含原路径/源路径/哈希/原因 included_in_archive=false。五个 SHA-256 为 A：8a5512373bebe6afe5b3a5edad3696b6b4bd7216d50fe30dcdfc8cc858ddcad5、8d04723c69d6d64fc7b46804ff495eabad8872c9271c3d1779a390a6f1be9d12、2807b42a8f8221dad3530b447c5295b4e0dd34492d278790f0d88c74eff434df；B：c6b524a64d78939c98d17c4978ba96006bec7c093339c7a871efd219344d250b；C：ef1d3afb36ed2f5131572f9c54cc883e30c92ab5e47bcc1378c92dd3d0af857a（以 manifest 的完整值为准）。排除不改 .scratch、首轮 D 和仓外 oldD 原件；原始文件及哈希仍可核。新归档不含链接/设备/重名/危险名。排除的是 gitdir 指针和打包副产物，不是业务证据字节；与首轮相比包装字节和哈希必然改变，业务读数不变。
- 结论：首轮物理/清单不一致已作为新提交的包装更正修复，D2=f916e1eb4a34f7caa418a76796b0999ee23dc305（tree efce94cf15047df79519010dbbe3ad10b553f111，唯一父 S），S→D2 仅 23 个 A；旧 D=35f3000f83d36ce8cf126d11e3b42250b2404f75、旧 F=037ef93d863105b382123cdabb7fa5b820cde6a6 保留。F2 只加本回执，待最终报告给实际 OID/字节/blob；本回执不自指哈希、不预言未来 OID。

### C4 · 隔离与清场

- 签发窗口 2026-12-19T19:20:00Z 至 20:05:00Z（CST 03:20–04:05）；启动前核 S、独立 Git 存储、主仓 HEAD/状态、共享 profile 元数据、安装文件及源指纹。外层唯一一次运行命令从 19:21:02Z 到 19:21:32Z、exit 0；脚本内 RESULT 19:21:03.021Z 到 19:21:24.922Z（21,901 ms）。
- 实际七个真实 DSH 宿主均由隔离 HOME/TMPDIR/DSH_HOME/DSH_AGENTS_HOME/FLOW_HOME 和 profile pf-c7-receiver 启动：A-host PID 28657/端口 63463；B-host-1 28747/63472；B-host-2 28783/63478；C-host-1 28856/63483；C-host-2 28889/63494；D-host-1 28939/63509；D-host-2 28978/63513。仅 127.0.0.1 动态端口，loopback /__pf_c7__/status 与磁盘、PID、日志互证；每个 SIGTERM 正常退出 0、forcedKill=false、portClosed=true、kill -0 为无进程、lsof LISTEN 空、postflight residues 空。
- 安装入口、asar、主仓（1a682b60a2e49841a7cb8d91f397b1dea0b154f6，仅 ?? HANDOFF.md）、共享 profile 前后指纹、源关键哈希、六脚本哈希和 secretScan/workScrub 结果详见 E/isolation.md、E/verification.md 与 preflight/postflight；原始 runner 的旧通用 ps EPERM disclaimer 未改，孤立声明已在 isolation 说明，本轮 hosts 的进程 ps/退出/端口证据实际可用。R1 只用 Node/Python/Git 离线读原件并写隔离仓/仓外日志，新 DSH=0、新网络/模型=0、新测试=0，未写共享 profile/主仓。

- 结论：原窗口仍符合一窗一次、单写隔离、受限网络和清场；R1 未启动真实 DSH，未产生新常驻进程/端口，旧窗口残留已清；未触发外网、真实模型、生产或共享 profile。观察盲区见未验证。

## 验证证据

- 窗口与唯一运行：外层 /usr/local/bin/node run-c7.mjs，cwd=E/.scratch/harness，env 仅私有 HOME/TMPDIR/FLOW_HOME、禁系统/全局 git 配置、禁凭证提示和 C.UTF-8；stdout 368 bytes/exit 0/stderr 0。RESULT status=all_checks_passed, ok=true, failed=0, total=276, passed=276，A 105/105、B 57/57、C 59/59、probes 23/23，errors.{runError,postflightError,fatal}=null。原始命令、日志和路径索引见 E/verification.md、E/positive.md、E/isolation.md，安全封装及逐件哈希见 E/raw/observations.tar、E/manifest.json。
- 先红→后绿（同一 eventId）：B notify-without-nomination 19:21:12.026Z exit 1/blocked/*；host-down 首次 19:21:14.017Z exit 1/failed（ECONNREFUSED，无 ACK/effect），同 stateDir 重启后 19:21:15.739Z 重投 exit 0/acked（receivedAt 19:21:15.799Z）；C 19:21:18.677Z exit 1/failed（ECONNRESET，无 ACK；宿主 attempts=1/droppedAcks=1/effect=1），19:21:20.570Z 同 stateDir 重启同 ID 重试 exit 0/acked（receivedAt 首发 19:21:18.744Z 保持）；probes 首败 19:21:22.503Z exit 1/stdout 空，重启后 19:21:23.994Z exit 0/一行 ACK、receivedAt=首值。动作顺序与退出码见对应 CLI meta/stdout/stderr、hosts 日志及 negative/positive。
- 隔离离线对照（原窗口取得，R1 未重跑）：从 S 的 git archive 解至 E/.scratch/verify-src 并复制独立依赖；私有 HOME/TMPDIR/FLOW_HOME/npm 离线缓存、禁外部代理/凭据。/usr/local/bin/node --test --test-name-pattern=M3 tests/job-journal.test.ts tests/managed-job-cli.test.ts exit 0，7 pass/0 fail，19:23:23–28Z；npm run typecheck（仅 tsc --noEmit）exit 0，19:23:30–33Z。stdout/stderr/meta 原件在 E/raw/offline/{m3,typecheck}.{stdout,stderr,meta}，未调用真实 DSH 或模型。
- R1 重封独立校验：仓外 /private/tmp/pf-real-cycle.UOL4YI/builder-logs/R1-repack-verification.json，ok=true；raw_headers=360、regular=271、dirs=89、default_tar_listing_exact=true、tarfile_reparse_exact=true、manifest_files_hashed=22、manifest_to_archive_and_back=true、source_payloads_verified=271、excluded_git_pointers_verified=5、retained_old_archive_verified=true；对实际 tar 全成员按 tar -tf、原始 USTAR 头、Python tarfile 和源文件/旧 payload/旧 manifest 哈希复算，无漏多重复/字节或类型模式不符。原 .scratch 的其余 ignored 文件未被收录或改写。
- 提交与差异：D2=f916e1eb4a34f7caa418a76796b0999ee23dc305，tree efce94cf15047df79519010dbbe3ad10b553f111，唯一父 S；S→D2 name-status 23 个 A，仅 E+READOUT；旧 D→D2 恰六个 M（上述包装/说明），其余 17 文件逐字节同；git diff --check S D2 exit 0、任务包与任务书 diff 对 S exit 0，工作树 clean。日志在 ROOT/builder-logs/R1-D2-*.{stdout,stderr,exit}、R1-oldD-to-D2-name-status.txt、R1-S-to-D2-name-status.txt、R1-D2-OID.txt。
- 节流与全量：补充 01 规定本窗不执行 npm run check；最近全量 2026-12-20 02:07 CST 已完成、下一约 08:07 CST，本窗截止 04:05 CST 未到期。R1 继续不运行全量、不写其为通过、不找替代。
- 提交前检查：R1 对 S 实跑 node src/cli.ts check-return --task=docs/engineering/tasks/PF-DSH-ACK-01.task.json --receipt=docs/engineering/tasks/交付-PF-DSH-ACK-01.md --base=2054f42019b688ba3e06ff8b0572d30ae60844e7 --json，预检与 F2 后终检均为 exit 0、ok=true、summary.errors=0、summary.warnings=0、findings=[]；日志在 ROOT/builder-logs/R1-precommit-check-return.{stdout.json,stderr.txt,exit} 与 R1-final-check-return.{stdout.json,stderr.txt,exit}。R1 仅为当前回执预检/提交后终检，不改仓库，不自行 gate、不判验收。

## 未验证

- 全量 npm run check 未运行（补充 01 的节流及负责人约 6 小时窗口，上次全量 2026-12-20 02:07 CST，本窗 04:05 CST 前未到期）；没有全仓/全测试套件结论，未发现不代表排除。
- R1 只离线重封，不新增真实 DSH、模型、网络或定向测试重复运行，不能扩充首轮运行读数；重封后的 C3 是否满足任务书由 lead/独立审计复判，旧 I/S/D/F/D2/F2 等对象保留不等于首轮已被接受。
- 独立审计、正式 gate、ACCEPTED、M3 正式关闭和后续合入均未执行；测试插件/接收入口的资格和证据充分性由 lead/独立审计判断。
- 未覆盖默认产品订阅、真实用户会话/界面、面板 C5、生产环境、真实模型调用、真实凭据或任何外网；未证明系统可外推到实际业务。
- 未覆盖并发、断电/机器崩溃一致性、一般 TLS、跨平台/跨 Node 版本、其他 profile、未做 HTTP 异常/畸形输入、全面 exactly-once；只证明原窗口三个本地合成终态与受控丢/重投场景。
- 未捕获线上 HTTP 原始报文；证明依赖真实宿主/桥 stdout、隔离 endpoint status、持久化 inbox/effects 与 PF 原件，不能把探针或 C 的宿主 dedupe ACK 外推为 PF 收到第二条 ACK。
- 旧 RESULT.unverified 的通用文字仍含历史 ps ... EPERM 提示；本轮 hosts 实际启动 ps 可用、停止后按退出/端口/kill/lsof 核无残留；该旧提示不改写原件，不作为本轮 ps 不可用的证据。其他观察盲区在 E/isolation.md。无新增运行失败或超时；首轮打包失败已在本轮更正包装，不追改旧失败/旧结果。

## 自决记录

- 决定：遵照补充 01 本窗不跑 npm run check，只保留原 M3 定向/typecheck 安全读数，R1 不再跑真实 harness 或重跑测试；原因：负责人约 6 小时全量窗口未到期且 R1 仅包装返修；影响：没有全量/新动态运行结论，回执明确披露，不以替代冒充。
- 决定：从 S 新建 rework 分支，D2 唯一父 S，添加 23 个允许路径文件（内容含旧轮六处包装/说明修正），旧 D/F 对象不作 reset/amend/改写，并在 ROOT/r1-original 保存旧交付原件；原因：lead 要求保留历史对象且返修不得覆盖旧提交；影响：旧提交仍可查，D2 是新的 reviewed 候选。
- 决定：不改 .scratch 和旧归档，只在新 USTAR 中排除 5 个 .git gitdir 指针和 365 个 AppleDouble/368 个 PAX 元数据头，保留全部 271 个业务文件原字节/哈希和真实目录结构；原因：满足 C3 干净物理成员/禁 sidecar/嵌套 Git；影响：归档 bytes/sha 改变，排除清单及原件位置可核，不影响原始读数。
- 决定：新 tar 固定 0644/0755、uid/gid=0、无 uname/gname、mtime=0，逐项 USTAR header 和 manifest 同序；原因：确定性、无扩展头、防环境元数据泄入；影响：只改变包装元数据/布局/哈希，业务文件 payload 不变。
- 决定：保留首轮 .gitattributes 的 raw/offline 空白例外与原始 typecheck.stdout EOF 空行，不改写原始日志；原因：保真并仍满足 diff --check；影响：仍只有 E 内包装属性，未改原始字节。
- 决定：本次不生成新 GEN/台账文件（任务白名单不允许），不写产品代码/测试/依赖/配置/任务书，不 gate/merge/push/发布；影响：只交本地 D2/F2 和 READY_FOR_REVIEW。

## 需要人工复核

- 请 lead/独立审计复核 R1 的物理 USTAR 头与 manifest.members 是否逐项同序同值（360 成员）、是否真正无 PAX/GNU、AppleDouble/.DS_Store/.git/链接/重复/穿越，并复算新 tar/manifest/files 哈希。
- 请判断排除五个 180-byte fixture gitdir 指针、不改变 .scratch/旧 D 原件的处置是否满足 C3；复核 manifest.excluded_members 的原路径/哈希/原因与 365 AppleDouble/368 PAX 说明、旧 D 到 D2 恰六处 M 及 17 个未变文件。
- 请复核包装元数据规范化和字节哈希变化没有改变任何业务读数/原始失败输出，C1/C2 资格与 M3 正式口径仍待独立审计；本回执只 READY_FOR_REVIEW。
- 请 lead 按约 6 小时规则到期后另跑全量检查，再走独立审计/正式 gate/验收；本窗未做，不写 ACCEPTED/关闭 M3。

## 需要决定

无

## 经验系统交付检查

- 采纳：OP-006（三源查询唯一候选）。实际核对：S→D2 的 git diff --name-status --no-renames 共 23 个新增，全部在任务书允许的 E 与 READOUT 写集，无源码/测试/配置/任务书；旧 D→D2 只有 README/isolation/verification/manifest/raw tar/READOUT 六处包装说明变化，其余 17 文件不变；manifest.files 的 22 件（排除 manifest 自身）与实际文件哈希相符，R1 只重封，未重跑 tests/build，原 M3/typecheck 日志未被改写。
- 未采纳：无其他候选项，无拒绝项。三源边界如实：operator 为 ok/7 条/唯一候选 OP-006；project 无候选；kit 为 unavailable（目录不存在，未检索），不可解读为 kit 已查无匹配。
- 新增：无新增。任务白名单未允许 GEN/台账文件，不越界写；本次发现写无新增。

## 本次发现

无新增
