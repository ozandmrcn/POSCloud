import { describe, expect, it, vi } from 'vitest'
import { computeReconnectDelay, RealtimeClient, type RealtimeSocket } from './realtime-client'
import type { DeviceTokenManager } from './device-token'
import type { PrintJob } from './print-jobs-api'

const baseUrl = 'https://api.example.test'
const credentialsToken = {
  accessToken: 'device-token-1',
  deviceId: '00000000-0000-4000-8000-000000000001',
  businessId: '00000000-0000-4000-8000-000000000002',
  expiresAt: Date.now() + 60_000,
}

const sampleJob: PrintJob = {
  id: '00000000-0000-4000-8000-000000000010',
  stationId: null,
  stationName: 'Mutfak',
  deviceId: credentialsToken.deviceId,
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

type Listener = (...args: unknown[]) => void

class FakeSocket implements RealtimeSocket {
  connected = false
  readonly listeners = new Map<string, Listener[]>()
  readonly connect = vi.fn(() => {
    /* test drives connect via emit('connect') */
  })
  readonly disconnect = vi.fn(() => {
    this.connected = false
  })
  readonly removeAllListeners = vi.fn(() => {
    this.listeners.clear()
  })

  on(event: string, listener: Listener): RealtimeSocket {
    const list = this.listeners.get(event) ?? []
    list.push(listener)
    this.listeners.set(event, list)
    return this
  }

  emit(event: string, ...args: unknown[]): void {
    if (event === 'connect') this.connected = true
    if (event === 'disconnect') this.connected = false
    for (const listener of this.listeners.get(event) ?? []) listener(...args)
  }
}

interface Scheduled {
  delayMs: number
  callback: () => void
  cancelled: boolean
}

function createScheduler() {
  const jobs: Scheduled[] = []
  const schedule = (delayMs: number, callback: () => void) => {
    const job: Scheduled = { delayMs, callback, cancelled: false }
    jobs.push(job)
    return () => {
      job.cancelled = true
    }
  }
  return { jobs, schedule }
}

const flush = () => new Promise<void>((resolve) => setImmediate(resolve))

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function makeTokenManager(
  outcome: { ok: true; token: typeof credentialsToken } | { ok: false; error: string },
) {
  return {
    getToken: vi.fn().mockResolvedValue(outcome),
    refresh: vi.fn().mockResolvedValue(outcome),
    start: vi.fn(),
    wasRevoked: vi.fn().mockReturnValue(outcome.ok ? false : outcome.error === 'device_revoked'),
    reset: vi.fn(),
    noteResponse: vi.fn(),
    markRevoked: vi.fn(),
  } as unknown as DeviceTokenManager
}

describe('computeReconnectDelay', () => {
  it('grows with attempts, capped at max, and applies jitter', () => {
    expect(computeReconnectDelay(0, 1000, 30_000, 0)).toBe(500)
    expect(computeReconnectDelay(0, 1000, 30_000, 1)).toBe(1000)
    expect(computeReconnectDelay(1, 1000, 30_000, 1)).toBe(2000)
    expect(computeReconnectDelay(2, 1000, 30_000, 1)).toBe(4000)
    expect(computeReconnectDelay(10, 1000, 30_000, 1)).toBe(30_000)
  })
})

describe('RealtimeClient', () => {
  it('connects with the device token, pulls pending jobs on connect, then polls every 60s', async () => {
    const scheduler = createScheduler()
    const socket = new FakeSocket()
    const tokenManager = makeTokenManager({ ok: true, token: credentialsToken })
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ data: [sampleJob] })) // on connect
      .mockResolvedValueOnce(jsonResponse({ data: [] })) // interval
    const onJobs = vi.fn()
    const statuses: string[] = []

    const client = new RealtimeClient({
      baseUrl,
      deviceTokenManager: tokenManager,
      fetchFn,
      schedule: scheduler.schedule,
      random: () => 1,
      onJobs,
      onStatusChange: (s) => statuses.push(s),
      createSocket: () => socket,
    })

    client.start()
    await flush()

    expect(tokenManager.getToken).toHaveBeenCalled()
    expect(socket.connect).toHaveBeenCalledTimes(1)
    expect(statuses).toContain('connecting')

    socket.emit('connect')
    await flush()

    expect(statuses).toContain('connected')
    expect(fetchFn).toHaveBeenCalledTimes(1)
    expect(onJobs).toHaveBeenCalledWith([sampleJob])

    // Pull timer scheduled (60s)
    const pullJob = scheduler.jobs.find((j) => j.delayMs === 60_000 && !j.cancelled)
    expect(pullJob).toBeTruthy()
    pullJob?.callback()
    await flush()
    expect(fetchFn).toHaveBeenCalledTimes(2)

    client.stop()
  })

  it('delivers print.job events from the socket', async () => {
    const scheduler = createScheduler()
    const socket = new FakeSocket()
    const tokenManager = makeTokenManager({ ok: true, token: credentialsToken })
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ data: [] }))
    const onJobs = vi.fn()

    const client = new RealtimeClient({
      baseUrl,
      deviceTokenManager: tokenManager,
      fetchFn,
      schedule: scheduler.schedule,
      random: () => 1,
      onJobs,
      createSocket: () => socket,
    })

    client.start()
    await flush()
    socket.emit('connect')
    await flush()
    onJobs.mockClear()

    socket.emit('print.job', { job: sampleJob })
    expect(onJobs).toHaveBeenCalledWith([sampleJob])

    client.stop()
  })

  it('reconnects with growing delay after disconnect', async () => {
    const scheduler = createScheduler()
    const sockets: FakeSocket[] = []
    const tokenManager = makeTokenManager({ ok: true, token: credentialsToken })
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ data: [] }))

    const client = new RealtimeClient({
      baseUrl,
      deviceTokenManager: tokenManager,
      fetchFn,
      schedule: scheduler.schedule,
      random: () => 1,
      baseReconnectDelayMs: 1000,
      maxReconnectDelayMs: 30_000,
      createSocket: () => {
        const s = new FakeSocket()
        sockets.push(s)
        return s
      },
    })

    client.start()
    await flush()
    const firstSocket = sockets[0]
    expect(firstSocket).toBeDefined()
    if (!firstSocket) throw new Error('socket not created')

    firstSocket.emit('connect')
    await flush()

    firstSocket.emit('disconnect')
    await flush()

    // First reconnect delay: attempt 0 => 1000 * 1.0
    const reconnect1 = scheduler.jobs.find((j) => j.delayMs === 1000 && !j.cancelled)
    expect(reconnect1).toBeTruthy()

    reconnect1?.callback()
    await flush()
    expect(sockets.length).toBeGreaterThanOrEqual(1) // reconnect reuses or recreates
    // Force another disconnect to trigger another backoff.
    const last = sockets[sockets.length - 1]
    expect(last).toBeDefined()
    if (!last) throw new Error('socket not created')
    last.emit('disconnect')
    await flush()

    const reconnect2 = scheduler.jobs.find((j) => j.delayMs === 2000 && !j.cancelled)
    expect(reconnect2).toBeTruthy()

    client.stop()
  })

  it('refreshes token and reconnects on connect_error (e.g. expired token)', async () => {
    const scheduler = createScheduler()
    const sockets: FakeSocket[] = []
    const tokenManager = {
      getToken: vi
        .fn()
        .mockResolvedValue({ ok: true, token: credentialsToken })
        .mockResolvedValueOnce({ ok: true, token: credentialsToken })
        .mockResolvedValue({
          ok: true,
          token: { ...credentialsToken, accessToken: 'device-token-2' },
        }),
      refresh: vi.fn().mockResolvedValue({
        ok: true,
        token: { ...credentialsToken, accessToken: 'device-token-2' },
      }),
      wasRevoked: vi.fn().mockReturnValue(false),
      start: vi.fn(),
      reset: vi.fn(),
      noteResponse: vi.fn(),
      markRevoked: vi.fn(),
    } as unknown as DeviceTokenManager
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ data: [] }))

    const client = new RealtimeClient({
      baseUrl,
      deviceTokenManager: tokenManager,
      fetchFn,
      schedule: scheduler.schedule,
      random: () => 1,
      createSocket: () => {
        const s = new FakeSocket()
        sockets.push(s)
        return s
      },
    })

    client.start()
    await flush()
    const firstSocket = sockets[0]
    expect(firstSocket).toBeDefined()
    if (!firstSocket) throw new Error('socket not created')
    firstSocket.emit('connect_error', new Error('unauthorized'))
    await flush()

    expect(tokenManager.refresh).toHaveBeenCalled()
    // A reconnect should be scheduled after the token refresh.
    const reconnect = scheduler.jobs.find((j) => !j.cancelled && j.delayMs > 0)
    expect(reconnect).toBeTruthy()

    client.stop()
  })

  it('stops and reports revoked when token refresh reports device_revoked', async () => {
    const scheduler = createScheduler()
    const socket = new FakeSocket()
    const tokenManager = makeTokenManager({ ok: false, error: 'device_revoked' })
    const fetchFn = vi.fn<typeof fetch>()
    const statuses: string[] = []

    const client = new RealtimeClient({
      baseUrl,
      deviceTokenManager: tokenManager,
      fetchFn,
      schedule: scheduler.schedule,
      random: () => 1,
      onStatusChange: (s) => statuses.push(s),
      createSocket: () => socket,
    })

    client.start()
    await flush()

    expect(statuses).toContain('revoked')
    expect(client.isRunning()).toBe(false)
    expect(socket.connect).not.toHaveBeenCalled()
  })

  it('reports no internet when the token exchange cannot reach the API', async () => {
    const scheduler = createScheduler()
    const socket = new FakeSocket()
    const tokenManager = makeTokenManager({ ok: false, error: 'no_internet' })
    const statuses: string[] = []

    const client = new RealtimeClient({
      baseUrl,
      deviceTokenManager: tokenManager,
      fetchFn: vi.fn<typeof fetch>(),
      schedule: scheduler.schedule,
      random: () => 1,
      onStatusChange: (status) => statuses.push(status),
      createSocket: () => socket,
    })

    client.start()
    await flush()

    expect(statuses).toContain('no_internet')
    expect(socket.connect).not.toHaveBeenCalled()
    client.stop()
  })

  it('reports server unreachable for an unknown token error', async () => {
    const scheduler = createScheduler()
    const socket = new FakeSocket()
    const tokenManager = makeTokenManager({ ok: false, error: 'unknown' })
    const statuses: string[] = []

    const client = new RealtimeClient({
      baseUrl,
      deviceTokenManager: tokenManager,
      fetchFn: vi.fn<typeof fetch>(),
      schedule: scheduler.schedule,
      random: () => 1,
      onStatusChange: (status) => statuses.push(status),
      createSocket: () => socket,
    })

    client.start()
    await flush()

    expect(statuses).toContain('server_unreachable')
    expect(socket.connect).not.toHaveBeenCalled()
    client.stop()
  })

  it('retries later when there is no device yet', async () => {
    const scheduler = createScheduler()
    const socket = new FakeSocket()
    const tokenManager = makeTokenManager({ ok: false, error: 'no_device' })
    const fetchFn = vi.fn<typeof fetch>()
    const statuses: string[] = []

    const client = new RealtimeClient({
      baseUrl,
      deviceTokenManager: tokenManager,
      fetchFn,
      schedule: scheduler.schedule,
      random: () => 1,
      onStatusChange: (s) => statuses.push(s),
      createSocket: () => socket,
    })

    client.start()
    await flush()

    expect(statuses).toContain('no_device')
    expect(client.isRunning()).toBe(true)
    const retry = scheduler.jobs.find((j) => !j.cancelled)
    expect(retry).toBeTruthy()
    client.stop()
  })
})

describe('RealtimeClient retries', () => {
  it('keeps showing no internet while it retries', async () => {
    const scheduler = createScheduler()
    const statuses: string[] = []
    const client = new RealtimeClient({
      baseUrl,
      deviceTokenManager: makeTokenManager({ ok: false, error: 'no_internet' }),
      schedule: scheduler.schedule,
      random: () => 1,
      onStatusChange: (status) => statuses.push(status),
      createSocket: () => new FakeSocket(),
    })

    client.start()
    await flush()
    scheduler.jobs.at(-1)?.callback()
    await flush()

    expect(statuses).toEqual(['connecting', 'no_internet', 'no_internet'])
    client.stop()
  })
})
