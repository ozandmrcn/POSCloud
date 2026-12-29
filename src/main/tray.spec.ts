import { describe, expect, it } from 'vitest'
import { trayMenu, trayTooltip } from './tray'

describe('trayTooltip', () => {
  it('names the app and the current status', () => {
    expect(trayTooltip('connected', 'Connected')).toBe('POS Cloud — Connected')
    expect(trayTooltip('printer_not_found', 'Printer not found')).toBe(
      'POS Cloud — Printer not found',
    )
  })
})

describe('trayMenu', () => {
  const options = {
    getStatus: () => 'connected' as const,
    getStatusLabel: () => 'Connected',
    getMenuLabels: () => ({ open: 'Open', testPage: 'Print test page', quit: 'Quit' }),
    canPrintTestPage: () => false,
    printTestPage: () => {},
    activate: () => {},
    quit: () => {},
  }

  it('offers open, test page and quit, with the test page off until paired', () => {
    const menu = trayMenu(options)
    expect(menu.map((item) => item.label).filter(Boolean)).toEqual([
      'Open',
      'Print test page',
      'Quit',
    ])
    expect(menu[1]?.enabled).toBe(false)
  })

  it('offers to close shown TV screens and to open closed ones', () => {
    const labels = () => ({
      open: 'Open',
      testPage: 'Print test page',
      quit: 'Quit',
      openTv: 'Open TV screens',
      closeTv: 'Close TV screens',
    })
    for (const [state, label] of [
      ['open', 'Close TV screens'],
      ['closed', 'Open TV screens'],
    ] as const) {
      const menu = trayMenu({ ...options, getMenuLabels: labels, tvScreens: () => state })
      expect(menu.map((item) => item.label)).toContain(label)
    }
  })
})
