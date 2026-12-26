import { describe, expect, it, vi } from 'vitest'
import {
  exchangeDeviceToken,
  loginWithPassword,
  pairPrintDevice,
  revokeSelfPrintDevice,
  switchBusiness,
} from './api-client'

const baseUrl = 'https://api.example.test'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('loginWithPassword', () => {
  it('returns tokens and businesses on 200', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({
        accessToken: 'access-1',
        refreshToken: 'refresh-1',
        sessionId: '00000000-0000-4000-8000-000000000001',
        expiresIn: 900,
        activeBusinessId: '00000000-0000-4000-8000-000000000002',
        businesses: [
          {
            businessId: '00000000-0000-4000-8000-000000000002',
            businessName: 'Cafe Example',
            role: 'OWNER',
            status: 'ACTIVE',
          },
        ],
      }),
    )

    const result = await loginWithPassword({ baseUrl, fetchFn }, 'user@example.test', 'secret-pw')
    expect(result).toEqual({
      ok: true,
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      businesses: [
        {
          businessId: '00000000-0000-4000-8000-000000000002',
          businessName: 'Cafe Example',
          role: 'OWNER',
          status: 'ACTIVE',
        },
      ],
    })
    expect(fetchFn).toHaveBeenCalledWith(
      'https://api.example.test/v1/auth/login',
      expect.objectContaining({ method: 'POST' }),
    )
  })

  it('maps 400 and 401 to invalid_credentials', async () => {
    const fetch401 = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({}, 401))
    expect(await loginWithPassword({ baseUrl, fetchFn: fetch401 }, 'a@b.c', 'wrong')).toEqual({
      ok: false,
      error: 'invalid_credentials',
    })

    const fetch400 = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({}, 400))
    expect(await loginWithPassword({ baseUrl, fetchFn: fetch400 }, 'bad', 'wrong')).toEqual({
      ok: false,
      error: 'invalid_credentials',
    })
  })

  it('maps 429 to rate_limited', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({}, 429))
    expect(await loginWithPassword({ baseUrl, fetchFn }, 'a@b.c', 'pw')).toEqual({
      ok: false,
      error: 'rate_limited',
    })
  })

  it('maps network errors to no_internet', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('fetch failed'))
    expect(await loginWithPassword({ baseUrl, fetchFn }, 'a@b.c', 'pw')).toEqual({
      ok: false,
      error: 'no_internet',
    })
  })

  it('maps unexpected status or invalid JSON shape to unknown', async () => {
    const fetch500 = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({}, 500))
    expect(await loginWithPassword({ baseUrl, fetchFn: fetch500 }, 'a@b.c', 'pw')).toEqual({
      ok: false,
      error: 'unknown',
    })

    const fetchMalformed = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ ok: true }))
    expect(await loginWithPassword({ baseUrl, fetchFn: fetchMalformed }, 'a@b.c', 'pw')).toEqual({
      ok: false,
      error: 'unknown',
    })
  })
})

describe('exchangeDeviceToken', () => {
  const credentials = {
    deviceId: '00000000-0000-4000-8000-000000000001',
    deviceSecret: 'a-secret-at-least-twenty-chars',
  }

  it('posts the device credential and returns the token response on 200', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({
        accessToken: 'device-token-1',
        expiresIn: 900,
        deviceId: credentials.deviceId,
        businessId: '00000000-0000-4000-8000-000000000002',
      }),
    )

    const result = await exchangeDeviceToken({ baseUrl, fetchFn }, credentials)
    expect(result).toEqual({
      ok: true,
      accessToken: 'device-token-1',
      expiresIn: 900,
      deviceId: credentials.deviceId,
      businessId: '00000000-0000-4000-8000-000000000002',
    })
    expect(fetchFn).toHaveBeenCalledWith(
      'https://api.example.test/v1/print-devices/token',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify(credentials),
      }),
    )
    const init = fetchFn.mock.calls[0]?.[1]
    expect(init?.headers).toEqual({ 'Content-Type': 'application/json' })
  })

  it('distinguishes DEVICE_REVOKED from other 401 errors', async () => {
    const revoked = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        jsonResponse({ error: { code: 'DEVICE_REVOKED', message: 'Removed' } }, 401),
      )
    expect(await exchangeDeviceToken({ baseUrl, fetchFn: revoked }, credentials)).toEqual({
      ok: false,
      error: 'device_revoked',
    })

    const invalid = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        jsonResponse({ error: { code: 'INVALID_CREDENTIALS', message: 'Invalid' } }, 401),
      )
    expect(await exchangeDeviceToken({ baseUrl, fetchFn: invalid }, credentials)).toEqual({
      ok: false,
      error: 'invalid_credentials',
    })

    const empty = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({}, 401))
    expect(await exchangeDeviceToken({ baseUrl, fetchFn: empty }, credentials)).toEqual({
      ok: false,
      error: 'invalid_credentials',
    })
  })

  it('maps network errors, 429 and malformed 200 responses', async () => {
    const offline = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('fetch failed'))
    expect(await exchangeDeviceToken({ baseUrl, fetchFn: offline }, credentials)).toEqual({
      ok: false,
      error: 'no_internet',
    })

    const limited = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({}, 429))
    expect(await exchangeDeviceToken({ baseUrl, fetchFn: limited }, credentials)).toEqual({
      ok: false,
      error: 'rate_limited',
    })

    const malformed = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse({ accessToken: 'only-token' }))
    expect(await exchangeDeviceToken({ baseUrl, fetchFn: malformed }, credentials)).toEqual({
      ok: false,
      error: 'unknown',
    })

    const wrongDevice = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({
        accessToken: 'device-token-1',
        expiresIn: 900,
        deviceId: '00000000-0000-4000-8000-000000000009',
        businessId: '00000000-0000-4000-8000-000000000002',
      }),
    )
    expect(await exchangeDeviceToken({ baseUrl, fetchFn: wrongDevice }, credentials)).toEqual({
      ok: false,
      error: 'unknown',
    })
  })
})

describe('revokeSelfPrintDevice', () => {
  it('sends a DELETE with the device bearer token and treats 204 as success', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 }))

    const result = await revokeSelfPrintDevice({ baseUrl, fetchFn }, 'device-token-1')
    expect(result).toEqual({ ok: true })
    expect(fetchFn).toHaveBeenCalledWith(
      'https://api.example.test/v1/print-devices/me',
      expect.objectContaining({
        method: 'DELETE',
        headers: { Authorization: 'Bearer device-token-1' },
      }),
    )
  })

  it('maps DEVICE_REVOKED and other 401 responses', async () => {
    const revoked = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse({ error: { code: 'DEVICE_REVOKED' } }, 401))
    expect(await revokeSelfPrintDevice({ baseUrl, fetchFn: revoked }, 't')).toEqual({
      ok: false,
      error: 'device_revoked',
    })

    const unauthorized = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse({ error: { code: 'INVALID_TOKEN' } }, 401))
    expect(await revokeSelfPrintDevice({ baseUrl, fetchFn: unauthorized }, 't')).toEqual({
      ok: false,
      error: 'unauthorized',
    })
  })

  it('maps network and unexpected errors', async () => {
    const offline = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('fetch failed'))
    expect(await revokeSelfPrintDevice({ baseUrl, fetchFn: offline }, 't')).toEqual({
      ok: false,
      error: 'no_internet',
    })

    const server = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({}, 500))
    expect(await revokeSelfPrintDevice({ baseUrl, fetchFn: server }, 't')).toEqual({
      ok: false,
      error: 'unknown',
    })
  })
})

describe('pairing for the picked business', () => {
  const deps = (status: number, body: unknown) => ({
    baseUrl: 'https://api.example.test',
    fetchFn: () => Promise.resolve(new Response(JSON.stringify(body), { status })),
  })

  it('returns the tokens of the switched business', async () => {
    const result = await switchBusiness(
      deps(200, { accessToken: 'a', refreshToken: 'r' }),
      'old',
      '00000000-0000-4000-8000-000000000002',
    )
    expect(result).toEqual({ ok: true, accessToken: 'a', refreshToken: 'r' })
  })

  it('tells a missing printer permission apart', async () => {
    const result = await pairPrintDevice(deps(403, {}), 't', 'PC', 'windows', '1.0.0')
    expect(result).toEqual({ ok: false, error: 'forbidden' })
  })
})
