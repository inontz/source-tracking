import Link from 'next/link'
import { ListChecks } from 'lucide-react'
import { listScans } from '@/lib/store'
import { scoreColor, timeAgo } from '@/lib/ui-helpers'
import { Badge } from '@/components/ui/confluence/badge'
import { Card as ConfluenceCard, CardContent } from '@/components/ui/confluence/card'
import { EmptyState } from '@/components/ui/confluence/empty-state'
import { LinkButton } from '@/components/ui/confluence/link-button'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'

export const dynamic = 'force-dynamic'

export default function ScansPage() {
  const scans = listScans({ limit: 100 })

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">ประวัติการสแกน</h1>
          <Badge tone="neutral">{scans.length}</Badge>
        </div>
        <LinkButton href="/new" size="sm">สแกนใหม่</LinkButton>
      </div>

      {scans.length === 0 ? (
        <ConfluenceCard>
          <EmptyState
            title="ยังไม่มีการสแกน"
            text="เริ่มตรวจความปลอดภัย repository แรกของคุณ"
            icon={<ListChecks />}
            action={<LinkButton href="/new">สแกนใหม่</LinkButton>}
          />
        </ConfluenceCard>
      ) : (
        <ConfluenceCard>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Repository</TableHead>
                  <TableHead>โหมด</TableHead>
                  <TableHead className="text-right">คะแนน</TableHead>
                  <TableHead className="text-right">ข้อพบ</TableHead>
                  <TableHead>เมื่อ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {scans.map((s) => (
                  <TableRow key={s.id} className="hover:bg-accent/50">
                    <TableCell>
                      <Link href={`/scans/${s.id}`} className="flex flex-col gap-1">
                        <span className="font-mono text-sm font-medium hover:text-primary">{s.owner}/{s.name}</span>
                        <span className="text-xs text-muted-foreground">
                          {s.provider}{s.commit_sha ? ` · ${s.commit_sha.slice(0, 7)}` : ''}
                        </span>
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Badge tone="neutral">{s.options?.mode || 'standard'}</Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">
                      <span style={{ color: scoreColor(s.score) }}>{s.score ?? '—'}</span>
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">
                      {s.stats?.total ?? '—'}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{timeAgo(s.created_at)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </ConfluenceCard>
      )}
    </div>
  )
}
