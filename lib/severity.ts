export const SEVERITIES = ['critical', 'high', 'medium', 'low', 'unknown'] as const;
export type Severity = (typeof SEVERITIES)[number];

export type FindingCategory = 'secret' | 'sast' | 'dependency' | 'misconfig' | 'image';

export type Finding = {
  category: FindingCategory;
  severity: Severity;
  title: string;
  description?: string | null;
  file?: string | null;
  line?: number | null;
  resource?: string | null;
  rule_id?: string | null;
  cve?: string | null;
  package_name?: string | null;
  installed_version?: string | null;
  fixed_version?: string | null;
  url?: string | null;
  fingerprint?: string | null;
  raw?: string | null;
};

export const SEVERITY_WEIGHT: Record<Severity, number> = {
  critical: 20,
  high: 8,
  medium: 2,
  low: 0.5,
  unknown: 0,
};

const RANK: Record<Severity, number> = {
  critical: 5,
  high: 4,
  medium: 3,
  low: 2,
  unknown: 1,
};

export function normalizeSeverity(value: unknown): Severity {
  const v = String(value || '').toLowerCase();
  if (v === 'critical') return 'critical';
  if (v === 'high' || v === 'error' || v === 'blocker') return 'high';
  if (v === 'medium' || v === 'warning' || v === 'moderate' || v === 'major') return 'medium';
  if (v === 'low' || v === 'info' || v === 'minor' || v === 'note') return 'low';
  return 'unknown';
}

export function compareSeverity(a: Severity, b: Severity): number {
  return (RANK[b] || 0) - (RANK[a] || 0);
}

export type Stats = {
  total: number;
  bySeverity: Record<Severity, number>;
  byCategory: Record<string, number>;
  score: number;
  grade: string;
};

export function summarize(findings: Pick<Finding, 'severity' | 'category'>[]): Stats {
  const bySeverity: Record<Severity, number> = {
    critical: 0, high: 0, medium: 0, low: 0, unknown: 0,
  };
  const byCategory: Record<string, number> = {};

  for (const f of findings) {
    const sev = f.severity as Severity;
    bySeverity[sev] = (bySeverity[sev] || 0) + 1;
    byCategory[f.category] = (byCategory[f.category] || 0) + 1;
  }

  const rawPenalty =
    bySeverity.critical * SEVERITY_WEIGHT.critical +
    bySeverity.high * SEVERITY_WEIGHT.high +
    bySeverity.medium * SEVERITY_WEIGHT.medium +
    bySeverity.low * SEVERITY_WEIGHT.low;

  // Diminishing returns: many findings hurt, but the score decays smoothly
  // instead of collapsing to zero after a few issues.
  const penalty = 100 * (1 - Math.exp(-rawPenalty / 180));
  const score = findings.length === 0 ? 100 : Math.max(0, Math.round(100 - penalty));

  return { total: findings.length, bySeverity, byCategory, score, grade: gradeFor(score) };
}

export function gradeFor(score: number): string {
  if (score >= 95) return 'A';
  if (score >= 85) return 'B';
  if (score >= 70) return 'C';
  if (score >= 50) return 'D';
  return 'F';
}
