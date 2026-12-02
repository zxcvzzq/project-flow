/**
 * Pure logic for the default push guard (pre-push): built-in POSIX sh hook,
 * token format and status classification.
 *
 * No disk reads, no git, no printing: path resolution and IO live in
 * `src/commands/guard.ts` / `src/commands/push.ts`.
 *
 * Positioning: a **default safety guard, not a hard guarantee**. The hook is
 * only a cheap local check; `--no-verify`, an uninstalled hook,
 * `core.hooksPath`, other worktrees and an unprotected remote all bypass it.
 */

/** Token filename (lives in the git-dir, never in the worktree and never committed). */
export const PUSH_TOKEN_FILE = 'flow-push-token';

/** Default token lifetime: enough to cover a single `git push`. */
export const PUSH_TOKEN_TTL_SECONDS = 300;

/** Relative name of the hook in the git hooks directory. */
export const PRE_PUSH_HOOK_NAME = 'pre-push';

/** Backup name for an old hook (written beside it before `--force` overwrites). */
export const PRE_PUSH_BACKUP_NAME = 'pre-push.bak';

/**
 * Built-in pre-push hook, POSIX sh, no Node dependency.
 *
 * Contract (accepts only the one-shot token written by `flow push`):
 * - token: `<git-dir>/flow-push-token`, one line `<HEAD> <epoch>`;
 * - current HEAD exactly equals the token HEAD and `epoch` is not expired -> allow;
 * - missing, unreadable, malformed, HEAD mismatch, expired -> exit 1, and explain
 *   that this is a default guard plus the two ways out: `flow push` / `--no-verify`;
 * - does not read the hook's stdin and does not distinguish remotes: every push uses
 *   the same token.
 */
export const PRE_PUSH_HOOK_SH = `#!/bin/sh
# project-flow default push guard (pre-push hook).
# Only allows a push authorized by \`flow push\`: reads <git-dir>/flow-push-token (one line: <HEAD> <epoch>),
# and allows when the current HEAD matches and the token has not expired. This is not a hard guarantee:
# --no-verify, an uninstalled hook, core.hooksPath, other worktrees and an unprotected remote can bypass it.
# To push manually: run \`flow push\` first, or \`git push --no-verify\` to bypass explicitly and take responsibility.

deny() {
  printf 'pre-push: default guard blocked this push (%s).\\n' "$1" >&2
  printf 'pre-push: this is a local default guard, not a hard guarantee; to push anyway use flow push, or --no-verify to bypass explicitly.\\n' >&2
  exit 1
}

git_dir=$(git rev-parse --absolute-git-dir 2>/dev/null) || deny 'cannot locate the git directory'
token_file="$git_dir/flow-push-token"
[ -f "$token_file" ] || deny 'missing flow-push-token; push was not authorized by flow push'
[ -r "$token_file" ] || deny 'token is not readable'

line=$(sed -n '1p' "$token_file" 2>/dev/null)
[ -n "$line" ] || deny 'token is empty or malformed'
extra=$(sed -n '2,$p' "$token_file" 2>/dev/null | tr -d '[:space:]')
[ -z "$extra" ] || deny 'token is malformed (extra content)'

token_head=\${line%% *}
rest=\${line#* }
[ "$rest" != "$line" ] || deny 'token is malformed (missing field)'
case "$rest" in
  *' '*) deny 'token is malformed (extra field)' ;;
esac
token_exp=$rest

case "$token_head" in
  ''|*[!0-9a-f]*) deny 'token is malformed (HEAD is not lowercase hex)' ;;
esac
case "$token_exp" in
  ''|*[!0-9]*) deny 'token is malformed (expiry is not an integer)' ;;
esac

head_sha=$(git rev-parse HEAD 2>/dev/null) || deny 'cannot read the current HEAD'
[ "$head_sha" = "$token_head" ] || deny 'HEAD has changed; the token does not match'
now=$(date +%s 2>/dev/null) || deny 'cannot read the current time'
case "$now" in
  ''|*[!0-9]*) deny 'cannot read the current time' ;;
esac
[ "$now" -lt "$token_exp" ] || deny 'token has expired'

exit 0
`;

/** The four guard states; `not-git` appears only when no git-dir can be resolved. */
export type GuardStatus = 'installed' | 'outdated' | 'missing' | 'not-git';

/** Classify installed / outdated / missing from the hook text (non-git is handled by the command layer). */
export function guardStatusFromHookText(
  text: string | null,
): Exclude<GuardStatus, 'not-git'> {
  if (text === null) return 'missing';
  return text === PRE_PUSH_HOOK_SH ? 'installed' : 'outdated';
}

/**
 * Build the token-file content: `<HEAD> <epoch>\n`.
 * `epoch` is the expiry time in seconds, default `now + 300s`; truncated to whole
 * seconds so sh can compare it with `date +%s`.
 */
export function buildPushToken(
  head: string,
  nowMs: number = Date.now(),
  ttlSeconds: number = PUSH_TOKEN_TTL_SECONDS,
): string {
  const expiresAt = Math.floor(nowMs / 1000) + Math.max(0, Math.floor(ttlSeconds));
  return `${head} ${expiresAt}\n`;
}
