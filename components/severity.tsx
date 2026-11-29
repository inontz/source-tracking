import { cn } from '@/lib/utils'
import type { Severity } from '@/lib/types'

export const SEVERITY_LABEL: Record<Severity, string> = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  unknown: 'Unknown',
}

const BADGE_STYLE: Record<Severity, string> = {
  critical: 'bg-destructive text-destructive-foreground',
  high: 'bg-primary text-primary-foreground',
  medium: 'border border-primary/50 text-primary',
  low: 'border border-border text-muted-foreground',
  unknown: 'border border-border text-muted-foreground',
}

const BAR_STYLE: Record<Severity, string> = {
  critical: 'bg-destructive',
  high: 'bg-primary',
  medium: 'bg-primary/45',
  low: 'bg-muted-foreground/40',
  unknown: 'bg-muted-foreground/25',
}

export function SeverityBadge({ severity, className }: { severity: string; className?: string }) {
  const s = (severity in BADGE_STYLE ? severity : 'low') as Severity
  return (
    <span
      className={cn(
        'inline-flex h-5 shrink-0 items-center rounded px-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider',
        BADGE_STYLE[s],
        className,
      )}
    >
      {SEVERITY_LABEL[s]}
    </span>
  )
}

export function SeverityBar({ counts, className }: { counts: Record<Severity, number>; className?: string }) {
  const total = counts.critical + counts.high + counts.medium + counts.low + (counts.unknown ?? 0)
  const order: Severity[] = ['critical', 'high', 'medium', 'low', 'unknown']
  return (
    <div
      className={cn('flex h-1.5 w-full gap-0.5 overflow-hidden rounded-full bg-muted', className)}
      role="img"
      aria-label={order.map((s) => `${SEVERITY_LABEL[s]} ${counts[s]}`).join(', ')}
    >
      {total > 0 &&
        order.map((s) =>
          counts[s] > 0 ? (
            <div key={s} className={BAR_STYLE[s]} style={{ width: `${(counts[s] / total) * 100}%` }} />
          ) : null,
        )}
    </div>
  )
}

export function scoreGrade(score: number) {
  if (score >= 90) return 'A'
  if (score >= 75) return 'B'
  if (score >= 55) return 'C'
  if (score >= 35) return 'D'
  return 'F'
}

export function scoreTone(score: number) {
  if (score >= 75) return 'text-foreground'
  if (score >= 45) return 'text-primary'
  return 'text-destructive'
}
