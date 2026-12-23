# PF-CLI-AUTO-MANIFEST-01 / C3 证据 · 只读清单重验（verify）与完整异常检出

## verify 流程（src/core/evidence-manifest.ts:655 verifyEvidenceManifest）

1. 读取 --manifest 原始字节 → TextDecoder('utf-8', {fatal:true}) 严格解码（非法 UTF-8 → MANIFEST_INVALID_JSON exit 2）→ JSON.parse（失败 → MANIFEST_INVALID_JSON exit 2）→ 严格 schema 校验（失败 → MANIFEST_INVALID_SCHEMA exit 2）。
2. schema 校验点（validateEvidenceManifest）：顶层只能是 schemaVersion/kind/excludes/selfExcluded/fileCount/totalBytes/entries/entriesSha256 八个字段且无未知字段；schemaVersion === 1；kind === "project-flow-evidence-manifest"；excludes 为字符串数组且每项通过 normalizeExcludePattern（复用 glob 规则；非法 → MANIFEST_INVALID_SCHEMA）；selfExcluded 为 null 或安全相对 POSIX 路径；entries 每项恰为 {path,bytes,sha256}，path 安全相对（无绝对路径、无 ..、无空段、无 ./、无反斜杠/NUL）；bytes 非负安全整数；sha256 64 位小写 hex；path 唯一且按 codepoint 严格升序；fileCount === entries.length；totalBytes === 各 entry bytes 之和；entriesSha256 64 位小写 hex。
3. assertRootDirectory：--root 不存在 → ROOT_NOT_FOUND exit 2；非目录或根自身是符号链接 → ROOT_NOT_DIRECTORY exit 2。
4. 先重算 entriesSha256（computeEntriesSha256 对规范化 entries 重新序列化求 sha256）与清单字段比较；不符则加入 MANIFEST_DIGEST_MISMATCH finding（path=null，expected=重算值，actual=清单值），不提前中止。
5. 再按清单内 excludes（校验时已归一为 dedupe+codepoint 排序）与对 --manifest 自身计算出的 selfExcluded（computeSelfExcluded(root, manifestPath)，不信任清单里存的 selfExcluded 来回扫）重扫 --root（lstat 递归、不跟随符号链接）。
6. 逐项比较并报告全部 findings：MISSING_FILE（清单有磁盘无）、EXTRA_FILE（磁盘普通文件不在清单）、SIZE_MISMATCH（bytes 不等，此时不再叠加 SHA256_MISMATCH）、SHA256_MISMATCH（bytes 相等但内容 sha 不同）、SYMLINK_NOT_ALLOWED / NON_REGULAR_FILE（未排除范围出现）。findings 稳定排序：path null 的摘要错在前，其后按 path codepoint、再按固定 code 顺序。
7. 0 findings → ok:true exit 0；>=1 findings → ok:false exit 1；参数/读取/JSON/schema/根目录错 → exit 2。任何 exit 2 与 findings 输出都没有 stack trace。

## 实跑（/tmp/pf-manifest-c3-CjQywc；root 含 one.txt、sub/two.txt）

verify 通过（exit=0，stderr 空）：

    {"schemaVersion":1,"ok":true,"command":"evidence-manifest","action":"verify","fileCount":2,"totalBytes":8,"entriesSha256":"4d6c0f9bc8bc72f105c02f773c55551e069d376a518af466446cb90f2aa390d7","selfExcluded":null,"findings":[]}

删除 one.txt、把 sub/two.txt 变长、新增 new.txt（exit=1；同一轮报告全部三类）：

    {"ok":false,"findings":["EXTRA_FILE:new.txt","MISSING_FILE:one.txt","SIZE_MISMATCH:sub/two.txt"]}

把 entriesSha256 改成 64 个 0（exit=1；先报摘要篡改，同轮仍扫描并报告其余偏差）：

    {"ok":false,"codes":["MANIFEST_DIGEST_MISMATCH","EXTRA_FILE","MISSING_FILE","SIZE_MISMATCH"]}

把 entries 顺序倒置（非法 schema，exit=2，无 stack）：

    {"schemaVersion":1,"ok":false,"command":"evidence-manifest","action":"verify","error":{"code":"MANIFEST_INVALID_SCHEMA","message":"entries must be unique and sorted by codepoint ascending path"}}

同长度篡改样例（/tmp/pf-manifest-sample-0keFWh）：alpha.txt 内容 6 字节 alpha → ALPHA 后 verify exit=1，findings 含 {"code":"SHA256_MISMATCH","path":"alpha.txt","message":"file content differs from the manifest (same byte size)",...}；前置的 EXTRA_FILE extra.txt 也在同一轮报告。

## 只读性

- verify 路径只调用 io.readFile / io.readdir / io.lstat；不调用 writeFileAtomic，不 mkdir，不创建锁、临时文件或 git 引用。命令层 verifyEvidenceManifest 只读 manifest 与 root。
- 测试 verify is strictly read-only: before/after snapshots are identical：对 root 与 manifest 做递归快照（路径、类型、mode、size、mtimeMs、内容 sha256）并断言 verify 成功与 verify 失败前后快照字符串完全相等、无新增/删除文件。测试内 manifest 以 --out 位于 root 内与 root 外两种情形运行。

## 逐项测试（tests/evidence-manifest.test.ts）

- verify round trip with an --out inside --root exits 0 with empty findings
- verify reports MISSING_FILE for a deleted file
- verify reports EXTRA_FILE for a new file not in the manifest
- verify reports SIZE_MISMATCH when the byte size changes
- verify reports SHA256_MISMATCH for same-length content tampering
- verify reports MANIFEST_DIGEST_MISMATCH when entriesSha256 is tampered
- verify reports SYMLINK_NOT_ALLOWED for symlinks added or substituted after create
- verify reports NON_REGULAR_FILE for a non-regular entry added after create
- verify rejects malformed JSON and invalid UTF-8 manifests with exit 2 and no stack
- verify rejects malformed manifest schemas with exit 2（遍历：schemaVersion/kind 错、未排序、重复路径、绝对路径、.. 路径、大写 sha、负数 bytes、非整数 bytes、fileCount 不一致、totalBytes 不一致、非法 excludes、未知字段）
- verify reports all finding kinds together, deterministically, with exit 1
- verify is strictly read-only: before/after snapshots are identical
- verify reuses manifest excludes and self-exclusion but still detects new in-scope files

## 结果

met：schema/摘要校验、按清单 excludes 与自身自排除重扫、七类 finding 码、0/1/2 退出码、无 stack、只读零写入均有实现、实跑与测试证据。
