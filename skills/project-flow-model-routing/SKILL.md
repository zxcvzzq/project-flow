---
name: project-flow-model-routing
description: Preview Project Flow model selection, interpret adaptive routing weights, and record a reviewed delivery outcome. Use for PF model profiles, model scores, or model-feedback.
---

# Project Flow model routing

Use the Project Flow CLI as the source of truth for candidate selection and review records. On this machine the checkout is `/Applications/My_everything/dsh/project-flow`. Use `node "$PF_ROOT/src/cli.ts"` from any project, with `PF_ROOT` set to that checkout. The executable requires Node 24 or later.

## Preview a dispatch

- Identify the actual task package and project directory. A task's role selects its configured profile. `--profile` selects an explicit purpose when the user requests one.
- Read candidate order and evidence without starting an executor. Pass the actual project directory so the preview uses the same history as dispatch.

```sh
PF_ROOT=/Applications/My_everything/dsh/project-flow
node "$PF_ROOT/src/cli.ts" run --task="$TASK_FILE" --dir="$PROJECT_DIR" \
  --models="$PF_ROOT/models.json" --dry-run --json
```

Read `selection.primary` for the first choice and `selection.candidates` for the complete order. The `attempts` array lists the commands up to the attempt limit. Each candidate reports the exact `agent`, `modelName` and `reasoning`. A null reasoning value denotes the executor or provider default. Different Agents or reasoning settings have separate history even when they call the same model.

Adaptive scores combine configured preference with recent execution and review points. Use the returned sample and run IDs to explain an actual score. Weighted candidates also report `chance` as a fraction of first attempts over different tasks. The same task, role, profile and history produce the same choice. Quota failures can trigger fallback to the remaining candidates in score order.

The example `builder` uses weighted routing across Sol high, Grok Build Fast, Copilot Sol and MiMo Flash. `ops` uses score ranking. Independent `auditor` and `reviewer` tasks use fixed read-only profiles. For an authorized dispatch, follow the project's role and approval rules and use the same task, project and config as the preview.

## Record a reviewed outcome

Use `runs --dir="$PROJECT_DIR" --task="$TASK_ID" --json` to find the run ID of a successful attempt. Record an outcome only when the authorized reviewer has actually reviewed the delivery and supplied the decision and reason. A zero exit only establishes execution success. A builder or executor must never rate its own run.

```sh
node "$PF_ROOT/src/cli.ts" model-feedback --dir="$PROJECT_DIR" \
  --run="$RUN_ID" --outcome="$OUTCOME" --reason="$REVIEW_REASON" --json
```

Use `accepted` for a reviewed acceptance and `changes-requested` for a reviewed return. PF accepts a single review per run and uses it for later eligible tasks. To verify the resulting ranking, preview a different task in the same project, role and profile.
