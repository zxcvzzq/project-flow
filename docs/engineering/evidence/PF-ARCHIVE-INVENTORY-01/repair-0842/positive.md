# D3 0842 活跃可归属、已停用与空会话正对照

原有 normal read-only inventory CLI 不变。已知 checkout、已知分支分别仅保护其匹配资源；其它完备回执候选保持 pending-archive。无活跃会话或已知 inactive 的历史路径不存在时，也不阻断完备历史对照。十组观测详见 raw/green.log，比较 refs、index、worktree 注册、HEAD、状态、抽样文件及输入 bytes，没有删除动作或真实仓操作。
