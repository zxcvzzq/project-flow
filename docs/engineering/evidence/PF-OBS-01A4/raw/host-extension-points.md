# Why no third-party standalone detail extension point exists in the frozen host (M4)

Sources: read-only extraction from `/Applications/DSH NEXT.app/Contents/Resources/app.asar`
(version 2.0.24-next per Info.plist; see raw/host-inventory.txt). No app launch, no port access,
no config change, no network.

## dsh-action-cards README — card kinds are registered by DSH experiment plugins:

```
### Register a card kind

A kind package injects `actionCards` and calls `ctx.actionCards.register(kind)` from its own plugin; unloading that plugin removes the kind, and actions on its cards are then refused as unavailable, except that Not now still dismisses an unstarted card. The kind names its action, the skill that proposes it, the closing invitation guidance that an accepted call's result gives the model, a zod schema for the card's `details`, the user actions it accepts and the shared checks each needs (`global` Remote access, `writes` refused in a read-only Session), the recorded phases that still offer dismissal, optional status guidance, the decision data fields the status notice reports, an optional `reconcile` that updates the card's recorded decision from state outside the Session before every action, and the handler for every action except `dismiss`. The handler records each new decision with `ctx.actionCards.record()`, which refuses an action no kind registered and the derived `replaced` phase, and returns `accepted`, `settled` with the decision in effect, `refused` or `unconfirmed`.

```

## dsh-plugin-detail package identity (what it actually is):

```json
{
 "name": "@deepseek-ai/dsh-plugin-detail",
 "description": "Plugin detail documents: meta.detail or README selection, image paths, and local and npm CDN file sources",
 "version": "0.2.2-rc.5",
 "publishConfig": {
  "access": "public"
 },
 "repository": {
  "type": "git",
  "url": "git+https://github.com/deepseek-ai/deepseek-harness.git",
  "directory": "packages/util/plugin-detail"
 },
 "type": "module",
 "main": "lib/index.js",
 "types": "lib/types/index.d.ts",
 "exports": {
  ".": {
   "types": "./lib/types/index.d.ts",
   "default": "./lib/index.js"
  },
  "./types": {
   "types": "./lib/types/types.d.ts",
   "default": "./lib/types/types.js"
  },
  "./src/*": "./src/*",
  "./package.json": "./package.json"
 },
 "files": [
  "lib/index.js",
  "lib/types/**/*.js",
  "lib/types/**/*.d.ts",
  "lib/types/**/*.d.ts.map",
  "lib/**/*.js.map",
  "src"
 ],
 "license": "MIT",
 "peerDependencies": {
  "@deepseek-ai/cordis": "~4.1.0"
 },
 "devDependencies": {
  "@deepseek-ai/cordis": "~4.1.0"
 }
}
```

- `dsh-plugin-detail` renders the Plugin-Manager detail document of an installed *bundle*
  (`meta.detail` → DETAIL.md, single feature image); it is NOT a data-driven per-session page
  and cannot carry the retention keys (project/batch/snapshotId).
- A true GenUI card body / standalone route needs a client bundle installed via plugin_manager
  (`dsh.client` + slots) — a host-side registry change: outside the lead freeze ("不改宿主核心或
  活动用户配置"; GenUI 扩展点限现有 dsh-ui 渲染与 PF MCP 只读接口) and outside allowed_paths.
- Historical note: the old `dsh-plugin/` page plugin broke `ui-conversation` web boot (deleted
  2026-10-26, DESIGN §18.2); restoring it is an explicit non-goal.

Conclusion: PF-side contract (M1–M3 machine-verified) is delivered; host click-through/pixel
acceptance (M4) requires a separately authorized host window AND either (a) a host-side bundle
install approval or (b) acceptance of the chat-rendered card + tool-row detail surface as the
GenUI entry. Recorded BLOCKED per M4 wording.
