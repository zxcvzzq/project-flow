# C2 — manifest 与哈希链独立重算

结论：**met（仅限 manifest 所列 95 件）**。95/95 安全路径、普通文件、可读、bytes 与 SHA-256 全部匹配；不是对整个临时根的封存或真实性签名。

## 1. 可复算命令

```text
node docs/engineering/evidence/PF-REFRESH-PANEL-01-CLOSEOUT-AUD/raw/verify-manifest.mjs /private/tmp/pf-c5-live.fuYXhG docs/engineering/evidence/PF-C5-LIVE-20261221 > docs/engineering/evidence/PF-REFRESH-PANEL-01-CLOSEOUT-AUD/raw/manifest-verification.json
exit 0（本次重跑退出 0；程序只读，无网络）
```

脚本 `raw/verify-manifest.mjs:8-31` 自己遍历 manifest.files，校验安全相对路径、解析后仍在根内、lstat 为普通非 symlink 文件、实际 bytes 和 SHA-256；不是复用 `seal-verify.txt` 的自报结果。原始结果见 `raw/manifest-verification.json`（重跑副本 SHA-256 `ab01408bcd0659ef325b336bd490d3af52b672567791f3fa1fa84dddd2d47b9c`）。

## 2. 逐项计数

| 项目 | 结果 |
|---|---|
| manifest `fileCount` / files 列表长度 | 95 / 95 |
| 唯一路径 / 重复路径 | 95 / 0 |
| safe relative path | 95/95 |
| regular non-symlink / readable | 95/95 / 95/95 |
| bytes match | 95/95 |
| SHA-256 match | 95/95 |
| missing/error、bad path、non-regular、mismatch | 0、0、0、0 |
| 原根文件 → 归档副本 bytes / SHA-256 | 95/95、95/95（archive mismatches=[]） |

95 件分布：旧回执 1 件、`raw/**` 87 件、`work/**` 7 件。

## 3. 辅助哈希交叉核验

- `C5-LIVE-EVIDENCE-SHA256SUMS`：95 条，格式非法的 0；与 manifest 的 path 集合完全相等（onlyInSums=[]、onlyInManifest=[]）；SHA 不一致或畸形 0。sums 自身不在 manifest 内，故它是旁证而非受封存文件。
- `C5-LIVE-RECEIPT.sha256` 记 `a5c62ae235a2b001009927f626243e541d7ad7dcc363c0b975be40c685ca1d4d  C5-LIVE-REAL-REFRESH-RECEIPT.md`；实际读取回执计算同为 `a5c62ae…1d4d`，matches=true。归档副本的 manifest/回执也与原根同 SHA。
- manifest 自身 SHA-256 `1756db21…42555`，不在自己的 `files` 中；`manifestExcludesItself=true` 与实际一致。`C5-LIVE-EVIDENCE-SHA256SUMS`、`C5-LIVE-RECEIPT.sha256` 亦不在 `files` 中。

## 4. 覆盖边界与可信时间/签名限制

根目录顶层实测：`dsh-home`、`host.pid`、`logs`、`prepared-second-task.json`、`proxy`、`run-live.sh`、`synthetic-root`、`tmp` 及三件清单/摘要元数据未被 manifest 完整覆盖。按脚本只读计数（**跳过 dsh-home，从未列目录/读取其中任何文件**）：

| 顶层目录 | manifest 收录 | 磁盘普通文件数 | 结论 |
|---|---|---|---|
| raw | 87 | 127 | 40 个 raw 文件不在封存清单（如部分进度图/初始附加文件） |
| work | 7 | 10 | 3 个不在 |
| logs | 0 | 20 | 不在 |
| proxy | 0 | 14 | 不在；本次仅作为补充读取代理公式、最终账本/摘要，不冒充原件封存 |
| synthetic-root | 0 | 40 | 不在；从未写入，未重新取证 |
| tmp | 0 | 1 | 不在 |
| dsh-home | 0 | 未知（不遍历） | 可能含凭据，严禁读取/输出 |

因此不得把“95/95 匹配”写成整个 `/private/tmp/pf-c5-live.fuYXhG` 全部文件封存或原根所有内容可信。本审计使用但未入 manifest 的补充材料（例如 `proxy/budget-ledger.jsonl`、`logs/refresh-live.exit`、`work/refresh-live.mjs`、`raw/budget-immediately-before-click-observation.jsonl`）在相应证据中均标明为未封存补充；关键成功链的 session JSONL、预算 before/after、工具结果、最终 spec、主截图和重开 DOM 均在95件内。

manifest 只是自产 SHA 清单加 `generatedAt` 字段：没有外部 CA/PGP 签名、可信时间戳、透明日志或独立运行观测者，哈希本身不证明“何时由谁生成/未被有权限者重写”。它能独立证明**当前原件/归档内容与清单一致且相互高度一致**，不能把这种一致性提升为对生产、官方计费、served-model 或当时进程的外部证明。
