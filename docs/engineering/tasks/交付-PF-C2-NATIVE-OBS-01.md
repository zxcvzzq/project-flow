---
title: "交付记录 · PF-C2-NATIVE-OBS-01 C2 原生会话观测与持久留证—隔离 loopback 第一片"
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: c2-native-obs-builder-neon
last_verified: 2026-12-20
verified_against: c7cc0a610228209dcd1f5ecc166198c5a0cea021
---

# PF-C2-NATIVE-OBS-01 交付回执（待复核）

## 一句话结果

隔离 builder 在固定签发基线 S（`0c5d4a474cc44729ca57caf64fadd79b6c229f35`）后于隔离分支 `layout/pf-c2-native-01-rework20` 完成 W21-R3 离线加固与 W22 唯一一次冻结隔离 loopback 窗口实测（`exit 0`，10 个串行实装 DSH headless 一次性原生会话、10 次本机 POST、0 重试、0 HTTP 违规），将 A、B 两次合格终态观察经进程外单写者交由既有同步 `createCompletionEvidenceSink(directory)` 持久追加，最终独立读回恰 2 行规范三字段共 346 字节（各自 173 字节、摘要不同），OFF 与 7 个故障/拒绝例均零写且故障可见不冒成功；本地交付提交 D（`c7cc0a610228209dcd1f5ecc166198c5a0cea021`，恰新增白名单前 9 件）已形成。本交付仅证明本机实装 DSH 发往本机受控桩的请求字面值与原译流终态观察，不证明外部供应商服务、实际远端模型版本、业务应用成功、计费或正式 C2 通过，当前状态为 `READY_FOR_REVIEW`，待独立复核与 lead 裁决。

## 变更文件

- `scripts/c2-native-observer.ts`
- `scripts/c2-native-loader.mjs`
- `scripts/c2-native-harness.mjs`
- `tests/c2-native-observer.test.ts`
- `docs/engineering/evidence/PF-C2-NATIVE-OBS-01/READOUT.md`
- `docs/engineering/evidence/PF-C2-NATIVE-OBS-01/cases.jsonl`
- `docs/engineering/evidence/PF-C2-NATIVE-OBS-01/isolation.md`
- `docs/engineering/evidence/PF-C2-NATIVE-OBS-01/manifest.json`
- `docs/engineering/evidence/PF-C2-NATIVE-OBS-01/raw.tar.gz`

## 逐条判据结论

- **C1（通过，builder 实测，待独立复核）**：证据位于 `docs/engineering/evidence/PF-C2-NATIVE-OBS-01/READOUT.md`（A/B 原生请求、终态与落盘节）、`docs/engineering/evidence/PF-C2-NATIVE-OBS-01/cases.jsonl`（第 1–3 行 `OFF`/`A`/`B`）及 `docs/engineering/evidence/PF-C2-NATIVE-OBS-01/raw.tar.gz`（`cases/01-OFF`、`cases/02-A`、`cases/03-B`、`completion-evidence.jsonl`）。W22 窗口中 A、B 各由实装 DSH `0.3.0-rc.3` 新建独立原生会话并真实 POST 到动态本机 loopback 桩（127.0.0.1 端口 `50359`），请求体精确前缀与唯一顶层 `model` 均为 `deepseek-v4-flash`（`stream=true`），原生 `session.sessionId`、`options.sessionId`、`requestIdentity.sessionId` 及桩实收唯一 `x-deepseek-harness-session-id` 逐字一致，仅在同次未取消原译流实际拉取到 `finish` 后准入。既有同步 sink 返回成功两次，退出后独立读回 `346` 字节、恰 2 行（A 摘要 `92231a1a0edae5676c5df4155ed6f5027e85e72ea2d861c533b3e2333982f165`，B 摘要 `2e42435f9eb6fff5e8e9b8154ddebe7c5cecd8093b0127f7a141293ed438be43`，文件 SHA-256 `726f385d7a105e801ef12cc5afaf5d027770cc5aa24293c63a9acbdf55a873ba`），与 `OFF` 对照一致。局限：桩 SSE 为本地合成固定文本，不证明外部供应商、真实返回模型版本、业务成功、计费、签名防篡改或断电持久。
- **C2（通过，builder 实测，待独立复核）**：证据位于 `docs/engineering/evidence/PF-C2-NATIVE-OBS-01/cases.jsonl`（10 行全序覆盖 `OFF`/`A`/`B`/`BAD`/`EOF`/`CUT`/`SID`/`MODEL`/`WATCH`/`SINK`）、`docs/engineering/evidence/PF-C2-NATIVE-OBS-01/READOUT.md`（十例逐项读数与失败/故障节）及 `docs/engineering/evidence/PF-C2-NATIVE-OBS-01/raw.tar.gz`（`cases/`、`sandbox-policy.sb`、`window.json`）。`OFF` 未装载观察插桩；`BAD`（`MALFORMED_RESPONSE`）、`EOF`（`STREAM_CLOSED`）、`CUT`（观察层 `TypeError` / DSH 外层 `TRANSPORT`）、`SID`（观察副本注入 `-sid-observer-copy` 被同匹配函数拒绝 `request_identity_session_mismatch`）、`MODEL`（`deepseek-flash` 拒绝 `request_prefix_mismatch,model_mismatch`）、`WATCH`（受控抛错 `PF_C2_WATCH_CONTROLLED` 且 `sinkCalls=0`）、`SINK`（真实调用原 sink 并在移走绑定目录后抛出 `Completion evidence rejected: storage failure`，`sinkCalls=1`/`sinkReturns=0`/`sinkFailures=1`）全部零新增成功行且共享 sink 字节不变；全窗耗时 `13323.151375` ms（预算 `600000` ms）、10 个一次性会话、10 请求、10 连接、0 重试、0 HTTP 违规。局限：`SID` 仅证明观察端拒绝错配，不代表实装自然串话；`sandbox-policy.sb` 与进程守卫不是形式化零旁路证明。
- **C3（部分完成至提交 D 与撰写本回执，F 及 F 后终检待落盘后核验）**：证据位于 `docs/engineering/evidence/PF-C2-NATIVE-OBS-01/manifest.json`、仓外 `builder-logs/W22-EVIDENCE-DF-ACCOUNT.txt` 与 `builder-logs/W22-D-OID.txt`。在隔离分支 `layout/pf-c2-native-01-rework20`（由 W22 签发与冻结计划绑定；原任务书第 1/7 节中的 setup 分支文字为历史建仓背景）上以固定 `S`（`0c5d4a474cc44729ca57caf64fadd79b6c229f35`）为唯一父提交形成单父提交 `D`（`c7cc0a610228209dcd1f5ecc166198c5a0cea021`，tree `e4ea28046583d7471b66d534c6edd6edb75e4fee`），`S..D` 恰为白名单前 9 件全 `A`，9 件 committed blob 字节及 SHA-256 与磁盘、W22 冻结候选、W22 `evidence-final` 原件及 `manifest.json`（169 个物理 USTAR 成员双向校验）完全一致；未改动任务包、任务书、`src/core/completion-evidence-sink.ts` 或任何既有仓内文件。本回执以 `verified_against: c7cc0a610228209dcd1f5ecc166198c5a0cea021` 绑定 D，提交 F 及 F 后仓外终检待执行并交由独立复核与 lead 核验。
- **C4（通过，builder 离线先红后绿自测与自包含核验能力就绪，F 后仓外 `--verify` 及独立重算待执行）**：证据位于 `docs/engineering/evidence/PF-C2-NATIVE-OBS-01/READOUT.md`（可重复离线复核节）、`docs/engineering/evidence/PF-C2-NATIVE-OBS-01/raw.tar.gz`（`offline/W22/` 共 15 个冻结日志与退出码文件）及仓外 `builder-logs/w20-*`、`w20-r1-*`、`w20-r2-*`、`w21-r3-*`。各轮返修均保留自然行为红（`exit 1`）到修复后绿（`exit 0`）的完整对照；最终冻结候选在默认 umask 与 `umask 0077` 下 `node --test tests/c2-native-observer.test.ts` 均 87/87 全绿（`exit 0`），`npm run typecheck` 与四候选 `node --check` 均 `exit 0`；离线测试不启动 DSH、不监听端口、不发请求。独立读者可由 `raw.tar.gz` 字节独立重算两行并检出篡改；对仓内交付目录的最终只读 `--verify` 及独立 auditor 重算在 F 后和独审阶段完成。
- **C5（通过，builder 实测与披露完成，正式采纳待独审与 lead 裁决）**：证据位于 `docs/engineering/evidence/PF-C2-NATIVE-OBS-01/isolation.md`、`docs/engineering/evidence/PF-C2-NATIVE-OBS-01/READOUT.md`（安装、装载与隔离前快照节）及 `docs/engineering/evidence/PF-C2-NATIVE-OBS-01/raw.tar.gz`（`snapshots/pre.json`、`snapshots/post.json`、`cleanup.json`、`watchdog-*`、`os-readback-*`、`window-start.json`）。记录了签发窗口、精确撤销文件路径（开窗前与全程不存在）、实装 DSH 4 个文件 SHA-256、三组共享边界直属 `lstat`/`readdir` 稳定身份投影（`dsh-home` 43 项、`dsh-profiles` 4 项、`project-flow-home` 4 项，`snapshotsEqual=true`）、`parentUmask=0077`、独立 OS watchdog（`pid=54340`，`watchdogOutcome="normal"`）、清理前受限检查点验证后删除 `work/`（`temporaryWorkDirectoryRemoved=true`）、全部 10 个子进程组确认退场（`groupGone=true`）及 listener 关闭读回。前序 W21 遇 `PF_C2_RUNTIME_URL_MISMATCH` 时严格立即停报 `BLOCKED`、未重试未补证、保全全部诊断现场。局限：快照投影不证明共享 inode 原地内容未变；`restricted-precleanup` 留存在仓外运行根 `0700` 目录，普通 `--verify` 不读该目录。

## 验证证据

### 提交链与 D 九件原始字节指纹

- 历史基准 `I`：`da712a2938cdfdebf52d09bb8fd799274f69a571`（`I^{tree}`=`79ec317dc1acb270af4f98edd8b0f507a200aed9`）
- 签发基线 `S`：`0c5d4a474cc44729ca57caf64fadd79b6c229f35`（`S^{tree}`=`9d8316afbc96f218240930dddfa0cc8dd7da25b4`，唯一父 `I`）
- 实际交付提交 `D`：`c7cc0a610228209dcd1f5ecc166198c5a0cea021`（`D^{tree}`=`e4ea28046583d7471b66d534c6edd6edb75e4fee`，唯一父 `S`，隔离仓 `/private/tmp/pf-c2-neon.B71eGT/repo`，分支 `layout/pf-c2-native-01-rework20`，`S..D` 恰 9 个 `A`、全部 `mode=100644`）
- 未改动关键基准文件校验：`src/core/completion-evidence-sink.ts`（`9542` B，sha256 `0bff9bd20747bea633cb0392c51e97af2fd566447ab67060d73c0d92c9c0da28`）、`package.json`（`1004` B，sha256 `34c543089b57cd8c622c0d0fc18d7db3b01aebb237a599f08d96515efc02c426`）、`tsconfig.json`（`402` B，sha256 `b088aa810a8c429ab3f57c011690d91ab0df463974fd279c04aad73be70fdf9d`）、任务包与任务书均与 S 逐字节一致。

| 仓内相对路径（D 九件） | 字节数 | 原始 SHA-256 | D Committed Blob OID |
| --- | ---: | --- | --- |
| `scripts/c2-native-observer.ts` | 30789 | `df1d9643848133e46a7d27652a15578ada3389bc5f37916aa56417d9aaabc721` | `6baa3f9a8db13bdff0fdda21c571133c6e1d064f` |
| `scripts/c2-native-loader.mjs` | 25997 | `3d0f2380e868fa50898085ec784ff11aa5afdfb6af7beeb27070524aa8ffd44b` | `ffe8395d717475b746dd152f4f12bdbc03ecb845` |
| `scripts/c2-native-harness.mjs` | 324602 | `21737b1db04fc80f0fc6f0f50c2caa16b0c1ec6272f01a5f36ab06a75ac6f304` | `418dbde9dbeafcc00ece9433a2c475580402a772` |
| `tests/c2-native-observer.test.ts` | 417970 | `7623cbac38464bb7f82ff83dcdcedcdc1159ebc765ee74f4de457850760614b2` | `3009cd7c7b041b5d082745b0b2ffd66244eeaa93` |
| `docs/engineering/evidence/PF-C2-NATIVE-OBS-01/READOUT.md` | 24408 | `609dfb4228ba828a8109bc0c4749b29d42e24687074f314a634b7c90ee5e2489` | `d510d8c03db0e7d9bc0662af38bd7297dc1ea345` |
| `docs/engineering/evidence/PF-C2-NATIVE-OBS-01/cases.jsonl` | 108236 | `d6fccd6b4e1e72766c9791e6fcff6d24cfc37b671f0280939704b2b812b31110` | `5175f0c38fec329475590bd7be8f0650defa8577` |
| `docs/engineering/evidence/PF-C2-NATIVE-OBS-01/isolation.md` | 11133 | `dd558cac69af55ad86b516159a60f8481a2f64942614a21904e9655937ea69fc` | `44a864ba9e1736aa30838a252eede000645d8a4d` |
| `docs/engineering/evidence/PF-C2-NATIVE-OBS-01/manifest.json` | 71072 | `4b13f81ca0618c4af16baf83aaef91bfe48ad7125ebc1c16d443b13bec372051` | `6ae4362c8fe074545d9d475f40d357c2bff92589` |
| `docs/engineering/evidence/PF-C2-NATIVE-OBS-01/raw.tar.gz` | 78151 | `6450f851c3483b2b398e2281583a371877dd6a7af9061fc8a93ce3e372005ec3` | `9e3c6e13fc1fc90f8403ed920bdcd80c24a03625` |

### 先红后绿、失败尝试与离线验证（Node v24.14.1，私有纯净环境）

- **先红（W20 / W20-R1 / W20-R2 离线基线行为红）**：
  - W20 在只读 W18 与 W19 起点上运行新增 F01–F06/F08/F09 回归均取得真实目标断言红：`exit 1`（仓外日志 `builder-logs/w20-red-w18-baseline.log`、`builder-logs/w20-red-w19-start.log`）。
  - W20-R1 在只读 W20 候选上复现独立 reviewer 指出的删除前 allowlist 与 watchdog probe 抛错隔离缺口：`exit 1`（`builder-logs/w20-r1-red-w20-baseline.log`）；修复后转绿 `exit 0`（`builder-logs/w20-r1-test-default.log`、`w20-r1-test-umask077.log`）。
  - W20-R2 在只读 W20-R1 候选上复现清理前专用 allowlist 与 wrapper 独立绑定冻结 `plan`/`planSha256` 缺口：`exit 1`（`builder-logs/w20-r2-red-w20r1-baseline.log`）；加固后转绿 `exit 0`（`builder-logs/w20-r2-test-default.log`、`w20-r2-test-umask077.log`）。
- **失败尝试（W21 唯一真窗 BLOCKED，未重试、原件只读保全）**：
  - 命令：`HOME=/Users/zhuzhaoqi TMPDIR=/private/tmp/pf-c2-neon.B71eGT/tmp node scripts/c2-native-harness.mjs --live --plan /private/tmp/pf-c2-neon.B71eGT/builder-logs/window21-final-prep/live-plan-window21-attempt21.json`（冻结计划 `14380` B，sha256 `7cf2b363e92655c5297462ec10089b8e408cd97f0848f423513711d6e37e1dad`，`umask 077`）。
  - 结果：`exit 1`，`status="BLOCKED"`，`stage="execute_A"`，`code="stub_request_missing_or_invalid"`（`builder-logs/window21-live-run-01.{log,stderr,exit}`、`builder-logs/W21-LIVE-RESULT.md`）。`01-OFF` 正常完成；`02-A` 期间实装 DSH 先加载同安装根官方同族包 `@deepseek-ai/dsh-llm-deepseek-api-key/lib/index.js`，被 W21-R2 loader 的宽泛 `dsh-llm-deepseek` 子串规则误拒并抛 `PF_C2_RUNTIME_URL_MISMATCH`，导致 DSH 报 `NO_ADAPTER` 退出、未发请求；`B`–`SINK` 未启动、共享 sink 0 字节、全部诊断保留在 `/private/tmp/pf-c2-neon.B71eGT/run-window21-pf-c2-native-obs-01-attempt21`。
- **先红后绿（W21-R3 离线收窄 loader 守卫与最终受测候选全套离线命令）**：
  - 先红（只读 W21-R2 `loader.mjs` 跑新增官方 sibling 正例）：`exit 1`，精确复现 `PF_C2_RUNTIME_URL_MISMATCH`（`builder-logs/w21-r3-red-w21r2-baseline.log`）。
  - 后绿（最终冻结四候选，与提交 D 逐字节相同）：
    - `(umask 0022 && node --test tests/c2-native-observer.test.ts)` → `exit 0`，`tests 87, pass 87, fail 0, cancelled 0, skipped 0, todo 0`（`builder-logs/w21-r3-test-default.log`；W22 冻结归档 `offline/W22/targeted-default.log` 与 `.exit`）。
    - `(umask 0077 && node --test tests/c2-native-observer.test.ts)` → `exit 0`，`tests 87, pass 87, fail 0, cancelled 0, skipped 0, todo 0`（`builder-logs/w21-r3-test-umask077.log`；`offline/W22/targeted-umask077.log` 与 `.exit`）。
    - `npm run typecheck`（`tsc --noEmit`）→ `exit 0`，0 诊断错误（`builder-logs/w21-r3-typecheck.log`；`offline/W22/typecheck.log` 与 `.exit`）。
    - `node --check scripts/c2-native-observer.ts scripts/c2-native-loader.mjs scripts/c2-native-harness.mjs tests/c2-native-observer.test.ts` → `exit 0`（`builder-logs/w21-r3-syntax-check.log`；`offline/W22/node-check-*.exit` 均为 `0`）。
    - `git diff --check` → `exit 0`（`builder-logs/w21-r3-git-check.log`）。

### W22 唯一一次冻结隔离窗口实测

- 冻结计划：`/private/tmp/pf-c2-neon.B71eGT/lead/window22-final-prep/live-plan-window22-attempt22.json`（`14508` B，sha256 `9fc0753ef163da73cba378d168bce2e87fd379fa6139f82481bbbc6a743a7b9f`，`windowId="pf-c2-native-obs-01-window-22-attempt22"`）。
- 唯一执行命令（`cwd=/private/tmp/pf-c2-neon.B71eGT/repo`，`umask 077`，未设 `PF_C2_LOADER_CONFIG` 与 `NODE_OPTIONS`，Node `v24.14.1`）：
  `HOME=/Users/zhuzhaoqi TMPDIR=/private/tmp/pf-c2-neon.B71eGT/tmp node scripts/c2-native-harness.mjs --live --plan /private/tmp/pf-c2-neon.B71eGT/lead/window22-final-prep/live-plan-window22-attempt22.json`
- 退出码与输出：`exit 0`，`stderr` `0` B，`stdout` `2649` B JSON（`builder-logs/window22-live-run-01.{log,stderr,exit}`、`builder-logs/W22-LIVE-RESULT.md`）：
  - `ok: true`、`status: "READY_FOR_REVIEW"`、`elapsedMs: 13323.151375`（`firstListenerAt=2026-12-20T10:08:23.766Z` 至 `windowEnd=2026-12-20T10:08:37.090Z`，位于签发期限内）。
  - 10 例串行完成（`OFF`/`A`/`B`/`BAD`/`EOF`/`CUT`/`SID`/`MODEL`/`WATCH`/`SINK`），`totalRequests=10`、`totalConnections=10`、`nativeSessions=10`、`retries=0`、`optionalConfigChecks=0`、`httpViolations=[]`。
  - 最终共享 sink 独立读回：`346` B、`2` 行（各 `173` B）、sha256 `726f385d7a105e801ef12cc5afaf5d027770cc5aa24293c63a9acbdf55a873ba`；A 摘要 `92231a1a0edae5676c5df4155ed6f5027e85e72ea2d861c533b3e2333982f165`，B 摘要 `2e42435f9eb6fff5e8e9b8154ddebe7c5cecd8093b0127f7a141293ed438be43`。
  - 收尾与看护：`listenerClosed=true`、`temporaryWorkDirectoryRemoved=true`、全部 10 个子进程组 `groupGone=true`、`watchdogOutcome="normal"`（`watchdogPid=54340`）、`snapshotsEqual=true`。
  - 仓外受限清理前检查点（`runDir/restricted-precleanup`，`0700`，未入 `raw.tar.gz` 与交付）：`memberCount=145`、`archiveBytes=61159`、sha256 `19c6260c8e7e81c19b2813ab209cc211a3c361b4ae9f1bb8d86d066039d64e6a`；最终 `raw.tar.gz` 含 `169` 个严格 USTAR 常规文件成员（`tarBytes=572928`、压缩 `78151` B）。
- 交付前原件核对：五份 `evidence-final` 文件原字节复制到 `docs/engineering/evidence/PF-C2-NATIVE-OBS-01/` 后逐件 `cmp` 与 SHA-256 核对匹配（`builder-logs/W22-EVIDENCE-DF-ACCOUNT.txt`）；D 暂存区 `git diff --cached --name-status --no-renames` 恰 9 个 `A`、`git diff --cached --check` 退出 `0`（`builder-logs/W22-D-OID.txt`）。
- 说明：F 提交 OID、F 提交后的任务书第 7 节只读终检（含对仓内交付目录运行标准 `node scripts/c2-native-harness.mjs --verify docs/engineering/evidence/PF-C2-NATIVE-OBS-01` 及 `check-return`）均不在本回执中预填，将在 F 提交后实跑并完整保存于仓外 `builder-logs/w22-final-checks/` 与 `builder-logs/W22-DELIVERY-RESULT.md`。

## 未验证

- **必测缺口**：
  - F 提交后的任务书第 7 节仓外终检（父链/树核验、`S..F` 差异计数、包书只读核验、`git diff --check`、对交付目录运行只读 `--verify`、`check-return --base=S --json`、工作树与忽略状态检查）：`NOT_RUN`（撰写本回执时 F 尚未形成；将在 F 提交后立即执行并存仓外日志）。
  - 在 W22 最终交付证据目录的独立临时副本上逐项重复 builder 侧 `--verify` 篡改反例（离线定向套件已覆盖核心 verifier 反例；对最终提交对象的独立副本篡改核验与独立读取重算留待独立 auditor 执行）：`NOT_RUN`。
- **范围外（均为 `NOT_RUN`）**：
  - 真实远端模型、真实外部供应商响应、实际返回模型版本、计费、业务应用成功、真实交易与正式 C2/C7 接受。
  - rc.5 静态 bundle 可加载性；未重打包或运行 rc.5 bundle。
  - 并发/多实例写入、慢盘延迟上界、掉电/崩溃恢复、父目录 `fsync`、抗同 uid 篡改、跨平台（仅实测 Darwin arm64 macOS 27.2.0、Node `v24.14.1`）。
  - 清理前受限检查点（`runDir/restricted-precleanup`）不随交付物分发，普通 `--verify` 无法独立复算清理前现场；共享目录仅采集直属 `lstat`/`readdir` 稳定身份投影，不证明 inode 原地内容未变；`sandbox-policy.sb` 策略与实测读数不构成形式化零旁路证明。
  - 全量 `npm run check`、正式 gate、独立 auditor 复核、lead 正式采纳、合并（merge）与推送（push）。

## 自决记录

- **决定**：W21-R3 在 `scripts/c2-native-loader.mjs` 中新增 `deriveAllowedOfficialSiblingUrl`、`classifyRuntimeLoadUrl` 与 `resolve` 规范 `file:` URL 守卫，仅放行与当前激活 `runtimeUrl` 同安装根的规范官方同族入口 `@deepseek-ai/dsh-llm-deepseek-api-key/lib/index.js`，对 query/fragment/百分比编码/大小写变体/路径穿越/异根及任意其它含 `dsh-llm-deepseek` URL 一律拒绝。
  - **理由**：W21 真实 DSH 启动链证明 `headless` 会先加载该官方同族包再导入核心 `dsh-llm-deepseek/lib/index.js`；必须修复误拒同时防止宽泛放行削弱单次加载与 0 原始 fetch 不变量。
  - **影响**：W22 实装 DSH 10 例全部正常运行并通过核验；该放行仅限精确同根规范入口，仍不豁免 `managedGlobalFetch` 守卫，也不放宽核心 runtime 单次摘要与三锚点校验。
- **决定**：清理前检查点仅存放在仓外 `runDir/restricted-precleanup`（`0700`），不进入 `evidence-src`、`raw.tar.gz` 或交付清单；`createPreCleanupCheckpoint` 与 `checkpointAndRemoveWorkAfterVerification` 在写入 `verified` 和删除 `work/` 前均独立对照调用方冻结 `plan`/`planSha256` 执行清理前专用封闭 allowlist 校验，任何不匹配均保留 `work/` 且不写 `verified`。
  - **理由**：收口 W18 F01 及 W20-R1/R2 独立审查发现，保证“先验证检查点再清理、失败保留现场”且不将 `work/` 或私有运行时缓存带入交付归档。
  - **影响**：交付归档保持精简安全；普通 `--verify` 明确披露 `preCleanupCheckpointVerified=false`，外部复算边界透明可审。
- **决定**：独立 OS watchdog 在 `signalEligibleOwnedGroups` 中按组隔离 `probe` 异常，并要求子进程组注册/撤销逐组 ACK 确认，日志写失败不阻断 TERM→KILL 与父终止流程。
  - **理由**：收口 W18 F06 与 W20-R1 审核发现，避免单个组探针抛错或日志故障跳过其余组与父进程强制清理，同时防止向未登记、已撤销或历史复用 PGID 误发信号。
  - **影响**：单组探针异常按 fail-closed 隔离后继续清理其余登记组与终止流程；离线故障注入回归稳定覆盖。
- **决定**：W21 真窗遇 `PF_C2_RUNTIME_URL_MISMATCH` 后立即停报 `BLOCKED`、不重试、不改写 W21 目录与计划，仅在离线收窄修复并通过独立复核与全新 W22 签发后执行一次新窗口。
  - **理由**：遵守任务书单次窗口与失败保全现场红线，不以重试或合成补证掩盖实装兼容问题。
  - **影响**：W21 失败诊断与 W22 成功实测完全分离、均可独立审计，无交叉污染。

## 需要人工复核

- **安装与观察可信度**：复核实装 DSH `0.3.0-rc.3` 四个绑定文件哈希、W21-R3 收窄后的官方同族入口放行边界、三个内存加载锚点唯一命中计数，以及 W22 签发中已披露的三项非阻断 P2 残余（裸包名正例覆盖由独立 reviewer 补证、测试 `spawnSync` 依赖干净调用环境、子串 allowlist 不等价于任意副本/硬链接来源密码学认证）。
- **同步阻塞边界**：父进程在线串行调用既有同步 `createCompletionEvidenceSink(directory)`（含 `writeSync`/`fsyncSync`/`closeSync`），在慢盘或 I/O 停顿时可能阻塞父事件循环；当前依赖独立 OS watchdog（单调时钟硬截止与精确撤销文件轮询）兜底停机，需复核该阻塞边界是否满足后续演进要求。
- **访问保留与检查点边界**：复核 `runDir/restricted-precleanup`（`0700`）留存仓外且不入交付、普通 `--verify` 明确报告 `preCleanupCheckpointVerified=false` 与 `externalOriginalsCrossChecked=false` 的披露边界，以及同 uid 下受限检查点与校验文件同处可写目录不构成外部可信锚的事实；同时复核三组共享边界仅比较 `lstat`/`readdir` 稳定身份投影（不读文件内容、不证明 inode 原地未改）的可接受性。
- **证据盲区与非目标边界**：复核本证据基于本地合成 SSE、固定测试文本与合成 API key 占位，仅证明本机实装 DSH 发往本机桩的请求字面值与原译流终态观察，不可外推外部供应商、真实模型版本、应用成功、计费、断电持久或正式 C2 通过。
- **终检、独立审计与程序裁决**：本回执与 builder 自测均不构成独立审查或正式验收；F 提交后的仓外第 7 节终检、独立 auditor 对固定对象 `S`/`D`/`F` 与 `raw.tar.gz` 原始字节的只读重算、后续全量 `npm run check`/正式 gate、是否采纳及任何合并/推送均须由 lead 与人工裁决。

## 需要决定

无

## 经验系统交付检查

- **三源检索状态**（沿用任务包 `experience.note` 与任务书第 7 节固定结果；检索条件 `role=builder`、`path=scripts/c2-native-observer.ts`、`tag=evidence`、`--include-kit`）：`operator` 账本可读（共 7 条），本次匹配 0 条；`project` 无候选；`starter-kit` 通用经验目录不存在，状态 `unavailable`，不能记作无命中。
- **adopted**：无（无候选可注入）。
- **未采用及理由**：无（无候选，亦无既有候选被拒绝或弃用）。
- **新增**：无新增。
- **失败修订记录**：W20/W20-R1/W20-R2 离线加固修复、W21 单次真窗于 `execute_A` 遇 `PF_C2_RUNTIME_URL_MISMATCH` 失败关闭为 `BLOCKED`（已保留现场未重试）及 W21-R3 离线收窄 loader 并完成红绿对照，均已如实记入本回执与仓外报告，不伪造或包装为已入账经验。
- **自动化固化与入账状态**：无；未修改 `docs/kit` 或执行任何经验账本写入/晋升（`lesson add`/`lesson promote` 均为 `NOT_RUN`），后续是否入账由 lead 决定。

## 本次发现

无新增
