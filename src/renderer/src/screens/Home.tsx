import { Settings as SettingsIcon } from 'lucide-react'
import { translate, type Language } from '../../../shared/i18n'
import { Button } from '../components/Button'
import { Card } from '../components/Card'
import { StatusPill } from '../components/StatusPill'

interface HomeProps {
  language: Language
  onOpenSettings: () => void
}

export function Home({ language, onOpenSettings }: HomeProps) {
  return (
    <>
      <header className="flex items-center justify-between">
        <h1 className="text-2xl">{translate(language, 'appName')}</h1>
        <Button variant="ghost" onClick={onOpenSettings}>
          <SettingsIcon aria-hidden="true" className="size-5" />
          {translate(language, 'settings')}
        </Button>
      </header>
      <Card>
        <StatusPill tone="danger" label={translate(language, 'statusNotConnected')} />
      </Card>
    </>
  )
}
