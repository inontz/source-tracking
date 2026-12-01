import { Badge, type BadgeTone } from '@/components/ui/confluence/badge'
import { cn } from '@/lib/utils'
import type { Severity } from '@/lib/types'

export const SEVERITY_LABEL: Record<Severity, string> = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  unknown: 'Unknown',
}

const SEVERITY_TONE: Record<Severity, BadgeTone> = {
  critical: 'danger',
  high: 'warning',
  medium: 'info',
  low: 'neutral',
  unknown: 'neutral',
}

const BAR_STYLE: Record<Severity, string> = {
  critical: 'bg-sev-critical',
  high: 'bg-sev-high',
  medium: 'bg-sev-medium',
  low: 'bg-sev-low',
  unknown: 'bg-sev-unknown',
}

export function SeverityBadge({ severity, className }: { severity: string; className?: string }) {
  const s = (severity in SEVERITY_LABEL ? severity : 'low') as Severity
  return (
    <Badge tone={SEVERITY_TONE[s]} dot className={cn('w-16 justify-center font-mono uppercase tracking-wider', className)}>
      {SEVERITY_LABEL[s]}
    </Badge>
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
