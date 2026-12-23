# C3 — Client 双 Tab 契约、折叠头与路由写态隔离逐行审查

- Reviewed `git diff S D -- dsh-pf-route-config/client.js dsh-pf-route-config/locale/ dsh-pf-route-config/README.md dsh-pf-route-config/docs/DETAIL.md` at D `cbdbebb...`.
- All line numbers below are in D (worktree `.worktrees/pf-dock-progress-tab-01`).

## Titles / copy / docs

- `client.js:18,103`: en/zh `panel.title` = `PF Routing & Progress` / `PF 模型路由与进度`; `panel.toggle` likewise. `locale/en.json` and `locale/zh.json` `meta.title` match.
- Built-in en/zh tables (`client.js:57-80`, `142-165`) include tab labels, `panel.progressSummary` (` · Progress {completed}/{planned}` / ` · 进度 {completed}/{planned}`), read-only badge, unknown/partial messages.
- README/DETAIL diff adds both explicit env vars, `PROGRESS_DIR_MISSING`/`PROGRESS_CLI_MISSING`, 503, read-only boundary, dual-tab behavior, unknown/partial and disable/withdraw notes. README's ancestor-wording matches the implementation's narrowed check (current-user-owned ancestors), not the literal design sentence — see C1 finding.
- Static metadata/doc guard `test/bundle.test.mjs:228-242` asserts both locale titles, built-in titles and env/read-only coverage of both plugin docs.

## Dual tab contract (line-checked)

- `client.js:550`: `useState('routing')` → default is Routing; tabs use `role:'tablist'` (`944`), two `role:'tab'` buttons with `data-testid` `pf-rc-tab-routing` / `pf-rc-tab-progress`, `aria-selected` bound to `activeTab`, `aria-controls`/ids and `role:'tabpanel'` containers (`947-983`, `521-529`, and routing panel at `976`).
- Mount effect `591-597` calls only `loadState()`; no progress call in mount. The on-demand effect `622-628` runs only for `activeTab === 'progress'` and only while `progressData === null && !progressBusy && !progressError`, with `progressAutoRef` latching first entry and `progressSeqRef` discarding stale responses. `loadProgress` (`599-620`) is the only `/progress` `callHost` occurrence (one template call at `605`).
- No `setInterval`/`setTimeout`, no `localStorage`/`sessionStorage` anywhere in client.js (grep count 0; guard `test/bundle.test.mjs:201-204`).
- Scope change `630-634` triggers explicit `loadProgress`; refresh button calls the same via `1289`. Requests are same-origin `callHost` with the existing marker header/credentials.
- Header summary: `885-898`. Base routing summary is computed exactly as before; suffix only when `progressData.plan?.state === 'known'` and both completed/planned counts are non-null; otherwise empty string. Failure sets `progressData=null` plus error state (`609-616`), so routing summary is never overwritten and routing tab is unaffected.

## Read-only view and honesty

- `PfProgressTabView` is separate (`204-533`); toolbar has read-only badge, scope select and refresh; error state is `role='alert'` with retry and does not replace routing tab; content is `role='tabpanel'`.
- Completion card (`279-302`): known plan shows `completed/planned` + percent if completion percent non-null; unknown plan shows `未知`/`Unknown` + reason and candidate list, never `0/0`. Partial state renders explicit `{unknownCount}` note (`289-291`).
- Pass rate (`326-349`): unknown or null percent renders `未知` + reason, never `0%`; known/partial renders `percent% (numerator/denominator)`; partial shows unknown-count badge (`339-341`).
- Status distribution (`303-325`) renders projected counts; current/next/upcoming lists render ids/status/role/wave/title, parallel badge and waitingOn/empty states (`352-443`); unadopted audit receipts block (`445-464`); recent reviews and same-date note (`466-492`); footer planPath/asOfShort/fetchedAt/read-only note/diagnostics (`494-518`).
- `.pf-rc-prog-body` uses max-height 320px + overflow-y auto; all new colors use `--dsw-*` fallbacks (`test/bundle.test.mjs:222-225` asserts CSS).

## Routing state isolation

- Removed lines in the client diff are only: old panel titles/toggle strings, the old Escape block (replaced by the same block gated on `activeTab === 'routing'`), the old summary span (replaced by `headerSummaryText`), and the old risk div (moved inside routing tabpanel). No handler/state logic was removed.
- Tab switch handlers only call `setActiveTab` (`956`, `971`); they never call `handlePreview`, `handleConfirmSave`, `handleConfirmRollback`, or clear `previewTokenRef`/`rollbackTokenRef` (refs at `546-548`; cleared on mount cleanup only and in existing controls).
- Escape (`862-880`): routing tab preserves the existing preview → rollback → collapse cancellation order; progress tab only collapses the panel. Tokens remain in JS refs, never rendered or persisted.
- Existing confirmation/rollback handlers and API calls are unchanged by the diff; static bundle guard still asserts cancel/confirm behavior (`test/bundle.test.mjs` pre-existing tests pass — see C4).

## Criterion verdict: met (offline static review + Node tests only; real DSH browser interaction unverified)
