# PF-LAYOUT-03 C1 范围、身份与写集证据

本文件是 builder 的自检证据，不是独立审计或验收结论。对象是隔离交付仓的 PF-LAYOUT-03；仅新增任务包 allowed_paths 允许的 13 个文件，核心未接任何生产入口。

## 授权对象与身份

- 本文件只对应 R1 清洁重做链：从 S 新建隔离证据尝试行，不复制旧 attempts/旧日志、不引用旧交付实测作为本次证据；旧交付与旧审计保留只读。
- 交付仓：/private/tmp/pf-layout-03.CFfQxm/rework/repo；分支 layout/pf-layout-03-rework。
- 外部签发 S：e05f023aefb3c1ed70d040018f72cec584133ad6；S 单父 J=2d1f2252f17ccc98700ae0c8317a38fcff89bd99；S tree f4b662f12bd8aa69805c178eba1e1976433a0380；J tree 70ef2b51d546bcb37cab97b47cb0b04fb3727f94。
- 仓外原件与任务包/书只读。测试 C1 校验 V 的 HEAD=S、tree/parent 与 J..S 恰两件新增：docs/engineering/tasks/PF-LAYOUT-03.task.json 与 docs/engineering/tasks/任务书-PF-LAYOUT-03.md（tests/fixed-layout-custody.test.ts:747–765）。
- C1 还逐件复算任务包 planning_source.inputs 中仓内原件（至少 7 件）的 SHA-256 并核对 C1–C9、allowed_paths 长度 13、experience.candidates 为空（tests/fixed-layout-custody.test.ts:767–787）。构建产物未改任务包/书及其它既有文件。

## 受测文件与核心边界

- 新核心：src/core/fixed-layout-custody.ts；新测试：tests/fixed-layout-custody.test.ts。最终两个文件的 SHA-256 和行数见 verification.md 与 manifest.json。
- 新核心只导入 node:crypto 与既有 src/core/fixed-layout.ts 的 classifyLayoutPath、generateLayoutPath；不导入 fs/child_process/net/http/worker_threads/os/process 等，不读取 Date.now、new Date(、Math.random、process.env（测试静态扫描 tests/fixed-layout-custody.test.ts:857–885）。
- 模块导入无读写或外部动作；C1 核对 checkout 顶层目录前后一致、既有 src/scripts/package.json 没有对新核心的引用或接线。测试用哨兵写入计数核对一次纯函数调用仅有显式哨兵动作。
- 实现全是显式注入输入的纯协议函数与 WeakMap 能力记录：能力由 grantCustodyCapability 在本进程签发；伪造、跨对象、动作/角色不匹配、重放、过窗在读取 claim/package 字节之前被拒绝，且不消耗正常输入（tests/fixed-layout-custody.test.ts:798–855）。

## 夹具身份与隔离

- B03：/private/tmp/pf-layout-03.CFfQxm/fixtures-03；外部核准实测 uid=501、dev=16777233、ino=155819141、mode=0700。C1 以独立元组校验，并证伪 B02 inode、系统 tmp 路径和错 mode 均不能满足 B03 守卫（tests/fixed-layout-custody.test.ts:789–796）。
- B02：/private/tmp/pf-layout-02.gDbciC/fixtures；uid=501、dev=16777233、ino=154808440、mode=0700，仅历史 02 回归原测试使用，不冒充 B03。
- 路径由 PF_LAYOUT_03_FIXTURE_PARENT 与 PF_LAYOUT_FIXTURE_PARENT 显式注入；模块无真实路径硬编码，失败不 skip/fallback。C5–C7 磁盘适配器私有于测试文件且未导出；真实写入仅在 B03 内以 mkdtemp 自建的 X 及其中合成的 main/vault/recovery/sentinel 子树；无真实项目、配置或网络访问。
- 隔离验证在仓外副本 V 使用 verify-env 下的 HOME、FLOW_HOME、XDG_*、NPM_CONFIG_CACHE、TMPDIR；GIT_CONFIG_NOSYSTEM=1、GIT_CONFIG_GLOBAL=/dev/null、NPM_CONFIG_OFFLINE=true；不启 hooks、不改共享配置、不安装包。

## 结论与边界

C1 的范围、对象绑定、角色/能力边界、夹具身份及未接线静态/导入检查由实际定向测试覆盖；全六条最终命令结果见 verification.md。无真实布局入口、真实保管、网络、签名或正式验收声明。
