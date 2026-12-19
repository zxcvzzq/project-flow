# PF-DSH-ACK-01 · 隔离、次数与清场（C3）

## 时窗、角色与次数

| 项目 | 记录 |
|---|---|
| 角色/执行者 | 唯一 builder `pf-dsh-ack-01-builder`；本会话实际执行全部命令、读取结果、提交 D/F。 |
| 授权窗口 | 2026-12-19T19:20:00Z 至 20:05:00Z（CST 2026-12-20 03:20–04:05），45 分钟硬上限。 |
| 准备：19:20:58Z 的 `log/prestart-check.txt` | HEAD=`2054f42019b688ba3e06ff8b0572d30ae60844e7`、branch=`layout/pf-dsh-ack-01-setup`、status 空；主仓=`1a682b60a2e49841a7cb8d91f397b1dea0b154f6`、branch `main`、仅 `?? HANDOFF.md`；work/evidence 启动前不存在。 |
| 顶层真实 harness 调用数 | **1**。19:21:02Z 启动，19:21:32Z 返回，exit=0、stderr 0 字节（`log/run.start`、`run.end`、`run.exit`、`run.stdout`）。之后未再启动 run-c7 或另起真实宿主。 |
| 脚本内部 run | 一次 `run-202612191921030-3bd974`，`startedAt=2026-12-19T19:21:03.021Z`、`finishedAt=2026-12-19T19:21:24.922Z`、durationMs=21901；status=all_checks_passed，276/276 checks，failed=0，warnings=[]，errors={"runError":null,"postflightError":null,"fatal":null}。 |
| 这一轮的子进程 | 7 个真实 DSH web 宿主进程，全部由该脚本的 A/B/C/probes 流程启动。它们是一次 harness 内顺序运行的子进程，不是七次真实取证。全表见下。 |
| 退出码口径 | 顶层脚本 exit 0 只表示全部脚本 checks 通过；C2 列举的预期失败 CLI/桥仍非零，不得合并计数。 |
| 未并行/未重试 | 无并发独立取证；无失败重试 run-c7；C/B/probes 的重启是同场景中受控、被断言的子步骤，不是重新跑本轮。 |

## 根路径与隔离

隔离根 `ROOT=/private/tmp/pf-real-cycle.UOL4YI`，受测仓 `ROOT/repo`（不是主仓）。本任务全部允许写入仅 `docs/engineering/evidence/PF-DSH-ACK-01/**` 和交付文件；取证运行只落在 `E/.scratch/harness`（被 `git check-ignore` 确认忽略）及私有运行目录。记：

- `E=docs/engineering/evidence/PF-DSH-ACK-01`；`H=E/.scratch/harness`；`HRUN=H/work/run-202612191921030-3bd974/runtime`。
- 顶层调用：`env -i PATH=/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin HOME=E/.scratch/home TMPDIR=E/.scratch/tmp FLOW_HOME=E/.scratch/flow GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_TERMINAL_PROMPT=0 LANG=C.UTF-8 node run-c7.mjs`（cwd=`H`；完整证据在 `log` 的原件）。外层 HOME/TMP/FLOW_HOME 是私有目录；DSH 使用的 HOME/DSH_HOME/DSH_AGENTS_HOME 又由脚本设为 `HRUN/home`、`HRUN/dsh`、`HRUN/agents`。脚本 CLI 环境设 `HOME`/`TMPDIR`/`FLOW_HOME` 为场景私有；PF source 从 `S` 的 git archive/只读源提供（同一提交），产物写 `HRUN/...`。
- 脚本环境：`ELECTRON_RUN_AS_NODE=1`，用实际安装 `/Applications/DSH NEXT.app/Contents/MacOS/DSH NEXT` 的 asar `bin.js`，参数 `--profile pf-c7-receiver --patch HRUN/patches/<host>.patch.yml --no-open --host 127.0.0.1 --port 0`；未使用共享 profile、当前 GUI、外部端口。profile 只先从 shipped `web` 模板在私有 `DSH_HOME` 创建：`dsh-profile-creation.json` 记录退出 0、457ms、四文件与 dump SHA-256；未读/复制私有 `runtime/dsh` 的自用文件或任何凭据。
- 网络边界：宿主和直连桥只连 `127.0.0.1` 动态绑定端口；`HTTP_PROXY/HTTPS_PROXY/ALL_PROXY=http://127.0.0.1:9`，`NO_PROXY=127.0.0.1,localhost,::1`。每个宿主启动后 lsof 的 LISTEN 只列 loopback（见下表）。没有 OS 级网络 namespace/防火墙证明；未发外部网络测试请求，也不把 loopback/代理设置外推为对所有后台行为的绝对保证。
- 执行器边界：B/A 的 `executor-ok.mjs` 是本地夹具（只写最小回执/out.txt）、`executor-auth.mjs` 只 stdout+exit0、`executor-noop.mjs` 只 stdout+exit0；三者无 HTTP/model SDK。未调用真实模型、真实凭据、生产、交易或共享 DSH profile。宿主进程由真实 DSH 启动；未声称验证模型路径。
- 秘密处理：`secretScan` 扫描 251 文件/2325231 字节、比对 14 个秘密，literalHits=[]、patternHits=[]、pass=true。`workScrub` 于 2026-12-19T19:21:24.888Z 对 DSH 自用目录外 256 文件擦除 8 个运行文件（endpoint 与 7 个 patch）中的 token，remainingSecretHits=[]；交付的 hosts/ 与 endpoint 是脱敏副本，不含真实 token。未复制 runtime/dsh（`runtime.dshDir copied/read` 边界见 `RESULT.residuals`）。脱敏不能证明任意副本或系统均无秘密泄漏。

## 逐宿主进程、端口、路径、就绪与停止

表取 `R/hosts/<id>.json` 原件；`R=docs/engineering/evidence/PF-DSH-ACK-01/.scratch/harness/evidence/runs/run-202612191921030-3bd974`，`HRUN` 同上。七个宿主都从就绪行 2 报告 `plugin=pf-c7-host-plugin` 且 pid 与宿主 JSON 的 pid 相同。各宿主 `HOME=HRUN/home`、`DSH_HOME=HRUN/dsh`、`DSH_AGENTS_HOME=HRUN/agents`，profile `pf-c7-receiver`，cwd=`HRUN/work`；完整 stateDir 为 `HRUN/host-state/<A|B|C|probes-D>`。`HRUN` 对应 `H/work/run-202612191921030-3bd974/runtime`。

| host | 场景 | PID | port | stateDir | 就绪证据 | 启动监听（pid 自身） | 停止 | 停止后核验 |
|---|---|---|---|---|---|---|---|---|
| A-host | A | 28657 | 63463 | `HRUN/host-state/A` | 第2行；pid=28657；readyElapsedMs=2485；loadedAt=2026-12-19T19:21:09.140Z；plugin=pf-c7-host-plugin | lsof 仅 127.0.0.1 LISTEN；loopbackOnly=true | 2026-12-19T19:21:10.979Z；SIGTERM exit=0、forcedKill=false、elapsed=190ms | portClosed=true；kill0 alive=false；psAfter exit=1 lines=0；lsofAfter listening=[] |
| B-host-1 | B | 28747 | 63472 | `HRUN/host-state/B` | 第2行；pid=28747；readyElapsedMs=1238；loadedAt=2026-12-19T19:21:13.431Z；plugin=pf-c7-host-plugin | lsof 仅 127.0.0.1 LISTEN；loopbackOnly=true | 2026-12-19T19:21:13.837Z；SIGTERM exit=0、forcedKill=false、elapsed=197ms | portClosed=true；kill0 alive=false；psAfter exit=1 lines=0；lsofAfter listening=[] |
| B-host-2 | B | 28783 | 63478 | `HRUN/host-state/B` | 第2行；pid=28783；readyElapsedMs=1212；loadedAt=2026-12-19T19:21:15.334Z；plugin=pf-c7-host-plugin | lsof 仅 127.0.0.1 LISTEN；loopbackOnly=true | 2026-12-19T19:21:16.207Z；SIGTERM exit=0、forcedKill=false、elapsed=189ms | portClosed=true；kill0 alive=false；psAfter exit=1 lines=0；lsofAfter listening=[] |
| C-host-1 | C | 28856 | 63483 | `HRUN/host-state/C` | 第2行；pid=28856；readyElapsedMs=1261；loadedAt=2026-12-19T19:21:18.252Z；plugin=pf-c7-host-plugin | lsof 仅 127.0.0.1 LISTEN；loopbackOnly=true | 2026-12-19T19:21:19.159Z；SIGTERM exit=0、forcedKill=false、elapsed=196ms | portClosed=true；kill0 alive=false；psAfter exit=1 lines=0；lsofAfter listening=[] |
| C-host-2 | C | 28889 | 63494 | `HRUN/host-state/C` | 第2行；pid=28889；readyElapsedMs=1225；loadedAt=2026-12-19T19:21:20.187Z；plugin=pf-c7-host-plugin | lsof 仅 127.0.0.1 LISTEN；loopbackOnly=true | 2026-12-19T19:21:21.027Z；SIGTERM exit=0、forcedKill=false、elapsed=182ms | portClosed=true；kill0 alive=false；psAfter exit=1 lines=0；lsofAfter listening=[] |
| D-host-1 | probes | 28939 | 63509 | `HRUN/host-state/probes-D` | 第2行；pid=28939；readyElapsedMs=1213；loadedAt=2026-12-19T19:21:22.214Z；plugin=pf-c7-host-plugin | lsof 仅 127.0.0.1 LISTEN；loopbackOnly=true | 2026-12-19T19:21:22.691Z；SIGTERM exit=0、forcedKill=false、elapsed=186ms | portClosed=true；kill0 alive=false；psAfter exit=1 lines=0；lsofAfter listening=[] |
| D-host-2 | probes | 28978 | 63513 | `HRUN/host-state/probes-D` | 第2行；pid=28978；readyElapsedMs=1231；loadedAt=2026-12-19T19:21:23.721Z；plugin=pf-c7-host-plugin | lsof 仅 127.0.0.1 LISTEN；loopbackOnly=true | 2026-12-19T19:21:24.178Z；SIGTERM exit=0、forcedKill=false、elapsed=182ms | portClosed=true；kill0 alive=false；psAfter exit=1 lines=0；lsofAfter listening=[] |

`processAtStart` 对本轮所有宿主实际记录 `ps` exit=0，有该 PID 的行（例如 A：`28657 28546 28543 S ... DSH NEXT`），并记 `signalZero.alive=true`。`postflight.json#/hosts` 与 `RESULT.residuals` 对七个 PID 都记 `active=false,alive=false,signalZero.alive=false,portClosed=true,listening=[]`；没有 forcedKill。脚本停止前的 `lsofBeforeStop` 只有 `127.0.0.1` LISTEN（另有本地 ESTABLISHED 连接），停止后 `lsofAfterListening.lines=[]`。因此以本轮实际 ps/exit/lsof/kill0 交叉核查。**旧 disclaimer 边界**：`RESULT.unverified` 最后一项仍带模板旧话“ps 返回 EPERM/未取得 ps 命令行”，与本轮原件不符；本轮不援引旧话，也不改脚本或原件。以 hosts 实测字段为准；未将旧模板声称为本轮失败。`stderrLineCount=0` 全部宿主。

## 受测源与共享状态对照

- preflight（2026-12-19T19:21:03.262Z）与 postflight（2026-12-19T19:21:24.861Z）：受测 HEAD 始终 `2054f42019b688ba3e06ff8b0572d30ae60844e7`、branch `layout/pf-dsh-ack-01-setup`、初始/取证结束时 clean（本取证时点尚未做交付提交；D/F 会让 HEAD 走到交付提交，不能倒推为运行中改源）。六个核心文件 SHA-256 前后同值（`preflight.json#/source/keyFileHashes` 与 `postflight.json#/source/keyFileHashes`）；`sourceKeyFileHashesUnchanged=true`；源码/测试/依赖/配置/任务书均未改。
- 主仓 `/Applications/My_everything/dsh/project-flow`：取证前后 HEAD 均 `1a682b60a2e49841a7cb8d91f397b1dea0b154f6`、branch `main`，statusText 均 `?? HANDOFF.md`（取证前已存在，未归因于本次；未改该文件）。主仓不作为写目标。
- 共享状态：`/Users/zhuzhaoqi/.dsh`、`~/.dsh/profiles`、`~/.grok` 的 dev/ino/mode/size/mtime/ctime 前后均同；`postflight.sharedUnchanged=true`、`sharedDshUnchanged=true`、`sharedGrokUnchanged=true`、`sharedGrokDriftExplained=false`、`warnings=[]`。`lsof` writer probes 前后 exitCode=1 且 writers=[]；这不等于可证明任何短暂写入不存在，但不声称它们被本轮写过。
- 安装原件（`log/prestart-check.txt` 只读 hash）：DSH 可执行 `b02f503904a1056da5b7d304e315b014cbb9b64565dddbe4398b51e469940934`（52,960 bytes，mode 100755）、`app.asar` `45a049e7b7e9339250f7d05fd30f6cfb64f5b53b40cc259acf899849aab2cc77`（380,703,189 bytes，mode 100644）；preflight 与 postflight 的 size/ino/mtime/ctime 未变。它是已安装真实 DSH，不是外网模型服务。
- 六脚本运行前/后 hash 同值：`run-c7.mjs=a643a759…eee37`（仅四处适配；详见 adaptation.md），其余五件与原件同。原始证据/工作文件被外层保留、未再次运行。
- 归档边界：`E/raw/observations.tar` 只含 `log/` 选定文件、`harness/evidence/` 脱敏副本、一个 run 的 `host-state`；不含 `runtime/dsh`、完整 `work`、真实 endpoint 或未脱敏 patch。R1 纯离线重封进一步从 clean tar 排除首轮包装物化的 365 个 `._*` AppleDouble、368 个 PAX 头及 5 个 180 B `.git` fixture 指针（5 件只在 `manifest.json.excluded_members` 留路径/SHA 供核，原 `.scratch` 和仓外旧归档未删未改）；clean tar 是 360 成员单头 USTAR，细节见 `README.md`/`verification.md` 的 R1 节。`H/evidence/runs/run-202612191921030-3bd974` 与 `H/work/run-202612191921030-3bd974` 原位保留在忽略的 scratch，供 lead 读；不提交 git。末尾清场以 `verification.md` 的最终进程/工作区复核为准。
