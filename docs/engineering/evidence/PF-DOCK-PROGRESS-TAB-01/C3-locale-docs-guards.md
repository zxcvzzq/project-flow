# C3 evidence — bilingual copy, plugin docs and static security guards

- Task: PF-DOCK-PROGRESS-TAB-01
- Scope files: `dsh-pf-route-config/client.js` (en/zh dictionaries), `locale/en.json`, `locale/zh.json`, `README.md`, `docs/DETAIL.md`, `test/bundle.test.mjs`

## Copy & locales

- `client.js` en: `panel.title = 'PF Routing & Progress'`; zh: `panel.title = 'PF 模型路由与进度'`; `panel.toggle` wording updated accordingly.
- Added en/zh keys for tabs (`tabRouting`, `tabProgress`, `tablistLabel`), progress badge/toolbar, loading/error/retry, completion/status/pass-rate KPI labels, current/next/upcoming/waiting-on, unadopted receipts, reviews, diagnostics, metadata/read-only note, and the header suffix `progressSummary`.
- `locale/en.json` meta.title = `PF Routing & Progress`, `locale/zh.json` meta.title = `PF 模型路由与进度`; both descriptions mention routing controls + read-only progress; `meta.detail` stays `docs/DETAIL.md`.

## Documentation impact (DOC-01)

- `dsh-pf-route-config/README.md`: installation example adds explicit `PF_PROGRESS_PROJECT_DIR` / `PF_PROGRESS_CLI_ENTRY`; new section documents both env vars, safety rules, missing/unsafe codes (503), exact read-only execFile invocation, endpoint/query/auth contract; Entry & Scope lists dual tabs, on-demand loading, header-summary condition, honest unknown/partial states, and read-only boundary; Disable/Restore notes both tabs disappear with no persistent progress state.
- `dsh-pf-route-config/docs/DETAIL.md`: intro mentions the read-only progress tab; §2 adds explicit env var/safety and read-only Host call boundary; §3 describes WAI-ARIA dual tabs, on-demand loading, zero polling/storage, header suffix rule, Escape and token isolation; effective-boundary line notes read-only progress; §5 disable note covers both tabs.
- Root README, docs/DESIGN.md, AGENTS.md, skills and plan/review/ledger docs were not modified.

## Static guards (`test/bundle.test.mjs`)

- Existing `C1: JS files pass node --check ...` test keeps the same 4-file list `['index.js','client.js','src/routing.js','src/service.js']` and the identical forbidden patterns (`dsh-plugin`, `监控快速布控`, `child_process`, `src/cli.ts`, `localStorage`, `sessionStorage`, `.dsh/profiles/desktop`). No pre-existing test was weakened or removed.
- New guard test for `src/progress-service.js`: `node --check`, requires `import { execFile } from 'node:child_process'`, `shell: false`, `GIT_OPTIONAL_LOCKS: '0'`, default timeout 10_000 and maxBuffer 2*1024*1024; forbids `exec(`, `execSync`, `execFileSync`, `spawn(`, `spawnSync`, `fork(`, `shell: true`, `ctx.tools`, dynamic `import(`, `require(`, internal progress imports, `src/cli.ts`, and disk-write fs APIs (writeFile/appendFile/createWriteStream/openSync/writeSync/mkdirSync/mkdtemp/renameSync/unlinkSync/rmSync/rmdirSync/copyFileSync/chmodSync/chownSync/symlinkSync/truncateSync).
- New guard test for `client.js`: `useState('routing')`, `role: 'tablist'`, at least two `role: 'tab'`, both tab testids, aria-selected bindings, `role: 'tabpanel'`, `PfProgressTabView`, no `setInterval`/`setTimeout`, no `localStorage`/`sessionStorage`, exactly one `callHost` `/progress` template call in `loadProgress`, mount effect only calls `loadState` (no progress), header suffix guards (`plan.state === 'known'`, completedCount/plannedCount !== null), unknown/partial markers, `.pf-rc-prog-body` max-height 320px/overflow-y auto, tab/KPI CSS classes.
- New metadata/doc guard asserts locale titles, built-in panel titles, and both `PF_PROGRESS_PROJECT_DIR` / `PF_PROGRESS_CLI_ENTRY` plus progress/read-only mentions in README and DETAIL.

## Verification

- `node --test dsh-pf-route-config/test/bundle.test.mjs` → 8/8 pass, exit 0 (see `plugin-all-tests.log`).
- `node --check` all five plugin JS files → exit 0 (`syntax-check.log`).
- `npm run docs:check` → exit 0 (`docs-check.log`).
