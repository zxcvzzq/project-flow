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

R3 有界返修在 `impl-r3/repo` 完成（针对 F3 三项非阻断 P2 的根因修复/证据更正：真实 HTTPS 回调只接受透明表示并与闸层共用封闭谓词；新增 loader 注入的回调边界测试；C8 分组计数由 3 更正为 2；披露真实供应商帧格式未被观测）。R4 是在候选 M4 `9e47de6` 的正式闸早先失败（runId 84300a77，ok:false/exit 1，npm run check 因测试夹具经 symlink TMPDIR 创建而被产品信任检查拒绝）之后的新一次尝试，仅做测试夹具可移植性整改：`makeTempRootDir()` 在 mkdtemp 前对既有 temp 基目录做 realpathSync 规范化并取所建目录的真实路径；31 条断言、产品源码与行为完全不变。默认非规范 temp 下 `env -u TMPDIR node --test tests/deepseek-calibration-gate.test.ts` 在 M4 修复前真实 RED（exit 1，31 tests/5 pass/26 fail，FS_SYMLINK_FORBIDDEN×22 / FS_WRITABLE_ANCESTOR_FORBIDDEN×2），修复后同命令双 GREEN（exit 0，均 31/31，stderr 0）；typecheck、docs:check 通过；check-return 显式 base S 如实披露 14 条与本次无关的 E1 分支文件错误，以适当形式基 M4 为 ok:true/errors 0。R4 仅改四路径并保持未提交，真实 `--live`、真实凭据、真实网络与付费仍未执行，状态 READY_FOR_REVIEW（未自签 ACCEPTED/PASS，不作独立验收声明）。

## 变更文件

- `src/core/deepseek-calibration-ledger.ts`
- `src/core/deepseek-calibration-gate.ts`
- `scripts/deepseek-calibration.ts`
- `tests/deepseek-calibration-gate.test.ts`
- `docs/engineering/evidence/PF-CALIBRATION-GATE-01/checks.txt`
- `docs/engineering/evidence/PF-CALIBRATION-GATE-01/manifest.json`
- `docs/engineering/tasks/交付-PF-CALIBRATION-GATE-01.md`

说明（R3）：ledger 本轮未改动（仅为共享谓词与证据同步保留在七件清单内）；gate 仅新增共用谓词并让闸层复用；script 仅替换回调编码判定；test 新增回调边界测试；两份证据文档与回执按 R3 事实更新。未新增七件之外的文件，未改 F3 及更早 W 日志、任务包、包书或规则。

R4 实际改动四路径（均在七件允许集内）：`tests/deepseek-calibration-gate.test.ts`（仅 fixture 规范化）、`docs/engineering/evidence/PF-CALIBRATION-GATE-01/checks.txt`（追加 R4 段，R3 原文保留）、`docs/engineering/evidence/PF-CALIBRATION-GATE-01/manifest.json`（追加 R4 元数据）、本回执（追加 R4 核验）。R4 未改核心源码目录、脚本目录、任务包/包书、旧日志；未提交。

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | PASS (offline) | 仅七路径、零新增依赖；默认/dry-run/status/非法参数零取钥、零网络、零写；合成装配必须注入合成传输，生产构造器不导出（`P1-06`）。新回调测试的假模块经 node:module registerHooks 仅注入被派生的驱动进程，测试文件自身静态扫描无新增依赖导入。见 checks.txt C1。 |
| C2 | PASS (offline) | 固定 campaign/phase/provider/channel/model/500000000 u/max_tokens=16/maxRequests=1/retry=0/endpoint/快照与单价不变；OS 用户固定根；policySha256 绑定原始磁盘字节；闭合字段集与哈希链每次重验。见 checks.txt C2。 |
| C3 | PASS (offline) | 全 BigInt、规范无符号十进制、等额 499387200+612800=500000000 余 0 放行、超 1 u 拒绝；纯算术与一次性状态机分离。见 checks.txt C3。 |
| C4 | PASS (offline) | 3000×200+16×800=612800 u；撤销上界/变价/过期/隐藏重发/未知收费/旧夹具阻断；档位声明 uncertainty 区间须覆盖观测尝试与请求窗口。见 checks.txt C4。 |
| C5 | PASS (offline) | 信任/权限/链接/锁/原子持久与终端独立确认均保持；受信读按 maxBytes+1 有界。ledger 本轮未改。见 checks.txt C5。 |
| C6 | PASS (offline) | transport 前落盘 HELD 612800 u；重放不额外发送；发送前重验边界；失败不退款。ledger 本轮未改。见 checks.txt C6。 |
| C7 | PASS (offline) | 固定 108 字节字面量/SHA-256 `a3b85d02…` 与 origin/443/path/证书/单次 POST 不变；`P1-07` 闸层信封测试仍在（并如实说明它不进入生产回调）。R3 新增 `C7 R3` 测试经 loader 注入底层假 HTTPS 驱动真实回调：透明表示（缺省/chunked/identity，含大小写）均恰好结一次；gzip/br/deflate/重复/矛盾封装在解析前冻结为 UNKNOWN_HELD 且 CONTENT/TRANSFER 分类正确；头部上限与请求字节/选项均不变。见 checks.txt C7。 |
| C8 | PASS (offline) | 严格闭合响应与 usage、prompt=hit+miss、total=prompt+completion、reasoning⊆completion、仅 H/M/O 各一次；created 容差 ±300s。`P2-B` 更正：命名分组实际为 2 项通过（原记 3 不实），已同步 checks.txt 与 manifest。见 checks.txt C8。 |
| C9 | PASS (offline) | A≤预留仅释放差额；可靠 A>预留记 OVER_RESERVED 并永久停发；P/Q 越界独立于 A；重复终态不二扣不退款。见 checks.txt C9。 |
| C10 | PASS (offline) | status 双读稳定快照、争用显式退出；截断前缀绝不冒充完整摘要；哨兵零泄漏、损坏 fail-closed。见 checks.txt C10。 |
| C11 | PASS (offline, READY_FOR_REVIEW) | F3 源 + 最终测试真实 RED（exit 1，31 tests/30 pass/1 fail，零 import/语法错误，唯一失败为 chunked 被误冻结）；最终源同命令双 GREEN（exit 0，31/31，stderr 0）；C1–C10 计数 3,1,2,1,3,1,3,2,1,2（C7=3 新增、C8=2 更正）；R2 P1- 8/8、R2 P2- 4/4；typecheck、docs:check、四套 E1（331/331）、check-return（errors 0、仅 CR-12 自列警告）通过。R4 追加：`env -u TMPDIR node --test tests/deepseek-calibration-gate.test.ts` 在 M4 修复前真实 RED（exit 1，31/5/26，FS_SYMLINK_FORBIDDEN×22 / FS_WRITABLE_ANCESTOR_FORBIDDEN×2），修复后同命令双 GREEN（exit 0，31/31，stderr 0）；typecheck/docs:check exit 0；check-return 显式 base S errors 14（E1 分支文件，与本次无关，如实披露），形式基 M4 ok:true/errors 0（CR-12 自列警告待 lead 裁决）。见 checks.txt R4 段与 manifest.json `r4Delta`。 |

## 验证证据

1. **RED（F3 源 + 最终测试）**：隔离 fixture `ROOT/impl-r3/logs/r3-red-fixture`，三源为 F3 原文（ledger `b4dcf2b2…`、gate `a3b4a4ea…`、script `ef225b9f…`），最终测试 `3f0976ce…`。命令 `node --test tests/deepseek-calibration-gate.test.ts` → `exit 1`，`31 tests / 30 pass / 1 fail`，stdout 4664 bytes SHA-256 `f1c6619e240ecb9352651460d866f014b65f900dd07f0ef7a3324c4386db59e1`，stderr 0。零 `ERR_MODULE_NOT_FOUND`/`SyntaxError`/`is not a function`；唯一失败为行为断言 `chunked exit 1 UNKNOWN_HELD_TRANSPORT_UNSUPPORTED_TRANSFER_ENCODING`（合法分块被 F3 误冻结）。原始：`impl-r3/logs/r3-red-full.out/.err`、`r3-red-fixture/`。
2. **双 GREEN（同命令）**：`node --test tests/deepseek-calibration-gate.test.ts` → Run1 `exit 0`，`31/31`，stdout 3640 bytes SHA-256 `5ebacdf890d188040e08d1954e9ac8d7077493c0c84f63f3094da8c9ca4f8e57`；Run2 `exit 0`，`31/31`，stdout 3640 bytes SHA-256 `eeb295557d04c08913f09c6b910c844bb26f122efcc369e30913ff144481e908`；stderr 均 0。原始：`impl-r3/logs/r3-green-full1.out/.err`、`r3-green-full2.out/.err`。
3. **命名分组**（`node --test --test-name-pattern="<pat>" tests/deepseek-calibration-gate.test.ts`，即模式置于文件前）：C1..C10 pass = 3,1,2,1,3,1,3,2,1,2（C7 因新增回调测试由 2→3，C8 由 3→2 更正）；`R2 P1-` 8/8；`R2 P2-` 4/4。全部 exit 0、stderr 0，逐组原始输出与 SHA-256 见 manifest.json `criteriaEvidence` 与 `impl-r3/logs/r3-group-*.out`。
4. **静态与文档**：`npm run typecheck` → `exit 0`（stdout 48 bytes SHA-256 `a49c5e2592f30dbe130a4a477f1c1ebc4be43978f9c02d548bf255b715a5c024`）；`npm run docs:check` → `exit 0`（stdout 121 bytes SHA-256 `bde2c7b4683dcac51a49250bbb221463c343833faa8a44b2e68a24fd88516880`）；`git diff --check` 干净。
5. **E1 回归（本 clone 现存四套）**：`e1-originals` 285/285、`e1-owner-record` 19/19、`e1-preflight` 14/14、`e1-projection` 13/13，合计 331/331，均 exit 0、stderr 0。原始：`impl-r3/logs/r3-e1-*.out/.err`。第五套 `e1-owner-seal.test.ts` 在本 clone 谱系中不存在，未运行、不声称，由 lead 在真实 main 上补跑。
6. **回执自检**：`check-return --base=e1a68b13f1fd03f93ce7ade2f235618f6e271cd4 --json` → `exit 0`、`ok:true`、`errors:0`、`warnings:1`，唯一 warning 为 CR-12（回执自列）。原始 JSON 与摘要见 `manifest.json` 的 `criteriaEvidence.C11.checkReturn`。
7. **未执行**：未运行全仓 `npm test`、未运行 `gate`、未 commit/push；按派单只交付 READY_FOR_REVIEW。
8. **最终工件字节/SHA-256**：
   - `src/core/deepseek-calibration-ledger.ts`：`77333` bytes，`b4dcf2b2d8afe5abbce00ba9865542bc818293232c932243d1a618ba18d37344`（未改）
   - `src/core/deepseek-calibration-gate.ts`：`66622` bytes，`9f6f5d6080285e91ba993271c72b126e8ce1734072439e9002358a1524e341ca`
   - `scripts/deepseek-calibration.ts`：`16767` bytes，`64032378fb43ddb1aa4b6e56b458d464abef39bd65e0db21ada68eed71c0b995`
   - `tests/deepseek-calibration-gate.test.ts`：`129453` bytes，`3f0976cef8924507898ac1acf46d6540a3f43c0c54fbecd88ba79121261096a6`
   - checks.txt / manifest.json / 回执：自引用省略，见 manifest 与冻结后独立校验。

### R4 增量核验（测试夹具可移植性整改；正式闸早先失败 runId 84300a77）
9. **RED（M4 修复前，默认非规范 temp）**：`env -u TMPDIR node --test tests/deepseek-calibration-gate.test.ts` → exit 1，`31 tests / 5 pass / 26 fail`，duration 774.646292 ms；错误为 `FS_SYMLINK_FORBIDDEN`（22 次）与 `FS_WRITABLE_ANCESTOR_FORBIDDEN`（2 次），来自产品账本信任检查对夹具 symlink 祖先的拒绝，非 import/语法错误。stdout 27130 bytes SHA-256 `b9effbc12e9c972d926b7ca0eca73146f6c74ece06f2354e2bf855e01f678e5e`，stderr 0。原始未删减日志：`ROOT/impl-r4/r4-attempt06-logs/red-unset-tmpdir.stdout/.stderr/.exit`（exit=1）。本终端 `env -u TMPDIR node -e "console.log(require('node:os').tmpdir())"` 打印 `/tmp`，`realpathSync('/tmp')=/private/tmp`。
10. **双 GREEN（修复后，同命令）**：`env -u TMPDIR node --test tests/deepseek-calibration-gate.test.ts` → Run1 exit 0、`31/31`、stdout 3647 bytes SHA-256 `17da41eb8289b6fa66305b337ecc786429c68700412f44d379930e571bfa4233`、stderr 0；Run2 exit 0、`31/31`、stdout 3643 bytes SHA-256 `03f0c4a7457249316db7fda717b1c38e956d3007449bf6d08a7b899e7639955e`、stderr 0。原始：`green1-unset-tmpdir.*`、`green2-unset-tmpdir.*`。可选规范 TMPDIR sanity（不替代默认环境）：`TMPDIR=/private/tmp/pf-calibration-gate.ATvheYl7/impl-r4/tmp node --test ...` → exit 0、31/31，stdout SHA-256 `1c156932509a6ac78b450145e4978c25d960e752fe0f143c715a5436e736151b`。
11. **静态与文档**：`npm run typecheck` → exit 0（stdout 48 bytes SHA-256 `a49c5e2592f30dbe130a4a477f1c1ebc4be43978f9c02d548bf255b715a5c024`）；`npm run docs:check` → exit 0（stdout 121 bytes SHA-256 `bde2c7b4683dcac51a49250bbb221463c343833faa8a44b2e68a24fd88516880`）。原始：`r4-typecheck.*`、`r4-docscheck.*`。
12. **check-return**：显式 base S `e1a68b13f1fd03f93ce7ade2f235618f6e271cd4` → exit 1、ok:false、errors 14、warnings 1；14 条全部为 PF-E1-OWNER-REASON-02 / PF-E1-OWNER-SEAL-01 的证据、任务包、包书与 `src/core/e1-owner-*.ts` / `tests/e1-owner-*.test.ts`，它们在并行 E1 分支加入并合并进 M4，原 R3 clone 谱系中不存在（故 R3 记 errors 0），与本次增量无关，如实披露。适当形式基 M4 `9e47de63299beefc4257d0d4f0bda83c80a97ca9` → 首次（R4 文档更新前）exit 0、ok:true、errors 0、warnings 6；最终（全部 R4 文档更新后）exit 0、ok:true、errors 0、warnings 4（1417 bytes，SHA-256 `98cd81326a94bd733c3f25fdcf87bd79a0071e9288bf12faec11ba1a3f13c11e`），四条为三件未改源码（ledger/gate/script）与回执自列的 CR-12 “声明但未实际改动”警告；checks.txt/manifest.json 作为已跟踪工作树修改被 git status --porcelain 识别。CR-12 回执自列警告留 lead 裁决，未改规则。原始 JSON：`cr-*.json/.err`、`r4-checkreturn-final-M4.json/.err`。
13. **R4 工件哈希**：`tests/deepseek-calibration-gate.test.ts` 129920 bytes SHA-256 `2609875a1f9e10ae6e6989ddc1694206570e3c6f4789330cce8e8cf1c83ddc01`；checks.txt / manifest.json / 回执自引用省略（R3 历史值保留，R4 当前值不互锁）。
14. **未执行**：未跑全仓 `npm test`、未重跑官方 gate、未 commit/push、未真实 `--live`、未联网、未付费、未作独立验收声明；由 lead 审阅增量后自行跑 gate。

## 未验证

- **真实供应商响应表示未被观测**：本 builder 未观测真实 DeepSeek 对 `Content-Encoding` / `Transfer-Encoding` 的实际取值（是否分块、是否 identity、是否出现其它值均未知）。透明表示白名单仅由合成测试覆盖；若单次真实 live 的表示落在白名单之外，保守结果为全额 612800 u 冻结为 UNKNOWN_HELD、名额消耗、永久停发，等待人工核账，绝不误结算或退款。不得据此声称已知真实供应商帧格式。
- 真实 `--live` 对 `https://api.deepseek.com/chat/completions` 的 TLS 握手与证书链、真实 key 鉴权、真实 HTTPS 响应字节与网络超时/断流；仅用离线假传输与隔离私有临时根，零真实凭据/网络/付费。本回执不构成真实 TLS、供应商、账户或计费证明。
- `tier-evidence.json` 是操作者声明，不是密码学证明、签名或独立校验；真实价格、峰谷/节假日归属、时钟误差、账户余额、尾费与实际 served model 未独立验证。
- 响应 created 的 300s 容差是本地保守约定，不代表供应商时钟准确；超过容差即全额冻结待人工核账。
- 终态确认标记 `terminal.confirm` 的抗掉电能力依赖本机文件系统与 fsync 语义；真实断电硬件行为、同 uid 恶意并发换路径、其它主机/客户端直连与手动删库/整盘回滚不在本片保证范围。
- 全仓 `npm test`、`gate`、commit/push 与独立只读终审未由本 builder 执行；第五套 E1 seal 因 clone 谱系缺失未跑（由 lead 在真实 main 补跑）；等待 lead 冻结与独立审计。
- **R4 正式闸未重跑、未验收**：官方 gate 早先已在 M4 失败（runId 84300a77，ok:false/exit 1，因测试夹具 symlink 基目录）；本 builder 未重跑 gate、未跑全仓 npm test、未提交，状态 READY_FOR_REVIEW，不作独立验收或 ACCEPTED/PASS 声明。由 lead 审阅增量后自行跑 gate。
- **R4 check-return 的基线与工作树限制**：显式 base S 在本 rework 谱系报 14 条与本次无关的 E1 分支文件错误（原 R3 clone 无这些文件）；适当形式基 M4 为 ok:true/errors 0 并带 CR-12 “声明但未实际改动”与回执自列警告。工作树按派单刻意未提交，check-return 无法把 R4 工作树增量当作已提交的 M4..HEAD 差异来验证；lead 冻结后须重跑确认。
- 真实 `--live`、真实凭据、真实网络、真实计费、真实供应商帧格式与真实 served model 在 R4 中仍未验证，与 R3 结论一致，未因夹具整改而改变。

## 自决记录

- 回调编码策略与闸层合并为 `checkTransparentResponseEncoding` 单一封闭谓词，双方共用 | 原因 P2-A 指出回调按“头存在即拒”会误冻结合法 chunked，且 CONTENT/TRANSFER 分类在 identity 情形被错标；两处各写一套必然漂移 | 影响：仅接受缺省/identity/chunked 单 token（大小写不敏感），重复、逗号列表、畸形类型与矛盾组合一律拒绝；不改变金额、请求、预算、隐私、错误态、超时与单次 POST 不变式。
- 回调边界测试采用 `node:module registerHooks` 在被派生的测试子进程内重定向 node:https/node:os，不下发任何生产导出或可注入传输 | 原因 P1-06 要求生产传输保持模块私有、P2-C 要求覆盖真实回调代码路径 | 影响：测试在零 socket、零真实 key/root 下驱动真实 `createDirectHttpsTransport` 回调；测试源码字符串以占位符重建 `from` 以保持 C1 静态扫描通过。
- 为 P2-C 给旧 `R2 P1-07` 测试补一句事实说明（它只覆盖闸层信封，不进入生产回调），不删改其断言 | 原因不得把未覆盖说成已覆盖 | 影响：边界覆盖由新增 `C7 R3` 测试承担，两类覆盖在证据中各归其位。
- C8 分组计数按实际重放改为 2，并同步重算全部 C1–C10 分组（C7 由 2→3）| 原因 P2-B 指出原记 3 不实，证据文件须可独立复现 | 影响：所有粘贴命令/计数/摘要均来自本轮实跑；不修改 check-return 规则。
- 未验证节显式补充真实表示未观测、单次 live 表示不符即保守冻结待人工核账 | 原因 P2-A 的保守方向虽安全但未披露 | 影响：不暗示真实 TLS/供应商/账户/计费已验证。
- R4 仅在 fixture 的 `makeTempRootDir()` 内对既有 temp 基目录做 realpathSync 规范化并对所建目录取真实路径，仅新增 `realpathSync` 的 node:fs 导入 | 原因正式闸失败的根因是测试夹具把 symlink 化的 TMPDIR 交给产品信任检查，产品拒绝是正确行为；不得放宽信任或加生产 override | 影响：31 条断言与全部产品源码/行为零改动；default TMPDIR 下 RED→GREEN 可复现；命令从 `node --test` 改为 `env -u TMPDIR node --test` 仅为在默认非规范 temp 下复现，不掩盖规范路径下的既有绿。
- R4 只 append 不改 R3 原始证据；checks.txt 与 manifest.json 保留 R3 历史字节/哈希并标注为历史值 | 原因不得擦写或重写既有证据 | 影响：R4 当前自引用哈希按惯例省略，避免互相锁死。
- R4 遇到 base S 的 14 条 E1 错误时停报而非扩充声明或改规则 | 原因该错误源于并行 E1 分支合并进 M4，与本次 delta 无关；扩声明会破坏 CR-12 语义 | 影响：如实披露两种 base 的结果，形式基 M4 为 ok:true；不修改任务包/允许路径/check-return 规则。

## 需要人工复核

- 复核 `tier-evidence.json` 治理/签发流程：它只是声明，不能替代真实价格、时钟、日历、账户与尾费核验；真实 live 仍关闭，由人类决定是否解除。
- 独立核验 `DS-TEXT-20261221` 现行价格、峰谷/节假日、时钟误差、账户余额/尾费与实际 served model；本 builder 全程零真实网络、零密钥、零付费。
- 在真实 main 上补跑第五套 E1 seal 回归；本 clone 谱系缺失该文件，未运行。
- 若 lead 决定放行真实 live，须先观测供应商实际 Content-/Transfer-Encoding 表示并确认落在白名单；否则单次尝试极可能因表示不符而保守冻结，需人工核账。
- lead 审阅后冻结这七件最终字节并交独立终审；当前仅 READY_FOR_REVIEW（未 commit/push/gate、未自签 ACCEPTED）。CR-12 回执自列警告留待 lead 裁决，未改 check-return 规则。
- **R4**：lead 审阅 fixture 增量（四路径），确认产品源码/行为零改动、31 条断言保留后，在真实 main 上冻结新字节并**自行重跑官方 gate**（此前 runId 84300a77 已失败，本 builder 未重跑）；冻结后按新 HEAD 重跑 check-return，因工作树未提交，需确认 R4 增量按已提交差异通过。
- **R4**：裁决 base S 在本谱系的 14 条 E1 CR-12 错误是否按“适当形式基 M4”处理；本 builder 未扩声明、未改规则，仅如实披露两种结果。
- **R4**：审阅真人是否需要在其它非 macOS 临时目录语义（Windows/其它 UNIX tmp 位置）补跑该夹具测试；本片仅在 macOS 默认 `/tmp → /private/tmp` 与规范私有 temp 下验证。

## 需要决定

无

## 经验系统交付检查

- `OP-006`（operator）：已采纳，逐项核对 `doc_impact.update`、七件实际变更、manifest 与最终字节/摘要；本轮继续以“声明↔实际”对账 C7/C8 计数更正。
- `L-002`（project）：部分采纳，以正反行为测试锁住会红/不会红并用 UNKNOWN/HELD 保守状态；不照搬共享纯函数与格式 warning 做法。
- 拒绝 `OP-002`（operator，成本 warning）：本片是发送前硬闸与受控报错，不新增非阻断 warning，不直接适用。
- R4 复核：沿用上述三项判断，未新增三源检索；fixture 路径规范化属一次性测试可移植性整改，不构成可推广的新经验项，不写账本、不改 `docs/kit`。本次新增经验：无新增。

## 本次发现

无新增

## 建议

无
