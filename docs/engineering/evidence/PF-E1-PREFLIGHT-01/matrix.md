# PF-E1-PREFLIGHT-01 · 拒绝矩阵与实测记录（matrix.md）

本文件对应 `tests/e1-preflight.test.ts`（final R4，58122 bytes，sha256 `488463f782da44d2026cf5355be6e455930f6b78e7cdd69ff6b5125a4f3c4c73`）的 14 个测试块。表中「实际组合结果」均为对被调函数返回值的 `assert.deepEqual` 精确断言：允许恒为 `{kind:'allow-fixture',fixtureOnly:true,releaseAuthorized:false}`，拒绝恒为 `{kind:'reject',stage,reason,fixtureOnly:true,releaseAuthorized:false}`；两枚标记在每个结果中都存在，故下表不再逐行重复。所有测试调用均断言不抛错、输入原始字节与 pins 不变（`observeCall` 的 before/after `bytesFingerprint` 与目录深快照）、结果 JSON 不含测试哨兵 `SENTINEL`。

「来源/投影独立结论」列由测试侧在调用组合函数前直接调用既有两核得到并断言（`observeCall` 的 `oracle`）：`source = eligible:<astra|waiver|legacy>` 或 `refused:<code>`；`projection = consistent` 或 `rejected:<CODE>`。它们证明组合函数对每个刺激的两侧独立判断，不是期望值的来源（期望是手写常量 `allowResult()`/`rejectResult(stage,reason)`）。未调用阶段注明短路：组合函数按 mode → snapshot → source → applicability → issuance → projection → alignment 顺序，首错即返回；表中「来源/投影独立结论」仍是测试侧两核各自跑出的独立结论，不代表组合函数在该次调用中真的进入了那些阶段。

## 0. 公共夹具与生成方法（可重演）
- 种子 `SEED = 'PF-E1-PREFLIGHT-01::fixture-seed::2026-12-20::v1'`；全部夹具为合成数据。
- 身份派生：`id = 'PF-E1-FIX-' + sha256(SEED+'|identity|'+label)[0:10].toUpperCase()`；`version = 1 + (parseInt(sha256(SEED+'|version|'+label)[0:8],16) % 4)`；`body = '正文 ' + label + ' ' + sha256(SEED+'|body|'+label)[0:20] + '\n'`。不同 label 得到不同 id/版本/正文；alpha、beta 还断言两组规范摘要、taskRaw、bookRaw、sealRaw、approvalRef 互不相同。
- 每夹具一个隔离目录：`mkdtempSync(join(tmpdir(),'pf-e1-preflight-'))`，TMPDIR 指向隔离的 `D/verify-env/tmp`；目录下写入 seed 文件与 `fixture.json`（seed+spec）并回读，测试 after 钩子清理；无真实仓库路径、证据或审批数据。
- 测试侧自有规范化序列化器 `localCanonical` 与 `sha256`（node:crypto）构造合成 fixture：`P.authoring = {output_ref:'fixture/'+id+'/v'+version, seat:'Astra'}`、`dispatch_contract = {plan_version, schema_version:1, seal_path:'fixture.seal'}`、`projection_profile:'PF-E1-PAIR-1'` 等；`A = H(localCanonical([P, baseBook]))`，`Q.authoring.content_sha256 = A`，`T = H(localCanonical(Q))`，片段含 `assets[0].sha256=T` 且 `fixture_only:true`，`R = H(fragmentText)`，最终包 `dispatch_contract.seal_sha256 = R`，书内声明 `content_sha256: A`；`taskRaw/bookRaw/sealRaw` 为三段原字节 SHA-256；签发表 `signerId:'fixture-signer'`、`status:'fixture-approved'`、`authorSeat:'Astra'`、`approvalRef:'fixture-approval-'+sha12(SEED+'|approval|'+id+'|'+version)`；目录 `{mode:'synthetic-only', trustedFixtureSignerId:'fixture-signer', trustedFixtureOwnerId:'fixture-owner', originals:[original], issuances:[issuance], legacy:[], waivers:[]}`。
- 冻结校准向量（仅校准测试侧构造，不导入旧测试）：`id 'PF-E1-FIX-A'`，version 1，body `'甲\ncontent_sha256: body\n'`，实测并断言 `canonicalSha256 b982cd46d1e1dee3f0f06757d1bb1a1e204af03fd9d04516c611091ee19b0bd3`、`taskProjectionSha256 da24d2210c9ac9eecc2fd6643eb10f501510d3fda3e99ad7add952345eaf43c9`、`sealRaw fb185354bed6d54862f040f471203233ac77579241000724c1b3f5c5c07b10e3`、`taskRaw b107c9aebc47fc56344ba759d786ee287090d5b2dde473b67d6704cef521ef1d`、`bookRaw b6003228f781fd556e09d8492c1374c6e7bfd6069b02f816dd44b24bf47c8eb7`。

## 1. 正例（3 枚来源正例 + 校准复调）

| 用例名 | 刺激差异 | 保持不变的对照 | 来源/投影独立结论 | 实际组合阶段与结果 |
|---|---|---|---|---|
| frozen-calibration | 冻结向量 `PF-E1-FIX-A` v1 合成 Astra 包书 + 自建目录 + 期望引用=签发 approvalRef | 全链一致 | source eligible:astra；projection consistent | allow-fixture |
| positive-alpha | 种子派生 label `positive-alpha` 的全套自建 fixture（独立 id/版本/正文/摘要/引用） | 自身目录/原件/签发/引脚一致 | source eligible:astra；projection consistent | allow-fixture |
| positive-beta | 种子派生 label `positive-beta`，与 alpha 的 id、正文、canonical、taskProjection、sealRaw、taskRaw、bookRaw、approvalRef、taskText 均不同（断言不等） | 自身目录/原件/签发/引脚一致 | source eligible:astra；projection consistent | allow-fixture |
| frozen-recall | 对同一冻结输入再次调用（无状态重调） | 与 frozen-calibration 同一对象 | 同 frozen-calibration | allow-fixture（与首次 deepEqual） |
| identity-version-plus（第三枚独立身份，见 §8） | plan_version+1 且 output_ref/dispatch_contract.plan_version 同步重建，重新生成整套 original/issuance/seal | 自身更新后的目录与引脚全部一致 | source eligible:astra；projection consistent | allow-fixture |

## 2. 快照只取一次与输入不变（test `capture once: …`，行 334–381）

| 用例名 | 刺激差异 | 保持不变的对照 | 来源/投影独立结论 | 实际组合阶段与结果 |
|---|---|---|---|---|
| lazy-getters-once | input/projection/pins 全部为带计数 getter 的惰性对象（mode, profile, task, book, sealFragment, pins, pin.taskRaw, pin.bookRaw, pin.sealRaw, expectedApprovalRef） | getter 返回值与普通对象同一 valid fixture | 读数断言 `{mode:1,profile:1,task:1,book:1,sealFragment:1,pins:1,'pin.taskRaw':1,'pin.bookRaw':1,'pin.sealRaw':1,expectedApprovalRef':1}` | allow-fixture；各字段恰读一次，observer 计数全 0 |
| repeated-same-input | 同一普通 input 连续/再次调用（observeCall 两次 + runPreflight 一次） | valid fixture | source eligible:astra；projection consistent（首次）；后续同值重复 | allow-fixture ×3，结果 deepEqual，observer 全 0 |
| in-place-byte-mutation | 首次调用后原地把 `projection.task[0]` 由 `{` 改为 `[`（不再 JSON 对象）后重调 | book、sealFragment 字节不变（断言其 sha 仍等于 bookRaw/sealRaw） | 首调 oracle eligible:astra+consistent；变异后 source 侧 invalid-task-json（oracle 非必须，重调断言返回） | 首调 allow-fixture；重调两次均 reject source invalid-task-json（未复用旧结果/未缓存） |

## 3. 模式与边界（test `mode boundary: …`，行 387–454；test `snapshot boundary: …`，行 460–516）

| 用例名 | 刺激差异 | 保持不变的对照 | 来源/投影独立结论 | 实际组合阶段与结果 |
|---|---|---|---|---|
| mode-input-invalid | 顶层 input 为 null、undefined、42、'fixture'、[]、true | — | 两核未调用（短路） | reject mode input-invalid |
| mode-not-fixture（8 例） | 有效 fixture 上 mode 删去/`''`/`'auto'`/`'formal'`/`'real'`/`'Fixture'`/`'projection'`/`1`；projection、expectedApprovalRef、catalogue 均为抛错读哨兵 getter | 其余合法字段与目录同一有效 fixture | 未调用（短路）；断言三个载荷 getter 读取次数和为 0 | reject mode mode-not-fixture，无抛错、无哨兵泄漏 |
| catalogue-not-synthetic-only（11 例） | mode='fixture' 下 catalogue 删去/null/[]/'synthetic-only'/7/{}/{mode:''}/{mode:'auto'}/{mode:'formal'}/{mode:'real'}/{mode:'fixture'}；projection、expectedApprovalRef 为抛错 getter | mode 合法 | 未调用（短路）；断言两载荷 getter 读取次数和为 0 | reject mode catalogue-not-synthetic-only，无抛错 |
| mode-getter-throws | mode 为抛错 getter；另测整体抛错 Proxy | — | 未调用（短路） | reject mode input-unreadable，哨兵不在结果 JSON |
| catalogue-getter-throws | mode='fixture'，catalogue 为抛错 getter | mode 合法 | 未调用（短路） | reject mode input-unreadable，哨兵不在结果 JSON |
| projection-missing-or-nonrecord | projection 删去/null/undefined/42/'projection'/[]/true | mode 与目录合法 | 未调用（短路） | reject snapshot snapshot-invalid |
| segment-nonbytes（每段 9 例×3 段） | task/book/sealFragment 之一为 undefined/null/'text'/42/[]/{}/new ArrayBuffer(8)/new Uint16Array(4) 或删去 | 其余两段与目录有效 | 未调用（短路） | reject snapshot snapshot-invalid |
| segment-empty-or-oversize（每段 2 例×3） | 某段 new Uint8Array(0)（空）或原字节前补零至 262145 字节（>262144） | 其余段与目录有效 | 未调用（短路） | reject snapshot snapshot-bounds |
| segment-shared-buffer（每段 1 例×3） | 某段改为共享 `SharedArrayBuffer` 支撑的 Uint8Array（内容与合法值相同） | 其余段与目录有效 | 未调用（短路） | reject snapshot snapshot-shared-buffer |
| segment-invalid-utf8（每段 2 例×3） | 某段前加 UTF-8 BOM `EF BB BF`，或尾部追加非法字节 `C3 28` | 其余段与目录有效 | 未调用（短路） | reject snapshot snapshot-invalid-utf8 |
| segment-standalone-copy（每段 1 例×3） | 某段换成 `original.slice()` 独立复制品（非共享） | 内容不变 | source eligible:astra；projection consistent（隐含，测试只断言组合结果） | allow-fixture（`<key> standalone copy is readable`） |
| task-subarray-view | task 为大 buffer 的 `subarray` 视图（前 5 字节偏置，按视图长度取） | 视图字节与合法 task 相同 | 未调用独立 oracle | allow-fixture（只复制视图自身字节） |
| snapshot-getter-throws（2 例） | projection 为在 `task` 上抛错的 Proxy；或 projection 对象 profile getter 抛错 | mode 与目录合法 | 未调用（短路） | reject snapshot snapshot-unreadable，哨兵不在结果 |
| expected-ref-getter-throws | expectedApprovalRef 为抛错 getter（先删再 defineProperty） | 包书、目录、投影全有效 | source eligible:astra、projection consistent（stage 未达） | reject issuance issuance-unreadable（读期望引用处捕获），哨兵不在结果 |

## 4. 声明与旧包 / waiver（test `legacy and waiver: …`，行 522–582）

| 用例名 | 刺激差异 | 保持不变的对照 | 来源/投影独立结论（测试侧 oracle） | 实际组合阶段与结果 |
|---|---|---|---|---|
| legacy-eligible-positive | 从基础 fixture 的最终包删除 `authoring`，重算 taskRaw 与 pins.taskRaw；目录 legacy 提供匹配 taskId/planVersion/packageBytesSha256/ownerId='fixture-owner'/status='fixture-approved'/approvalRef='fixture-legacy-approval' 的旧批准 | 书文本保持、合成目录自建、期望引用=旧批准引用 | source eligible:legacy；projection rejected:IDENTITY（旧包无 authoring，不在 PF-E1-PAIR-1 内） | reject applicability legacy-out-of-scope（来源正例但超出 Astra 联合域） |
| legacy none | 删除 authoring 的旧包文本；legacy=[] | 合法书/目录/引脚 | source refused:missing-legacy-approval；projection rejected:IDENTITY | reject source missing-legacy-approval |
| legacy self-claimed | 包内仅加 `legacy:true`/`authoring_mode:'legacy'` 自述，legacy=[] | 同上 | source refused:missing-legacy-approval；projection rejected:IDENTITY | reject source missing-legacy-approval |
| legacy permit wrong version | 旧批准 `planVersion = base.version+1` | 同上 | source refused:missing-legacy-approval；projection rejected:IDENTITY | reject source missing-legacy-approval |
| legacy permit wrong bytes | 旧批准 `packageBytesSha256=sha256('other-package')` | 同上 | source refused:invalid-legacy-approval；projection rejected:IDENTITY | reject source invalid-legacy-approval |
| legacy duplicate permits | legacy 数组两枚（第二枚 approvalRef 改为 'fixture-legacy-approval-2'） | 同上 | source refused:ambiguous-legacy-approval；projection rejected:IDENTITY | reject source ambiguous-legacy-approval |
| legacy permit wrong owner | 旧批准 `ownerId='other-owner'` | 同上 | source refused:invalid-legacy-approval；projection rejected:IDENTITY | reject source invalid-legacy-approval |
| legacy permit wrong status | 旧批准 `status='approved'`（非 fixture 前缀） | 同上 | source refused:invalid-legacy-approval；projection rejected:IDENTITY | reject source invalid-legacy-approval |
| legacy permit empty approvalRef | 旧批准 `approvalRef=''` | 同上 | source refused:invalid-legacy-approval；projection rejected:IDENTITY | reject source invalid-legacy-approval |
| own authoring null is not legacy | 现有包（保留 `authoring:null`），配完全有效的旧批准 permit | 书/目录/引脚合法 | source refused:invalid-authoring；projection rejected:IDENTITY | reject source invalid-authoring（不得伪作 legacy） |
| waiver-eligible-positive | 种子派生 Astra… 实为 seat 'Drafter' 的合成 waiver 任务：authoring.waiver={approval_ref:'fixture-waiver-approval-'+sha10(SEED+'|waiver-approval'), reason:'synthetic fixture waiver for isolation testing only', substitute:'Drafter'}；目录 waivers 提供匹配 permit（authorSeat:'Drafter' 等断言） | 包/书/原件/签发/引脚/期望引用自洽 | source eligible:waiver；projection rejected:IDENTITY | reject applicability waiver-out-of-scope（来源正例但超出 Astra 联合域） |
| waiver reason changed | 目录 waivers[0].reason 改为 'a different reason' | 任务声明与其余 permit 字段不变 | source refused:waiver-mismatch；projection rejected:IDENTITY | reject source waiver-mismatch |
| waiver approvalRef rotated | 目录 waivers[0].approvalRef='fixture-waiver-approval-other' | 同上 | source refused:waiver-unavailable；projection rejected:IDENTITY | reject source waiver-unavailable |
| waiver duplicate permit | 目录 waivers 推入同一 permit 的副本 | 同上 | source refused:ambiguous-waiver；projection rejected:IDENTITY | reject source ambiguous-waiver |
| waiver owner changed | 目录 waivers[0].ownerId='other-owner' | 同上 | source refused:waiver-mismatch；projection rejected:IDENTITY | reject source waiver-mismatch |
| waiver substitute seat differs | 声明与原件/签发不动，只改目录 waivers[0].authorSeat='OtherDrafter' | 同上（只有 permit 的 authorSeat 破坏） | source refused:waiver-mismatch；projection rejected:IDENTITY | reject source waiver-mismatch |
| waiver object on Astra seat | Astra 任务的 authoring 额外带 waiver 对象（approval_ref 'fixture-waiver-on-astra' 等） | 目录原件/签发按该任务重建 | source refused:waiver-mismatch；projection rejected:IDENTITY | reject source waiver-mismatch |
| waived + wrong expected ref | 合格 waived fixture，但 expectedApprovalRef='fixture-approval-not-issued' | waived 任务/目录引脚有效 | source eligible:waiver；projection rejected:IDENTITY | reject applicability waiver-out-of-scope（适用性先于签发环节/期望引用比对） |

以上 legacy/waiver 各例在 `observeCall` 中先由测试侧独立检查两核结论，确认缺书等早错没有抢先命中，再断言组合函数结果与首错阶段。

## 5. 来源侧身份与签发表（test `source-side identity and approval records: …`，行 588–614；test `independent expected approval ref: …`，行 616–630）

下表所有行保持投影侧独立结论 `projection consistent`（测试侧对被改目录的同一包书直接调用 `inspectE1Projection` 仍为 consistent），组合函数首错在 source 阶段（或下表注明的 issuance）。来源独立结论与组合返回的 source 阶段 reason 相同。

| 用例名 | 刺激差异（只改目录或期望引用） | 保持不变的对照 | 来源/投影独立结论 | 实际组合阶段与结果 |
|---|---|---|---|---|
| original-missing | catalogue.originals=[] | 包书/投影/其余目录不动 | source refused:original-unavailable；projection consistent | reject source original-unavailable |
| original-duplicated | originals 推入同一 original 副本 | 同上 | refused:ambiguous-original；consistent | reject source ambiguous-original |
| original-book-tampered | originals[0].originalBook += '尾' | 同上 | refused:original-mismatch；consistent | reject source original-mismatch |
| original-json-tampered | originals[0].originalJson += ' ' | 同上 | refused:original-mismatch；consistent | reject source original-mismatch |
| original-digest-tampered | originals[0].originalBytesSha256=sha256('other-original') | 同上 | refused:original-mismatch；consistent | reject source original-mismatch |
| issuance-missing | issuances=[] | 同上 | refused:issuance-unavailable；consistent | reject source issuance-unavailable |
| issuance-duplicated | issuances 推入同一 issuance 副本 | 同上 | refused:ambiguous-issuance；consistent | reject source ambiguous-issuance |
| issuance-wrong-signer | issuances[0].signerId='other-signer' | 同上 | refused:issuance-mismatch；consistent | reject source issuance-mismatch |
| issuance-signer-is-author | issuances[0].signerId=fixture 的 authorSeat（'Astra'） | 同上 | refused:issuance-mismatch；consistent | reject source issuance-mismatch |
| issuance-wrong-status | issuances[0].status='approved' | 同上 | refused:issuance-mismatch；consistent | reject source issuance-mismatch |
| issuance-author-digest-tampered | issuances[0].canonicalSha256=sha256('other-author-digest') | 同上 | refused:issuance-mismatch；consistent | reject source issuance-mismatch |
| issuance-original-digest-tampered | issuances[0].originalBytesSha256=sha256('other-original') | 同上 | refused:issuance-mismatch；consistent | reject source issuance-mismatch |
| issuance-book-digest-tampered | issuances[0].taskBookBytesSha256=sha256('other-book') | 同上 | refused:issuance-mismatch；consistent | reject source issuance-mismatch |
| issuance-approvalref-empty | issuances[0].approvalRef='' | 同上 | refused:issuance-mismatch；consistent | reject source issuance-mismatch |
| issuance-authorset-tampered | issuances[0].authorSeat='SomeoneElse' | 同上 | refused:issuance-mismatch；consistent | reject source issuance-mismatch |
| expected-ref-invalid（9 例） | expectedApprovalRef = undefined、''、'   '、42、null、{}、['x']、true，或删去该键 | 来源 eligible:astra、投影 consistent | source eligible:astra；projection consistent | reject issuance expected-approval-ref-invalid |
| expected-ref-other-fixture | expectedApprovalRef = 另一独立 fixture `expected-ref-other` 的 approvalRef（断言与 f 的不同） | source eligible:astra；consistent | 同左 | reject issuance approval-ref-mismatch |
| expected-ref-not-issued | expectedApprovalRef='fixture-approval-not-issued'（非空但未签发） | source eligible:astra；consistent | 同左 | reject issuance approval-ref-mismatch |
| expected-ref-leading-space | expectedApprovalRef=' '+f.issuance.approvalRef | source eligible:astra；consistent | 同左 | reject issuance approval-ref-mismatch（逐字比较） |
| issuance-approvalref-rotated | 目录 issuances[0].approvalRef='fixture-approval-rotated'，期望引用不变 | source eligible:astra（= '该引用仍非空且来自原件签发'）；consistent | 同左 | reject issuance approval-ref-mismatch（签发记录与独立期望不等） |

## 6. 同一身份 / output_ref / 版本 / 书交换（test `identity mutation: …`，行 632–673）

| 用例名 | 刺激差异 | 保持不变的对照 | 来源/投影独立结论 | 实际组合阶段与结果 |
|---|---|---|---|---|
| outputref-wrong-id | 包 authoring.output_ref='fixture/PF-E1-FIX-OTHER/v<version>'（按该包重建整套目录） | 自洽目录/原件/签发 | source refused:invalid-authoring；projection rejected:IDENTITY | reject source invalid-authoring |
| outputref-wrong-version-segment | output_ref='fixture/<id>/v<version+1>'（正文/plan_version 不变，重建目录） | 自洽目录 | refused:invalid-authoring；rejected:IDENTITY | reject source invalid-authoring |
| outputref-real-session-own-catalogue | session 首段改 'real'：output_ref='real/<id>/v<version>'，配套重建目录 | 全部自洽 | source eligible:astra；projection rejected:IDENTITY | reject projection IDENTITY |
| outputref-real-session-base-catalogue | 同上 'real/…' 包，但目录换基础 fixture f 的目录 | 包书自洽、引脚按新包 | source refused:original-unavailable；projection rejected:IDENTITY | reject source original-unavailable |
| version-plus-rebuilt-own-catalogue | plan_version+1 且 dispatch_contract.plan_version+1、output_ref='fixture/<id>/v<new>' 整套重建（断言 version=f.version+1） | 自洽新目录/原件/签发/引脚 | source eligible:astra；projection consistent | **allow-fixture**（第三枚独立身份，见 §1） |
| version-plus-base-catalogue | 同上重建包，但目录用基础 fixture f 的目录/pins 仍旧（照 makeInput(fx,{catalogue: makeCatalogue(f)})） | 包新书新、目录旧 | source refused:original-unavailable；projection consistent | reject source original-unavailable |
| swapped-book | 用基础 f 的包书与目录，仅把 projection.book 换成另一任务 `identity-swapped-book` 的书字节（pins.bookRaw 仍旧） | task、目录原件/签发不变 | source refused:book-declaration-mismatch；projection rejected:IDENTITY | reject source book-declaration-mismatch |
| authoring-removed | 从基础最终包删 authoring 重序列化，并更新 pins.taskRaw=sha256(removedText)；目录仍是 f 的（含 authoring 原件） | book/pins 其余字段 | source refused:missing-legacy-approval；projection rejected:IDENTITY | reject source missing-legacy-approval |

## 7. 摘要与原字节（test `digest and raw bytes: …`，行 679–746）

| 用例名 | 刺激差异 | 保持不变的对照 | 来源/投影独立结论 | 实际组合阶段与结果 |
|---|---|---|---|---|
| book-declares-other-hex | 仅把书里 `content_sha256: <canonical>` 换成另一 hex64（sha256(SEED+'|other-declared')），包仍声明 canonical | 包、原件、签发、pins 不动 | source refused:book-declaration-mismatch；projection rejected:AUTHOR | reject source book-declaration-mismatch |
| planning-self-digest | 包 authoring.content_sha256 与书声明同时填 canonicalPlanningPackageDigest(f.taskText)（断言与 canonical 不同，函数仅测试侧用于制造坏样本） | 原件/签发/pins 不变 | source refused:digest-mismatch；projection rejected:AUTHOR | reject source digest-mismatch |
| book-body-extra-char | 仅 projection.book 末尾加 '尾'（书声明不变） | 包/目录/pins 不动 | refused:digest-mismatch；rejected:AUTHOR | reject source digest-mismatch |
| task-trailing-lf | 仅 projection.task 末尾加 '\n'（包仅多尾 LF） | 书/目录/pins 不动 | refused:original-mismatch；rejected:PIN | reject source original-mismatch |
| modified-body-old-catalogue | 同 id/version 但正文改写后整套重建的新包书（断言 canonical、taskRaw 与基础不同），配基础 f 的旧目录与旧 pins（`makeInput(modified,{catalogue:makeCatalogue(f)})`） | 新包书与自身引脚自洽，仅目录是旧的 | refused:original-mismatch；consistent | reject source original-mismatch |
| modified-body-old-pins | 上述新包书配其自身新目录（old pins 与目录均按 modified 还是按 f？——此处按测试：`makeInput(modified)` 使用 modified 自己的新目录/新原件/新签发，再仅把 projection.pins 三枚全部换回旧 f 的 taskRaw/bookRaw/sealRaw） | 来源侧（新包书 + 新目录）一致合格 | source eligible:astra；projection rejected:PIN（旧 pins 与新字节不符） | reject projection PIN |
| other-catalogue | A 的包书与引脚不变，目录换另一独立 fixture `digest-other-identity` 的目录 | 包书自洽 | source refused:original-unavailable；projection consistent | reject source original-unavailable |
| other-fragment | A 的包书与引脚不变，sealFragment 换另一独立 fixture `digest-other-fragment` 的片段文本 | 包、书、目录不动 | source eligible:astra；projection rejected:ASSET | reject projection ASSET（片段先坏按 ASSET，非 POINTER） |

注（modified-body-old-pins）：该行测试断言 oracle 为 `{source:'eligible:astra', projection:'rejected:PIN'}`；old pins 不影响来源核，故来源判为合格，投影 PIN 拒绝。 (row explanation simplified: the only stale input is projection.pins; catalogue/original/issuance/seal pins stay with the newly built `modified` fixture.)

## 8. 投影单侧失败（test `projection unilateral: …`，行 752–783）

所有行来源侧独立结论均为 `source eligible:astra`（仅改 projection 字段，目录与包书不动）；组合首错 stage=projection。

| 用例名 | 刺激差异 | 保持不变的对照 | 来源/投影独立结论 | 实际组合阶段与结果 |
|---|---|---|---|---|
| profile-unknown | projection.profile='PF-E1-PAIR-9' | 包书/目录/pins 不动 | eligible:astra；rejected:FORMAT | reject projection FORMAT |
| profile-deleted | delete projection.profile | 同上 | eligible:astra；rejected:FORMAT | reject projection FORMAT |
| fragment-bad（3 例） | sealFragment 换 '{}'、另一 fixture 的片段、或原片段末尾加空格 | 同上 | eligible:astra；rejected:ASSET | reject projection ASSET（3 例） |
| pin-wrong-hex（3×3） | 对 taskRaw/bookRaw/sealRaw 逐枚改为 sha256(SEED+'|wrong-pin|'+key)（断言与正确 pin 不同） | 同上 | eligible:astra；rejected:PIN | reject projection PIN |
| pin-deleted（3） | 逐枚 delete pins.<key> | 同上 | eligible:astra；rejected:PIN | reject projection PIN |
| pin-undefined（3） | 逐枚 pins.<key>=undefined | 同上 | eligible:astra；rejected:PIN | reject projection PIN |
| pin-number（3） | 逐枚 pins.<key>=42 | 同上 | eligible:astra；rejected:PIN | reject projection PIN |
| pins-whole-bad（6） | projection.pins = undefined、null、'pins'、42、[]，或删去 pins | 同上 | eligible:astra；rejected:PIN | reject projection PIN |

## 9. 首错优先（test `first-failure precedence: …`，行 785–826）

| 用例名 | 刺激差异（多错并发） | 保持不变的对照 | 来源/投影独立结论（两核直接跑，各自首错） | 实际组合阶段与结果（先到先得） |
|---|---|---|---|---|
| source-over-projection | issuances=[] 且 profile='PF-E1-PAIR-9' | 其余同 valid | source refused:issuance-unavailable；projection rejected:FORMAT | reject source issuance-unavailable（projection 未调用，短路） |
| issuance-over-projection | expectedApprovalRef='fixture-approval-not-the-issued-one' 且 profile='PF-E1-PAIR-9' | 来源合格 | eligible:astra；rejected:FORMAT | reject issuance approval-ref-mismatch（projection 未调用） |
| projection-format-over-pin | profile='PF-E1-PAIR-9' 且 pins.taskRaw='0'*64 | 来源合格 | eligible:astra；rejected:FORMAT | reject projection FORMAT |
| projection-asset-over-pin | sealFragment='{}' 且 pins.sealRaw='0'*64 | 来源合格 | eligible:astra；rejected:ASSET | reject projection ASSET（核内 ASSET 先于 PIN） |
| snapshot-over-all | book 末字节改为 0xff（非法 UTF-8），同时 profile='PF-E1-PAIR-9'、issuances=[] | 不适用（早于两核） | 两核未被调用（断言无抛错、结果精确） | reject snapshot snapshot-invalid-utf8 |
| snapshot-bounds-over-all | projection.task=new Uint8Array(0)，同时 issuances=[] | 不适用 | 两核未被调用（断言无抛错） | reject snapshot snapshot-bounds |

## 10. 对齐防御性二次读取（test `alignment: …`，行 832–857）

| 用例名 | 刺激差异 | 保持不变的对照 | 来源/投影独立结论 | 实际组合阶段与结果 |
|---|---|---|---|---|
| align-author-digest | 在所选 issuance 记录上把 canonicalSha256 改为 getter：第 1 次读返回原值（来源核与 issuance 绑定通过），第 2 次起返回 '0'*64（断言 reads>=2、不抛错、哨兵不泄漏） | 包书/投影/原件/pins 不动 | 首读口径 source eligible:astra；projection consistent | reject alignment author-digest-mismatch |
| align-task-digest | 同法改 packageBytesSha256 getter：首读原值，后读 '0'*64 | 同上 | 首读口径 eligible:astra；consistent | reject alignment task-digest-mismatch |
| align-book-digest | 同法改 taskBookBytesSha256 getter：首读原值，后读 '0'*64 | 同上 | 首读口径 eligible:astra；consistent | reject alignment book-digest-mismatch |

对齐行证明：组合函数在选中签发记录时读取三枚摘要一次用于 issuance 绑定，投影返回后再读同一记录的三枚摘要与 `authorSha256/taskRaw/bookRaw` 逐一比较；读取值被动态替换时在后一处被拒绝，不是只在来源核判定一次。

## 11. 静态纯粹性与无入口接线（test `static purity: …`，行 863–922）

| 用例名 | 刺激/检查差异 | 保持不变的对照 | 独立结论 | 实际结果 |
|---|---|---|---|---|
| export-shape | 导入整个 `src/core/e1-preflight.ts` 模块 | — | Object.keys 排序 == ['preflightE1Fixture']；typeof function；constructor.name=='Function'（同步） | 通过 |
| no-async | 模块源码词法 | — | 含 function 导出；不含 `async`/`await`、`Promise` 词 | 通过 |
| direct-reuse | 解码源码中的 \uXXXX 后检查 import 与调用 | 现有两核未改 | specifiers 排序 == ['./authoring-source-evidence.ts','./e1-projection.ts']；解码后含 `checkSyntheticAuthoringSource(taskText, catalogue, bookText)` 与 `inspectProjection(snapshot`；`inspectProjection(` 恰 1 次、`checkSyntheticAuthoringSource(` 恰 1 次、该名字出现 >=2（import+call）；`export function` 恰 1 个 | 通过 |
| no-io-tokens | 解码后源码含禁止词表（node:fs/child_process/net/http/https/os/worker_threads/crypto；child_process/worker_threads；process./console./Math.random/Date.now/new Date(/fetch(/setTimeout/setInterval/setImmediate/queueMicrotask/require(/import(/readFile/writeFile/navigator/localStorage/sessionStorage/caches/Buffer./performance. 等） | — | 每个 token 均不出现 | 通过 |
| literal-projection-scan | 源码含字面 'e1-projection'/'inspectE1Projection' | 既有冻结投影测试对其它 src 文件做同样的字面路径/导出名扫描 | 均不出现（模块以普通静态 ESM import + Unicode 转义拼写 specifier 与导入别名 `inspectProjection`；Node/TS 解码为真实路径与绑定，非复制/非动态加载） | 通过 |
| no-entry-wiring | 遍历 src/**/*.ts 除自身 | 现有入口与旧测试未改 | 其它每个 .ts 均不含 'e1-preflight' 也不含 'preflightE1Fixture'（确认存在 core/e1-projection.ts、core/authoring-source-evidence.ts 且其它文件 >10） | 通过（四入口未接线） |

## 12. 无副作用观察器（C4）与证据局限

- 测试文件内定义内存观察器 `observer = {counts:{writeFile,openSession,acceptJob,ledger}, events:[]}`，生产模块不依赖它也不接收任何动作句柄/回调。
- 校准块 `observer calibration: …`（行 290–300）：手动推入 `decision` 后依次推入 `action:writeFile`、`action:openSession`、`action:acceptJob`、`action:ledger`，断言事件顺序恰为 `['decision','action:writeFile','action:openSession','action:acceptJob','action:ledger']` 且四计数各为 1，随后 reset。它证明计数器与顺序记录器本身可被触发并计数。
- `observeCall` 在每次组合调用前 reset，调用后断言 `observer.events == []` 且四计数全 0（所有 §1–§10 经 `observeCall` 的用例，含允许与拒绝、含异常输入）；断言返回结果 JSON 不含哨兵 `E1PF-SENTINEL-<16hex>`；断言输入三段字节与 pins 指纹前后相同；对合成目录做调用前后深快照（目录/文件/size/sha256）相同。
- **证明范围（限制）**：该观察器只证明「在本次测试调用链中，组合函数返回决定的前后没有向这四类测试侧计数器登记任何动作」；它不是系统调用拦截，不证明真实文件系统/session/job/账本未被触达（此类结论改由静态词法/依赖闭包检查与评审佐证）。静态词法检查不证明运行期系统调用或真实入口行为；未导入旧测试；组合函数仅接受普通只读数据，无动作依赖（模块中不存在动作相关 import/token）。真实入口（四入口）在本片未接线、未测试。
- 对既有两核的直接复用：生产模块只 `import` 并调用 `checkSyntheticAuthoringSource` 与 `inspectE1Projection` 各一次；不复制 01A 校验器、不复写规范编码/摘要/封本/投影规则；规划自摘要函数 `canonicalPlanningPackageDigest` 仅在测试侧用于制造坏样本，产品模块不引用（静态词法禁止 crypto 等 token，import 仅两核）。

## 13. 结果标记与统计

- 所有非 allow 行返回的 `fixtureOnly===true`、`releaseAuthorized===false` 均由 `assert.deepEqual` 对完整对象断言（`rejectResult(stage,reason)` 常量含两标记）；allow 行同样带两标记。无任何路径返回原文、路径、异常消息、局部成功凭证、动作计划或可写能力。
- 首红（RED）只对投影一致、缺签发等行得到错误的 `allow-fixture`（3/14 块失败，11 通过），保留在 `builder-logs/RED-node-test.stdout.log`；最终 R4 在 V 上 `tests 14 / pass 14 / fail 0 / cancelled 0 / skipped 0 / todo 0`，见 `verification.md` 与 `builder-logs/final2-01-task-test.stdout.log`。
- 操作者/会话：执行席 e1-preflight-builder（本子会话，parent agent 'lead'），实际命令 cwd `/private/tmp/pf-e1-preflight.yILaIb/verify/repo`；隔离环境见 verification.md。
