'use client'

import { usePathname } from 'next/navigation'
import { ScanSearch } from 'lucide-react'
import { SidebarTrigger } from '@/components/ui/sidebar'
import { Separator } from '@/components/ui/separator'
import { Button } from '@/components/ui/button'
import Link from 'next/link'

const TITLES: { match: (p: string) => boolean; title: string }[] = [
  { match: (p) => p.startsWith('/dashboard'), title: 'แดชบอร์ด' },
  { match: (p) => p.startsWith('/new'), title: 'สแกนใหม่' },
  { match: (p) => p.startsWith('/scans'), title: 'ผลการสแกน' },
]

export function SiteHeader() {
  const pathname = usePathname()
  const title = TITLES.find((t) => t.match(pathname))?.title ?? 'Source Tracking'

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b">
      <div className="flex w-full items-center gap-2 px-4">
        <SidebarTrigger className="-ml-1" />
        <Separator orientation="vertical" className="mr-1 data-[orientation=vertical]:h-4" />
        <h1 className="font-medium">{title}</h1>
        <Button
          render={<Link href="/new" />}
          nativeButton={false}
          size="sm"
          variant="outline"
          className="ml-auto gap-1.5"
        >
          <ScanSearch aria-hidden="true" />
          สแกนใหม่
        </Button>
      </div>
    </header>
  )
}
