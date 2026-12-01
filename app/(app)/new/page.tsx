import { ArrowLeft } from 'lucide-react'
import { LinkButton } from '@/components/ui/confluence/link-button'
import { NewScanForm } from '@/components/new-scan-form'

export default async function NewScanPage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <div className="flex flex-col items-start gap-3">
          <LinkButton href="/dashboard" variant="ghost" size="sm" icon={<ArrowLeft />} className="-ml-2">
            กลับแดชบอร์ด
          </LinkButton>
          <h1 className="text-2xl font-semibold">สแกน repository ใหม่</h1>
          <p className="text-sm text-muted-foreground">
            วาง URL ของ GitHub หรือ GitLab แล้วเลือกความลึกของการตรวจสอบ
          </p>
        </div>
        <NewScanForm />
    </div>
  )
}
