'use client'

import { use, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, ExternalLink, FileCode2, Loader2, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { SeverityBadge, SeverityBar, scoreGrade, scoreTone } from '@/components/severity'
import { Button } from '@/components/ui/button'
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
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const [{ scan: fresh }, found] = await Promise.all([
          api.scan(id),
          api.findings(id, { limit: 500 }),
        ])
        if (cancelled) return
        setScan(fresh)
        setFindings(found.findings)
      } catch (e: any) {
        if (!cancelled) setError(e?.message || 'โหลดผลการสแกนไม่สำเร็จ')
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [id])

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
        <Button asChild variant="outline">
          <Link href="/dashboard">กลับแดชบอร์ด</Link>
        </Button>
      </div>
    )
  }

  if (!scan) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  const stats = scan.stats
  const counts = {
    critical: stats?.bySeverity.critical ?? 0,
    high: stats?.bySeverity.high ?? 0,
    medium: stats?.bySeverity.medium ?? 0,
    low: stats?.bySeverity.low ?? 0,
    unknown: stats?.bySeverity.unknown ?? 0,
  }
  const score = scan.score ?? 0
  const repo = stats?.repo ?? null

  const byCategory = (value: string) =>
    value === 'all' ? findings : findings.filter((f) => f.category === value)

  return (
    <div className="flex w-full flex-col gap-8">
      <div className="flex items-center justify-between gap-4">
        <Button asChild variant="ghost" size="sm" className="gap-1.5">
          <Link href="/dashboard"><ArrowLeft className="size-4" />กลับแดชบอร์ด</Link>
        </Button>
        <Button variant="ghost" size="sm" onClick={handleDelete} className="gap-1.5 text-muted-foreground">
          <Trash2 className="size-4" aria-hidden="true" />
          ลบผลสแกน
        </Button>
      </div>
        <section className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <a
              href={scan.repo_url}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 font-mono text-sm text-primary hover:underline"
            >
              {scan.owner}/{scan.name}
              <ExternalLink className="size-3" aria-hidden="true" />
            </a>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span>{scan.provider}</span>
              {scan.commit_sha ? <span className="font-mono">{scan.commit_sha.slice(0, 7)}</span> : null}
              <span>{scan.options?.mode || 'standard'} mode</span>
              <span>สแกน {timeAgo(scan.finished_at || scan.created_at)}</span>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
            <div className="flex items-center gap-3 rounded-lg border bg-card px-5 py-4">
              <span className={cn('font-mono text-4xl font-semibold tabular-nums', scoreTone(score))}>
                {scoreGrade(score)}
              </span>
              <div className="flex flex-col">
                <span className="text-sm font-medium">Security score</span>
                <span className="text-xs text-muted-foreground">{score} / 100</span>
              </div>
            </div>

            <div className="flex flex-col gap-2 rounded-lg border bg-card px-5 py-4">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-mono uppercase tracking-widest">Findings</span>
                <span className="tabular-nums">{findings.length}</span>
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
            </div>
          </div>
        </section>

        {repo ? (
          <section className="flex flex-col gap-3">
            <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Repository</h2>
            <div className="flex flex-col gap-4 rounded-lg border bg-card p-5">
              {repo.languages.length > 0 ? (
                <div className="flex flex-col gap-2">
                  {repo.languages.slice(0, 5).map((l) => (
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

              {(repo.runtimes.length > 0 || repo.tooling.length > 0 || repo.manifests.length > 0) ? (
                <div className="flex flex-wrap gap-2">
                  {repo.runtimes.map((r) => (
                    <span key={r.name} className="rounded border px-2 py-0.5 font-mono text-xs">
                      {r.name} {r.version}
                    </span>
                  ))}
                  {repo.tooling.slice(0, 4).map((t) => (
                    <span key={t.name} className="rounded border px-2 py-0.5 font-mono text-xs text-muted-foreground">
                      {t.name}{t.version ? ` ${t.version}` : ''}
                    </span>
                  ))}
                  {repo.manifests.map((m) => (
                    <span key={m} className="rounded border border-dashed px-2 py-0.5 font-mono text-xs text-muted-foreground">
                      {m}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          </section>
        ) : null}

        <section className="flex flex-col gap-4">
          <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground">สิ่งที่พบ</h2>
          <Tabs defaultValue="all">
            <TabsList>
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
                    <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
                      ไม่พบข้อพบในหมวดนี้
                    </div>
                  ) : (
                    <ul className="flex flex-col gap-2">
                      {items.map((f) => (
                        <FindingItem key={f.id} finding={f} repoUrl={scan.repo_url} sha={scan.commit_sha} />
                      ))}
                    </ul>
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
    <li>
      <details className="group rounded-lg border bg-card open:border-primary/30">
        <summary className="flex cursor-pointer list-none items-start gap-3 p-4 [&::-webkit-details-marker]:hidden">
          <SeverityBadge severity={f.severity} className="mt-0.5 w-16 justify-center" />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-pretty font-medium leading-snug">{f.title}</span>
            {f.file ? (
              <span className="flex items-center gap-1 truncate font-mono text-xs text-muted-foreground">
                <FileCode2 className="size-3 shrink-0" aria-hidden="true" />
                {f.file}
                {f.line ? `:${f.line}` : ''}
              </span>
            ) : null}
          </div>
        </summary>
        <div className="flex flex-col gap-4 border-t px-4 py-4 text-sm">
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
      </details>
    </li>
  )
}
