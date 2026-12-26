import type { BusinessSummary } from '../../../shared/ipc'
import type { Language } from '../../../shared/i18n'
import { translate } from '../../../shared/i18n'
import { Card } from '../components/Card'

interface BusinessPickerProps {
  language: Language
  businesses: BusinessSummary[]
  onPick: (businessId: string) => void
}

export function BusinessPicker({ language, businesses, onPick }: BusinessPickerProps) {
  return (
    <div className="flex flex-1 flex-col gap-4">
      <header className="flex flex-col gap-1 text-center">
        <h1 className="text-2xl">{translate(language, 'chooseBusiness')}</h1>
      </header>
      <div className="flex flex-col gap-2">
        {businesses.map((business) => {
          const allowed = business.role === 'OWNER'
          return (
            <Card key={business.businessId}>
              <button
                type="button"
                disabled={!allowed}
                onClick={() => onPick(business.businessId)}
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
