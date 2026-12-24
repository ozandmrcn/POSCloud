import { ArrowLeft } from 'lucide-react'
import { isLanguage, translate, type Language } from '../../../shared/i18n'
import { Button } from '../components/Button'
import { Card } from '../components/Card'
import { Select } from '../components/Select'

interface SettingsProps {
  language: Language
  version: string
  onLanguageChange: (language: Language) => void
  onBack: () => void
}

export function Settings({ language, version, onLanguageChange, onBack }: SettingsProps) {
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
      <p className="text-muted text-center text-sm">
        {translate(language, 'version', { version })}
      </p>
    </>
  )
}
