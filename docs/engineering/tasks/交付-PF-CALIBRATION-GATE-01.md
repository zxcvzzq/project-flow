---
title: 交付记录 · PF-CALIBRATION-GATE-01
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder
last_verified: 2026-12-21
verified_against: e1a68b13f1fd03f93ce7ade2f235618f6e271cd4
---

# 交付记录 · PF-CALIBRATION-GATE-01

## 一句话结果

R1 返修在隔离工作仓完成，当前状态为 READY_FOR_REVIEW（实际模型 DSH deepseek-flash；未自签 ACCEPTED）：修复 R1-01 终态响应严格封闭校验、R1-02 shipped CLI 仅 `--live` 读取操作者预置声明式 tier evidence 文件，并完成 P2 信任根披露、传输 fulfillment/getter 异常保守包装、reasonCode 固定白名单映射与零哨兵泄漏；离线 RED→GREEN×2、typecheck、docs、旧 E1 回归与 check-return 通过；真实 `--live` 仍关闭，真实价格、时钟、账户、尾费与 served model 未独立验证。

## 变更文件

- `src/core/deepseek-calibration-ledger.ts`
- `src/core/deepseek-calibration-gate.ts`
- `scripts/deepseek-calibration.ts`
- `tests/deepseek-calibration-gate.test.ts`
- `docs/engineering/evidence/PF-CALIBRATION-GATE-01/checks.txt`
- `docs/engineering/evidence/PF-CALIBRATION-GATE-01/manifest.json`
- `docs/engineering/tasks/交付-PF-CALIBRATION-GATE-01.md`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | PASS (offline) | 仅改隔离仓原合同七路径、零新增依赖；默认/`--dry-run`/`--status`/非法参数仍零取钥、零网络、零写；R1-02 经实际 shipped 入口 `runShippedCalibrationCli` 覆盖：非 live 模式不读也不探测 `tier-evidence.json`。见 `docs/engineering/evidence/PF-CALIBRATION-GATE-01/checks.txt` SECTION C1（3 pass）。 |
| C2 | PASS (offline) | 保留锁定 `PF-CALIBRATION-GATE-01`、`phase3`、`deepseek`/`official-text`/`deepseek-flash`、`500000000 u`、`max_tokens=16`、`maxRequests=1`、`retry=0` 与固定 endpoint；`resolveOsUserPrivateRoot` 仅认 OS 用户 homedir；shipped 入口无新 CLI 开关或环境变量 override，仅离线测试经模块 overrides 注入隔离根和假传输。见 checks.txt SECTION C2。 |
| C3 | PASS (offline) | 保留全 BigInt 规范无符号十进制词法、等额 `499387200 + 612800 == 500000000` 放行（余 0）、多冻结项与超安全整数校验、一次状态机与纯算术分离。见 checks.txt SECTION C3（2 pass）。 |
| C4 | PASS (offline) | 保留 `DS-TEXT-20261221` 摘要与 Flash 单价、`3000*200 + 16*800 = 612800 u`、逐项撤销/变价/过期/旧夹具/隐藏重发阻断；R1-02 的档位证据仅来自操作者私有根内 `tier-evidence.json` 的声明式预设（非模型响应、非密码学证明），`--live` 在发送与占用前严格校验，缺失/坏/不安全 fail-closed 零发送零占用。见 checks.txt SECTION C4 及 SECTION C8/C11。 |
| C5 | PASS (offline) | 保留祖先 owner/私有目录 `0700`/文件 `0600`/`nlink===1`/禁符号链接/身份漂移/O_EXCL 排他锁/原子持久化；R1 在 `readTrustedPrivateFileBytes` 增加读后 `bytes.length > maxBytes` 双重界，tier 文件 16 KiB 上限，先验根信任再走受信读，symlink、hardlink、错误 mode/owner 均在占用前阻断。见 checks.txt SECTION C5（3 pass）。 |
| C6 | PASS (offline) | 保留 transport 前持久化 `slot.consumed`+`000002.json` HELD `612800 u`；重放/发送中/SETTLED/UNKNOWN_HELD 不退名额；R1 shipped 预置证据在锁与预留前验完并冻结副本，transport 内改写磁盘 tier 文件不改变本次档位。见 checks.txt SECTION C6。 |
| C7 | PASS (offline) | 保留固定 endpoint 单次非流式 POST、超时/重定向/1xx upgrade/头体上限/断流/空体等守卫；R1 对 fulfillment 与全部 getter/字段形状读取包在保守边界内，非对象/null/缺字段/错型/抛 getter 立即归 `TRANSPORT_MALFORMED_RESPONSE`，不靠 timeout、不产生 unhandledRejection、不泄漏异常原文；注入任意 reasonCode 经封闭白名单映射，未知一律稳定 `TRANSPORT_FAILED`。见 checks.txt SECTION C7（2 pass）与 SECTION C10。 |
| C8 | PASS (offline) | R1-01 在 `parseAndValidateApiResponse` 完整严格校验：顶层恰为 `id/object/created/model/choices/usage/system_fingerprint`；`id`/`system_fingerprint` 为 1..128 位可打印且非空格 ASCII；`created` 为 1..253402300799 的规范安全整数；`choices` 恰 1 项且 `index` 为规范整数 0；`finish_reason` 仅 `stop`/`length`；`message` 仅允许闭合 `role/content/reasoning_content`，role 必须 `assistant`，content 与可选 reasoning_content 为≤65536 字符字符串（reasoning 可为 null），缺字段/多余/错型拒绝；`logprobs` 仅允许 null 或闭合 `{content:null}`；usage 仍走原有封闭校验与总和等式；所有数字 lexeme 全局规范，未知/伪造顶层或子字段、缺键、null、错型、越界、非规范数均保守拒绝，不采部分 usage。四类端到端坏包均落 UNKNOWN_HELD `612800 u`、settled 0、不可发。见 checks.txt SECTION C8（2 pass）。 |
| C9 | PASS (offline) | 保留预算预留 `612800 u`、仅合法 usage+合法单档声明同时成立才原子 SETTLED、OVER_RESERVED 永久停发；R1-02 shipped 正例实测 peak settle `48400 u`、offpeak settle `24200 u`、held 0、canSend false；`evaluateSettlementTierProof` 追加拒绝对 window 之外日期的多余 calendar 键，验证后仅复制/冻结九个允许字段的独立快照。见 checks.txt SECTION C2/C4/C9 与 R1 C1 测试（3 pass）。 |
| C10 | PASS (offline) | 保留白名单 usage、安全 reportedModel 占位、摘要关联与损坏账本安全报错；状态/响应新增 `tierEvidenceTrustNote`，明示 tier evidence 只是操作者预置声明、非签名或独立验证，reportedModel 自报不证明实际 served model；合成哨兵仅作测试输入，断言消息改为受控布尔文案，实测直接传输、完整命令、status 与全部持久文件零哨兵泄漏。见 checks.txt SECTION C10（2 pass）。 |
| C11 | PASS (offline, READY_FOR_REVIEW) | 先以旧拒收候选 F1 `e412a3441f8f96966425096af51605ac32e61498`+最终 R1 测试取得真实 RED（exit 1，18 tests：14 pass/4 fail，SHA-256 `af49bdb7e5b5f5dc006dd83e3367e2ce264177ae2e23bbb75d58a9202b1f99b1`），实现后同命令两次 GREEN（exit 0，均 18/18 pass），并过 `npm run typecheck`、`npm run docs:check`、旧 E1 四文件回归（331 pass）与 `check-return --base=S`（errors 0, warnings 1，仅回执自列 CR-12 warning）；checks.txt 内嵌可独立解码重放的 RED 源码快照 tar.gz(base64) 及哈希。见 checks.txt SECTION C11 与 `docs/engineering/evidence/PF-CALIBRATION-GATE-01/manifest.json`。 |

## 验证证据

1. **R1 首红（旧 F1 候选 + 最终 R1 测试）**：在隔离目录由 `git archive e412a3441f8f96966425096af51605ac32e61498` 重建 F1 源（旧 gate/ledger/script/package.json），仅以最终 R1 测试文件替换测试后运行：
   - 命令：`node --test tests/deepseek-calibration-gate.test.ts`
   - 结果：`exit 1`；`18 tests / 14 pass / 4 fail`；stdout `5413` bytes，SHA-256 `af49bdb7e5b5f5dc006dd83e3367e2ce264177ae2e23bbb75d58a9202b1f99b1`；stderr 0 bytes。
   - 四项失败：R1-01 旧 `parseAndValidateApiResponse` 接受缺 `id` 的伪造响应；R1-02 旧 shipped CLI 未导出/未接入操作者预置 tier evidence 装载；P2-02 旧传输守卫对 null 抛 `Cannot read properties of null (reading 'ok')`；P2-03 旧守卫原样接受注入 reasonCode 而非映射为 `TRANSPORT_FAILED`。
   - 初始带断言失败值 diff 的临时 RED 日志可能回显测试合成哨兵，已废弃且不纳入交付；上面的受控断言改写后重采真实 RED 无哨兵明文。checks.txt SECTION C11 同时内嵌仅依赖 Node 内置模块的最小 F1 重放归档（5 个文件、tar.gz 45096 bytes、SHA-256 `22a1f0abe1cbfdb639c777f7496d9cedbc0c361fc92f08f7f26c66c7ed218d21`），解码并解包后以同一 Node 命令已实际重放得到 exit 1、18 tests/14 pass/4 fail（耗时数值随运行变化）。
2. **修复后双绿（同命令，最终源与测试字节）**：`node --test tests/deepseek-calibration-gate.test.ts`
   - Green Run 1：`exit 0`，`18 tests / 18 pass / 0 fail`，stdout `2436` bytes，SHA-256 `78fe5e87910456d35040eea446c252b5787829bed4e0e6337b5a1d902f2b25c9`，stderr 0。
   - Green Run 2：`exit 0`，`18 tests / 18 pass / 0 fail`，stdout `2433` bytes，SHA-256 `ef3531a17768c94e95162c619fcaaaac496fea50106bc7e0809b666511d35397`，stderr 0。
3. **C1–C10 分项过滤回归**（均 `node --test --test-name-pattern="^Cn " tests/deepseek-calibration-gate.test.ts`，均 exit 0）：C1 3 pass；C2 1 pass；C3 2 pass；C4 1 pass；C5 3 pass；C6 1 pass；C7 2 pass；C8 2 pass；C9 1 pass；C10 2 pass。逐项原始字节与 SHA-256 内嵌于 checks.txt 并登记于 manifest.json。
4. **静态与文档校验**：
   - `npm run typecheck`：`exit 0`；stdout `48` bytes，SHA-256 `a49c5e2592f30dbe130a4a477f1c1ebc4be43978f9c02d548bf255b715a5c024`；stderr 0。
   - `npm run docs:check`：`exit 0`；输出 `文档校验通过（启动包 v4.6，工具 0.1.0）。`；stdout `121` bytes，SHA-256 `bde2c7b4683dcac51a49250bbb221463c343833faa8a44b2e68a24fd88516880`；stderr 0。
5. **旧 E1 回归（不运行全仓 npm test）**：`node --test tests/e1-originals.test.ts tests/e1-preflight.test.ts tests/e1-projection.test.ts tests/e1-owner-record.test.ts` → `exit 0`，`331 tests / 331 pass / 0 fail`，stdout `20955` bytes，SHA-256 `d4c1ebee25eb7ce7feb72510c6ec652d993f103f4b19682bfbac5a63bb271a67`，stderr 0。
6. **回执自检（在最终回执、checks.txt、manifest.json 冻结后复跑）**：`node src/cli.ts check-return --task=docs/engineering/tasks/PF-CALIBRATION-GATE-01.task.json --receipt=docs/engineering/tasks/交付-PF-CALIBRATION-GATE-01.md --base=e1a68b13f1fd03f93ce7ade2f235618f6e271cd4 --json` → `exit 0`，`ok: true`，`errors: 0`，`warnings: 1`；唯一 warning 为 CR-12，仅因回执在 `## 变更文件` 如实自列；stderr 0。原始 JSON 字节/摘要内嵌于 checks.txt SECTION C11 与 manifest.json 的 `criteriaEvidence.C11.checkReturn`。
7. **未执行**：未运行全仓 `npm test`、未运行 `gate`，未 commit/push；按派单只交付 READY_FOR_REVIEW。
8. **最终工件字节/SHA-256**：
   - `src/core/deepseek-calibration-ledger.ts`：`730825b38ad1b3027f518b8314614ea38717086bb6224b0121ade7470cef0096`（`68234` bytes）
   - `src/core/deepseek-calibration-gate.ts`：`28a76189746d1494a366081c9b0a431368f043b227450f6cb7e5d5ded1a75f01`（`53141` bytes）
   - `scripts/deepseek-calibration.ts`：`0ad743cbb7638ab459657a824e4ec8b134731f08c4cb378b423b5a4284c8725b`（`14731` bytes）
   - `tests/deepseek-calibration-gate.test.ts`：`582d268a25357faf7f037117bbbca2403d0e8b1085223e35da2592babaf235f1`（`95112` bytes）
   - `docs/engineering/evidence/PF-CALIBRATION-GATE-01/checks.txt`：`d63230a462435ef091d37a09460e53e578de16f7d8b152498ffbd0ab5fffe43d`（`114901` bytes）
   - `docs/engineering/evidence/PF-CALIBRATION-GATE-01/manifest.json`：`06f7a88bc6437f96c5ec3a808868e82df74bb1e429524cad293c2e7f97043538`（`13725` bytes）
   - `docs/engineering/tasks/交付-PF-CALIBRATION-GATE-01.md`：自列回执不计入自身摘要，最终字节/SHA-256 见交回 lead 的最终答复及冻结后独立校验。

## 未验证

- 真实 `--live` 对 `https://api.deepseek.com/chat/completions` 的 TLS 握手、证书校验、网络超时/断流、真实 API key 鉴权与真实 HTTPS 响应；全部仅用离线 fake transport 与隔离私有临时目录验证，未读取真实凭据、未访问真实网络或付费 API。
- `tier-evidence.json` 是操作者预置的声明式档位事实，不是密码学证明、签名或独立校验；`trusted-time-range` 的 `clockUncertaintySec`、`calendarDayTypes`、`tailChargesConfirmedZero` 都由操作者声明。真实 `DS-TEXT-20261221` 现行价格/峰谷归属/节假日、时钟误差、账户余额、账户级尾费、上游重试计费与 tail fee 是否为零均未独立验证。
- `reportedModel` 只是响应自报且已做安全白名单映射，不构成实际 served model 身份证明；真实 served model 未验证。
- 预置部署到真实用户目录 `~/.pf-calibration-gate/PF-CALIBRATION-GATE-01`、真实 owner/mode 布局及操作者签发流程均未执行；真实 live 仍然关闭，需人工复核后决定。
- 非可信本机边界外的平台限制（手动删库、整盘回滚、改源码、其他主机/客户端直连）、全仓 `npm test`、`gate`、commit/push 与独立只读终审均未由本 builder 执行；等待 lead 冻结并由独立审计。

## 自决记录

- 采用“封闭必需字段+保守上限”将合同 C8 的严格响应校验落为可测试 schema：`id`/`system_fingerprint` 仅可打印非空格 ASCII 1..128，`created` 为规范安全整数 1..253402300799，`message` 仅 `role/content/reasoning_content` 且文本≤65536 字符，`logprobs` 仅 `null` 或 `{content:null}`，`finish_reason` 仅 `stop|length`，所有数值必须规范整数 lexeme，usage 仍按原封闭白名单与等式校验 | 原因：合同要求列出全部允许字段/类型/界限并拒未知/伪造/错型字段，不采部分 usage，同时不引入未声明业务 | 影响：即使模型名正确，任何缺键、null、未知字段、非规范数或越界值均转保守失败，不污染持久 usage。
- 在 shipped CLI 新增 `loadOperatorTierEvidence`/`runShippedCalibrationCli`：固定读取 `privateRoot/tier-evidence.json`（≤16 KiB，先 verifyIdentityAndRootTrust，再 readTrustedPrivateFileBytes），仅 `--live` 且 API key 格式合法时在锁与占用前读取；校验通过后只复制并冻结允许 9 字段；非 live、导入模块、默认/`--dry-run`/`--status` 不读取 tier 文件也不读 key；真实 `main()` 调用同一个 runner，仅注入私有根，传输默认仍为真实 HTTPS，测试 overrides 不对应任何新 CLI 开关/环境变量 | 原因：满足 R1-02 仅显式 `--live`、生产与测试同路径、不可被响应回改、缺失/坏/不安全 fail-closed | 影响：真实 live 仍待操作者预置与人工放行；离线 `runCalibrationCommand` 直接调用未提供 `tierEvidence` 时仍保持 UNKNOWN_HELD，不会被隐式档位推断绕过。
- 保留 API key 缺失/格式错误的旧契约：`runShippedCalibrationCli` 在 live 分支先验证 key 格式，合法后才读取 tier evidence；无 key 仍 exit 2 `AUTH_KEY_*`，有合法 key 但 tier 文件缺失/坏时 exit 1 且 `sent:false`、不占锁不写账本 | 原因：兼容既有 C1 行为测试（无 key 不触盘），同时不让无凭据请求进入发送路径 | 影响：有合法 key 的缺证据场景由 `FS_FILE_MISSING` 等稳定码在锁前阻断。
- `executeTransportWithGuards` 将 fulfillment 的值/形状/getter 读取统一包入保守 try/catch，任何缺字段、错型或抛错映射 `TRANSPORT_MALFORMED_RESPONSE`，而 transport promise reject 仍为 `TRANSPORT_ERROR`；注入 reasonCode 只经 `normalizeTransportFailureCode` 封闭白名单映射，未知/非字符串归 `TRANSPORT_FAILED`；失败回退 errorCode 使用已归一化码拼接，保持稳定且不持久化原值 | 原因：修复 P2-02/P2-03，不靠 timeout、不产生 unhandledRejection、不泄漏异常/注入文本 | 影响：伪造响应/传输抛错只生成固定 `UNKNOWN_HELD_*` 安全码并保持全额 HELD；测试断言用受控布尔文案避免哨兵回显。
- `evaluateSettlementTierProof` 额外拒绝 calendar 中窗口±uncertainty 日期集合之外的键（`TIER_EVIDENCE_UNKNOWN_FIELD`）；`readTrustedPrivateFileBytes` 增加读后长度上限复查；`buildStatusPayload` 始终附带 `tierEvidenceTrustNote`（声明式 operator-preset，非密码学证明/签名/独立校验，reportedModel 自报非实际 served model） | 原因：补齐预置证据的严格边界与信任根披露，防止超界/额外键/误认为证明 | 影响：status/成功载荷明示信任边界；大文件或额外日历键在发送前 fail-closed。
- RED 证据使用最终受控测试在旧 F1 源上重采，并内嵌最小可独立重放 tar.gz(base64)（旧 F1 的 `package.json`、gate/ledger/script 与最终测试；不含旧 cost fixture），不是引用旧 PR 的前次 RED；二次复跑耗时值不同属预期，关键失败数、失败项与退出码固定 | 原因：满足 P2-04，不把合成哨兵实际值写入日志/证据 | 影响：审计可仅从 checks.txt 解码离线重建并复得 exit 1。

## 需要人工复核

- 复核操作者预置 `tier-evidence.json` 的治理/签发流程及信任边界：它只是操作者声明，不能替代真实价格、时钟、日历、账户和尾费核验；真实 live 仍关闭，由人类决定是否解除阻断。
- 独立核验 `DS-TEXT-20261221` 现行价格、峰谷/节假日归属、时钟误差、真实账户余额/尾费与实际 served model；本 builder 全程零真实网络、零密钥、零付费。
- lead 审阅后冻结这七件最终字节并交独立终审；当前仅 READY_FOR_REVIEW（未 commit/push/gate、未自签 ACCEPTED）。

## 需要决定

无

## 经验系统交付检查

- 沿用任务包检索结论与既有条目，不新增、不改任务包：
  1. `OP-006`（operator）：已采纳，继续逐项核对 `doc_impact.update`、七件变更、manifest 与最终字节/摘要。
  2. `L-002`（project）：部分采纳，继续以正反行为测试锁住会红/不会红并用 UNKNOWN/HELD 保守状态；不照搬无关共享纯函数做法。
- 拒绝：`OP-002`（operator，成本 warning）仍不适用于本片发送前硬闸与受控错误，不改任务包。
- 本次新增经验：无新增。

## 本次发现

无新增

## 建议

无
