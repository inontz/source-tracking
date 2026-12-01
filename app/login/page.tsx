import { redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { LoginForm } from '@/components/login-form'
import { Brand } from '@/components/brand'
import { LinkButton } from '@/components/ui/confluence/link-button'
import { config } from '@/lib/config'
import { getSession } from '@/lib/session'
import { devBypassEnabled } from '@/lib/dev-auth'

export default async function LoginPage() {
  const session = await getSession()
  if (session?.user && !devBypassEnabled) redirect('/dashboard')

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex h-14 w-full max-w-6xl items-center px-4">
        <Brand />
      </header>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-12">
        <LinkButton href="/" variant="ghost" size="sm" icon={<ArrowLeft />} className="w-fit">
          กลับหน้าแรก
        </LinkButton>
        <LoginForm gitlabEnabled={Boolean(config.gitlabClientId && config.gitlabClientSecret)} />
      </main>
    </div>
  )
}
