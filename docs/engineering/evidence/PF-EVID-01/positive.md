# PF-EVID-01 正例：同一路径、两个对象的独立输出绑定

入口为真实本地 node src/cli.ts check-return --json（由隔离的 tests/check-provenance.test.ts 创建一次性仓库）。在两轮中分别提交 D1/D2 和同一路径的回执，执行只读 Git 原件读取，将命令、退出码、原始输出与行号记录到隔离 FLOW_HOME 中。本轮重新 checkout 两个已封回执提交并验证：check ID 相同、路径相同、候选 SHA、回执载体与 blob、证据 blob、原始输出摘要各自匹配；查询前后 Git 状态不变。具体版本、Blob、摘要、退出码与行号见 raw/a3-green.log。各真实夹具命令均由新测试显式发起；check-return 从不执行归档字符串。

使用新版本绑定时：冻结 check_contract.reviewReplay 设置为 required；review.sourceRef 指向受控外部执行记录，后者声明 schemaVersion/state、taskId/planVersion、actorRef/reviewRef/checkId/criterionId/caseId、base/objectVersion、receiptCommit/receiptPath/receiptBlob、evidencePath/evidenceBlob、command/exitCode、outputRef/outputSha256/outputLine。具有 dispatch seal 的合同还要匹配 sealSha256。outputRef 另指受控原始输出；对应物理行等于 review.observed。checkCoverage.binding.receipt 提供候选回执载体、路径、blob 与 SHA-256；该行事实与 outcome 和 independence 不互换。
