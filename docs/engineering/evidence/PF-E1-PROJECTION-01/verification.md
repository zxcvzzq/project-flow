# PF-E1-PROJECTION-01 v2 验证记录（builder 自检）

本文件是唯一隔离 builder 的自检记录，不是独立审计、正式 gate 或验收结论；不得据此宣称 ACCEPTED。全部 raw 日志保存在交付树外的 `/private/tmp/pf-e1-projection-v2.xnrpwV/builder-logs/`，本文只引用路径与关键行。日期均为 2026-12-19（CST，UTC+8）。

## 1. 执行者、版本与环境

- 执行者：DSH subagent `layout-e1-projection-builder`（唯一隔离 builder，lead 委派）；未派生子会话，未写 `agent-runs.jsonl` 或任何账本。
- 运行时：Darwin 27.2.0 arm64；`/usr/local/bin/node` v24.14.1；`/usr/local/bin/npm` 11.11.0；`/opt/homebrew/bin/git` 2.34.0。
- 隔离运行器（仓外）：`/private/tmp/pf-e1-projection-v2.xnrpwV/builder-work/run.sh`。它用 `env -i` 清空继承环境，仅设置 `PATH=/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin`、`HOME`、`FLOW_HOME`、`XDG_CACHE_HOME`、`XDG_CONFIG_HOME`、`XDG_DATA_HOME`、`TMPDIR`、`npm_config_cache`（均在 `/private/tmp/pf-e1-projection-v2.xnrpwV/verify-env/` 下对应子目录）、`npm_config_offline=true`、`GIT_CONFIG_GLOBAL=/private/tmp/pf-e1-projection-v2.xnrpwV/verify-env/empty.gitconfig`（0 字节）、`GIT_CONFIG_NOSYSTEM=1`、`PF_E1_BASE=973ccd46c7a01e9fab448bf7e94290854797cc51`。未设置旧 `PF_LAYOUT*`/`PF_CI*`，未带 `NO_COLOR`/`FORCE_COLOR` 等；每条日志记录 `$ <命令>`、`(cwd: ...)` 与 `EXIT_CODE=<实际退出码>`。
- 验证仓 V=`/private/tmp/pf-e1-projection-v2.xnrpwV/verify/repo`：detached HEAD，开工与运行前 HEAD=S=`973ccd46c7a01e9fab448bf7e94290854797cc51`；离线 `node_modules` 已由发包方复制，`npm ls --offline` 结果见 lead 提供的 `00-lead-npm-ls.txt`（project-flow@0.1.0 exit 0）。V 中未提交任何对象；仅将交付仓两份受测文件逐字节复制到同路径（未跟踪）：`src/core/e1-projection.ts` 30ebbe2855d519041cdf7825b04bf010ada8dd22b53afae552c0a93976a2dc42，`tests/e1-projection.test.ts` 49e402bf40509a94ec0db592f1d1dee17ed639635701c431235b6dc3b55b443f（与交付仓相同）。全量测试在 V 内生成的 `.scratch/` 为忽略目录，只存在于 V，不在交付仓。
- 隔离期望：不联网、不调用模型、不安装依赖、不读凭据/共享配置、不 push/merge/gate；只写 `/private/tmp/pf-e1-projection-v2.xnrpwV` 内交付仓、builder-work、builder-logs 与 V/verify-env。

## 2. 开工核对的实际对象（C1）

### 2.1 外部记录引用

| 记录（均在 `/private/tmp/pf-e1-projection-v2.xnrpwV` 或指定路径，非仓内交付件） | 实际 SHA-256 / 要点 |
|---|---|
| `ISSUANCE-PF-E1-PROJECTION-01.md` | de618269d278fab60e2aa00d408432a3b47ec45e6193a82e949a760596187451；外部程序性签发，lead 写明 `PF_E1_BASE` 唯一取 S=`973ccd46c7a01e9fab448bf7e94290854797cc51` |
| `ISSUANCE-PF-E1-PROJECTION-01.json` | 64022d24521b2e54e212f491a8b8371dab3bddea9b777b488d11f0e188eb9187；非密码学签名 |
| `LEAD-REVIEW-E1-PROJECTION-V2.md` | 25bbd0d6e75da7ad12822fa812cd66356e727fa566258e06ba2255d7f17a2e8c；lead 接受 v2 施工候选，非独立审计/正式验收 |
| `/private/tmp/pf-ci-repair.2ittb1/OWNER-DECISION-20261219.md` | 负责人 2026-12-19 同意 PF-E1-PAIR-1 限定协议并先修集成 CI；不授予正式发布/E1，E1 正式仍 BLOCKED |
| `originals/PF-E1-PROJECTION-01.task.json` | cb023816fa711f553f1511fbfeff4d4db27b619d0e09f7e11c14ff77ede30911，13489 bytes |
| `originals/任务书-PF-E1-PROJECTION-01.md` | 0c3269932b25140b4c3a04d6ebf636456a5ceb897a037f977d08161e49ec40bd，22301 bytes |
| `originals/AUTHOR-NOTE.md` | aa492620a08a1acc0b0cc3411802c0e29a854520685287e34caf20f6a2f5a08e |
| `experience-suggest.json` | 955f3e213910d911986b96a31d6dcfae9eb28c5fa3ee93fd706f9497a2f118dc；`entries=[]`，`operator.state=ok`、`entries=7`（库条目数），`project` 无命中，`kit.state=unavailable`（目录缺失，未检索，不是无命中）；无候选注入。本次无新增、未采纳任何候选；未写经验库/kit/第七文件 |

### 2.2 交付仓、I→S 两新增与原始摘要

- 交付仓 `/private/tmp/pf-e1-projection-v2.xnrpwV/repo`，开工时分支 `layout/pf-e1-projection-01-setup`，HEAD=S=`973ccd46c7a01e9fab448bf7e94290854797cc51`，S tree=`90630f85f90480efc922df20b1d608b85b1cb8f0`，S parent I=`5c34ffc1daa03df14aec121e5712f9b954333dbf`；初始工作区 clean。
- `git diff --name-status --no-renames I S` 恰两项新增（无修改/删除）：

| 路径（相对交付仓） | diff 状态 / blob | 字节 | sha256（S 工作区文件 = originals 原字节） |
|---|---|---|---|
| `docs/engineering/tasks/PF-E1-PROJECTION-01.task.json` | A，git blob 95106d05d6fd43cc334a09fb4cfd99cc0c1375f4 | 13489 | cb023816fa711f553f1511fbfeff4d4db27b619d0e09f7e11c14ff77ede30911 |
| `docs/engineering/tasks/任务书-PF-E1-PROJECTION-01.md` | A，git blob fa945ae81617c08176ac064b2effbb4151cee23d | 22301 | 0c3269932b25140b4c3a04d6ebf636456a5ceb897a037f977d08161e49ec40bd |

- 任务包 `plan_version=2`、`authoring.content_sha256=5e5c4dd0dc48da784cc989edac3a2fa8587bcced0c9beebffc1826140f1b7693`、role=builder、reviewer=lead；原件与 S 的两文件逐一 sha256 相同。S→D/F 不改包书原字节（D 仅加五新件，F 仅加回执）。

## 3. 逐次运行记录（C4；按时间先后）

日志目录简称 L=`/private/tmp/pf-e1-projection-v2.xnrpwV/builder-logs/`。实际退出码取自每条 raw 日志末行 `EXIT_CODE=`；汇总行取自该日志的 node:test 输出。

| # / 时间(CST) | 执行者 / 工作目录 | 命令（经同一隔离 run.sh，另有注明者除外） | 实际退出码 | 关键原始输出与总数 | 日志 |
|---|---|---|---|---|---|
| 00 / 23:28 | lead 提供 | `npm ls --offline`（V；发包方记录，非 builder 运行） | 0（记录） | project-flow@0.1.0 依赖树完整 | `L/00-lead-npm-ls.txt` |
| 01 / 23:33 | builder / W（仓外） | `node builder-work/transcribe.mjs`（直接重定向捕获，不导入被测模块） | 0 | `ALL_MATCH true`；A/T/R/J(V1)/J(V2)/M 全 MATCH；C(P)=354 B=102 C(E)=246 finalLine(P)=519 final book=183 bytes | `L/01-independent-transcription.txt` |
| 02 / 23:36 | builder / 交付仓（实现前，最小可导入占位） | `node --test tests/e1-projection.test.ts` | 1 | tests 13，pass 1，fail 12，cancelled 0，skipped 0，todo 0；真实行为断言红，无导入缺失 | `L/02-first-red-stub.txt` |
| 03 / 23:37 | builder / 交付仓（真实实现首跑） | `node --test tests/e1-projection.test.ts` | 1 | tests 13，pass 10，fail 3，cancelled 0，skipped 0，todo 0；失败：rebuilt positive、ASSET byte-exact、result discipline | `L/03-green-e1-attempt1.txt` |
| 04 / 23:37 | builder / 交付仓（只修测试断言，未改实现） | `node --test tests/e1-projection.test.ts` | 0 | tests 13，pass 13，fail 0，cancelled 0，skipped 0，todo 0 | `L/04-green-e1-attempt2.txt` |
| 10 / 23:37 | builder / V（HEAD=S，两文件未跟踪，SHA 同交付仓） | `node --test tests/e1-projection.test.ts` | 0 | tests 13，pass 13，fail 0，cancelled 0，skipped 0，todo 0；13 个顶层测试名见 vectors.md 表 | `L/10-v-e1-tests.txt` |
| 11 / 23:38 | builder / V | `node --test tests/authoring.test.ts tests/authoring-source-evidence.test.ts tests/contract-seal.test.ts` | 0 | tests 45，pass 45，fail 0，cancelled 0，skipped 0，todo 0 | `L/11-v-existing-regression.txt` |
| 12 / 23:38 | builder / V | `npm run typecheck`（tsc --noEmit） | 0 | 无类型错误输出 | `L/12-v-typecheck.txt` |
| 13 / 23:38 | builder / V | `npm run docs:check` | 0 | `文档校验通过（启动包 v4.6，工具 0.1.0）。` | `L/13-v-docs-check.txt` |
| 14 / 23:38–23:41 | builder / V | `npm run check`（长任务，等待实际退出，timeoutMs 600000，未超时） | 0 | tests 1506，pass 1506，fail 0，cancelled 0，skipped 0，todo 0，duration_ms 195137.94475；含 typecheck 通过 | `L/14-v-npm-run-check.txt` |

说明：03 的三条失败均定位为测试夹具/断言错误并仅修测试（实现保持 30ebbe…dc42 字节不变）：(a) 删尾 LF 的书的 B 含完整正文，故 A 随尾字节改变，原断言 `extraTail.A===noTail.A` 错误，改为断言不等；(b) `FROZEN_E_LINE.split('\n').join('\r\n')` 对无换行输入是空操作，改为 `FROZEN_E_LINE + '\r\n'` 使其真为原始片段多 CRLF；(c) 同一测试对象二次 `Object.defineProperty` 重定义非 configurable 的 pins getter 抛 TypeError，为两个懒读探针加 `configurable:true`。失败原始日志均保留，未删、未改期望迁就实现。

### 3.1 首次红（行为，不是导入缺失）

- 在实现前写最小可导入占位 `src/core/e1-projection.ts`（仅导出四名，`inspectE1Projection` 恒返回 `{kind:'rejected',fixtureOnly:true,releaseAuthorized:false,code:'FORMAT'}`，`void input` 防未使用参数），仅以这份占位在交付仓跑 02：13 个测试全部可加载执行；唯一通过的是“FORMAT: book front matter exactness and digest pointer presence/shape”（该测试只期望 FORMAT 拒绝，占位恰好恒返回 FORMAT），其余 12 个失败（正例期望 consistent、后续层拒绝码或纯度断言不满足）；`EXIT_CODE=1`。随后才写真实实现。占位未提交，已被真实实现覆盖（最终源码 SHA-256 30ebbe…dc42）。

### 3.2 源码/测试/证据字节与 SHA-256（提交 D 前核）

| 仓内相对路径 | 字节 | sha256 | 行数 |
|---|---|---|---|
| `src/core/e1-projection.ts` | 17034 | 30ebbe2855d519041cdf7825b04bf010ada8dd22b53afae552c0a93976a2dc42 | 506 |
| `tests/e1-projection.test.ts` | 41893 | 49e402bf40509a94ec0db592f1d1dee17ed639635701c431235b6dc3b55b443f | 828 |
| `docs/engineering/evidence/PF-E1-PROJECTION-01/vectors.md` | 23921 | c55931d32812fefe0b5d4349f1dbbecf92a640f71cf0dddb3635040221a56f93 | 见文件 |
| `docs/engineering/evidence/PF-E1-PROJECTION-01/verification.md` | 自身不能内嵌自身 SHA（见 `manifest.json` 四项之一） | 见 manifest.json / 提交 D 后 `git hash-object` 与外部日志 | — |

`manifest.json` 记录任务版、S、执行者及恰四项（源码、测试、vectors.md、verification.md）的相对路径、字节与原始 SHA-256；不含 manifest 自身、回执或未来 D/F。manifest 的 SHA 与 F 回执 SHA 在最终回信与外部终检日志中给出（因不可自指不能在 D 内记录自身）。

### 3.3 后四项（D/F 后提交阶段检查）的外部记录

任务书将后四项（`git diff --check`、`git diff --name-status`、`git status`、F 上 `check-return --json`）列为 F 后终检，且要求输出另存交付树外。它们的实际命令、退出码、关键输出及 D/F 完整 OID 见 `/private/tmp/pf-e1-projection-v2.xnrpwV/builder-logs/15-…` 起的 raw 文件与唯一回执 `docs/engineering/tasks/交付-PF-E1-PROJECTION-01.md`；本文作为 D 的组成文件无法预报或写入尚未发生的 F 结论。

## 4. 失败与未验证（残余）

- 失败共三次（按运行）：02 首次红 exit 1（占位恒 FORMAT）；03 实现首跑 exit 1（三条测试自身断言/夹具错误）；均保留日志，最终 04/10 为 exit 0。无未解决测试失败。
- 未做且不在本片权限：独立审阅/独审席复验、正式 gate、正式验收/ACCEPTED（builder 不得自审）；真实 E1 布局、真实来源/封本指针、真实入口（brief/dispatch/run 等）接入与验证；push/merge/发布。
- 未验证项：V 仅以未跟踪方式拥有 D 的两份受测文件字节，未把 D 五件/回执复制入 V（V 不入回执/docs 以外文件）；全量 `npm run check` 只在 V 以相同字节运行（1506 项），未在交付仓重复跑全量；交付仓的提交后 diff/status/check-return 结果仅存在仓外日志与回执。
- 测试共 13 个顶层测试，含多个参数化循环的逐例 `expectRejected` 断言（完整 rejected 对象深等与键集检查），覆盖任务书列出的 FORMAT/IDENTITY/AUTHOR/ASSET/POINTER/PIN 组；未对任意恶意 JS 对象（除 Proxy/frozen/getter/共享缓冲探针）、所有 Unicode 极端或引擎级内存攻击作形式化保证。静态纯度测试是源代码文本词法检查，非完整信息流证明；动态无外部动作依赖依赖闭包（仅 `node:crypto` 与纯函数模块）和隔离环境，未做系统调用级审计。
- 层序边界：片段原始字节非规范（如追加 0x0A）必先命中 ASSET（byte-exact），不能到达 POINTER；任务书所述“改片段原字节…→POINTER”的独立目的事实由“更新规范片段 R 后保留旧包指针”“重建完整新链保留旧指针”两例覆盖，并在 POINTER 测试中断言原始片段差异实际命中 ASSET；属实现按明定层序的自决，不隐瞒差异。
- 任务书 reading 清单中 `src/core/task-package.ts`、`src/core/fixed-layout.ts`、`src/core/fixed-layout-init.ts`、`src/commands/check-return.ts` 未逐行通读全文；builder 只按需要读了与回执/规则相关的段落（`src/core/rules.ts`、`src/commands/check-return.ts` 相关部分）与源文件实际接口，未改动它们。

## 5. 经验与无新增

- 三源查询结果：operator.state=ok、operator.entries=7（库条目数，无命中，未注入）；project 无命中；kit.state=unavailable（目录缺失、未检索，不能记为“无命中”）。未注入候选，未采纳任何候选。
- 本次发现：无新增（不写经验库/kit/第七文件）。回执按任务书说明采纳/未采纳理由与新增情况。
