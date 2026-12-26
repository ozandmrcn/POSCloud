import { afterEach, describe, expect, it, vi } from 'vitest'
import { ConnectionStatusService } from './connection-status'
import { createHandlers } from './handlers'
import type { MemorySessionStore } from './session-store'

const apiBaseUrl = 'https://api.example.test'

function stubApi() {
  vi.stubGlobal('__POS_API_URL__', apiBaseUrl)
}

afterEach(() => {
  vi.unstubAllGlobals()
})

function makeStore(initial: unknown = null) {
  let current = initial
  return {
    load: vi.fn(() => current),
    save: vi.fn((v: unknown) => {
      current = v
    }),
    clear: vi.fn(() => {
      current = null
    }),
  }
}

function makeSession() {
  return {
    set: vi.fn(),
    get: vi.fn(() => null),
    clear: vi.fn(),
  } as unknown as MemorySessionStore & { clear: ReturnType<typeof vi.fn> }
}

function makeTokenManager(outcome: unknown) {
  return {
    getToken: vi.fn().mockResolvedValue(outcome),
    reset: vi.fn(),
    wasRevoked: vi.fn().mockReturnValue(false),
    refresh: vi.fn(),
  }
}

function makeHandlers(
  deviceStore: ReturnType<typeof makeStore>,
  sessionStore: MemorySessionStore,
  tokenManager: ReturnType<typeof makeTokenManager>,
  status: ConnectionStatusService = new ConnectionStatusService(),
) {
  return createHandlers({
    version: '1.0.0',
    systemLocale: 'en-US',
    settingsFile: 'C:/tmp/settings.json',
    apiUrl: apiBaseUrl,
    sessionStore,
    deviceStore: deviceStore as never,
    deviceTokenManager: tokenManager as never,
    status,
  })
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const validToken = { ok: true, token: { accessToken: 'device-token-1' } }

describe('device:changeBusiness handler', () => {
  it('revokes the device on the server, then clears local data', async () => {
    stubApi()
    const deviceStore = makeStore({ deviceId: 'd1', deviceSecret: 'secret' })
    const sessionStore = makeSession()
    const tokenManager = makeTokenManager(validToken)
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetchFn)

    const result = await makeHandlers(deviceStore, sessionStore, tokenManager)[
      'device:changeBusiness'
    ].run()

    expect(result).toEqual({ ok: true })
    expect(fetchFn).toHaveBeenCalledWith(
      'https://api.example.test/v1/print-devices/me',
      expect.objectContaining({
        method: 'DELETE',
        headers: { Authorization: 'Bearer device-token-1' },
      }),
    )
    expect(deviceStore.clear).toHaveBeenCalledTimes(1)
    expect(sessionStore.clear).toHaveBeenCalledTimes(1)
    expect(tokenManager.reset).toHaveBeenCalledTimes(1)
  })

  it('clears locally when the server reports the device was already revoked', async () => {
    stubApi()
    const deviceStore = makeStore({ deviceId: 'd1', deviceSecret: 'secret' })
    const sessionStore = makeSession()
    const tokenManager = makeTokenManager(validToken)
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse({ error: { code: 'DEVICE_REVOKED' } }, 401))
    vi.stubGlobal('fetch', fetchFn)

    const result = await makeHandlers(deviceStore, sessionStore, tokenManager)[
      'device:changeBusiness'
    ].run()

    expect(result).toEqual({ ok: true })
    expect(deviceStore.clear).toHaveBeenCalledTimes(1)
    expect(tokenManager.reset).toHaveBeenCalledTimes(1)
  })

  it('does not clear local data when revocation cannot be confirmed (no internet)', async () => {
    stubApi()
    const deviceStore = makeStore({ deviceId: 'd1', deviceSecret: 'secret' })
    const sessionStore = makeSession()
    const tokenManager = makeTokenManager(validToken)
    const fetchFn = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('fetch failed'))
    vi.stubGlobal('fetch', fetchFn)

    const result = await makeHandlers(deviceStore, sessionStore, tokenManager)[
      'device:changeBusiness'
    ].run()

    expect(result).toEqual({ ok: false, error: 'no_internet' })
    expect(deviceStore.clear).not.toHaveBeenCalled()
    expect(tokenManager.reset).not.toHaveBeenCalled()
  })

  it('does not clear local data when a device token cannot be obtained', async () => {
    stubApi()
    const deviceStore = makeStore({ deviceId: 'd1', deviceSecret: 'secret' })
    const sessionStore = makeSession()
    const tokenManager = makeTokenManager({ ok: false, error: 'no_internet' })

    const result = await makeHandlers(deviceStore, sessionStore, tokenManager)[
      'device:changeBusiness'
    ].run()

    expect(result).toEqual({ ok: false, error: 'no_internet' })
    expect(deviceStore.clear).not.toHaveBeenCalled()
    expect(tokenManager.reset).not.toHaveBeenCalled()
  })

  it('clears locally when the device was already revoked or nothing is paired', async () => {
    stubApi()
    const deviceStore = makeStore(null)
    const sessionStore = makeSession()
    const tokenManager = makeTokenManager({ ok: false, error: 'no_device' })

    const result = await makeHandlers(deviceStore, sessionStore, tokenManager)[
      'device:changeBusiness'
    ].run()

    expect(result).toEqual({ ok: true })
    expect(deviceStore.clear).toHaveBeenCalledTimes(1)
    expect(tokenManager.reset).toHaveBeenCalledTimes(1)
  })
})

describe('status:get handler', () => {
  it('returns the shared connection status', () => {
    stubApi()
    const status = new ConnectionStatusService()
    const handlers = makeHandlers(
      makeStore(null),
      makeSession(),
      makeTokenManager(validToken),
      status,
    )

    expect(handlers['status:get'].run()).toBe('connecting')
    status.setRealtimeStatus('connected')
    expect(handlers['status:get'].run()).toBe('connected')
    status.setPrinters(true, false)
    expect(handlers['status:get'].run()).toBe('printer_not_found')
  })
})

describe('settings handlers', () => {
  it('toggles start with Windows', async () => {
    let enabled = false
    const handlers = createHandlers({
      version: '1.0.0',
      systemLocale: 'en',
      settingsFile: 'unused.json',
      apiUrl: 'https://api.example.test',
      sessionStore: makeSession(),
      deviceStore: makeStore(null) as never,
      deviceTokenManager: makeTokenManager(validToken) as never,
      status: new ConnectionStatusService(),
      autoStart: {
        get: () => enabled,
        set: (next) => {
          enabled = next
        },
      },
    })

    expect(await handlers['settings:setStartWithWindows'].run(true)).toBe(true)
    expect(handlers['settings:getStartWithWindows'].run()).toBe(true)
  })

  it('reports a failed auto-send change', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    const handlers = makeHandlers(makeStore(null), makeSession(), makeTokenManager(validToken))

    expect(await handlers['settings:setAutoSend'].run(true)).toEqual({ ok: false })
  })
})
