import { exchangeDeviceToken, readErrorCode, type ApiClientDeps } from './api-client'
import type { DeviceStore } from './device-store'

export const DEFAULT_REFRESH_MARGIN_MS = 60_000
const RETRY_DELAY_MS = 30_000

export interface DeviceToken {
  accessToken: string
  deviceId: string
  businessId: string
  expiresAt: number
}

export type DeviceTokenErrorCode =
  | 'no_device'
  | 'no_internet'
  | 'invalid_credentials'
  | 'device_revoked'
  | 'rate_limited'
  | 'unknown'

export type DeviceTokenOutcome =
  { ok: true; token: DeviceToken } | { ok: false; error: DeviceTokenErrorCode }

export interface DeviceTokenManagerOptions extends ApiClientDeps {
  deviceStore: DeviceStore
  /** Exchange again this long before the token expires. */
  refreshMarginMs?: number
  now?: () => number
  /** Returns a function that cancels the scheduled callback. */
  schedule?: (delayMs: number, callback: () => void) => () => void
  onRevoked?: () => void
}

function defaultSchedule(delayMs: number, callback: () => void): () => void {
  const timer = setTimeout(callback, Math.max(0, delayMs))
  timer.unref()
  return () => clearTimeout(timer)
}

/**
 * Keeps one short-lived device token fresh in memory and refreshes it before
 * expiry, including while the app sits idle in the tray. The secret never
 * leaves `DeviceStore`; only the token is cached here.
 */
export class DeviceTokenManager {
  private cached: DeviceToken | null = null
  private inflight: Promise<DeviceTokenOutcome> | null = null
  private cancelScheduled: (() => void) | null = null
  private revoked = false
  private readonly now: () => number
  private readonly marginMs: number
  private readonly schedule: (delayMs: number, callback: () => void) => () => void

  constructor(private readonly options: DeviceTokenManagerOptions) {
    this.now = options.now ?? (() => Date.now())
    this.marginMs = options.refreshMarginMs ?? DEFAULT_REFRESH_MARGIN_MS
    this.schedule = options.schedule ?? defaultSchedule
  }

  wasRevoked(): boolean {
    return this.revoked
  }

  /** Called on app start so a paired PC exchanges its secret right away. */
  start(): Promise<DeviceTokenOutcome> {
    return this.getToken()
  }

  async getToken(): Promise<DeviceTokenOutcome> {
    if (this.revoked) return { ok: false, error: 'device_revoked' }
    if (this.inflight) return this.inflight
    if (this.cached && this.cached.expiresAt - this.now() > this.marginMs) {
      return { ok: true, token: this.cached }
    }
    const refreshed = await this.refresh()
    // A transient network error must not drop a token that is still usable.
    if (!refreshed.ok && this.cached && this.cached.expiresAt > this.now()) {
      return { ok: true, token: this.cached }
    }
    return refreshed
  }

  refresh(): Promise<DeviceTokenOutcome> {
    if (this.revoked) return Promise.resolve({ ok: false, error: 'device_revoked' })
    if (this.inflight) return this.inflight
    this.inflight = this.exchange().finally(() => {
      this.inflight = null
    })
    return this.inflight
  }

  /** Clears the revoked state after the PC has been paired with a business again. */
  reset(): void {
    this.clearTimer()
    this.cached = null
    this.revoked = false
  }

  /**
   * Checks any device-authenticated response for `DEVICE_REVOKED` so the PC
   * signs out at once, even if its current token has not expired yet.
   */
  async noteResponse(response: Response): Promise<boolean> {
    if (response.status !== 401) return false
    const code = await readErrorCode(response)
    if (code !== 'DEVICE_REVOKED') return false
    this.markRevoked()
    return true
  }

  markRevoked(): void {
    if (this.revoked) return
    this.revoked = true
    this.clearTimer()
    this.cached = null
    this.options.deviceStore.clear()
    this.options.onRevoked?.()
  }

  private async exchange(): Promise<DeviceTokenOutcome> {
    const credentials = await this.options.deviceStore.load()
    if (!credentials) {
      this.clearTimer()
      return { ok: false, error: 'no_device' }
    }
    const result = await exchangeDeviceToken(
      { baseUrl: this.options.baseUrl, fetchFn: this.options.fetchFn },
      credentials,
    )
    if (!result.ok) {
      if (result.error === 'device_revoked') {
        this.markRevoked()
        return { ok: false, error: 'device_revoked' }
      }
      this.arm(RETRY_DELAY_MS)
      return { ok: false, error: result.error }
    }
    if (this.revoked) return { ok: false, error: 'device_revoked' }

    const token: DeviceToken = {
      accessToken: result.accessToken,
      deviceId: result.deviceId,
      businessId: result.businessId,
      expiresAt: this.now() + result.expiresIn * 1000,
    }
    this.cached = token
    this.arm(Math.max(0, token.expiresAt - this.now() - this.marginMs))
    return { ok: true, token }
  }

  private arm(delayMs: number): void {
    this.clearTimer()
    this.cancelScheduled = this.schedule(delayMs, () => {
      this.cancelScheduled = null
      void this.refresh()
    })
  }

  private clearTimer(): void {
    if (this.cancelScheduled) {
      this.cancelScheduled()
      this.cancelScheduled = null
    }
  }
}
