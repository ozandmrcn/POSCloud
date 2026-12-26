import { describe, expect, it } from 'vitest'
import type { ConnectionStatus } from '../shared/connection-status'
import { ConnectionStatusService } from './connection-status'

function createService() {
  const service = new ConnectionStatusService()
  const seen: ConnectionStatus[] = []
  service.subscribe((status) => seen.push(status))
  return { service, seen }
}

describe('ConnectionStatusService', () => {
  it('starts connecting and follows the realtime status', () => {
    const { service, seen } = createService()
    expect(service.get()).toBe('connecting')
    service.setRealtimeStatus('connected')
    expect(service.get()).toBe('connected')
    expect(seen).toEqual(['connected'])
  })

  it('distinguishes no internet from server unreachable', () => {
    const { service } = createService()
    service.setRealtimeStatus('no_internet')
    expect(service.get()).toBe('no_internet')
    service.setRealtimeStatus('server_unreachable')
    expect(service.get()).toBe('server_unreachable')
  })

  it('shows printer not found only when printer data is known and empty', () => {
    const { service } = createService()
    service.setRealtimeStatus('connected')
    service.setPrinters(true, false)
    expect(service.get()).toBe('printer_not_found')
    service.setPrinters(true, true)
    expect(service.get()).toBe('connected')
  })

  it('keeps connected while printer data is unknown', () => {
    const { service } = createService()
    service.setRealtimeStatus('connected')
    service.setPrinters(false, false)
    expect(service.get()).toBe('connected')
  })

  it('waits for pairing after no_device or revocation', () => {
    const { service } = createService()
    service.setRealtimeStatus('no_device')
    expect(service.get()).toBe('connecting')
    service.setRealtimeStatus('revoked')
    expect(service.get()).toBe('connecting')
  })

  it('does not emit the same status twice', () => {
    const { service, seen } = createService()
    service.setRealtimeStatus('connected')
    service.setRealtimeStatus('connected')
    service.setPrinters(true, true)
    expect(seen).toEqual(['connected'])
  })

  it('unsubscribes', () => {
    const service = new ConnectionStatusService()
    const seen: ConnectionStatus[] = []
    const unsubscribe = service.subscribe((status) => seen.push(status))
    service.setRealtimeStatus('connected')
    expect(seen).toEqual(['connected'])
    unsubscribe()
    service.setRealtimeStatus('server_unreachable')
    expect(seen).toEqual(['connected'])
  })
})

describe('status transitions', () => {
  it('goes from an outage back to connected through connecting', () => {
    const { service, seen } = createService()
    for (const next of ['connected', 'connecting', 'no_internet', 'connected'] as const) {
      service.setRealtimeStatus(next)
    }
    expect(seen).toEqual(['connected', 'connecting', 'no_internet', 'connected'])
  })
})
