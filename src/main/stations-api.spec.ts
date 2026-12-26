import { describe, expect, it, vi } from 'vitest'
import { listStations, setStationRoute, toStations } from './stations-api'

const body = {
  devices: [
    { id: 'me', name: 'Kasa PC' },
    { id: 'other', name: 'Bar PC' },
  ],
  stations: [
    {
      stationId: 's1',
      name: 'Mutfak',
      isReceiptStation: false,
      route: { deviceId: 'me', printerName: 'POS-80', paperWidth: 58, copies: 2 },
    },
    { stationId: 's2', name: 'Bar', route: { deviceId: 'other', printerName: 'X' } },
    { stationId: 's3', name: 'Kasa', isReceiptStation: true, route: null },
  ],
}

describe('toStations', () => {
  it('tells this PC, another PC and no PC apart', () => {
    expect(toStations(body, 'me')).toEqual([
      {
        id: 's1',
        name: 'Mutfak',
        isReceiptStation: false,
        route: { printerName: 'POS-80', paperWidth: 58, copies: 2 },
        otherPc: null,
      },
      { id: 's2', name: 'Bar', isReceiptStation: false, route: null, otherPc: 'Bar PC' },
      { id: 's3', name: 'Kasa', isReceiptStation: true, route: null, otherPc: null },
    ])
  })

  it('refuses a body of another shape', () => {
    expect(toStations({}, 'me')).toBeNull()
  })
})

describe('station requests', () => {
  const deps = (status: number) => ({
    baseUrl: 'https://api.example.test',
    fetchFn: vi.fn<typeof fetch>().mockResolvedValue(new Response('{}', { status })),
  })

  it('says when the server does not allow the list yet', async () => {
    expect(await listStations(deps(403), 't', 'me')).toEqual({ ok: false, error: 'unsupported' })
  })

  it('sets and removes a route', async () => {
    const put = deps(200)
    await setStationRoute(put, 't', 'me', 's1', { printerName: 'P', paperWidth: 80, copies: 1 })
    expect(put.fetchFn.mock.calls[0]?.[1]?.method).toBe('PUT')

    const remove = deps(200)
    await setStationRoute(remove, 't', 'me', 's1', null)
    expect(remove.fetchFn.mock.calls[0]?.[1]?.method).toBe('DELETE')
  })
})
