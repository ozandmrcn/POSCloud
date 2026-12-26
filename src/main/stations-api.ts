import { readErrorCode, type ApiClientDeps } from './api-client'
import type { PaperWidth, Station } from '../shared/ipc'

export type StationsOutcome =
  | { ok: true; stations: Station[] }
  | { ok: false; error: 'unsupported' | 'unavailable' | 'device_revoked' }

export interface RouteInput {
  printerName: string
  paperWidth: PaperWidth
  copies: number
}

function url(deps: ApiClientDeps, path: string): string {
  return `${deps.baseUrl.replace(/\/+$/, '')}/v1${path}`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** Turns the printer status into the stations as this PC sees them. */
export function toStations(body: unknown, deviceId: string): Station[] | null {
  if (!isRecord(body) || !Array.isArray(body.stations) || !Array.isArray(body.devices)) return null
  const deviceNames = new Map<string, string>()
  for (const device of body.devices) {
    if (isRecord(device) && typeof device.id === 'string' && typeof device.name === 'string') {
      deviceNames.set(device.id, device.name)
    }
  }
  const stations: Station[] = []
  for (const item of body.stations) {
    if (!isRecord(item) || typeof item.stationId !== 'string' || typeof item.name !== 'string') {
      continue
    }
    const route = isRecord(item.route) ? item.route : null
    const mine = route && route.deviceId === deviceId && typeof route.printerName === 'string'
    stations.push({
      id: item.stationId,
      name: item.name,
      isReceiptStation: item.isReceiptStation === true,
      route: mine
        ? {
            printerName: route.printerName as string,
            paperWidth: route.paperWidth === 58 ? 58 : 80,
            copies: typeof route.copies === 'number' ? route.copies : 1,
          }
        : null,
      otherPc: route && !mine ? (deviceNames.get(String(route.deviceId)) ?? '?') : null,
    })
  }
  return stations
}

export async function listStations(
  deps: ApiClientDeps,
  accessToken: string,
  deviceId: string,
): Promise<StationsOutcome> {
  const fetchFn = deps.fetchFn ?? fetch
  try {
    const response = await fetchFn(url(deps, '/printers/status'), {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    if (response.status === 401 && (await readErrorCode(response)) === 'DEVICE_REVOKED') {
      return { ok: false, error: 'device_revoked' }
    }
    // A server that does not let a print device read its stations yet.
    if (response.status === 403) return { ok: false, error: 'unsupported' }
    if (!response.ok) return { ok: false, error: 'unavailable' }
    const stations = toStations(await response.json(), deviceId)
    return stations ? { ok: true, stations } : { ok: false, error: 'unavailable' }
  } catch {
    return { ok: false, error: 'unavailable' }
  }
}

/** Prints the station on this PC (moving it from another one), or stops when `route` is null. */
export async function setStationRoute(
  deps: ApiClientDeps,
  accessToken: string,
  deviceId: string,
  stationId: string,
  route: RouteInput | null,
): Promise<boolean> {
  const fetchFn = deps.fetchFn ?? fetch
  const headers: Record<string, string> = { Authorization: `Bearer ${accessToken}` }
  const init: RequestInit = route
    ? {
        method: 'PUT',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId, ...route }),
      }
    : { method: 'DELETE', headers }
  try {
    const path = `/stations/${encodeURIComponent(stationId)}/route`
    return (await fetchFn(url(deps, path), init)).ok
  } catch {
    return false
  }
}
