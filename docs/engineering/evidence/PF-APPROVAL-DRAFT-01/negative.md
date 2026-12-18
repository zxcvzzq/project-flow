# C2：拒绝覆盖、缺环境和跨批复用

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
    "exit": 2,
    "stdout": "{\"schemaVersion\":1,\"ok\":false,\"runId\":\"56475fe7\",\"error\":{\"code\":\"config\",\"message\":\"Draft output already exists; nothing was overwritten.\",\"hint\":\"Choose a new .draft.json file in an existing writable directory.\",\"path\":\"/Users/zhuzhaoqi/Documents/PF-Overnight-20261218/reassign-0704/D1/scratch/tmp/d1-evidence-hy4gxuuu/request.draft.json\"}}\n",
    "stderr": ""
  },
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
      "--out=missing.draft.json",
      "--json"
    ],
    "exit": 2,
    "stdout": "{\"schemaVersion\":1,\"ok\":false,\"runId\":\"c27a9d1f\",\"error\":{\"code\":\"usage\",\"message\":\"--out, --environment, --scope, and integer --budget-minutes are required.\",\"hint\":\"Retry with corrected arguments; run flow help for full usage.\"}}\n",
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
      "--batch=another",
      "--json"
    ],
    "exit": 1,
    "stdout": "{\"draftPath\":\"/Users/zhuzhaoqi/Documents/PF-Overnight-20261218/reassign-0704/D1/scratch/tmp/d1-evidence-hy4gxuuu/request.draft.json\",\"draft\":{\"kind\":\"project-flow-approval-draft\",\"draftVersion\":1,\"status\":\"UNSIGNED\",\"authorization\":\"NONE\",\"reviewInput\":{\"targetHead\":\"61716afd591366bbc3498334d62733ee05fdeec1\",\"batch\":\"fixture\",\"scope\":[\"document\"],\"environmentTarget\":\"isolated-fixture\",\"budgetMinutes\":1},\"reviewInputSha256\":\"c0aa76b4083845d31a65b06f04b1211cb355a7be5ce13524475b7fa24b064f94\"},\"currentHead\":\"61716afd591366bbc3498334d62733ee05fdeec1\",\"expectedBatch\":\"another\",\"state\":\"STALE\",\"reasons\":[\"BATCH_CHANGED\"],\"reviewTarget\":{\"targetHead\":\"61716afd591366bbc3498334d62733ee05fdeec1\",\"batch\":\"another\"}}\n",
    "stderr": ""
  },
  {
    "preservedBytesSha256": "44cdbd682a91833ae9ddeab90bc96ae3e819970411107690f638670509ae77e4",
    "missingOutputCreated": false
  }
]
```
