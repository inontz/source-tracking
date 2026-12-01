'use client'

import { usePathname } from 'next/navigation'
import { ScanSearch } from 'lucide-react'
import { SidebarTrigger } from '@/components/ui/sidebar'
import { Separator } from '@/components/ui/separator'
import { LinkButton } from '@/components/ui/confluence/link-button'
import { Badge } from '@/components/ui/confluence/badge'

const TITLES: { match: (p: string) => boolean; title: string }[] = [
  { match: (p) => p.startsWith('/dashboard'), title: 'แดชบอร์ด' },
  { match: (p) => p.startsWith('/new'), title: 'สแกนใหม่' },
  { match: (p) => p.startsWith('/scans'), title: 'ผลการสแกน' },
  { match: (p) => p.startsWith('/settings/git'), title: 'Settings · Git' },
  { match: (p) => p.startsWith('/settings/runner'), title: 'Settings · Runner' },
]

export function SiteHeader({ devBypass = false }: { devBypass?: boolean }) {
  const pathname = usePathname()
  const title = TITLES.find((t) => t.match(pathname))?.title ?? 'Source Tracking'

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b">
      <div className="flex w-full items-center gap-2 px-4">
        <SidebarTrigger className="-ml-1" />
        <Separator orientation="vertical" className="mr-1 data-[orientation=vertical]:h-4" />
        <h1 className="font-medium">{title}</h1>
        {devBypass ? <Badge tone="warning" dot>DEV · AUTH BYPASS</Badge> : null}
        <LinkButton href="/new" size="sm" variant="secondary" icon={<ScanSearch />} className="ml-auto">
          สแกนใหม่
        </LinkButton>
      </div>
    </header>
  )
}
