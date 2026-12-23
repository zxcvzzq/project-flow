# C5 提交前快照与提交后最终树外置证明（可分离口径）

- 唯一交付提交：D3（唯一父=S3b=`ecd7fc991489bb5c038239d8ee83f00eb83bc52d`），提交后不再修改任何受跟踪文件。
- 固定的 post-commit 外置输出目录（仓库外、main 忽略路径）：`/Applications/My_everything/dsh/project-flow/.scratch/next-phase-20261222/rework-02-postcommit/`；将包含 `manifest.json`、`full-check.stdout.log`、`full-check.stderr.log`、`full-check.exit`、`pre-procs.log`、`process-samples.log`、`fixed-layout.stdout.log`、`fixed-layout.exit`、`fixed-layout-custody.stdout.log`、`fixed-layout-custody.exit`、`d3-tree-meta.txt`。
- **本文件属于 D3 内的提交前快照记录**：只记载 D3 固化之前工作树上的真实命令；提交后最终树的独占全量实跑结果不在本文件预称，而写入上述外置目录并由 lead/独立复审读取核对。
- 提交前机械自检：`receipt-helper-check-final` exit0（ok:true, findings:[], 90ms）；`check-return-precommit`（--base=ecd7fc... S3b）exit0（ok:true, errors:0, warnings:1，唯一 CR-12 为自列回执 warning）。

## 提交前快照（不当作最终提交树绿证）

- `precommit-full-check-final`（`npm run check`，cwd=worktree，HEAD 仍=S3b `ecd7fc99...`，工作树含全部修改/证据但尚未提交 D3；**仅提交前快照，不得当最终提交树绿证**）：**exit 0**，tests 2503 / pass 2503 / fail 0 / cancelled 0 / skipped 0 / todo 0，duration 350027ms；`logs/precommit-full-check-final.stdout.log` 308663 B sha256 `5e53b2bab4fad01810a4ba65006a74d76e7568377f201162fe989ca045907809`，stderr 空。前置进程快照 `precommit-full-check-final-pre-procs` exit0（102696 B，sha256 `27ac868eb1f21444e8b578d1a3b3445faa60848747b66f28cb87914aaeb0246a`）；运行中采样 `logs/precommit-full-check-final.process-sampling.log` 1460 行，仅本任务 npm/node 测试子进程，无其它 PF check。旧合同下 `precommit-full-check-exclusive` exit1（2503/2501/2，custody 摘要）日志原样保留于本目录。
- 依据：D2 的教训是本文件不能把提交前快照当最终树绿证；因此 D3 提交后必须按 C5 在外置目录重新独占运行并以其 manifest 为准。
- 两个 process-sampling 日志（precommit-full-check-exclusive 与 precommit-full-check-final）仅把行尾空白与末尾空行规范化以满足 `git diff --check`（行数与采样内容不变，不删改非空白文本）；其行数分别 1373/1460（规范化后已核对）。

## 提交后最终树（外置证明，提交时尚未运行）

- D3 提交完成且 `git status --porcelain=v1` 为空后，在 D3 worktree 按 OP-008 先采样无其它 PF check 进程，再独占运行 `npm run check`、`node --test tests/fixed-layout.test.ts`、`node --test tests/fixed-layout-custody.test.ts` 与 `git archive --format=tar HEAD` 字节/摘要测量；结果与 sha256 写入外置 `manifest.json` 并在最终消息回报 lead。本文件在 D3 提交时不预称该运行已通过。