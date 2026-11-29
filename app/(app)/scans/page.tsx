import Link from 'next/link'
import { ListChecks } from 'lucide-react'
import { listScans } from '@/lib/store'
import { scoreColor, timeAgo } from '@/lib/ui-helpers'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription, EmptyContent,
} from '@/components/ui/empty'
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
          <Badge variant="secondary" className="font-mono">{scans.length}</Badge>
        </div>
        <Button render={<Link href="/new" />} nativeButton={false} size="sm">
          สแกนใหม่
        </Button>
      </div>

      {scans.length === 0 ? (
        <Card>
          <CardContent>
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ListChecks />
                </EmptyMedia>
                <EmptyTitle>ยังไม่มีการสแกน</EmptyTitle>
                <EmptyDescription>เริ่มตรวจความปลอดภัย repository แรกของคุณ</EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button render={<Link href="/new" />} nativeButton={false}>สแกนใหม่</Button>
              </EmptyContent>
            </Empty>
          </CardContent>
        </Card>
      ) : (
        <Card className="overflow-hidden">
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
                    <Badge variant="outline" className="font-mono">{s.options?.mode || 'standard'}</Badge>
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
        </Card>
      )}
    </div>
  )
}
