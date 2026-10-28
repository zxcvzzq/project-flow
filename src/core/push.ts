/**
 * `flow push` 的纯逻辑：复核包 `as_of` 解析与 HEAD 匹配、人类可读摘要。
 *
 * 不读盘、不跑 git、不打印；校验顺序、退出码与 IO 在 `src/commands/push.ts`。
 *
 * 复核包由 `flow review` 生成，`as_of` 是生成时的 git HEAD（短 SHA 或 `unknown`）。
 * 推送前拿它与当前 HEAD 比对：完整 SHA 或前缀匹配才放行。
 */

/** 复核包里的 `- as_of：<sha|unknown>` 行；中英文冒号都接受。 */
const REVIEW_AS_OF_PATTERN = /^[ \t]*[-*][ \t]+as_of[ \t]*[：:][ \t]*(\S.*?)[ \t]*$/m;

/** 合法 SHA 前缀只允许小写十六进制（对比时统一转小写）。 */
const SHA_PREFIX_PATTERN = /^[0-9a-f]+$/;

/**
 * 从复核包 Markdown 中取第一条 `- as_of：` 行的值；没有该行返回 null。
 * 不校验值是否像 SHA——那由 `reviewAsOfMatches` 判断，便于给出不同提示。
 */
export function parseReviewAsOf(text: string): string | null {
  const match = REVIEW_AS_OF_PATTERN.exec(text);
  if (match === null) return null;
  const value = (match[1] ?? '').trim();
  return value === '' ? null : value;
}

/**
 * `asOf` 是否对应当前 HEAD：完整 SHA 或其前缀（大小写不敏感）。
 * `unknown`、非十六进制、为空、比 HEAD 更长 → false。
 */
export function reviewAsOfMatches(head: string, asOf: string): boolean {
  const normalizedHead = head.trim().toLowerCase();
  const normalizedAsOf = asOf.trim().toLowerCase();
  if (normalizedHead === '' || normalizedAsOf === '') return false;
  if (!SHA_PREFIX_PATTERN.test(normalizedAsOf)) return false;
  if (normalizedAsOf.length > normalizedHead.length) return false;
  return normalizedHead.startsWith(normalizedAsOf);
}

/** 人类可读的短 SHA（与 handoff/review 一致取前 7 位）。 */
export function shortSha(sha: string): string {
  return sha.slice(0, 7);
}
