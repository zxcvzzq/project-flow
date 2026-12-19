# PF-LAYOUT-03 C2 绑定与字节证据

本文件只记录 builder 对合成夹具与纯核心的实测。C2 的每项期望均由测试独立计算或从外部锚点固定，不由被测核心反向推导。

## 规范编码、哈希与对象锚点

- 规范 JSON：键按 UTF-16 顺序递归排序，字符串与整数严格编码；encodeCanonical/decodeStrictJson/decodeCanonicalJson 位于 src/core/fixed-layout-custody.ts:133–265。
- 独立向量：SHA-256("abc")=ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad；空 Git blob=e69de29bb2d1d6434b8b29ae775ad8c2e48c5391；encodeCanonical({z:1,a:[true,null,"中"],m:{b:2,a:1}}) 为 {"a":[true,null,"中"],"m":{"a":1,"b":2},"z":1}。
- 测试用真实 git hash-object --stdin 独立核对合成 package/book 的 blob OID；用私有 ownDigest 逐字段复算 objectDigest、链节点 digest、manifest digest 与 restore proof digest。领域分隔分别为 object、chain-node、backup-manifest、restore-proof（core digestOf 等定义见 src/core/fixed-layout-custody.ts:268–285、590–604）。
- 独立期望是 CustodyExpectations；当前 authority/checkpoint 单独传入；C3 还可注入可疑 chain/证据。核心只返回新记录或拒绝，不把调用者传入的期望、authority 或证据改写为事实。

## 原始字节与字段绑定

- authorDeclare 逐件比较原始 packageBytes、bookBytes、authorSourceBytes 的实测长度与 SHA-256；改动末字节、篡改内部 digest、截断都报 integrity/PACKAGE_BYTES_MISMATCH、BOOK_BYTES_MISMATCH 或 AUTHOR_SOURCE_MISMATCH（tests/fixed-layout-custody.test.ts:920–944）。
- approveDecision 先核对原始 decisionBytes 的长度/SHA，再严格规范解码并核对 kind、approvalId、conclusion、objectDigest、authorDigest 与有效窗；改字节报 integrity/DECISION_BYTES_MISMATCH，且不追加节点（同测试段及 core 1168–1225）。
- 17 个 claim 字段（workspaceId、workspaceRoot、commonDir、cloneKey、projectKey、planVersion、generation、purpose、scope、authoring.outputRef/sourceEventRef、base.commit、target.commit/taskPath/bookPath/taskBlobOid/bookBlobOid）逐项改名或改值；固定独立期望时全部 binding/OBJECT_BINDING_MISMATCH 并保持状态不变（tests/fixed-layout-custody.test.ts:946–976）。
- 重算内部 objectDigest 也不绕过独立锚点：mutate expected.object 后按测试私有算法重算 objectDigest，共有 workspaceId→stale/OBJECT_KEY_MISMATCH、planVersion→binding/OUTPUT_REF_MISMATCH、generation→stale/STALE_GENERATION、base.commit→binding/TARGET_PARENT_MISMATCH、target.commit→binding/TARGET_IDENTITY_MISMATCH、target.taskPath→binding/TASK_PATH_MISMATCH、target.taskBlobOid→binding/TARGET_TASK_MISMATCH、authoring.bookSha256→binding/TARGET_BOOK_MISMATCH、authoring.outputRef→binding/OUTPUT_REF_MISMATCH 的固定表（tests/fixed-layout-custody.test.ts:978–1003）。
- 独立 decision 文本摘要被篡改后重新绑定内部摘要，仍以原始 decision 字节锚点在 approveDecision 被 integrity/DECISION_BYTES_MISMATCH 拒绝（tests/fixed-layout-custody.test.ts:1004–1013）。
- 审批 claim 与独立 decision 文档逐项互校：approvalId、decisionSourceRef、purpose、scope、authorDigest、objectDigest、validFrom、validUntil、decisionLen 的变更均 binding/APPROVAL_BINDING_MISMATCH；把期望与文档同时改为 reject 后，合理匹配仍因未同意而 policy/DECISION_REJECTED（tests/fixed-layout-custody.test.ts:1015–1050）。

## 失败语义

C2 每个反例同时检查被拒绝的 stage/code（测试用 expectReject 精确比较）与 authority/chain 快照未变；没有用捕获异常代替成功、没有接受未绑定材料。核心本身无可信时钟、随机源或 I/O，输入对象/字节均进行边界及副本处理。

## 结论与限制

C2 的规范向量、独立摘要、原始字节与字段互校由定向 C2 五例覆盖；只证明合成固定布局 custody 记录协议，不声称真实签名、真实保管或抗回滚。
