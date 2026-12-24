# C2 — 根因修复、env 白名单与文档最小同步逐行审查

审查命令：`git -C "$WT" diff -U4 S_REWORK D_REWORK -- dsh-pf-route-config/src/progress-service.js dsh-pf-route-config/test/progress-service.test.mjs docs/engineering/plans/next-phase-20261224/DOCK-PROGRESS-TAB.md`（只读）。以下行号均为 D_REWORK 中的行号。

## 实现 diff（仅一行）

`dsh-pf-route-config/src/progress-service.js` 的唯一改动位于 `buildChildEnv()` 的初始对象字面量（401–406 行）：

```diff
 function buildChildEnv() {
-  const env = { GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' };
+  const env = { ELECTRON_RUN_AS_NODE: '1', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' };
   for (const key of ['PATH', 'HOME', 'LANG', 'LC_ALL']) {
     if (typeof process.env[key] === 'string') env[key] = process.env[key];
   }
   return env;
 }
```

- **仅新增子进程变量**：D 的 402 行只是给新建的局部对象 `env` 增加 `ELECTRON_RUN_AS_NODE: '1'`。宿主环境只被读取（405 行），没有写入 `process.env[...]`、没有 `delete process.env`，也没有修改 `process.env.ELECTRON_RUN_AS_NODE` 或任何宿主全局。
- **白名单零扩大**：初值仅 `ELECTRON_RUN_AS_NODE`、`GIT_OPTIONAL_LOCKS`、`GIT_TERMINAL_PROMPT`；循环仍只透传 `PATH`、`HOME`、`LANG`、`LC_ALL` 四个宿主键（405–407 行）。除此之外没有其它宿主变量透传；`PF_*`、`NODE_OPTIONS` 等不在允许集合内。
- **执行安全语义未动**：`runProgress` 仍在 473 行调用 `buildChildEnv()` 并经 476–481 行把 `timeout: timeoutMs`、`maxBuffer: maxBufferBytes`、`env`、`windowsHide: true` 传给 runner；默认仍取 `DEFAULT_TIMEOUT_MS = 10_000`（14 行）和 `DEFAULT_MAX_BUFFER_BYTES = 2 * 1024 * 1024`（15 行）。`defaultExecRunner`（372–399 行）仍保留 `shell: false`（378 行）、`timeout: opts.timeout`、`maxBuffer: opts.maxBuffer`、`windowsHide`、`encoding: 'utf8'`、`env: opts.env`。
- **只读与脱敏未动**：`redactAbsolutePaths`（149–152 行）仍为 `text.replace(/(?:\/[A-Za-z0-9._-]+)+/g, '[path]')`；`fail` 仍对 message 调用该函数（409–410 行），`PROGRESS_INVALID_OUTPUT` 的 502 映射仍在 502、505 行。`git diff` 未涉及只读白名单投影或路由/鉴权/客户端代码；C4 的真实只读探针输出 `boundary: "read-only-progress-projection"`、`command: "progress"`。
- **无新依赖/网络**：改动文件不含 import/require 变化；`dsh-pf-route-config/package.json`、根 `package.json` 均不在 diff 中（C1 受保护 diff 为空，C6 全量名单独核对）。

## 测试 diff 审查

- 唯一修改的既有测试断言块：`dsh-pf-route-config/test/progress-service.test.mjs` 原断言仍全部保留（`GIT_OPTIONAL_LOCKS==='0'`、`GIT_TERMINAL_PROMPT==='0'`、键集循环、无 `PF_`、无 `NODE_OPTIONS`），新增 `assert.equal(call.opts.env.ELECTRON_RUN_AS_NODE, '1')`（D 470 行）并在既有 `allowedKeys` 集合中仅加入 `ELECTRON_RUN_AS_NODE`（471 行）——这是对新增白名单键的必要同步，且由“白名单等于 `GIT_OPTIONAL_LOCKS`/`GIT_TERMINAL_PROMPT` + 四宿主键”收紧为“多一个固定值 `1` 的 `ELECTRON_RUN_AS_NODE`”，没有删除或放宽既有断言。diff 统计为 84 insertions / 1 deletion，旧块只改了这 1 个 `allowedKeys` 行。
- 新增测试 1（479–522 行）：捕获 `_execRunner` 的 `opts.env`，断言键集严格为 7 个允许键（504–507 行）、`ELECTRON_RUN_AS_NODE==='1'`、两个 `GIT_*` 值保持 `0`，并用宿主哨兵 `PF_REWORK_SENTINEL_SECRET='rework-secret'` 与 `ELECTRON_RUN_AS_NODE='host-sentinel'`（487–489 行）核对子进程 env 不含哨兵且宿主 `process.env` 未被改写（514–515 行）；`try/finally` 恢复宿主环境（517–522 行）。
- 新增测试 2（524–553 行）：使用未改动的公共入口与真实 `defaultExecFile` 路径，临时 `cli.js` 在缺少 `ELECTRON_RUN_AS_NODE==='1'` 时写出非 JSON 文本并退出 0（537 行），有哨兵泄漏时同样输出非 JSON（538 行）；断言返回 200 投影、子进程观测 `ELECTRON_RUN_AS_NODE` 为 `'1'`、宿主未改（541–551 行）。测试夹具写在测试临时目录，不写仓库。
- 永久测试中 `grep -n "/Applications\|/Users/"` 无命中；只在运行期用 `os.tmpdir()` 建临时目录。无新增 import、依赖或真实网络调用。

## 文档 diff 审查

`docs/engineering/plans/next-phase-20261224/DOCK-PROGRESS-TAB.md` 只改了 §2.1 的两处：111 行在既有 `env` 示例代码块加 `ELECTRON_RUN_AS_NODE: '1'`；122 行加一条 `Electron 宿主子进程环境约束` 说明（原因、不改宿主 env、不扩大白名单、`shell:false`/超时/maxBuffer/只读/脱敏不变、验证事实）。没有新增/重写章节、接口、状态码或其它设计内容；总 diff 为 2 行增加、0 行删除。

## 结论

根因修复确为 `buildChildEnv()` 仅新增子进程 `ELECTRON_RUN_AS_NODE: '1'`，未改写宿主 `process.env`、未扩白名单，既有安全语义与断言未弱化，文档为 §2.1 最小同步。**C2 met。**
