'use client'

import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { GithubIcon, GitlabIcon } from '@/components/brand'
import { authClient } from '@/lib/auth-client'

type Provider = 'gitlab' | 'github'

export function SignInButton({
  size = 'lg',
  provider = 'gitlab',
}: {
  size?: 'default' | 'lg'
  provider?: Provider
}) {
  const [pending, setPending] = useState(false)

  async function handleClick() {
    setPending(true)
    const { error } = await authClient.signIn.social({ provider, callbackURL: '/dashboard' })
    if (error) {
      setPending(false)
      toast.error(`เชื่อมต่อ ${provider === 'gitlab' ? 'GitLab' : 'GitHub'} ไม่สำเร็จ กรุณาลองใหม่`)
    }
  }

  const label = provider === 'gitlab' ? 'GitLab' : 'GitHub'
  const Icon = provider === 'gitlab' ? GitlabIcon : GithubIcon

  return (
    <Button size={size} onClick={handleClick} disabled={pending} className="gap-2 font-medium">
      {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Icon className="size-4" />}
      เข้าสู่ระบบด้วย {label}
    </Button>
  )
}
