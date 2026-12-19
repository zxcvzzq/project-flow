# C2 — 身份、键与规范元数据绑定

本文件为 builder 自检证据。对应 C2。初版 F 的核心摘要为 `f89ca156…`、测试 `a3e6448a…`（历史）；F1 返修后最终摘要见 `manifest.json`（核心 `d9e39c06…`，测试 `b0479369…`）及下节。

## 夹具与两种既有身份键

- 真实无远端临时 Git：在 X 内 `git init -q -b main` 得主树 W=`主 树`；用真实 `git worktree add -q --detach` 得链接树 L=`链 接`。两树均有中文与空格组成的根 `子 目录/说明.txt`。不含 origin，Git 配置用隔离 HOME 与 `GIT_CONFIG_NOSYSTEM=1`、`GIT_CONFIG_GLOBAL=/dev/null`。
- 主树、主树子目录、链接树、链接树子目录四个起点调用现有只读 `locateLayoutWorkspace`，再由 `deriveProjectKey` 和 `runnerLedgerPaths` 的 cloneKey 建立 `LayoutBinding`。断言四个起点导出同一 `commonDir`、`workspaceRoot`、`projectKey`、`cloneKey`、workspaceId；`project` 是测试合成的固定标识，不是真实项目。
- `createFixedLayoutMetadata`/`encodeFixedLayoutMetadata`（`src/core/fixed-layout-init.ts:154,170`）仅接受 6 个绑定字段并生成规范顺序、固定版本 `schemaVersion:1,layoutVersion:1` 的 JSON 文本与 LF；返回对象冻结。`metadataMatchesBinding`（`:207`）逐项比较全部字段；`workspaceId` 固定 32 位小写十六进制，project 是受限 ASCII，projectKey 为 64 位小写十六进制，cloneKey 由合同路径分类核验。

## 拒绝面与实测

| 范围 | 测试定位 | 观察 |
|---|---|---|
| 四起点同一规范元数据；不同 project/clone/重建路径/错键不匹配 | `tests/fixed-layout-init.test.ts:675` | `createFixedLayoutMetadata` 输出一致，`metadataMatchesBinding` 只在对应绑定为真；改变 project、cloneKey、projectKey、workspaceId、根路径或重建不同身份后不匹配，无重新绑定或覆盖接口。 |
| 严格解码、坏版本、缺/多/重排/重复字段、截断、非规范 JSON、坏 UTF-8、超长 | `tests/fixed-layout-init.test.ts:715`；核心 `decodeFixedLayoutMetadata:175` | 20 组畸形/非规范样例分别抛稳定错误码：`INVALID_METADATA`、`INVALID_METADATA_ENCODING`、`INVALID_METADATA_JSON`、`METADATA_TOO_LARGE`（>16 KiB）、`UNSUPPORTED_VERSION`、`NON_CANONICAL_METADATA`。拒绝包括无尾 LF、未知字段、字段顺序变化、重编码不逐字节一致。 |
| 绑定根对与键域校验、异树/同根/包含关系拒绝 | `tests/fixed-layout-init.test.ts:752`；核心 `assertLayoutBinding:321` | 非法根、相对根、尾斜杠、重复斜杠、控制字符、workspace=common、linked=workspace 或相互包含等拒绝为 `INVALID_BINDING`；不猜测或规范化修正输入。 |
| 进程内能力绑定 | `tests/fixed-layout-init.test.ts:786`；核心 `createFixtureAuthority:244`、`assertAuthority:285` | 只接受本进程签发的对象；spread/JSON 重放/伪造拒绝为 `CAPABILITY_REQUIRED`；撤销后 `CAPABILITY_REVOKED`，过期 `CAPABILITY_EXPIRED`，错 action/root 拒绝；可用性判定与断言一致；核验失败发生在适配器 observe 前。 |

## 首轮红与修正说明

- attempt 1 的 C2 authority 例曾因测试误把空 roots 数组当作 `CAPABILITY_ROOT_DENIED`；`assertAuthority` 的 roots 循环无检查项，正确结论是无待核 root、并非拒绝，故移除该过强断言，保留明确错根与各原因码覆盖。该失败是测试预期纠偏，不放松任何正确性断言；修复后 attempt 4 起 C2 全绿。
- 初版 F 的定向结果：attempt 25 `tests 29, pass 29, fail 0, cancelled 0, skipped 0, todo 0`，exit 0；完整 check attempt 29 `tests 1252, pass 1252, fail 0, cancelled 0, skipped 0, todo 0`，exit 0（attempt 28 为同一旧字节的复跑）。F1 最终结果见下节。原始输出在 `attempts.jsonl` 对应序号。

## F1 返修：规范绝对根与别名拒绝

- 新增 `isCanonicalAbsoluteRoot` 仅接受以单 `/` 开头、非根、无尾 `/`、无 `//`、反斜杠、冒号、控制字符、NFC 不稳定码点、空/`.`/`..` 段的绝对目录；合法中文、空格、`.hidden`、`...` 名称保留。`isWithinDirectory` 对两参数先作该严格验证，再逐路径段全等匹配，非规范输入返回 false，不再作字符串前缀判断。
- `assertCanonicalRoot` 在 metadata/authority/boundary（binding、rootPath、runnerLedgerRoot、allowedRoots 等）统一以 `INVALID_BINDING` 拒绝点段/别名；`assertAuthority` 对非规范请求 root 先给 `CAPABILITY_ROOT_DENIED`（authority），`isFixtureAuthorityUsable` 同步为 false；`assertLayoutBinding` 拒绝 commonDir 与 linked 根互相包含/相等；observation 要求 linked gitDir 在 `commonDir/worktrees` 下且逐段规范，runnerLedger 的仓内检查改用逐段包含。
- 新增四例位于 `tests/fixed-layout-init.test.ts:2350,2389,2425,2448`：C2 规范/别名根；C3 authority 与 observation 别名；C3 preview/init 在适配器调用前拒绝 commonDir=L、L/.git、X（`INVALID_BINDING`/stage binding，steps=[]、零写零差异）；C6 O 域真实文件别名不触达适配器而真外部同前缀兄弟仍允许。
- F1 先在旧核心上跑出 attempt 30（33 tests，29 pass，4 fail，exit 1），再实现严格规则；attempt 32 曾因既有静态顺序断言命中 helper 中相同 NFC 子串遗留 1 fail，调整 helper 局部变量写法且不改语义后 attempt 33 定向 33/33 exit 0。最终完整 `npm run check` attempt 36：1256/1256 pass，0 fail/cancelled/skipped/todo，exit 0。原始 stdout/stderr 与时间均在 attempts 30–36。

真实项目路径、真实 Key/凭据或其他平台身份仍未验证；本片只覆盖合成固定绑定与既有只读 Git 定位的联合输出。
