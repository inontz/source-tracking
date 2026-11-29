import { redirect } from 'next/navigation'
import { Brand } from '@/components/brand'
import { SignInButton } from '@/components/sign-in-button'
import { ScanTerminal } from '@/components/scan-terminal'
import { getSession } from '@/lib/session'

const CHECKS = [
  {
    title: 'Secret ที่รั่วไหล',
    body: 'AWS key, GitLab/GitHub token, private key, connection string และไฟล์ .env ที่เผลอ commit',
  },
  {
    title: 'Dependency ที่มีช่องโหว่',
    body: 'ตรวจ lockfile และ manifest กับฐานข้อมูลช่องโหว่ พร้อมแนะนำเวอร์ชันที่แก้ไขแล้ว',
  },
  {
    title: 'โค้ดที่เสี่ยง',
    body: 'SQL injection, command injection, eval(), XSS, การปิด TLS verification และ hash ที่อ่อนแอ',
  },
  {
    title: 'Container ที่ไม่ปลอดภัย',
    body: 'build image จริงแล้วตรวจ base image, package ที่มี CVE และการรันด้วย root',
  },
]

export default async function HomePage() {
  const session = await getSession()
  if (session?.user) redirect('/dashboard')

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-4">
        <Brand />
        <SignInButton size="default" />
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-16 px-4 py-12 md:py-20">
        <section className="grid items-center gap-10 lg:grid-cols-2">
          <div className="flex flex-col gap-6">
            <p className="font-mono text-xs uppercase tracking-widest text-primary">Repository security scanner</p>
            <h1 className="text-balance text-4xl font-semibold leading-tight md:text-5xl">
              หาช่องโหว่ใน repo ก่อนที่คนอื่นจะเจอ
            </h1>
            <p className="max-w-lg text-pretty leading-relaxed text-muted-foreground">
              เชื่อมต่อบัญชี Git ผ่าน OAuth เลือก repository แล้ว Bastion จะไล่ตรวจ secret,
              dependency, โค้ด และการตั้งค่า พร้อมสรุปคะแนนความปลอดภัยและวิธีแก้ไขทีละรายการ
            </p>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <SignInButton provider="gitlab" />
              <SignInButton provider="github" size="default" />
            </div>
            <p className="text-sm text-muted-foreground">ขอสิทธิ์อ่านอย่างเดียว (read-only scope)</p>
          </div>
          <ScanTerminal />
        </section>

        <section aria-labelledby="checks-heading" className="flex flex-col gap-6">
          <h2 id="checks-heading" className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
            สิ่งที่ตรวจสอบ
          </h2>
          <ul className="grid gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-2 lg:grid-cols-4">
            {CHECKS.map((c) => (
              <li key={c.title} className="flex flex-col gap-2 bg-background p-5">
                <h3 className="font-medium">{c.title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{c.body}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="mx-auto w-full max-w-6xl px-4 py-6 text-xs text-muted-foreground">
        Bastion ไม่เก็บซอร์สโค้ดของคุณ — เก็บเฉพาะผลการสแกนและตำแหน่งที่พบปัญหา
      </footer>
    </div>
  )
}
