# PF-CLI-AUTO-MANIFEST-01 / C2 证据 · 确定性清单生成、显式排除、原子写与符号链接 fail-closed

## 清单生成语义（src/core/evidence-manifest.ts）

- 递归扫描 --root：readdir 列出名字后逐个 io.lstat（命令层为 lstatSync）判断类型；从不调用 stat 跟随符号链接，符号链接目录不进入。
- 只收录普通文件：路径为相对 root 的 POSIX 路径（/ 连接），按 Unicode codepoint 升序排序（compareCodePoints，按 code point 迭代比较，不用 UTF-16 code-unit 的 localeCompare/sort）。bytes = 读到的原始字节数，sha256 = 原始字节的 sha256 hex；不读文本、不归一化换行。
- entriesSha256 = sha256(JSON.stringify(entries.map(e => ({path, bytes, sha256}))) 的紧凑 JSON UTF-8 字节)；键序固定 path,bytes,sha256，无空白、无尾换行。create 与 verify 都调用同一个 computeEntriesSha256。
- 固定输出 schema：{schemaVersion:1, kind:"project-flow-evidence-manifest", excludes, selfExcluded, fileCount, totalBytes, entries:[{path,bytes,sha256}], entriesSha256}，JSON.stringify(…, null, 2) + "\n"；字段顺序与条目字段顺序固定。无壁钟时间、无宿主机绝对路径、无随机数。
- excludes：仅来自显式 --exclude，经 normalizeExcludePattern 用 src/core/glob.ts 的 classifyPathDeclaration/normalizePath 校验（仅精确路径、<dir>/**、<dir>/*、尾 *；拒绝中间通配符、?、绝对路径、..、空值、NUL），再 dedupe + codepoint 排序后写入清单。重复 --exclude 合法。
- selfExcluded：computeSelfExcluded(rootAbs, outAbs) 用 path.relative 求词法相对路径；out 在 root 内（如 manifest.json 或 meta/manifest.json）时写该单路径字符串并在扫描时跳过该路径；在 root 外写 null。
- 排除按叶子相对路径匹配（reuse glob matchesAny）：目录总是继续遍历，不因模式匹配目录而剪枝；<dir>/* 只排除该目录直接子文件，深层文件保留；<dir>/** 覆盖整棵子树；尾 * 只在最后一段内比较。隐藏点文件/点目录从未被默认跳过（唯一跳过的是显式 excludes 与 selfExcluded）。
- 未排除范围遇到符号链接 → SYMLINK_NOT_ALLOWED；FIFO/socket/device 等非普通文件 → NON_REGULAR_FILE；create exit 2、不创建 --out（先扫描后写盘）。多个违规全部按路径排序收集，error.code 取路径排序第一个，error.violations 列出全部。
- 无 --force 且 --out 已存在（lstat 为普通文件）→ exit 2 OUTPUT_EXISTS，原文件零改动；--out 为目录或符号链接 → OUTPUT_NOT_REGULAR（exit 2）。写盘只用 src/core/atomic.ts 的 writeFileAtomic（temp 同名目录 → rename，失败清理 temp），写后无 .tmp- 残片（OP-009 顺序：扫描 → 写 manifest → 无后续读快照污染；同目录 create→verify 往返已在测试固定）。

实际清单样例（/tmp/pf-manifest-sample-0keFWh/manifest.json，root 含 .env、.meta/info.txt、alpha.txt、sub/beta.txt，--exclude=sub/**）：

    {
      "schemaVersion": 1,
      "kind": "project-flow-evidence-manifest",
      "excludes": [
        "sub/**"
      ],
      "selfExcluded": null,
      "fileCount": 3,
      "totalBytes": 20,
      "entries": [
        {
          "path": ".env",
          "bytes": 7,
          "sha256": "e084a3683ef795d1cdbf5e9b253f2ca1f783ae0d0d6e47e419acbbc4fc80bbfa"
        },
        {
          "path": ".meta/info.txt",
          "bytes": 7,
          "sha256": "370a8c04b8a65bb4494275eec227f1b694db04c76da6b0b8ae88ed1ab19790a3"
        },
        {
          "path": "alpha.txt",
          "bytes": 6,
          "sha256": "b6a98d9ce9a2d9149288fa3df42d377c3e42737afdcdaf714e33c0a100b51060"
        }
      ],
      "entriesSha256": "3c55f892046d2b39f318bc406d9dfcf7ed60754909596dfc6d9a0494b2724450"
    }

对应 JSON 报告（--json，exit=0）：

    {"schemaVersion":1,"ok":true,"command":"evidence-manifest","action":"create","out":"/tmp/pf-manifest-sample-0keFWh/manifest.json","fileCount":3,"totalBytes":20,"entriesSha256":"3c55f892046d2b39f318bc406d9dfcf7ed60754909596dfc6d9a0494b2724450","excludes":["sub/**"],"selfExcluded":null}

同一 root 重复生成（不同 out / --force 同 out）逐字节相等：测试 create is byte-identical across repeated runs and different output names 与 exclude patterns are normalized, deduplicated and sorted without changing manifest bytes 断言 Buffer.equals；实际 --force 重写后 sha256 前后一致（323eaa29…a0a6，/tmp/pf-manifest-c2-VBowuz/out2.json）。

## 自排除实跑

    $ node runner.mjs create --root=$ROOT --out=$ROOT/manifest.json --exclude='sub/**' --json
    {"schemaVersion":1,"ok":true,"command":"evidence-manifest","action":"create","out":"…/root/manifest.json","fileCount":4,"totalBytes":25,"entriesSha256":"07bca6472d68fa9dec26cdd85ed3f6a2da3c0891946bcebdb369049d1a2982ce","excludes":["sub/**"],"selfExcluded":"manifest.json"}
    $ node -e "…JSON.parse(…).entries.map(e=>e.path)"
    [".env",".meta/info.txt","alpha.txt","extra.txt"]   // 不含 manifest.json 自身
    // 随后 verify --root=$ROOT --manifest=$ROOT/manifest.json 报 findings=[] exit=0（见 C3）

## 符号链接 / 非普通文件实跑

    $ node runner.mjs create --root=$ROOT --out=$BASE/out.json --json   // root 含 link.txt -> $BASE/outside.txt
    {"schemaVersion":1,"ok":false,"command":"evidence-manifest","action":"create","error":{"code":"SYMLINK_NOT_ALLOWED","message":"symbolic link is not allowed in the scan scope: link.txt (SYMLINK_NOT_ALLOWED)","violations":[{"path":"link.txt","code":"SYMLINK_NOT_ALLOWED"}]}}
    exit=2  stderr_bytes=0  OUT_ABSENT

    $ node runner.mjs create --root=$ROOT --out=$BASE/out2.json --exclude='link.txt' --json
    {"schemaVersion":1,"ok":true,"command":"evidence-manifest","action":"create",…,"fileCount":1,"totalBytes":5,"excludes":["link.txt"],"selfExcluded":null}   exit=0

    // 非普通文件（FIFO）：test create refuses a non-regular file with NON_REGULAR_FILE and writes nothing
    // （mkfifo 建立 FIFO；create exit 2 error.code=NON_REGULAR_FILE，out 不存在、无 temp 残留）

## 重复/冲突实跑

    $ node runner.mjs create --root=$ROOT --root=$ROOT --out=$BASE/out3.json --json
    {"schemaVersion":1,"ok":false,"command":"evidence-manifest","error":{"code":"DUPLICATE_ARGUMENT","message":"option --root was provided more than once"}}   exit=2
    $ node runner.mjs create --root=$ROOT --out=$BASE/out4.json --exclude='link.txt' --exclude='link.txt' --json
    exit=0 excludes=["link.txt"]（重复 --exclude 合法并归一为单条）

    // 无 --force 已存在：exit 2 OUTPUT_EXISTS，原文件字节不变（测试 existing --out without --force is refused and left byte-identical）
    // --force：原子替换 + 目录中无 .tmp-（测试 --force replaces the manifest atomically and leaves no temp files behind）；ls -a | grep -c '\.tmp-' = 0

## 逐项测试（tests/evidence-manifest.test.ts，全部通过，共 33 tests）

- create on an empty directory emits the exact deterministic empty manifest
- create sorts nested entries by codepoint and hashes exact bytes with no host paths or timestamps
- create is byte-identical across repeated runs and different output names
- --out inside --root records selfExcluded and never lists the manifest itself
- --out outside --root records selfExcluded null
- --exclude exact path removes only that file / dir/** removes the whole subtree and keeps siblings / dir/* removes only direct children, not files deeper / trailing-star suffix applies only in its own directory segment
- invalid --exclude patterns exit 2 before writing any output（中间通配符、?、..、绝对路径逐例）
- hidden dot files and dot directories are included, never silently skipped
- existing --out without --force is refused and left byte-identical
- --force replaces the manifest atomically and leaves no temp files behind
- create refuses a symlink with SYMLINK_NOT_ALLOWED, writes nothing, and keeps --force outputs intact
- create refuses a non-regular file with NON_REGULAR_FILE and writes nothing
- exclude patterns are normalized, deduplicated and sorted without changing manifest bytes

## 结果

met：确定性清单、显式排除与自排除、原子写/覆盖保护、符号链接与非普通文件 fail-closed 均有实现与实跑/测试证据。
