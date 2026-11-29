'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Eye, EyeOff, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { GitlabIcon } from '@/components/brand'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group'
import { Spinner } from '@/components/ui/spinner'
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
    const { error } = await authClient.signIn.email({
      email,
      password,
      callbackURL: '/dashboard',
    })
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
    const { error } = await authClient.signIn.social({
      provider: 'gitlab',
      callbackURL: '/dashboard',
    })
    if (error) {
      setPending(null)
      toast.error('เชื่อมต่อ GitLab ไม่สำเร็จ กรุณาลองใหม่')
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
          เข้าสู่ระบบ
        </CardTitle>
        <CardDescription>ใช้บัญชีผู้ใช้หรือเชื่อมต่อ GitLab เพื่อเริ่มสแกน repository</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <form onSubmit={handlePasswordSignIn} className="flex flex-col gap-4">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="email">อีเมล</FieldLabel>
              <InputGroup>
                <InputGroupInput
                  id="email"
                  type="email"
                  required
                  autoComplete="username"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </InputGroup>
            </Field>
            <Field>
              <FieldLabel htmlFor="password">รหัสผ่าน</FieldLabel>
              <InputGroup>
                <InputGroupInput
                  id="password"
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
            </Field>
          </FieldGroup>
          <Button type="submit" disabled={pending !== null} className="w-full">
            {pending === 'password' ? <Spinner data-icon="inline-start" /> : null}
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
              variant="outline"
              disabled={pending !== null}
              onClick={handleGitlabSignIn}
              className="w-full"
            >
              {pending === 'gitlab' ? <Spinner data-icon="inline-start" /> : <GitlabIcon data-icon="inline-start" aria-hidden="true" />}
              เข้าสู่ระบบด้วย GitLab
            </Button>
          </div>
        ) : null}

        <FieldDescription className="rounded-md border border-dashed p-3 text-center font-mono text-xs">
          บัญชีทดลอง: demo@source.local / demo12345
        </FieldDescription>
      </CardContent>
    </Card>
  )
}
