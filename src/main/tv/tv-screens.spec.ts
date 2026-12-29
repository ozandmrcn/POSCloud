import { describe, expect, it, vi } from 'vitest'
import { TvScreens, type TvDisplay, type TvWindowEvents } from './tv-screens'
import type { TvMonitor } from './tv-store'

const web = 'https://app.example.com'

function display(id: number, x: number, primary = false): TvDisplay {
  return { id, label: `M${id}`, bounds: { x, y: 0, width: 1920, height: 1080 }, primary }
}

const cashier = display(1, 0, true)
const left = display(2, 1920)
const right = display(3, 3840)

function setup(displays: TvDisplay[], saved: TvMonitor[] = []) {
  const state = { displays, saved, events: [] as TvWindowEvents[], delays: [] as number[] }
  const loads: string[] = []
  const close = vi.fn()
  const keepAwake = vi.fn()
  const retries: (() => void)[] = []
  const screens = new TvScreens({
    webUrl: web,
    store: { load: () => state.saved, save: (monitors) => (state.saved = [...monitors]) },
    displays: () => state.displays,
    openWindow: (_bounds, events) => {
      state.events.push(events)
      return { load: (url) => loads.push(url), move: () => undefined, close }
    },
    keepAwake,
    schedule: (delay, callback) => {
      state.delays.push(delay)
      retries.push(callback)
      return () => undefined
    },
  })
  return { screens, state, loads, close, keepAwake, retries }
}

describe('TvScreens', () => {
  it('shows nothing until a monitor is chosen, also with one or three monitors', () => {
    for (const displays of [[cashier], [cashier, left, right]]) {
      const { screens, loads } = setup(displays)
      screens.sync()
      expect(loads).toEqual([])
      expect(screens.state()).toBe('none')
      expect(screens.list()).toHaveLength(displays.length)
    }
  })

  it('never opens on the cashier monitor', () => {
    const { screens, loads } = setup([cashier, left])
    screens.setEnabled(cashier.id, true)
    expect(loads).toEqual([])
  })

  it('opens the menu on a chosen monitor and keeps it awake', () => {
    const { screens, loads, keepAwake } = setup([cashier, left])
    screens.setEnabled(left.id, true)
    expect(loads).toEqual([`${web}/tv`])
    expect(keepAwake).toHaveBeenLastCalledWith(true)
    screens.setEnabled(left.id, false)
    expect(keepAwake).toHaveBeenLastCalledWith(false)
  })

  it('opens the same menu screen again after a restart', () => {
    const first = setup([cashier, left])
    first.screens.setEnabled(left.id, true)
    first.state.events[0]?.onAddress(`${web}/tr/tv?device=a&screen=b`)

    const second = setup([cashier, left], first.state.saved)
    second.screens.sync()
    expect(second.loads).toEqual([`${web}/tv?device=a&screen=b`])
  })

  it('closes on an unplugged monitor and opens when it is back, also with a new id', () => {
    const { screens, state, loads, close } = setup([cashier, left])
    screens.setEnabled(left.id, true)
    state.displays = [cashier]
    screens.sync()
    expect(close).toHaveBeenCalledTimes(1)
    expect(screens.list().at(-1)).toMatchObject({ connected: false, enabled: true })

    state.displays = [cashier, { ...left, id: 9 }]
    screens.sync()
    expect(loads).toHaveLength(2)
  })

  it('follows a monitor by its id when the order changes', () => {
    const { screens, state } = setup([cashier, left, right])
    screens.setEnabled(left.id, true)
    state.displays = [cashier, { ...right, bounds: left.bounds }, { ...left, bounds: right.bounds }]
    screens.sync()
    expect(state.saved[0]).toMatchObject({ displayId: left.id, x: right.bounds.x })
  })

  it('loads again with growing pauses after a failure', () => {
    const { screens, state, loads, retries } = setup([cashier, left])
    screens.setEnabled(left.id, true)
    state.events[0]?.onFail()
    retries[0]?.()
    state.events[0]?.onFail()
    retries[1]?.()
    expect(state.delays).toEqual([2000, 4000])
    expect(loads).toHaveLength(3)
  })

  it('stays closed after Escape until asked again', () => {
    const { screens, state, loads } = setup([cashier, left])
    screens.setEnabled(left.id, true)
    state.events[0]?.onLeave()
    screens.sync()
    expect(loads).toHaveLength(1)
    expect(screens.state()).toBe('closed')
    screens.openAll()
    expect(loads).toHaveLength(2)
  })
})
