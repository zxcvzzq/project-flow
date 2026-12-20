# PF-C2-NATIVE-OBS-01：原生会话观测交付说明

状态：**READY_FOR_REVIEW**。本文记录本次已签发的隔离 window 的实测读数，不是正式 C2 通过，也不代表独审、lead、gate、合并或推送已完成。

## 一句话结果

隔离 builder 在固定提交 S（`0c5d4a474cc44729ca57caf64fadd79b6c229f35`）后用实装 DSH headless 原生会话真实发起 10 次串行一次性本机 loopback POST：A/B 经终态准入向既有同步 completion-evidence sink 各追加一条 173 字节记录，最终独立读回恰两行；OFF 无观察者，坏流/缺终态/断流/会话不符/模型不符均零写，观察者故障和原 sink 故障分别可见且不冒成功。

## 授权、时间与限制

- 实际平台：darwin/arm64; osRelease=27.2.0; osVersion=Darwin Kernel Version 27.2.0: Thu Oct 15 00:02:46 PDT 2026; root:xnu-13432.41.4~25/RELEASE_ARM64_T6000; Node=v24.14.1。
- 任务 ID：PF-C2-NATIVE-OBS-01；windowId：`pf-c2-native-obs-01-window-22-attempt22`；planSha256：`9fc0753ef163da73cba378d168bce2e87fd379fa6139f82481bbbc6a743a7b9f`。
- 隔离根只作本次运行：`/private/tmp/pf-c2-neon.B71eGT`；仓：`/private/tmp/pf-c2-neon.B71eGT/repo`；分支：`layout/pf-c2-native-01-rework20`。
- 签发实时窗口：首启最迟 `2026-12-20T10:36:00Z`，最迟结束 `2026-12-20T10:46:00Z`。
- 实际 first listener：`2026-12-20T10:08:23.766Z`；实际 first launch：`2026-12-20T10:08:23.789Z`；最后进程关闭：`2026-12-20T10:08:35.035Z`；listener 实际关闭：`2026-12-20T10:08:35.046Z`；清理后 window end：`2026-12-20T10:08:37.090Z`；elapsedMs=13323.151375（上限 600000）。
- 独立 OS watchdog：父 process.pid=54305，watchdog.pid=54340，listener 端口=50359。首次 listener 的单调时刻 `715511421434375` ns 单独记为 arm 依据；预算=600000 ms，硬截止 `716111421434375` ns。watchdog 在正常收尾中回报 normal，未向任何登记组或父进程发终止信号，日志末条与 watchdog-final.json 一致；见 watchdog-arm.json、watchdog-final.json、watchdog.log.jsonl。
- 撤销检查只针对精确文件 `/private/tmp/pf-c2-neon.B71eGT/lead/REVOCATION-PF-C2-NATIVE-OBS-01-WINDOW-22.md`（按 windowId 推导，非通用文件名）；开窗前与每例启动前无该文件，window-start.json 记录 revocationAbsentBeforeListener=true，独立 watchdog 在整个窗口轮询该精确路径。
- 监听及收尾读回：A 的实收请求期间只读 OS 读到 listener 归 listener 所有、A 子进程归登记集合；收尾删除 work 后，ps/lsof 只对本 window 的数值 PID/PGID 与固定 listener 端口读回 listener_owned_confirmed 与 clean；原始读回见 os-readback-listener.json、os-readback-post.json 与 cleanup.json 的绑定哈希。
- 唯一一次 window：10 个串行 headless 会话、10 POST、0 重试、0 次可选的零请求配置检查；单例 45s 上限见 process.json；全部未超时。没有第二窗口。
- 隐私与范围：只用本地合成 key 占位和合成 SSE；未访问真实模型、供应商、真凭据、生产、交易或共享 profile。共享边界只读取目录项与 lstat 元数据（包括 .credentials.yaml 文件名/元数据如存在，绝不打开或归档其内容）；所有权限、残留和敏感性边界详见 isolation.md。

## 安装、装载与隔离前快照

- 父提交 I：`da712a2938cdfdebf52d09bb8fd799274f69a571`，I 的 tree：`79ec317dc1acb270af4f98edd8b0f507a200aed9`；签发 S：`0c5d4a474cc44729ca57caf64fadd79b6c229f35`，S 的 tree：`9d8316afbc96f218240930dddfa0cc8dd7da25b4`。
启动前实际哈希并与开窗后比较：
- launcher: `/Applications/DSH NEXT.app/Contents/MacOS/DSH NEXT`; bytes=52960; sha256=`b02f503904a1056da5b7d304e315b014cbb9b64565dddbe4398b51e469940934`
- asar: `/Applications/DSH NEXT.app/Contents/Resources/app.asar`; bytes=380703189; sha256=`45a049e7b7e9339250f7d05fd30f6cfb64f5b53b40cc259acf899849aab2cc77`
- cliEntry: `/Applications/DSH NEXT.app/Contents/Resources/app.asar/node_modules/@deepseek-ai/dsh/lib/bin.js`; bytes=1182; sha256=`d35e3bd512c438ff509e4b0d0a39fc63d07076d340ea9d6a2a848c3a7c7e74ce`
- runtime: `/Applications/DSH NEXT.app/Contents/Resources/app.asar/node_modules/@deepseek-ai/dsh-llm-deepseek/lib/index.js`; bytes=136337; sha256=`01957ea15b98476d67b8c4e1f8bd1c48682ffdb6bc184e4afe42289a120a8782`

实际由加载器报告的运行模块来源是上列 runtime（见各活动例 loader-frames.json 的 hello/loaded/observation 与 telemetry）。ASAR 成员只读解析核对，不解包、不复制共享 runtime。
启动前源码、任务输入、主仓 git 状态、共享边界直接条目元数据和安装哈希保存在 snapshots/pre.json；收尾后的快照为 snapshots/post.json；归档保留完整 lstat 观察（含 mtimeMs/bytes），`compareSnapshots` 仅比较结构/身份稳定投影与非共享严格投影，见 window.json 与 cleanup.json。结构/身份变化或另有实际读到共享内容变化的证据才应停止；本比较不读共享内容，不证明 inode 原地内容未变，也无 OS 只读强制。W9 窗口仅因 .dsh/logs 的 mtime 观察噪声触发 post_snapshot BLOCKED，旧原始件保持原样。git 指纹只记录 status/diff 命令退出码与字节摘要，不把退出码 0 当作主仓初始干净。F01 元数据仅 lstat/readdir，不含文件内容；以下只列计划/实际观察的覆盖计数，稳定身份 projection 判等规则如上，完整 mtimeMs/bytes 原值见快照：
- 共享边界元数据组 `dsh-home`，根 `/Users/zhuzhaoqi/.dsh`：仅 lstat/readdir 元数据，计划覆盖 43 个直属名称，实际观察到 43 个，coverageComplete=true。
- 共享边界元数据组 `dsh-profiles`，根 `/Users/zhuzhaoqi/.dsh/profiles`：仅 lstat/readdir 元数据，计划覆盖 4 个直属名称，实际观察到 4 个，coverageComplete=true。
- 共享边界元数据组 `project-flow-home`，根 `/Users/zhuzhaoqi/.project-flow`：仅 lstat/readdir 元数据，计划覆盖 4 个直属名称，实际观察到 4 个，coverageComplete=true。

- 源码哈希：观察器、加载器、harness、测试、原同步 sink、package.json 与 tsconfig.json 均随 plan.sources 绑定并对照实际文件字节；plan.inputs 绑定签发/授权/审阅、任务包/书等输入；冻结离线日志由 plan.offlineLogs 单独绑定并逐项对照归档字节，不把原 sink 误列其中。
- `scripts/c2-native-observer.ts`: bytes=30789; sha256=`df1d9643848133e46a7d27652a15578ada3389bc5f37916aa56417d9aaabc721`
- `scripts/c2-native-loader.mjs`: bytes=25997; sha256=`3d0f2380e868fa50898085ec784ff11aa5afdfb6af7beeb27070524aa8ffd44b`
- `scripts/c2-native-harness.mjs`: bytes=324602; sha256=`21737b1db04fc80f0fc6f0f50c2caa16b0c1ec6272f01a5f36ab06a75ac6f304`
- `tests/c2-native-observer.test.ts`: bytes=417970; sha256=`7623cbac38464bb7f82ff83dcdcedcdc1159ebc765ee74f4de457850760614b2`
- `src/core/completion-evidence-sink.ts`: bytes=9542; sha256=`0bff9bd20747bea633cb0392c51e97af2fd566447ab67060d73c0d92c9c0da28`
- `package.json`: bytes=1004; sha256=`34c543089b57cd8c622c0d0fc18d7db3b01aebb237a599f08d96515efc02c426`
- `tsconfig.json`: bytes=402; sha256=`b088aa810a8c429ab3f57c011690d91ab0df463974fd279c04aad73be70fdf9d`

- 装载锚点（计划按原文只在唯一实装 runtime 上变换）：identity 锚点为 `const requestIdentity = { signal: live, ...options.sessionId..., ...options.purpose... };`；fetch 锚点为 `const response = await fetch(messagesURL, {`；translate 锚点为 `yield* translate(parseSse(response.body, activity), options.model);`。三个原文锚点各唯一命中 1 次，名称/数值见各活动例 loader-frames.json 的 loaded.anchorCounts 与 observation.telemetry；只有期望的实装 runtime URL、原字节 SHA-256 和加载结果 format 为 `module` 均匹配才注册变换。
## 十例逐项读数

每个例的完整字面值、原始请求/SSE/DSH JSONL、加载器帧、退出码、进程组/信号和 sink 前后状态见 raw.tar.gz 的 cases/ 与 cases.jsonl。E/C/R/F 为该例 gate 计数增量（evaluations/sinkCalls/sinkReturns/sinkFailures）；case-summary 的 native 仅存归一化的 finalReasonKind/finalText，完整原始 final.reason（含错误 code/message）在 cases/<case>/stdout.raw 与 stdout-lines.json；告警与状态行由 stdout.raw 原文可重算。

| # | case | POST | exit | finalReasonKind | 终态观察 | primary/pre 判定 | gate E/C/R/F | 预期/实际新增行 | 关键故障或请求 |
|---:|---|---:|---:|---|---|---|---|---|---|
| 1 | OFF | 1 | 0 | completed | 关态 | n/a | — | 0/0 | requestModel=deepseek-v4-flash; 无观察者 |
| 2 | A | 1 | 0 | completed | finish; cand=1; iterThrew=false | admitted | E1/C1/R1/F0 | 1/1 | pre=; requestModel=deepseek-v4-flash |
| 3 | B | 1 | 0 | completed | finish; cand=1; iterThrew=false | admitted | E1/C1/R1/F0 | 1/1 | pre=; requestModel=deepseek-v4-flash |
| 4 | BAD | 1 | 1 | error | no-finish; cand=0; iterThrew=true | options_finish_session_mismatch,iterator_threw,aborted_or_unknown_at_finish,finish_not_pulled,finish_count_not_one,candidate_count_not_one,sse_malformed,stream_error_present | E1/C0/R0/F0 | 0/0 | streamErrorCode=MALFORMED_RESPONSE |
| 5 | EOF | 1 | 1 | error | no-finish; cand=0; iterThrew=true | options_finish_session_mismatch,iterator_threw,aborted_or_unknown_at_finish,finish_not_pulled,finish_count_not_one,candidate_count_not_one,sse_eof_before_stop,stream_error_present | E1/C0/R0/F0 | 0/0 | streamErrorCode=STREAM_CLOSED |
| 6 | CUT | 1 | 1 | error | no-finish; cand=0; iterThrew=true | options_finish_session_mismatch,iterator_threw,aborted_or_unknown_at_finish,finish_not_pulled,finish_count_not_one,candidate_count_not_one,sse_eof_before_stop,stream_error_present | E1/C0/R0/F0 | 0/0 | streamErrorCode=TypeError |
| 7 | SID | 1 | 0 | completed | finish; cand=1; iterThrew=false | request_identity_session_mismatch | E1/C0/R0/F0 | 0/0 | pre=request_identity_session_mismatch; requestModel=deepseek-v4-flash |
| 8 | MODEL | 1 | 0 | completed | finish; cand=1; iterThrew=false | request_prefix_mismatch,model_mismatch | E1/C0/R0/F0 | 0/0 | pre=request_prefix_mismatch,model_mismatch; requestModel=deepseek-flash |
| 9 | WATCH | 1 | 0 | completed | finish; cand=0; iterThrew=false | watcher_error,candidate_count_not_one | E1/C0/R0/F0 | 0/0 | watcherError=PF_C2_WATCH_CONTROLLED |
| 10 | SINK | 1 | 0 | completed | finish; cand=1; iterThrew=false | admitted | E1/C1/R0/F1 | 0/0 | Completion evidence rejected: storage failure |

## A/B 原生请求、终态与落盘

- A、B 均由 DSH 新建独立会话（10 个 opening session 全不相同）。实收请求头逐字值与 opening session 匹配；请求体精确以观察器规定的规范前缀开头，顶层 model 为 `deepseek-v4-flash`，stream=true、tools 缺席或 0；没有 purpose 字段。完整请求体（request.raw）、白名单安全头（request-meta.json 的 rawHeadersWhitelisted，不含认证头）与摘要见 cases/02-A 与 cases/03-B。
- 两例都只在同一原译流被正常拉取到 finish 且未被取消后准入；派发原 sink 返回成功后才得到完成回执。A 添加第 1 行、B 添加第 2 行，新增字节均 173。
- 最终从 sink 文件独立读回（不是从返回值拼接）：bytes=346；lines=2；sha256=`726f385d7a105e801ef12cc5afaf5d027770cc5aa24293c63a9acbdf55a873ba`。
- 第 1 行记录：`{"requestModel":"deepseek-v4-flash","nativeSessionDigest":"92231a1a0edae5676c5df4155ed6f5027e85e72ea2d861c533b3e2333982f165","completionStatus":"validated-stream-terminal"}`（重算摘要见下）。
- 第 2 行记录：`{"requestModel":"deepseek-v4-flash","nativeSessionDigest":"2e42435f9eb6fff5e8e9b8154ddebe7c5cecd8093b0127f7a141293ed438be43","completionStatus":"validated-stream-terminal"}`。
- A/B opening session 的 recomputed `deriveNativeSessionDigest` 分别等于两行 nativeSessionDigest，且彼此不同；canonicalEvidenceLine 逐字节等于返回记录及读回行。完整 session 字面值见 stdout.raw（session/final 事件）、request-meta.json（白名单 x-deepseek-harness-session-id 头）与 loader-frames.raw（hello/observation 帧）；stub-sse.raw 为合成响应流，不含 opening session 字面值。
- OFF 与 A/B/SID/MODEL/WATCH/SINK 的 stub SSE 原始字节相等，退出码/终态文本相等；按预列规则只归一 session 身份、runDir 和每例私有 work 路径后，完整 DSH JSONL 事件序列逐项相等（不得擦除任何时间戳）。失败例不冒正常终态。

## 失败与故障（不冒成功）

- OFF：未加载观察器，无 loader 帧，正常 stream 只作为关态参照；sink 仍为空，无新增行。
- BAD：原译流抛出 MALFORMED_RESPONSE；观察器记录 finishCount=0、candidateCount=0，primary 拒绝 malformed；零写。
- EOF：译流提前结束，无 finish；STREAM_CLOSED、candidateCount=0；primary eof_before_stop；零写。
- CUT：桩在已交出的前缀后强制重置。观察器端记录的抛错名称是 streamErrorCode=`TypeError`（异常类型）；外层 DSH final 的 reason.kind=error，error.code=`TRANSPORT`、message=`DeepSeek Messages transport failed`。两者是不同层的读数，不把观察器的异常名称写成 DSH 外层错误码，也不把外层错误码写成观察器异常；观察器有已消费的部分轨迹、无 finish、无候选；零写。
- SID：观察器只对 requestIdentity 的观察者副本注入 `-sid-observer-copy`；实收 wire 头、native 头和 stub 实收值仍是原始 opening 会话，原值未被改写。准入比较发现观察者副本与原值/实收头不同，primary 拒绝 request_identity_session_mismatch；原 DSH 输出正常完整；零写。
- MODEL：实收和 primary body 均为 deepseek-flash，拒绝 model_mismatch；原 DSH 输出完整；零写。
- WATCH：观察器受控抛出 PF_C2_WATCH_CONTROLLED，发生在原译流第一个 finish 后、候选计数前；原迭代器仍正常完成，候选被抑制，gate 拒绝 watcher_error；零写。
- SINK：原观察链路满足准入，gate 的确切 counts 为 evaluations=1/sinkCalls=1/sinkReturns=0/sinkFailures=1；先移走绑定的原目录后，既有 createCompletionEvidenceSink(directory) 在写前抛出实际错误 `Completion evidence rejected: storage failure`；原目录未重建、停放目录为空、共享 sink 不变，gate 无返回回执。

## 可重复离线复核

- raw.tar.gz 只含 evidence-src 实际收集的原始材料（冻结 live-plan、plan-sha256、window-start、策略、快照、十例双方原始字节、加载器帧、原 sink 前后、独立终读、看护/OS 读回与规定 offline 日志）。恢复检查点仅保存清理前 evidence-src 安全集合及验证记录，存放在 runDir/restricted-precleanup（0700），不进入 evidence-src、evidence-final、raw.tar.gz 或交付；work/ 树、私有 profile、会话存储与第三方/原生二进制缓存既不进入交付归档也不被检查点装走。普通 --verify 不读取该受限目录，并在输出中明确报告 preCleanupCheckpointVerified=false 与 unverifiedPreCleanupFacts；manifest 内的检查点摘要仅作披露，不充当独立验证证据。需要原目录时可显式运行 `node scripts/c2-native-harness.mjs --verify-restricted-checkpoint <runDir> [evidenceDir]` 或调用 verifyRestrictedPreCleanupCheckpoint；它不是外部可信锚，联合自洽重写仍不可排除。派生 READOUT.md、cases.jsonl、isolation.md、raw.tar.gz 由 manifest.deliveryFiles 绑定；manifest.json 不入原始包、不自哈希，其字节由随后 D 提交树与 F 回执的 D OID 约束。归档物理格式为严格 USTAR 常规文件（typeflag 0、mode 0644、uid/gid 0、mtime 0、ustar/00，无 PAX/GNU/目录/链接/尾部扩展；长路径只允许严格 USTAR prefix ≤155B + slash + name ≤100B 且合并安全相对路径 ≤254B）；GZip 固定头、MTIME=0、无可选头，单一 gzip member 的 deflate 流必须恰好耗尽并校验 CRC32/ISIZE，尾随字节或第二成员即拒绝；tar 成员负载按 512B 对齐后必须紧接恰好两个全零 512B 终结块并立即 EOF，最后 payload 的补零不是终结块，额外零块/尾随数据拒绝。归档根含 live-plan.json 与 plan-sha256.txt；manifest.json 记录物理顺序、类型、模式、路径、长度、SHA-256、来源与排除。
- 独立读者从 raw.tar.gz 的字节重新解析归档、重新解析 raw request/observation/stdout/SSE/process、重新调用纯 evaluateNativeAttempt/deriveNativeSessionDigest/canonicalEvidenceLine 并比较 cases.jsonl 与最终两行；不使用 writer 保存的 verdict 或 sink closure。默认命令：`node scripts/c2-native-harness.mjs --verify <本证据目录>`，只要求当前隔离仓源码/证据副本可读，验证提交字节、归档、cases 与所有已归档绑定；plan.inputs 是外部路径的清单/字节/hash 仍会核对，但默认不打开外部原件，并明确报告 externalOriginalsCrossChecked=false 与 preCleanupCheckpointVerified=false。若不信任外部原件此刻仍未变，可显式运行 `node scripts/c2-native-harness.mjs --verify-external-originals <本证据目录>` 逐项重哈希原始绝对路径；原件缺失即失败，不会静默降为默认。成功退出 0；缺件、异字节、错配或额外成员退出非 0。
- --verify 的仓外临时副本反例（缺件、异字节、manifest 错配、归档额外成员、共享 sink 断链、共享元数据缺失/漂移、撤销路径错配、看护/读回篡改、尾随字节/额外终结块、原始身份头与摘要/策略端口/进程时刻/源输入集合/artifactRanges 漂移）必须在副本上执行并拒绝，且不得改本证据原件。历史轮次反例只作历史记录，不冒充本轮读数；本轮未运行的反例明确留为未验证。

- 离线验证均发生在真实窗口前：先自然红再实现使定向测试转绿。标准离线核验命令集：`node --test tests/c2-native-observer.test.ts`、`(umask 077 && node --test tests/c2-native-observer.test.ts)`、`node --check scripts/c2-native-observer.ts`、`node --check scripts/c2-native-loader.mjs`、`node --check scripts/c2-native-harness.mjs`、`node --check tests/c2-native-observer.test.ts`、`npm run typecheck`、`node scripts/c2-native-harness.mjs --verify <证据目录>`。冻结计划列入的原始日志与（如有）.log.exit 归档在 raw.tar.gz 的 offline/ 中（逐项退出码、摘要与字节哈希见下表及 manifest.offlineLogs）；未随计划归档的仓外终检记录不伪称在包内：

| 归档路径 | 退出码 | 关键输出摘要 | bytes | sha256 |
|---|---:|---|---:|---|
| `offline/W22/identity.log` | — | ?? scripts/c2-native-observer.ts ; ?? tests/c2-native-observer.test.ts ; /Applications/My_everything/dsh/project-flow/node_modules | 970 | `1012785aaa1da2ef7630d52a7595c59f0f1174b65f05b82e3875775dff8ddf83` |
| `offline/W22/node-check-harness.exit` | 0 | 退出码记录文件 | 2 | `9a271f2a916b0b6ee6cecb2426f0b3206ef074578be55d9bc94f6f3fe3ab86aa` |
| `offline/W22/node-check-harness.log` | — | 原始离线日志 | 0 | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `offline/W22/node-check-loader.exit` | 0 | 退出码记录文件 | 2 | `9a271f2a916b0b6ee6cecb2426f0b3206ef074578be55d9bc94f6f3fe3ab86aa` |
| `offline/W22/node-check-loader.log` | — | 原始离线日志 | 0 | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `offline/W22/node-check-observer.exit` | 0 | 退出码记录文件 | 2 | `9a271f2a916b0b6ee6cecb2426f0b3206ef074578be55d9bc94f6f3fe3ab86aa` |
| `offline/W22/node-check-observer.log` | — | 原始离线日志 | 0 | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `offline/W22/node-check-tests.exit` | 0 | 退出码记录文件 | 2 | `9a271f2a916b0b6ee6cecb2426f0b3206ef074578be55d9bc94f6f3fe3ab86aa` |
| `offline/W22/node-check-tests.log` | — | 原始离线日志 | 0 | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `offline/W22/targeted-default.exit` | 0 | 退出码记录文件 | 2 | `9a271f2a916b0b6ee6cecb2426f0b3206ef074578be55d9bc94f6f3fe3ab86aa` |
| `offline/W22/targeted-default.log` | — | ℹ skipped 0 ; ℹ todo 0 ; ℹ duration_ms 18592.842834 | 11596 | `9ef782a19307aaec93852f5cdd4c506ea34679aebbaa95dcfca66328bf70aa8f` |
| `offline/W22/targeted-umask077.exit` | 0 | 退出码记录文件 | 2 | `9a271f2a916b0b6ee6cecb2426f0b3206ef074578be55d9bc94f6f3fe3ab86aa` |
| `offline/W22/targeted-umask077.log` | — | ℹ skipped 0 ; ℹ todo 0 ; ℹ duration_ms 18515.366417 | 11586 | `7873506f72d41e939aaef3c01e755c1da04eb06a43d59b69bbff242680534886` |
| `offline/W22/typecheck.exit` | 0 | 退出码记录文件 | 2 | `9a271f2a916b0b6ee6cecb2426f0b3206ef074578be55d9bc94f6f3fe3ab86aa` |
| `offline/W22/typecheck.log` | — | > project-flow@0.1.0 typecheck ; > tsc --noEmit | 48 | `a49c5e2592f30dbe130a4a477f1c1ebc4be43978f9c02d548bf255b715a5c024` |

定向测试覆盖以本包 offline/ 清单中实际冻结的日志与其 .exit（若有）为准，此处不预填或推定数字：包括观察器/加载器/sink 的纯行为、终态准入、共享 sink 链接续与断链、归档成员允许集与物理格式、隔离元数据与撤销、独立看护/OS 读回、以及独立 verifier 反例。类型检查、node --check、umask 与真实运行读数只能由本轮仓外原始记录或实际 process.json/cleanup.json 证明；全量 npm run check/gate、合并、推送、发布不在授权范围。

## 判据 C1–C5 的结论与证据定位

- C1：本窗口 A/B 的实收请求、原译终态、回调成功和两次 173 字节持久追加由本 READOUT 的 A/B 节、cases.jsonl 序号 2/3 与 raw.tar.gz 的 cases/02-A、cases/03-B、completion-evidence.jsonl 交叉证明；OFF 对照见序号 1。未观察真实供应商。
- C2：十例逐项见本 READOUT 表、cases.jsonl 与 raw.tar.gz 的 cases/；零增量、故障和去标识后的完整事件差异均可重算。隔离与停止边界见 isolation.md、window.json、cleanup.json、snapshots/。
- C3：本文件是隔离窗口封存时产出的说明。本轮（windowId=`pf-c2-native-obs-01-window-22-attempt22`）封存时尚未产生本轮 D/F 提交或回执；旧轮次对象保留，但其证据不得冒充本轮。若本轮随后获准交付，D（白名单九 A 路径）与 F（十节回执，verified_against 为 D 的完整 OID）发生在封存之后并记于仓外交付/终检；本文件不记录自身或后续提交 OID，也不预判通过。
- C4：先自然红再绿的原始日志若列入冻结计划则归档在 raw.tar.gz 的 offline/ 并列入上表，各日志测试计数见自身汇总；是否含 .log.exit 及对应退出码以 manifest.offlineLogs 和实际归档字节为准，未列入的终端读数只在仓外原始记录。独立复核只依赖归档字节、提交源码与 cases.jsonl，不重用 writer 的结论或闭包。
- C5：授权/窗口、平台、前后指纹、私有环境、安装哈希、实际加载和清理读数由 snapshots/pre.json、post.json、window.json、cleanup.json、isolation.md 与本 READOUT 安装节给出；阻塞即安全停报且不补证。正式采纳、独审、gate、合并和推送未在本报告声称。

## 未验证与停止/残留

- **NOT_RUN**（范围外）：真实远端模型/供应商响应、计费、业务成功、真实交易、长期持久性上界、会话所有权、正式 C2 接受或生产可用。本证据只证明本地实装 DSH 的 headless 原生会话真实 POST 到本机桩的字面值与观察器终态。
- 桩 SSE 是合成的受控本地译流样本，用于证据路径；不冒称真实模型输出，不将失败补成正例。
- 运行时文件系统沙箱为操作系统既有权限；策略文本与本次实收请求、verifier 精确端口约束见 sandbox-policy.sb 与 cases/。若冻结计划列有策略探针的离线原始日志，其位置由 manifest.offlineLogs 列出；不假定未列出的探针存在于包内，也不声称排除本 harness 未观察到的一切绕过。外部/共享状态残留见 isolation.md 与 cleanup.json。
- **NOT_RUN**（不在本轮封存范围）：全量 `npm run check`、正式 gate、正式独立审查、采纳、合并与推送，留待 lead/人工裁决。
