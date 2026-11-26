export const SEVERITIES = ['critical', 'high', 'medium', 'low', 'unknown'];

export const SEVERITY_WEIGHT = {
  critical: 20,
  high: 8,
  medium: 2,
  low: 0.5,
  unknown: 0,
};

const RANK = { critical: 5, high: 4, medium: 3, low: 2, unknown: 1 };

export function normalizeSeverity(value) {
  const v = String(value || '').toLowerCase();
  if (v === 'critical') return 'critical';
  if (v === 'high' || v === 'error' || v === 'blocker') return 'high';
  if (v === 'medium' || v === 'warning' || v === 'moderate' || v === 'major') return 'medium';
  if (v === 'low' || v === 'info' || v === 'minor' || v === 'note') return 'low';
  return 'unknown';
}

export function compareSeverity(a, b) {
  return (RANK[b] || 0) - (RANK[a] || 0);
}

export function summarize(findings) {
  const bySeverity = { critical: 0, high: 0, medium: 0, low: 0, unknown: 0 };
  const byCategory = {};
  for (const f of findings) {
    bySeverity[f.severity] = (bySeverity[f.severity] || 0) + 1;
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

export function gradeFor(score) {
  if (score >= 95) return 'A';
  if (score >= 85) return 'B';
  if (score >= 70) return 'C';
  if (score >= 50) return 'D';
  return 'F';
}
