import { ArrowLeft } from 'lucide-react'
import { useEffect, useState } from 'react'
import { isLanguage, translate, type Language, type MessageKey } from '../../../shared/i18n'
import type { DeviceInfo, UpdateState } from '../../../shared/ipc'
import { Button } from '../components/Button'
import { Card } from '../components/Card'
import { Select } from '../components/Select'
import { Switch } from '../components/Switch'
import { TvScreensCard } from '../components/TvScreensCard'
import { UpdateStatus } from '../components/UpdateStatus'

interface SettingsProps {
  language: Language
  version: string
  update: UpdateState
  onLanguageChange: (language: Language) => void
  onChangeBusiness: () => void
  onBack: () => void
  onShowTutorial?: () => void
}

export function Settings({
  language,
  version,
  update,
  onLanguageChange,
  onChangeBusiness,
  onBack,
  onShowTutorial,
}: SettingsProps) {
  // Null while unknown: the switch stays off and disabled until the service answers.
  const [autoSend, setAutoSend] = useState<boolean | null>(null)
  const [autoSendBusy, setAutoSendBusy] = useState(false)
  const [autoSendFailed, setAutoSendFailed] = useState(false)
  const [startWithWindows, setStartWithWindows] = useState(false)
  const [device, setDevice] = useState<DeviceInfo | null>(null)
  const [autoUpdate, setAutoUpdate] = useState(false)

  useEffect(() => {
    void window.posCloud.getAutoSend().then((result) => {
      if (result.ok) setAutoSend(result.enabled)
      else setAutoSendFailed(true)
    })
    void window.posCloud.getStartWithWindows().then(setStartWithWindows)
    void window.posCloud.getDeviceInfo().then(setDevice)
    void window.posCloud.getAutoUpdate().then(setAutoUpdate)
  }, [])

  async function handleAutoSend(enabled: boolean) {
    setAutoSendBusy(true)
    setAutoSendFailed(false)
    const result = await window.posCloud.setAutoSend(enabled)
    if (result.ok) setAutoSend(result.enabled)
    else setAutoSendFailed(true)
    setAutoSendBusy(false)
  }

  const [confirming, setConfirming] = useState(false)
  const [changing, setChanging] = useState(false)
  const [error, setError] = useState<MessageKey | null>(null)

  async function handleChangeBusiness() {
    setChanging(true)
    setError(null)
    try {
      const result = await window.posCloud.changeBusiness()
      if (result.ok) {
        onChangeBusiness()
        return
      }
      setError(result.error === 'no_internet' ? 'signInErrorNoInternet' : 'changeBusinessError')
    } catch {
      setError('changeBusinessError')
    } finally {
      setChanging(false)
    }
  }

  return (
    <>
      <header className="flex items-center justify-between">
        <h1 className="text-2xl">{translate(language, 'settings')}</h1>
        <Button variant="ghost" onClick={onBack}>
          <ArrowLeft aria-hidden="true" className="size-5" />
          {translate(language, 'back')}
        </Button>
      </header>
      <Card className="flex flex-col gap-2">
        <Switch
          label={translate(language, 'autoSend')}
          checked={autoSend ?? false}
          disabled={autoSend === null || autoSendBusy}
          onChange={(enabled) => void handleAutoSend(enabled)}
        />
        <p className="text-muted text-sm">{translate(language, 'autoSendHint')}</p>
        {autoSendFailed ? (
          <p className="text-danger text-sm" role="alert">
            {translate(language, 'autoSendError')}
          </p>
        ) : null}
      </Card>
      <Card>
        <Switch
          label={translate(language, 'startWithWindows')}
          checked={startWithWindows}
          onChange={(enabled) =>
            void window.posCloud.setStartWithWindows(enabled).then(setStartWithWindows)
          }
        />
      </Card>
      <TvScreensCard language={language} />
      <Card>
        <Select
          label={translate(language, 'language')}
          value={language}
          onChange={(event) => {
            if (isLanguage(event.target.value)) onLanguageChange(event.target.value)
          }}
        >
          <option value="tr">{translate(language, 'languageTurkish')}</option>
          <option value="en">{translate(language, 'languageEnglish')}</option>
        </Select>
      </Card>
      <Card className="flex flex-col gap-3">
        <h2 className="text-base font-semibold">{translate(language, 'changeBusiness')}</h2>
        {confirming ? (
          <>
            <p className="text-muted text-sm">{translate(language, 'changeBusinessConfirm')}</p>
            {error ? (
              <p className="text-danger text-sm" role="alert">
                {translate(language, error)}
              </p>
            ) : null}
            <div className="flex gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setConfirming(false)
                  setError(null)
                }}
                disabled={changing}
              >
                {translate(language, 'cancel')}
              </Button>
              <Button onClick={() => void handleChangeBusiness()} disabled={changing}>
                {translate(language, 'changeBusinessAction')}
              </Button>
            </div>
          </>
        ) : (
          <Button variant="secondary" onClick={() => setConfirming(true)}>
            {translate(language, 'changeBusinessAction')}
          </Button>
        )}
      </Card>
      <Card className="flex flex-col gap-2">
        {device ? (
          <p className="text-sm">
            {translate(language, 'pcName')}: {device.name} ({device.businessName})
          </p>
        ) : null}
        <p className="text-muted text-sm">{translate(language, 'version', { version })}</p>
        <Switch
          label={translate(language, 'autoUpdate')}
          checked={autoUpdate}
          onChange={(enabled) => void window.posCloud.setAutoUpdate(enabled).then(setAutoUpdate)}
        />
        <p className="text-muted text-sm">{translate(language, 'autoUpdateHint')}</p>
        <UpdateStatus
          language={language}
          state={update}
          onCheck={() => void window.posCloud.checkForUpdates()}
          onDownload={() => void window.posCloud.downloadUpdate()}
          onRestart={() => void window.posCloud.restartToUpdate()}
        />
        {onShowTutorial ? (
          <Button variant="ghost" onClick={onShowTutorial}>
            {translate(language, 'showTutorial')}
          </Button>
        ) : null}
      </Card>
    </>
  )
}
