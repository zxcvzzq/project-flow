# C2 · F3 缓冲最小修复与 custody 摘要同步代码审查（零断言弱化）

结论：**满足**。S3..D3 只改两个测试文件：`tests/fixed-layout.test.ts` 仅 C7 archive `maxBuffer` 64MiB→256MiB（加 2 行说明注释），`tests/fixed-layout-custody.test.ts` 仅第 748 行一个摘要常量同步；其余断言/常量/文件零改动。

## 1) 精确 diff（`git diff S3 D3 -- tests/fixed-layout.test.ts tests/fixed-layout-custody.test.ts`，原样存 `raw/c2-diff.patch`，29 行）

```diff
@@ -745,7 +745,7 @@ const HISTORICAL_TEST_SHA256 ...
-  'tests/fixed-layout.test.ts': '5c3d5e3752fad419953d4516c7b60c9c10313b3a740b8feb63309eacdda32898',
+  'tests/fixed-layout.test.ts': 'd6b24a1a9c54da02bd2596b1e1305efb9a30a200f4af902ab6c185a32060e153',
@@ -932,8 +932,10 @@ test('C7 independent temp restore: ...')
+  // REWORK-02 F3: the repository archive now exceeds 64MiB because committed evidence grows the tree.
+  // Keep the same byte-level snapshot comparison and raise only this archive capture buffer headroom.
   const archive = execFileSync('git', ['--no-optional-locks', '-C', repoRoot, 'archive', '--format=tar', snapshotCommit], {
-    env: isoEnv, maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
+    env: isoEnv, maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
   });
```

`--numstat`：`tests/fixed-layout-custody.test.ts` 1/1；`tests/fixed-layout.test.ts` 3/1。两文件之外 tests/、src/ 零改动。

## 2) 摘要常量与实测 sha256 一致

- D3 `tests/fixed-layout.test.ts` 实际 sha256：`git show D3:tests/fixed-layout.test.ts | shasum -a 256` = `d6b24a1a9c54da02bd2596b1e1305efb9a30a200f4af902ab6c185a32060e153`。
- S3 版本：`5c3d5e3752fad419953d4516c7b60c9c10313b3a740b8feb63309eacdda32898`（即被替换的旧常量）。
- D3 `tests/fixed-layout-custody.test.ts:748`：`'tests/fixed-layout.test.ts': 'd6b24a1a9c54da02bd2596b1e1305efb9a30a200f4af902ab6c185a32060e153',` —— 逐字等于实测值。
- 未变：`HISTORICAL_TEST_SHA256`（741–744 行：fixed-layout.test.ts=8e2715…、fixed-layout-init.test.ts=b04793…）；`MIGRATED_TEST_SHA256['tests/fixed-layout-init.test.ts']`=d6c8aab…；:917 与 :1132 的 `assert.equal(currentSha, MIGRATED_TEST_SHA256[...], 'migrated digest mismatch/drift ...')` 及 HISTORICAL 断言原样。

## 3) C7 全文断言强度核验（D3 tests/fixed-layout.test.ts:824–984 已逐行读回）

- `slicePaths` 5 项原样（830–836：PF-FIXED-LAYOUT.md、src/core/fixed-layout.ts、tests/fixed-layout.test.ts、交付-PF-LAYOUT-01.md、evidence/PF-LAYOUT-01）；`isInSlice` 四项边界自检（843–846）原样。
- `cat-file --batch` 期望基线派生原样（876–907，maxBuffer 128MiB 未改）：`ls-tree -r -z` 全树、`matchedSlice` 五项断言（872）、OID/顺序/blob/size/LF/消耗完整输出断言、`expected` map（file size+sha256）保持。
- `compareMaps` 字节级比对（918–928）、`assert.deepEqual(compareMaps(expected, restored), [])`（948）与 5 条删除校验（949–953）原样。
- 4 个负例变异检查原样（962–983）：`byte-edit`（changed:src/cli.ts）、`extra-file`、`missing-file`、`over-deleted-neighbor`（missing:docs/engineering/tasks/PF-LAYOUT-01.task.json）；9 个 `test(` 标题/数量不变（C1–C7）。
- 改动只把 C7 archive execFileSync 的 maxBuffer 64MiB→256MiB，捕获/比较语义不变，未跳过/删除/注释任何断言。

## 4) archive 字节数（独立测量）

| 提交 | `git archive --format=tar <commit>` 的字节数（经 `wc -c`） | 相对 64MiB(67,108,864) |
|---|---|---|
| D2 85be212… | 68,331,520 B | 超 1,222,656 B |
| S3 ecd7fc9… | 68,485,120 B | 超 1,376,256 B |
| D3 9d6c7d3… | **72,099,840 B** | 超 4,990,976 B（约 4.76 MiB） |

新 maxBuffer=256MiB=268,435,456 B，D3 归档占 26.9%，尚余 196,335,616 B（≈187.2 MiB）余量；旧 64MiB 必触顶（与 C3 红态 ENOBUFS 一致）。

## 5) F1 共享只读门与其它代码零改动

- `git diff --name-only S3 D3 -- src/` 0 行；`git diff --numstat D2 D3 -- tests/` 仅上述两文件；`git diff D2 S3` 仅新增 4 个 setup 任务文件（AUD task/book、REWORK-02 task/book），src/tests 0 改动。
- D3 的 `src/commands/run.ts` 仍含 REWORK-01 F1 最终候选只读门：`assertResolvedCandidatesReadOnlyEligible(config, candidates, role);` 且 `assertReadOnlyEligible` 抛 “is not read-only for role” 错误；D3 的该 source 与 D2 相同。
- package.json / package-lock.json 未变；无新增依赖。

原始证据：`raw/c2-diff.patch`、`raw/c2-diff-review.log`、`raw/c2-facts.txt`、`raw/c2-review-commands.sh`、`raw/c2-review.exit`(0)。

