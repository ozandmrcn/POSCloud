import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { isLanguage, translate, type Language, type MessageKey } from '../../../shared/i18n'
import { Button } from '../components/Button'
import { Card } from '../components/Card'
import { Select } from '../components/Select'

interface SettingsProps {
  language: Language
  version: string
  onLanguageChange: (language: Language) => void
  onChangeBusiness: () => void
  onBack: () => void
}

export function Settings({
  language,
  version,
  onLanguageChange,
  onChangeBusiness,
  onBack,
}: SettingsProps) {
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
      <p className="text-muted text-center text-sm">
        {translate(language, 'version', { version })}
      </p>
    </>
  )
}
