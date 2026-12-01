'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Eye, EyeOff } from 'lucide-react'
import { toast } from 'sonner'
import { GitlabIcon } from '@/components/brand'
import {
  Card as ConfluenceCard, CardContent, CardHeader,
} from '@/components/ui/confluence/card'
import { Badge } from '@/components/ui/confluence/badge'
import { Button } from '@/components/ui/confluence/button'
import { FormField } from '@/components/ui/confluence/form-field'
import {
  InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput,
} from '@/components/ui/input-group'
import { authClient } from '@/lib/auth-client'

export function LoginForm({ gitlabEnabled }: { gitlabEnabled: boolean }) {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [pending, setPending] = useState<'password' | 'gitlab' | null>(null)

  async function handlePasswordSignIn(event: React.FormEvent) {
    event.preventDefault()
    setPending('password')
    const { error } = await authClient.signIn.email({ email, password, callbackURL: '/dashboard' })
    if (error) {
      setPending(null)
      toast.error(error.message || 'เข้าสู่ระบบไม่สำเร็จ')
      return
    }
    router.push('/dashboard')
    router.refresh()
  }

  async function handleGitlabSignIn() {
    setPending('gitlab')
    const { error } = await authClient.signIn.social({ provider: 'gitlab', callbackURL: '/dashboard' })
    if (error) {
      setPending(null)
      toast.error('เชื่อมต่อ GitLab ไม่สำเร็จ กรุณาลองใหม่')
    }
  }

  return (
    <ConfluenceCard>
      <CardHeader title="เข้าสู่ระบบ" description="ใช้บัญชีผู้ใช้หรือเชื่อมต่อ GitLab เพื่อเริ่มสแกน repository" />
      <CardContent className="flex flex-col gap-5">
        <form onSubmit={handlePasswordSignIn} className="flex flex-col gap-4">
          <FormField label="อีเมล" htmlFor="email" required>
            {(control) => {
              const { labelId: _labelId, ...inputProps } = control
              return (
              <InputGroup>
                <InputGroupInput
                  {...inputProps}
                  type="email"
                  required
                  autoComplete="username"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </InputGroup>
              )
            }}
          </FormField>

          <FormField label="รหัสผ่าน" htmlFor="password" required>
            {(control) => {
              const { labelId: _labelId, ...inputProps } = control
              return (
              <InputGroup>
                <InputGroupInput
                  {...inputProps}
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    type="button"
                    size="icon-xs"
                    aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                    onClick={() => setShowPassword((v) => !v)}
                  >
                    {showPassword ? <EyeOff /> : <Eye />}
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
              )
            }}
          </FormField>

          <Button type="submit" variant="primary" loading={pending === 'password'} className="w-full">
            เข้าสู่ระบบ
          </Button>
        </form>

        {gitlabEnabled ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              หรือ
              <span className="h-px flex-1 bg-border" />
            </div>
            <Button
              type="button"
              variant="secondary"
              loading={pending === 'gitlab'}
              onClick={handleGitlabSignIn}
              icon={<GitlabIcon />}
              className="w-full"
            >
              เข้าสู่ระบบด้วย GitLab
            </Button>
          </div>
        ) : null}

        <div className="flex justify-center">
          <Badge tone="neutral" size="md">บัญชีทดลอง: demo@source.local / demo12345</Badge>
        </div>
      </CardContent>
    </ConfluenceCard>
  )
}
