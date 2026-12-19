# PF-DSH-ACK-01 · 验证与原件索引

## 本轮唯一真实运行

- 命令（cwd=`H=E/.scratch/harness`；使用实际 `/usr/local/bin/node` v24.14.1）：`env -i PATH=/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin HOME=$W/home TMPDIR=$W/tmp FLOW_HOME=$W/flow GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_TERMINAL_PROMPT=0 LANG=C.UTF-8 node run-c7.mjs`，stdout/stderr 重定向到 `W/log/run.stdout` / `run.stderr`，退出码存 `run.exit`；`W=E/.scratch`。无额外 NODE_OPTIONS、无外部模块启动器；DSH/PF 子进程环境由 run-c7 按 isolations 所述再显式设定。
- 外层时钟：`run.start=2026-12-19T19:21:02Z`，`run.end=2026-12-19T19:21:32Z`（30s 墙钟，含最终取证与输出写盘）；`run.exit=0`，`run.stderr` 0 字节。脚本内部 RESULT 时段 2026-12-19T19:21:03.021Z–2026-12-19T19:21:24.922Z（21,901ms），本轮正好一次；之后未重跑或再启动真实 harness。
- 关键输出（`log/run.stdout` 与 `R/RESULT.json`）：`runId=run-202612191921030-3bd974`、`status=all_checks_passed`、`ok=true`、`checks.total=276,passed=276,failed=0`、`failedNames=[]`、`warnings=[]`、`errors={runError:null,postflightError:null,fatal:null}`。场景 checks：A 105/105，B 57/57，C 59/59，probes 23/23（均在 `R/RESULT.json#/scenarios/<name>`；另见各 `scenario.json#/status`）。
- 读数：逐单终态/时钟/计数见 `positive.md` 和 `R/scenarios/{A,B,C,probes}/scenario.json`；逐宿主见 `isolation.md` 和 `R/hosts/*.json`；预期失败和边界 `negative.md`；适配 `adaptation.md`。

## 离线定向验证（隔离 S 快照，不写共享状态）

补充 01 节流：负责人约每 6 小时最多一次全量检查；上一次全量完成 2026-12-20 02:07 CST，下一约 08:07 CST，本窗 03:20–04:05 CST 未到期，**本窗未执行 `npm run check`**。因此以下仅为书指定的 M3 定向测试和一个安全 typecheck，不称为全量或全套通过。

准备：用 `git archive S` 将 `S=2054f42019b688ba3e06ff8b0572d30ae60844e7` 源展开到 `W/verify-src`，再复制主仓 `node_modules` 到该私有副本（真实独立文件，不写主仓）；新建私有 `W/verify-{home,tmp,flow,npm-cache}`。不加测试、不写共享 npm cache/profile、不联网。两条命令共同环境：`env -i PATH=/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin HOME=W/verify-home TMPDIR=W/verify-tmp FLOW_HOME=W/verify-flow npm_config_cache=W/verify-npm-cache npm_config_offline=true npm_config_update_notifier=false NO_UPDATE_NOTIFIER=1 CI=1 GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_TERMINAL_PROMPT=0 HTTP_PROXY=http://127.0.0.1:9 HTTPS_PROXY=http://127.0.0.1:9 NO_PROXY=127.0.0.1,localhost LANG=C.UTF-8 TZ=UTC`，cwd=`W/verify-src`，日志在 `W/log/offline` 并复制到 `E/raw/offline/`。

| 检验 | 命令 | 起止 / 退出码 | 关键结果 | 原件 |
|---|---|---|---|---|
| M3 定向测试 | `/usr/local/bin/node --test --test-name-pattern='M3' tests/job-journal.test.ts tests/managed-job-cli.test.ts` | 19:23:23Z→19:23:28Z / exit=0 | 7 tests、7 pass、0 fail、0 skipped、0 cancelled；duration_ms=4321.629666；stdout 15 行 | `E/raw/offline/m3.meta`、m3.stdout、m3.stderr（0字节） |
| 类型检查（非全量） | `/usr/local/bin/npm run typecheck`（即 `tsc --noEmit`） | 19:23:30Z→19:23:33Z / exit=0 | 无诊断；stdout 4 行；stderr 0 字节 | `E/raw/offline/typecheck.{meta,stdout,stderr}` |

M3 七项逐条见 `E/raw/offline/m3.stdout`：ack loss / reconnect redelivery / duplicate ack；duplicate event append；ack/delivery unknown notification refused without writes；supervisor restart independent process；no named receiver BLOCKED nothing faked；protocol receiver receive→same-eventId ACK / disconnect keeps in_flight；wiring schedules nothing。其与负向边界联系：`tests/job-journal.test.ts:526-573` 的重复 ACK 分支是临时 journal 的既有测试；真实运行 C/probes 只有宿主去重计数，不等于 PF 收到第二份 ACK。

## 原件索引（全相对仓）

- `docs/engineering/evidence/PF-DSH-ACK-01/positive.md`、`negative.md`、`isolation.md`、`adaptation.md`、本文件：由本轮 builder 根据原件编写；`README.md`、`manifest.json`、`harness/`、`run-c7.patch`、`raw/` 同目录交付。
- 脚本唯一运行 R 根：`E/.scratch/harness/evidence/runs/run-202612191921030-3bd974/`；`RESULT.json`/`REPORT.md` 也在 `H/evidence/` 顶层（脚本写同一内容，摘要对外索引），运行原件还包括 `preflight.json`、`postflight.json`、`dsh-profile-creation.json`、`work-scrub.json`、`hosts/*`、`scenarios/<A|B|C|probes>/{scenario.json,cli/,snapshots/,host-snapshots/,pf-files/,ledger/,...}`。七个宿主原始状态目录在 `H/work/run-.../runtime/host-state/{A,B,C,probes-D}/{inbox.json,effects.jsonl}`。只以原文件字节为准，不把摘要替代原件。
- `E/.scratch/log/{launch-plan.md,prestart-check.txt,run.start,run.end,run.exit,run.stdout,run.stderr,copy.completed,harness.adapted.sha256,run-c7.patch}` 和 `offline/` 是 builder 的窗口/命令日志（日志不是在 D 中另造时间；时间取自命令记录）。
- 安全归档 `E/raw/observations.tar`：成员含上述 `log/` 选定日志、脱敏 `harness/evidence/` 分支、`harness/work/.../runtime/host-state/`。**不含** `runtime/dsh`、完整 work、真实 endpoint、未脱敏 patch 或凭据。`E/raw/offline/` 另存离线日志。清单 `manifest.json` 记录了 tar 成员、对应源文件、tar 解出字节数与 SHA-256；实际抽出比对在最终生成/校验时留日志。
- 原始运行仍原位保留在忽略的 `E/.scratch/harness/{evidence,work}/run-...`；未删除失败或成功分支。真实证据仅经过脱敏后的副本进 D；`runtime/dsh` 未读未复制。

## R1 离线重封（不改真实运行，不新增 harness）

- **首轮包装问题**：lead 裁定首轮审计 ACCEPTED 不采纳。Python tarfile 读旧归档为 730 个逻辑成员：641 regular + 89 directory，其中含 365 个 `._*` AppleDouble（全部 163 B）和 5 个 180 B `.git` fixture 指针；原始字节还含 368 个 PAX 扩展头（原始头合计 1,098）。旧 manifest 只列 365 个逻辑成员（276 文件 + 89 目录），目录名带尾 `/` 而旧 tar 头不带。该差异是指纹/成员与 USTAR 资格缺陷，不能算 C3 全等。
- **本轮做法**：只从同一冻结原件和 `.scratch` 及 `ROOT/r1-original/oldD` 旧资料生成 clean USTAR；原始 SHA-256 `82c94b30eb30bc893af47bc5316e37e5aa14e2f668da25cd26d652da31deaf09` / 3,516,928 B 保留仓外；`ROOT=/private/tmp/pf-real-cycle.UOL4YI`，旧 D/F 对象不动。未启动真实 DSH/harness 或新窗口，未联网、未用模型、未跑测试/全量；真实 harness 仍 1 次，原始读数仍 276/276、七宿主、离线 7 pass/0 fail。
- **当前归档**：`E/raw/observations.tar` SHA-256 `f5b980d34fec45714e63a1e6dc638f63b6a53088c6df6b0a9439e5ef9d662978`，2,764,800 B，360 个物理头（271 regular typeflag `0`、89 directory typeflag `5`），单头 POSIX USTAR（magic `ustar\0`、version `00`），无 PAX/GNU、`._*`、`.DS_Store`、`.git`、链接/设备、重复/绝对/穿越；uid/gid 0、uname/gname 空、mtime 0、文件 mode 0644、目录 0755。`manifest.json.members` 按物理顺序逐一列成员、类型、模式、bytes、SHA、源路径，目录 `bytes=0,sha256=null`。
- **独立核对**：自写 raw parser 逐头校验 checksum、USTAR magic/version、prefix/name、typeflag、mode/uid/gid/mtime/size/payload；reparse tarfile 第二解析器；默认 `/usr/bin/tar -tf` 的 360 行与 manifest 的 member_path/顺序全等（目录尾 `/` 与 raw name 一致）。271 个常规文件 payload 与旧 tar 抽出的字节、旧 manifest SHA、`.scratch` 源字节三者相等；89 目录核实为真实目录且顺序先目录后内容。双向全等、无缺失/额外/重复/字节/哈希/模式错误。校验日志在仓外 `ROOT/builder-logs/R1-*.json|txt`。
- **排除与影响**：365 AppleDouble（163 B）与 368 PAX 是旧 bsdtar 包装/扩展元数据，全部不进 clean tar；365 个 sidecar 从未列入旧 manifest。5 个 `.git` fixture 指针从 tar/members 排除，但 harness 不改原件、均在顶层 `excluded_members` 记原路径/bytes/SHA/source/原因，在 `.scratch` 和仓外旧 D 归档保留，故不删除失败、不丢可核原件；业务结果不依赖这 5 个 gitdir 指针。`manifest.json.files` 更新了被修改包装说明与当前 tar/READOUT 的哈希，未把 manifest 纳入 tar 自身；`repackaging` 记录旧/新 SHA、旧 manifest SHA、旧 D/F、排除计数和 0 次重跑。新的 D2/F2 为 S 起的新提交，最终 OID 在新回执/仓外日志。

## 未验证与不外推

1. **未运行全量 `npm run check`、`npm test` 全套**：按补充 01 的检查节流，仅 M3 定向 7 项与 typecheck；不能写“全量通过”。上一次全量约 02:07 CST 已完成/下次约 08:07 CST 是负责人告知并写入 `prestart-check.txt` 的查时而本任务未重测的工具日历，不作为本轮测试结果。
2. 未做独立 auditor 复核、reviewer/gate、正式验收；不能写 ACCEPTED、不能称关闭 M3。D/F 是本 builder 的本地交付提交，不是 gate 或发布。无产品修复/合入主仓/推送/merge/amend。
3. 未验证生产 DSH 订阅、真实用户模型、真实凭据、共享 DSH profile 或当前 GUI；未测试外网/非 loopback、TLS、代理真实连通性。只验证本地真实安装 DSH + 私有 profile + loopback/失败关闭代理；无 HTTP 原始报文捕获，未把脱敏日志冒充原始包。
4. 未验证并发/多实例、竞争条件、取消、进程外力 kill、断电/崩溃一致性/持久化损坏、磁盘满、长时运行/恢复度；只验证一次受控 SIGTERM + 重启，及已配置的 fault event。无跨进程时钟同步推断；两边的时刻按各自记录。
5. 未验证 macOS 之外平台、其它 DSH profile/版本/插件组合、HTTP 畸形/非法/异常输入、认证攻击、负载/性能。路由范围限于 A/B/C/probes 已列数据；未观测行为不能写“排除”。
6. 密钥扫描是扫描时覆盖到的字面量/模式并 pass；不是永不泄漏保证。DSH 自用 runtime/dsh 保留原位且未读未复制；无法从本轮证明该安装不存在任何后台遥测或未来写入。
7. 具体失败停止位置与“不重跑”见 `negative.md`；顶层脚本通过不等于每一条预期失败命令都 exit 0。

R1 的本地提交后工作区/残留复核和 check-return 结果由新回执 `docs/engineering/tasks/交付-PF-DSH-ACK-01.md` 的验证段及 `ROOT/builder-logs/` 记载；本文件不在提交后倒写哈希或 D2/F2 OID。首轮回执仍保存在旧 F 对象和仓外 r1-original，不是本轮回执。
