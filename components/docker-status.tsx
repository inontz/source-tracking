'use client'

import { useEffect, useState } from 'react'
import { Box } from 'lucide-react'
import { api } from '@/lib/api-client'
import { SidebarMenuButton } from '@/components/ui/sidebar'

/** Docker engine health for container scanning. Accounts live in UserMenu. */
export function DockerStatus() {
  const [ok, setOk] = useState<boolean | null>(null)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const health = await api.health()
        if (!cancelled) setOk(health.docker.ok)
      } catch {
        if (!cancelled) setOk(false)
      }
    }
    load()
    const timer = setInterval(load, 30000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [])

  const label = ok === null ? 'กำลังตรวจสอบ…' : ok ? 'Docker พร้อม' : 'Docker ไม่พร้อม'

  return (
    <SidebarMenuButton size="sm" tooltip={label} className="text-xs text-muted-foreground">
      <Box />
      <span>{label}</span>
      <span
        className={
          ok === null
            ? 'ml-auto size-2 rounded-full bg-muted-foreground'
            : ok
              ? 'ml-auto size-2 rounded-full bg-primary'
              : 'ml-auto size-2 rounded-full bg-destructive'
        }
      />
    </SidebarMenuButton>
  )
}
