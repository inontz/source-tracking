'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Box, KeyRound, LayoutDashboard, ListChecks, ScanSearch, ShieldHalf } from 'lucide-react'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from '@/components/ui/sidebar'
import { DockerStatus } from '@/components/docker-status'
import { UserMenu } from '@/components/user-menu'
import type { SessionUser } from '@/lib/types'

const NAV = [
  { title: 'แดชบอร์ด', href: '/dashboard', icon: LayoutDashboard },
  { title: 'สแกนใหม่', href: '/new', icon: ScanSearch },
  { title: 'ประวัติการสแกน', href: '/scans', icon: ListChecks },
]

const SETTINGS = [
  { title: 'Git', href: '/settings/git', icon: KeyRound },
  { title: 'Runner', href: '/settings/runner', icon: Box },
]

function isActive(pathname: string, href: string) {
  if (href === '/dashboard') return pathname === '/dashboard'
  if (href === '/scans') return pathname.startsWith('/scans')
  return pathname.startsWith(href)
}

export function AppSidebar({ user }: { user: SessionUser }) {
  const pathname = usePathname()
  const { setOpenMobile } = useSidebar()

  // On mobile the sidebar is an off-canvas sheet, so picking a destination
  // should dismiss it. The desktop sidebar is persistent and stays put.
  const closeOnMobile = () => setOpenMobile(false)

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              render={<Link href="/dashboard" onClick={closeOnMobile} />}
            >
              <span className="flex aspect-square size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
                <ShieldHalf className="size-4" />
              </span>
              <span className="grid flex-1 text-left leading-tight">
                <span className="truncate font-mono text-sm font-semibold tracking-wide">SOURCE TRACKING</span>
                <span className="truncate text-xs text-muted-foreground">security scanner</span>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>การทำงาน</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {NAV.map((item) => (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton
                    render={<Link href={item.href} onClick={closeOnMobile} />}
                    tooltip={item.title}
                    isActive={isActive(pathname, item.href)}
                  >
                    <item.icon />
                    <span>{item.title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>Settings</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {SETTINGS.map((item) => (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton
                    render={<Link href={item.href} onClick={closeOnMobile} />}
                    tooltip={item.title}
                    isActive={pathname.startsWith(item.href)}
                  >
                    <item.icon />
                    <span>{item.title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <DockerStatus />
        <SidebarMenu>
          <SidebarMenuItem>
            <UserMenu user={user} />
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  )
}
