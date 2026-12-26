import { useState } from 'react'
import type { BusinessSummary } from '../../../shared/ipc'
import { translate, type Language, type MessageKey } from '../../../shared/i18n'
import { Card } from '../components/Card'

interface BusinessPickerProps {
  language: Language
  businesses: BusinessSummary[]
  onPick: (businessId: string) => void
}

export function BusinessPicker({ language, businesses, onPick }: BusinessPickerProps) {
  const [pairing, setPairing] = useState(false)
  const [error, setError] = useState<MessageKey | null>(null)
  // Only the server knows the permissions; a refused business is greyed out after the try.
  const [refused, setRefused] = useState<readonly string[]>([])

  async function handlePick(businessId: string) {
    setPairing(true)
    setError(null)
    try {
      const result = await window.posCloud.pair(businessId)
      if (result.ok) {
        onPick(businessId)
      } else if (result.error === 'forbidden') {
        setRefused((list) => [...list, businessId])
      } else {
        setError(result.error === 'no_internet' ? 'signInErrorNoInternet' : 'pairError')
      }
    } catch {
      setError('pairError')
    } finally {
      setPairing(false)
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      <header className="flex flex-col gap-1 text-center">
        <h1 className="text-2xl">{translate(language, 'chooseBusiness')}</h1>
      </header>
      {error ? (
        <p className="text-danger text-center text-sm" role="alert">
          {translate(language, error)}
        </p>
      ) : null}
      <div className="flex flex-col gap-2">
        {businesses.map((business) => {
          const allowed = !refused.includes(business.businessId)
          return (
            <Card key={business.businessId}>
              <button
                type="button"
                disabled={!allowed || pairing}
                onClick={() => void handlePick(business.businessId)}
                className="w-full text-left disabled:opacity-50"
              >
                <span className="font-medium">{business.businessName}</span>
                {!allowed ? (
                  <p className="text-muted text-sm">
                    {translate(language, 'askOwnerPrinterPermission')}
                  </p>
                ) : null}
              </button>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
