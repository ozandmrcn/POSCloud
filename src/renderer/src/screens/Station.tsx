import { ArrowLeft } from 'lucide-react'
import { useEffect, useState } from 'react'
import { translate, type Language, type MessageKey } from '../../../shared/i18n'
import type { PaperWidth, Station } from '../../../shared/ipc'
import { Button } from '../components/Button'
import { Card } from '../components/Card'
import { Select } from '../components/Select'
import { Switch } from '../components/Switch'

interface StationProps {
  language: Language
  station: Station
  onBack: () => void
}

export function StationScreen({ language, station, onBack }: StationProps) {
  const [printers, setPrinters] = useState<string[]>([])
  const [here, setHere] = useState(station.route !== null)
  const [printer, setPrinter] = useState(station.route?.printerName ?? '')
  const [paperWidth, setPaperWidth] = useState<PaperWidth>(station.route?.paperWidth ?? 80)
  const [copies, setCopies] = useState(station.route?.copies ?? 1)
  const [confirmingMove, setConfirmingMove] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<MessageKey | null>(null)

  useEffect(() => {
    void window.posCloud.getPrinters().then((list) => {
      setPrinters(list)
      setPrinter((current) => current || (list[0] ?? ''))
    })
  }, [])

  // Turning the switch on for a station another PC prints asks before moving it.
  function toggle(next: boolean) {
    setMessage(null)
    if (next && station.otherPc) setConfirmingMove(true)
    else setHere(next)
  }

  async function save() {
    setBusy(true)
    setMessage(null)
    const ok = await window.posCloud.setStationRoute(
      station.id,
      here ? { printerName: printer, paperWidth, copies } : null,
    )
    setBusy(false)
    if (ok) onBack()
    else setMessage('stationSaveError')
  }

  async function test() {
    const ok = await window.posCloud.testPrint(printer, paperWidth)
    setMessage(ok ? 'testSent' : 'stationSaveError')
  }

  // A station of another PC is only touched after "move it here" was confirmed.
  const changed = here || station.route !== null

  return (
    <>
      <header className="flex items-center justify-between">
        <h1 className="text-2xl">{station.name}</h1>
        <Button variant="ghost" onClick={onBack}>
          <ArrowLeft aria-hidden="true" className="size-5" />
          {translate(language, 'back')}
        </Button>
      </header>
      <Card className="flex flex-col gap-3">
        <Switch label={translate(language, 'printHere')} checked={here} onChange={toggle} />
        {station.otherPc && !here ? (
          <p className="text-muted text-sm">
            {translate(language, 'printedElsewhere', { pc: station.otherPc })}
          </p>
        ) : null}
        {confirmingMove ? (
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setConfirmingMove(false)}>
              {translate(language, 'cancel')}
            </Button>
            <Button
              onClick={() => {
                setHere(true)
                setConfirmingMove(false)
              }}
            >
              {translate(language, 'moveHere')}
            </Button>
          </div>
        ) : null}
      </Card>
      {here ? (
        <Card className="flex flex-col gap-3">
          <Select
            label={translate(language, 'printer')}
            value={printer}
            onChange={(event) => setPrinter(event.target.value)}
          >
            {printers.includes(printer) || !printer ? null : (
              <option value={printer}>{printer}</option>
            )}
            {printers.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </Select>
          {printer && !printers.includes(printer) ? (
            <p className="text-danger text-sm" role="alert">
              {translate(language, 'statusPrinterNotFound')}
            </p>
          ) : null}
          <Select
            label={translate(language, 'paperWidth')}
            value={String(paperWidth)}
            onChange={(event) => setPaperWidth(event.target.value === '58' ? 58 : 80)}
          >
            <option value="80">80 mm</option>
            <option value="58">58 mm</option>
          </Select>
          <Select
            label={translate(language, 'copies')}
            value={String(copies)}
            onChange={(event) => setCopies(Number(event.target.value))}
          >
            <option value="1">1</option>
            <option value="2">2</option>
            <option value="3">3</option>
          </Select>
          <Button variant="secondary" disabled={!printer} onClick={() => void test()}>
            {translate(language, 'trayTestPage')}
          </Button>
        </Card>
      ) : null}
      {message ? (
        <p className="text-center text-sm" role="status">
          {translate(language, message)}
        </p>
      ) : null}
      <Button disabled={busy || !changed || (here && !printer)} onClick={() => void save()}>
        {translate(language, 'save')}
      </Button>
    </>
  )
}
