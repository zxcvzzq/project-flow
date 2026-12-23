# C5 — 窄写集、机械自检、十节回执与本地交付提交

## 基线与写集

- 独立 worktree：`/Applications/My_everything/dsh/project-flow/.worktrees/pf-cli-auto-delivery-01`；施工基线 S=`41516468a44798ece62f02f488a00a416d39df2d`；初始 HEAD=S 且 clean。
- 仅新增允许写集内文件：`src/core/delivery-check.ts`、`src/commands/delivery-check.ts`、`tests/delivery-check.test.ts`、本任务证据目录与固定交付回执。
- 未改 `src/cli.ts`、既有规则/命令模块、旧测试、旧证据、任务包/任务书、依赖清单、配置；无新依赖、无符号链接、无二进制。

### 相对 S 的窄写集结果

```text
A	docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C1-contract-and-cli.md
A	docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C2-reuse-and-parity.md
A	docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C3-boundaries-legacy-readonly.md
A	docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C4-directed-regression.log
A	docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C4-docs-check.log
A	docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C4-full-check.log
A	docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C4-red-before-green-green.log
A	docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C4-red-before-green-initial.log
A	docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C4-tests-and-full-check.md
A	docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C4-typecheck.log
A	docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C5-scope-and-delivery.md
A	docs/engineering/tasks/交付-PF-CLI-AUTO-DELIVERY-01.md
A	src/commands/delivery-check.ts
A	src/core/delivery-check.ts
A	tests/delivery-check.test.ts
```

（最终 staged 快照：15 个 A 文件，全部在 allowed_paths 内；`C4-full-check.log` 已落盘后重跑同一命令。）

### `git diff --check` 与文件类型

- `git diff --check 41516468a44798ece62f02f488a00a416d39df2d` → exit 0；`git diff --check --cached 41516468a44798ece62f02f488a00a416d39df2d` → exit 0。
- `git diff --cached --summary S` 全部为 `create mode 100644`，无符号链接（120000）、无可执行位、无二进制（`--numstat` 无 `-`）。
- 无 `package.json`/`package-lock.json`/`src/cli.ts`/既有源文件/旧测试/旧证据进入 diff；新增文件均在 allowed_paths 内。

## 机械自检

- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-CLI-AUTO-DELIVERY-01.task.json --json` → exit 0；errors=0, warnings=0。
- `node src/tools/receipt-helper.ts check --task=docs/engineering/tasks/PF-CLI-AUTO-DELIVERY-01.task.json --receipt=docs/engineering/tasks/交付-PF-CLI-AUTO-DELIVERY-01.md --json` → exit 0；ok=true, findings=[], stdoutCompared=false。
- `node src/cli.ts check-return --task=docs/engineering/tasks/PF-CLI-AUTO-DELIVERY-01.task.json --receipt=docs/engineering/tasks/交付-PF-CLI-AUTO-DELIVERY-01.md --base=41516468a44798ece62f02f488a00a416d39df2d --json` → exit 0；ok=true, summary={errors:0, warnings:0}, findings=[]；stderr 为空。
- `npm run check`（lead 授权后独占）→ exit 0；tests=2531, pass=2531, fail=0, cancelled=0, skipped=0, todo=0, duration_ms=343394.626292；详见 C4-full-check.log 与 C4-tests-and-full-check.md。

## 本地交付提交

- 唯一本地交付提交 D 以 S 为 parent，仅包含本窄写集；不 push、不 gate、不 merge、不改 main。D 的 SHA 由提交后的交付回报提供（不能写入自身 blob）；提交后工作树干净，`git rev-list --parents -n 1 HEAD` 与 check-return 复核通过。

## 十节回执

- 回执 `docs/engineering/tasks/交付-PF-CLI-AUTO-DELIVERY-01.md` 按任务 output_schema 包含固定十节，frontmatter 六字段齐全，`status: READY_FOR_REVIEW`；只声明待复核，不声明 ACCEPTED/DONE。
- 回执内写明未验证、需要人工复核、需要决定（无）、自决记录、经验系统交付检查与本次发现；变更文件逐行列出写集内实际路径。
