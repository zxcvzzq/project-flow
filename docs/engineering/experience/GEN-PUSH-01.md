# LESSON-GEN 候选：git hook 在 linked worktree 里读 common hooks，授权文件才按 worktree 分开

- 成熟度：E1_EVIDENCED
- 作用域：GLOBAL
- 状态：PROPOSED
- 主题标签：git、hooks、worktree、安装路径、授权令牌、本地护栏
- 责任人：启动包维护者
- 创建时间 / 最后复核时间 / 下次复核条件：2026-10-28 / 2026-10-28 / git 的 hook 查找规则或 worktree 布局变化时
- 来源问题 / 任务 / 提交 / 版本：`SRC-006`（内部项目，已脱敏）
- 相关规则 / 知识 / 决策：与 `LESSON-GEN-013`（守卫/门禁先证明会红）互补；与“命令与 hook 共享一次授权”类实现同向。

## 结论（一句话）

给 git 装 hook 时，安装目标必须是 **git 实际读取的 hooks 目录**（`git rev-parse --git-path hooks`）：linked worktree 的 `--absolute-git-dir` 指向 `.git/worktrees/<name>`，但 git 执行的是 common hooks；若要“命令放行一次、hook 据此放行”，把短期令牌写到各自 worktree 的 git-dir，hooks 只装一份。

## 六字段

- 触发信号：本地 pre-push 护栏在普通克隆里能拦住直接推送，但在 linked worktree 里直接推送成功，护栏形同虚设。
- 一句话结论：hook 安装路径用 `git rev-parse --git-path hooks`（worktree 下是 common hooks）；令牌/授权文件按 `git rev-parse --absolute-git-dir` 放，worktree 之间互不串用。
- 证据：同一任务里先按 `<absolute-git-dir>/hooks` 安装，linked worktree 直推未被拦；改为 `--git-path hooks` 后同一用例被拦、受控命令放行；普通仓库两种算法指向同一路径；临时本地 bare 仓库验证推送成功后令牌被删除、失败后同样删除。
- 适用范围：任何在 git hooks 上做本地护栏/自动化的工具，且需要支持 linked worktree 或多工作树并行。
- 失效条件：git 改变 hook 查找规则（例如默认支持 per-worktree hooks）；或工具明确不支持 worktree。若需要防并发/多用户伪造，文件令牌不够，应改用远端保护或系统级凭据。
- 复核日期：2026-11-28。

## 推荐做法

1. **先验证会用哪份 hook**：在目标仓库类型（普通克隆 / linked worktree）里写一个打印路径或直接失败的临时 hook，实际推一次，确认 git 真的执行了它；不要只看安装成功与否。
2. **安装路径用 git 查询结果**：`git rev-parse --path-format=absolute --git-path hooks`（旧版本回退 `--git-path hooks` 再相对项目根解析）；普通仓库与 worktree 都能落到 git 实际读取的位置。
3. **授权状态按 worktree 隔离**：令牌/锁/状态文件放 `<absolute-git-dir>/`（worktree 各自的 git-dir），hook 里再用 `git rev-parse --absolute-git-dir` 定位；hooks 本身只装一份。
4. **令牌绑定代码状态和有效期**：一行 `<完整 HEAD> <过期 epoch 秒>`，TTL 只覆盖一次操作；hook 校验 HEAD 完全一致且未过期，格式非法/多余字段一律拒绝。
5. **清理路径写成 finally**：成功、失败、信号终止都删令牌；接受“进程被强杀时令牌最多留到 TTL”这一窗口，并把它写进风险说明。
6. **证明会红**：测试必须包含“绕过受控命令直接执行底层动作会被拦”的用例，并在 linked worktree 与普通克隆两种布局各跑一次。

## 不适用条件与反例

- 反例：只断言 `install` 写出了文件、退出 0，就认为护栏生效；在 worktree 里实际推送仍放行。
- 反例：把 hook 写到 worktree 的 git-dir（`<absolute-git-dir>/hooks`），然后从别的 worktree 推送——两份状态互不可见，行为不可预测。
- 反例：把授权令牌放进工作区或共享目录，导致多个 worktree 互相复用、提交时误入版本库。
- 反例：令牌永不过期，一次授权后任意时间都能推送。
- 不适用：目标平台不是 git，或 hook 路径由平台集中管理（如服务端 hook、托管平台的预接收检查）时不适用；这类场景应直接依赖服务端保护。

## 证据与验证

- 事实证据：来源项目的集成测试在两种布局下分别安装并真实推送：普通克隆的直推被拦；worktree 按 worktree git-dir 安装时直推未被拦（红灯），改用 `--git-path hooks` 后直推被拦、受控命令放行；令牌成功/失败两条路径都断言文件被清理；dry-run 断言不产生令牌与运行记录。
- 来源：`SRC-006`（内部项目，已脱敏）。
- 验证范围：单项目的 macOS + 一个 git 版本；其它 git 版本/文件系统与多用户并发需按各自环境重验。

## 固化状态

- [ ] 正式规则候选
- 自动化资产位置：hook 安装/状态/集成推送测试（普通克隆 + linked worktree 两套布局；直推被拦与受控命令放行；令牌清理正反路径）。

## 复核与失效

git hook 查找规则、worktree 元数据布局或授权机制变化时重新评估；若平台提供官方的 per-worktree hook 机制或服务端强制校验，本方法可降级为历史经验。
