// Contract between the main process and the renderer. Channels and payload types live here.
import type { ConnectionStatus } from './connection-status'
import type { Language } from './i18n'

export interface AppInfo {
  version: string
}

export type BusinessRole = 'OWNER' | 'MANAGER' | 'CASHIER' | 'WAITER'

export interface BusinessSummary {
  businessId: string
  businessName: string
  role: BusinessRole
  status: string
}

export interface LoginInput {
  email: string
  password: string
}

export type LoginErrorCode = 'invalid_credentials' | 'rate_limited' | 'no_internet' | 'unknown'

export type LoginResult =
  { ok: true; businesses: BusinessSummary[] } | { ok: false; error: LoginErrorCode }

export interface DeviceStatus {
  paired: boolean
  revoked: boolean
}

export type ChangeBusinessResult = { ok: true } | { ok: false; error: 'no_internet' | 'unknown' }

export interface RecentPrint {
  id: string
  station: string
  status: 'PRINTED' | 'FAILED'
  at: string
}

export interface IpcContract {
  'prints:getRecent': { args: []; result: RecentPrint[] }
  'app:getInfo': { args: []; result: AppInfo }
  'settings:getLanguage': { args: []; result: Language }
  'settings:setLanguage': { args: [Language]; result: Language }
  'auth:login': { args: [LoginInput]; result: LoginResult }
  'auth:pair': { args: [string]; result: PairDeviceResult }
  'device:getStatus': { args: []; result: DeviceStatus }
  'status:get': { args: []; result: ConnectionStatus }
  'device:changeBusiness': { args: []; result: ChangeBusinessResult }
}

export type PairDeviceResult =
  | { ok: true }
  | { ok: false; error: 'unauthorized' | 'forbidden' | 'conflict' | 'no_internet' | 'unknown' }

export type IpcChannel = keyof IpcContract

/** Main-to-renderer events, delivered only through the preload bridge. */
export interface IpcEventContract {
  'device:revoked': []
  'status:changed': [ConnectionStatus]
  'prints:changed': []
}

export type IpcEventChannel = keyof IpcEventContract

/** What the preload script exposes as `window.posCloud`. */
export interface PosCloudApi {
  getAppInfo: () => Promise<AppInfo>
  getLanguage: () => Promise<Language>
  setLanguage: (language: Language) => Promise<Language>
  login: (input: LoginInput) => Promise<LoginResult>
  pair: (businessId: string) => Promise<PairDeviceResult>
  getDeviceStatus: () => Promise<DeviceStatus>
  getConnectionStatus: () => Promise<ConnectionStatus>
  onConnectionStatusChanged: (listener: (status: ConnectionStatus) => void) => () => void
  changeBusiness: () => Promise<ChangeBusinessResult>
  onDeviceRevoked: (listener: () => void) => () => void
  getRecentPrints: () => Promise<RecentPrint[]>
  onRecentPrintsChanged: (listener: () => void) => () => void
}
