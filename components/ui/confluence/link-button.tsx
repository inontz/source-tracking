'use client'

import { useRouter } from 'next/navigation'
import type { ReactNode } from 'react'
import { Button, type ButtonProps } from '@/components/ui/confluence/button'

/** Confluence UI Button that navigates like a link. */
export function LinkButton({
  href,
  children,
  ...props
}: Omit<ButtonProps, 'onClick'> & { href: string; children: ReactNode }) {
  const router = useRouter()
  return (
    <Button {...props} onClick={() => router.push(href)}>
      {children}
    </Button>
  )
}
