import { useEffect, useState } from 'react'
import type { ConnectionStatus } from '../../shared/connection-status'
import type { Language } from '../../shared/i18n'
import type { BusinessSummary, RecentPrint } from '../../shared/ipc'
import { BusinessPicker } from './screens/BusinessPicker'
import { Home } from './screens/Home'
import { Settings } from './screens/Settings'
import { SignIn } from './screens/SignIn'

export function App() {
  const [screen, setScreen] = useState<'signIn' | 'businessPicker' | 'home' | 'settings'>('signIn')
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

  // Screen readers and uppercase rules (i and İ) follow this attribute.
  useEffect(() => {
    if (language) document.documentElement.lang = language
  }, [language])

  if (!language) return null

  return (
    <main className="flex min-h-screen flex-col gap-4 p-4">
      {screen === 'signIn' ? (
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
          onOpenSettings={() => setScreen('settings')}
        />
      ) : (
        <Settings
          language={language}
          version={version}
          onLanguageChange={(next) => void window.posCloud.setLanguage(next).then(setLanguage)}
          onChangeBusiness={() => {
            setRevoked(false)
            setBusinesses([])
            setScreen('signIn')
          }}
          onBack={() => setScreen('home')}
        />
      )}
    </main>
  )
}
