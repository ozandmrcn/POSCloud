import { describe, expect, it, vi } from 'vitest'
import type { DeviceStore } from './device-store'
import { DeviceTokenManager, DEFAULT_REFRESH_MARGIN_MS } from './device-token'

const credentials = {
  deviceId: '00000000-0000-4000-8000-000000000001',
  deviceSecret: 'a-secret-at-least-twenty-chars',
}

const businessId = '00000000-0000-4000-8000-000000000002'
const START = 1_000_000

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function tokenResponse(accessToken: string, expiresIn = 900): Response {
  return jsonResponse({
    accessToken,
    expiresIn,
    deviceId: credentials.deviceId,
    businessId,
  })
}

function createStore(loaded: typeof credentials | null = credentials) {
  let current = loaded
  return {
    load: vi.fn(() => current),
    save: vi.fn((next: typeof credentials) => {
      current = next
    }),
    clear: vi.fn(() => {
      current = null
    }),
  }
}

interface ScheduledJob {
  delayMs: number
  callback: () => void
  cancelled: boolean
}

function createScheduler() {
  const jobs: ScheduledJob[] = []
  const schedule = (delayMs: number, callback: () => void) => {
    const job: ScheduledJob = { delayMs, callback, cancelled: false }
    jobs.push(job)
    return () => {
      job.cancelled = true
    }
  }
  return { jobs, schedule }
}

const flush = () => new Promise<void>((resolve) => setImmediate(resolve))

function createManager(options: {
  fetchFn: typeof fetch
  store?: ReturnType<typeof createStore>
  scheduler?: ReturnType<typeof createScheduler>
  now?: () => number
  onRevoked?: () => void
  refreshMarginMs?: number
}) {
  const store = options.store ?? createStore()
  const scheduler = options.scheduler ?? createScheduler()
  let clock = START
  const now = options.now ?? (() => clock)
  const manager = new DeviceTokenManager({
    baseUrl: 'https://api.example.test',
    deviceStore: store as unknown as DeviceStore,
    fetchFn: options.fetchFn,
    now,
    schedule: scheduler.schedule,
    onRevoked: options.onRevoked,
    refreshMarginMs: options.refreshMarginMs,
  })
  return { manager, store, scheduler, advance: (ms: number) => (clock += ms) }
}

describe('DeviceTokenManager', () => {
  it('exchanges the stored secret once and refreshes before expiry', async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(tokenResponse('device-token-1'))
      .mockResolvedValueOnce(tokenResponse('device-token-2'))
    const { manager, scheduler, advance } = createManager({ fetchFn })

    const first = await manager.start()
    expect(first).toEqual({
      ok: true,
      token: {
        accessToken: 'device-token-1',
        deviceId: credentials.deviceId,
        businessId,
        expiresAt: START + 900_000,
      },
    })
    expect(fetchFn).toHaveBeenCalledTimes(1)
    expect(scheduler.jobs).toHaveLength(1)
    expect(scheduler.jobs[0]?.delayMs).toBe(900_000 - DEFAULT_REFRESH_MARGIN_MS)
    expect(scheduler.jobs[0]?.cancelled).toBe(false)

    // While comfortably inside the validity window, the cached token is reused.
    expect(await manager.getToken()).toEqual(first)
    expect(fetchFn).toHaveBeenCalledTimes(1)

    // The proactive timer fires before the token expires and gets a new one.
    advance(900_000 - DEFAULT_REFRESH_MARGIN_MS)
    scheduler.jobs[0]?.callback()
    await flush()

    const second = await manager.getToken()
    expect(second.ok && second.token.accessToken).toBe('device-token-2')
    expect(fetchFn).toHaveBeenCalledTimes(2)
    expect(scheduler.jobs).toHaveLength(2)
    expect(scheduler.jobs[0]?.cancelled).toBe(true)
    expect(scheduler.jobs[1]?.delayMs).toBe(900_000 - DEFAULT_REFRESH_MARGIN_MS)
  })

  it('retries after a network failure without revoking the device', async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(tokenResponse('device-token-1'))
    const onRevoked = vi.fn()
    const { manager, store, scheduler } = createManager({ fetchFn, onRevoked })

    expect(await manager.start()).toEqual({ ok: false, error: 'no_internet' })
    expect(onRevoked).not.toHaveBeenCalled()
    expect(store.clear).not.toHaveBeenCalled()
    expect(scheduler.jobs).toHaveLength(1)
    expect(scheduler.jobs[0]?.delayMs).toBe(30_000)

    scheduler.jobs[0]?.callback()
    await flush()
    expect(await manager.getToken()).toMatchObject({ ok: true })
    expect(fetchFn).toHaveBeenCalledTimes(2)
  })

  it('keeps a still-valid cached token when a refresh fails', async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(tokenResponse('device-token-1', 900))
      .mockRejectedValueOnce(new TypeError('fetch failed'))
    const { manager, scheduler, advance } = createManager({ fetchFn })

    await manager.start()
    advance(900_000 - DEFAULT_REFRESH_MARGIN_MS)
    scheduler.jobs[0]?.callback()
    await flush()

    expect(await manager.getToken()).toMatchObject({
      ok: true,
      token: { accessToken: 'device-token-1' },
    })
  })

  it('clears credentials and notifies once on DEVICE_REVOKED', async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        jsonResponse({ error: { code: 'DEVICE_REVOKED', message: 'Removed' } }, 401),
      )
    const onRevoked = vi.fn()
    const { manager, store, scheduler } = createManager({ fetchFn, onRevoked })

    expect(await manager.start()).toEqual({ ok: false, error: 'device_revoked' })
    expect(manager.wasRevoked()).toBe(true)
    expect(onRevoked).toHaveBeenCalledTimes(1)
    expect(store.clear).toHaveBeenCalledTimes(1)
    expect(scheduler.jobs).toHaveLength(0)

    expect(await manager.getToken()).toEqual({ ok: false, error: 'device_revoked' })
    expect(await manager.refresh()).toEqual({ ok: false, error: 'device_revoked' })
    manager.markRevoked()
    expect(onRevoked).toHaveBeenCalledTimes(1)
    expect(fetchFn).toHaveBeenCalledTimes(1)
  })

  it('detects DEVICE_REVOKED on a device-authenticated response', async () => {
    const onRevoked = vi.fn()
    const { manager, store } = createManager({
      fetchFn: vi.fn<typeof fetch>(),
      onRevoked,
    })

    expect(await manager.noteResponse(jsonResponse({ error: { code: 'FORBIDDEN' } }, 403))).toBe(
      false,
    )
    expect(
      await manager.noteResponse(jsonResponse({ error: { code: 'INVALID_CREDENTIALS' } }, 401)),
    ).toBe(false)
    expect(manager.wasRevoked()).toBe(false)

    expect(
      await manager.noteResponse(jsonResponse({ error: { code: 'DEVICE_REVOKED' } }, 401)),
    ).toBe(true)
    expect(manager.wasRevoked()).toBe(true)
    expect(store.clear).toHaveBeenCalledTimes(1)
    expect(onRevoked).toHaveBeenCalledTimes(1)
  })

  it('allows a fresh pairing after a revocation', async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ error: { code: 'DEVICE_REVOKED' } }, 401))
      .mockResolvedValueOnce(tokenResponse('device-token-1'))
    const { manager, store } = createManager({ fetchFn })

    await manager.start()
    store.save(credentials)
    manager.reset()
    expect(manager.wasRevoked()).toBe(false)
    expect(await manager.getToken()).toMatchObject({
      ok: true,
      token: { accessToken: 'device-token-1' },
    })
  })

  it('reports no_device when no credentials are stored', async () => {
    const fetchFn = vi.fn<typeof fetch>()
    const { manager, scheduler } = createManager({
      fetchFn,
      store: createStore(null),
    })

    expect(await manager.start()).toEqual({ ok: false, error: 'no_device' })
    expect(fetchFn).not.toHaveBeenCalled()
    expect(scheduler.jobs).toHaveLength(0)
  })
})
