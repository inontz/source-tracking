import Link from 'next/link'
import { Activity, ChevronRight, GitBranch, Globe, Plus, Search, ShieldAlert } from 'lucide-react'
import { Badge } from '@/components/ui/confluence/badge'
import {
  Card as ConfluenceCard, CardContent, CardHeader,
} from '@/components/ui/confluence/card'
import { EmptyState } from '@/components/ui/confluence/empty-state'
import { LinkButton } from '@/components/ui/confluence/link-button'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { listScans, dashboardStats } from '@/lib/store'
import { scoreColor, timeAgo } from '@/lib/ui-helpers'

export const dynamic = 'force-dynamic'

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>
}) {
  const { q } = await searchParams
  const search = (q ?? '').trim().toLowerCase().slice(0, 100)

  const scans = listScans({ limit: 50 })
  const recent = scans.slice(0, 8)
  const projects = search
    ? scans.filter((s) => `${s.owner}/${s.name}`.toLowerCase().includes(search))
    : scans

  const stats = dashboardStats()

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Repositories</h1>
          <p className="text-sm text-muted-foreground">
            เลือก repository เพื่อดูผลสแกน หรือเริ่มสแกนใหม่
          </p>
        </div>
        <LinkButton href="/new" icon={<Plus />}>สแกนใหม่</LinkButton>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <ConfluenceCard>
          <CardHeader title="การสแกนทั้งหมด" action={<Activity className="size-4 text-muted-foreground" />} />
          <CardContent>
            <p className="font-mono text-3xl font-semibold tabular-nums">{stats.totals.scans}</p>
          </CardContent>
        </ConfluenceCard>
        <ConfluenceCard>
          <CardHeader title="ช่องโหว่วิกฤต" action={<ShieldAlert className="size-4 text-destructive" />} />
          <CardContent>
            <p className="font-mono text-3xl font-semibold tabular-nums text-destructive">
              {stats.bySeverity.critical}
            </p>
          </CardContent>
        </ConfluenceCard>
        <ConfluenceCard>
          <CardHeader title="คะแนนเฉลี่ย" action={<Badge tone="neutral">/ 100</Badge>} />
          <CardContent>
            <p className="font-mono text-3xl font-semibold tabular-nums">{stats.avgScore ?? '—'}</p>
          </CardContent>
        </ConfluenceCard>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
        <section aria-labelledby="projects-heading" className="flex min-w-0 flex-col gap-4">
          <form method="get" role="search">
            <InputGroup>
              <InputGroupInput
                id="q"
                name="q"
                defaultValue={search}
                placeholder="ค้นหา repository…"
                aria-label="ค้นหา repository"
              />
              <InputGroupAddon>
                <Search aria-hidden="true" />
              </InputGroupAddon>
            </InputGroup>
          </form>

          {projects.length === 0 ? (
            <ConfluenceCard>
              <EmptyState
                title={search ? 'ไม่พบ repository ที่ตรงกัน' : 'ยังไม่มี repository'}
                text={search ? 'ลองใช้คำค้นอื่น' : 'เริ่มสแกนรายการแรกได้เลย'}
                action={<LinkButton href="/new" size="sm">สแกนใหม่</LinkButton>}
              />
            </ConfluenceCard>
          ) : (
            <ConfluenceCard>
              <CardContent className="p-0">
                <ul className="flex flex-col divide-y">
                  {projects.map((p) => (
                    <li key={p.id} className="flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-accent/50">
                      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                        <Link
                          href={`/scans/${p.id}`}
                          className="flex items-center gap-2 truncate font-mono text-sm font-medium hover:text-primary"
                        >
                          <Globe className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                          <span className="truncate">{p.owner}/{p.name}</span>
                        </Link>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          {p.commit_sha ? (
                            <span className="flex items-center gap-1 font-mono">
                              <GitBranch className="size-3" aria-hidden="true" />
                              {p.commit_sha.slice(0, 7)}
                            </span>
                          ) : null}
                          <Badge tone="neutral">{p.options?.mode || 'standard'}</Badge>
                          <span>อัปเดต {timeAgo(p.finished_at || p.created_at)}</span>
                        </div>
                      </div>
                      <Link
                        href={`/scans/${p.id}`}
                        aria-label={`ดูผล ${p.owner}/${p.name}`}
                        className="text-muted-foreground hover:text-foreground"
                      >
                        <ChevronRight className="size-4" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </ConfluenceCard>
          )}
        </section>

        <aside aria-labelledby="recent-heading" className="flex min-w-0 flex-col gap-4">
          <h2 id="recent-heading" className="font-mono text-xs uppercase tracking-widest text-muted-foreground lg:mt-2">
            การสแกนล่าสุด
          </h2>

          {recent.length === 0 ? (
            <ConfluenceCard>
              <EmptyState
                title="ยังไม่มีผลการสแกน"
                text="เลือก repository แล้วกด สแกน เพื่อเริ่มต้น"
                bare
              />
            </ConfluenceCard>
          ) : (
            <ConfluenceCard>
              <CardContent className="p-0">
                <ul className="flex flex-col divide-y">
                  {recent.map((s) => (
                    <li key={s.id}>
                      <Link
                        href={`/scans/${s.id}`}
                        className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/50"
                      >
                        <span
                          className="w-8 shrink-0 font-mono text-xl font-semibold tabular-nums"
                          style={{ color: scoreColor(s.score) }}
                        >
                          {s.score ?? '—'}
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col gap-1">
                          <span className="truncate font-mono text-xs">{s.owner}/{s.name}</span>
                          <span className="text-xs text-muted-foreground">{timeAgo(s.created_at)}</span>
                        </span>
                        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </ConfluenceCard>
          )}
        </aside>
      </div>
    </div>
  )
}
