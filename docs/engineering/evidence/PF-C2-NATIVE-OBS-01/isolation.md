# PF-C2-NATIVE-OBS-01：隔离、权限与收尾

## 授权和窗口

- 签发来源、任务包/书与 lead review 等文档在 plan.inputs；观察器、加载器、harness、测试、原 sink、package.json 与 tsconfig.json 在 plan.sources。冻结计划位于 raw.tar.gz 根 live-plan.json（不是 plan/live-plan.json），window.json 记录其 SHA-256。
- 开窗前 last read-only snapshot；唯一实际 listener 与 .used 标记写入私有运行根。实际时间：2026-12-20T10:08:23.766Z 至 2026-12-20T10:08:37.090Z，elapsedMs=13323.151375。
- 书面撤销只认精确路径 `/private/tmp/pf-c2-neon.B71eGT/lead/REVOCATION-PF-C2-NATIVE-OBS-01-WINDOW-22.md`（由 windowId 推导的 REVOCATION-PF-C2-NATIVE-OBS-01-WINDOW-<N>.md）；开窗前和每例启动前 lstat 该路径必须 ENOENT，不存在时继续而不是假停；存在即 BLOCKED。独立 watchdog 也轮询同一精确路径并记录；不以通用名称或撤销目录代替。window-start.json 与 cleanup.json 绑定路径和 absent-before-listener 读数。
- 没有重试、第二窗口、配置检查、全量 check、gate、push、merge、amend 或外部服务。

## 共享边界元数据（F01）

- 仅对三组必需根做直接条目清点：`.dsh`、`.dsh/profiles`、`.project-flow`。三组都位于实际用户 home 下，为计划的必测共享边界；required 根缺失、非目录或不可读即停，不静默忽略不可测路径。
- `.dsh` 清点全部直属名称；其中如存在 `.credentials.yaml`，只对其及根做 lstat 元数据，不 open/read/hash 内容。`.dsh/profiles` 清点全部直属名称（目录本身如 node_modules 也只记元数据），并要求 desktop/headless/web；不递归 profiles、sessions、logs、cache 或 node_modules。计划在冻结时逐名覆盖实际直属集合，缺少或有未列项即拒。
- snapshots/pre.json 与 post.json 中 sharedMetadata 保存计划名、实际观察名、各直属项的完整 lstat 元数据（含 mtimeMs/bytes）与 coverageComplete。归档验证会核对稳定字段的完整形状/类型，前后用 sharedMetadataIdentityProjection 比较稳定身份（组 id/root/required/collect/plannedNames/observedNames/coverageComplete；rootStat 与 entry stat 的 exists/type/dev/ino/uid/gid/mode）。仅共享 mtimeMs/bytes 的观察变化不改变判等；结构/身份变化即失败，若另有实际读到共享内容变化的证据也应停止。此比较不读取共享内容，不证明 inode 原地内容未变，也无 OS 只读强制。W9 窗口仅因 .dsh/logs 的 mtime 观察噪声在 post_snapshot 安全 BLOCKED；旧 W9 原始件保持原样。没有任何共享文件字节或凭据进入归档。

## 私有环境与凭据边界

- 本 harness 在读计划前及每个子进程 spawn 前实际调用 process.umask(0o077)，父子继承；开窗、case 与收尾快照和 cleanup.json 记录实际值 0077。证据为 window-start.json、process.json、snapshots/pre.json/post.json 与 cleanup.json 的 parentUmask/platform.umask。
- 每个 case 用独立私有 HOME、FLOW_HOME、DSH_HOME、DSH_AGENTS_HOME、XDG、TMP、npm cache、gitconfig 与 cwd；每个 DSH_HOME 开窗时为空，由实装 launcher/CLI 自行引导，不复制共享 runtime/profile。10 例后先关闭 listener、确认登记组与 socket 无残留，再在删除 work 前创建受限恢复检查点并逐成员回读；检查点仅归档清理前 evidence-src 安全原件并存放在 runDir/restricted-precleanup（0700），不会复制进交付；work/ 树、私有 profile、会话存储与第三方/原生二进制缓存既不进入交付归档，也不被检查点装走（includesCompleteCurrentWork=false，workFileCount=0）。只有检查点自检成功才删除 work；失败保留 work/检查点现场。普通验证不依赖受限目录并在输出中明确披露不可复算的清理前事实；可选 `--verify-restricted-checkpoint` / `verifyRestrictedPreCleanupCheckpoint` 仅核对仍保留的原目录成员封闭集与哈希，但归档与验证记录同处可写目录，内部一致性不是外部可信锚，不证明重写不可发生；检查点不是 cleanup 完成也不替代最终 seal。
- 子进程只拿显式白名单 env（见每个 case 的 env-whitelist.json 和 process.json）：PATH、私有目录、ELECTRON_RUN_AS_NODE=1、DEEPSEEK_BASE_URL=该例 expectedUrl、合成 DEEPSEEK_API_KEY 占位（归档中以 <synthetic-placeholder-present> 替换）、DSH_INSTALL_DIR、DSH_NODE_EXECUTABLE 等。无继承 NODE_OPTIONS、代理、真实 API key/token、云凭据、SSH/GIT 配置；GIT_CONFIG_GLOBAL 指向空私有文件且 NOSYSTEM=1。
- request-meta.json 只保留白名单安全头名与 host/session 头值；未归档 Authorization/x-api-key；loader 观察原始 body、必要身份头与译流数据但把合成 key 排除在证据之外。
- 实际 argv 可由各 process.json 核对：/usr/bin/sandbox-exec -f <私有策略> <已固定 DSH 启动器>，活动例仅追加 --import file://<隔离仓 loader>，CLI 为 --profile headless --patch <私有 overlay> --json <固定任务>；从未传 --session-id。

## 网络与进程边界实测

- macOS sandbox-exec 策略文本在 raw.tar.gz 的 sandbox-policy.sb：默认允许、禁止 bind/inbound/outbound，再仅允许 network-outbound remote localhost:<动态唯一桩端口>。若冻结计划把离线同机策略探针的原始 stdout/stderr 与退出文件列入 offline，逐项见 manifest.offlineLogs；不假定未列出的探针存在。这只是策略行为证据，不声称形式化证明全部旁路。
- 每一例都是独立 detached 进程组，硬 45s 计时，终止走所属负 pid；收尾检查全部组不在。每例最多一个桩连接、一个 POST；window 总数 requests=10、connections=10、violations=0。
- 独立 OS watchdog（watchdogPid=54340）是父之外的 detached 子进程和独立事件循环，在 listener 前启动；started/ready 记录先落盘。listener 回调把首次 listen 的单调时钟、port、listenerPid 发给看护并等待 armed 确认，之后才允许启动首个 DSH。arm 时刻与 listener 首次就绪分开记录；预算=600000 ms，以首次 listen 单调时钟加预算得到硬截止，不从日志或整秒推算。
- 父同步阻塞或失去事件循环时，看护仍到硬截止就登记失败并终止本 window 已登记的子进程组（SIGTERM→宽限→SIGKILL）；硬截止、精确撤销路径出现或看护自身信号还终止父，并用独立 final/log 留下 observed 时刻、每项信号与组退场读回。父收到 SIGINT/SIGTERM/SIGHUP 时先封准入再 abort 本 window 看护，仅处理本 window 注册的组/连接，不按进程名清扫。正常收尾由父在关闭 listener/清理 work 后发送 finish_normal；看护写 normal final、确认登记组均退场且无信号后退出，父等待退出并读回后才封存。异常时 abort 原因保留，不能伪装 normal。
- 收尾关闭 listener 只有在真实 server.close 成功回调后才置 closed；失败/启动错误会拒绝并传播，不能吞错称已关闭。依次确认无登记 child 组残留、销毁 owned socket；在删除 work 前创建受限恢复检查点（仅含安全 evidence-src 原件，不含 work/、私有 profile、会话存储或原生二进制缓存），重新解析归档并逐成员核对原件字节/哈希、memberCount/mismatchCount/时间/摘要，成功才删除私有 work；失败不删除 work、保留 BLOCKED 现场。恢复检查点和空 work-inventory 只在 restricted-precleanup（0700），普通交付不含这些字节且不独立重算；可选 verifyRestrictedPreCleanupCheckpoint 仅核对仍保留的原目录。删除后比较快照，再只读收集 OS 进程/端口事实并等 watchdog normal final。ps 仅按本 window 已登记的数值 PID 集合查询（listenerPid 所在父进程此时仍在执行收尾读回，因此 post_cleanup 的 ps 仅允许存在该父进程自身，不得残留任何子进程组）；lsof 仅按固定 listener 端口与 owned PID 查询，确认 listener 已关闭且无监听或活动连接残留，否则 BLOCKED。原始命令/状态/输出在 os-readback JSON 并绑定哈希。
- cleanup.json 与 window.json 为实测原始 JSON；没有新监听端口或后台任务。watchdog 正常退出记录在案后父才封存。计划冻结/防改由哈希与协议保证，不宣称文件系统只读或抗同 uid 篡改。

## 始末只读快照

- snapshots/pre.json 与 snapshots/post.json 保存：4 个安装成员的字节哈希与只读解析位置、隔离仓 7 个源码/原依赖文件的哈希、计划输入文档哈希、主仓和隔离仓 HEAD/tree/branch/status/diff 命令退出码与字节摘要、三组共享边界的直接条目元数据、安装 runtime 绑定。收尾用稳定身份与非共享严格投影比较为 true（共享仅结构/身份字段，不比较 mtimeMs/bytes；非共享含 platform、repoEvidenceTarget 与原严格字段）；这只证明被采集投影相同，不证明共享 inode 内容未变、无 OS 只读强制，不声称主仓初始干净（git status/diff 退出码 0 不等于内容干净）或未采集路径全量不变。
- S=`0c5d4a474cc44729ca57caf64fadd79b6c229f35`，S tree=`9d8316afbc96f218240930dddfa0cc8dd7da25b4`；观察器、加载器、harness、测试、原 sink、package/tsconfig 作为 plan.sources 冻结校验；授权、审阅、任务书/书作为 plan.inputs；离线日志由 plan.offlineLogs 单独冻结并校验，不混入 plan.inputs。本轮封存时尚未产生本轮 D/F（旧轮次对象保留但旧证据不冒充本轮）；如获准交付，D 与随后 F 发生在封存之后，不回写这些源码。
## 敏感性和未验证

- 归档只含本机合成任务/响应与私有路径/进程元数据（不含 work/ 树、私有 profile、会话存储或第三方/原生二进制缓存）；可能存在本机绝对路径，不含真实凭据。完整请求体记录的是隔离合成会话本地桩实收值，不应当作真实用户数据。
- 系统文件隔离并非密封 VM：sandbox profile 主要限制网络；脚本与 DSH 运行于本机 uid，能读 runtime 所需安装文件。任务是隔离根与私有 profile/环境、不把本结果外推为恶意代码沙箱。
- **NOT_RUN**（范围外，非本轮必测缺口）：真实远端模型/供应商与账单、真实业务成功、真实交易；本证据只验证本地受控桩与实装原生观察链，不能用它推断这些远端效果。
- **NOT_RUN**（范围外或待独立复核）：rc.5 可加载性、正式 C2/C7 接受、并发/慢盘/断电、父目录 fsync、抗同 uid 篡改、跨平台、全量 npm check/gate、正式独立审查、采纳与合并推送；沙箱旁路与外部网络零调用的绝对性也未形式化，仅给出策略和实测读数。本地假子进程/受控父阻塞/信号探针不能代替实际签发窗口；若本轮无真实窗口读数就明确保持未验证，不把历史轮次或合成重放冒充真实证据，也不在失败后合成补证或重试。
