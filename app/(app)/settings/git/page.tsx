import { CredentialsManager } from '@/components/credentials-manager'

export const dynamic = 'force-dynamic'

export default function SettingsGitPage() {
  return (
    <div className="mx-auto w-full max-w-5xl">
      <CredentialsManager />
    </div>
  )
}
