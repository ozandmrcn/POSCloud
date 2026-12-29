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

export interface DeviceInfo {
  name: string
  businessName: string
}

export type AutoSendResult = { ok: true; enabled: boolean } | { ok: false }

export type UpdateState =
  | { status: 'idle' }
  | { status: 'up_to_date' }
  | { status: 'check_failed' }
  | { status: 'available'; version: string }
  | { status: 'downloading'; version: string; percent: number }
  | { status: 'download_failed'; version: string }
  | { status: 'ready'; version: string }

export interface TvMonitorInfo {
  id: number
  /** The number "Show numbers" puts on it; null while the monitor is not connected. */
  number: number | null
  width: number
  height: number
  /** The cashier's monitor, which never shows the menu. */
  primary: boolean
  enabled: boolean
  connected: boolean
}

export interface TvState {
  /** False in a build without the web app's address. */
  available: boolean
  monitors: TvMonitorInfo[]
}

export type PaperWidth = 58 | 80

export interface StationRoute {
  printerName: string
  paperWidth: PaperWidth
  copies: number
}

export interface Station {
  id: string
  name: string
  isReceiptStation: boolean
  /** Set when this PC prints the station. */
  route: StationRoute | null
  /** The name of the other PC that prints it. */
  otherPc: string | null
}

export type StationsResult = { ok: true; stations: Station[] } | { ok: false }

export interface IpcContract {
  'stations:get': { args: []; result: StationsResult }
  'stations:setRoute': { args: [string, StationRoute | null]; result: boolean }
  'printers:get': { args: []; result: string[] }
  'printers:test': { args: [string, PaperWidth]; result: boolean }
  'device:getInfo': { args: []; result: DeviceInfo | null }
  'settings:getAutoSend': { args: []; result: AutoSendResult }
  'settings:setAutoSend': { args: [boolean]; result: AutoSendResult }
  'settings:getStartWithWindows': { args: []; result: boolean }
  'settings:setStartWithWindows': { args: [boolean]; result: boolean }
  'settings:getAutoUpdate': { args: []; result: boolean }
  'settings:setAutoUpdate': { args: [boolean]; result: boolean }
  'tutorial:isSeen': { args: []; result: boolean }
  'tutorial:markSeen': { args: []; result: boolean }
  'update:getState': { args: []; result: UpdateState }
  'update:check': { args: []; result: UpdateState }
  'update:download': { args: []; result: boolean }
  'update:restart': { args: []; result: boolean }
  'prints:getRecent': { args: []; result: RecentPrint[] }
  'app:getInfo': { args: []; result: AppInfo }
  'settings:getLanguage': { args: []; result: Language }
  'settings:setLanguage': { args: [Language]; result: Language }
  'auth:login': { args: [LoginInput]; result: LoginResult }
  'auth:pair': { args: [string]; result: PairDeviceResult }
  'device:getStatus': { args: []; result: DeviceStatus }
  'status:get': { args: []; result: ConnectionStatus }
  'device:changeBusiness': { args: []; result: ChangeBusinessResult }
  'tv:get': { args: []; result: TvState }
  'tv:setMonitor': { args: [number, boolean]; result: TvState }
  'tv:identify': { args: []; result: boolean }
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
  'update:changed': [UpdateState]
  'tv:changed': []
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
  getStations: () => Promise<StationsResult>
  setStationRoute: (stationId: string, route: StationRoute | null) => Promise<boolean>
  getPrinters: () => Promise<string[]>
  testPrint: (printerName: string, paperWidth: PaperWidth) => Promise<boolean>
  getDeviceInfo: () => Promise<DeviceInfo | null>
  getAutoSend: () => Promise<AutoSendResult>
  setAutoSend: (enabled: boolean) => Promise<AutoSendResult>
  getStartWithWindows: () => Promise<boolean>
  setStartWithWindows: (enabled: boolean) => Promise<boolean>
  getAutoUpdate: () => Promise<boolean>
  setAutoUpdate: (enabled: boolean) => Promise<boolean>
  isTutorialSeen: () => Promise<boolean>
  markTutorialSeen: () => Promise<boolean>
  getUpdateState: () => Promise<UpdateState>
  onUpdateStateChanged: (listener: (state: UpdateState) => void) => () => void
  checkForUpdates: () => Promise<UpdateState>
  downloadUpdate: () => Promise<boolean>
  restartToUpdate: () => Promise<boolean>
  onRecentPrintsChanged: (listener: () => void) => () => void
  getTvState: () => Promise<TvState>
  setTvMonitor: (id: number, enabled: boolean) => Promise<TvState>
  identifyMonitors: () => Promise<boolean>
  onTvChanged: (listener: () => void) => () => void
}
