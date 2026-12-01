import { RunnerSettingsForm } from '@/components/runner-settings-form'

export const dynamic = 'force-dynamic'

export default function SettingsRunnerPage() {
  return (
    <div className="mx-auto w-full max-w-3xl">
      <RunnerSettingsForm />
    </div>
  )
}
