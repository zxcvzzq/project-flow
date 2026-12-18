# C1：本地草稿精确绑定与过时状态

```json
[
  {
    "command": [
      "node",
      "/Users/zhuzhaoqi/Documents/PF-Overnight-20261218/reassign-0704/D1/candidate/src/cli.ts",
      "gate",
      "approval",
      "new",
      "--batch=fixture",
      "--scope=document",
      "--budget-minutes=1",
      "--out=request.draft.json",
      "--json",
      "--environment=isolated-fixture"
    ],
    "exit": 0,
    "stdout": "{\"draftPath\":\"/Users/zhuzhaoqi/Documents/PF-Overnight-20261218/reassign-0704/D1/scratch/tmp/d1-evidence-hy4gxuuu/request.draft.json\",\"draft\":{\"kind\":\"project-flow-approval-draft\",\"draftVersion\":1,\"status\":\"UNSIGNED\",\"authorization\":\"NONE\",\"reviewInput\":{\"targetHead\":\"61716afd591366bbc3498334d62733ee05fdeec1\",\"batch\":\"fixture\",\"scope\":[\"document\"],\"environmentTarget\":\"isolated-fixture\",\"budgetMinutes\":1},\"reviewInputSha256\":\"c0aa76b4083845d31a65b06f04b1211cb355a7be5ce13524475b7fa24b064f94\"}}\n",
    "stderr": ""
  },
  {
    "command": [
      "node",
      "/Users/zhuzhaoqi/Documents/PF-Overnight-20261218/reassign-0704/D1/candidate/src/cli.ts",
      "gate",
      "approval",
      "status",
      "--draft=request.draft.json",
      "--batch=fixture",
      "--json"
    ],
    "exit": 0,
    "stdout": "{\"draftPath\":\"/Users/zhuzhaoqi/Documents/PF-Overnight-20261218/reassign-0704/D1/scratch/tmp/d1-evidence-hy4gxuuu/request.draft.json\",\"draft\":{\"kind\":\"project-flow-approval-draft\",\"draftVersion\":1,\"status\":\"UNSIGNED\",\"authorization\":\"NONE\",\"reviewInput\":{\"targetHead\":\"61716afd591366bbc3498334d62733ee05fdeec1\",\"batch\":\"fixture\",\"scope\":[\"document\"],\"environmentTarget\":\"isolated-fixture\",\"budgetMinutes\":1},\"reviewInputSha256\":\"c0aa76b4083845d31a65b06f04b1211cb355a7be5ce13524475b7fa24b064f94\"},\"currentHead\":\"61716afd591366bbc3498334d62733ee05fdeec1\",\"expectedBatch\":\"fixture\",\"state\":\"CURRENT\",\"reasons\":[],\"reviewTarget\":{\"targetHead\":\"61716afd591366bbc3498334d62733ee05fdeec1\",\"batch\":\"fixture\"}}\n",
    "stderr": ""
  },
  {
    "command": [
      "node",
      "/Users/zhuzhaoqi/Documents/PF-Overnight-20261218/reassign-0704/D1/candidate/src/cli.ts",
      "gate",
      "approval",
      "status",
      "--draft=request.draft.json",
      "--batch=fixture",
      "--json"
    ],
    "exit": 1,
    "stdout": "{\"draftPath\":\"/Users/zhuzhaoqi/Documents/PF-Overnight-20261218/reassign-0704/D1/scratch/tmp/d1-evidence-hy4gxuuu/request.draft.json\",\"draft\":{\"kind\":\"project-flow-approval-draft\",\"draftVersion\":1,\"status\":\"UNSIGNED\",\"authorization\":\"NONE\",\"reviewInput\":{\"targetHead\":\"61716afd591366bbc3498334d62733ee05fdeec1\",\"batch\":\"fixture\",\"scope\":[\"document\"],\"environmentTarget\":\"isolated-fixture\",\"budgetMinutes\":1},\"reviewInputSha256\":\"c0aa76b4083845d31a65b06f04b1211cb355a7be5ce13524475b7fa24b064f94\"},\"currentHead\":\"6ca3ed88deb767edacfcbaaaf8c10d8eba5f92bd\",\"expectedBatch\":\"fixture\",\"state\":\"STALE\",\"reasons\":[\"HEAD_CHANGED\"],\"reviewTarget\":{\"targetHead\":\"6ca3ed88deb767edacfcbaaaf8c10d8eba5f92bd\",\"batch\":\"fixture\"}}\n",
    "stderr": ""
  }
]
```
