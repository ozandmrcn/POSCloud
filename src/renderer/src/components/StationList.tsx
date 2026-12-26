import { ChevronRight } from 'lucide-react'
import { translate, type Language } from '../../../shared/i18n'
import type { Station, StationsResult } from '../../../shared/ipc'
import { Card } from './Card'

interface StationListProps {
  language: Language
  result: StationsResult | null
  onOpen: (station: Station) => void
}

function describe(language: Language, station: Station): string {
  if (station.route) return station.route.printerName
  if (station.otherPc) return translate(language, 'printedElsewhere', { pc: station.otherPc })
  return translate(language, 'notPrintedHere')
}

export function StationList({ language, result, onOpen }: StationListProps) {
  if (!result) return null

  return (
    <Card className="flex flex-col gap-2">
      <h2 className="text-base font-semibold">{translate(language, 'stations')}</h2>
      {!result.ok ? (
        <p className="text-muted text-sm">{translate(language, 'stationsUnavailable')}</p>
      ) : result.stations.length === 0 ? (
        <p className="text-muted text-sm">{translate(language, 'stationsEmpty')}</p>
      ) : (
        result.stations.map((station) => (
          <button
            key={station.id}
            type="button"
            onClick={() => onOpen(station)}
            className="rounded-card hover:bg-beige flex min-h-11 items-center justify-between gap-3 px-2 text-left"
          >
            <span className="flex flex-col">
              <span className="font-medium">{station.name}</span>
              <span className="text-muted text-sm">{describe(language, station)}</span>
            </span>
            <ChevronRight aria-hidden="true" className="size-5 shrink-0" />
          </button>
        ))
      )}
    </Card>
  )
}
