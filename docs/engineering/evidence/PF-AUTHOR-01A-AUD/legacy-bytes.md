# PF-AUTHOR-01A-AUD 旧包逐字节比对

允许差异：无。任一 stdout、stderr 或退出码差异都算未通过。比对在两个干净副本上执行，环境去掉了 `NO_COLOR` 与 `FORCE_COLOR`（这两项同时存在时 Node 会往 stderr 打带 PID 的警告，PID 不同会造成假差异）。第一次带该警告的比对里，去掉这两行之后产品 stderr 已经相同；下面的哈希是去掉环境变量后的正式原件，路径在 `raw/legacy-clean/`。

输入在两个提交上字节相同，且都不含 `"authoring"`。

| 输入 | 输入 SHA-256 |
|---|---|
| `tests/fixtures/task-package/flat/task.json`（有 `plan_version: 1`，无 authoring） | `8c9d9f926ca1f38d44ba540a15b9b5c1c06f428edd0653e63e2cb2b3f00ee6f8` |
| `tests/fixtures/task-package/legacy/task.json` | `7eceb79012d46ae58422f16a8a9c45a452fd72c335eeb65a028b4fe7a963c239` |
| `docs/engineering/tasks/DOGFOOD-01.task.json` | `717c484240f3b35f8a78c99e26326c490ff364192473ed3358c9ef5d19df95bc` |

命令（`base` = `86355cf6047f263029885c90751f7a0d10668735`，`delivery` = `c5bf15897989602c8ae9e890906010ae7659a66d`）：

```text
cd $W/<base|delivery>
node src/cli.ts brief --task=<相对路径>
node src/cli.ts dispatch --task=<相对路径>
```

## 结果

| 输入 | 命令 | 退出码 base/delivery | stdout SHA-256（两边相同） | stderr SHA-256（两边相同） | 字节 |
|---|---|---|---|---|---|
| flat | brief | 0/0 | `2ef56a9dc60e11014e84e7714018b4a0368aa452220b053792c6f74dfb26abbc` | `0285f32e2531a34fbd7f0ed468f030ffb406c337c778e1b9bc56a9710055bbc4` | 4077 / 537 |
| flat | dispatch | 0/0 | `496bc71511582e24c00bde73d882dabefcc52a670da9e3b143c622bce99d9eac` | 同上 `0285f32e…bbc4` | 11076 / 537 |
| legacy | brief | 0/0 | `a997839f1b0e16cf5eda181344685eccf1ae56281f9c2e9bba27b25356e1a6e2` | `3c8d2c9be5fa7a865761a94454eef7935ce6cf8d72e43e10cfbe3b6137e1a96d` | 3964 / 1459 |
| legacy | dispatch | 0/0 | `22b8b8f824f77fe89d1e0ff677b7470b4e951271d6d4f7a697a775114a993583` | 同上 `3c8d2c…a96d` | 10957 / 1459 |
| DOGFOOD-01 | brief | 0/0 | `eadd9f16a66c483be84e2ff27a562137cfab3565873b4551fceb0cd88655a06c` | `0285f32e2531a34fbd7f0ed468f030ffb406c337c778e1b9bc56a9710055bbc4` | 4199 / 537 |
| DOGFOOD-01 | dispatch | 0/0 | `a9a9afd4db4277e6bd3a8836fc9cd5ecb03f8c6a2b5c30bc77d341f499b6140a` | 同上 `0285f32e…bbc4` | 11216 / 537 |

六对 stdout 与六对 stderr 均 `cmp` 相同，六对退出码相同。flat 与 DOGFOOD-01 的 stderr 是两条既有警告（缺 experience、缺 doc_impact）。legacy 的 stderr 在这两条之前还有五条 access/review 迁移警告。这些警告行也逐字节相同。没有需要定位的产品差异。

`.flow.json` 的 kit 路径是绝对路径 `/Applications/My_everything/dsh/多Agent动态并行工程启动包`，两个副本解析到同一角色卡路径，因此角色卡绝对路径没有造成 stdout 差异。
