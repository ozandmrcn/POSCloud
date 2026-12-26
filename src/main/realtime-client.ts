import { io } from 'socket.io-client'
import type { DeviceToken, DeviceTokenManager, DeviceTokenErrorCode } from './device-token'
import type { RealtimeStatus } from '../shared/connection-status'
export type { RealtimeStatus } from '../shared/connection-status'
import { listDevicePrintJobs, type PrintJob } from './print-jobs-api'

export const REALTIME_NAMESPACE = '/ws'
export const PRINT_JOB_EVENT = 'print.job'
export const PULL_INTERVAL_MS = 60_000
export const MAX_RECONNECT_DELAY_MS = 30_000
export const BASE_RECONNECT_DELAY_MS = 1_000

export interface RealtimeClientOptions {
  baseUrl: string
  deviceTokenManager: DeviceTokenManager
  fetchFn?: typeof fetch
  now?: () => number
  random?: () => number
  schedule?: (delayMs: number, callback: () => void) => () => void
  pullIntervalMs?: number
  maxReconnectDelayMs?: number
  baseReconnectDelayMs?: number
  onStatusChange?: (status: RealtimeStatus) => void
  onJobs?: (jobs: PrintJob[]) => void
  /** For tests: inject a socket factory. */
  createSocket?: (url: string, token: string) => RealtimeSocket
}

export interface RealtimeSocket {
  connected: boolean
  on(event: string, listener: (...args: unknown[]) => void): RealtimeSocket
  connect(): void
  disconnect(): void
  removeAllListeners(): void
}

function defaultSchedule(delayMs: number, callback: () => void): () => void {
  const timer = setTimeout(callback, Math.max(0, delayMs))
  timer.unref()
  return () => clearTimeout(timer)
}

function defaultCreateSocket(url: string, token: string): RealtimeSocket {
  return io(url, {
    transports: ['websocket'],
    auth: { token },
    autoConnect: false,
    reconnection: false,
  }) as unknown as RealtimeSocket
}

/**
 * Keeps the device realtime connection alive (Phase 21.3 / plan 2.1).
 *
 * - Connects with the current device token (auth handshake).
 * - Pulls pending jobs after every connect and every 60 seconds.
 * - Reconnects with growing delay.
 * - On a connect/auth error: refreshes the token once (handles expired token) and retries.
 * - On DEVICE_REVOKED: stops and lets DeviceTokenManager drive the sign-out flow.
 */
export class RealtimeClient {
  private socket: RealtimeSocket | null = null
  private socketToken: string | null = null
  private stopped = true
  private connecting = false
  private reconnectAttempt = 0
  private cancelReconnect: (() => void) | null = null
  private pullTimer: (() => void) | null = null
  private readonly pullIntervalMs: number
  private readonly maxReconnectDelayMs: number
  private readonly baseReconnectDelayMs: number
  private readonly random: () => number
  private readonly schedule: (delayMs: number, callback: () => void) => () => void
  private readonly createSocket: (url: string, token: string) => RealtimeSocket

  constructor(private readonly options: RealtimeClientOptions) {
    this.pullIntervalMs = options.pullIntervalMs ?? PULL_INTERVAL_MS
    this.maxReconnectDelayMs = options.maxReconnectDelayMs ?? MAX_RECONNECT_DELAY_MS
    this.baseReconnectDelayMs = options.baseReconnectDelayMs ?? BASE_RECONNECT_DELAY_MS
    this.random = options.random ?? Math.random
    this.schedule = options.schedule ?? defaultSchedule
    this.createSocket = options.createSocket ?? defaultCreateSocket
  }

  start(): void {
    if (!this.stopped) return
    this.stopped = false
    this.reconnectAttempt = 0
    void this.connect()
  }

  stop(): void {
    this.stopped = true
    this.clearReconnect()
    this.clearPullTimer()
    this.teardownSocket()
  }

  isRunning(): boolean {
    return !this.stopped
  }

  private emitStatus(status: RealtimeStatus): void {
    this.options.onStatusChange?.(status)
  }

  private endpoint(): string {
    const base = this.options.baseUrl.replace(/\/+$/, '')
    return `${base}${REALTIME_NAMESPACE}`
  }

  private async connect(): Promise<void> {
    if (this.stopped || this.connecting) return
    if (this.socket?.connected) return

    this.connecting = true
    // A retry keeps showing why the last try failed until it succeeds.
    if (this.reconnectAttempt === 0) this.emitStatus('connecting')
    try {
      const tokenResult = await this.options.deviceTokenManager.getToken()
      if (this.stopped) return
      if (!tokenResult.ok) {
        await this.handleTokenFailure(tokenResult)
        return
      }

      this.openSocket(tokenResult.token)
    } finally {
      this.connecting = false
    }
  }

  private async handleTokenFailure(
    result: Extract<Awaited<ReturnType<DeviceTokenManager['getToken']>>, { ok: false }>,
  ): Promise<void> {
    if (result.error === 'device_revoked') {
      this.emitStatus('revoked')
      this.stop()
      return
    }
    if (result.error === 'no_device') {
      this.emitStatus('no_device')
      // No device to connect; wait and retry (a pairing may happen later).
      this.scheduleReconnect()
      return
    }
    // Distinguish a network outage from a server that is up but not answering.
    this.emitStatus(this.statusForTokenError(result.error))
    this.scheduleReconnect()
  }

  private statusForTokenError(error: DeviceTokenErrorCode): RealtimeStatus {
    switch (error) {
      case 'device_revoked':
        return 'revoked'
      case 'no_device':
        return 'no_device'
      case 'no_internet':
        return 'no_internet'
      case 'invalid_credentials':
      case 'rate_limited':
      case 'unknown':
        return 'server_unreachable'
    }
  }

  private openSocket(token: DeviceToken): void {
    // Reuse a socket when the token is unchanged to avoid churn.
    if (this.socket && this.socketToken === token.accessToken) {
      if (!this.socket.connected) this.socket.connect()
      return
    }

    this.teardownSocket()
    const socket = this.createSocket(this.endpoint(), token.accessToken)
    this.socket = socket
    this.socketToken = token.accessToken

    socket.on('connect', () => {
      if (this.stopped || this.socket !== socket) return
      this.reconnectAttempt = 0
      this.emitStatus('connected')
      void this.pullPendingJobs()
      this.startPullTimer()
    })

    socket.on(PRINT_JOB_EVENT, (payload: unknown) => {
      if (this.stopped || this.socket !== socket) return
      const job = extractJob(payload)
      if (job) this.options.onJobs?.([job])
    })

    socket.on('disconnect', () => {
      if (this.stopped || this.socket !== socket) return
      this.clearPullTimer()
      this.emitStatus('connecting')
      this.scheduleReconnect()
    })

    socket.on('connect_error', () => {
      if (this.stopped || this.socket !== socket) return
      void this.handleConnectError()
    })

    socket.connect()
  }

  private async handleConnectError(): Promise<void> {
    this.clearPullTimer()
    // A connect_error can mean an expired/invalid token. Refresh once and
    // reconnect with the new token. DeviceTokenManager will mark revocation
    // if the server says DEVICE_REVOKED.
    const outcome = await this.options.deviceTokenManager.refresh()
    if (this.stopped) return
    if (!outcome.ok) {
      await this.handleTokenFailure(outcome)
      return
    }
    // Fresh token available: force a new socket with it and retry with backoff. A second failure
    // with a fresh token means the realtime server does not answer.
    this.emitStatus(this.reconnectAttempt === 0 ? 'connecting' : 'server_unreachable')
    this.teardownSocket()
    this.scheduleReconnect()
  }

  private async pullPendingJobs(): Promise<void> {
    if (this.stopped) return
    const tokenResult = await this.options.deviceTokenManager.getToken()
    if (this.stopped) return
    if (!tokenResult.ok) {
      await this.handleTokenFailure(tokenResult)
      return
    }
    const result = await listDevicePrintJobs(
      { baseUrl: this.options.baseUrl, fetchFn: this.options.fetchFn },
      tokenResult.token,
    )
    if (this.stopped) return
    if (!result.ok) {
      if (result.error === 'unauthorized') {
        // Token may be stale/revoked. Let the manager decide.
        const check = await this.options.deviceTokenManager.refresh()
        if (!check.ok) await this.handleTokenFailure(check)
      }
      return
    }
    if (result.jobs.length > 0) {
      this.options.onJobs?.(result.jobs)
    }
  }

  private startPullTimer(): void {
    this.clearPullTimer()
    this.pullTimer = this.schedule(this.pullIntervalMs, () => {
      this.pullTimer = null
      void this.pullPendingJobs().finally(() => {
        if (!this.stopped && this.socket?.connected) this.startPullTimer()
      })
    })
  }

  private clearPullTimer(): void {
    if (this.pullTimer) {
      this.pullTimer()
      this.pullTimer = null
    }
  }

  private scheduleReconnect(overrideDelayMs?: number): void {
    if (this.stopped) return
    this.clearReconnect()
    const delay =
      overrideDelayMs ??
      computeReconnectDelay(
        this.reconnectAttempt,
        this.baseReconnectDelayMs,
        this.maxReconnectDelayMs,
        this.random(),
      )
    this.reconnectAttempt += 1
    this.cancelReconnect = this.schedule(delay, () => {
      this.cancelReconnect = null
      void this.connect()
    })
  }

  private clearReconnect(): void {
    if (this.cancelReconnect) {
      this.cancelReconnect()
      this.cancelReconnect = null
    }
  }

  private teardownSocket(): void {
    if (this.socket) {
      this.socket.removeAllListeners()
      this.socket.disconnect()
      this.socket = null
      this.socketToken = null
    }
  }
}

export function computeReconnectDelay(
  attempt: number,
  baseMs: number,
  maxMs: number,
  randomValue: number,
): number {
  const exp = Math.min(maxMs, baseMs * 2 ** Math.max(0, attempt))
  // Small jitter (0.5x - 1.0x) to avoid thundering herd.
  const jitter = 0.5 + Math.max(0, Math.min(1, randomValue)) * 0.5
  return Math.round(exp * jitter)
}

function extractJob(payload: unknown): PrintJob | null {
  if (typeof payload !== 'object' || payload === null) return null
  const record = payload as Record<string, unknown>
  const job = record.job
  if (typeof job !== 'object' || job === null) return null
  const j = job as Record<string, unknown>
  if (typeof j.id !== 'string') return null
  return j as unknown as PrintJob
}
