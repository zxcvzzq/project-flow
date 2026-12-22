# PF-TOKEN-02-EVAL-01 frozen executor / relay (setup: 2026-12-23)

This directory is frozen setup material for D2 (PF-TOKEN-02-EVAL-01). It is tracked new
content under `docs/engineering/plans/PF-TOKEN-02-EVAL-01/frozen/executor/` and is listed
in D2 forbidden_paths. No secret, API key or grader/expected answer is stored here.

## Files

- `run-dsh.mjs` — neutral DSH headless executor wrapper (config.executor).
- `headless-profile.patch.yml` — frozen DSH headless profile patch template; `__PF_EVAL_PROXY_BASE__` is replaced at runtime by the harness proxy base URL.
- `upstream-relay.mjs` — loopback HTTP -> HTTPS relay (metering proxy upstreamUrl must be loopback http).
- `../models-eval.json` — dedicated frozen single-candidate model config (only `dsh-deepseek` / `deepseek-v4-flash`, no fallback).
- `../config.json` — explicit `eval-matrix prepare/run` config (see `../prepared-manifest.json` after prepare).

## Executor (invoked by eval-matrix run; setup never runs it against the real provider)

`config.executor`:

- command: `/usr/local/bin/node` (Node v24.14.1)
- args: `["/Applications/My_everything/dsh/project-flow/docs/engineering/plans/PF-TOKEN-02-EVAL-01/frozen/executor/run-dsh.mjs"]`
- env (non-secret only): `PF_EVAL_PROXY_BASE_URL={proxyBaseUrl}`, `PF_EVAL_KEY_FILE=/Users/zhuzhaoqi/.dsh/.env`, `PATH=/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin`
- timeoutMs: 1800000 (same value as models.json `dsh` executor; both arms identical)

### Pinned DSH version (lead direction 2026-12-23)

The frozen executor uses **`@deepseek-ai/dsh@0.2.2-rc.5`** — the exact package/version that
`models.json` executors.dsh → `scripts/executors/dsh-headless.sh` runs with
`npx --yes @deepseek-ai/dsh@0.2.2-rc.5 headless --permission-mode <mode> --approval-policy never -`.
It does NOT use the installed desktop app `/Applications/DSH NEXT.app` (0.3.0-rc.3).

The package tree was found in the local npx cache (`~/.npm/_npx/63d4cff42d507497/node_modules/@deepseek-ai/dsh`,
`package.json` version 0.2.2-rc.5) and copied offline to the stable private location
`/private/tmp/pf-token-02-eval-01/dsh-0.2.2-rc.5-home/node_modules/**` (1.3 GB including
dependencies). `run-dsh.mjs` asserts `package.json` name/version === `@deepseek-ai/dsh@0.2.2-rc.5`
and fails closed otherwise. This direct-bin invocation is byte-for-byte the package npx would
run for the script; it avoids npx's registry re-resolution and keeps the harness PID (execve)
on the DSH process itself. An `npx --offline ... --version` probe with the copied cache failed
ENOTCACHED (npm wants registry metadata), so the frozen wrapper launches the pinned
`lib/bin.js` with `/usr/local/bin/node` directly instead of re-invoking npx.

The harness adds fresh isolated `HOME`, `DSH_HOME`, `TMPDIR` to the executor env and
passes the arm prompt raw bytes on stdin. `run-dsh.mjs`:

1. validates `PF_EVAL_PROXY_BASE_URL` is a plain `http://127.0.0.1:<port>` origin and derives `baseURL = <proxyBaseUrl>` (the frozen profile template appends `/anthropic`; DSH appends `/v1/messages`);
2. writes the profile patch to `<DSH_HOME>/profiles/headless/cordis.patch.yml` (fresh DSH_HOME only);
3. reads the API key only at runtime from `PF_EVAL_KEY_FILE` (`DEEPSEEK_API_KEY`, else `KIE_LLM_API_KEY`) or an already-set `DEEPSEEK_API_KEY`; the key is passed only in the child environment and is never printed/logged/written;
4. `execve()`s `/usr/local/bin/node` with argv
   `[node, /private/tmp/pf-token-02-eval-01/dsh-0.2.2-rc.5-home/node_modules/@deepseek-ai/dsh/lib/bin.js, headless, --permission-mode, workspace-write, --approval-policy, never, -]`
   and env `DSH_HOME`/`DSH_AGENTS_HOME`/XDG dirs under the fresh DSH_HOME, `DSH_TELEMETRY_MODE=OFF`, dead ambient proxies, `NO_PROXY=127.0.0.1,localhost,::1`, `DEEPSEEK_API_KEY=<runtime>`, and the harness-provided PATH.

Because the wrapper only `execve`s, the harness PID stays the DSH PID, its stdin (fd 0)
is the exact harness prompt byte stream (no read/rewrite/append/envelope), and the
harness timeout SIGKILL hits DSH itself. The frozen profile patch pins provider
`deepseek-official`, model `deepseek-v4-flash`, maxTokens 4096, thinking disabled,
reasoningEffort off, retryPolicy maxRetries 0, contextWindow 131072, and disables
session-title-llm/llm-retry/otel/session-telemetry-otel/agent-instructions/plan-mode/
skills (skill, skill-filesystem, tool-skill, upstream-skills), tool-pwsh, tool-web,
subagent tools, tool-workflow, tool-goal and tool-agent-team.

Offline fake-loopback-server observation for 0.2.2-rc.5: exit 0, stdout `OK`, stderr empty;
one POST `/anthropic/v1/messages`, model `deepseek-v4-flash`, max_tokens 4096, stream true,
12 tools: `bash, edit, glob, grep, job_kill, job_list, job_output, read, read_image,
todo_write, working_directory, write`; header `x-api-key` present (no `Authorization`); a
prompt nonce appeared exactly once. No real provider was contacted.

## Upstream relay (must be started by D2 ops before `eval-matrix run`)

`config.proxy.upstreamUrl = http://127.0.0.1:58321/anthropic/v1/messages` and
`config.proxy.requestPath = /anthropic/v1/messages`; DSH baseURL is `<proxyBaseUrl>/anthropic`.
The metering proxy forwards each admitted request once, unchanged, to the relay; the relay
forwards only `POST /anthropic/v1/messages` to `https://api.deepseek.com/anthropic/v1/messages`
with TLS. Body and SSE response bytes are piped unchanged; no body/header logging, no retry,
no redirect following, no other host/path. `GET /healthz` returns a small JSON status.

Start (foreground or background; keep stdout/stderr in a private log):

```sh
cd /Applications/My_everything/dsh/project-flow
/usr/local/bin/node docs/engineering/plans/PF-TOKEN-02-EVAL-01/frozen/executor/upstream-relay.mjs --port=58321
# health check (does not contact the provider):
curl -fsS http://127.0.0.1:58321/healthz
```

Stop with SIGTERM/SIGINT. During setup the real relay only passed GET /healthz on 127.0.0.1:58321.
A test-only copy (upstream constants/protocol switched to a loopback fake HTTP server) verified
the forwarding logic: 404 on other paths, SSE streamed back, byte-identical body (sha match),
x-api-key/anthropic-version/content-type forwarded, host rewritten. The relay was never pointed
at the real provider in setup and no real model request was made. Real D2 calls additionally
require the lock SHA-256, the activation record
(`docs/engineering/evidence/PF-TOKEN-02-EVAL-01/activation.json`, ops-owned) and the lead's
approvalRef `LEAD-P3-BUDGET-2026-12-23`.

## Not done by setup

When the harness `run` command executes it initializes the new ledger (`config.proxy.ledgerPath`);
setup did not create the ledger, did not write activation.json, did not run `eval-matrix run`,
and did not commit. Each clone has its own gitignored real directory `node_modules` copied from
the private `/private/tmp/pf-token-02-eval-01/node_modules` (not from/into the source repo);
`git status --porcelain=v1 --untracked-files=all` stays empty because the baseline `.gitignore`
pattern `node_modules/` matches a directory. A symlink was tried first but git shows a symlink as
`?? node_modules` (the trailing-slash pattern does not match it), which made the clone dirty, so
real directory copies are used instead.
