export const CONNECTION_STATUSES = [
  'connected',
  'connecting',
  'no_internet',
  'server_unreachable',
  'printer_not_found',
] as const

export type ConnectionStatus = (typeof CONNECTION_STATUSES)[number]

export type RealtimeStatus =
  'connecting' | 'connected' | 'no_device' | 'revoked' | 'no_internet' | 'server_unreachable'

export type StatusTone = 'success' | 'warning' | 'danger'

export interface ConnectionStatusInput {
  readonly connecting: boolean
  readonly online: boolean
  readonly apiReachable: boolean
  readonly printersKnown: boolean
  readonly printersPresent: boolean
}

export function deriveConnectionStatus(input: ConnectionStatusInput): ConnectionStatus {
  if (input.connecting) return 'connecting'
  if (!input.online) return 'no_internet'
  if (!input.apiReachable) return 'server_unreachable'
  if (input.printersKnown && !input.printersPresent) return 'printer_not_found'
  return 'connected'
}

export const STATUS_TONES: Record<ConnectionStatus, StatusTone> = {
  connected: 'success',
  connecting: 'warning',
  no_internet: 'danger',
  server_unreachable: 'danger',
  printer_not_found: 'warning',
}

const STATUS_MESSAGES = {
  connected: 'statusConnected',
  connecting: 'statusConnecting',
  no_internet: 'statusNoInternet',
  server_unreachable: 'statusServerUnreachable',
  printer_not_found: 'statusPrinterNotFound',
} as const

export type StatusMessageKey = (typeof STATUS_MESSAGES)[ConnectionStatus]

export function statusMessageKey(status: ConnectionStatus): StatusMessageKey {
  return STATUS_MESSAGES[status]
}
