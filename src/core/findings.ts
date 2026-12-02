/** Finding severities: v0.1 only produces errors; warnings are reserved for later rules. */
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

/** Build a finding; path/line appear only when set, so JSON never carries undefined fields. */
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

/** Human-readable line: rule, message, location (when present) and fix. */
export function formatFindingLine(finding: Finding): string {
  const location =
    finding.path !== undefined
      ? `${finding.path}${finding.line !== undefined ? `:${finding.line}` : ''}`
      : finding.line !== undefined
        ? `line ${finding.line}`
        : '';
  const where = location === '' ? '' : ` (${location})`;
  return `[${finding.severity}] ${finding.rule} ${finding.message}${where} (fix: ${finding.hint})`;
}

export function formatSummaryLine(summary: FindingsSummary): string {
  return `errors=${summary.errors} warnings=${summary.warnings}`;
}

/** CR-03 and CR-10 are not in v0.1; help text and human summaries must say so plainly. */
export const NOT_IMPLEMENTED_NOTE =
  'CR-03 (evidence grading) and CR-10 (separate advice from conclusion) are not in v0.1; a human samples for them.';
