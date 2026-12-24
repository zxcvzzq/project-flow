# C1 · 派审绑定、祖先血缘、干净树与受保护文件零改动

- 绑定对象（lead 派审消息）：D=`23d79f4dcfab5394bcf5f565a7cd1905dfe3c486`，D tree=`62daf5ca1121b2a77fcd3fd6ffd5b4dc1594a1f7`，S=`080af007e2417d56d4c28018f2676b426360334a`，AUD_SETUP=`9290b9b828ee4323950e2c67f68c80fb62cfe26c`。
- 独立脚本 `scripts/c1-binding.sh` 在 D worktree 上执行；结果：HEAD/tree 与绑定一致，worktree status 为 0 行；S 是 D 祖先；D 不是 main 祖先（`merge-base --is-ancestor D main` exit 1），main/D merge-base=`00253a7…`；受保护 13 路径 `git diff S..D` 为空（exit 0）。
- 原 4 个 JS（index.js、client.js、src/service.js、src/routing.js）无 child_process/execFile/spawnSync 命中；`progress-service.js` `buildChildEnv()` 为 7 键白名单（ELECTRON_RUN_AS_NODE=1、GIT_OPTIONAL_LOCKS=0、GIT_TERMINAL_PROMPT=0、PATH、HOME、LANG、LC_ALL），无 ctx.tools 命中，无文件写入 API 命中；`client.js` 无定时器/浏览器存储命中。
- 判定：C1 met。

## 原始独立复跑输出

```text
== bindings and clean tree ==
worktree HEAD: 23d79f4dcfab5394bcf5f565a7cd1905dfe3c486
worktree tree: 62daf5ca1121b2a77fcd3fd6ffd5b4dc1594a1f7
worktree porcelain status: 0 lines
HEAD_EQ_D=ok
TREE_EQ=ok
S_ANCESTOR_D_exit=0
D_ANCESTOR_MAIN_exit=1
D commits atop S:
23d79f4 docs(pf): record panel V2 full check, receipt, and delivery evidence
1ca2f17 feat(pf): upgrade task panel progress scope, active run signals, and tokens
merge_base_main_D=00253a705f4f28a06f9212d241ee5809f871a442
branches containing D:
  (no branch)
  pf-task-panel-v2-01
== protected diff S..D (expected empty) ==
protected_diff_exit=0
== original four JS: child_process absent (expected CLEAN) ==
index.js: CLEAN
client.js: CLEAN
src/service.js: CLEAN
src/routing.js: CLEAN
== progress-service: ctx.tools and write APIs absent (expected no output) ==
== progress-service buildChildEnv ==
533: function buildChildEnv() {
534:   const env = { ELECTRON_RUN_AS_NODE: '1', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' };
535:   for (const key of ['PATH', 'HOME', 'LANG', 'LC_ALL']) {
536:     if (typeof process.env[key] === 'string') env[key] = process.env[key];
537:   }
538:   return env;
539: }
== client.js timers/browser storage (expected no output) ==
== all D-S file status (for C6 cross-check) ==
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/C1-progress-core-and-adoption.md
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/C2-active-runs-and-start-signal.md
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/C3-host-service-and-redaction.md
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/C4-panel-ui-css-and-docs.md
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/C5-tests-and-full-check.md
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/C6-scope-and-delivery.md
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/docs-check.exit
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/docs-check.log
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/full-check.exit
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/full-check.log
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/green-plugin.exit
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/green-plugin.log
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/green-root.exit
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/green-root.log
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/mechanical.log
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/node-check.log
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/plugin-five.exit
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/plugin-five.log
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/ps-mid-full.txt
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/ps-mid.txt
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/ps-post-full.txt
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/ps-post.txt
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/ps-pre-full.txt
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/ps-pre.txt
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/red-plugin.exit
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/red-plugin.log
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/red-root.exit
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/red-root.log
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/scope.log
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/targeted-root.exit
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/targeted-root.log
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/typecheck.exit
A	docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/typecheck.log
A	docs/engineering/tasks/交付-PF-TASK-PANEL-V2-01.md
M	dsh-pf-route-config/README.md
M	dsh-pf-route-config/client.js
M	dsh-pf-route-config/docs/DETAIL.md
M	dsh-pf-route-config/index.js
M	dsh-pf-route-config/locale/en.json
M	dsh-pf-route-config/locale/zh.json
M	dsh-pf-route-config/src/progress-service.js
M	dsh-pf-route-config/test/bundle.test.mjs
M	dsh-pf-route-config/test/host-progress-endpoint.test.mjs
M	dsh-pf-route-config/test/progress-service.test.mjs
M	src/cli.ts
A	src/commands/active-runs.ts
M	src/commands/progress.ts
A	src/core/active-runs.ts
M	src/core/progress.ts
A	tests/active-runs.test.ts
M	tests/progress.test.ts
== end ==
```
