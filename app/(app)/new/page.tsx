import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { NewScanForm } from '@/components/new-scan-form'
import { config } from '@/lib/config'

export default async function NewScanPage() {
  const oauthProviders = ([
    config.githubClientId && config.githubClientSecret ? 'github' : null,
    config.gitlabClientId && config.gitlabClientSecret ? 'gitlab' : null,
  ].filter(Boolean) as ('github' | 'gitlab')[])

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <div className="flex flex-col items-start gap-3">
          <Button
            render={<Link href="/dashboard" />}
            nativeButton={false}
            variant="ghost"
            size="sm"
            className="-ml-2 gap-1.5 text-muted-foreground"
          >
            <ArrowLeft aria-hidden="true" />
            กลับแดชบอร์ด
          </Button>
          <h1 className="text-2xl font-semibold">สแกน repository ใหม่</h1>
          <p className="text-sm text-muted-foreground">
            วาง URL ของ GitHub หรือ GitLab แล้วเลือกความลึกของการตรวจสอบ
          </p>
        </div>
        <NewScanForm oauthProviders={oauthProviders} />
    </div>
  )
}
