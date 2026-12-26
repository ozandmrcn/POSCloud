import { useState, type FormEvent } from 'react'
import { translate, type Language, type MessageKey } from '../../../shared/i18n'
import type { LoginErrorCode } from '../../../shared/ipc'
import { Button } from '../components/Button'
import { Card } from '../components/Card'
import { Input } from '../components/Input'

interface SignInProps {
  language: Language
  notice?: MessageKey
  onSignedIn: (businesses: import('../../../shared/ipc').BusinessSummary[]) => void
}

const errorKeys: Record<LoginErrorCode, MessageKey> = {
  invalid_credentials: 'signInErrorInvalid',
  rate_limited: 'signInErrorRateLimited',
  no_internet: 'signInErrorNoInternet',
  unknown: 'signInErrorUnknown',
}

export function SignIn({ language, notice, onSignedIn }: SignInProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<MessageKey | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmedEmail = email.trim()
    if (!trimmedEmail || !password) {
      setError('signInErrorInvalid')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const result = await window.posCloud.login({ email: trimmedEmail, password })
      if (!result.ok) {
        setError(errorKeys[result.error])
        return
      }
      setPassword('')
      onSignedIn(result.businesses)
    } catch {
      setError('signInErrorUnknown')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex flex-1 flex-col justify-center gap-4">
      <header className="flex flex-col gap-1 text-center">
        <h1 className="text-2xl">{translate(language, 'appName')}</h1>
        <p className="text-muted text-sm">{translate(language, 'signInSubtitle')}</p>
      </header>
      {notice ? (
        <p className="text-danger text-center text-sm" role="alert">
          {translate(language, notice)}
        </p>
      ) : null}
      <Card>
        <form className="flex flex-col gap-4" onSubmit={(event) => void handleSubmit(event)}>
          <Input
            id="email"
            label={translate(language, 'email')}
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={submitting}
            required
          />
          <Input
            id="password"
            label={translate(language, 'password')}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={submitting}
            required
          />
          {error ? (
            <p className="text-danger text-sm" role="alert">
              {translate(language, error)}
            </p>
          ) : null}
          <Button type="submit" disabled={submitting}>
            {translate(language, submitting ? 'signingIn' : 'signIn')}
          </Button>
        </form>
      </Card>
    </div>
  )
}
