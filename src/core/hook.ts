/**
 * 推送默认护栏（pre-push）的纯逻辑：内置 POSIX sh hook、令牌格式、状态判定。
 *
 * 不读盘、不跑 git、不打印：路径解析与 IO 在 `src/commands/guard.ts` / `src/commands/push.ts`。
 *
 * 定位：**默认安全护栏，不是硬保证**。hook 只是本地便宜的一道拦截；
 * `--no-verify`、未安装 hook、`core.hooksPath`、其他工作树、远端无保护都能绕开。
 */

/** 令牌文件名（放在 git-dir 里，不进入工作区、不会被提交）。 */
export const PUSH_TOKEN_FILE = 'flow-push-token';

/** 令牌默认有效期：只覆盖一次 `git push` 的时长。 */
export const PUSH_TOKEN_TTL_SECONDS = 300;

/** hook 在 git hooks 目录中的相对名。 */
export const PRE_PUSH_HOOK_NAME = 'pre-push';

/** 旧 hook 的备份名（`--force` 覆盖前写入同目录）。 */
export const PRE_PUSH_BACKUP_NAME = 'pre-push.bak';

/**
 * 内置 pre-push hook，POSIX sh，不依赖 Node。
 *
 * 契约（只认 `flow push` 写出的一次性令牌）：
 * - 令牌：`<git-dir>/flow-push-token`，一行 `<HEAD> <epoch>`；
 * - 当前 HEAD 与令牌 HEAD 完全一致、且 `epoch` 未过期 → 放行；
 * - 缺失、不可读、格式非法、HEAD 不匹配、已过期 → exit 1，并说明这是默认护栏
 *   以及 `flow push` / `--no-verify` 两条出路；
 * - 不读取 hook 的 stdin、不区分远端：任何一次 push 都用同一张令牌。
 */
export const PRE_PUSH_HOOK_SH = `#!/bin/sh
# project-flow 默认推送护栏（pre-push hook）。
# 只放行由 \`flow push\` 授权的一次推送：读取 <git-dir>/flow-push-token（一行：<HEAD> <epoch>），
# 当前 HEAD 一致且未过期才放行。这不是硬保证：--no-verify、未安装 hook、
# core.hooksPath、其他工作树、远端无保护都能绕开。
# 确需手动推送：先跑 \`flow push\`，或 \`git push --no-verify\` 显式绕过并自行负责。

deny() {
  printf 'pre-push：默认护栏拦截了本次推送（%s）。\\n' "$1" >&2
  printf 'pre-push：这是本地默认护栏，不是硬保证；确需推送用 flow push，或 --no-verify 显式绕过。\\n' >&2
  exit 1
}

git_dir=$(git rev-parse --absolute-git-dir 2>/dev/null) || deny '无法定位 git 目录'
token_file="$git_dir/flow-push-token"
[ -f "$token_file" ] || deny '缺少 flow-push-token，未经 flow push'
[ -r "$token_file" ] || deny '令牌不可读'

line=$(sed -n '1p' "$token_file" 2>/dev/null)
[ -n "$line" ] || deny '令牌为空或格式非法'
extra=$(sed -n '2,$p' "$token_file" 2>/dev/null | tr -d '[:space:]')
[ -z "$extra" ] || deny '令牌格式非法（多余内容）'

token_head=\${line%% *}
rest=\${line#* }
[ "$rest" != "$line" ] || deny '令牌格式非法（缺少字段）'
case "$rest" in
  *' '*) deny '令牌格式非法（多余字段）' ;;
esac
token_exp=$rest

case "$token_head" in
  ''|*[!0-9a-f]*) deny '令牌格式非法（HEAD 不是小写十六进制）' ;;
esac
case "$token_exp" in
  ''|*[!0-9]*) deny '令牌格式非法（过期时间不是整数）' ;;
esac

head_sha=$(git rev-parse HEAD 2>/dev/null) || deny '无法读取当前 HEAD'
[ "$head_sha" = "$token_head" ] || deny 'HEAD 已变化，令牌不匹配'
now=$(date +%s 2>/dev/null) || deny '无法读取当前时间'
case "$now" in
  ''|*[!0-9]*) deny '无法读取当前时间' ;;
esac
[ "$now" -lt "$token_exp" ] || deny '令牌已过期'

exit 0
`;

/** guard 的四种状态；`not-git` 只在解析不到 git-dir 时出现。 */
export type GuardStatus = 'installed' | 'outdated' | 'missing' | 'not-git';

/** 由 hook 文本判定 installed / outdated / missing（非 git 由命令层先行处理）。 */
export function guardStatusFromHookText(
  text: string | null,
): Exclude<GuardStatus, 'not-git'> {
  if (text === null) return 'missing';
  return text === PRE_PUSH_HOOK_SH ? 'installed' : 'outdated';
}

/**
 * 生成写入令牌文件的内容：`<HEAD> <epoch>\n`。
 * `epoch` 为过期时刻（秒），默认 `now + 300s`；时间取整秒，便于 sh 用 `date +%s` 比较。
 */
export function buildPushToken(
  head: string,
  nowMs: number = Date.now(),
  ttlSeconds: number = PUSH_TOKEN_TTL_SECONDS,
): string {
  const expiresAt = Math.floor(nowMs / 1000) + Math.max(0, Math.floor(ttlSeconds));
  return `${head} ${expiresAt}\n`;
}
