'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, ScanSearch } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api } from '@/lib/api-client'
import { cn } from '@/lib/utils'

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
    <form onSubmit={handleSubmit} className="flex flex-col gap-6 rounded-lg border bg-card p-6">
      <div className="flex flex-col gap-2">
        <label htmlFor="repoUrl" className="text-sm font-medium">
          Repository URL
        </label>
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
        <p className="text-xs text-muted-foreground">
          รองรับ GitHub และ GitLab (รวม subgroup) — repository ต้องเข้าถึงได้ หรือเชื่อมต่อบัญชีไว้แล้ว
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="ref" className="text-sm font-medium">
          Branch / Tag <span className="font-normal text-muted-foreground">ไม่บังคับ</span>
        </label>
        <Input
          id="ref"
          placeholder="main"
          autoComplete="off"
          spellCheck={false}
          value={ref}
          onChange={(e) => setRef(e.target.value)}
        />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">ระดับการสแกน</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {MODES.map((m) => (
            <label
              key={m.id}
              className={cn(
                'flex cursor-pointer flex-col gap-1 rounded-lg border p-3 text-sm transition-colors',
                mode === m.id ? 'border-primary bg-primary/5' : 'hover:bg-accent',
              )}
            >
              <input
                type="radio"
                name="mode"
                value={m.id}
                checked={mode === m.id}
                onChange={() => setMode(m.id)}
                className="sr-only"
              />
              <span className="font-medium">{m.title}</span>
              <span className="font-mono text-xs text-muted-foreground">{m.desc}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {mode === 'full' ? (
        <div className="flex flex-col gap-2">
          <label htmlFor="dockerfile" className="text-sm font-medium">
            Dockerfile <span className="font-normal text-muted-foreground">ไม่บังคับ</span>
          </label>
          <Input
            id="dockerfile"
            placeholder="Dockerfile"
            autoComplete="off"
            spellCheck={false}
            value={dockerfile}
            onChange={(e) => setDockerfile(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">ปล่อยว่างเพื่อตรวจหาอัตโนมัติ</p>
        </div>
      ) : null}

      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
          ใช้ Personal Access Token ด้วยตัวเอง
        </summary>
        <div className="mt-3 flex flex-col gap-2">
          <div className="flex gap-2">
            <Input
              type={showToken ? 'text' : 'password'}
              placeholder="github_pat_… / glpat-…"
              autoComplete="off"
              spellCheck={false}
              value={token}
              onChange={(e) => setToken(e.target.value)}
            />
            <Button type="button" variant="outline" onClick={() => setShowToken((v) => !v)}>
              {showToken ? 'ซ่อน' : 'แสดง'}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            token จะถูกใช้เฉพาะตอน clone และไม่ถูกบันทึก
          </p>
        </div>
      </details>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending} className="gap-2">
          {pending ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <ScanSearch className="size-4" aria-hidden="true" />
          )}
          เริ่มสแกน
        </Button>
        <span className="text-xs text-muted-foreground">สแกนจะทำงานเบื้องหลัง</span>
      </div>
    </form>
  )
}
