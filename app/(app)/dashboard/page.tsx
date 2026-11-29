import Link from 'next/link'
import { ChevronRight, GitBranch, Globe } from 'lucide-react'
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
    <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
        <section aria-labelledby="projects-heading" className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <h1 id="projects-heading" className="text-2xl font-semibold">
                Repositories
              </h1>
              <p className="text-sm text-muted-foreground">
                เลือก repository เพื่อดูผลสแกน หรือเริ่มสแกนใหม่
              </p>
            </div>
            <Link
              href="/new"
              className="rounded-lg border bg-card px-3 py-1.5 text-sm transition-colors hover:bg-accent"
            >
              สแกนใหม่
            </Link>
          </div>

          <form method="get" role="search" className="relative">
            <label htmlFor="q" className="sr-only">
              ค้นหา repository
            </label>
            <input
              id="q"
              name="q"
              defaultValue={search}
              placeholder="ค้นหา repository…"
              className="h-10 w-full rounded-lg border bg-input/30 px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
          </form>

          {projects.length === 0 ? (
            <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
              {search ? 'ไม่พบ repository ที่ตรงกัน' : 'ยังไม่มี repository — เริ่มสแกนรายการแรกได้เลย'}
            </div>
          ) : (
            <ul className="flex flex-col divide-y overflow-hidden rounded-lg border bg-card">
              {projects.map((p) => (
                <li key={p.id} className="flex items-center gap-4 px-4 py-3.5">
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Globe className="size-3.5" aria-hidden="true" />
                      <Link
                        href={`/scans/${p.id}`}
                        className="truncate font-mono text-sm text-foreground hover:text-primary hover:underline"
                      >
                        {p.owner}/{p.name}
                      </Link>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      {p.commit_sha ? (
                        <span className="flex items-center gap-1 font-mono">
                          <GitBranch className="size-3" aria-hidden="true" />
                          {p.commit_sha.slice(0, 7)}
                        </span>
                      ) : null}
                      <span>{p.options?.mode || 'standard'} mode</span>
                      <span>อัปเดต {timeAgo(p.finished_at || p.created_at)}</span>
                    </div>
                  </div>
                  <Link
                    href={`/scans/${p.id}`}
                    className="text-sm text-muted-foreground hover:text-foreground"
                  >
                    ดูผล
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside aria-labelledby="recent-heading" className="flex flex-col gap-4">
          <h2 id="recent-heading" className="font-mono text-xs uppercase tracking-widest text-muted-foreground lg:mt-2">
            การสแกนล่าสุด
          </h2>

          {recent.length === 0 ? (
            <div className="rounded-lg border border-dashed p-6 text-sm leading-relaxed text-muted-foreground">
              ยังไม่มีผลการสแกน เลือก repository แล้วกด สแกน เพื่อเริ่มต้น
            </div>
          ) : (
            <ul className="flex flex-col divide-y overflow-hidden rounded-lg border bg-card">
              {recent.map((s) => (
                <li key={s.id}>
                  <Link
                    href={`/scans/${s.id}`}
                    className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent"
                  >
                    <span
                      className="w-8 font-mono text-xl font-semibold tabular-nums"
                      style={{ color: scoreColor(s.score) }}
                    >
                      {s.score ?? '—'}
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="truncate font-mono text-xs">{s.owner}/{s.name}</span>
                      <span className="text-xs text-muted-foreground">{timeAgo(s.created_at)}</span>
                    </div>
                    <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-col gap-2 rounded-lg border bg-card p-4 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">การสแกนทั้งหมด</span>
              <span className="font-mono tabular-nums">{stats.totals.scans}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">ช่องโหว่วิกฤต</span>
              <span className="font-mono tabular-nums text-destructive">{stats.bySeverity.critical}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">คะแนนเฉลี่ย</span>
              <span className="font-mono tabular-nums">{stats.avgScore ?? '—'}</span>
            </div>
          </div>
        </aside>
    </div>
  )
}
