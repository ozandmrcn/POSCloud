import { describe, expect, it } from 'vitest'
import { trayTooltip } from './tray'

describe('trayTooltip', () => {
  it('names the app and the current status', () => {
    expect(trayTooltip('connected', 'Connected')).toBe('POS Cloud — Connected')
    expect(trayTooltip('printer_not_found', 'Printer not found')).toBe(
      'POS Cloud — Printer not found',
    )
  })
})
