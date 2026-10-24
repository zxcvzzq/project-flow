/** finding 的严重级别：v0.1 只产生 error；warning 为后续规则预留。 */
export type Severity = 'error' | 'warning';

export interface Finding {
  rule: string;
  severity: Severity;
  message: string;
  path?: string;
  line?: number;
  hint: string;
}

export interface FindingsSummary {
  errors: number;
  warnings: number;
}

export interface FindingLocation {
  path?: string;
  line?: number;
}

/** 构造 finding；path/line 只在有值时出现，避免 JSON 里出现 undefined 字段。 */
export function makeFinding(
  rule: string,
  severity: Severity,
  message: string,
  hint: string,
  location: FindingLocation = {},
): Finding {
  const finding: Finding = { rule, severity, message, hint };
  if (location.path !== undefined) finding.path = location.path;
  if (location.line !== undefined) finding.line = location.line;
  return finding;
}

export function summarize(findings: readonly Finding[]): FindingsSummary {
  let errors = 0;
  let warnings = 0;
  for (const finding of findings) {
    if (finding.severity === 'error') errors += 1;
    else warnings += 1;
  }
  return { errors, warnings };
}

/** 人类可读的一行：规则、结论、位置（若有）、修法。 */
export function formatFindingLine(finding: Finding): string {
  const location =
    finding.path !== undefined
      ? `${finding.path}${finding.line !== undefined ? `:${finding.line}` : ''}`
      : finding.line !== undefined
        ? `第 ${finding.line} 行`
        : '';
  const where = location === '' ? '' : `（${location}）`;
  return `[${finding.severity}] ${finding.rule} ${finding.message}${where}（修法：${finding.hint}）`;
}

export function formatSummaryLine(summary: FindingsSummary): string {
  return `errors=${summary.errors} warnings=${summary.warnings}`;
}

/** CR-03 与 CR-10 不在 v0.1；帮助文本与人类可读摘要都要如实说明。 */
export const NOT_IMPLEMENTED_NOTE =
  'CR-03（证据分级）、CR-10（建议与结论分离）不在 v0.1，留给人抽样。';
