import { describe, expect, it } from 'vitest'
import {
  CONNECTION_STATUSES,
  STATUS_TONES,
  deriveConnectionStatus,
  statusMessageKey,
} from './connection-status'

const base = {
  connecting: false,
  online: true,
  apiReachable: true,
  printersKnown: false,
  printersPresent: false,
}

describe('deriveConnectionStatus', () => {
  it('shows connecting while the realtime layer is starting', () => {
    expect(
      deriveConnectionStatus({ ...base, connecting: true, online: false, apiReachable: false }),
    ).toBe('connecting')
  })

  it('shows no internet when the network cannot be reached', () => {
    expect(deriveConnectionStatus({ ...base, online: false, apiReachable: false })).toBe(
      'no_internet',
    )
  })

  it('shows server unreachable when the network is up but the API does not answer', () => {
    expect(deriveConnectionStatus({ ...base, apiReachable: false })).toBe('server_unreachable')
  })

  it('shows printer not found when the device reports no printers', () => {
    expect(deriveConnectionStatus({ ...base, printersKnown: true, printersPresent: false })).toBe(
      'printer_not_found',
    )
  })

  it('shows connected when the device reports its printers', () => {
    expect(deriveConnectionStatus({ ...base, printersKnown: true, printersPresent: true })).toBe(
      'connected',
    )
  })

  it('does not guess printer status while printer data is unknown', () => {
    expect(deriveConnectionStatus(base)).toBe('connected')
  })

  it('knows every status', () => {
    expect([...CONNECTION_STATUSES].sort()).toEqual(
      ['connected', 'connecting', 'no_internet', 'printer_not_found', 'server_unreachable'].sort(),
    )
  })
})

describe('status presentation', () => {
  it('maps each status to its message key', () => {
    expect(statusMessageKey('connected')).toBe('statusConnected')
    expect(statusMessageKey('connecting')).toBe('statusConnecting')
    expect(statusMessageKey('no_internet')).toBe('statusNoInternet')
    expect(statusMessageKey('server_unreachable')).toBe('statusServerUnreachable')
    expect(statusMessageKey('printer_not_found')).toBe('statusPrinterNotFound')
  })

  it('uses a color and tone for each status', () => {
    expect(STATUS_TONES.connected).toBe('success')
    expect(STATUS_TONES.connecting).toBe('warning')
    expect(STATUS_TONES.no_internet).toBe('danger')
    expect(STATUS_TONES.server_unreachable).toBe('danger')
    expect(STATUS_TONES.printer_not_found).toBe('warning')
  })
})
