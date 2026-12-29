import { useEffect, useState } from 'react'
import { translate, type Language } from '../../../shared/i18n'
import type { TvState } from '../../../shared/ipc'
import { Button } from './Button'
import { Card } from './Card'
import { Switch } from './Switch'

/** Which monitors show the web app's TV menu. Hidden in a build without it. */
export function TvScreensCard({ language }: { language: Language }) {
  const [state, setState] = useState<TvState | null>(null)

  useEffect(() => {
    let alive = true
    const load = () =>
      void window.posCloud.getTvState().then((next) => {
        if (alive) setState(next)
      })
    load()
    const unsubscribe = window.posCloud.onTvChanged(load)
    return () => {
      alive = false
      unsubscribe()
    }
  }, [])

  if (!state?.available) return null

  return (
    <Card className="flex flex-col gap-2">
      <h2 className="text-base font-semibold">{translate(language, 'tvScreens')}</h2>
      <p className="text-muted text-sm">{translate(language, 'tvScreensHint')}</p>
      {state.monitors.map((monitor) => {
        const name =
          monitor.number === null
            ? translate(language, 'tvMonitorMissing')
            : translate(language, 'tvMonitor', { number: String(monitor.number) })
        const label = `${name} (${monitor.width}×${monitor.height})`
        return monitor.primary ? (
          <p key={monitor.id} className="text-muted text-sm">
            {label}: {translate(language, 'tvMonitorPrimary')}
          </p>
        ) : (
          <Switch
            key={monitor.id}
            label={label}
            checked={monitor.enabled}
            onChange={(enabled) =>
              void window.posCloud.setTvMonitor(monitor.id, enabled).then(setState)
            }
          />
        )
      })}
      {state.monitors.length < 2 ? (
        <p className="text-muted text-sm">{translate(language, 'tvNoMonitor')}</p>
      ) : null}
      <Button variant="secondary" onClick={() => void window.posCloud.identifyMonitors()}>
        {translate(language, 'tvShowNumbers')}
      </Button>
    </Card>
  )
}
