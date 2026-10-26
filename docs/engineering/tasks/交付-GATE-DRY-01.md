---
title: 交付记录 GATE-DRY-01
doc_type: record
status: READY_FOR_REVIEW
owner: 施工子会话（builder）
last_verified: 2026-10-26
verified_against: d647dc91e7b83608fa38855c6d1d0f7e376e5f6b（工作区，含本次未提交改动）
---

# 交付记录 · GATE-DRY-01 gate --dry-run：只预览命令，不执行

## 一句话结果

`flow gate --dry-run` 已实现：只读 `gate.json`，输出将执行的步骤（id/name/command/timeoutMs）并退出 0；不执行任何步骤、不写 `gate-latest.json`、不追加 `runs.jsonl`；`--dry-run --json` 输出可解析的预览对象；非法配置仍走现有 config 错误退出 2；不带 `--dry-run` 的 gate 行为完全不变。

## 变更文件

- `src/cli.ts`
- `src/commands/gate.ts`
- `src/core/gate.ts`
- `tests/gate.test.ts`
- `README.md`
- `docs/DESIGN.md`
- `docs/RUNBOOK.md`
- `CHANGELOG.md`
- `skills/project-flow/SKILL.md`
- `docs/engineering/tasks/GATE-DRY-01.task.json`（主会话创建的任务包，随 --base=HEAD 的未跟踪 diff 一并声明；未改 criteria）
- `docs/engineering/tasks/任务书-GATE-DRY-01.md`（主会话创建的任务书，随未跟踪 diff 一并声明；未改内容）

## 逐条判据结论

| 判据 | 结论 | 证据 |
|---|---|---|
| GD1 | 通过 | `gate --dry-run` 退出 0，人类输出首行 `dry-run：只预览，不执行任何步骤，不写 gate-latest.json，也不追加 runs.jsonl。`，逐行列出 `[dry-run] <id> <name> (timeout=<ms>ms)` 与 `command:`；临时项目里会写 marker 的步骤未执行（无 marker 文件），未生成报告与台账。 |
| GD2 | 通过 | `--dry-run --json` 单行输出 `{"schemaVersion":1,"dryRun":true,"configPath":...,"reportPath":...,"steps":[{"id","name","command","timeoutMs"}]}`，缺省 timeoutMs 为 120000；非法配置（缺文件/空 steps/非数组/缺 command/空命令）仍退出 2，JSON 模式为 `{schemaVersion:1,ok:false,error:{code:"config"}}` 且不落盘；`node --test tests/gate.test.ts` 中原有正常 gate 用例全部保持通过。 |
| GD3 | 通过 | `tests/gate.test.ts` 新增 3 条 dry-run 用例并更新帮助文本断言（16/16 通过）；`npm run check` 退出 0（tsc + 374/374）；`npm run docs:check` 退出 0；README/DESIGN/RUNBOOK/CHANGELOG/skill 已补 `gate --dry-run` 说明（未改 `docs/kit/**`、`plugin/**`）。 |

## 验证证据（先红后绿）

**先红（实现前，新用例按预期失败）**

```bash
$ node --test tests/gate.test.ts
# exit 1；tests 16、pass 12、fail 4
✖ GD1 --dry-run 只预览：不执行命令、不写报告/台账，exit 0
✖ GD2 --dry-run --json：dryRun=true、configPath、steps 形状正确，且仍无副作用
✖ GD2 --dry-run 非法配置仍 exit 2（不因 dry-run 变宽松）
✖ 帮助文本包含 gate 用法（含 --dry-run）
  AssertionError: actual: 2（--dry-run 尚未实现，parseArgs 按未知参数退出 2）
```

**后绿（实现后）**

```bash
$ node --test tests/gate.test.ts
# exit 0；tests 16、pass 16、fail 0

$ npm run check
# exit 0；tsc --noEmit 通过；tests 374、pass 374、fail 0

$ npm run docs:check
# exit 0；文档校验通过（启动包 v4.5，工具 0.1.0）

$ npm run test:coverage
# exit 0；CI 阈值仍满足：lines 89.23 ≥ 88、branches 70.43 ≥ 68、functions 96.37 ≥ 94
```

**手工旁证（临时目录，未触碰仓库 `gate.json`）**

```bash
$ node src/cli.ts gate --dir=/tmp/flow-gate-dry-XXXX --dry-run
# exit 0
dry-run：只预览，不执行任何步骤，不写 gate-latest.json，也不追加 runs.jsonl。
配置：/tmp/flow-gate-dry-XXXX/gate.json
报告（不会写入）：/tmp/flow-gate-dry-XXXX/docs/engineering/evidence/gate-latest.json
将执行 2 步：
  [dry-run] check 类型检查 + 全部测试 (timeout=180000ms)
    command: npm run check
  [dry-run] marker 会写 marker 的命令 (timeout=120000ms)
    command: node -e "require('node:fs').writeFileSync('marker.txt','ran')"
以上只是预览；去掉 --dry-run 才会真正执行门禁。
# 目录内只有 gate.json：无 marker.txt、无 gate-latest.json、无 runs.jsonl

$ node src/cli.ts gate --dir=/tmp/flow-gate-dry-XXXX --dry-run --json
# exit 0
{"schemaVersion":1,"dryRun":true,"configPath":"/tmp/flow-gate-dry-XXXX/gate.json","reportPath":"/tmp/flow-gate-dry-XXXX/docs/engineering/evidence/gate-latest.json","steps":[{"id":"check","name":"类型检查 + 全部测试","command":"npm run check","timeoutMs":180000},{"id":"marker","name":"会写 marker 的命令","command":"node -e \"require('node:fs').writeFileSync('marker.txt','ran')\"","timeoutMs":120000}]}

$ node src/cli.ts gate --dir=/tmp/flow-gate-bad-XXXX --dry-run
# exit 2；stderr：gate：gate 配置的 steps 不能为空。 路径：…/gate.json 修法：至少写一个步骤…
$ node src/cli.ts gate --dir=/tmp/flow-gate-bad-XXXX --dry-run --json
# exit 2；{"schemaVersion":1,"ok":false,"runId":"…","error":{"code":"config","message":"gate 配置的 steps 不能为空。",…}}

$ node src/cli.ts gate --dir=/tmp/flow-gate-ok-XXXX
# exit 0；[passed] ok 通过 (exit=0)；写 gate-latest.json 与 runs.jsonl（正常 gate 行为未变）
```

## 偏离/解释

- 解释 1：任务包只要求 dry-run 校验配置错误；`--dry-run` 不校验 `--report` 路径是否可写（不写就不需要写权限），只解析并展示目标位置。这是最小安全解释，未扩大范围。
- 解释 2：JSON 预览对象除 `schemaVersion/dryRun/configPath/steps` 外多输出 `reportPath`；criteria 是“至少含”，多字段不改变既有契约。
- 解释 3：预览不读取 git 绑定、不生成 `runId/ranAt/ok`，避免把预览输出误读成执行报告；正常执行路径的字段与行为未改动。
- 未改任务包 `criteria`、未改他人回执、未 commit/push、未新增依赖。

## 未验证

- 未在本仓库跑真实 `node src/cli.ts gate --json`（会执行 `gate.json` 的 `npm run check`）；按任务边界只对临时项目做正常 gate 的行为回归，且原有用例已覆盖报告/台账/失败即停。
- `--dry-run` 与不可写 `--report` 的组合未单独验证（当前不写报告，因此不校验写权限，属解释 1 的预期行为）。
- Windows/其他 shell 环境未验证（本机 macOS + zsh；dry-run 不执行命令，风险主要在路径展示）。

## 本次发现

1. `docs/TECH-DEBT.md` 的 TD-005「`gate` 无 `--dry-run`」在实现后已过时，但该文件不在 `allowed_paths`，本次未改；建议主会话复核后另行更新或关闭该技术债。
2. `docs/engineering/audit/报告-project-flow-2026-10-26.md` 与 `改进方案-project-flow-2026-10-26.md` 仍把 gate dry-run 记为未做（G8=2），同样不在 `allowed_paths`；本次只改任务包要求的文档，审计文档需在审计复核时同步。
3. README/DESIGN 里的测试总数（原 371）属于易漂信息；本次按实际 `npm run test` 同步为 374，后续可考虑集中维护或移除（与 DESIGN“不抄行数”的口径一致）。
4. `gate` 的配置错误与预览共用 `resolveGateTargets` + `loadConfig`，以后加配置字段时两处不会分叉；新增的 `--dry-run` 分支在 CLI 内提前返回，正常执行分支原样保留。

## 经验系统交付检查

- 检索：`node src/cli.ts lesson suggest --role=builder --path=src/commands/gate.ts --json` → `{"schemaVersion":1,"entries":[],"limit":3}`，无命中。
- 采用：无（本次改动是“只读预览”的新增能力，未命中既有经验）。
- 新增：无新增经验/知识/规则；上述“本次发现”留给主会话判断是否入台账。
