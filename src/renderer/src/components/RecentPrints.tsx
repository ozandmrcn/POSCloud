import { translate, type Language } from '../../../shared/i18n'
import type { RecentPrint } from '../../../shared/ipc'
import { Card } from './Card'

/** Time, station and result only: never what was on the paper. */
export function RecentPrints({ language, prints }: { language: Language; prints: RecentPrint[] }) {
  const time = new Intl.DateTimeFormat(language === 'tr' ? 'tr-TR' : 'en-GB', {
    timeStyle: 'short',
  })

  return (
    <Card className="flex flex-col gap-2">
      <h2 className="text-base font-semibold">{translate(language, 'recentPrints')}</h2>
      {prints.length === 0 ? (
        <p className="text-muted text-sm">{translate(language, 'recentPrintsEmpty')}</p>
      ) : (
        <ul className="flex flex-col gap-1 text-sm">
          {prints.map((print) => (
            <li key={print.id} className="flex justify-between gap-3">
              <span className="text-muted">{time.format(new Date(print.at))}</span>
              <span className="flex-1">{print.station}</span>
              <span className={print.status === 'PRINTED' ? 'text-success' : 'text-danger'}>
                {translate(language, print.status === 'PRINTED' ? 'printOk' : 'printFailed')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
