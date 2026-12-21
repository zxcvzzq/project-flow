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

R2 隔离返修在 `impl-r2/repo` 完成：针对独立审计的 8 项 P1 与 5 项 P2 全部实现根因修复并各加真实行为回归，先在 F2 源上取得真实 RED（exit 1，30 tests/24 fail，零 import 错误），最终源同命令双 GREEN（exit 0，均 30/30），typecheck、docs:check、P1/P2 命名分组与 check-return 通过；仅改原七路径并保持未提交，真实 `--live`、真实凭据、真实网络与付费仍未执行，状态 READY_FOR_REVIEW（未自签 ACCEPTED/PASS）。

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
| C1 | PASS (offline) | 仅七路径、零新增依赖；默认/dry-run/status/非法参数零取钥、零网络、零写；坏钥与混合旗标经注入 runner 验证零发送，无测试进程启动真实 `--live`。生产根与生产 HTTPS 传输绑定，任何替换根/I/O/时钟的装配必须注入合成传输（`P1-06`）。见 checks.txt C1 与 R2 P1-06/P2-04。 |
| C2 | PASS (offline) | 固定 campaign/phase/provider/channel/model/500000000 u/max_tokens=16/maxRequests=1/retry=0/endpoint/快照与单价不变；OS 用户固定根；policySha256 绑定原始磁盘字节，换行重序列化即 GENESIS 失败（`P2-03`）；闭合字段集与哈希链每次重验。见 checks.txt C2。 |
| C3 | PASS (offline) | 全 BigInt、规范无符号十进制、等额 499387200+612800=500000000 余 0 放行、多冻结/超安全整数/负零/指数/非有限等拒绝；纯算术与一次性状态机分离。见 checks.txt C3。 |
| C4 | PASS (offline) | 3000×200+16×800=612800 u；撤销上界/变价/过期/隐藏重发/未知收费/旧夹具均阻断；档位声明的 uncertainty 区间必须覆盖观测尝试与整段请求窗口，过期/跨档/无限不确定声明零发送零占用（`P1-01`）。见 checks.txt C4。 |
| C5 | PASS (offline) | 祖先/目录/文件信任、0700/0600/nlink=1、禁符号链接与硬链接、O_EXCL 锁、原子写+fsync+rename+fsync 目录+回读；故障注入与多进程竞态保持安全。终态新增独立持久化 `terminal.confirm` 绑定事件摘要，缺件/丢尾/篡改一律 fail-closed（`P1-02`）；受信读按 maxBytes+1 有界（`P2-05`）。见 checks.txt C5。 |
| C6 | PASS (offline) | transport 前落盘 slot.consumed+HELD 612800 u；重放与发送中/已结/未知均不额外发送；发送前立即重验边界与档位覆盖，时钟跳变即 PRE_TRANSPORT 失败且保留 HELD（`P1-05`）；失败不退款。见 checks.txt C6。 |
| C7 | PASS (offline) | 固定字节字面量用book原文108字节、SHA-256 `a3b85d02…`（`P1-04`），单次 POST、固定 origin/443/path、证书校验、无重定向/代理/升级/重试；在真实 HTTPS 回调边界校验 content-/transfer-encoding，矛盾或不支持的封装在解析前冻结（`P1-07`）。见 checks.txt C7。 |
| C8 | PASS (offline) | 严格闭合响应与 usage、prompt=hit+miss、total=prompt+completion、reasoning⊆completion、仅 H/M/O 各一次；响应 created 须在观测尝试±300s 容差内，远处过去/未来值保留全额 UNKNOWN_HELD（`P1-08`）。136 类畸形仍保守冻结。见 checks.txt C8。 |
| C9 | PASS (offline) | A=H×h+M×m+O×o，A≤预留仅释放差额、名额不恢复；可靠 A>预留记 OVER_RESERVED 真实 A/差额/破限并永久停发；P/Q 越界独立于 A 判定并永久封停（`P1-03`）；重复终态不二扣不退款。见 checks.txt C9。 |
| C10 | PASS (offline) | status 双读稳定快照，争用显式退出 1 且 canSend=false（`P2-01`）；截断前缀仅记 responsePrefixSha256+字节数+responseComplete=false，绝不冒充完整摘要，并暴露 requestId/attemptId/观测时间（`P2-02`）；哨兵零泄漏、损坏状态 fail-closed。见 checks.txt C10。 |
| C11 | PASS (offline, READY_FOR_REVIEW) | F2 源上真实 RED（exit 1，30 tests/6 pass/24 fail，零 import/语法错误）；最终源同命令双 GREEN（exit 0，30/30）；P1 组 8/8、P2 组 4/4；typecheck、docs:check、check-return（errors 0、warnings 1，仅 CR-12 自列）通过。见 checks.txt C11 与 manifest.json。 |

## 验证证据

1. **RED（旧 F2 源 + 最终测试）**：隔离 fixture `ROOT/impl-r2/tmp/red-fixture`，F2 三源字节/SHA 与审计报告一致（gate `28a76189…`、ledger `730825b3…`、script `0ad743cb…`），测试 `f81d3a07…`。命令 `node --test tests/deepseek-calibration-gate.test.ts` → `exit 1`，`30 tests / 6 pass / 24 fail`，stdout 23048 bytes SHA-256 `8054ca9a4b89aa744d991e344a4f24fcfa42d02309c4ab9428e3f9b50423de4c`，stderr 0。零 `ERR_MODULE_NOT_FOUND`/`SyntaxError`/`is not a function`；八项 P1 回归与 P2-01/P2-02 均为行为性断言失败。P2-03/P2-05 在 F2 上因 fixture genesis 已不同 / F2 读后大小复查而通过，如实披露。原始：`impl-r2/tmp/logs/red-raw.out`。
2. **双 GREEN（同命令）**：Run1 `exit 0`，`30/30`，stdout 3508 bytes SHA-256 `d447c84d855935884a3f3b43e947fa5bb4c4102dc01f066b35281f3951e1d473`；Run2 `exit 0`，`30/30`，stdout 3516 bytes SHA-256 `d430df8413e9c8d5724804ecdadd5762bd9832a28c7ed27e7706521828b4c69f`；stderr 均 0。原始：`impl-r2/tmp/logs/green1.out`、`green2.out`。
3. **命名分组**：`--test-name-pattern="R2 P1-"` → `exit 0`，8/8（stdout 858 bytes SHA-256 `69c7245ecf2f74bf69785b04daeecd6f474e276ed206a6e951dfe8d853b4b36e`）；`"R2 P2-"` → `exit 0`，4/4（stdout 453 bytes SHA-256 `93acb98ceae3ee7e76fa677e14423dd7a2252173155c5662192fcde5b43f32e6`）。
4. **静态与文档**：`npm run typecheck` → `exit 0`（stdout 48 bytes SHA-256 `a49c5e2592f30dbe130a4a477f1c1ebc4be43978f9c02d548bf255b715a5c024`）；`npm run docs:check` → `exit 0`（stdout 121 bytes SHA-256 `bde2c7b4683dcac51a49250bbb221463c343833faa8a44b2e68a24fd88516880`）。
5. **回执自检**：`check-return --base=e1a68b13f1fd03f93ce7ade2f235618f6e271cd4 --json` → `exit 0`、`ok:true`、`errors:0`、`warnings:1`，唯一 warning 为 CR-12（回执自列）。原始 JSON 与摘要见 `manifest.json` 的 `criteriaEvidence.C11.checkReturn`。
6. **未执行**：未运行全仓 `npm test`、未运行 `gate`、未 commit/push；按派单只交付 READY_FOR_REVIEW。
7. **最终工件字节/SHA-256**：
   - `src/core/deepseek-calibration-ledger.ts`：`77333` bytes，`b4dcf2b2d8afe5abbce00ba9865542bc818293232c932243d1a618ba18d37344`
   - `src/core/deepseek-calibration-gate.ts`：`64326` bytes，`a3b4a4ea2240aa3ce9e7655402d567e6f3012eab828c867a38a567a90bf0a66b`
   - `scripts/deepseek-calibration.ts`：`16737` bytes，`ef225b9f1ee9756664f029205ec2a85d94f12526ec654d5b02c52ad8360e9c93`
   - `tests/deepseek-calibration-gate.test.ts`：`115063` bytes，`f81d3a07a39429548dab2147e04f540b80ae1d547718ef2bbb4153f60333933e`
   - checks.txt/manifest.json/回执：自引用省略，见 manifest 与冻结后独立校验。

## 未验证

- 真实 `--live` 对 `https://api.deepseek.com/chat/completions` 的 TLS 握手、证书校验、真实 key 鉴权、真实 HTTPS 响应与网络超时/断流；仅用离线 fake transport 与隔离私有临时根，零真实凭据/网络/付费。
- `tier-evidence.json` 是操作者声明，不是密码学证明、签名或独立校验；真实价格、峰谷/节假日归属、时钟误差、账户余额、尾费与上游重试计费、实际 served model 未独立验证；档位声明仍需人工签发治理。
- 响应 created 的 300s 容差是本地保守约定，不代表供应商时钟准确；超过容差即全额冻结待人工核账。
- 终态确认标记 `terminal.confirm` 的抗掉电能力依赖本机文件系统与 fsync 语义；真实断电硬件行为、同 uid 恶意并发换路径、其他主机/客户端直连与手动删库/整盘回滚不在本片保证范围。
- 全仓 `npm test`、`gate`、commit/push 与独立只读终审未由本 builder 执行；等待 lead 冻结与独立审计。

## 自决记录

- 固定请求改为 pin book 原文 108 字节字面量（独立硬编码断言），不再由对象 JSON.stringify 派生：原因 P1-04 指出实现多出 temperature、改 prompt 与字段顺序，摘要与授权请求不一致 | 影响：任何 prompt/温度/顺序漂移都会拆散预留与发送复用并破坏 policy 摘要校验。
- 档位声明绑定观测时钟：预留前校验 uncertainty 区间覆盖观测时刻+15s 请求窗口，发送前再验，完成后重验观测区间与响应 created 容差；覆盖丢失即冻结/UNKNOWN 不退款 | 原因 P1-01/P1-05/P1-08 均因"声明自身分类通过"而错误按价结算 | 影响：仍是操作者声明的信任边界，不证明供应商行为；陈旧/跳变/伪造时间都保守冻结。
- 终态新增独立 `terminal.confirm` 绑定事件摘要，读时双事实对账；P/Q 越界独立于 A 判定并写入 OVER_RESERVED.pqBoundViolation | 原因 P1-02 单事件可见即误报 SETTLED、丢尾后 overage 降级；P1-03 只看 A 放过 P/Q 越界 | 影响：缺件/丢尾/篡改一律 fail-closed 或永久停发，绝不回落可用余额。
- 合成装配（替换根/I/O/时钟/ID/超时）必须注入合成传输，生产构造器不导出；真实 HTTPS 回调校验内容/传输编码；测试子系统根与传输同一装配 | 原因 P1-06/P1-07 可绕过根隔离并接受矛盾信封 | 影响：CLI 仍为固定 OS 根+生产传输，测试无法选择生产传输。
- 测试时间基准与响应 created 统一为 10:00 北京（peak）与 20:00 北京（offpeak），窗口放宽到 60 秒以容纳 15s 请求；修正旧用例对请求摘要的过时假设 | 原因绑定观测后旧常量不再自洽，且书证请求字面量已变 | 影响：旧假设由合同纠正，不反向放宽闸。

## 需要人工复核

- 复核 `tier-evidence.json` 治理/签发流程：它只是声明，不能替代真实价格、时钟、日历、账户与尾费核验；真实 live 仍关闭，由人类决定是否解除。
- 独立核验 `DS-TEXT-20261221` 现行价格、峰谷/节假日、时钟误差、账户余额/尾费与实际 served model；本 builder 全程零真实网络、零密钥、零付费。
- lead 审阅后冻结这七件最终字节并交独立终审；当前仅 READY_FOR_REVIEW（未 commit/push/gate、未自签 ACCEPTED）。

## 需要决定

无

## 经验系统交付检查

- `OP-006`（operator）：已采纳，逐项核对 `doc_impact.update`、七件实际变更、manifest 与最终字节/摘要。
- `L-002`（project）：部分采纳，以正反行为测试锁住会红/不会红并用 UNKNOWN/HELD 保守状态；不照搬共享纯函数与格式 warning 做法。
- 拒绝 `OP-002`（operator，成本 warning）：本片是发送前硬闸与受控报错，不新增非阻断 warning，不直接适用。
- 本次新增经验：无新增。

## 本次发现

无新增

## 建议

无
