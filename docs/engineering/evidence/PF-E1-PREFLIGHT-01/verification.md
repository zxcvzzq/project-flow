# PF-E1-PREFLIGHT-01 · 核验记录（verification.md）

> **R1 纠错重交付说明（2026-12-20）**：本文件第 1–7 节是原尝试（旧 D `4c815553d4edad7d7cead8c1088895699907a3be` / 旧 F `610de14e073e0c28a14ae899e08ce41ffa9fe10f`，状态 **BLOCKED at C5**）的核验记录，按原样保留作为证据链，其中所有 `D/...`、`verify/repo`、`builder-logs/...` 路径均指旧尝试根 `/private/tmp/pf-e1-preflight.yILaIb`；本次 R1 新尝试的核验见第 8 节。相对旧实测文件，本文件只做了两处文本变更：把结尾多余空行改为恰好一个结尾换行；在第 1 节前加入本说明并追加第 8 节。

执行席：`e1-preflight-builder`（由 lead 委派的 DSH 子会话；本片唯一 builder）。本文件只记已经发生的实测；原始日志与首红/中间失败证据均在交付仓外的 `D/builder-logs/` 与 `D/builder-work/`（D=`/private/tmp/pf-e1-preflight.yILaIb`），不进仓。所有命令在独立验证副本 `D/verify/repo` 执行；交付副本 `D/repo` 从未运行测试。

## 1. C1 开工/受测对象核对（任何施工写入前完成）

| 对象 | 实查结果（sha256 / git 对象） |
|---|---|
| 外部发行 `D/ISSUANCE-PF-E1-PREFLIGHT-01.json` | sha256 `d67d4228b036efbac3746800a2bbf530ab3cb04ae1b64c5cec337da406a68f6a`；issuanceId `PF-E1-PREFLIGHT-01-v1-48abed14`，issuedAt `2026-12-19T16:21:15Z`，validUntil `2026-12-20T16:21:15Z`，revocation.status `not-revoked`；授权对本复制生效 |
| 外部发行 `D/ISSUANCE-PF-E1-PREFLIGHT-01.md` | sha256 `a13d1c3f3ad546f88010a0adf8ecc24965d422e43d3938f0876636d99562fb2c` |
| 原件任务包 `D/originals/PF-E1-PREFLIGHT-01.task.json` | sha256 `4abaf3ad86008253d82b703b224bc44bc665e4e766d8491d668d64622cb6c76f`；git blob `bc9d92f6b333d29e19ee91b0f47153fc32f6c0a8`（S 下 `docs/engineering/tasks/PF-E1-PREFLIGHT-01.task.json` 同一 blob） |
| 原件任务书 `D/originals/任务书-PF-E1-PREFLIGHT-01.md` | sha256 `bb2f12877f08c17fdf1c53b29ddf5d6e669212d027f85c94525f7862289ae85c`；git blob `85167acc5934f65e7c4add2277fbf3c0e8801706`（S 下 `docs/engineering/tasks/任务书-PF-E1-PREFLIGHT-01.md` 同一 blob）。开工时权限 r--r--r--（只读）；本片未改包书 |
| `D/originals/AUTHOR-NOTE.md` | sha256 `deef78f1032ce0165fb6d73b8a9e0d70d2c8b326dcf13a6afbddafb658100a12` |
| `D/LEAD-REVIEW-E1-PREFLIGHT.md` | sha256 `5d007e9c3e8423b64fbc83fa5901563ce953099f5c7144ea049f8d014767e0c5` |
| `D/experience-suggest.json`（lead 三源查询） | sha256 `955f3e213910d911986b96a31d6dcfae9eb28c5fa3ee93fd706f9497a2f118dc`；entries=[]，operator.state `ok`（entries=7 为库条目数），project 无候选，kit.state `unavailable`（目录不存在，未检索；不得推断为无命中）；candidates/rejected 均空 |
| 基线 S（git 提交） | `48abed144184fd0ca54a5e4659858db52f05422f`；tree `c78ca8814acdbcc0426ce295da28771d997be458`；唯一父 `3e895c41bb6d978fb46b47071aecb9e2b2649c55`（已知 I 一致） |
| 交付副本 `D/repo` | 分支 `layout/pf-e1-preflight-01-setup`，开工 `rev-parse HEAD`=S、`HEAD^{tree}`=tree；`git status --porcelain=v1 --untracked-files=all` 空（无改动/未跟踪）。仓内预置被 .gitignore 第 1 行 `node_modules/` 忽略的离线依赖 `D/repo/node_modules`（726 项 `!!`），不属 builder 写入；终检 `--ignored` 逐项可解释（全部为 `node_modules/` 下忽略项，无其它） |
| 验证副本 `D/verify/repo` | 独立 clone，开工 HEAD=S、tree=c78ca8814acdbcc0426ce295da28771d997be458，离线 `node_modules`；每次只以 untracked 方式同步两件受测文件（`src/core/e1-preflight.ts`、`tests/e1-preflight.test.ts`），不提交 V；V 不接收交付证据或回执 |
| 可写范围 | 交付仓六件新路径（src、test、证据 matrix.md/verification.md/manifest.json、回执）中前五件进 D、回执进 F；V 仅同两件源码/测试；仓外 `D/builder-work`、`D/builder-logs`。未改 main/I 仓/originals/包书/既有文件/共享配置 |

S 下既有两件包书仍为上述 blob（`git ls-tree S` 实查），施工后原样保留由终检复核。

## 2. 环境、版本与隔离（测试命令 shell 前缀）

- 平台：Darwin Bookie.local 27.2.0 arm64；macOS 27.2.1 26B131；`node` `/usr/local/bin/node` v24.14.1；`npm` `/usr/local/bin/npm` 11.11.0；`git` `/opt/homebrew/bin/git` 2.34.0；TZ CST +0800（见 `builder-logs/final-env.txt`：614 bytes，sha256 `953a9f2b77e932840cca2a64b439dfbab735bc82292474281495f2bd96695564`）。
- 执行席：e1-preflight-builder（DSH subagent，parent `lead`）；全部验证命令实际 cwd `/private/tmp/pf-e1-preflight.yILaIb/verify/repo`。
- 每个 shell 先 `unset` 所有 `PF_*`、`NO_COLOR`、`FORCE_COLOR` 及 proxy 变量，然后：
  - `PF_E1_BASE=48abed144184fd0ca54a5e4659858db52f05422f`
  - `HOME=D/verify-env/home`、`FLOW_HOME=D/verify-env/flow-home`、`XDG_CACHE_HOME=D/verify-env/xdg-cache`、`XDG_CONFIG_HOME=D/verify-env/xdg-config`、`XDG_DATA_HOME=D/verify-env/xdg-data`、`npm_config_cache=D/verify-env/npm-cache`、`TMPDIR=D/verify-env/tmp`、`npm_config_offline=true`
  - `GIT_CONFIG_NOSYSTEM=1`、`GIT_CONFIG_GLOBAL=D/verify-env/empty.gitconfig`
- 测试不触网/模型/凭据/真实数据：夹具为测试内种子派生合成数据，隔离目录在 `TMPDIR/pf-e1-preflight-*` 下，由 `after` 清理。日志只在 `D/builder-logs`。
- **时点说明**：五条命令执行时，V 只有 S 的既有一切加两件 untracked 受测文件，尚无本次 `docs/engineering/evidence/PF-E1-PREFLIGHT-01/` 与 `docs/engineering/tasks/交付-PF-E1-PREFLIGHT-01.md`（证据/回执在其后仅写入 D 交付副本并分别进 D、F 提交）；全量测试跑的是 `tests/*.test.ts` 所以不依赖本片证据/回执。

## 3. V 中两件受测文件的原始字节（与交付侧一致）

| 路径 | bytes | sha256（V 与 `D/builder-work` 及最终 D blob 同一） |
|---|---|---|
| `src/core/e1-preflight.ts` | 12518 | `4029be3f3c9725966484f973cc28beed8695666b57134400a308ba9f8d2c408c` |
| `tests/e1-preflight.test.ts`（R4） | 58122 | `488463f782da44d2026cf5355be6e455930f6b78e7cdd69ff6b5125a4f3c4c73` |

同步方式：`cp` 最终字节到 V 对应路径（仅两件 untracked 文件），逐件 `shasum -a 256` 比对相等；V 不 commit。`matrix.md`、`verification.md`、`manifest.json` 仅写入 `D/repo/docs/engineering/evidence/PF-E1-PREFLIGHT-01/`，未进 V。

## 4. C2 首红（RED）→ 转绿，及保留的中间失败

### 4.1 首红（callable stub 只按投影一致放行）
- 测试首版（RED 版）字节：`D/builder-work/tests/e1-preflight.r1.test.ts`（= `e1-preflight.before-fixture-fix.test.ts`），57786 bytes，sha256 `1446db70e6d503e3518f94548438153c97142779a6f37bba8dea67254f4678b5`；diff `builder-work/red/test.diff` = `builder-work/tests/r1.test.diff`，58899 bytes，sha256 `23057ee36047fb4591a7815903c442b87aeaa320875a7aeb0f7fcb4c761a14fc`。
- 首红桩 `D/builder-work/red/e1-preflight.stub.ts`，1923 bytes，sha256 `e645a1be0d37268629e42f547fa1f5515b00dd3ad035c9f279ff42f8ef446956`；diff `builder-work/red/stub.diff`（2127 bytes，sha256 `6c96c371458a1bcd005f4ce511b109a84a539f11e888211c14d3099837bc7aab9`）。桩只调用既有 `inspectE1Projection` 并在 consistent 时返回 `allow-fixture`（仍带 `fixtureOnly:true, releaseAuthorized:false`，无 formal 授权）；不进入 D/F。桩仅在 RED 时置于 V 的 `src/core/e1-preflight.ts` 位置，RED 后覆盖为真实现。
- 首红命令：`node --test tests/e1-preflight.test.ts`（cwd=V；同一隔离 env），UTC 2026-12-19T16:31:55Z–16:31:56Z，exit 1。stdout `builder-logs/RED-node-test.stdout.log`（16948 bytes，sha256 `5faa1148a2c9e99b9167fc279489680b4af5b8a48cb96e9a7dbd023fca784c48`）；stderr 空（0 bytes，sha256 e3b0c442…）。
- 汇总：`tests 14 / pass 3 / fail 11 / cancelled 0 / skipped 0 / todo 0`，`duration_ms 184.081333`。
- 关键行为断言失败（stdout 原始行 149–173）：`✖ source-side identity and approval records: …` → `AssertionError [ERR_ASSERTION]`，`actual: { kind: 'allow-fixture', fixtureOnly: true, releaseAuthorized: false }`，`expected: { kind: 'reject', stage: 'source', reason: 'original-unavailable', fixtureOnly: true, releaseAuthorized: false }`——即「投影一致但缺原件/签发」被桩错误放行，属于行为断言失败，非 import/语法/环境失败。其余 RED 失败还包括：capture-once 的 `expectedApprovalRef` 读取缺失、mode 对 null 判为 mode-not-fixture 而非 input-invalid、snapshot 缺项被投影核 FORMAT 抢先、legacy/waiver 来源正例被直接投影 IDENTITY 拒绝、expected-approval-ref 非空校验缺失等（完整原始断言见 RED 日志）。
- `D/builder-work/red/RED-EVIDENCE.md`（3672 bytes，sha256 e35ab6b09dfd6f44ee38b55c52af8b8b0808644e36376d6afe9cd6e5772ca4c6）记录了 RED 复演细节。

### 4.2 真实现后的同测试结果与夹具修正（日志不覆盖）
- R1：真实现 `D/builder-work/real/e1-preflight.ts`（4029be3f…）替换桩，RED 同字节测试重跑 `node --test tests/e1-preflight.test.ts`：exit 1，`tests 14 / pass 11 / fail 3 / cancelled 0 / skipped 0 / todo 0`，`duration_ms 180.77`。stdout `builder-logs/GREEN-node-test.stdout.log`（4847 bytes，sha256 `01fb83b320f6b3fa20be36a28fb68a7228e47d2619a34b9cd4e635979949b14b`），stderr 空。失败均为测试夹具侧原因（非产品实现）：(a) `legacy and waiver`：waiver 替代人夹具改坏了 `authoring.waiver.substitute` 导致来源核先报 `refused:invalid-authoring`，测试期望 `refused:waiver-mismatch`；(b) `identity mutation`：删 authoring 的 helper 在测试侧 TypeError（`f.finalTask` 缺 authoring 时构造方式不当）；(c) `static purity`：测试词法断言把带文法的词计数为 3 而非 2（注释中的 `export function` 字样）。
- R1→R2 修正（测试夹具/断言侧）：waiver 用 `seat:'OtherDrafter'`（后改为只改 permit authorSeat，见 R2→R3）；删 authoring 的用例由 `f.finalTask` 删 `authoring` 后本地重序列化并更新 `pins.taskRaw`；词法计数条件由 `== 2` 改为 `>= 2`（import+call 两次调用名的出现）。R2 测试 58147 bytes，sha256 `a5d060cf2bc519140173cd2c431bbdff9db54656300e69462dabc6fd05176a80`；diff `builder-work/tests/r1-to-r2.test.diff`（3531 bytes，sha256 `27f7a9b8f6be8f4c141ae2113bea65fcf1cb694a35c151505463e6e6ece3c117`）；R2 全 diff `builder-work/tests/r2.test.diff`（59242 bytes，sha256 `8a25709a0dce5b9c92ce17cf6c0a45f73620d20c1d20adb22fada3933340a6bd`）。
- R2 重跑：exit 1，`tests 14 / pass 13 / fail 1 / cancelled 0 / skipped 0 / todo 0`，`duration_ms 217.728959`；stdout `builder-logs/GREEN-node-test.R2.stdout.log`（2973 bytes，sha256 `5f9c29ec783873cffc345f7e062eb35b39402351e14bcc13dfed9eb1268f1af6`），stderr 空。唯一失败：`legacy and waiver` 的 oracle 断言 `actual: 'refused:original-mismatch'` vs `expected: 'refused:waiver-mismatch'`——R2 改任务侧 `authoring.waiver.substitute` 后任务/书摘要失配，来源核在 waiver 校验前先报原件/摘要不匹配。
- R2→R3 修正：保留完整合格 waived fixture，不再改任务声明，只在目录 `waivers[0].authorSeat='OtherDrafter'`（被绑定 permit 的作者席与声明替代人不符）→ 期望 `refused:waiver-mismatch`。R3 测试 58022 bytes，sha256 `9268f026ebca67ba6bd14aa37eeebff25baa51018072e879d5f2bb5d470c2eb4`；diff `builder-work/tests/r2-to-r3.test.diff`（1933 bytes，sha256 `a9072aefb8d75f20b138ea123dc7f71f72194f025773f1c9e0c3e683f1c87478`）；R3 全 diff `builder-work/tests/r3.test.diff`（59118 bytes，sha256 `97e30547e4a25b2c51c799bb6c558f38f5f51f8e43020a0a934acac6ce54d945`）。
- R3 重跑：exit 0，`tests 14 / pass 14 / fail 0 / cancelled 0 / skipped 0 / todo 0`，`duration_ms 185.488417`；stdout `builder-logs/GREEN-node-test.R3.stdout.log`（1796 bytes，sha256 `c36d005e3c3ca06a2e82ca2c52fe8d181b83b12f79aeb5b4b50678c88c270f86`），stderr 空。原 RED 反例同条件转绿：真实现对投影一致但缺原件/签发返回 `reject source original-unavailable`，桩返回 `allow-fixture` 的差异保留在 RED 日志与 R1/R3 日志中。
- 夹具修正理由全文：`builder-logs/FIXTURE-CORRECTIONS.md`（5584 bytes，sha256 `63876bdaf2d54b4a1f4397e4770c6f4d13001d66af215da638fd23d1767a258a`）。

### 4.3 首轮五条命令中类型检查/全量检查失败（诚实保留）与 R4 仅类型修正
- 用 R3 字节在 V 跑五条命令（日志 `builder-logs/final-01-*` … `final-05-*`，不覆盖）：01 任务测试 exit 0（14/14，stdout a1cdd587…）、02 回归 exit 0（58/58，stdout 26aea82c…）、04 docs:check exit 0（bde2c7b4…）；**03 `npm run typecheck` exit 1**（stdout 4186 bytes，sha256 `516579b136f6ce0aea5b9cf5eecdd1e572e93ed536fae67687eb6e8e4960d7b5`，stderr 空）；**05 `npm run check` exit 1**（stdout 4247 bytes，sha256 `17834ab6c7222d96f21cd1f38ffcfff9168ac46eec712264537792b4b449133f`，stderr 空）。两份失败输出中的 `error TS` 全部指向 `tests/e1-preflight.test.ts`：22 处 TS2739（故意畸形的 `Record<string, any>` 刺激传给需 `E1PreflightInput` 的调用）与 1 处 TS6133（`tests/e1-preflight.test.ts:550` 未使用的 `label` 绑定）；产品源码无诊断。
- R3→R4 仅类型修正（运行时行为不变）：加 `const runPreflight = (input: any): any => preflightE1Fixture(input);` 类型擦除包装，29 处直接调用改名为 `runPreflight(`，legacy 循环解构去掉未用 `label`；产品 `src/core/e1-preflight.ts` 未动。详见 `builder-logs/TYPE-FIX-R4.md`。R4 测试 58122 bytes，sha256 `488463f782da44d2026cf5355be6e455930f6b78e7cdd69ff6b5125a4f3c4c73`；diff `builder-work/tests/r3-to-r4.test.diff`（14927 bytes，sha256 `9a8c28c684f70da636b83f1817aa7a85503745a695525355ef984c8ae86e58cd`）；最终全 diff `builder-work/tests/r4.test.diff`（59222 bytes，sha256 `76e83274d09b02d305c82da4daf9ff8764ba702f9962c88852da6b962ab7f8f2`）。
- R4 在 V 的调试性单独 typecheck（`npm run typecheck`）exit 0：`builder-logs/typecheck-after-fixtype.stdout.log`（48 bytes，sha256 `a49c5e2592f30dbe130a4a477f1c1ebc4be43978f9c02d548bf255b715a5c024`），stderr 空；随后以 R4 同一字节跑正式五条命令（下节 `final2-*`）。

## 5. 最终五条命令（V=独立验证副本，R4 字节；顺序执行）

cwd 均为 `/private/tmp/pf-e1-preflight.yILaIb/verify/repo`，均 exit 0；stderr 全为空（0 bytes，sha256 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`）。每组日志存于 `D/builder-logs/final2-<序号>-<名>.{stdout.log,stderr.log,exit,meta.txt}`。

| # | 命令 | 起止 UTC（2026-12-19） | exit | 计数（tests/pass/fail/cancelled/skipped/todo） | 关键原始输出 | stdout 日志（bytes, sha256） / meta sha256 |
|---|---|---|---|---|---|---|
| 1 | `node --test tests/e1-preflight.test.ts` | 16:34:16Z–16:34:16Z | 0 | 14 / 14 / 0 / 0 / 0 / 0，duration_ms 181.069083 | 14 个测试全 `✔`（含 observer calibration、positive、capture once、mode、snapshot、legacy/waiver、来源身份、独立期望引用、identity mutation、digest、projection unilateral、precedence、alignment、static purity） | `final2-01-task-test.stdout.log` 1800 B `bbbc458ffa0998dcb05486ea2850eba27775f81b6d0e8d373e3fe8577102a617` / meta `c0eb9943fecc3d50817cc536b4a06ae33315fcade10b2ded25ed441f1b220496` |
| 2 | `node --test tests/authoring.test.ts tests/authoring-source-evidence.test.ts tests/e1-projection.test.ts tests/contract-seal.test.ts` | 16:34:16Z–16:34:48Z | 0 | 58 / 58 / 0 / 0 / 0 / 0，duration_ms 32159.435541 | 四套既有回归全通过（无 `✖`） | `final2-02-regression.stdout.log` 6052 B `28ecd2636006bff54fa7f5f464954f2439040255b0579c07e620304ea34cde92` / meta `5fee25f7430de8741caf2212bc4be5d49d2263dcedbfbd51ee9f04d102355578` |
| 3 | `npm run typecheck` | 16:34:48Z–16:34:49Z | 0 | 不适用（tsc） | stdout：`> project-flow@0.1.0 typecheck` / `> tsc --noEmit`（无诊断） | `final2-03-typecheck.stdout.log` 48 B `a49c5e2592f30dbe130a4a477f1c1ebc4be43978f9c02d548bf255b715a5c024` / meta `a052ccd7a1993fbad0afb86ac39a4252f6c8ca8d312d049bd913165a3d85f50b` |
| 4 | `npm run docs:check` | 16:34:49Z–16:34:49Z | 0 | 不适用 | stdout 含 `文档校验通过（启动包 v4.6，工具 0.1.0）。` | `final2-04-docs-check.stdout.log` 121 B `bde2c7b4683dcac51a49250bbb221463c343833faa8a44b2e68a24fd88516880` / meta `a024b160367a231261dc6d1411920a834ee0356ba18d35b8dff0d38861edd499` |
| 5 | `npm run check` | 16:34:49Z–16:41:23Z | 0 | 1 520 / 1 520 / 0 / 0 / 0 / 0，duration_ms 393090.577042（该命令先 `npm run typecheck` 再 `node --test tests/*.test.ts`，含新增 14 测试与全部既有测试） | 全量测试与内嵌 typecheck 均通过，无 `✖` | `final2-05-check.stdout.log` 216587 B `ca16ea2beefd3fa3edaa4fbc8490444e3b2725ae046aae92384837eea03ddfea` / meta `e0072f2e52b7916e97b696ab8b39b433e02b6ee0cb779fc2a1e400a615578d4b` |

注：第 5 条由工具启动后运行约 394 秒，前一次尝试有中断风险，最终通过等待日志与 exit 文件确认本次 `final2-05-check.exit`=0 且 meta 记录 end 16:41:23Z；只计这一次完整运行，不套用任何历史数量。

## 6. 证据清单与复算方法（manifest.json）

- `docs/engineering/evidence/PF-E1-PREFLIGHT-01/manifest.json` 顶层记 `schema_version:1`、`id:'PF-E1-PREFLIGHT-01'`、`plan_version:1`、`base_commit`=实得 S、`executor:'e1-preflight-builder'`、`files` 恰 4 项（唯一仓相对 path、原始 bytes、64 位小写 hex sha256）：`src/core/e1-preflight.ts`、`tests/e1-preflight.test.ts`、`docs/engineering/evidence/PF-E1-PREFLIGHT-01/matrix.md`、`docs/engineering/evidence/PF-E1-PREFLIGHT-01/verification.md`。不含自身、回执、未来提交号或日志。
- 复算：`python3` 读 manifest 逐项对白名单核 `path` 唯一、`os.path.isfile` 为普通文件（非链接）、`len(bytes)==bytes`、`hashlib.sha256(bytes).hexdigest()==sha256`，并对照 V 两件与 D/F git blob（`git cat-file -p` 或 `git show <commit>:<path>` 重算）；白名单独立枚举恰为上述四件。清单自身原始 sha256 记在回执（F 之前写）——本文件不内嵌它以免自引用。实测清单自身 sha256、D/F 全文与树见回执及 `builder-logs/BUILDER-REPORT.md`（终检后仓外记录）。

## 7. 失败、限制与未覆盖（如实）

- 已发生的失败均已保留且不计入通过：RED exit 1（3/14 通过，11 失败）；R1 exit 1（11/14）；R2 exit 1（13/14）；首轮 final 的 typecheck 与 check exit 1（仅测试类型错误，R4 修正）；这些不因最终绿而抹去。
- 测试为隔离环境的合成夹具；未使用真实仓库路径、真实证据、真实审批或外部模型/网络。V 的 `.scratch/` 为全量测试运行产生的被忽略临时目录（仅 V），不属交付。
- C4 观察器仅为测试侧内存计数（手动可触发校准），所有预检路径断言计数 0/事件空/输入与目录不变/哨兵不泄漏；它只能证明测试调用链，不证明系统调用层面的零副作用；静态词法亦不等于运行期证明。真实四入口未接线、未测。
- 本片不交付也不验证：正式信任根、真实原件库、签发撤销、例外投影/无封本模式、四入口接入、正式 E1 放行；任何结果 `releaseAuthorized:false`。
- 未运行 gate / merge / push / release / 模型调度；未修改任何既有源码、测试、包书、配置或共享目录（V 与交付仓各自只新增允许路径；仓外仅 builder-work/builder-logs）。

## 8. R1 纠错重交付（新尝试；旧 F 保留 BLOCKED，不改旧历史）

- **依据（只读）**：外部 R1 发行 `/private/tmp/pf-e1-preflight.yILaIb/rework-r1/ISSUANCE-PF-E1-PREFLIGHT-01-R1.md`（sha256 `b8b6f02dda7d95e29173493f4f0ce1d2814a0cbd273fc99bb9c10ca6e94ae2c5`）与同名 `.json`（sha256 `17740d13ea7c3d23e5d13fc14c833e9465db9a3324459e2f83f4ad25086ff3a7`）、`paths.txt`（sha256 `738528a69d38d29be79e5058015a05b6049da1cd1b7db1a609844634fb703fd6`）。issuanceId `PF-E1-PREFLIGHT-01-R1-48abed14`，issuedAt `2026-12-19T16:47:45Z`，validUntil `2026-12-20T16:47:45Z`；authority 为 DSH PF main lead 的程序性记录（非密码学签名）；状态：从同一 S 的全新纠错尝试，旧尝试原样冻结且在 C5 为 BLOCKED。
- **旧尝试复核（只读，未改任何字节）**：旧交付仓 `/private/tmp/pf-e1-preflight.yILaIb/repo` 停在旧 F `610de14e073e0c28a14ae899e08ce41ffa9fe10f`（tree `dc0b1a8e82bcdb2fdb83e696a5641253516716d3`，唯一父旧 D `4c815553d4edad7d7cead8c1088895699907a3be`）；旧 F 上 `git diff --check S` exit 2，原文两行：`docs/engineering/evidence/PF-E1-PREFLIGHT-01/verification.md:92: new blank line at EOF.`、`docs/engineering/tasks/交付-PF-E1-PREFLIGHT-01.md:143: new blank line at EOF.`。旧 F、旧 repo、旧 verify、旧 logs、原件、包书均未修改；旧 F 不得当已通过，未 amend/rewrite。
- **新写区与隔离**：新交付仓 R=`/private/tmp/pf-e1-preflight.yILaIb/rework-r1/repo`，分支 `layout/pf-e1-preflight-01-rework`，开工实查 HEAD=S=`48abed144184fd0ca54a5e4659858db52f05422f`、tree=`c78ca8814acdbcc0426ce295da28771d997be458`、`rev-list --parents -n 1 S` 唯一父=`3e895c41bb6d978fb46b47071aecb9e2b2649c55`；`git status --porcelain=v1 --untracked-files=all --ignored` 空（R 无 node_modules）。新验证副本 V=`/private/tmp/pf-e1-preflight.yILaIb/rework-r1/verify/repo`，detached HEAD=S/tree 同上，独立离线 node_modules；新隔离 env 根 `E=/private/tmp/pf-e1-preflight.yILaIb/rework-r1/verify-env`；新日志只在仓外 `R/builder-logs/`（即 `/private/tmp/pf-e1-preflight.yILaIb/rework-r1/builder-logs/`），工作件只在 `R/builder-work/`。旧尝试的 logs/repo 未用于本次写入。
- **范围与复用**：只抽取旧 D 中三件同字节文件：`src/core/e1-preflight.ts`（12518 B sha256 `4029be3f3c9725966484f973cc28beed8695666b57134400a308ba9f8d2c408c`）、`tests/e1-preflight.test.ts`（58122 B sha256 `488463f782da44d2026cf5355be6e455930f6b78e7cdd69ff6b5125a4f3c4c73`）、`docs/engineering/evidence/PF-E1-PREFLIGHT-01/matrix.md`（33931 B sha256 `b372f9d35e7adf9581fb3ccaef46ec255176b534a5e1fcd78557d0d03f366925`）；三件写入 R 与 V 后逐件 sha256 实算与旧 D blob 相同。仅本文件（去多余结尾空行并加本记录）与 `manifest.json`（重算 verification 项 bytes/sha）、回执（重写元数据与绑定）变化；未改代码、测试、合同、既有文件、任务包/书。
- **新 V 上五条最终验证（本次新尝试；顺序执行；cwd 均为 V；均 exit 0；stderr 均空 0 B，sha256 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`）**。每组日志为 `R/builder-logs/final-<序号>-<名>.{stdout.log,stderr.log,exit,meta.txt}`（全新文件，现存证据未覆盖、未重造）。

| # | 命令 | 起止 UTC（2026-12-19） | exit | 计数（tests/pass/fail/cancelled/skipped/todo） | 关键原始输出 | stdout 日志（bytes, sha256） / meta sha256 |
|---|---|---|---|---|---|---|
| 1 | `node --test tests/e1-preflight.test.ts` | 16:48:59Z–16:48:59Z | 0 | 14 / 14 / 0 / 0 / 0 / 0，duration_ms 205.377792 | 14 个顶层测试全 `✔` | `final-01-task-test.stdout.log` 1803 B `e757e1a90f88c5a307ec435d98db24df2223103291d268f699c0e38fdeb8ed54` / meta `b0334cf97e8667d2ff6410b668da269aca0917289bd5ac8da4e1dd4bfee470c8` |
| 2 | `node --test tests/authoring.test.ts tests/authoring-source-evidence.test.ts tests/e1-projection.test.ts tests/contract-seal.test.ts` | 16:49:00Z–16:49:31Z | 0 | 58 / 58 / 0 / 0 / 0 / 0，duration_ms 31322.086459 | 四套既有回归全通过（无 `✖`） | `final-02-regression.stdout.log` 6055 B `6f4c4398f581d520dcebf60d777e3dc93100c27ffbc539911afb6e41915af22e` / meta `012c4fd734cf2c4a4bca280f178e05c12509f609f29c2c07052364cbc800e30b` |
| 3 | `npm run typecheck` | 16:49:31Z–16:49:33Z | 0 | 不适用（tsc） | `> project-flow@0.1.0 typecheck` / `> tsc --noEmit`，无诊断 | `final-03-typecheck.stdout.log` 48 B `a49c5e2592f30dbe130a4a477f1c1ebc4be43978f9c02d548bf255b715a5c024` / meta `05f469cd5dbb76a613e1fb12d42647f65144a395683ebbf7214d242952af1c2b` |
| 4 | `npm run docs:check` | 16:49:33Z–16:49:33Z | 0 | 不适用 | `文档校验通过（启动包 v4.6，工具 0.1.0）。` | `final-04-docs-check.stdout.log` 121 B `bde2c7b4683dcac51a49250bbb221463c343833faa8a44b2e68a24fd88516880` / meta `7328298a4f38c1be414d063ad64909051601eb56ab4463e372c8f4cd77cb77d6` |
| 5 | `npm run check` | 16:49:36Z–16:53:38Z | 0 | 1520 / 1520 / 0 / 0 / 0 / 0，duration_ms 240786.579584（该命令先内嵌 `npm run typecheck`（tsc --noEmit）通过，再 `node --test tests/*.test.ts` 含新增 14 测试与全部既有测试） | 先内嵌 typecheck 通过，再全量测试通过，无 `✖` | `final-05-check.stdout.log` 217023 B `9bcc3904d66bd96ddad952de0ea23ee19c3ada85f449a9f509688f26a245c226` / meta `bee7a785742668e281bb34549f6fc7a28ae3f32e85b3fcf6845fda27ac89702a` |

- 第 5 条由 `run_in_background` 启动（job id `bash-a378b199e4dc4e49`）并用 `job_output(wait:true)` 同步收回完成结果（job status completed，detail exit code 0）；命令包装器写入的 `final-05-check.exit` 为 `0`（sha256 `9a271f2a916b0b6ee6cecb2426f0b3206ef074578be55d9bc94f6f3fe3ab86aa`），meta 记 start 16:49:36Z / end 16:53:38Z；stdout 217023 B 全量完整（尾部汇总 `ℹ tests 1520 / pass 1520 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 240786.579584`），stderr 0 B。不把任何部分日志当通过；仅此次完整实测计数。
- 环境/版本/隔离：`final-env.txt` 1377 B sha256 `4f8abc9dfc6c65f6cfc889e8dc4b915926a6ea943781ee8bd7a94523a9dead05`（记录时间 2026-12-19T16:48:56Z）：Darwin Bookie.local 27.2.0 arm64；macOS 27.2.1 26B131；`/usr/local/bin/node` v24.14.1；`/usr/local/bin/npm` 11.11.0；`/opt/homebrew/bin/git` 2.34.0；TZ CST+0800；actor `e1-preflight-builder`；cwd=V。每个 shell 先 `unset` 所有 `PF_*`、`NO_COLOR`、`FORCE_COLOR`、proxy 变量，再 `PF_E1_BASE=48abed144184fd0ca54a5e4659858db52f05422f`、`HOME=E/home`、`FLOW_HOME=E/flow-home`、`XDG_CACHE_HOME=E/xdg-cache`、`XDG_CONFIG_HOME=E/xdg-config`、`XDG_DATA_HOME=E/xdg-data`、`npm_config_cache=E/npm-cache`、`TMPDIR=E/tmp`、`GIT_CONFIG_NOSYSTEM=1`、`GIT_CONFIG_GLOBAL=E/empty.gitconfig`、`npm_config_offline=true`。每条 `final-*.meta.txt` 均记 actor、cwd=V、head=S、head_tree=c78ca881…、base=S、命令与起止时间。
- V 终态复核：`rev-parse HEAD`=S、`HEAD^{tree}`=c78ca881…（detached）；`git status --porcelain=v1 --untracked-files=all` 仅两行 `?? src/core/e1-preflight.ts`、`?? tests/e1-preflight.test.ts`，两件 sha256 与旧 D/新 R 相同；V 未提交。全量测试在仅 V 产生被 .gitignore 忽略的 `.scratch/` 临时目录（`--ignored` 可见，全在 `.scratch/` 下；交付仓 R 无此目录、无 node_modules）。
- **本次 R1 变更与清单**：本文件旧 19062 B sha 62fd929b… 改为新字节（见 manifest.json 第 4 项 bytes/sha256）；`matrix.md` 未改；`src`/`tests` 未改。`manifest.json` 重算后自身 bytes/sha256 与本回执 sha256 由回执记录（本文件不内嵌新 manifest 自身或回执摘要以免循环）。复算方法同 §6：白名单独立枚举恰 4 件；Python 校验顶层字段与每项 path/bytes/sha256 对工作区、D2 blobs、F2 blobs 均匹配；不含 manifest 自身、回执、未来提交或日志。
- **R1 未重做的事情与未验证**：代码/测试字节与旧 D 完全相同，故首红、R1–R4 中间失败日志沿用旧尝试原记录（仓外旧 `D/builder-work`、`D/builder-logs`）作为证据链，不重造、不覆盖；本次仅重跑最终五条并记录新日志。D2/F2 的实际提交/tree、回执 sha256、F2 上四项终检（`git diff --check S` 等）在形成后仅记仓外 `R/builder-logs/`（例如 `F-final-*.{stdout.log,stderr.log,exit,meta.txt}` 与 `BUILDER-REPORT.md`），本文件不预报；未做独立审计、正式 gate、merge、push、release，正式 E1/信任根/真实原件库/四入口接线仍属范围外未验证。
- **C5 阻断修复点**：本文件结尾由旧的多余空行改为恰好一个换行（且回执同样处理）；旧 F 仍 BLOCKED，不作通过。
