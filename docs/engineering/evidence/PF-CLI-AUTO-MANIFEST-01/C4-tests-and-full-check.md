# PF-CLI-AUTO-MANIFEST-01 / C4 证据 · 离线测试、先红后绿、定向回归与独占全量门禁（OP-008）

## 测试套件

- tests/evidence-manifest.test.ts（951 行）：33 个独立 node:test test；只用 Node 内置 node:test / node:assert/strict / node:fs / node:os / node:path / node:crypto / node:child_process；不联网、不调真实模型、无新依赖；每个 test 用 mkdtemp 建独立临时目录并由 t.after 清理。
- 运行器：测试启动时在 os.tmpdir() 写 runner.mjs，仅 import src/commands/evidence-manifest.ts 的 runEvidenceManifest 并设置 process.exitCode = runEvidenceManifest(process.argv.slice(2))；spawnSync(process.execPath, [runner, ...args], {encoding:'utf8'}) 取真实退出码/stdout/stderr，逐例断言无 stack。

33 个独立 test（名称照录）：

    help variants print usage with exit 0 and write nothing
    argument errors exit 2 without a stack trace
    argument errors in --json mode print one JSON line and keep stderr empty
    nonexistent root and manifest exit 2 with stable codes
    create on an empty directory emits the exact deterministic empty manifest
    create sorts nested entries by codepoint and hashes exact bytes with no host paths or timestamps
    create is byte-identical across repeated runs and different output names
    --out inside --root records selfExcluded and never lists the manifest itself
    --out outside --root records selfExcluded null
    --exclude exact path removes only that file
    --exclude dir/** removes the whole subtree and keeps siblings
    --exclude dir/* removes only direct children, not files deeper
    --exclude trailing-star suffix applies only in its own directory segment
    invalid --exclude patterns exit 2 before writing any output
    hidden dot files and dot directories are included, never silently skipped
    existing --out without --force is refused and left byte-identical
    --force replaces the manifest atomically and leaves no temp files behind
    create refuses a symlink with SYMLINK_NOT_ALLOWED, writes nothing, and keeps --force outputs intact
    create refuses a non-regular file with NON_REGULAR_FILE and writes nothing
    verify round trip with an --out inside --root exits 0 with empty findings
    verify reports MISSING_FILE for a deleted file
    verify reports EXTRA_FILE for a new file not in the manifest
    verify reports SIZE_MISMATCH when the byte size changes
    verify reports SHA256_MISMATCH for same-length content tampering
    verify reports MANIFEST_DIGEST_MISMATCH when entriesSha256 is tampered
    verify reports SYMLINK_NOT_ALLOWED for symlinks added or substituted after create
    verify reports NON_REGULAR_FILE for a non-regular entry added after create
    verify rejects malformed JSON and invalid UTF-8 manifests with exit 2 and no stack
    verify rejects malformed manifest schemas with exit 2
    verify reports all finding kinds together, deterministically, with exit 1
    verify is strictly read-only: before/after snapshots are identical
    verify reuses manifest excludes and self-exclusion but still detects new in-scope files
    exclude patterns are normalized, deduplicated and sorted without changing manifest bytes

## 先红（只写好测试、尚未实现命令/核心模块时实跑）

    $ node --test tests/evidence-manifest.test.ts
    ✖ help variants print usage with exit 0 and write nothing
    …（33 条逐条 ✖）…
    ℹ tests 33
    ℹ suites 0
    ℹ pass 0
    ℹ fail 33
    ℹ cancelled 0
    ℹ skipped 0
    ℹ todo 0
    exit=1
    Error [ERR_MODULE_NOT_FOUND]: Cannot find module '…/src/commands/evidence-manifest.ts' imported from …/runner.mjs

（日志 /tmp/pf-manifest-logs/red.log，exit 记录 /tmp/pf-manifest-logs/red.exit=1）

## 后绿（实现后同命令实跑）

    $ node --test tests/evidence-manifest.test.ts
    ℹ tests 33
    ℹ suites 0
    ℹ pass 33
    ℹ fail 0
    ℹ cancelled 0
    ℹ skipped 0
    ℹ todo 0
    ℹ duration_ms 9356.426583
    exit=0

（日志 /tmp/pf-manifest-logs/green.log，/tmp/pf-manifest-logs/green.exit=0；期间两处测试自身断言修正后重跑：macOS 大小写不敏感文件系统上 A.txt/a.txt 碰名改为 Z.txt/a.txt；help 文案匹配改为 flow evidence manifest verify --root=<dir>；修正未放宽产品断言）

## 定向回归

    $ node --test tests/evidence-manifest.test.ts tests/evidence.test.ts tests/glob.test.ts tests/cli.test.ts tests/json-contract.test.ts
    ℹ tests 93
    ℹ suites 0
    ℹ pass 93
    ℹ fail 0
    ℹ cancelled 0
    ℹ skipped 0
    ℹ todo 0
    ℹ duration_ms 15814.846042
    exit=0

（/tmp/pf-manifest-logs/targeted.log，targeted.exit=0）

## 静态检查

    $ npm run typecheck
    > tsc --noEmit
    exit=0（/tmp/pf-manifest-logs/typecheck.log、typecheck.exit）

    $ npm run docs:check
    > node scripts/check-docs.mjs
    文档校验通过（启动包 v4.6，工具 0.1.0）。
    exit=0（/tmp/pf-manifest-logs/docscheck.log、docscheck.exit）

### OP-008 独占全量门禁（授权后独占实跑）

- 收到 lead 的 RUN_FULLCHECK PF-CLI-AUTO-MANIFEST-01 授权后，先按 OP-008 采样再启动：启动前 pre_matching_test_processes=0（ps 过滤 node .*--test / npm (run )?(check|test) / npm test，并排除采样自身；/tmp/pf-manifest-logs/full-check-ps-pre.txt）。
- 命令：npm run check（= npm run typecheck && npm test），cwd=worktree，日志 /tmp/pf-manifest-logs/full-check.log。
- START 2026-12-24T00:17:02.518925000+08:00 → END 2026-12-24T00:22:43.824697000+08:00；exit=0（/tmp/pf-manifest-logs/full-check.exit 内容 0）。
- 计数：ℹ tests 2536 / suites 0 / pass 2536 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 333608.619875。
- 过程采样：运行中每 20s 一次共 17 条 sample（/tmp/pf-manifest-logs/full-check-samples.log）；采样到的 pid 4052（npm run check）→ 4100（sh -c）→ 4133（npm test）→ 4163（node --test …）→ 1994（node --test 子进程）全部属于本次 check 进程链，无其它 builder 的 node --test / npm test / npm run check。
- 结果由 builder 本会话在 lead 授权的独占窗口实跑取得，非抄录；全量结束、进程已退出后才进入收尾。

## 结果

先红 exit=1 → 后绿 exit=0 真实记录在案；33 个离线测试通过；定向回归 93/93、typecheck、docs:check 通过；全量门禁按 lead 授权的独占窗口执行（见上节）。
