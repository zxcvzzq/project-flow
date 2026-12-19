# PF-LAYOUT-03 C7 效果边界与故障注入证据

本文件记录 builder 对核心纯函数边界、无真实写入/发布、私有测试磁盘适配器故障注入的自检；不声称执行真实生产 C2/C7/E1 或任何正式验收。

## 零写入的前提与拒绝路径

- 新核心 src/core/fixed-layout-custody.ts 只含纯内存验证/返回，无 fs、process、网络、时钟、随机数或写入口；只有既有 fixed-layout.ts 的两个分类/路径函数导入。使用一次性 WeakMap 能力并绑定 expected 对象身份，调用者显式提供 now/authority/chain 及字节，不靠环境变量或全局配置决定行为（测试静态扫描 tests/fixed-layout-custody.test.ts:857–885）。
- 测试私有适配器只在测试文件内定义且不导出；任何真实文件写只到 B03 夹具内 mkdtemp 创建的 X（绝对根身份由 fixtureGuard 校验）；每次写入经 mkdir/mkdtemp、O_EXCL|O_NOFOLLOW 等边界并清理。核心不接收或打开任何磁盘路径。

## 内存先决条件拒绝（tests 2308–2386）

- c7-preconditions 的 B03 X 只含 live 合成 head-approved.json、head-issued.json、sentinel keep.txt；用 treeFingerprint 记录前后路径/类型/链接/字节，用 h1/h2 快照记录两个对象，并记录 io.writes/publishes=0。
- 24 个 recordMemoryReject：签发 L 的 9 个失败（缺 B0/R0、错 B0 声明、event.at=issueUntil、issueFrom-1、P 写席、K 能力、错主体、过期能力）和 wouldAllow 的 15 个失败（checkpoint null、旧头、generation=2、缺 B0/R0/B1/R1、present=false 的 B0/R0、B0/R0 reread 不符、ISSUE_UNTIL、错误 B1 location、未登记 B1/R1）。
- 每行验 stage/code、失败记录精确为 {fixtureOnly:true,result:"failure",recordedInLedger:false,stage,code}，没有能力/token 字段，authority 未变；io.writes/publishes 为 0，live 两 head 与 sentinel 字节/树指纹不变。finally 清理自建 X 并复查 B03 无该前缀残留。

## 文件故障注入（tests 2388–2517）

- c7-disk-faults 在 B03 X 构造已签发 h 的独立 B1 vault、封存 hSwap 的 live 撤销 head.json、sentinel 和 staging；记录 vault/live/sentinel 的前后树指纹，全部合成。
- 五行故障：
  1. vault manifest 短读→适配器 READ_SHORT，恢复失败，writes=0，recovery 无条目。
  2. vault 缺对象→缺项拒绝、writes=0；读取器主动请求 ../live/head.json 报 OUTSIDE_READER_ROOT；live 字节未改。
  3. 最后对象写中断→RESTORE_WRITE_INTERRUPTED；recovery 仅有部分末对象（字节数小于声明）、无 manifest.json，vault 完整，live 不变。
  4. 回读注入：所有 manifest.items 与 manifest 写出后，对末对象回读改为损坏字节→回读 SHA 不匹配而抛恢复回读/断言错误；损坏字节同时不同于声明 SHA 与源 SHA；live 不变。
  5. 发布竞态：live 在发布前已是撤销后新 head，casPublishHead 仍以旧 issued head 作期望→HEAD_SWAP_MISMATCH，在任何写入/换 head 之前拒绝，swapWrites=0，staged 候选仍隔离，live 字节/状态不变。
- 总计 faultCount=5、rejected=5、fakeSuccesses=0、livePublishes=0、headRollbacks=0；h/hSwap 与 h 原快照不变；vault/live/sentinel 指纹和条目前后相同；finally 清理 X，B03 目录条目恢复基线（无新残留）。

## 边界说明

这些是 builder 自测的故障注入与副作用边界，不是独立审计，不是正式 gate/验收，也不是对真实生产系统或真实保管/发布环境的 C7 验证。错误以返回值描述，无伪造的成功回执、无自动写入已撤销 authority 的行为。
