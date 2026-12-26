import { useEffect, useState } from 'react'
import type { ConnectionStatus } from '../../shared/connection-status'
import type { Language } from '../../shared/i18n'
import type {
  BusinessSummary,
  RecentPrint,
  Station,
  StationsResult,
  UpdateState,
} from '../../shared/ipc'
import { BusinessPicker } from './screens/BusinessPicker'
import { Home } from './screens/Home'
import { StationScreen } from './screens/Station'
import { Settings } from './screens/Settings'
import { SignIn } from './screens/SignIn'
import { Tutorial } from './screens/Tutorial'

export function App() {
  const [screen, setScreen] = useState<
    'signIn' | 'businessPicker' | 'home' | 'station' | 'settings'
  >('signIn')
  const [language, setLanguage] = useState<Language | null>(null)
  const [version, setVersion] = useState('')
  const [businesses, setBusinesses] = useState<BusinessSummary[]>([])
  const [revoked, setRevoked] = useState(false)
  const [status, setStatus] = useState<ConnectionStatus>('connecting')

  useEffect(() => {
    const unsubscribe = window.posCloud.onDeviceRevoked(() => {
      setRevoked(true)
      setBusinesses([])
      setScreen('signIn')
    })
    void window.posCloud.getDeviceStatus().then((status) => {
      setRevoked(status.revoked)
      if (status.paired && !status.revoked) setScreen('home')
    })
    void window.posCloud.getLanguage().then(setLanguage)
    void window.posCloud.getAppInfo().then((info) => setVersion(info.version))
    return unsubscribe
  }, [])

  useEffect(() => {
    let alive = true
    void window.posCloud.getConnectionStatus().then((next) => {
      if (alive) setStatus(next)
    })
    const unsubscribe = window.posCloud.onConnectionStatusChanged((next) => {
      if (alive) setStatus(next)
    })
    return () => {
      alive = false
      unsubscribe()
    }
  }, [])

  const [prints, setPrints] = useState<RecentPrint[]>([])

  useEffect(() => {
    let alive = true
    const load = () =>
      void window.posCloud.getRecentPrints().then((next) => {
        if (alive) setPrints(next)
      })
    load()
    const unsubscribe = window.posCloud.onRecentPrintsChanged(load)
    return () => {
      alive = false
      unsubscribe()
    }
  }, [])

  const [update, setUpdate] = useState<UpdateState>({ status: 'idle' })

  useEffect(() => {
    let alive = true
    const apply = (next: UpdateState) => {
      if (alive) setUpdate(next)
    }
    void window.posCloud.getUpdateState().then(apply)
    const unsubscribe = window.posCloud.onUpdateStateChanged(apply)
    return () => {
      alive = false
      unsubscribe()
    }
  }, [])

  const [tutorial, setTutorial] = useState(false)
  const [businessName, setBusinessName] = useState<string>()

  useEffect(() => {
    void window.posCloud.isTutorialSeen().then((seen) => setTutorial(!seen))
  }, [])

  // Asked again after each pairing and reconnect, when the service can answer.
  useEffect(() => {
    if (screen !== 'home' || status !== 'connected') return
    void window.posCloud.getDeviceInfo().then((info) => setBusinessName(info?.businessName))
  }, [screen, status])

  const [stations, setStations] = useState<StationsResult | null>(null)
  const [station, setStation] = useState<Station | null>(null)

  // Read again on every return to Home: the web can change them at any time.
  useEffect(() => {
    if (screen !== 'home') return
    let alive = true
    void window.posCloud.getStations().then((next) => {
      if (alive) setStations(next)
    })
    return () => {
      alive = false
    }
  }, [screen, status])

  // Screen readers and uppercase rules (i and İ) follow this attribute.
  useEffect(() => {
    if (language) document.documentElement.lang = language
  }, [language])

  if (!language) return null

  return (
    <main className="flex min-h-screen flex-col gap-4 p-4">
      {tutorial ? (
        <Tutorial
          language={language}
          onDone={() => {
            setTutorial(false)
            void window.posCloud.markTutorialSeen()
          }}
        />
      ) : screen === 'signIn' ? (
        <SignIn
          language={language}
          notice={revoked ? 'deviceRevoked' : undefined}
          onSignedIn={(list) => {
            setRevoked(false)
            setBusinesses(list)
            setScreen('businessPicker')
          }}
        />
      ) : screen === 'businessPicker' ? (
        <BusinessPicker
          language={language}
          businesses={businesses}
          onPick={() => setScreen('home')}
        />
      ) : screen === 'home' ? (
        <Home
          language={language}
          status={status}
          prints={prints}
          businessName={businessName}
          stations={stations}
          update={update}
          onOpenStation={(next) => {
            setStation(next)
            setScreen('station')
          }}
          onOpenSettings={() => setScreen('settings')}
        />
      ) : screen === 'station' && station ? (
        <StationScreen language={language} station={station} onBack={() => setScreen('home')} />
      ) : (
        <Settings
          language={language}
          version={version}
          update={update}
          onLanguageChange={(next) => void window.posCloud.setLanguage(next).then(setLanguage)}
          onChangeBusiness={() => {
            setStations(null)
            setRevoked(false)
            setBusinesses([])
            setScreen('signIn')
          }}
          onBack={() => setScreen('home')}
          onShowTutorial={() => {
            setScreen('home')
            setTutorial(true)
          }}
        />
      )}
    </main>
  )
}
