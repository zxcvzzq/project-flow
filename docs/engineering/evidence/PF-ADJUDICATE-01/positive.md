# D2 离线正例：同一候选的逐项记录与历史

使用一次性的 Git 仓和 checkout 外的显式账本，执行 flow adjudicate record --dir=<repo> --ledger=<file> --record=<json> --json；查询用 flow adjudicate show --dir=<repo> --ledger=<file> --task=<id> --candidate=<full-oid> --json。实际日志在 raw/green.log，含从 1/3 到 3/3 的 coverage、fixed / accepted / deferred、第二条 deferred 记录、固定旧 B 版的输出，以及完整原件位置。人读输出包含 Markdown 报告原件 commit:path，不改原报告。

记录字段为 taskId、完整 candidate、findingId、正整数 sequence、UTC ISO 毫秒 at、disposition、actor(id/role/ref)、reason 和 audit。对象引用统一为 commit/path/blob/sha256。audit 对应 pf-finding-audit.v1 原件索引，含 taskId、candidate、role=auditor、reviewerId、original（Markdown 引用）和 findings[{id,criterionId}]。fixed 附后续 fixCommit，deferred 附 nextTask(taskId/source)。如提供 waiver，必须为已提交的 pf-waiver-reference.v1，且 taskId/candidate/findingId/issuerId 对应。actor.identity 不受鉴别；输出 actorIdentity=unverified-metadata 与 releaseAuthorization=not-issued。不得将这些描述元数据当成签发。
