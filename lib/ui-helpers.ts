import type { Severity, Stats } from './types';

export const SEV_ORDER: Severity[] = ['critical', 'high', 'medium', 'low', 'unknown'];

/** CSS var per severity so charts and inline styles share one source of truth. */
export const SEV_HEX: Record<Severity, string> = {
  critical: 'var(--sev-critical)',
  high: 'var(--sev-high)',
  medium: 'var(--sev-medium)',
  low: 'var(--sev-low)',
  unknown: 'var(--sev-unknown)',
};

/** Badge classes built on the semantic tokens, not raw palette colors. */
export const SEV_CLASS: Record<Severity, string> = {
  critical: 'bg-sev-critical/15 text-sev-critical border-sev-critical/30',
  high: 'bg-sev-high/15 text-sev-high border-sev-high/30',
  medium: 'bg-sev-medium/15 text-sev-medium border-sev-medium/30',
  low: 'bg-sev-low/15 text-sev-low border-sev-low/30',
  unknown: 'bg-sev-unknown/15 text-muted-foreground border-sev-unknown/30',
};

export const CATEGORY_LABEL: Record<string, string> = {
  secret: 'Secret',
  sast: 'SAST',
  dependency: 'Dependency',
  misconfig: 'Config',
  image: 'Container',
};

export const STAGE_LABEL: Record<string, string> = {
  prepare: 'Repository checkout',
  secrets: 'Secret detection',
  sast: 'Static analysis',
  dependencies: 'Dependency scan',
  misconfig: 'Misconfiguration scan',
  build: 'Container build',
  image: 'Container image scan',
};

export function scoreColor(score: number | null | undefined): string {
  if (score == null) return 'var(--muted-foreground)';
  if (score >= 85) return 'var(--sev-ok)';
  if (score >= 70) return 'var(--sev-medium)';
  if (score >= 50) return 'var(--sev-high)';
  return 'var(--sev-critical)';
}

export function statusLabel(status: string): string {
  const map: Record<string, string> = {
    queued: 'Queued',
    running: 'Running',
    completed: 'Completed',
    failed: 'Failed',
    cancelled: 'Cancelled',
  };
  return map[status] || status;
}

export function statusClass(status: string): string {
  const map: Record<string, string> = {
    queued: 'bg-muted text-muted-foreground border-border',
    running: 'bg-sev-low/15 text-sev-low border-sev-low/30',
    completed: 'bg-sev-ok/15 text-sev-ok border-sev-ok/30',
    failed: 'bg-sev-critical/15 text-sev-critical border-sev-critical/30',
    cancelled: 'bg-muted text-muted-foreground border-border',
  };
  return map[status] || map.queued;
}

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return '—';
  const diff = Date.now() - new Date(iso).getTime();
  const s = Math.round(diff / 1000);
  if (s < 60) return 'เมื่อสักครู่';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} นาทีที่แล้ว`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} ชั่วโมงที่แล้ว`;
  return `${Math.round(h / 24)} วันที่แล้ว`;
}

export function fmtDuration(ms: number | null | undefined): string {
  if (!ms || ms < 0) return '';
  if (ms < 1000) return `${ms}ms`;
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(1)}s`;
  return `${Math.floor(s / 60)}m ${Math.round(s % 60)}s`;
}

export function emptyStats(): Stats {
  return {
    total: 0,
    bySeverity: { critical: 0, high: 0, medium: 0, low: 0, unknown: 0 },
    byCategory: {},
    score: 100,
    grade: 'A',
  };
}
