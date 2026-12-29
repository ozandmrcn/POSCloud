import { isLanguage, resolveLanguage } from '../shared/i18n'
import type { ConnectionStatusService } from './connection-status'
import {
  loginWithPassword,
  pairPrintDevice,
  revokeSelfPrintDevice,
  switchBusiness,
  getDeviceMe,
  printSettings,
} from './api-client'
import type { RecentPrint, TvState } from '../shared/ipc'
import type { IpcHandlers } from './ipc'
import { requestTestPrint } from './print-jobs-api'
import { listStations, setStationRoute } from './stations-api'
import type { AutoStart } from './auto-start'
import type { Updater } from './updater'
import {
  isBoolean,
  isDisplayId,
  isLoginInput,
  isPaperWidth,
  isPrinterName,
  isStationRoute,
  isUuid,
  noArgs,
  singleArg,
  twoArgs,
} from './ipc-validation'
import type { MemorySessionStore } from './session-store'
import { readSettings, writeSettings } from './settings-store'
import type { TrayController } from './tray'
import { DeviceStore } from './device-store'
import type { DeviceTokenManager } from './device-token'
import os from 'node:os'

export interface RealtimeControl {
  start: () => void
  stop: () => void
}

export interface TvControl {
  state: () => TvState
  setMonitor: (id: number, enabled: boolean) => void
  identify: () => void
}

export interface HandlerContext {
  version: string
  systemLocale: string
  settingsFile: string
  apiUrl: string
  sessionStore: MemorySessionStore
  deviceStore: DeviceStore
  deviceTokenManager: DeviceTokenManager
  realtime?: RealtimeControl
  status: ConnectionStatusService
  tray?: TrayController
  recentPrints?: () => RecentPrint[]
  autoStart?: AutoStart
  updater?: Updater
  listPrinters?: () => Promise<string[]>
  tv?: TvControl
}

export function createHandlers({
  version,
  systemLocale,
  settingsFile,
  apiUrl,
  sessionStore,
  deviceStore,
  deviceTokenManager,
  realtime,
  status,
  tray,
  recentPrints = () => [],
  autoStart,
  updater,
  listPrinters = () => Promise.resolve([]),
  tv,
}: HandlerContext): IpcHandlers {
  const autoSend = async (enabled?: boolean) => {
    const token = await deviceTokenManager.getToken()
    if (!token.ok) return { ok: false as const }
    return printSettings({ baseUrl: apiUrl }, token.token.accessToken, enabled)
  }

  const tvState = (): TvState => tv?.state() ?? { available: false, monitors: [] }

  return {
    'tv:get': { parse: noArgs, run: tvState },
    'tv:setMonitor': {
      parse: twoArgs(isDisplayId, isBoolean),
      run: (id, enabled) => {
        tv?.setMonitor(id, enabled)
        return tvState()
      },
    },
    'tv:identify': {
      parse: noArgs,
      run: () => {
        tv?.identify()
        return true
      },
    },
    'stations:get': {
      parse: noArgs,
      run: async () => {
        const token = await deviceTokenManager.getToken()
        if (!token.ok) return { ok: false }
        const result = await listStations(
          { baseUrl: apiUrl },
          token.token.accessToken,
          token.token.deviceId,
        )
        if (result.ok) return result
        if (result.error === 'device_revoked') deviceTokenManager.markRevoked()
        return { ok: false }
      },
    },
    'stations:setRoute': {
      parse: twoArgs(isUuid, isStationRoute),
      run: async (stationId, route) => {
        const token = await deviceTokenManager.getToken()
        if (!token.ok) return false
        return setStationRoute(
          { baseUrl: apiUrl },
          token.token.accessToken,
          token.token.deviceId,
          stationId,
          route,
        )
      },
    },
    'printers:get': { parse: noArgs, run: () => listPrinters() },
    'printers:test': {
      parse: twoArgs(isPrinterName, isPaperWidth),
      run: async (printerName, paperWidth) => {
        const token = await deviceTokenManager.getToken()
        if (!token.ok) return false
        return requestTestPrint(
          { baseUrl: apiUrl },
          token.token.accessToken,
          printerName,
          paperWidth,
        )
      },
    },
    'device:getInfo': {
      parse: noArgs,
      run: async () => {
        const token = await deviceTokenManager.getToken()
        return token.ok ? getDeviceMe({ baseUrl: apiUrl }, token.token.accessToken) : null
      },
    },
    'settings:getAutoSend': { parse: noArgs, run: () => autoSend() },
    'settings:setAutoSend': { parse: singleArg(isBoolean), run: (enabled) => autoSend(enabled) },
    'settings:getStartWithWindows': { parse: noArgs, run: () => autoStart?.get() ?? false },
    'settings:setStartWithWindows': {
      parse: singleArg(isBoolean),
      run: (enabled) => {
        autoStart?.set(enabled)
        return autoStart?.get() ?? false
      },
    },
    'settings:getAutoUpdate': {
      parse: noArgs,
      run: () => readSettings(settingsFile).autoUpdate === true,
    },
    'settings:setAutoUpdate': {
      parse: singleArg(isBoolean),
      run: (autoUpdate) => {
        writeSettings(settingsFile, { ...readSettings(settingsFile), autoUpdate })
        updater?.settingChanged()
        return autoUpdate
      },
    },
    'tutorial:isSeen': {
      parse: noArgs,
      run: () => readSettings(settingsFile).tutorialSeen === true,
    },
    'tutorial:markSeen': {
      parse: noArgs,
      run: () => {
        writeSettings(settingsFile, { ...readSettings(settingsFile), tutorialSeen: true })
        return true
      },
    },
    'update:getState': { parse: noArgs, run: () => updater?.getState() ?? { status: 'idle' } },
    'update:check': { parse: noArgs, run: () => updater?.check() ?? { status: 'check_failed' } },
    'update:download': {
      parse: noArgs,
      run: () => {
        updater?.download()
        return true
      },
    },
    'update:restart': {
      parse: noArgs,
      run: () => {
        updater?.restart()
        return true
      },
    },
    'app:getInfo': { parse: noArgs, run: () => ({ version }) },
    'settings:getLanguage': {
      parse: noArgs,
      run: () => resolveLanguage(readSettings(settingsFile).language, systemLocale),
    },
    'settings:setLanguage': {
      parse: singleArg(isLanguage),
      run: (language) => {
        writeSettings(settingsFile, { ...readSettings(settingsFile), language })
        tray?.refresh()
        return language
      },
    },
    'auth:login': {
      parse: singleArg(isLoginInput),
      run: async ({ email, password }) => {
        const result = await loginWithPassword({ baseUrl: apiUrl }, email.trim(), password)
        if (!result.ok) return result
        sessionStore.set({
          accessToken: result.accessToken,
          refreshToken: result.refreshToken,
          businesses: result.businesses,
        })
        return { ok: true, businesses: result.businesses }
      },
    },
    'auth:pair': {
      parse: singleArg(isUuid),
      run: async (businessId) => {
        const session = sessionStore.get()
        if (!session?.businesses.some((business) => business.businessId === businessId)) {
          return { ok: false, error: 'unauthorized' as const }
        }
        // Login picks a business on its own; act for the one the user picked.
        const switched = await switchBusiness({ baseUrl: apiUrl }, session.accessToken, businessId)
        if (!switched.ok) return { ok: false, error: switched.error }
        sessionStore.set({
          ...session,
          accessToken: switched.accessToken,
          refreshToken: switched.refreshToken,
        })
        const result = await pairPrintDevice(
          { baseUrl: apiUrl },
          switched.accessToken,
          os.hostname().slice(0, 60),
          'windows',
          version,
        )
        if (!result.ok) return { ok: false, error: result.error }
        await deviceStore.save({ deviceId: result.deviceId, deviceSecret: result.deviceSecret })
        sessionStore.clear()
        deviceTokenManager.reset()
        void deviceTokenManager.refresh()
        realtime?.start()
        return { ok: true }
      },
    },
    'device:getStatus': {
      parse: noArgs,
      run: async () => ({
        paired: (await deviceStore.load()) !== null,
        revoked: deviceTokenManager.wasRevoked(),
      }),
    },
    'prints:getRecent': {
      parse: noArgs,
      run: () => recentPrints(),
    },
    'status:get': {
      parse: noArgs,
      run: () => status.get(),
    },
    'device:changeBusiness': {
      parse: noArgs,
      run: async () => {
        const tokenResult = await deviceTokenManager.getToken()
        if (tokenResult.ok) {
          const revokeResult = await revokeSelfPrintDevice(
            { baseUrl: apiUrl },
            tokenResult.token.accessToken,
          )
          // A network/unknown failure means we could not confirm revocation.
          if (!revokeResult.ok && revokeResult.error !== 'device_revoked') {
            return {
              ok: false,
              error: revokeResult.error === 'no_internet' ? 'no_internet' : 'unknown',
            }
          }
        } else if (tokenResult.error === 'device_revoked' || tokenResult.error === 'no_device') {
          // Already revoked remotely, or nothing paired locally: just clear local state.
        } else {
          // Cannot obtain a device token (offline/rate limited/unknown), so we cannot
          // confirm revocation on the server. Keep local state so the user can retry.
          return {
            ok: false,
            error: tokenResult.error === 'no_internet' ? 'no_internet' : 'unknown',
          }
        }

        realtime?.stop()
        deviceStore.clear()
        sessionStore.clear()
        deviceTokenManager.reset()
        status.setRealtimeStatus('no_device')
        tray?.refresh()
        return { ok: true }
      },
    },
  }
}
