import { describe, expect, it, vi } from 'vitest'
import { listDevicePrintJobs } from './print-jobs-api'

const baseUrl = 'https://api.example.test'
const token = {
  accessToken: 'device-token-1',
  deviceId: '00000000-0000-4000-8000-000000000001',
  businessId: '00000000-0000-4000-8000-000000000002',
  expiresAt: Date.now() + 60_000,
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const sampleJob = {
  id: '00000000-0000-4000-8000-000000000010',
  stationId: null,
  stationName: 'Mutfak',
  deviceId: token.deviceId,
  printerName: 'POS-80',
  paperWidth: 80,
  copies: 1,
  kind: 'KITCHEN_TICKET',
  status: 'QUEUED',
  billId: null,
  receiptId: null,
  payload: null,
  attempts: 0,
  errorCode: null,
  reprintOfId: null,
  late: false,
  createdAt: '2026-12-26T10:00:00.000Z',
  deliveredAt: null,
  printedAt: null,
}

describe('listDevicePrintJobs', () => {
  it('fetches device jobs with the device bearer token', async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse({ data: [sampleJob], nextCursor: null }))

    const result = await listDevicePrintJobs({ baseUrl, fetchFn }, token)

    expect(result).toEqual({ ok: true, jobs: [sampleJob] })
    expect(fetchFn).toHaveBeenCalledWith(
      'https://api.example.test/v1/print-devices/me/jobs',
      expect.objectContaining({
        method: 'GET',
        headers: { Authorization: 'Bearer device-token-1' },
      }),
    )
  })

  it('returns an empty list when no jobs are waiting', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ data: [] }))
    await expect(listDevicePrintJobs({ baseUrl, fetchFn }, token)).resolves.toEqual({
      ok: true,
      jobs: [],
    })
  })

  it('maps network failures to no_internet', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('fetch failed'))
    await expect(listDevicePrintJobs({ baseUrl, fetchFn }, token)).resolves.toEqual({
      ok: false,
      error: 'no_internet',
    })
  })

  it('maps 401/403 to unauthorized', async () => {
    const fetch401 = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({}, 401))
    await expect(listDevicePrintJobs({ baseUrl, fetchFn: fetch401 }, token)).resolves.toEqual({
      ok: false,
      error: 'unauthorized',
    })

    const fetch403 = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({}, 403))
    await expect(listDevicePrintJobs({ baseUrl, fetchFn: fetch403 }, token)).resolves.toEqual({
      ok: false,
      error: 'unauthorized',
    })
  })

  it('maps malformed responses to unknown', async () => {
    const badShape = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ nope: true }))
    await expect(listDevicePrintJobs({ baseUrl, fetchFn: badShape }, token)).resolves.toEqual({
      ok: false,
      error: 'unknown',
    })

    const badJson = vi.fn<typeof fetch>().mockResolvedValue(new Response('nope', { status: 200 }))
    await expect(listDevicePrintJobs({ baseUrl, fetchFn: badJson }, token)).resolves.toEqual({
      ok: false,
      error: 'unknown',
    })
  })
})
