# PF-LAYOUT-01 / C6 — 导入与只读定位的无副作用证据

测试：`tests/fixed-layout.test.ts` 的 C6（第 697–762 行）、快照函数 `gitStateSnapshot`（第 679–695 行）及临时夹具清理 `after`（第 52–56 行）。执行者 identity 同 `registry.md`。

## 前后快照范围

在隔离 TMPDIR 下创建一套新的真实主树与 linked worktree；执行前、执行后分别取：

- 夹具沙盒整树（路径、类型、大小、字节 SHA-256）；隔离 FLOW_HOME 整树与目录列表，并保留 `sentinel.txt` 原字节；
- 主树与 linked 树除顶层 `.git` 外的整树；两者 HEAD、含 ignored 的完整 `git status --porcelain=v1 -uall --ignored`、`git worktree list --porcelain`、local config 全量；
- gitDir 与 commonDir 的树条目，以及 `info/exclude` 与 index 文件 SHA-256（存在时）；
- 检查两树和 gitDir/commonDir 无 `.pf`、无 `.lock` 名字。

## 操作序列

1. 记录 before；确认隔离 FLOW_HOME 有哨兵，沙盒内无 `.pf`。
2. 对主树根/主树子目录/linked 根/linked 子目录各定位 2 次（共 8 次），均返回主树 workspaceRoot。
3. 再以毒 Git 环境定位 linked 子目录；以探测替身注入一次 ETIMEDOUT；以真实 `node --input-type=module --eval` 新建进程动态导入模块（验证导入自身无副作用，非已有进程缓存）；再注入第二次超时；最后重新健康定位。
4. 取 after，逐项 deepEqual / 字节相等；哨兵与 FLOW_HOME 目录列表完全相同。

## 实测结果

- `node --test tests/fixed-layout.test.ts` → 退出 0；`logs/targeted-green-04.log` C6 pass。全部 before/after 字段相同，没有 .pf、锁或额外目录；已有文件未变。
- 故障仅注入到探针调用，解除后同一健康输入可再次定位；不将故障当缓存或全局状态。
- 默认探针是只读 Git（`rev-parse`、`worktree list`），有 timeout/maxBuffer；模块顶层只建立内存表，不写磁盘、不读 FLOW_HOME、不创建第二套 `.pf`。
- 测试收尾仅当临时目录 basename 以 `pf-layout-01-test-` 开头且其父目录等于隔离 TMPDIR 的真实路径才 `rmSync`；不清理真实用户目录、仓库、远端或别的测试资源。没有运行项目 gate，没有 push/merge。
- 另见 `verification.md` 的 C7 独立临时副本还原：只在自建临时副本删除本片允许路径，从未在实仓回退或 checkout。

