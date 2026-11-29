'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Eye, EyeOff, ScanSearch } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Field, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSet,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput,
} from '@/components/ui/input-group'
import { Spinner } from '@/components/ui/spinner'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { api } from '@/lib/api-client'

type Mode = 'quick' | 'standard' | 'full'

const MODES: { id: Mode; title: string; desc: string }[] = [
  { id: 'quick', title: 'เร็ว', desc: 'secrets · SAST' },
  { id: 'standard', title: 'มาตรฐาน', desc: 'secrets · SAST · deps · config' },
  { id: 'full', title: 'เต็มรูปแบบ', desc: 'ทั้งหมด + build + image scan' },
]

export function NewScanForm() {
  const router = useRouter()
  const [repoUrl, setRepoUrl] = useState('')
  const [ref, setRef] = useState('')
  const [mode, setMode] = useState<Mode>('standard')
  const [dockerfile, setDockerfile] = useState('')
  const [token, setToken] = useState('')
  const [showToken, setShowToken] = useState(false)
  const [pending, setPending] = useState(false)

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    try {
      const { scan } = await api.createScan({
        repoUrl: repoUrl.trim(),
        ref: ref.trim() || null,
        mode,
        dockerfile: dockerfile.trim() || null,
        token: token.trim() || undefined,
      })
      toast.success('เริ่มสแกนแล้ว')
      router.push(`/scans/${scan.id}`)
    } catch (e: any) {
      toast.error(e?.message || 'เริ่มสแกนไม่สำเร็จ')
      setPending(false)
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <Card>
        <CardHeader>
          <CardTitle>รายละเอียดการสแกน</CardTitle>
          <CardDescription>วาง URL ของ GitHub หรือ GitLab แล้วเลือกความลึกของการตรวจสอบ</CardDescription>
        </CardHeader>

        <CardContent>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="repoUrl">Repository URL</FieldLabel>
              <Input
                id="repoUrl"
                type="url"
                required
                autoComplete="off"
                spellCheck={false}
                placeholder="https://github.com/owner/repo หรือ https://gitlab.com/group/repo"
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
              />
              <FieldDescription>
                รองรับ GitHub และ GitLab (รวม subgroup) — repository ต้องเข้าถึงได้ หรือเชื่อมต่อบัญชีไว้แล้ว
              </FieldDescription>
            </Field>

            <Field>
              <FieldLabel htmlFor="ref">
                Branch / Tag <span className="font-normal text-muted-foreground">ไม่บังคับ</span>
              </FieldLabel>
              <Input
                id="ref"
                placeholder="main"
                autoComplete="off"
                spellCheck={false}
                value={ref}
                onChange={(e) => setRef(e.target.value)}
              />
            </Field>

            <FieldSet>
              <FieldLegend>ระดับการสแกน</FieldLegend>
              <ToggleGroup
                value={[mode]}
                onValueChange={(value) => {
                  if (value[0]) setMode(value[0] as Mode)
                }}
                variant="outline"
                spacing={2}
                className="w-full"
              >
                {MODES.map((m) => (
                  <ToggleGroupItem key={m.id} value={m.id} className="h-auto flex-1 flex-col items-start gap-1 px-3 py-2.5">
                    <span className="font-medium">{m.title}</span>
                    <span className="font-mono text-xs text-muted-foreground">{m.desc}</span>
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </FieldSet>

            {mode === 'full' ? (
              <Field>
                <FieldLabel htmlFor="dockerfile">
                  Dockerfile <span className="font-normal text-muted-foreground">ไม่บังคับ</span>
                </FieldLabel>
                <Input
                  id="dockerfile"
                  placeholder="Dockerfile"
                  autoComplete="off"
                  spellCheck={false}
                  value={dockerfile}
                  onChange={(e) => setDockerfile(e.target.value)}
                />
                <FieldDescription>ปล่อยว่างเพื่อตรวจหาอัตโนมัติ</FieldDescription>
              </Field>
            ) : null}
          </FieldGroup>

          <details className="mt-6 border-t pt-4 text-sm">
            <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
              ใช้ Personal Access Token ด้วยตัวเอง
            </summary>
            <Field className="mt-4">
              <FieldLabel htmlFor="token">Personal Access Token</FieldLabel>
              <InputGroup>
                <InputGroupInput
                  id="token"
                  type={showToken ? 'text' : 'password'}
                  placeholder="github_pat_… / glpat-…"
                  autoComplete="off"
                  spellCheck={false}
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    type="button"
                    size="icon-xs"
                    aria-label={showToken ? 'ซ่อน token' : 'แสดง token'}
                    onClick={() => setShowToken((v) => !v)}
                  >
                    {showToken ? <EyeOff /> : <Eye />}
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
              <FieldDescription>token จะถูกใช้เฉพาะตอน clone และไม่ถูกบันทึก</FieldDescription>
            </Field>
          </details>
        </CardContent>

        <CardFooter className="flex-wrap gap-3">
          <Button type="submit" disabled={pending}>
            {pending ? <Spinner data-icon="inline-start" /> : <ScanSearch data-icon="inline-start" aria-hidden="true" />}
            เริ่มสแกน
          </Button>
          <span className="text-xs text-muted-foreground">สแกนจะทำงานเบื้องหลัง</span>
        </CardFooter>
      </Card>
    </form>
  )
}
