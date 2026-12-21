---
title: 交付记录 · PF-CALIBRATION-GATE-01
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder
last_verified: 2026-12-21
verified_against: e1a68b13f1fd03f93ce7ade2f235618f6e271cd4
---

# 交付记录 · PF-CALIBRATION-GATE-01

## 一句话结果

在仅离线施工边界内完成 DeepSeek 单次校准的发送前 BigInt 预算闸（`src/core/deepseek-calibration-gate.ts`）、可信本地持久账本与跨进程独占锁（`src/core/deepseek-calibration-ledger.ts`）、独立 HTTPS 单次传输 CLI（`scripts/deepseek-calibration.ts`）、离线合成测试套（`tests/deepseek-calibration-gate.test.ts`）及实证清单，取得先红后绿与静态检查通过；真实 `--live` 联网与真实计费/档位事实留待人工复核且未验证。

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
| C1 | PASS (offline) | 仅新增七件、零新增 npm 依赖、仅 Node 24 内置模块；`gate`/`ledger`/`script` 无耦合；`import`/默认/`--dry-run`/`--status`/无效参数零取钥、零网络、零写；仅 `--live` 且合法 `PF_CALIBRATION_DEEPSEEK_API_KEY` 才进入编排。见 `docs/engineering/evidence/PF-CALIBRATION-GATE-01/checks.txt` SECTION C1。 |
| C2 | PASS (offline) | 锁定 `PF-CALIBRATION-GATE-01`、`phase3`、`deepseek` / `official-text` / `deepseek-flash`、`500000000 u`、`max_tokens=16`、`maxRequests=1`、`retry=0`、固定 endpoint 与摘要；`resolveOsUserPrivateRoot()` 仅认 `os.userInfo().homedir`，忽略 `cwd`/`HOME`/`FLOW_HOME`；无 `init`/`reset` 入口；锁内全链与固定策略重验拒篡改/重排/重复键/提额改价。见 `checks.txt` SECTION C2。 |
| C3 | PASS (offline) | 全 BigInt 与规范无符号十进制字符串；词法拒 `-0`、负数、小数、指数、非有限、超界、类型混淆及超长输入；纯算术验证 `C=499387200 + 612800 == 500000000` 等额放行（余 `0`）、多冻结项及超安全整数乘积；一次状态机与纯算术分离。见 `checks.txt` SECTION C3。 |
| C4 | PASS (offline) | 锁定 `DS-TEXT-20261221` SHA-256 `c6d16c2e547d00dd07afa29ec566e606829c0b89e0667f587529324d36bb9b7b` 与 Flash `H/M/O` 单价；`3000*200 + 16*800 = 612800 u`；逐项撤销上界、变价、过期、隐藏重发、未知费用或仅旧夹具均在 transport 前阻断。见 `checks.txt` SECTION C4。 |
| C5 | PASS (offline) | 逐级校验祖先 owner（仅当前 euid 或 uid 0 且禁非 root sticky 可写）与私有目录 `0700`/文件 `0600`/`nlink===1`/禁符号链接/禁身份漂移；跨进程原子 `O_EXCL` 锁不盲删旧锁；同目录排他临时文件+完整写+`fsync`+`rename`+目录 `fsync`+回读验摘要；4 独立 Node 子进程屏障竞跑及短写/同步/rename/半写注入均最多发送 1 次且不退不清空旧账。见 `checks.txt` SECTION C5。 |
| C6 | PASS (offline) | transport 前先原子提交 `slot.consumed` 与 `000002.json` (`HELD`, `612800 u`) 并回读验真；假传输钩子内独立 `--status` 读者实测已落盘；发送中、`SETTLED`、`UNKNOWN_HELD` 下重放同 `requestId`/同 `attemptId`/全新组合均拒发（累计 POST `<= 1`）；前置失败不占款，传输后异常保留 `HELD`/`UNKNOWN_HELD` 不退款。见 `checks.txt` SECTION C6。 |
| C7 | PASS (offline) | 仅向 `https://api.deepseek.com/chat/completions` 发一次非流式短探针 POST（真实入口无测试 override）；边界守卫覆盖 `3xx`、`101` upgrade、`400`/`429`/`500`、断流、空体、超 16 KiB 头、超 64 KiB 体、15s 全程超时、取消及迟到事件，失败均转 `UNKNOWN_HELD` 冻结 `612800 u` 且无第 2 次请求。见 `checks.txt` SECTION C7。 |
| C8 | PASS (offline) | 严格 JSON 扫描拒重复键、嵌套伪造 `usage`、非规范数值 lexeme、`Wc`/未知桶、`H+M != prompt_tokens`、`prompt+completion != total`、`reasoning_tokens > completion_tokens`、模型不符、流式 chunk 或无有效终态；显式全零与 `reasoning == completion_tokens` 通过；缺失/自报/跨档时段证明保留 `UNKNOWN_HELD`（`612800 u`）。见 `checks.txt` SECTION C8。 |
| C9 | PASS (offline) | 保留原预留 `612800 u`；仅在有效 usage 与受信任单档证明同时成立且 `000003.json` 原子持久成功后结算；`A<=reserve` 释放差额但不恢复请求名额；`A>reserve` 写 `OVER_RESERVED`（真实 `A`、差额及 `exceedsCampaignLimit`）永久停发且不报可用余额；终态写失败与重复终态均不二扣不退款。见 `checks.txt` SECTION C9。 |
| C10 | PASS (offline) | 持久关联 `requestSha256`、`responseSha256`、白名单 `usage`、允许表过滤后的 `reportedModel`（明示不证明实际 served model）；`--status` 只读重验并安全报错损坏状态；用合成哨兵污染 key/meta/model/error/body 扫描输出与全部持久文件为零泄漏。见 `checks.txt` SECTION C10。 |
| C11 | PASS (offline) | 先在旧 `compare` 等额拒绝上取得真实 RED（exit 1），移除全部旧夹具依赖后以同命令 `node --test tests/deepseek-calibration-gate.test.ts` 两次 GREEN（均 exit 0），并通过 `npm run typecheck`、`npm run docs:check` 与 `check-return`。见 `checks.txt` SECTION C11 及 `docs/engineering/evidence/PF-CALIBRATION-GATE-01/manifest.json`。 |

## 验证证据

1. **先红（First-Red）**：临时在 `tests/deepseek-calibration-gate.test.ts` 中只读导入旧夹具 `compare`/`reserve` 校验 `C=499387200 + 612800 == 500000000` 新等额放行契约：
   - 命令：`node --test tests/deepseek-calibration-gate.test.ts`
   - 退出码：`exit 1`（14 tests: 13 pass, 1 fail；断言 `'STOP' !== 'BELOW'`，旧 `compare` 返回 `STOP/EQUAL`）
   - 原始输出摘要：
```text
✖ C3 exact equality C=499387200 + reserve=612800 <= 500000000 must authorize with 0 remaining (1.488334ms)
  AssertionError [ERR_ASSERTION]: New calibration gate requires equality (499387200 + 612800 == 500000000) to be authorized, but legacy compare returned STOP/EQUAL
ℹ tests 14
ℹ pass 13
ℹ fail 1
```
2. **移除旧夹具并实现新等额语义后双绿（Post-Green Run 1 & Run 2）**：
   - 命令：`node --test tests/deepseek-calibration-gate.test.ts`
   - Run 1 退出码：`exit 0`（14/14 pass, 0 fail, 0 skipped, `2097.535583ms`，SHA-256 `0746d085673ed1072d4f399da9dbd8c9fd01ebd069491ba39cc19efbcc32f8ca`）
   - Run 2 退出码：`exit 0`（14/14 pass, 0 fail, 0 skipped, `2134.620625ms`，SHA-256 `3cfd92546821549ef502446c86e1477f3762bc3c5ea633e5dd27e0368710e591`）
3. **分项判据 C1–C10 回归**：
   - `node --test --test-name-pattern="^C1 " tests/deepseek-calibration-gate.test.ts` -> `exit 0`（2 pass）
   - `node --test --test-name-pattern="^C2 " tests/deepseek-calibration-gate.test.ts` -> `exit 0`（1 pass）
   - `node --test --test-name-pattern="^C3 " tests/deepseek-calibration-gate.test.ts` -> `exit 0`（2 pass）
   - `node --test --test-name-pattern="^C4 " tests/deepseek-calibration-gate.test.ts` -> `exit 0`（1 pass）
   - `node --test --test-name-pattern="^C5 " tests/deepseek-calibration-gate.test.ts` -> `exit 0`（3 pass）
   - `node --test --test-name-pattern="^C6 " tests/deepseek-calibration-gate.test.ts` -> `exit 0`（1 pass）
   - `node --test --test-name-pattern="^C7 " tests/deepseek-calibration-gate.test.ts` -> `exit 0`（1 pass）
   - `node --test --test-name-pattern="^C8 " tests/deepseek-calibration-gate.test.ts` -> `exit 0`（1 pass）
   - `node --test --test-name-pattern="^C9 " tests/deepseek-calibration-gate.test.ts` -> `exit 0`（1 pass）
   - `node --test --test-name-pattern="^C10 " tests/deepseek-calibration-gate.test.ts` -> `exit 0`（1 pass）
4. **静态与文档校验**：
   - `npm run typecheck` -> `exit 0`
   - `npm run docs:check` -> `exit 0`（`文档校验通过（启动包 v4.6，工具 0.1.0）。`）
   - `./node_modules/.bin/tsc --ignoreConfig --noEmit --target ES2023 --module nodenext --moduleResolution nodenext --strict --noUnusedLocals --noUnusedParameters --allowImportingTsExtensions --verbatimModuleSyntax --erasableSyntaxOnly --skipLibCheck --types node scripts/deepseek-calibration.ts` -> `exit 0`
5. **回执自检（check-return）**：
   - 命令：`node src/cli.ts check-return --task=docs/engineering/tasks/PF-CALIBRATION-GATE-01.task.json --receipt=docs/engineering/tasks/交付-PF-CALIBRATION-GATE-01.md --base=e1a68b13f1fd03f93ce7ade2f235618f6e271cd4 --json`
   - 退出码：`exit 0`（`ok: true`, `errors: 0`, `warnings: 1`；唯一 warning 为 `CR-12` 因在 `## 变更文件` 如实列出回执自身，stderr 为空）。
   - 关键输出：`{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":1},"findings":[{"rule":"CR-12","severity":"warning","message":"declared in ## 变更文件 but not actually changed: \`docs/engineering/tasks/交付-PF-CALIBRATION-GATE-01.md\`",...}]}`
6. **最终工件哈希（与 `manifest.json` 一致）**：
   - `src/core/deepseek-calibration-ledger.ts`: `2a16bd57f29fcd07fd4035e7bae0a44826849a10ba76831086ef4ebe3b64e7ff`（`67796` bytes）
   - `src/core/deepseek-calibration-gate.ts`: `82ff993eb5a380eb5d73f2dda2017c9e71c1f48510adc8c409b7f92653ceceda`（`44257` bytes）
   - `scripts/deepseek-calibration.ts`: `47d448bc64df28a17ea59def9ef3fc36d5ab4392a5d39cabb07111605618b813`（`7538` bytes）
   - `tests/deepseek-calibration-gate.test.ts`: `44075df16a664de6254132104cb602ae319bab18a857ad40b48013b54d206c18`（`65715` bytes）
   - `docs/engineering/evidence/PF-CALIBRATION-GATE-01/checks.txt`: `a9d9045e061c1ec4a759d58ea6cba920a20cbbc5bbb2afb7a7f14359d1d2cbf5`（`17318` bytes）
7. **未跑检查**：全仓 `npm test` 与 `gate` 按 C11 要求未执行。

## 未验证

- 真实 `--live` 对 `https://api.deepseek.com/chat/completions` 的 TLS 握手、证书校验、网络超时/断流及真实 HTTPS 响应包（仅通过进程内低层假传输与接口契约测试验证）。
- 真实 DeepSeek `DS-TEXT-20261221` 现行价格、北京时间节假日/峰谷档位归属、实际 served model 身份、真实账户余额上限、真实账户级尾费或上游重试计费。
- 真实用户目录 `~/.pf-calibration-gate/PF-CALIBRATION-GATE-01` 预置部署与真实 `PF_CALIBRATION_DEEPSEEK_API_KEY` 鉴权。
- 非可信本机边界外的平台限制（手动删库、整盘回滚、修改源码、其他主机或客户端直连）。
- 全仓测试（`npm test`）、`gate` 以及独立只读审计（`auditor` / `lead`）。

## 自决记录

- 在 `src/core/deepseek-calibration-ledger.ts` 仅提供读取、校验、锁定、预留（`slot.consumed` + `HELD`）与终态提交（`SETTLED` / `OVER_RESERVED` / `UNKNOWN_HELD`），不在运行代码或 CLI 暴露 `init`/`reset`/bootstrap 逻辑，由预置布局/离线测试夹具自行写入初始 `policy.json`/`boundary-proof.json`/`000001.json` | 原因：严格满足 C2“正常入口无 init/reset”与“无测试逃生口” | 影响：真实执行前需由授权操作者在 OS 用户私有根预置策略、边界证明与创世记录。
- 在 `scripts/deepseek-calibration.ts` 的 `resolveOsUserPrivateRoot()` 使用 `os.userInfo().homedir` 而非 `process.env.HOME`/`FLOW_HOME` | 原因：满足 C2“只认 OS 用户固定私有根，改 cwd/HOME/env 不能开新额度” | 影响：离线自动化测试通过 `gate.runCalibrationCommand({ privateRoot })` 在私有 `TMPDIR` 运行完整状态机，不对真实 `/Users` 目录进行任何读取。
- 将 `src/core/deepseek-calibration-ledger.ts` 与 `src/core/deepseek-calibration-gate.ts` 的外部 `io` 与 `transport` 抽象为标准依赖注入接口，而在 `scripts/deepseek-calibration.ts` 真实入口固化默认 `node:fs` 与 `node:https`（无环境变量或 CLI override） | 原因：同时满足 C5  syscall 故障注入、C7 底层假传输注入与“真实入口绝无测试 override” | 影响：离线行为测试可完整覆盖短写/fsync/rename/超时/错包，同时真实脚本无旁路。
- `parseAndValidateApiResponse` 对非 `deepseek-flash` 的自报 `model` 仅记录安全占位 `'<unrecognized>'` 而非原始字符串 | 原因：防止 C10 合成哨兵通过 `model` 字段泄漏进账本、状态输出或异常 | 影响：原始响应完整内容仍可通过 `responseSha256` 进行密码学核验。

## 需要人工复核

- 确认真实部署前在 OS 用户固定私有根 `~/.pf-calibration-gate/PF-CALIBRATION-GATE-01` 的预置 `policy.json`（含 `ownerUid`）、`boundary-proof.json` 与 `events/000001.json` 创世记录的授权签发流程。
- 确认 `DS-TEXT-20261221` 现行有效价格、峰谷日历/节假日归属、账户尾费与服务条款，再决定是否解除真实 `--live` 阻断；当前离线默认无真实单档时段证据时，即使返回合法 usage 也会安全保持 `UNKNOWN_HELD`（`612800 u` 冻结）。
- 独立只读审计（`auditor` / `lead`）核验七件新增文件的最终字节、SHA-256 与本回执声明一致性。

## 需要决定

无

## 经验系统交付检查

- 检索命中与采纳：
  1. `OP-006`（operator，命中 tag `回执`）：已采纳。将任务包 `doc_impact.update`（`checks.txt` 与 `manifest.json`）与 `## 变更文件` 七件、`manifest.json` 文件清单及实际未跟踪新增范围逐项交叉核对。
  2. `L-002`（project，命中 tag `回执`）：部分采纳。采纳“unknown / held 永不当作可用余额或成功账单”及“正反行为用例同时锁住会红/不会红”；未照搬共享纯函数或非阻断格式 warning 做法，本片状态机、硬闸与固定策略由独立合同实现。
- 拒绝条目及理由：
  - `OP-002`（operator，命中 tag `成本`）：针对新增非阻断 warning 的 stderr 透传消费者；本片为发送前硬闸、只读状态与受控报错，不新增非阻断 warning，故不适用并拒绝。
- 本次新增经验：无新增。

## 本次发现

无新增

## 建议

无
