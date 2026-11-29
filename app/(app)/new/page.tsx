import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { NewScanForm } from '@/components/new-scan-form'

export default async function NewScanPage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <div className="flex flex-col gap-1">
          <BackToDashboard />
          <h1 className="text-2xl font-semibold">สแกน repository ใหม่</h1>
          <p className="text-sm text-muted-foreground">
            วาง URL ของ GitHub หรือ GitLab แล้วเลือกความลึกของการตรวจสอบ
          </p>
        </div>
        <NewScanForm />
    </div>
  )
}

function BackToDashboard() {
  return (
    <Link
      href="/dashboard"
      className="mb-1 flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="size-3.5" aria-hidden="true" />
      กลับแดชบอร์ด
    </Link>
  )
}
