# C2 F3 最小安全修复与 custody 摘要同步

## C7 archive 缓冲上限（tests/fixed-layout.test.ts）

- 修改范围仅 `tests/fixed-layout.test.ts:935-937`（C7 independent temp restore 内 `execFileSync('git', ... 'archive', '--format=tar', snapshotCommit)`）：`maxBuffer` 由 `64 * 1024 * 1024`（64MiB）提高为 `256 * 1024 * 1024`（256MiB），并在其前新增两行说明注释；未改 `cat-file --batch`（仍 128MiB）、未改其他任何行。
- 未删除、注释、跳过或弱化任何断言：C1–C7 全部保留；`slicePaths` 五项清单、`isInSlice` 边界自检、`ls-tree` 记录解析、`cat-file --batch` 期望基线派生、`compareMaps` 字节级比对、四项负例变异（`byte-edit`、`extra-file`、`missing-file`、`over-deleted-neighbor`）均未改；`writeFileSync(tarPath, archive)`、`tar -xf`、删除 slice、`compareMaps(expected, restored)` 等流程均未变。
- 该文件唯一 diff 为上述 3 增 1 删（2 行注释+1 行 maxBuffer 替换，原 1 行删除）；文件最终 sha256=`d6b24a1a9c54da02bd2596b1e1305efb9a30a200f4af902ab6c185a32060e153`。
- 未改 src/ 产品代码；未改旧证据以回避上限。

## custody 迁移摘要常量同步（tests/fixed-layout-custody.test.ts）

- 原因：`tests/fixed-layout-custody.test.ts:747-751` 定义 `MIGRATED_TEST_SHA256`，第 917、1132 行直接用常量校验 `tests/fixed-layout.test.ts` 迁移后摘要，注释明确 `Never refreshed dynamically from the candidate file at runtime`。修复 C7 必然改变测试文件摘要，令上述两处冻结摘要断言失败。
- 经 lead 二轮裁决/新合同 S3b 扩权，仅更新第 748 行 `MIGRATED_TEST_SHA256['tests/fixed-layout.test.ts']` 的值为实测新摘要 `d6b24a1a9c54da02bd2596b1e1305efb9a30a200f4af902ab6c185a32060e153`（原 `5c3d5e3752fad419953d4516c7b60c9c10313b3a740b8feb63309eacdda32898`）；`HISTORICAL_TEST_SHA256`、`tests/fixed-layout-init.test.ts` 常量与其它任何行/断言未改。
- 摘要不是运行时刷新：仍以静态常量直接比对文件字节 sha256（校验强度不变），且 `shasum -a 256 tests/fixed-layout.test.ts` 实测等于新常量。
- 红→绿实跑：更新常量前独立跑 custody（`pre-fix-custody-red`）exit1，27 tests/25 pass/2 fail，失败正是 :917 与 :1132 的 digest drift（actual d6b24a… vs expected 5c3d5e…，日志保留）；更新后 `post-fix-green-custody` exit0，27/27；`post-fix-green-fixed-layout-v2` exit0，9/9。
- 此前原合同下 `precommit-full-check-exclusive` 的 custody 2 fail（2503/2501/2，exit1）日志原样保留；BLOCKED 记录保留为历史，已由 S3b 扩权解除。

## 证据

- 日志/manifest：`logs/pre-fix-red-fixed-layout.*`、`manifests/pre-fix-red-fixed-layout.json`；`logs/pre-fix-custody-red.*`、`manifests/pre-fix-custody-red.json`；`logs/precommit-full-check-exclusive.*`、`manifests/precommit-full-check-exclusive.json`；`logs/post-fix-green-fixed-layout-v2.*`、`logs/post-fix-green-custody.*`；`BLOCKED-scope-custody-digest.md`。
