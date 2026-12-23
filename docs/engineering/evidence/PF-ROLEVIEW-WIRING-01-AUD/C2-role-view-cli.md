# C2 · flow role-view 普通 CLI 的真实行为与错误合同

- 源码核对：`src/commands/role-view.ts:25` 直接 import 已验收 `compileRoleView`/`checkRoleView`；`:367` compile 调 `compileRoleView(contractRaw, role)` 后原样 `atomicWrite(outPath, result.view, ...)`；`:375` check 调 `checkRoleView(contractRaw, role, viewRaw)`，由 core 重新编译并比较完整字节，不读取 view 自报 hash；`:112–177` 用同目录临时文件 + fsync + close + rename，失败清理临时文件；`:334–389` 统一映射 exit 0/1/2 并输出无栈错误；`:28–41` usage 声明离线、不运行模型/网络/宿主。
- 入口耦合：`src/cli.ts` 新增 `role-view` 路由和 help 文案（D diff `src/cli.ts` +57/-6）；独立运行 `node src/cli.ts help`（cwd=D）exit0，stdout 含 `flow role-view compile --contract=<file> --role=<builder|auditor|reviewer|ops> --out=<file>`、`--prompt-format=full|role-view`、`--exec-contract=<file>`；`node src/cli.ts role-view --help` exit0 且含离线声明（independent2/3 记录）。
- 独立语义测试（脚本 `/private/tmp/pf-rv-aud-it/independent3.mjs`，全部在临时夹具目录运行，raw 输出见 `raw/independent3.out.txt`）：
  - builder：`node D/src/cli.ts role-view compile --contract=<fixture>/contract.json --role=builder --out=<tmp>/view.json --json` → exit0，out 3023 bytes，SHA-256 `c274c41e…932a8` == core `compileRoleView().view` 原字节；JSON `ok=true,schemaVersion=1,command=compile,role=builder,contractSha256,viewSha256=sha(out)`；`check` → exit0 `ok=true`；把 view 中 `project-flow-role-view` 改成 `...-X` 后 `check --json` → exit1，`ok=false`，finding `ROLE_VIEW_DRIFT`。
  - auditor / reviewer / ops 同样各建匹配合同夹具：compile exit0 原字节相等（2969 / 2983 / 2964 bytes，hash 分别为 `32c2a202…`、`10e3e65f…`、`bbb3b427…`），check 成功 exit0，篡改 view 均 exit1 `ROLE_VIEW_DRIFT`。
- 错误合同（independent2/3 raw）：
  - 缺 `--contract` → exit2，stderr `role-view: MISSING_ARGUMENT: missing --contract=<file> argument`，无 stack。
  - 未知 flag `--bogus=1` → exit2，`INVALID_ARGUMENT: Unknown option '--bogus'`，无 stack。
  - 读不存在合同 → exit2，`FILE_IO_ERROR ... ENOENT`，无 stack，且不创建 `--out`。
  - 合法 JSON 中 `--role=wizard`（编译语义拒绝）→ exit1，无 stack。
  - 不改坏合同 `--out` 已存在且无 `--force` → exit2 `OUTPUT_EXISTS`，sentinel `SENTINEL\n` 保持不变（未覆盖）。
  - 编译失败（读失败）不留下部分 `--out`（`existsSync=false`）。
- JSON 失败合同：`--json` 失败输出仍含 `schemaVersion/ok:false/command/role/contractSha256/findings`（compile 另含 `viewSha256:null`），finding 数组含稳定 `severity/code/path/message`（代码 `:67–96`、`:201–218`、`:239–256`；独立测试观察到 compile/check 字段与 ok=false）。
- 注：独立测试的临时夹具路径在被清理前位于 `/private/tmp/pf-rv-aud-it/`；完整 argv/exit/关键 stdout 已保存为 `raw/independent2.*`、`raw/independent3.*`，非 builder 自述。
