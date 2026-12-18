# C1 正例证据 — PF-TASK-TOOLS-01

对象：实现提交 `085539f490365d68a1cb3208656174a603f347e6`（本工作树）。原始命令与输出见 `raw/positive.log`（完整 stdout/stderr/退出码/文件 SHA-256）。

| 输入 | 命令（摘要） | 退出码 | 实际输出/对象 |
|---|---|---|---|
| builder 最小角色包 | `node src/cli.ts task new --id=PF-TOOLS-POS-01 --role=builder --commit=085539f490365d68a1cb3208656174a603f347e6 --dir=. --out=<scratch>/builder.task.json --json` | 0 | `ok:true`；`id=PF-TOOLS-POS-01`，`role=builder`，`repo.head` 与 `delivery.base` 解析为完整 OID `085539f...f347e6`；`allowed_paths=["docs/engineering/tasks/交付-PF-TOOLS-POS-01.md","docs/engineering/evidence/PF-TOOLS-POS-01/**"]`；`read_only=false`；文件 1611 bytes，SHA-256 `d10f7f5e65353d4269603aa119c8d701e4c93cdc1b031338f690ed501b277599` |
| builder 验证 | `node src/cli.ts task validate --task=<scratch>/builder.task.json --dir=. --json` | 0 | `ok:true`，`head=base=085539f...f347e6`，`errors=[]`，`warnings=[]` |
| auditor 最小角色包 | `node src/cli.ts task new --id=PF-TOOLS-POS-01-AUD --role=auditor --commit=085539f490365d68a1cb3208656174a603f347e6 --dir=. --out=<scratch>/auditor.task.json --json` | 0 | `ok:true`；`id=PF-TOOLS-POS-01-AUD`，`role=auditor`，`read_only=true`，`delivery.requireCommit=false`，`delivery.checkReturn=false`；`allowed_paths=["docs/engineering/tasks/交付-PF-TOOLS-POS-01-AUD.md","docs/engineering/evidence/PF-TOOLS-POS-01-AUD/**"]`；`forbidden_paths` 含 `src/**`/`tests/**`/`plugin/**`/`scripts/**`；文件 1709 bytes，SHA-256 `7c282708821920b59615cdda3cfda3a33a68d8b86bc4173fe6035b808257e361` |
| auditor 验证 | `node src/cli.ts task validate --task=<scratch>/auditor.task.json --dir=. --json` | 0 | `ok:true`，`head=base=085539f...f347e6`，`errors=[]` |
| 重跑同名文件 | 再次执行同一 builder `task new ... --out=<scratch>/builder.task.json` | 2 | 人类输出：`Output path already exists as a file; the original was preserved and not modified.`；不覆盖；重跑前后 SHA-256 均为 `d10f7f5e...77599`（原件保留） |

补充：`tests/task-tools.test.ts` 的 T1 断言上述字段并额外验证生成包可被既有 `flow brief` 正常渲染（exit 0）；T2 断言同名重跑 exit 2 且原文件字节不变。原始定向测试日志见 `raw/task-tools.test.log`。
