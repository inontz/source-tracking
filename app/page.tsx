import { redirect } from 'next/navigation'
import Link from 'next/link'
import { LogIn } from 'lucide-react'
import { Brand } from '@/components/brand'
import { ScanTerminal } from '@/components/scan-terminal'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { getSession } from '@/lib/session'

const STEPS = [
  {
    title: '1. เข้าสู่ระบบ',
    body: 'กดเข้าสู่ระบบ แล้วใช้บัญชีผู้ใช้หรือเชื่อมต่อบัญชี GitLab ในหน้าเดียว',
  },
  {
    title: '2. เลือก repository',
    body: 'ไปที่สแกนใหม่ ใส่ URL ของ GitHub หรือ GitLab แล้วเลือกระดับการสแกน',
  },
  {
    title: '3. ดูผลการสแกน',
    body: 'เปิดรายงานเพื่อดูคะแนน จำนวนข้อพบตามความรุนแรง และตำแหน่งไฟล์ที่ต้องแก้',
  },
]

export default async function HomePage() {
  const session = await getSession()
  if (session?.user) redirect('/dashboard')

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-4">
        <Brand />
        <Button render={<Link href="/login" />} nativeButton={false} size="sm">
          <LogIn data-icon="inline-start" aria-hidden="true" />
          เข้าสู่ระบบ
        </Button>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-4 py-12">
        <section aria-labelledby="how-heading" className="grid items-start gap-8 lg:grid-cols-2">
          <div className="flex flex-col gap-4">
            <h1 id="how-heading" className="text-2xl font-semibold tracking-tight">วิธีใช้</h1>
            <div className="flex flex-col gap-3">
              {STEPS.map((step) => (
                <Card key={step.title}>
                  <CardHeader className="pb-1">
                    <CardTitle className="text-base">{step.title}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm leading-relaxed text-muted-foreground">{step.body}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
          <ScanTerminal />
        </section>
      </main>
    </div>
  )
}
