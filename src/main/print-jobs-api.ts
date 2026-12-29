import type { DeviceToken } from './device-token'

export const PRINT_JOB_KINDS = [
  'KITCHEN_TICKET',
  'BILL_SUMMARY',
  'PAYMENT_SLIP',
  'TEST',
  'TABLE_CODES',
] as const
export type PrintJobKind = (typeof PRINT_JOB_KINDS)[number]

export const PRINT_JOB_STATUSES = [
  'QUEUED',
  'DELIVERED',
  'PRINTED',
  'FAILED',
  'EXPIRED',
  'CANCELLED',
  'UNROUTED',
] as const
export type PrintJobStatus = (typeof PRINT_JOB_STATUSES)[number]

export interface PrintJobLine {
  quantity: number
  name: string
  note: string | null
  lineTotalKurus?: number
}

export interface TableCode {
  tableId: string
  tableName: string
  url: string
}

export interface PrintJobPayload {
  stationName: string
  businessName: string | null
  tableName: string | null
  billLabel: string | null
  staffName: string | null
  lines: PrintJobLine[]
  totalKurus?: number
  discountTotalKurus?: number
  paidKurus?: number
  remainingKurus?: number
  message?: string
  reprint: boolean
  createdAt: string
  noFiscalValueText: string
  /** Only on a `TABLE_CODES` job: the app draws one QR code per address. */
  tableCodes?: TableCode[] | null
  /** The finished page, as the business set it up; printed as it is. */
  document?: { html: string; widthMm: number } | null
}

export interface PrintJob {
  id: string
  stationId: string | null
  stationName: string
  deviceId: string | null
  printerName: string | null
  paperWidth: number
  copies: number
  kind: PrintJobKind
  status: PrintJobStatus
  billId: string | null
  receiptId: string | null
  payload: PrintJobPayload | null
  attempts: number
  errorCode: string | null
  reprintOfId: string | null
  late: boolean
  createdAt: string
  deliveredAt: string | null
  printedAt: string | null
}

export interface ListPrintJobsResponse {
  data: PrintJob[]
  nextCursor?: string | null
}

export type ListPrintJobsOutcome =
  | { ok: true; jobs: PrintJob[] }
  | { ok: false; error: 'no_internet' | 'unauthorized' | 'device_revoked' | 'unknown' }

export interface PrintJobsApiDeps {
  baseUrl: string
  fetchFn?: typeof fetch
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, '')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** Minimal shape check: we only trust jobs that have a string id. */
export function isPrintJob(value: unknown): value is PrintJob {
  return isRecord(value) && typeof value.id === 'string' && typeof value.status === 'string'
}

export async function listDevicePrintJobs(
  deps: PrintJobsApiDeps,
  token: DeviceToken,
): Promise<ListPrintJobsOutcome> {
  const fetchFn = deps.fetchFn ?? fetch
  const url = `${normalizeBaseUrl(deps.baseUrl)}/v1/print-devices/me/jobs`
  let response: Response
  try {
    response = await fetchFn(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token.accessToken}` },
    })
  } catch {
    return { ok: false, error: 'no_internet' }
  }

  if (response.status === 401 || response.status === 403) {
    return { ok: false, error: 'unauthorized' }
  }
  if (!response.ok) return { ok: false, error: 'unknown' }

  let body: unknown
  try {
    body = await response.json()
  } catch {
    return { ok: false, error: 'unknown' }
  }
  if (!isRecord(body) || !Array.isArray(body.data)) {
    return { ok: false, error: 'unknown' }
  }

  const jobs = body.data.filter(isPrintJob)
  return { ok: true, jobs }
}

/** Asks the server to queue a test page on one of this PC's printers; it arrives like any job. */
export async function requestTestPrint(
  deps: PrintJobsApiDeps,
  accessToken: string,
  printerName: string,
  paperWidth: 58 | 80,
): Promise<boolean> {
  const fetchFn = deps.fetchFn ?? fetch
  const url = `${normalizeBaseUrl(deps.baseUrl)}/v1/print-devices/me/test-print`
  try {
    const response = await fetchFn(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ printerName, paperWidth }),
    })
    return response.ok
  } catch {
    return false
  }
}

/** Tells the server how a job ended. The first result wins; a repeat changes nothing. */
export async function reportPrintResult(
  deps: PrintJobsApiDeps,
  accessToken: string,
  jobId: string,
  status: 'PRINTED' | 'FAILED',
  errorCode?: string,
): Promise<Response | null> {
  const fetchFn = deps.fetchFn ?? fetch
  const url = `${normalizeBaseUrl(deps.baseUrl)}/v1/print-jobs/${encodeURIComponent(jobId)}/result`
  try {
    return await fetchFn(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ status, ...(errorCode ? { errorCode } : {}) }),
    })
  } catch {
    return null
  }
}
