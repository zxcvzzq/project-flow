# D4 · C1 离线正证

程序只在新建临时目录内构造生成的 Git 源仓、本地内容寻址拷贝及另一新建空恢复根；不接受真实源仓、外部文件或目标路径参数。逐项核对 bundle 头引用、commit 和 tree OID、回执 blob 和字节、未跟踪证据字节、D3 清单和总清单 SHA-256。独立临时根保留相同 Git 对象和回执，未跟踪证据仍未被 Git 跟踪。

真实合成运行的 [对象、摘要与预演结果](raw/observe.json) 只给出一个精确对象和 HUMAN_REVIEW_ONLY，authorization 为 NONE，deletions 为 0，没有执行出口。测试比较源和恢复根的 index/refs/HEAD、状态和摘要，并证明额外哨兵不变。仅为可验证草案轨迹，未执行清理。
