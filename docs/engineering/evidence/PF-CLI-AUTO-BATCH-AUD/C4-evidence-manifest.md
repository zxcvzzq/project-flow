# C4 — flow evidence manifest 独立实跑复验

时间：2026-12-23T17:30Z 前后。

## 命令与结果

`cd /Applications/My_everything/dsh/project-flow && node /private/tmp/pf-cli-auto-batch-aud.7Hdvwa/c4.mjs > docs/engineering/evidence/PF-CLI-AUTO-BATCH-AUD/logs/C4-run.log 2>&1` → shell exit **0**；`SUMMARY {"total":39,"failed":0}`。归档 `harness/c4.mjs`、`harness/c4-results.json`。

## 源码核对（在 D_BATCH 只读）

`src/core/evidence-manifest.ts:121,230,433,469` 按 Unicode codepoint 排序；`:401,449` 用 lstat 并拒绝 symlink；`:599-614` 计算 selfExcluded 后经 `writeFileAtomic` 写入；`:501-507` 重算 `entriesSha256` 并产 `MANIFEST_DIGEST_MISMATCH`；`:659-662` verify 只读重扫。`src/commands/evidence-manifest.ts` 仅使用 lstatSync/readFileSync/readdirSync 与 writeFileAtomic 的 create 路径，verify 不写。

## 独立实跑观测

- 8 个文件（含多级嵌套与隐藏点 `.hidden`，空目录不列）清单两次独立 create 逐字节相等；entries 排序和 sha256 独立重算一致；无绝对路径、无时间戳/mtime 字段（C4-1a..f）。
- `--out` 在 root 内：`selfExcluded` 为相对路径 `nested/manifest.json`，不列入 entries；无 --force 再写 exit2 原文件不变，--force 重新生成字节相同；verify 该内嵌清单 exit0（C4-2a..e）。root 外 `selfExcluded=null`（C4-1b）。
- 显式 exclude `cache/**`、`skipme.log`、`keep/cache/*` 生效，残留 `.hidden`、a.txt、nested/** 共 4 条；中间通配 `cache/*/x.txt`、`../outside`、绝对路径、`src/**.ts` 都 exit2 且不写输出（C4-3a,b）。
- 已有 out 无 --force exit2 `OUTPUT_EXISTS`，原文件未动；--force 后新 inode、内容合规、目录只剩 m.json（无 tmp/lock 残留）（C4-3c..f）。
- symlink 在 create 阶段 exit2 `SYMLINK_NOT_ALLOWED` 且无清单落盘；在 verify 阶段新增 symlink 报 `SYMLINK_NOT_ALLOWED` exit1（C4-4a..d）。
- clean verify exit0 且 findings=[]、stderr 空；缺失文件 `MISSING_FILE`、多余文件 `EXTRA_FILE`、尺寸变 `SIZE_MISMATCH`、同长改字节 `SHA256_MISMATCH`、篡改清单 entriesSha256 `MANIFEST_DIGEST_MISMATCH` 全部 exit1；畸形 JSON、非对象、错 schemaVersion、错 kind 都 exit2 且无 stack（C4-5a..h3）。verify 前后 root 与 manifest 快照 0 diff（C4-5b）。