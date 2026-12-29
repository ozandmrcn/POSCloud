// The only bridge between the renderer and the main process. It exposes named functions, never
// `ipcRenderer` itself. Arguments are validated in the main process.
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { ConnectionStatus } from '../shared/connection-status'
import type {
  IpcChannel,
  IpcContract,
  IpcEventChannel,
  PosCloudApi,
  UpdateState,
} from '../shared/ipc'

function invoke<C extends IpcChannel>(
  channel: C,
  ...args: IpcContract[C]['args']
): Promise<IpcContract[C]['result']> {
  return ipcRenderer.invoke(channel, ...args)
}

const api: PosCloudApi = {
  getAppInfo: () => invoke('app:getInfo'),
  getLanguage: () => invoke('settings:getLanguage'),
  setLanguage: (language) => invoke('settings:setLanguage', language),
  login: (input) => invoke('auth:login', input),
  pair: (businessId) => invoke('auth:pair', businessId),
  getDeviceStatus: () => invoke('device:getStatus'),
  getConnectionStatus: () => invoke('status:get'),
  onConnectionStatusChanged: (listener: (status: ConnectionStatus) => void) => {
    const channel: IpcEventChannel = 'status:changed'
    const callback = (_event: IpcRendererEvent, status: ConnectionStatus) => listener(status)
    ipcRenderer.on(channel, callback)
    return () => ipcRenderer.removeListener(channel, callback)
  },
  changeBusiness: () => invoke('device:changeBusiness'),
  getDeviceInfo: () => invoke('device:getInfo'),
  getAutoSend: () => invoke('settings:getAutoSend'),
  setAutoSend: (enabled) => invoke('settings:setAutoSend', enabled),
  getStartWithWindows: () => invoke('settings:getStartWithWindows'),
  setStartWithWindows: (enabled) => invoke('settings:setStartWithWindows', enabled),
  getAutoUpdate: () => invoke('settings:getAutoUpdate'),
  setAutoUpdate: (enabled) => invoke('settings:setAutoUpdate', enabled),
  isTutorialSeen: () => invoke('tutorial:isSeen'),
  markTutorialSeen: () => invoke('tutorial:markSeen'),
  getUpdateState: () => invoke('update:getState'),
  onUpdateStateChanged: (listener) => {
    const channel: IpcEventChannel = 'update:changed'
    const callback = (_event: IpcRendererEvent, state: UpdateState) => listener(state)
    ipcRenderer.on(channel, callback)
    return () => ipcRenderer.removeListener(channel, callback)
  },
  checkForUpdates: () => invoke('update:check'),
  downloadUpdate: () => invoke('update:download'),
  restartToUpdate: () => invoke('update:restart'),
  getStations: () => invoke('stations:get'),
  setStationRoute: (stationId, route) => invoke('stations:setRoute', stationId, route),
  getPrinters: () => invoke('printers:get'),
  testPrint: (printerName, paperWidth) => invoke('printers:test', printerName, paperWidth),
  getRecentPrints: () => invoke('prints:getRecent'),
  onRecentPrintsChanged: (listener) => {
    const channel: IpcEventChannel = 'prints:changed'
    const callback = () => listener()
    ipcRenderer.on(channel, callback)
    return () => ipcRenderer.removeListener(channel, callback)
  },
  getTvState: () => invoke('tv:get'),
  setTvMonitor: (id, enabled) => invoke('tv:setMonitor', id, enabled),
  identifyMonitors: () => invoke('tv:identify'),
  onTvChanged: (listener) => {
    const channel: IpcEventChannel = 'tv:changed'
    const callback = () => listener()
    ipcRenderer.on(channel, callback)
    return () => ipcRenderer.removeListener(channel, callback)
  },
  onDeviceRevoked: (listener) => {
    const channel: IpcEventChannel = 'device:revoked'
    const callback = () => listener()
    ipcRenderer.on(channel, callback)
    return () => ipcRenderer.removeListener(channel, callback)
  },
}

contextBridge.exposeInMainWorld('posCloud', api)
