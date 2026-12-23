# PF-CLI-AUTO-MANIFEST-01 / C5 证据 · 窄写集、机械自检、十节回执与本地交付提交

基线 S = 41516468a44798ece62f02f488a00a416d39df2d（本 worktree 的 HEAD）。

## 写集与红线核对

实际变更（git -c core.quotePath=false diff --name-status --no-renames S；9 个新增普通文件）：

    A  docs/engineering/evidence/PF-CLI-AUTO-MANIFEST-01/C1-contract-and-cli.md
    A  docs/engineering/evidence/PF-CLI-AUTO-MANIFEST-01/C2-create-determinism-and-excludes.md
    A  docs/engineering/evidence/PF-CLI-AUTO-MANIFEST-01/C3-verify-and-readonly.md
    A  docs/engineering/evidence/PF-CLI-AUTO-MANIFEST-01/C4-tests-and-full-check.md
    A  docs/engineering/evidence/PF-CLI-AUTO-MANIFEST-01/C5-scope-and-delivery.md
    A  docs/engineering/tasks/交付-PF-CLI-AUTO-MANIFEST-01.md
    A  src/commands/evidence-manifest.ts
    A  src/core/evidence-manifest.ts
    A  tests/evidence-manifest.test.ts

- 9 个文件全部在 allowed_paths 内：src/core/evidence-manifest.ts、src/commands/evidence-manifest.ts、tests/evidence-manifest.test.ts、docs/engineering/evidence/PF-CLI-AUTO-MANIFEST-01/**、docs/engineering/tasks/交付-PF-CLI-AUTO-MANIFEST-01.md。
- 无修改/删除/重命名既有文件：src/cli.ts、src/commands/evidence.ts、src/core/evidence.ts、其他 Wave 1 包文件、旧测试、task.json、任务书、计划、CLI-CONTRACT、旧证据、docs/kit、scripts、package.json/package-lock.json、tsconfig、.flow.json、gate.json 均不在 name-status 中、未被改动。
- 无新依赖；git ls-files --stage 对这 9 个路径均为 100644 普通 blob（无符号链接/可执行位/二进制文件）。
- git diff --cached --check S 与 git diff --check S 均 exit 0（无输出）。

## 机械自检（cwd=worktree 根，真实输出）

    $ node src/cli.ts task validate --task=docs/engineering/tasks/PF-CLI-AUTO-MANIFEST-01.task.json --json
    exit=0
    {"schemaVersion":1,"ok":true,"taskPath":"docs/engineering/tasks/PF-CLI-AUTO-MANIFEST-01.task.json","id":"PF-CLI-AUTO-MANIFEST-01","role":"builder","head":"0f67955c48917bf89e4b323fcb3cb0d5cb1a165a","base":"41516468a44798ece62f02f488a00a416d39df2d","errors":[],"warnings":[]}

    $ node src/tools/receipt-helper.ts check --task=docs/engineering/tasks/PF-CLI-AUTO-MANIFEST-01.task.json --receipt=docs/engineering/tasks/交付-PF-CLI-AUTO-MANIFEST-01.md --json
    exit=0
    {"schemaVersion":1,"tool":"receipt-helper","command":"check","kind":"preflight","ok":true,"findings":[],"taskId":"PF-CLI-AUTO-MANIFEST-01","stdoutCompared":false,...}

    $ node src/cli.ts check-return --task=docs/engineering/tasks/PF-CLI-AUTO-MANIFEST-01.task.json --receipt=docs/engineering/tasks/交付-PF-CLI-AUTO-MANIFEST-01.md --repo=. --base=41516468a44798ece62f02f488a00a416d39df2d --json
    exit=0
    {"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}

    $ git diff --cached --check 41516468a44798ece62f02f488a00a416d39df2d
    exit=0（无输出）

（回执与 C5 文件写入前先经历真实红灯：初始草稿 receipt-helper exit 1（本次发现需六字段或单行 无新增；## 需要决定 的 无。 不合 /^无(?:新增)?$/；## 派单预算 不在 output_schema.sections → SECTION_UNEXPECTED），check-return 也曾因缺 C5 文件与 CR-13 报 exit 1；按规则修正回执格式并补齐 C5 后两者转 exit 0，未删除任何声明。）

## 十节回执

docs/engineering/tasks/交付-PF-CLI-AUTO-MANIFEST-01.md：

- front matter 六字段齐全：title、doc_type: delivery_receipt、status: READY_FOR_REVIEW、owner: builder-cli-auto-manifest-01、last_verified: 2026-12-24、verified_against: 41516468a44798ece62f02f488a00a416d39df2d。
- 十节按 output_schema.sections 顺序：一句话结果 / 变更文件 / 逐条判据结论（Criterion | Verdict | Evidence 表，C1–C5 全覆盖）/ 验证证据 / 未验证 / 自决记录 / 需要人工复核 / 需要决定（无）/ 经验系统交付检查 / 本次发现（无新增）。
- 变更文件逐行反引号仓库相对路径，全部在 allowed_paths；回执自身不在声明列表（CR-12 排除）。
- 未验证为实质内容（非「无」），status=READY_FOR_REVIEW 非 DONE-like；仅 READY_FOR_REVIEW，未自称 ACCEPTED。

## 本地交付提交

- 唯一本地交付提交 D 的单父为 S=41516468a44798ece62f02f488a00a416d39df2d（git log -1 --format='%H %P' 验证），包含上述 9 个文件；提交信息记录 PF-CLI-AUTO-MANIFEST-01 交付。未 push、未运行 gate、未碰 main；D 的 SHA 在交给 lead 的回报中给出（提交内不能自引用自身 SHA）。
