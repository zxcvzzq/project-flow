# PF-TOKEN-02-EVAL-01-R2 frozen executor / relay (setup: 2026-12-23)

This directory is frozen R2 setup material for PF-TOKEN-02-EVAL-01-R2. It is tracked new
content under `docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/frozen/executor/` and is listed
in R2 forbidden_paths. No secret, API key or grader/expected answer is stored here.

## Files

- `run-dsh.mjs` — R2 copy of the neutral DSH headless executor wrapper (config.executor). Only the header and `DSH_PACKAGE_DIR` differ from the accepted R1 wrapper.
- `headless-profile.patch.yml` — frozen DSH headless profile patch template; `__PF_EVAL_PROXY_BASE__` is replaced at runtime by the harness proxy base URL.
- `upstream-relay.mjs` — loopback HTTP -> HTTPS relay (metering proxy upstreamUrl must be loopback http); byte-identical to the accepted R1 relay script.
- `../models-eval.json` — dedicated frozen single-candidate model config (only `dsh-deepseek` / `deepseek-v4-flash`, no fallback); R2 path/label redirection copy.
- `../config.json` — explicit `eval-matrix prepare/run` config (see `../prepared-manifest.json` after prepare).

## Executor (invoked by eval-matrix run; setup never runs it against the real provider)

`config.executor`:

- command: `/usr/local/bin/node` (Node v24.14.1)
- args: `["/Applications/My_everything/dsh/project-flow/.worktrees/pf-token-02-eval-01-r2-setup/docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/frozen/executor/run-dsh.mjs"]`
- env (non-secret only): `PF_EVAL_PROXY_BASE_URL={proxyBaseUrl}`, `PF_EVAL_KEY_FILE=/Users/zhuzhaoqi/.dsh/.env`, `PATH=/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin`
- timeoutMs: 1800000 (same value as models.json `dsh` executor; both arms identical)

### Pinned DSH version (lead direction 2026-12-23)

The frozen executor uses **`@deepseek-ai/dsh@0.2.2-rc.5`** — the exact package/version that
`models.json` executors.dsh → `scripts/executors/dsh-headless.sh` runs with
`npx --yes @deepseek-ai/dsh@0.2.2-rc.5 headless --permission-mode <mode> --approval-policy never -`.
It does NOT use the installed desktop app `/Applications/DSH NEXT.app` (0.3.0-rc.3).

For R2, the verified local pinned package tree was copied offline to the independent private location
`/private/tmp/pf-token-02-eval-01-r2/dsh-0.2.2-rc.5-home/node_modules/**` (1.3 GB including
dependencies). R2 runtime reads and links nothing under the R1 root. `run-dsh.mjs` asserts
`package.json` name/version === `@deepseek-ai/dsh@0.2.2-rc.5` and fails closed otherwise.
This direct-bin invocation is byte-for-byte the package npx would run for the script; it avoids
npx's registry re-resolution and keeps the harness PID (execve) on the DSH process itself.

The harness adds fresh isolated `HOME`, `DSH_HOME`, `TMPDIR` to the executor env and
passes the arm prompt raw bytes on stdin. `run-dsh.mjs`:

1. validates `PF_EVAL_PROXY_BASE_URL` is a plain `http://127.0.0.1:<port>` origin and derives `baseURL = <proxyBaseUrl>` (the frozen profile template appends `/anthropic`; DSH appends `/v1/messages`);
2. writes the profile patch to `<DSH_HOME>/profiles/headless/cordis.patch.yml` (fresh DSH_HOME only);
3. reads the API key only at runtime from `PF_EVAL_KEY_FILE` (`DEEPSEEK_API_KEY`, else `KIE_LLM_API_KEY`) or an already-set `DEEPSEEK_API_KEY`; the key is passed only in the child environment and is never printed/logged/written;
4. `execve()`s `/usr/local/bin/node` with argv
   `[node, /private/tmp/pf-token-02-eval-01-r2/dsh-0.2.2-rc.5-home/node_modules/@deepseek-ai/dsh/lib/bin.js, headless, --permission-mode, workspace-write, --approval-policy, never, -]`
   and env `DSH_HOME`/`DSH_AGENTS_HOME`/XDG dirs under the fresh DSH_HOME, `DSH_TELEMETRY_MODE=OFF`, dead ambient proxies, `NO_PROXY=127.0.0.1,localhost,::1`, `DEEPSEEK_API_KEY=<runtime>`, and the harness-provided PATH.

Because the wrapper only `execve`s, the harness PID stays the DSH PID, its stdin (fd 0)
is the exact harness prompt byte stream (no read/rewrite/append/envelope), and the
harness timeout SIGKILL hits DSH itself. The frozen profile patch pins provider
`deepseek-official`, model `deepseek-v4-flash`, maxTokens 4096, thinking disabled,
reasoningEffort off, retryPolicy maxRetries 0, contextWindow 131072, and disables
session-title-llm/llm-retry/otel/session-telemetry-otel/agent-instructions/plan-mode/
skills (skill, skill-filesystem, tool-skill, upstream-skills), tool-pwsh, tool-web,
subagent tools, tool-workflow, tool-goal and tool-agent-team.

The 0.2.2-rc.5 loopback observation in `PF-TOKEN-02-EVAL-01` (exit 0, stdout `OK`, stderr empty;
one POST `/anthropic/v1/messages`, model `deepseek-v4-flash`, max_tokens 4096, stream true,
12 tools, header `x-api-key`, prompt nonce once) belongs to the accepted R1 setup. The R2
setup copied the wrapper and changed only header/DSH path; it did not invoke the executor.

## Upstream relay (started for R2 setup; re-check before `eval-matrix run`)

`config.proxy.upstreamUrl = http://127.0.0.1:58322/anthropic/v1/messages` and
`config.proxy.requestPath = /anthropic/v1/messages`; DSH baseURL is `<proxyBaseUrl>/anthropic`.
The metering proxy forwards each admitted request once, unchanged, to the relay; the relay
forwards only `POST /anthropic/v1/messages` to `https://api.deepseek.com/anthropic/v1/messages`
with TLS. Body and SSE response bytes are piped unchanged; no body/header logging, no retry,
no redirect following, no other host/path. `GET /healthz` returns a small JSON status and
does not contact the provider.

Start (foreground or background; keep stdout/stderr in a private log):

```sh
/usr/local/bin/node /Applications/My_everything/dsh/project-flow/.worktrees/pf-token-02-eval-01-r2-setup/docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/frozen/executor/upstream-relay.mjs --port=58322
# health check (does not contact the provider):
curl -fsS http://127.0.0.1:58322/healthz
```

R2 setup started this R2-only relay from the R2 frozen path on 127.0.0.1:58322 and verified
`GET /healthz` returned HTTP 200 with JSON `ok=true`. PID, startup argv and the private
startup log are recorded in `PF-TOKEN-02-EVAL-01-R2.lock.json` (`relay`). Stop with
SIGTERM/SIGINT. No real provider request was sent in setup.

Real R2 calls additionally require the R2 lock SHA-256, the ops-owned activation record
(`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/activation.json`), the lead's explicit
execution start, and approvalRef `LEAD-P3-BUDGET-R2-2026-12-23`.

## Not done by setup

R2 setup did not create `config.proxy.ledgerPath` (it must not exist before the first call;
`eval-matrix run` initializes it with the R2 approvalRef), did not write `activation.json`,
did not run `eval-matrix run`, and did not call the executor or a real provider. Setup does
commit the frozen config/prepared-manifest/prompts/runtimes/contracts/views/executor and lock.
Each clone is a shallow, detached, clean checkout at `EVAL_SOURCE_BASE`, with its own real
gitignored `node_modules` directory copied from the R2-private
`/private/tmp/pf-token-02-eval-01-r2/node_modules` (not from a symlink or the R1 root);
`git status --porcelain=v1 --untracked-files=all` stays empty because the baseline `.gitignore`
pattern `node_modules/` matches a directory.
