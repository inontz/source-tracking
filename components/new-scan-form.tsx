'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Circle, CircleCheck, CircleX, Eye, EyeOff, LoaderCircle, Play, ScanSearch } from 'lucide-react'
import { toast } from 'sonner'
import { GithubIcon, GitlabIcon } from '@/components/brand'
import { Button } from '@/components/ui/confluence/button'
import {
  Card, CardContent, CardFooter, CardHeader,
} from '@/components/ui/confluence/card'
import {
  Combobox, ComboboxCollection, ComboboxContent, ComboboxEmpty, ComboboxGroup,
  ComboboxInput, ComboboxItem, ComboboxLabel, ComboboxList,
} from '@/components/ui/combobox'
import {
  Field, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSet,
} from '@/components/ui/field'
import {
  InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput,
} from '@/components/ui/input-group'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Trace, TraceDescription, TraceIcon, TraceLine, TraceTitle } from '@/components/ui/trace'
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

const CHECK_LABELS: Record<StepKey, string> = {
  reachable: 'ติดต่อ provider',
  authentication: 'ยืนยันตัวตน',
  permission: 'สิทธิ์เข้าถึง',
  visibility: 'Visibility',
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
    { value: 'github', label: 'GitHub', items: repos.filter((r) => r.provider === 'github').map((r) => ({ label: r.fullName, value: r.url })) },
    { value: 'gitlab', label: 'GitLab', items: repos.filter((r) => r.provider === 'gitlab').map((r) => ({ label: r.fullName, value: r.url })) },
  ].filter((g) => g.items.length > 0)

  useEffect(() => {
    if (!checking) return
    setRevealed(0)
    const timers = STEPS.map((_, i) => setTimeout(() => setRevealed(i + 1), (i + 1) * 350))
    return () => timers.forEach(clearTimeout)
  }, [checking])

  async function runCheck(overrideToken?: string) {
    if (!repoUrl.trim()) return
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

  const showTrace = checking || Boolean(check) || Boolean(checkError)

  return (
    <form onSubmit={(event) => { event.preventDefault(); runCheck() }}>
      <Card>
        <CardHeader
          title="รายละเอียดการสแกน"
          description="เลือก repository หรือวาง URL แล้วกด Enter เพื่อตรวจสอบความพร้อม"
        />
        <CardContent>
          <FieldGroup>
            {loadingRepos ? (
              <Field>
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-3 w-2/3" />
              </Field>
            ) : (
              <Field>
                <FieldLabel htmlFor="repoPicker">Repository</FieldLabel>
                <Combobox
                  items={groups}
                  itemToStringValue={(item: any) => (typeof item === 'string' ? item : item?.label ?? item?.value ?? '')}
                  onInputValueChange={(value) => {
                    const v = value.trim()
                    if (/^(https?:\/\/|git@|[a-z0-9.-]+\.[a-z]{2,}\/)/i.test(v)) setRepoUrl(v)
                  }}
                  onValueChange={(value: any) => {
                    const url = typeof value === 'string' ? value : value?.value
                    if (url) setRepoUrl(url)
                  }}
                >
                  <ComboboxInput
                    id="repoPicker"
                    placeholder="เลือก repository หรือวาง URL เช่น https://gitlab.com/group/repo"
                    autoComplete="off"
                    spellCheck={false}
                  />
                  <ComboboxContent>
                    <ComboboxEmpty>ไม่พบในรายการ — ใช้ URL ที่พิมพ์ได้เลย</ComboboxEmpty>
                    <ComboboxList>
                      {(group) => (
                        <ComboboxGroup key={group.value} items={group.items}>
                          <ComboboxLabel>{group.label}</ComboboxLabel>
                          <ComboboxCollection>
                            {(item: { label: string; value: string }) => (
                              <ComboboxItem key={item.value} value={item}>{item.label}</ComboboxItem>
                            )}
                          </ComboboxCollection>
                        </ComboboxGroup>
                      )}
                    </ComboboxList>
                  </ComboboxContent>
                </Combobox>
                <FieldDescription>
                  เลือกจากบัญชีที่เชื่อมไว้ หรือพิมพ์ URL ของ GitHub/GitLab/self-hosted แล้วกด Enter
                </FieldDescription>

                {showTrace ? (
                  <div className="mt-1 flex flex-col gap-2 rounded-lg border bg-muted/30 p-3">
                    {checking ? (
                      <span className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Spinner className="size-3" /> กำลังตรวจสอบ…
                      </span>
                    ) : null}
                    <Trace>
                      {STEPS.map((key, i) => {
                        const value = revealed > i ? check?.checks[key] : undefined
                        const done = Boolean(value)
                        const status = done
                          ? value!.status === 'fail'
                            ? 'error'
                            : value!.status === 'warn'
                              ? 'pending'
                              : undefined
                          : checking
                            ? 'running'
                            : 'pending'
                        const Icon = status === 'running'
                          ? LoaderCircle
                          : status === 'error'
                            ? CircleX
                            : done
                              ? CircleCheck
                              : Circle
                        return (
                          <TraceLine key={key} status={status as any} className="w-full flex-wrap">
                            <TraceIcon>
                              <Icon className={status === 'running' ? 'animate-spin' : undefined} />
                            </TraceIcon>
                            <TraceTitle className="flex-1">{CHECK_LABELS[key]}</TraceTitle>
                            <TraceDescription className="w-full pl-6 text-xs">
                              {value?.message ?? (checking ? 'กำลังตรวจสอบ…' : 'รอตรวจสอบ')}
                            </TraceDescription>
                          </TraceLine>
                        )
                      })}
                    </Trace>
                    {checkError ? <p className="text-xs text-destructive">{checkError}</p> : null}
                    {check?.ready ? (
                      <p className="flex items-center gap-1.5 text-xs text-sev-ok">
                        <CircleCheck className="size-3.5" /> พร้อมสแกน
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </Field>
            )}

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

            {check?.needsAuth ? (
              <div className="flex flex-col gap-3 rounded-md border border-dashed p-3">
                <div className="flex flex-col gap-1">
                  <span className="text-sm font-medium">ต้องยืนยันตัวตนก่อนสแกน</span>
                  <span className="text-xs text-muted-foreground">
                    {check.oauth
                      ? `เชื่อมต่อ ${check.oauth.host} ด้วย OAuth หรือใส่ Personal Access Token`
                      : 'เชื่อมต่อบัญชี Git หรือใส่ Personal Access Token'}
                  </span>
                  {check.credential ? (
                    <a href="/settings/git" className="text-xs text-primary hover:underline">
                      credential “{check.credential.name}” ใช้ไม่ได้ — ไปแก้ไขที่ Settings → Git
                    </a>
                  ) : null}
                </div>
                {check.oauth ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="w-fit"
                    icon={check.oauth.provider === 'gitlab' ? <GitlabIcon /> : <GithubIcon />}
                    onClick={() => { window.location.href = check.oauth!.url }}
                  >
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
          </FieldGroup>
        </CardContent>

        <CardFooter className="flex-wrap items-center gap-3">
          <Button type="submit" disabled={!repoUrl.trim()} loading={checking} icon={<ScanSearch />}>
            ตรวจสอบ
          </Button>
          {check?.ready ? (
            <Button type="button" variant="primary" onClick={startScan} loading={pending} icon={<Play />}>
              เริ่มสแกน
            </Button>
          ) : null}
          <span className="text-xs text-muted-foreground">
            {check?.ready ? 'พร้อมสแกน repository นี้' : 'กด Enter ในช่อง Repository เพื่อตรวจสอบ'}
          </span>
        </CardFooter>
      </Card>
    </form>
  )
}
