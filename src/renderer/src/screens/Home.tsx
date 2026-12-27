import { Settings as SettingsIcon } from 'lucide-react'
import {
  STATUS_TONES,
  statusMessageKey,
  type ConnectionStatus,
} from '../../../shared/connection-status'
import { translate, type Language } from '../../../shared/i18n'
import type { RecentPrint, Station, StationsResult, UpdateState } from '../../../shared/ipc'
import { Button } from '../components/Button'
import { Card } from '../components/Card'
import { RecentPrints } from '../components/RecentPrints'
import { StationList } from '../components/StationList'
import { StatusPill } from '../components/StatusPill'

interface HomeProps {
  language: Language
  status: ConnectionStatus
  prints?: RecentPrint[]
  businessName?: string
  stations?: StationsResult | null
  onOpenStation?: (station: Station) => void
  onOpenSettings: () => void
  update?: UpdateState
}

export function Home({
  language,
  status,
  prints = [],
  businessName,
  onOpenSettings,
  stations = null,
  onOpenStation = () => {},
  update,
}: HomeProps) {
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
        <StatusPill
          tone={STATUS_TONES[status]}
          label={
            status === 'connected' && businessName
              ? translate(language, 'connectedTo', { business: businessName })
              : translate(language, statusMessageKey(status))
          }
        />
      </Card>
      {update?.status === 'available' || update?.status === 'ready' ? (
        <Button variant="secondary" onClick={onOpenSettings}>
          {update.status === 'ready'
            ? translate(language, 'updateReady')
            : translate(language, 'updateAvailable', { version: update.version })}
        </Button>
      ) : null}
      <StationList language={language} result={stations} onOpen={onOpenStation} />
      <RecentPrints language={language} prints={prints} />
    </>
  )
}
