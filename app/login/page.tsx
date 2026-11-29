import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { LoginForm } from '@/components/login-form'
import { Brand } from '@/components/brand'
import { Button } from '@/components/ui/button'
import { config } from '@/lib/config'
import { getSession } from '@/lib/session'

export default async function LoginPage() {
  const session = await getSession()
  if (session?.user) redirect('/dashboard')

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex h-14 w-full max-w-6xl items-center px-4">
        <Brand />
      </header>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-12">
        <Button
          render={<Link href="/" />}
          nativeButton={false}
          variant="ghost"
          size="sm"
          className="-ml-2 w-fit gap-1.5 text-muted-foreground"
        >
          <ArrowLeft data-icon="inline-start" aria-hidden="true" />
          กลับหน้าแรก
        </Button>
        <LoginForm gitlabEnabled={Boolean(config.gitlabClientId && config.gitlabClientSecret)} />
      </main>
    </div>
  )
}
