'use client'

import type { ComponentPropsWithRef, ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * Ported from Confluence UI / Affect UI "Badge" (MIT).
 * Soft-tint status pill with an optional dot, live pulse, icon or count.
 * Colors are mapped onto this project's semantic tokens instead of hard-coded
 * hex values so it follows the active theme.
 */
export type StatusTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'purple'

export type StatusBadgeProps = ComponentPropsWithRef<'span'> & {
  /** neutral (default), info (running), success (done), warning (needs attention), danger (failed), purple (kind) */
  tone?: StatusTone
  /** sm: 18px tall / 11px text · md: 20px tall / 12px text */
  size?: 'sm' | 'md'
  /** Small dot before the text, tinted to the tone */
  dot?: boolean
  /** The dot pulses softly — for running/live states */
  live?: boolean
  /** Icon before the text */
  icon?: ReactNode
  /** Render a round counter instead of text; values above `max` read as `max+` */
  count?: number
  max?: number
}

const TONE_STYLES: Record<StatusTone, string> = {
  neutral: 'bg-muted text-muted-foreground [--status-dot:currentColor]',
  info: 'bg-primary/12 text-primary [--status-dot:currentColor]',
  success: 'bg-sev-ok/15 text-sev-ok [--status-dot:currentColor]',
  warning: 'bg-sev-medium/18 text-sev-medium [--status-dot:currentColor]',
  danger: 'bg-destructive/15 text-destructive [--status-dot:currentColor]',
  purple: 'bg-primary/15 text-primary [--status-dot:currentColor]',
}

const COUNT_FORMAT = new Intl.NumberFormat()

export function StatusBadge({
  tone = 'neutral',
  size = 'sm',
  dot,
  live,
  icon,
  count,
  max = 99,
  className,
  children,
  ...rest
}: StatusBadgeProps) {
  const isCount = typeof count === 'number' && Number.isFinite(count)
  const lead = isCount ? null : live || dot ? 'dot' : icon != null ? 'icon' : null
  const empty = !isCount && !lead && (children == null || children === false || children === '')
  if (empty) return null

  return (
    <span
      className={cn(
        'inline-flex max-w-full shrink-0 items-center gap-1 rounded-[4px] bg-clip-padding font-medium tabular-nums whitespace-nowrap',
        size === 'md' ? 'h-5 px-1.5 text-xs' : 'h-[18px] px-1.5 text-[11px]',
        isCount && 'min-w-[18px] justify-center rounded-full px-1.5',
        TONE_STYLES[tone] ?? TONE_STYLES.neutral,
        className,
      )}
      {...rest}
    >
      {lead === 'dot' ? (
        <span className="relative flex size-1.5 shrink-0 items-center justify-center" aria-hidden="true">
          {live ? (
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-[var(--status-dot)] opacity-60" />
          ) : null}
          <span className="relative inline-flex size-1.5 rounded-full bg-[var(--status-dot)]" />
        </span>
      ) : null}

      {lead === 'icon' ? (
        <span className="grid size-3 shrink-0 place-items-center [&>svg]:size-3" aria-hidden="true">
          {icon}
        </span>
      ) : null}

      {isCount ? formatCount(count as number, max) : <span className="min-w-0 truncate">{children}</span>}
    </span>
  )
}

function formatCount(count: number, max: number) {
  const n = Math.max(0, Math.floor(count))
  const top = Math.max(0, Math.floor(Number.isFinite(max) ? max : 99))
  return n > top ? `${COUNT_FORMAT.format(top)}+` : COUNT_FORMAT.format(n)
}
