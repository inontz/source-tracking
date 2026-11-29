import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { SeverityBadge } from '@/components/severity'

const LINES = [
  { severity: 'critical', path: 'config/deploy.yml:14', text: 'AWS Access Key ถูก hardcode' },
  { severity: 'high', path: 'package.json', text: 'lodash@4.17.15 — Prototype Pollution' },
  { severity: 'high', path: 'src/db/users.ts:42', text: 'เสี่ยง SQL Injection' },
  { severity: 'medium', path: 'Dockerfile', text: 'Container รันด้วย root' },
  { severity: 'low', path: 'api/server.py:8', text: 'CORS อนุญาตทุก origin (*)' },
]

export function ScanTerminal() {
  return (
    <Card className="overflow-hidden font-mono text-xs shadow-2xl shadow-background">
      <CardHeader className="flex flex-row items-center justify-between gap-2 border-b px-4 py-2.5">
        <CardTitle className="font-mono text-xs font-normal text-muted-foreground">acme/payments-api · main</CardTitle>
        <Badge variant="secondary" className="text-primary">scan complete</Badge>
      </CardHeader>
      <CardContent className="p-0">
        <ol className="flex flex-col">
          {LINES.map((l, i) => (
            <li
              key={l.path}
              className="flex animate-in fade-in slide-in-from-left-2 flex-col gap-1 border-b border-border/60 px-4 py-3 fill-mode-both last:border-0 sm:flex-row sm:items-center sm:gap-3"
              style={{ animationDelay: `${i * 120}ms`, animationDuration: '400ms' }}
            >
              <SeverityBadge severity={l.severity} />
              <span className="flex-1 font-sans text-sm text-foreground">{l.text}</span>
              <span className="text-muted-foreground">{l.path}</span>
            </li>
          ))}
        </ol>
      </CardContent>
      <CardFooter className="flex items-center justify-between border-t bg-muted/30 px-4 py-3">
        <span className="text-muted-foreground">Security score</span>
        <span className="text-lg font-semibold text-destructive">41 / 100 · D</span>
      </CardFooter>
    </Card>
  )
}
