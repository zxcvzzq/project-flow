---
title: "PF-E1-ORIGINALS-01 验证证据"
doc_type: evidence
status: READY_FOR_REVIEW
owner: e1-originals-builder
last_verified: 2026-12-20
verified_against: f49e0283c55bb368a1636fd18aed190731599167
---

# PF-E1-ORIGINALS-01 · 验证证据

本文件是唯一 builder 子席对唯一尝试 E1-ORIGINALS-01-attempt01 的施工与自检记录，最高状态 READY_FOR_REVIEW，不是 ACCEPTED 或正式验收。所有结果为本次真实执行；原始日志留在仓外 `/private/tmp/pf-e1-originals.baHXYg/impl/logs/`，未复制旧日志冒充本次运行。

## C1 · 写前边界、基线与授权

- 工作区唯一：`/private/tmp/pf-e1-originals.baHXYg/impl/repo`；git top-level 与 cwd 相同。写前时间 UTC 2026-12-20T12:35:32Z（`01-c1-baseline.log`，exit 0）。当前分支 `layout/pf-e1-originals-01`；`HEAD=S=f49e0283c55bb368a1636fd18aed190731599167`；HEAD tree=`da906bd2d7c97bdc4deeefc2379fcfe8501a97d0`；唯一父 `I=eb9dfd1b3e4c1a9547a22c1a4ab717c98a95edc2`，其 tree=`68e5821b8d008ee288b8f87b8c8818260ec671b6`。remote 数 0，objects alternates 不存在；git dir 与 common dir 均为 `.git`。
- 两个可见隔离副本均实查在 S：setup clone `/private/tmp/pf-e1-originals.baHXYg/repo` 的分支 `layout/pf-e1-originals-01-setup`，工作树干净；builder clone 即上列工作区，写前 status 仅 `?? node_modules`。没有声称第三个副本，也未改 setup clone。`node_modules` 是预置、未跟踪的只读工具软链，指向主仓依赖目录；未写入它，不纳入任何提交。
- 主仓 `/Applications/My_everything/dsh/project-flow` 与 setup clone 未写入；任务包、任务书原字节保持不变。写前 SHA-256：任务包 `a77751709ac3fd322c811d124f0a9856f4aadbc5c360abf760802afee7cd9a73`，任务书 `ccc6a5048495eb4bf6515427e9e6cb841edc2488dceeb9a6074db5eb25173d67`；对应基线 git blob 为 `35a27cf6737ccbe05894db4fc7f99839c6a6661f`、`ec0eb51983e106289c74f72e5fc2ef1623a8758b`。
- 外部 lead 授权 `/private/tmp/pf-e1-originals.baHXYg/lead/DISPATCH-AUTHORIZATION-E1-ORIGINALS-01.md` 实算 SHA-256 `f5ef49f8d3a8ec83ac9a6cfa9aff701552d968d04618204ec30413a8877a07c5`。补充环境/撤回授权实算 `7cc0dc797a7b14e75a5736f916817be6cfcc7e38ea380d28fa46b437f5b4b7ee`；wrapper `pf-env` 实算 `8973b8cff35a14be55e2a919628a3af7b1bfb66d8b432d2df60e493cf7dd0100`；只读合同复核 `6206ad50d4c3932a23f33125dfc40f1ec9bc332cdad8607ab1d673a9d03e901d`。记录见 `01b-c1-supplement.log`（UTC 12:37:16Z，exit 0）。
- 授权限定只写五条 allowed_paths 加隔离 logs；写前五条均不存在，`git diff S` 为空，revocation 标记检查为 absent（`test ! -e .../lead/REVOCATION-E1-ORIGINALS-01-attempt01.md` exit 0）。每次阶段写入前复核撤回标记，均未见撤销。授权只允许本地 D/F 提交，未执行 push/gate/merge/release、未运行真实模型、外网、生产或交易动作。
- 命令通过隔离 wrapper `exec env -i ... "$@"` 执行；HOME、FLOW_HOME、XDG_*、TMPDIR、npm 缓存/配置均位于 impl/env，PATH 限 `/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin`，`TZ=UTC`、`LC_ALL=C`、`PF_E1_BASE=S`；git 身份为场地内 `zzq <945713330@qq.com>`。直接宿主实测 Node v24.14.1、npm 11.11.0、git 2.34.0、Darwin arm64；wrapper 内实测 Node v24.14.1、npm 11.11.0、git 2.50.1 (Apple Git-155)、Darwin 27.2.0 arm64。
- `01-c1-baseline` 与 `01b-c1-supplement` 是写入实现前的原始环境/边界日志，退出标记均为 0。任务包/任务书是 Astra v2 原字节，只读未改。

## 独立预期、实现与测试摘要

- `02-freeze-vectors.log` 与 `02-vectors.json`（exit 0，生成时间 2026-12-20T12:35:58.583Z）在任何实现行为测试前冻结两组 A/B 原始 task/book/note 字节与 expected。使用独立 `node:crypto` 及既有 canonicalPlanningPackageDigest / canonicalAuthoringTaskBookDigest；生成阶段未导入或调用待测 `compareE1Originals`。完整字段、两组长度、SHA-256、规划/联合摘要与矩阵见同目录 `matrix.md`。联合摘要只作既有算法的对照值，不作新函数输入或放行依据。
- 实现 `src/core/e1-originals.ts` 最终 412 行、14412 字节，SHA-256 `88132ee794534e20f02ea837a752b86a40155fcb4162129b01c2185fb62c4dd3`，仅导出同步函数 `compareE1Originals(expected, submitted)`。测试 `tests/e1-originals.test.ts` 最终 855 行、57957 字节，SHA-256 `9d0ae487f1b220afac5fa166118a9de3ab401b318d43e8dfbe8682d07c617b13`。两件在 S 均不存在，是本次新增原始字节。
- 测试逐例核对完整成功/拒绝对象（不是只断言 kind），常规 `runCase` 还核对重复调用、预期与提交及 backing 调用前后摘要；另用显式探针验证访问器不调用 getter、预期失败不触 submitted、抛错 Proxy 收束为合同拒绝、干净 Proxy 不走 get；真实 `checkSyntheticAuthoringSource` 对结构有效 synthetic-only 目录及两件规划正例返回 refused / digest-mismatch / releaseAuthorized false。两组正例覆盖全部字段及原始三件匹配，285 个用例的组别、首因、边界与负例逐项列在 `matrix.md`；不以规划值替代联合值，输出只含 materialOnly:true、jointVerified:false、releaseAuthorized:false。

## C2/C3 · 真实先红、同例转绿（原始日志）

| 步骤 | 命令与日志 | 退出 | 实测结果 |
|---|---|---:|---|
| 首红 | `node --test tests/e1-originals.test.ts`；`04-red-tests.log`，12:49:24Z | 1 | tests 285 / pass 273 / fail 12 / cancelled 0 / skipped 0 / todo 0；v0 只有 NOTE_RAW 增量缺失，其中 10 项是真实行为红，2 项是测试夹具错，原日志保留。 |
| 修夹具后仍红 | 同一命令；`04b-red-tests.log`，12:50:18Z | 1 | tests 285 / pass 275 / fail 10 / cancelled 0 / skipped 0 / todo 0；10 项全为 NOTE_RAW，例如只改说明等长一字节实际返回完整 material-match 而预期为 reject NOTE_RAW，优先级实际 FORMAT 而预期 NOTE_RAW。 |
| 同例后绿 | 同一命令；`05-green-tests.log`，12:50:27Z | 0 | tests 285 / pass 285 / fail 0 / cancelled 0 / skipped 0 / todo 0；duration_ms 189.723958。 |

- 首红前源码快照 `03-red-source.snapshot.ts`：14366 字节，SHA-256 `cd56c940afba6f3d241ab053e5467ba1f5f01d90245e2f2b81802cbe283b8964`，`03-red-source-meta.txt` 标为只缺 NOTE_RAW 的行为增量。不是缺模块、编译错或桩：前 273 项包括 EXPECTED/SNAPSHOT/RAW 等其他分支已运行通过，失败是 NOTE_RAW 分支的观察值与冻结预期不符。
- 首红后只改测试夹具两处、不动实现（书正文诱饵检查改为对两组通用的块外检查；maxTask 保持原 expected 指纹而仅提交超限 task）。修正后 04b 的 10 项行为红稳定且指向同一缺口，没有删测、跳测或改旧断言。
- 唯一由红转绿的实现差异 `04c-red-to-green.diff`：在原 NOTE_RAW 注释处加入实际 `raw.note.byteLength` 与预期 bytes、`sha256Hex(raw.note)` 与预期 sha256 的拒绝检查；`04c-green-source-hashes.txt` 记录最终 src/tests 上列 SHA-256。同一套 285 项测试随后全绿。

## C4/C5 · 其余实测、纯度、最终边界

| 项目 | 原始日志（logs/） | 退出 | 时间、命令与关键输出 |
|---|---|---:|---|
| 旧回归 9 文件 | `06-legacy-regression.log` | 0 | 12:50:33Z；`node --test` authoring、authoring-source-evidence、e1-projection、e1-preflight、contract-seal、brief、dispatch、run、managed-job-cli；tests 206 / pass 206 / fail 0 / cancelled 0 / skipped 0 / todo 0，duration_ms 55936.861083。 |
| 类型 | `07-typecheck.log` | 0 | 12:51:32Z；`npm run typecheck` → `tsc --noEmit`，无诊断输出。 |
| 文档 | `08-docs-check.log` | 0 | 12:51:34Z；`npm run docs:check` → `文档校验通过（启动包 v4.6，工具 0.1.0）。` |
| 全量 | `09-full-check.log` | 0 | 12:53:50Z 启动，`npm run check`；tests 1912 / pass 1912 / fail 0 / cancelled 0 / skipped 0 / todo 0，duration_ms 422520.48275；含其类型检查。 |
| 异常留痕 | `09a-full-check-interrupted.log` + `.note` | 无产品退出码 | 首次全量被外层 run_code 默认 120s 时限截断；终态日志为 805 pass / 0 fail / 69 cancelled，未取得产品退出码，不算通过也不算产品失败；保留原日志后提高外层等待重跑，以上表完整 09 为准。 |

- 最终静态扫描 `11-c4-static.log`（UTC 13:04:09Z，exit 0）实际读取闭包三件：`src/core/e1-originals.ts` 只静态依赖 `node:crypto`、`./authoring.ts`、`./authoring-source-evidence.ts`；依赖 `authoring-source-evidence.ts` 只依赖 `node:crypto` 与 `./authoring.ts`；`authoring.ts` 无出边。无动态 import/require，三件闭包共 37219 字节、903 行。入口唯一导出在第 367 行。
- 静态禁词扫描未见可执行运行时/IO/时钟/随机/进程/网络/缓存句柄；已有依赖的两处 `Buffer.byteLength` 只作内存长度计算（102、177 行），221 行的 `process` 只在注释。`git grep -n -E 'e1-originals|compareE1Originals' HEAD -- src plugin scripts package.json` 在基线无匹配；未接入 CLI、MCP、help、配置、依赖、旧来源或其他 src。
- 留痕的扫描试错：`10a-c4-static-attempt1.log` 因环境 TypeScript 包只提供版本入口，未分析任何文件即退出；`10b-c4-static-firsttext.log` 的初版禁词过宽，把依赖的内存 Buffer.byteLength 与注释误当命中；均保留，未擦除或冒充通过，最终以 11 的逐文件人工审阅加文本扫描结论为限。
- 终检边界：D 仅含本文件、矩阵、实现、测试四件；之后 F 仅新增回执，`verified_against` 绑定 D。最终 `git diff --check S`、`git diff --name-status --no-renames S`、`git status --porcelain=v1 --untracked-files=all --ignored` 与 `node src/cli.ts check-return --task=... --receipt=... --base=S --json` 须在 F 之后另取日志，结果留在仓外并由最终答复/交接报送，不回填本文或受检 D/F，也不把施工自检称为正式验收。

## 未验证与结论限制

- 未读取、解析或证明任何真实原件、实际材料清单、签发人身份、签名、许可、撤销或正式材料库资格；双替换清单与三件仍可能一致。未执行真实模型、网络、生产/交易动作。
- 未证明所有 JavaScript 引擎/优化实现上的绝对无副作用或运行时隔离；没有系统调用沙箱跟踪。纯度结论仅限列出源码闭包、静态审阅、合成输入测试及仓库未接线事实。
- 测试是有限合成实例，不是形式化全称证明；未另行搭建第三副本或独立重演。另席从固定输入复算复演与 lead 最终评定是未完成的后续步骤；本席不是 ACCEPTED。
- 没有修改旧任务包、任务书、旧源、旧测试、配置、依赖、docs/kit、旧证据或主仓；经验三源边界见回执，未伪造候选或操作账本。
