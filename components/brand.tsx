import type { ComponentProps } from 'react'
import Link from 'next/link'
import { ShieldHalf } from 'lucide-react'

export function Brand({ href = '/' }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2 font-mono text-sm font-semibold tracking-wide">
      <span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
        <ShieldHalf className="size-4" aria-hidden="true" />
      </span>
      SOURCE TRACKING
    </Link>
  )
}

export function GitlabIcon({ className, ...props }: ComponentProps<'svg'>) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true" {...props}>
      <path d="m23.6 9.6-.03-.09L20.3.99a.85.85 0 0 0-1.62.06l-2.2 6.75H7.52L5.32 1.05A.85.85 0 0 0 3.7.99L.43 9.5l-.03.09a6.07 6.07 0 0 0 2.01 7.01l.01.01.03.02 4.98 3.73 2.46 1.87 1.5 1.13a1.01 1.01 0 0 0 1.22 0l1.5-1.13 2.46-1.87 5.01-3.75.01-.01a6.07 6.07 0 0 0 2.01-7z" />
    </svg>
  )
}

export function GithubIcon({ className, ...props }: ComponentProps<'svg'>) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true" {...props}>
      <path d="M12 .3a12 12 0 0 0-3.8 23.4c.6 0 .8-.3.8-.6v-2.2c-3.3.7-4-1.6-4-1.6-.5-1.4-1.3-1.8-1.3-1.8-1.1-.8.1-.7.1-.7 1.2.1 1.8 1.3 1.8 1.3 1.1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.8-1.6-2.6-.3-5.3-1.3-5.3-5.8 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.5.1-3.1-.8 0-2.6 1-2.6 1-1 0-2.6-1-2.6-1-.6 1.6-.2 2.8-.1 3.1-.7.8-1.2 1.9-1.2 3.2 0 4.5 2.7 5.5 5.3 5.8.3.3.6.8.7 1.5 1.1-.3 2.2-.9 3.1-1.4A12 12 0 0 0 12 .3Z" />
    </svg>
  )
}
