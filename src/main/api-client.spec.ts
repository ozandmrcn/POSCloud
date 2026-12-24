import { describe, expect, it, vi } from 'vitest'
import { loginWithPassword } from './api-client'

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
