---
title: 交付回执 · PF-E1-PROJECTION-01（v2 隔离施工）
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: layout-e1-projection-builder
last_verified: 2026-12-19
verified_against: e8193006146a12fa8fe548309fbbac33116561ca
---

## 一句话结果

在 D（e8193006146a12fa8fe548309fbbac33116561ca，tree d8dbdc01e883e185b7200d137877e94db12c4229）上实现并自检了仅用于 PF-E1-PAIR-1 冻结夹具的纯函数 `inspectE1Projection`、13 个顶层测试、三份证据；状态 READY_FOR_REVIEW。D 是 S 的五文件新增提交，随后 F 只新增本回执；D 后提交的终检记录存于交付树外。这是 builder 自检与自报，不是 ACCEPTED、独立审计或正式验收。

## 变更文件

`src/core/e1-projection.ts`
`tests/e1-projection.test.ts`
`docs/engineering/evidence/PF-E1-PROJECTION-01/vectors.md`
`docs/engineering/evidence/PF-E1-PROJECTION-01/verification.md`
`docs/engineering/evidence/PF-E1-PROJECTION-01/manifest.json`

上述五项为 D 的全部变更；本回执是 F 相对 D 的唯一新增，按 CR-12 不列在变更文件内。未改包书、既有源码/测试/合同/文档/账本/证据，无第七个文件。

## 逐条判据结论

- **C1（开工核对）—达成**：`docs/engineering/evidence/PF-E1-PROJECTION-01/verification.md` §2 记录了外部签发、lead 审阅、负责人决定及原件 SHA-256；交付仓开工 HEAD=S（973ccd46c7a01e9fab448bf7e94290854797cc51，tree 90630f85f90480efc922df20b1d608b85b1cb8f0，parent I=5c34ffc1daa03df14aec121e5712f9b954333dbf），`git diff --name-status --no-renames I S` 恰新增 `docs/engineering/tasks/PF-E1-PROJECTION-01.task.json`（13489 bytes，sha256 cb023816fa711f553f1511fbfeff4d4db27b619d0e09f7e11c14ff77ede30911，blob 95106d05d6fd43cc334a09fb4cfd99cc0c1375f4）与 `docs/engineering/tasks/任务书-PF-E1-PROJECTION-01.md`（22301 bytes，sha256 0c3269932b25140b4c3a04d6ebf636456a5ceb897a037f977d08161e49ec40bd，blob fa945ae81617c08176ac064b2effbb4151cee23d），与 originals 原件逐字节同摘要；环境为仅含 HOME/FLOW_HOME/XDG_*/TMPDIR/npm 离线缓存/空 gitconfig/PF_E1_BASE 的 `env -i` 隔离运行器，详见 verification.md §1、§2。
- **C2（冻结向量与反硬编码）—达成**：`docs/engineering/evidence/PF-E1-PROJECTION-01/vectors.md` §1 列 V1/V2、A/T/R/J(V1)/J(V2)/M 期望与实测、长度 354/102/246/519/520/183 bytes、两套独立复算（仓外 builder-work/transcribe.mjs 与测试内 localCanonical）及测试名；`tests/e1-projection.test.ts:157` 直接钉六常量并证 V1/V2 均 consistent、交换 J 则 PIN；`tests/e1-projection.test.ts:217` 用不同 id（PF-E1-FIX-BETA-2）、n=3、正文及扩展键重算全链 consistent，防硬编码。
- **C3（反例、无副作用与纯度）—达成**：`docs/engineering/evidence/PF-E1-PROJECTION-01/vectors.md` §3 按 FORMAT（`:253`、`:294`、`:351`）、IDENTITY（`:405`）、AUTHOR（`:469`）、ASSET（`:510`、`:553`）、POINTER（`:613`）、PIN（`:659`）逐例列输入差异、命中码与断言；必需条件含重算前层以真达目标层；`tests/e1-projection.test.ts:730` 证结果键集、两标记、冻结/Proxy 不写、无缓存、pins 仅 PIN 层读；`tests/e1-projection.test.ts:797` 静态核导入仅三条与无入口引用、包脚本无新模块；方法与局限列于 vectors.md §3.8。差异说明：原始片段多一字节按层序先命中 ASSET（byte-exact），POINTER 由仅改包指针及完整新链保留旧指针覆盖（见 vectors.md §2 自定边界 4、§3.6）。
- **C4（自检记录与清单）—达成**：`docs/engineering/evidence/PF-E1-PROJECTION-01/verification.md` 逐次记执行者、版本、环境、时间、命令、实际退出码、关键原始输出、失败、修复与未验证；`docs/engineering/evidence/PF-E1-PROJECTION-01/manifest.json` 记 task_plan_version=2、base_commit=S、executor=layout-e1-projection-builder、generated_at 及恰四项（源码、测试、vectors.md、verification.md）的相对路径、bytes、sha256，逐件在工作区核 OK；不收 manifest 自身、回执或未来 D/F。独立复算清单：4/4 匹配，manifest 972 bytes，sha256 2a886ab6de79412ea11d225ef3972749144a980ebe5cb915c7d502cb0f6c87d0；D 提交记录与 F 终检日志在仓外。

## 验证证据

执行者 layout-e1-projection-builder；Node v24.14.1、npm 11.11.0、git 2.34.0（Darwin 27.2.0 arm64）。全部命令经仓外 builder-work/run.sh：`env -i` 清空继承环境，仅设 PATH、HOME、FLOW_HOME、XDG_CACHE_HOME、XDG_CONFIG_HOME、XDG_DATA_HOME、TMPDIR、npm_config_cache、npm_config_offline=true、GIT_CONFIG_GLOBAL=verify-env/empty.gitconfig、GIT_CONFIG_NOSYSTEM=1、PF_E1_BASE=S；不设旧 PF_LAYOUT*/PF_CI*、NO_COLOR/FORCE_COLOR。raw 日志全部在仓外 `/private/tmp/pf-e1-projection-v2.xnrpwV/builder-logs/`，每条末行 EXIT_CODE 即实际退出码。

**先红（exit 1，真实行为红，非导入缺失）**：实现前的最小可导入占位（四导出，恒返回 rejected FORMAT）在交付仓跑 `node --test tests/e1-projection.test.ts`：exit 1，tests 13、pass 1、fail 12、cancelled 0、skipped 0、todo 0；唯一通过的是只期望 FORMAT 的 book front matter 测试，其余正例/后层拒绝码/纯度断言失败。日志 02-first-red-stub.txt。真实实现首跑仍 exit 1：tests 13、pass 10、fail 3、cancelled 0、skipped 0、todo 0；三条失败均定位为测试自身断言/夹具错误（书尾 LF 改变 B→A 的断言、无换行的 split/join 空操作、非 configurable getter 重定义），只修测试、未改实现与期望向量；日志 03-green-e1-attempt1.txt。**后绿（exit 0）**：进入实现，测试全部变绿；之后 V 全量亦绿。

| 步骤（仓外日志基名） | 实际命令 | cwd | 实际退出码 | 关键输出/总数 |
|---|---|---|---|---|
| 01-independent-transcription.txt | `node builder-work/transcribe.mjs`（独立转录，不导入被测模块） | W | 0 | ALL_MATCH true；六常量全 MATCH；finalLine(P) 519 bytes，final book 183 bytes |
| 02-first-red-stub.txt | `node --test tests/e1-projection.test.ts` | 交付仓（占位） | 1 | tests 13，pass 1，fail 12，cancelled 0，skipped 0，todo 0 |
| 03-green-e1-attempt1.txt | 同上 | 交付仓（实现首跑） | 1 | tests 13，pass 10，fail 3，cancelled 0，skipped 0，todo 0 |
| 04-green-e1-attempt2.txt | 同上 | 交付仓 | 0 | tests 13，pass 13，fail 0，cancelled 0，skipped 0，todo 0 |
| 10-v-e1-tests.txt | `node --test tests/e1-projection.test.ts` | V（detached S） | 0 | tests 13，pass 13，fail 0，cancelled 0，skipped 0，todo 0 |
| 11-v-existing-regression.txt | `node --test tests/authoring.test.ts tests/authoring-source-evidence.test.ts tests/contract-seal.test.ts` | V | 0 | tests 45，pass 45，fail 0，cancelled 0，skipped 0，todo 0 |
| 12-v-typecheck.txt | `npm run typecheck` | V | 0 | tsc --noEmit 无错误 |
| 13-v-docs-check.txt | `npm run docs:check` | V | 0 | 文档校验通过（启动包 v4.6，工具 0.1.0）。 |
| 14-v-npm-run-check.txt | `npm run check` | V | 0 | tests 1506，pass 1506，fail 0，cancelled 0，skipped 0，todo 0，duration_ms 195137.94475；实际等待退出，未超时 |
| 16-d-diff-check.txt | `git diff --check "${PF_E1_BASE:?}"` | 交付仓 D | 0 | DIFF_CHECK_OK（无输出） |
| 17-d-name-status.txt | `git diff --name-status --no-renames "${PF_E1_BASE:?}"` | 交付仓 D | 0 | 恰五行 A：三个证据文件、src/core/e1-projection.ts、tests/e1-projection.test.ts |
| 18-d-status.txt | `git status --porcelain=v1 --untracked-files=all --ignored` | 交付仓 D | 0 | 空输出（clean） |

V=`/private/tmp/pf-e1-projection-v2.xnrpwV/verify/repo` 为 lead 预置的 detached S 离线验证仓（HEAD=S，无提交；仅复制两份受测文件为未跟踪，SHA 与交付仓相同：src/core/e1-projection.ts 30ebbe28…dc42，tests/e1-projection.test.ts 49e402bf…443f；全量测试在 V 生成的忽略 .scratch 只在 V）。因此上述测试/类型/文档/全量均以与 D 相同字节的受测文件运行。

D 五文件（工作区=提交内容）的字节与 SHA-256：

| 文件（相对仓） | bytes | sha256 |
|---|---|---|
| `src/core/e1-projection.ts` | 17034 | 30ebbe2855d519041cdf7825b04bf010ada8dd22b53afae552c0a93976a2dc42 |
| `tests/e1-projection.test.ts` | 41893 | 49e402bf40509a94ec0db592f1d1dee17ed639635701c431235b6dc3b55b443f |
| `docs/engineering/evidence/PF-E1-PROJECTION-01/vectors.md` | 23921 | c55931d32812fefe0b5d4349f1dbbecf92a640f71cf0dddb3635040221a56f93 |
| `docs/engineering/evidence/PF-E1-PROJECTION-01/verification.md` | 13570 | 14bfbca785d9cdf7f2ac586e7eb0373e7449f442eae9fe4a17baa878de338538 |
| `docs/engineering/evidence/PF-E1-PROJECTION-01/manifest.json` | 972 | 2a886ab6de79412ea11d225ef3972749144a980ebe5cb915c7d502cb0f6c87d0 |
| 本回执（F 新增，字节/SHA 由提交后仓外日志与回传给出，不能内嵌自指） | 提交后记录 | 提交后记录 |

D=e8193006146a12fa8fe548309fbbac33116561ca（tree d8dbdc01e883e185b7200d137877e94db12c4229，唯一父 S）。F 为以 D 为唯一父、只新增本回执的后续本地提交；F 的 OID/tree 由提交产生并另存仓外，不在本回执预报。F 后终检（`git diff --check`、`git diff --name-status --no-renames`、`git status --porcelain=v1 --untracked-files=all --ignored`、`node src/cli.ts check-return --task=docs/engineering/tasks/PF-E1-PROJECTION-01.task.json --receipt=docs/engineering/tasks/交付-PF-E1-PROJECTION-01.md --base="${PF_E1_BASE:?}" --json`）的输出、退出码与 F 绑定在提交后另存 `builder-logs/19-*.txt` 等仓外日志，由 lead 移交独立席核验；本回执不以预报充当终检结果。

## 未验证

- 未做独立审计/独审席复验/正式 gate/正式验收，不宣称 ACCEPTED；builder 不得自审，最终裁决留 lead 与独立席。
- 正式 E1：真实布局、真实来源/封本指针、复用真实入口（brief/dispatch/run 等）与任何发布均不在本片写集或结论内；模块仅冻结夹具投影，成功结果恒 fixtureOnly=true、releaseAuthorized=false，未接入任何真实入口。
- F 上的后四项终检在提交 F 后运行，结果只存于交付树外 builder-logs/19-*.txt 等与最终回信，不回填本回执；未预报 check-return 的 errors/warnings 为 0，待实际终检。
- 全量 `npm run check`（1506 项）只在 V 以与 D 相同 SHA 的两份受测文件运行，未在交付仓重新跑全量；V 未同步 D 的证据/回执（刻意保持仅两份未跟踪）。
- 未逐行通读 required_reading 中 `src/core/task-package.ts`、`src/core/fixed-layout.ts`、`src/core/fixed-layout-init.ts`、`src/commands/check-return.ts` 全文（仅读实际接口与规则相关部分），未改这些文件。
- 静态纯度测试只是源码文本词法核对（导入名/禁词/导出名/条目无引用），非完整信息流或系统调用级证明；无外部动作依赖依赖闭包与隔离运行，未做内核级审计。原始片段如追加字节按层序先命中 ASSET（byte-exact），与任务书举的“改片段原字节→POINTER”叙述存在层序边界，已用仅改包指针及重建新链保留旧指针的夹具覆盖 POINTER 并在 vectors.md §2、§3.6 明示，供独审判断是否接受。
- 环境版本/时间：2026-12-19（CST，UTC+8）约 23:28–23:47 施工与自检；Node v24.14.1、npm 11.11.0、git 2.34.0、Darwin 27.2.0 arm64；未联网、未安装依赖、未调用模型、未读凭据、未 push/merge/gate。

## 自决记录

- 决定：不自留 `fixed-layout-custody.ts` 复用，改为在 `src/core/e1-projection.ts` 自写 canonicalize 与 sha256；理由：该模块传递导入 `fixed-layout.ts`，后者导入 node:child_process/node:fs，违反本片纯函数依赖边界；影响：模块仅导入 node:crypto、`./authoring.ts`、`./authoring-source-evidence.ts`，独立转录已复核 canonical 输出与六枚常量一致。
- 决定：原始片段与规范 C(E) 的逐字节比较（ASSET）先于指针摘要比较（POINTER）；理由：任务书明定层序与“片段输出必须严格 C(E)”；影响：原始片段多字节（如尾 LF）命中 ASSET，POINTER 改由仅改包内 seal_sha256、或重建规范片段+新 T 但保留旧指针的夹具覆盖，并在 vectors.md 记录该边界，不伪称其命中 POINTER。
- 决定：缺 `authoring` 或 `authoring`/`dispatch_contract` 非对象归 IDENTITY（legacy 或形状不成立），对象存在但摘要字段缺失或非 64 位小写 hex 归 FORMAT；理由：对齐“摘要字段缺失或形状错按 FORMAT，其他绑定错按 IDENTITY”，且禁 legacy/waiver/缺指针降级；影响：测试分别断言对应层首次失败码，不以前层替代后层。
- 决定：`SharedArrayBuffer` 承载输入在 FORMAT 拒绝，并在长度校验后立即逐份复制三输入；理由：拒绝共享可变缓冲区并避免校验后被并发改写；影响：后续只读副本，不再读回入参；测试覆盖共享缓冲、冻结输入、Proxy 不写、同数组复用后原地修改不缓存。
- 决定：解析 JSON 使用 null 原型对象并以 `Object.defineProperty` 写入自有键；理由：视 JSON 为数据、避免 `__proto__` 等键触发原型语义；影响：所有层只读自有键，保留未知扩展字段进入 canonical 投影，仅删除两个直接指针字段。
- 决定：04 仅修改测试自身错误断言（尾 LF 改 B→A、CRLF 片段需真实附加两字节、getter 加 configurable），不改向量期望、不改实现字节；理由：03 失败定位为夹具问题，不能以修改期望迁就实现；影响：03 失败原日志保留，04/10 13/13 通过且源码 SHA 未变。
- 决定：回执 owner 用本 subagent 名 layout-e1-projection-builder 而非 lead；理由：CR-08 owner 不得等于 reviewer（lead），实际写作为 builder；影响：front matter owner 与验证/回传一致，不冒用 lead 或审计席。

## 需要人工复核

请 lead/独立席独立复核：六枚常量与两套独立转录；层序边界（原始片段字节变更先命中 ASSET 而非 POINTER）是否符合任务书意图；`manifest.json` 字段命名（schema_version、task_plan_version、base_commit、executor、items[].bytes 等）是否满足 C4 模板；F 提交后的终检日志与回执 SHA。本席不给出 ACCEPTED/正式验收判断。

## 经验系统交付检查

- 查询记录（lead 已存 experience-suggest.json）：operator.state=ok、operator.entries=7 为库条目数，operator 无命中；project 无命中；kit.state=unavailable（目录缺失、未检索，不能记为“无命中”）；合并 entries=[]，未注入候选。
- 采纳：无（无候选可采纳，且本片无需注入外部经验）。未采纳：无候选；不涉及逐条拒绝理由。新增：无新增。
- 本次未改经验库、docs/kit、账本或任何第七文件；所有仓内证据与回执均在六 allowed 文件内。

## 本次发现

无新增

## 需要决定

无
