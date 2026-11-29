import Link from 'next/link'
import { ListChecks } from 'lucide-react'
import { listScans } from '@/lib/store'
import { scoreColor, timeAgo } from '@/lib/ui-helpers'
import { SeverityBadge } from '@/components/severity'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'
import {
  Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription, EmptyContent,
} from '@/components/ui/empty'
import { Button } from '@/components/ui/button'

export const dynamic = 'force-dynamic'

export default function ScansPage() {
  const scans = listScans({ limit: 100 })

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">ประวัติการสแกน</h1>
        <p className="text-sm text-muted-foreground">ทั้งหมด {scans.length} รายการ</p>
      </div>

      {scans.length === 0 ? (
        <div className="rounded-lg border bg-card">
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ListChecks />
              </EmptyMedia>
              <EmptyTitle>ยังไม่มีการสแกน</EmptyTitle>
              <EmptyDescription>เริ่มตรวจความปลอดภัย repository แรกของคุณ</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button asChild><Link href="/new">สแกนใหม่</Link></Button>
            </EmptyContent>
          </Empty>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card">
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
                <TableRow key={s.id}>
                  <TableCell>
                    <Link href={`/scans/${s.id}`} className="flex flex-col">
                      <span className="font-mono text-sm">{s.owner}/{s.name}</span>
                      <span className="text-xs text-muted-foreground">
                        {s.provider}{s.commit_sha ? ` · ${s.commit_sha.slice(0, 7)}` : ''}
                      </span>
                    </Link>
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {s.options?.mode || 'standard'}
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
        </div>
      )}
    </div>
  )
}
