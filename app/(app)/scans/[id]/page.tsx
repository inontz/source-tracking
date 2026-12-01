'use client'

import { use, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, ExternalLink, FileCode2, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { SeverityBadge, SeverityBar, scoreGrade, scoreTone } from '@/components/severity'
import {
  Accordion, AccordionContent, AccordionItem, AccordionTrigger,
} from '@/components/ui/accordion'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription,
} from '@/components/ui/empty'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { StatusBadge, type StatusTone } from '@/components/ui/status-badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { api } from '@/lib/api-client'
import { cn } from '@/lib/utils'
import { timeAgo } from '@/lib/ui-helpers'
import type { Finding, Scan } from '@/lib/types'

const CATEGORIES = [
  { value: 'all', label: 'ทั้งหมด' },
  { value: 'secret', label: 'Secrets' },
  { value: 'dependency', label: 'Dependencies' },
  { value: 'sast', label: 'Code' },
  { value: 'misconfig', label: 'Config' },
  { value: 'image', label: 'Container' },
] as const

const STATUS_LABEL: Record<string, string> = {
  queued: 'รอคิว', running: 'กำลังสแกน', completed: 'สแกนเสร็จ', failed: 'ล้มเหลว', cancelled: 'ยกเลิก',
}
const STATUS_TONE: Record<string, StatusTone> = {
  queued: 'neutral', running: 'info', completed: 'success', failed: 'danger', cancelled: 'neutral',
}

const STAGE_LABELS: Record<string, string> = {
  prepare: 'เตรียม checkout',
  secrets: 'ตรวจ secret',
  sast: 'วิเคราะห์โค้ด',
  dependencies: 'ตรวจ dependency',
  misconfig: 'ตรวจการตั้งค่า',
  build: 'build container',
  image: 'สแกน image',
}

function fileUrl(repoUrl: string, sha: string | null, file: string | null, line: number | null) {
  if (!file) return null
  const base = repoUrl.replace(/\.git$/, '')
  const ref = sha || 'HEAD'
  const path = file.split('/').map(encodeURIComponent).join('/')
  return `${base}/-/blob/${ref}/${path}${line ? `#L${line}` : ''}`
}

export default function ScanReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()

  const [scan, setScan] = useState<Scan | null>(null)
  const [findings, setFindings] = useState<Finding[]>([])
  const [events, setEvents] = useState<{ id: number; ts: string; message: string; level: string }[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const [{ scan: fresh }, found, log] = await Promise.all([
          api.scan(id),
          api.findings(id, { limit: 500 }),
          api.events(id),
        ])
        if (cancelled) return
        setScan(fresh)
        setFindings(found.findings)
        setEvents(log.events)
      } catch (e: any) {
        if (!cancelled) setError(e?.message || 'โหลดผลการสแกนไม่สำเร็จ')
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [id])

  // A scan runs in the background: follow the SSE stream and also poll as a
  // fallback so progress is visible even if the stream is buffered by a proxy.
  const active = scan?.status === 'queued' || scan?.status === 'running'
  useEffect(() => {
    if (!active) return
    let cancelled = false
    const refresh = async () => {
      try {
        const [{ scan: fresh }, found, log] = await Promise.all([
          api.scan(id),
          api.findings(id, { limit: 500 }),
          api.events(id),
        ])
        if (cancelled) return
        setScan(fresh)
        setFindings(found.findings)
        setEvents(log.events)
      } catch {
        /* transient — the next tick or SSE message will retry */
      }
    }
    const stream = new EventSource(`/api/scans/${id}/stream`)
    stream.onmessage = refresh
    const timer = setInterval(refresh, 2500)
    return () => {
      cancelled = true
      stream.close()
      clearInterval(timer)
    }
  }, [id, active])

  async function handleDelete() {
    try {
      await api.deleteScan(id)
      toast.success('ลบผลการสแกนแล้ว')
      router.push('/dashboard')
    } catch (e: any) {
      toast.error(e?.message || 'ลบไม่สำเร็จ')
    }
  }

  if (error) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col items-start gap-4 px-4 py-16">
        <h1 className="text-xl font-semibold">โหลดผลการสแกนไม่สำเร็จ</h1>
        <p className="text-sm text-muted-foreground">{error}</p>
        <Button render={<Link href="/dashboard" />} nativeButton={false} variant="outline">
          กลับแดชบอร์ด
        </Button>
      </div>
    )
  }

  if (!scan) {
    return (
      <div className="flex w-full flex-col gap-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  const stats = scan.stats
  // A running scan can have a partial `stats` object — never assume nested
  // shapes exist, otherwise the report page crashes mid-scan.
  const bySeverity = (stats?.bySeverity ?? {}) as Partial<Record<keyof typeof counts, number>>
  const counts = {
    critical: bySeverity.critical ?? 0,
    high: bySeverity.high ?? 0,
    medium: bySeverity.medium ?? 0,
    low: bySeverity.low ?? 0,
    unknown: bySeverity.unknown ?? 0,
  }
  const score = scan.score ?? 0
  const repo = stats?.repo ?? null
  const languages = Array.isArray(repo?.languages) ? repo.languages : []
  const runtimes = Array.isArray(repo?.runtimes) ? repo.runtimes : []
  const tooling = Array.isArray(repo?.tooling) ? repo.tooling : []
  const manifests = Array.isArray(repo?.manifests) ? repo.manifests : []

  const byCategory = (value: string) =>
    value === 'all' ? findings : findings.filter((f) => f.category === value)

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button render={<Link href="/dashboard" />} nativeButton={false} variant="ghost" size="sm" className="-ml-2 gap-1.5">
          <ArrowLeft data-icon="inline-start" aria-hidden="true" />
          กลับแดชบอร์ด
        </Button>
        <Button variant="ghost" size="sm" onClick={handleDelete} className="gap-1.5 text-muted-foreground">
          <Trash2 data-icon="inline-start" aria-hidden="true" />
          ลบผลสแกน
        </Button>
      </div>

      <section className="flex flex-col gap-3">
        <div className="flex flex-col gap-2">
          <a
            href={scan.repo_url}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1.5 font-mono text-sm font-medium text-primary hover:underline"
          >
            {scan.owner}/{scan.name}
            <ExternalLink className="size-3" aria-hidden="true" />
          </a>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Badge variant="secondary">{scan.provider}</Badge>
            {scan.commit_sha ? <Badge variant="outline" className="font-mono">{scan.commit_sha.slice(0, 7)}</Badge> : null}
            <Badge variant="outline" className="font-mono">{scan.options?.mode || 'standard'}</Badge>
            <StatusBadge
              tone={STATUS_TONE[scan.status] || 'neutral'}
              dot
              live={scan.status === 'running'}
            >
              {STATUS_LABEL[scan.status] || scan.status}
            </StatusBadge>
            <span>สแกน {timeAgo(scan.finished_at || scan.created_at)}</span>
          </div>
        </div>

        {scan.error ? (
          <Alert variant="destructive">
            <AlertTitle>การสแกนไม่สำเร็จ</AlertTitle>
            <AlertDescription className="break-words">{scan.error}</AlertDescription>
          </Alert>
        ) : null}

        {active ? (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm font-medium">
                <Spinner className="size-4" />
                กำลังสแกน · {STAGE_LABELS[scan.stage || ''] || scan.stage || 'เริ่มต้น'}
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <Progress value={scan.progress || 0} className="flex-1" />
                <span className="font-mono text-xs tabular-nums text-muted-foreground">{scan.progress ?? 0}%</span>
              </div>
              {events.length > 0 ? (
                <ul className="flex max-h-32 flex-col gap-1 overflow-y-auto font-mono text-xs text-muted-foreground">
                  {events.slice(-6).map((e) => (
                    <li key={e.id} className="truncate">· {e.message}</li>
                  ))}
                </ul>
              ) : null}
            </CardContent>
          </Card>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
          <Card>
            <CardContent className="flex items-center gap-4 px-5 py-4">
              <span className={cn('font-mono text-4xl font-semibold tabular-nums', scoreTone(score))}>
                {scoreGrade(score)}
              </span>
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-medium">Security score</span>
                <span className="font-mono text-xs text-muted-foreground">{score} / 100</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex flex-col gap-3 px-5 py-4">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-mono uppercase tracking-widest">Findings</span>
                <StatusBadge tone="neutral" count={findings.length} />
              </div>
              <SeverityBar counts={counts} />
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                {(['critical', 'high', 'medium', 'low'] as const).map((s) => (
                  <span key={s} className="flex items-center gap-1.5">
                    <SeverityBadge severity={s} />
                    <span className="font-mono tabular-nums">{counts[s]}</span>
                  </span>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {repo ? (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Repository</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {languages.length > 0 ? (
              <div className="flex flex-col gap-2">
                {languages.slice(0, 5).map((l) => (
                  <div key={l.name} className="grid grid-cols-[7rem_1fr_3rem] items-center gap-3 text-sm">
                    <span className="truncate text-muted-foreground">{l.name}</span>
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${l.percent}%` }} />
                    </div>
                    <span className="text-right font-mono text-xs tabular-nums">{l.percent}%</span>
                  </div>
                ))}
              </div>
            ) : null}

            {runtimes.length > 0 || tooling.length > 0 || manifests.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {runtimes.map((r) => (
                  <Badge key={r.name} variant="secondary" className="font-mono">
                    {r.name} {r.version}
                  </Badge>
                ))}
                {tooling.slice(0, 4).map((t) => (
                  <Badge key={t.name} variant="outline" className="font-mono text-muted-foreground">
                    {t.name}{t.version ? ` ${t.version}` : ''}
                  </Badge>
                ))}
                {manifests.map((m) => (
                  <Badge key={m} variant="outline" className="border-dashed font-mono text-muted-foreground">
                    {m}
                  </Badge>
                ))}
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {events.length > 0 && !active ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="font-mono text-xs uppercase tracking-widest text-muted-foreground">ลำดับการสแกน</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex max-h-56 flex-col gap-1.5 overflow-y-auto font-mono text-xs">
              {events.slice(-12).map((e) => (
                <li key={e.id} className="flex gap-2 break-words">
                  <span className={e.level === 'error' ? 'shrink-0 text-destructive' : 'shrink-0 text-muted-foreground'}>
                    {e.level === 'error' ? '✖' : '·'}
                  </span>
                  <span className={e.level === 'error' ? 'text-destructive' : 'text-muted-foreground'}>{e.message}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <section className="flex min-w-0 flex-col gap-4">
        <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground">สิ่งที่พบ</h2>
        <Tabs defaultValue="all">
          <TabsList className="flex max-w-full flex-nowrap overflow-x-auto">
            {CATEGORIES.map((c) => (
              <TabsTrigger key={c.value} value={c.value}>
                {c.label}
                <span className="ml-1.5 font-mono text-xs text-muted-foreground">
                  {byCategory(c.value).length}
                </span>
              </TabsTrigger>
            ))}
          </TabsList>

          {CATEGORIES.map((c) => {
            const items = byCategory(c.value)
            return (
              <TabsContent key={c.value} value={c.value} className="mt-4">
                {items.length === 0 ? (
                  <Card className="border-dashed">
                    <CardContent>
                      <Empty>
                        <EmptyHeader>
                          <EmptyMedia variant="icon">
                            <FileCode2 />
                          </EmptyMedia>
                          <EmptyTitle>
                            {stats ? 'ไม่พบข้อพบในหมวดนี้' : 'ยังไม่มีผลการสแกน'}
                          </EmptyTitle>
                          <EmptyDescription>
                            {stats
                              ? `หมวด ${c.label} ไม่มีรายการที่ต้องแก้ไข${scan.status === 'completed' ? ' — การสแกนเสร็จสมบูรณ์' : ''}`
                              : 'การสแกนยังไม่เสร็จหรือไม่สำเร็จ ดูรายละเอียดด้านบน'}
                          </EmptyDescription>
                        </EmptyHeader>
                      </Empty>
                    </CardContent>
                  </Card>
                ) : (
                  <Card>
                    <CardContent className="p-2">
                      <Accordion multiple>
                        {items.map((f) => (
                          <FindingItem key={f.id} finding={f} repoUrl={scan.repo_url} sha={scan.commit_sha} />
                        ))}
                      </Accordion>
                    </CardContent>
                  </Card>
                )}
              </TabsContent>
            )
          })}
        </Tabs>
      </section>
    </div>
  )
}

function FindingItem({ finding: f, repoUrl, sha }: { finding: Finding; repoUrl: string; sha: string | null }) {
  const href = fileUrl(repoUrl, sha, f.file, f.line)
  return (
    <AccordionItem value={f.id}>
      <AccordionTrigger className="items-start gap-3 px-3 py-3 hover:no-underline">
        <SeverityBadge severity={f.severity} className="mt-0.5" />
        <span className="flex min-w-0 flex-1 flex-col items-start gap-1 text-left">
          <span className="text-pretty font-medium leading-snug">{f.title}</span>
          {f.file ? (
            <span className="flex max-w-full items-center gap-1 truncate font-mono text-xs font-normal text-muted-foreground">
              <FileCode2 className="size-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{f.file}{f.line ? `:${f.line}` : ''}</span>
            </span>
          ) : null}
        </span>
      </AccordionTrigger>
      <AccordionContent className="px-3 pb-3">
        <div className="flex flex-col gap-3 border-t pt-3 text-sm">
          {f.description ? (
            <p className="whitespace-pre-line leading-relaxed text-muted-foreground">{f.description}</p>
          ) : null}
          {f.fixed_version ? (
            <div className="flex flex-col gap-1">
              <span className="font-mono text-[11px] uppercase tracking-widest text-primary">แก้ไขแล้วใน</span>
              <p className="font-mono text-sm">{f.fixed_version}</p>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-4 text-xs">
            {href ? (
              <a href={href} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-primary hover:underline">
                เปิดไฟล์ <ExternalLink className="size-3" aria-hidden="true" />
              </a>
            ) : null}
            {f.url ? (
              <a href={f.url} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-muted-foreground hover:text-foreground hover:underline">
                ข้อมูลอ้างอิง <ExternalLink className="size-3" aria-hidden="true" />
              </a>
            ) : null}
            {f.rule_id ? <span className="font-mono text-muted-foreground">{f.rule_id}</span> : null}
          </div>
        </div>
      </AccordionContent>
    </AccordionItem>
  )
}
