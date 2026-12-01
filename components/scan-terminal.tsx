import { SeverityBadge } from '@/components/severity'
import { Badge as ConfluenceBadge } from '@/components/ui/confluence/badge'
import {
  Card as ConfluenceCard, CardContent, CardFooter, CardHeader,
} from '@/components/ui/confluence/card'

const LINES = [
  { severity: 'critical', path: 'config/deploy.yml:14', text: 'AWS Access Key ถูก hardcode' },
  { severity: 'high', path: 'package.json', text: 'lodash@4.17.15 — Prototype Pollution' },
  { severity: 'high', path: 'src/db/users.ts:42', text: 'เสี่ยง SQL Injection' },
  { severity: 'medium', path: 'Dockerfile', text: 'Container รันด้วย root' },
  { severity: 'low', path: 'api/server.py:8', text: 'CORS อนุญาตทุก origin (*)' },
]

export function ScanTerminal() {
  return (
    <ConfluenceCard>
      <CardHeader
        title="acme/payments-api · main"
        action={<ConfluenceBadge tone="success" dot>scan complete</ConfluenceBadge>}
      />
      <CardContent className="p-0">
        <ol className="flex flex-col">
          {LINES.map((l, i) => (
            <li
              key={l.path}
              className="flex animate-in fade-in slide-in-from-left-2 flex-col gap-1 border-b border-border/60 px-4 py-3 fill-mode-both last:border-0 sm:flex-row sm:items-center sm:gap-3"
              style={{ animationDelay: `${i * 120}ms`, animationDuration: '400ms' }}
            >
              <SeverityBadge severity={l.severity} />
              <span className="flex-1 text-sm text-foreground">{l.text}</span>
              <span className="font-mono text-xs text-muted-foreground">{l.path}</span>
            </li>
          ))}
        </ol>
      </CardContent>
      <CardFooter className="flex items-center justify-between border-t px-4 py-3">
        <span className="text-xs text-muted-foreground">Security score</span>
        <span className="font-mono text-lg font-semibold text-destructive">41 / 100 · D</span>
      </CardFooter>
    </ConfluenceCard>
  )
}
