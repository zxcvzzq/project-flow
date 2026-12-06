# PF-AUTHOR-01A-AUD 隔离记录

时间：2026-12-06。审计开始时主仓 `HEAD` 为 `e28cb94f72e0c10f8aa1ea9800da4dd408aa2a4e`（其父提交是被审回执 `c5bf15897989602c8ae9e890906010ae7659a66d`），`git status --porcelain -uall` 为 0 行。

## 工作副本

```text
W=/tmp/pf-author-01a-aud.JhAa8sBx
TMPDIR=$W/tmp
FLOW_HOME=$W/flow-home
unset FLOW_RUN_ID
```

| 副本 | 命令 | HEAD |
|---|---|---|
| base | `git clone --no-local --no-checkout` 后 `checkout --detach 86355cf6047f263029885c90751f7a0d10668735` | `86355cf6047f263029885c90751f7a0d10668735` |
| delivery | 同上，SHA `c5bf15897989602c8ae9e890906010ae7659a66d` | `c5bf15897989602c8ae9e890906010ae7659a66d` |

两副本检出后 `git status --porcelain -uall` 为空。质量门与定向测试结束后再次为空。base 结束后仍为空。

## node_modules

```text
$W/delivery/node_modules -> /Applications/My_everything/dsh/project-flow-author-aud/node_modules
主仓 node_modules -> /Applications/My_everything/dsh/project-flow/node_modules
realpath($W/delivery/node_modules) = /Applications/My_everything/dsh/project-flow/node_modules
```

校验：`tsc -v` 为 `Version 7.0.2`；`cmp` 交付副本与主仓的 `package-lock.json` 相同。副本 `.git/info/exclude` 追加 `/node_modules`，使符号链接不进入 `git status`。未执行 `npm install` / `npm ci`。

## 台账

审计开始与副作用探针之后、写入本证据目录之前，主仓：

| 文件 | 字节 | SHA-256 |
|---|---|---|
| `docs/engineering/evidence/agent-runs.jsonl` | 437 | `a155313b75223489ec66023f4426e7eb30694b74d4b62d150ed864d278f5239d` |
| `docs/engineering/evidence/quota.jsonl` | 353 | `f0cb90c2b5be6a69345c43124e82adb4adb7f422f40c5ac6940c24e2d8626b27` |

两次 SHA-256 相同。坏 authoring 的 `run` 没有在 `FLOW_HOME` 或临时项目目录写入台账。合法声明的正对照只写入 `/tmp/pf-author-01a-aud.JhAa8sBx/side/run-positive/docs/engineering/evidence/`。质量门期间 `FLOW_HOME` 指向 `$W/flow-home`，主仓 `git status` 在写本证据目录之前仍为 0 行。
