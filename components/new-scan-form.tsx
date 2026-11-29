'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Eye, EyeOff, ScanSearch } from 'lucide-react'
import { toast } from 'sonner'
import { GithubIcon, GitlabIcon } from '@/components/brand'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle,
} from '@/components/ui/card'
import {
  Combobox, ComboboxCollection, ComboboxContent, ComboboxEmpty, ComboboxGroup,
  ComboboxInput, ComboboxItem, ComboboxLabel, ComboboxList,
} from '@/components/ui/combobox'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import {
  Field, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSet,
} from '@/components/ui/field'
import {
  InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput,
} from '@/components/ui/input-group'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { api } from '@/lib/api-client'
import type { RepoCheck, RepoItem } from '@/lib/types'

type Mode = 'quick' | 'standard' | 'full'
type StepKey = keyof RepoCheck['checks']
const STEPS: StepKey[] = ['reachable', 'authentication', 'permission', 'visibility']

const MODES: { id: Mode; title: string; desc: string }[] = [
  { id: 'quick', title: 'เร็ว', desc: 'secrets · SAST' },
  { id: 'standard', title: 'มาตรฐาน', desc: 'secrets · SAST · deps · config' },
  { id: 'full', title: 'เต็มรูปแบบ', desc: 'ทั้งหมด + build + image scan' },
]

const STATUS_STYLE = {
  pass: { variant: 'default' as const, label: 'ผ่าน' },
  warn: { variant: 'secondary' as const, label: 'ต้องตรวจสอบ' },
  fail: { variant: 'destructive' as const, label: 'ไม่ผ่าน' },
}

const CHECK_LABELS: Record<StepKey, string> = {
  reachable: 'การติดต่อ provider',
  authentication: 'การยืนยันตัวตน',
  permission: 'สิทธิ์เข้าถึง repository',
  visibility: 'visibility ของ repository',
}

export function NewScanForm() {
  const router = useRouter()
  const [repos, setRepos] = useState<RepoItem[]>([])
  const [loadingRepos, setLoadingRepos] = useState(true)
  const [repoUrl, setRepoUrl] = useState('')
  const [ref, setRef] = useState('')
  const [mode, setMode] = useState<Mode>('standard')
  const [dockerfile, setDockerfile] = useState('')
  const [token, setToken] = useState('')
  const [showToken, setShowToken] = useState(false)
  const [pending, setPending] = useState(false)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [checking, setChecking] = useState(false)
  const [check, setCheck] = useState<RepoCheck | null>(null)
  const [checkError, setCheckError] = useState<string | null>(null)
  const [revealed, setRevealed] = useState(0)

  useEffect(() => {
    let cancelled = false
    api.repos()
      .then((data) => { if (!cancelled) setRepos(data.repos) })
      .catch(() => {})
      .finally(() => { if (!cancelled) setLoadingRepos(false) })
    return () => { cancelled = true }
  }, [])

  const groups = [
    { value: 'github', label: 'GitHub', items: repos.filter((r) => r.provider === 'github').map((r) => r.fullName) },
    { value: 'gitlab', label: 'GitLab', items: repos.filter((r) => r.provider === 'gitlab').map((r) => r.fullName) },
  ].filter((g) => g.items.length > 0)

  const selectedName = repos.find((r) => r.url === repoUrl)?.fullName ?? null

  useEffect(() => {
    if (!checking) return
    setRevealed(0)
    const timers = STEPS.map((_, i) => setTimeout(() => setRevealed(i + 1), (i + 1) * 350))
    return () => timers.forEach(clearTimeout)
  }, [checking])

  async function runCheck(overrideToken?: string) {
    setChecking(true)
    setCheckError(null)
    setCheck(null)
    try {
      const result = await api.checkRepo({
        repoUrl,
        token: overrideToken?.trim() || token.trim() || undefined,
      })
      setCheck(result)
      setRevealed(STEPS.length)
    } catch (e: any) {
      setCheckError(e?.message || 'ตรวจสอบความพร้อมไม่สำเร็จ')
      setRevealed(STEPS.length)
    } finally {
      setChecking(false)
    }
  }

  async function startScan() {
    setPending(true)
    try {
      const { scan } = await api.createScan({
        repoUrl,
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
    <>
      <form onSubmit={(event) => { event.preventDefault(); setDialogOpen(true); runCheck() }}>
        <Card>
          <CardHeader>
            <CardTitle>รายละเอียดการสแกน</CardTitle>
            <CardDescription>เลือก repository จากบัญชีที่เชื่อมไว้ หรือวาง URL แล้วกดตรวจสอบก่อนเริ่มสแกน</CardDescription>
          </CardHeader>

          <CardContent>
            <FieldGroup>
              {loadingRepos ? (
                <Field>
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-3 w-2/3" />
                </Field>
              ) : groups.length > 0 ? (
                <Field>
                  <FieldLabel htmlFor="repoPicker">Repository ที่เชื่อมไว้</FieldLabel>
                  <Combobox
                    items={groups}
                    value={selectedName}
                    itemToStringValue={(item: any) => (typeof item === 'string' ? item : item?.value ?? '')}
                    onValueChange={(value) => {
                      const found = repos.find((r) => r.fullName === value)
                      if (found) setRepoUrl(found.url)
                    }}
                  >
                    <ComboboxInput
                      id="repoPicker"
                      placeholder="ค้นหา repository…"
                      autoComplete="off"
                    />
                    <ComboboxContent>
                      <ComboboxEmpty>ไม่พบ repository</ComboboxEmpty>
                      <ComboboxList>
                        {(group) => (
                          <ComboboxGroup key={group.value} items={group.items}>
                            <ComboboxLabel>{group.label}</ComboboxLabel>
                            <ComboboxCollection>
                              {(item: string) => (
                                <ComboboxItem key={item} value={item}>{item}</ComboboxItem>
                              )}
                            </ComboboxCollection>
                          </ComboboxGroup>
                        )}
                      </ComboboxList>
                    </ComboboxContent>
                  </Combobox>
                  <FieldDescription>แบ่งตาม provider ที่บัญชีที่เชื่อมไว้เข้าถึงได้</FieldDescription>
                </Field>
              ) : null}

              <Field>
                <FieldLabel htmlFor="repoUrl">หรือวาง Repository URL</FieldLabel>
                <InputGroup>
                  <InputGroupInput
                    id="repoUrl"
                    type="url"
                    required
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="https://github.com/owner/repo หรือ https://gitlab.com/group/repo"
                    value={repoUrl}
                    onChange={(e) => setRepoUrl(e.target.value)}
                  />
                </InputGroup>
                <FieldDescription>รองรับ GitHub, GitLab และ self-hosted (subgroup ได้)</FieldDescription>
              </Field>

              <Field>
                <FieldLabel htmlFor="ref">
                  Branch / Tag <span className="font-normal text-muted-foreground">ไม่บังคับ</span>
                </FieldLabel>
                <InputGroup>
                  <InputGroupInput
                    id="ref"
                    placeholder="main"
                    autoComplete="off"
                    spellCheck={false}
                    value={ref}
                    onChange={(e) => setRef(e.target.value)}
                  />
                </InputGroup>
              </Field>

              <FieldSet>
                <FieldLegend>ระดับการสแกน</FieldLegend>
                <ToggleGroup
                  value={[mode]}
                  onValueChange={(value) => { if (value[0]) setMode(value[0] as Mode) }}
                  variant="outline"
                  spacing={2}
                  className="grid w-full grid-cols-1 sm:grid-cols-3"
                >
                  {MODES.map((m) => (
                    <ToggleGroupItem key={m.id} value={m.id} className="h-auto flex-col items-start gap-1 px-3 py-2.5">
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
                  <InputGroup>
                    <InputGroupInput
                      id="dockerfile"
                      placeholder="Dockerfile"
                      autoComplete="off"
                      spellCheck={false}
                      value={dockerfile}
                      onChange={(e) => setDockerfile(e.target.value)}
                    />
                  </InputGroup>
                  <FieldDescription>ปล่อยว่างเพื่อตรวจหาอัตโนมัติ</FieldDescription>
                </Field>
              ) : null}
            </FieldGroup>
          </CardContent>

          <CardFooter className="flex-wrap gap-3">
            <Button type="submit" disabled={!repoUrl.trim()}>
              <ScanSearch data-icon="inline-start" aria-hidden="true" />
              ตรวจสอบและเริ่มสแกน
            </Button>
            <span className="text-xs text-muted-foreground">ระบบจะเช็คความพร้อมก่อนเริ่มสแกน</span>
          </CardFooter>
        </Card>
      </form>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[85dvh] w-[calc(100%-1.5rem)] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>ตรวจสอบความพร้อมของ repository</DialogTitle>
            <DialogDescription className="break-all font-mono">{repoUrl}</DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-2 py-2">
            {STEPS.map((key, i) => {
              const value = revealed > i ? check?.checks[key] : undefined
              return (
                <div key={key} className="flex min-w-0 items-center justify-between gap-3 rounded-md border p-3">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-sm font-medium">{CHECK_LABELS[key]}</span>
                    <span className="break-words text-xs text-muted-foreground">
                      {checking && !value ? 'กำลังตรวจสอบ…' : value?.message ?? ''}
                    </span>
                  </div>
                  {value ? (
                    <Badge variant={STATUS_STYLE[value.status].variant} className="shrink-0">
                      {STATUS_STYLE[value.status].label}
                    </Badge>
                  ) : checking ? (
                    <Spinner className="size-4 shrink-0 text-muted-foreground" />
                  ) : (
                    <Badge variant="outline" className="shrink-0">รอ</Badge>
                  )}
                </div>
              )
            })}

            {checkError ? <p className="text-sm text-destructive">{checkError}</p> : null}

            {check?.needsAuth ? (
              <div className="flex flex-col gap-3 rounded-md border border-dashed p-3">
                <div className="flex flex-col gap-1">
                  <span className="text-sm font-medium">ต้องยืนยันตัวตนก่อนสแกน</span>
                  <span className="text-xs text-muted-foreground">
                    {check.oauth
                      ? `เชื่อมต่อ ${check.oauth.host} ด้วย OAuth หรือใส่ Personal Access Token`
                      : 'เชื่อมต่อบัญชี Git หรือใส่ Personal Access Token'}
                  </span>
                </div>
                {check.oauth ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="w-fit"
                    onClick={() => { window.location.href = check.oauth!.url }}
                  >
                    {check.oauth.provider === 'gitlab'
                      ? <GitlabIcon data-icon="inline-start" />
                      : <GithubIcon data-icon="inline-start" />}
                    OAuth ด้วย {check.oauth.provider === 'gitlab' ? 'GitLab' : 'GitHub'}
                  </Button>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <InputGroup className="min-w-[14rem] flex-1">
                    <InputGroupInput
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
                  <Button type="button" variant="secondary" onClick={() => runCheck(token)} disabled={!token.trim() || checking}>
                    ตรวจใหม่
                  </Button>
                </div>
              </div>
            ) : null}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
              ยกเลิก
            </Button>
            <Button type="button" onClick={startScan} disabled={!check?.ready || pending}>
              {pending ? <Spinner data-icon="inline-start" /> : <ScanSearch data-icon="inline-start" aria-hidden="true" />}
              เริ่มสแกน
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
