import { isLanguage, resolveLanguage } from '../shared/i18n'
import { loginWithPassword, pairPrintDevice } from './api-client'
import type { IpcHandlers } from './ipc'
import { isLoginInput, noArgs, singleArg } from './ipc-validation'
import type { MemorySessionStore } from './session-store'
import { readSettings, writeSettings } from './settings-store'
import { DeviceStore } from './device-store'
import type { DeviceTokenManager } from './device-token'
import os from 'node:os'

export interface HandlerContext {
  version: string
  systemLocale: string
  settingsFile: string
  apiUrl: string
  sessionStore: MemorySessionStore
  deviceStore: DeviceStore
  deviceTokenManager: DeviceTokenManager
}

export function createHandlers({
  version,
  systemLocale,
  settingsFile,
  apiUrl,
  sessionStore,
  deviceStore,
  deviceTokenManager,
}: HandlerContext): IpcHandlers {
  return {
    'app:getInfo': { parse: noArgs, run: () => ({ version }) },
    'settings:getLanguage': {
      parse: noArgs,
      run: () => resolveLanguage(readSettings(settingsFile).language, systemLocale),
    },
    'settings:setLanguage': {
      parse: singleArg(isLanguage),
      run: (language) => {
        writeSettings(settingsFile, { ...readSettings(settingsFile), language })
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
      parse: noArgs,
      run: async () => {
        const session = sessionStore.get()
        if (!session) return { ok: false, error: 'unauthorized' as const }
        const result = await pairPrintDevice(
          { baseUrl: apiUrl },
          session.accessToken,
          os.hostname(),
          'windows',
          version,
        )
        if (!result.ok) return { ok: false, error: result.error }
        deviceStore.save({ deviceId: result.deviceId, deviceSecret: result.deviceSecret })
        sessionStore.clear()
        deviceTokenManager.reset()
        void deviceTokenManager.refresh()
        return { ok: true }
      },
    },
    'device:getStatus': {
      parse: noArgs,
      run: () => ({
        paired: deviceStore.load() !== null,
        revoked: deviceTokenManager.wasRevoked(),
      }),
    },
  }
}
