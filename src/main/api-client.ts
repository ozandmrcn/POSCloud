import type { BusinessSummary } from '../shared/ipc'
import type { DeviceCredentials } from './device-store'

export type LoginApiResult =
  | { ok: true; accessToken: string; refreshToken: string; businesses: BusinessSummary[] }
  | { ok: false; error: 'invalid_credentials' | 'rate_limited' | 'no_internet' | 'unknown' }

export interface ApiClientDeps {
  baseUrl: string
  fetchFn?: typeof fetch
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, '')
}

const BUSINESS_ROLES = ['OWNER', 'MANAGER', 'CASHIER', 'WAITER'] as const

function isBusinessSummary(value: unknown): value is BusinessSummary {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (
    typeof record.businessId === 'string' &&
    typeof record.businessName === 'string' &&
    BUSINESS_ROLES.some((role) => role === record.role) &&
    typeof record.status === 'string'
  )
}

export async function loginWithPassword(
  deps: ApiClientDeps,
  email: string,
  password: string,
): Promise<LoginApiResult> {
  const fetchFn = deps.fetchFn ?? fetch
  const url = `${normalizeBaseUrl(deps.baseUrl)}/v1/auth/login`

  let response: Response
  try {
    response = await fetchFn(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
  } catch {
    return { ok: false, error: 'no_internet' }
  }

  if (response.status === 400 || response.status === 401) {
    return { ok: false, error: 'invalid_credentials' }
  }
  if (response.status === 429) {
    return { ok: false, error: 'rate_limited' }
  }
  if (!response.ok) {
    return { ok: false, error: 'unknown' }
  }

  let data: unknown
  try {
    data = await response.json()
  } catch {
    return { ok: false, error: 'unknown' }
  }

  if (typeof data !== 'object' || data === null) {
    return { ok: false, error: 'unknown' }
  }
  const record = data as Record<string, unknown>
  if (
    typeof record.accessToken !== 'string' ||
    typeof record.refreshToken !== 'string' ||
    !Array.isArray(record.businesses) ||
    !record.businesses.every(isBusinessSummary)
  ) {
    return { ok: false, error: 'unknown' }
  }

  return {
    ok: true,
    accessToken: record.accessToken,
    refreshToken: record.refreshToken,
    businesses: record.businesses,
  }
}

export type SwitchBusinessApiResult =
  | { ok: true; accessToken: string; refreshToken: string }
  | { ok: false; error: 'no_internet' | 'unauthorized' | 'unknown' }

/** Makes the user tokens act for one business; pairing connects the PC to that business. */
export async function switchBusiness(
  deps: ApiClientDeps,
  accessToken: string,
  businessId: string,
): Promise<SwitchBusinessApiResult> {
  const fetchFn = deps.fetchFn ?? fetch
  const url = `${normalizeBaseUrl(deps.baseUrl)}/v1/auth/switch-business`
  let response: Response
  try {
    response = await fetchFn(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ businessId }),
    })
  } catch {
    return { ok: false, error: 'no_internet' }
  }
  if (response.status === 401) return { ok: false, error: 'unauthorized' }
  if (!response.ok) return { ok: false, error: 'unknown' }
  let data: unknown
  try {
    data = await response.json()
  } catch {
    return { ok: false, error: 'unknown' }
  }
  if (typeof data !== 'object' || data === null) return { ok: false, error: 'unknown' }
  const record = data as Record<string, unknown>
  if (typeof record.accessToken !== 'string' || typeof record.refreshToken !== 'string') {
    return { ok: false, error: 'unknown' }
  }
  return { ok: true, accessToken: record.accessToken, refreshToken: record.refreshToken }
}

export type PairDeviceResult =
  | { ok: true; deviceId: string; deviceSecret: string }
  | { ok: false; error: 'no_internet' | 'unauthorized' | 'forbidden' | 'conflict' | 'unknown' }

export async function pairPrintDevice(
  deps: ApiClientDeps,
  accessToken: string,
  name: string,
  platform: string,
  appVersion: string,
): Promise<PairDeviceResult> {
  const fetchFn = deps.fetchFn ?? fetch
  const url = `${normalizeBaseUrl(deps.baseUrl)}/v1/print-devices`
  let response: Response
  try {
    response = await fetchFn(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ name, platform, appVersion }),
    })
  } catch {
    return { ok: false, error: 'no_internet' }
  }
  if (response.status === 401) return { ok: false, error: 'unauthorized' }
  // The member may not connect printers in this business.
  if (response.status === 403) return { ok: false, error: 'forbidden' }
  if (response.status === 409) {
    return { ok: false, error: 'conflict' }
  }
  if (!response.ok) {
    return { ok: false, error: 'unknown' }
  }
  let data: unknown
  try {
    data = await response.json()
  } catch {
    return { ok: false, error: 'unknown' }
  }
  if (typeof data !== 'object' || data === null) {
    return { ok: false, error: 'unknown' }
  }
  const record = data as Record<string, unknown>
  if (typeof record.deviceId !== 'string' || typeof record.deviceSecret !== 'string') {
    return { ok: false, error: 'unknown' }
  }
  return { ok: true, deviceId: record.deviceId, deviceSecret: record.deviceSecret }
}

export type DeviceTokenApiResult =
  | { ok: true; accessToken: string; expiresIn: number; deviceId: string; businessId: string }
  | {
      ok: false
      error: 'no_internet' | 'invalid_credentials' | 'device_revoked' | 'rate_limited' | 'unknown'
    }

export type RevokeSelfDeviceResult =
  { ok: true } | { ok: false; error: 'no_internet' | 'unauthorized' | 'device_revoked' | 'unknown' }

/** Trades the stored device credential for a short-lived device access token. */
export async function exchangeDeviceToken(
  deps: ApiClientDeps,
  credentials: DeviceCredentials,
): Promise<DeviceTokenApiResult> {
  const fetchFn = deps.fetchFn ?? fetch
  const url = `${normalizeBaseUrl(deps.baseUrl)}/v1/print-devices/token`
  let response: Response
  try {
    response = await fetchFn(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deviceId: credentials.deviceId,
        deviceSecret: credentials.deviceSecret,
      }),
    })
  } catch {
    return { ok: false, error: 'no_internet' }
  }
  if (response.status === 401) {
    const code = await readErrorCode(response)
    return {
      ok: false,
      error: code === 'DEVICE_REVOKED' ? 'device_revoked' : 'invalid_credentials',
    }
  }
  if (response.status === 429) return { ok: false, error: 'rate_limited' }
  if (!response.ok) return { ok: false, error: 'unknown' }

  let data: unknown
  try {
    data = await response.json()
  } catch {
    return { ok: false, error: 'unknown' }
  }
  if (typeof data !== 'object' || data === null) return { ok: false, error: 'unknown' }
  const record = data as Record<string, unknown>
  if (
    typeof record.accessToken !== 'string' ||
    record.accessToken.length === 0 ||
    typeof record.expiresIn !== 'number' ||
    !Number.isFinite(record.expiresIn) ||
    record.expiresIn <= 0 ||
    record.deviceId !== credentials.deviceId ||
    typeof record.businessId !== 'string' ||
    record.businessId.length === 0
  ) {
    return { ok: false, error: 'unknown' }
  }
  return {
    ok: true,
    accessToken: record.accessToken,
    expiresIn: record.expiresIn,
    deviceId: record.deviceId,
    businessId: record.businessId,
  }
}

/**
 * Revokes the calling device using its own device access token ("change business").
 * The backend returns 204 when revoked and also when it was already revoked.
 */
export async function revokeSelfPrintDevice(
  deps: ApiClientDeps,
  accessToken: string,
): Promise<RevokeSelfDeviceResult> {
  const fetchFn = deps.fetchFn ?? fetch
  const url = `${normalizeBaseUrl(deps.baseUrl)}/v1/print-devices/me`
  let response: Response
  try {
    response = await fetchFn(url, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
  } catch {
    return { ok: false, error: 'no_internet' }
  }
  if (response.status === 204) return { ok: true }
  if (response.status === 401) {
    const code = await readErrorCode(response)
    return { ok: false, error: code === 'DEVICE_REVOKED' ? 'device_revoked' : 'unauthorized' }
  }
  if (!response.ok) return { ok: false, error: 'unknown' }
  return { ok: true }
}

export type SetDevicePrintersOutcome =
  { ok: true } | { ok: false; error: 'no_internet' | 'unauthorized' | 'device_revoked' | 'unknown' }

/** Reports the PC's local printers to the server; replaces the previous list. */
export async function setDevicePrinters(
  deps: ApiClientDeps,
  accessToken: string,
  printers: { name: string; isDefault: boolean }[],
): Promise<SetDevicePrintersOutcome> {
  const fetchFn = deps.fetchFn ?? fetch
  const url = `${normalizeBaseUrl(deps.baseUrl)}/v1/print-devices/me/printers`
  let response: Response
  try {
    response = await fetchFn(url, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ printers }),
    })
  } catch {
    return { ok: false, error: 'no_internet' }
  }
  if (response.status === 401 || response.status === 403) {
    const code = await readErrorCode(response)
    return { ok: false, error: code === 'DEVICE_REVOKED' ? 'device_revoked' : 'unauthorized' }
  }
  if (!response.ok) return { ok: false, error: 'unknown' }
  return { ok: true }
}

/** Reads `error.code` from the backend's `{ error: { code, message } }` payload. */
export async function readErrorCode(response: Response): Promise<string | null> {
  let body: unknown
  try {
    body = await response.json()
  } catch {
    return null
  }
  if (typeof body !== 'object' || body === null) return null
  const record = body as Record<string, unknown>
  const error = record.error
  const source =
    typeof error === 'object' && error !== null ? (error as Record<string, unknown>) : record
  return typeof source.code === 'string' ? source.code : null
}

export type PrintSettingsOutcome = { ok: true; enabled: boolean } | { ok: false }

/** Reads the business's auto-send setting, or changes it when `enabled` is given. */
export async function printSettings(
  deps: ApiClientDeps,
  accessToken: string,
  enabled?: boolean,
): Promise<PrintSettingsOutcome> {
  const fetchFn = deps.fetchFn ?? fetch
  const url = `${normalizeBaseUrl(deps.baseUrl)}/v1/print-settings`
  const headers: Record<string, string> = { Authorization: `Bearer ${accessToken}` }
  const init: RequestInit =
    enabled === undefined
      ? { method: 'GET', headers }
      : {
          method: 'PATCH',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ autoSendToKitchen: enabled }),
        }
  try {
    const response = await fetchFn(url, init)
    if (!response.ok) return { ok: false }
    const data = (await response.json()) as { autoSendToKitchen?: unknown }
    return typeof data.autoSendToKitchen === 'boolean'
      ? { ok: true, enabled: data.autoSendToKitchen }
      : { ok: false }
  } catch {
    return { ok: false }
  }
}

/** This PC's name and the business it prints for. */
export async function getDeviceMe(
  deps: ApiClientDeps,
  accessToken: string,
): Promise<{ name: string; businessName: string } | null> {
  const fetchFn = deps.fetchFn ?? fetch
  const url = `${normalizeBaseUrl(deps.baseUrl)}/v1/print-devices/me`
  try {
    const response = await fetchFn(url, { headers: { Authorization: `Bearer ${accessToken}` } })
    if (!response.ok) return null
    const data = (await response.json()) as { name?: unknown; businessName?: unknown }
    return typeof data.name === 'string' && typeof data.businessName === 'string'
      ? { name: data.name, businessName: data.businessName }
      : null
  } catch {
    return null
  }
}
