import type { BusinessSummary } from '../shared/ipc'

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

function isBusinessSummary(value: unknown): value is BusinessSummary {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (
    typeof record.businessId === 'string' &&
    typeof record.businessName === 'string' &&
    (record.role === 'OWNER' || record.role === 'CASHIER' || record.role === 'WAITER') &&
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
export type PairDeviceResult =
  | { ok: true; deviceId: string; deviceSecret: string }
  | { ok: false; error: 'no_internet' | 'unauthorized' | 'conflict' | 'unknown' }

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
  if (response.status === 401 || response.status === 403) {
    return { ok: false, error: 'unauthorized' }
  }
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
