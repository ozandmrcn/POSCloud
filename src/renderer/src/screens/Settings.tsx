import { ArrowLeft } from 'lucide-react'
import { useEffect, useState } from 'react'
import { isLanguage, translate, type Language, type MessageKey } from '../../../shared/i18n'
import type { DeviceInfo, UpdateState } from '../../../shared/ipc'
import { Button } from '../components/Button'
import { Card } from '../components/Card'
import { Select } from '../components/Select'
import { Switch } from '../components/Switch'

const updateMessages: Record<UpdateState, MessageKey> = {
  up_to_date: 'updateUpToDate',
  downloading: 'updateDownloading',
  ready: 'updateReady',
  unavailable: 'updateUnavailable',
}

interface SettingsProps {
  language: Language
  version: string
  onLanguageChange: (language: Language) => void
  onChangeBusiness: () => void
  onBack: () => void
  onShowTutorial?: () => void
}

export function Settings({
  language,
  version,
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
  const [update, setUpdate] = useState<UpdateState | null>(null)

  useEffect(() => {
    void window.posCloud.getAutoSend().then((result) => {
      if (result.ok) setAutoSend(result.enabled)
      else setAutoSendFailed(true)
    })
    void window.posCloud.getStartWithWindows().then(setStartWithWindows)
    void window.posCloud.getDeviceInfo().then(setDevice)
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
        {update ? (
          <p className="text-sm" role="status">
            {translate(language, updateMessages[update])}
          </p>
        ) : null}
        {update === 'ready' ? (
          <Button onClick={() => void window.posCloud.restartToUpdate()}>
            {translate(language, 'updateRestart')}
          </Button>
        ) : (
          <Button
            variant="secondary"
            onClick={() => void window.posCloud.checkForUpdates().then(setUpdate)}
          >
            {translate(language, 'checkUpdates')}
          </Button>
        )}
        {onShowTutorial ? (
          <Button variant="ghost" onClick={onShowTutorial}>
            {translate(language, 'showTutorial')}
          </Button>
        ) : null}
      </Card>
    </>
  )
}
