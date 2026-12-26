import { join } from 'node:path'
import { app, BrowserWindow, ipcMain } from 'electron'
import { apiUrl } from './config'
import { createHandlers } from './handlers'
import { denyPermissions, hardenApp } from './harden'
import { registerIpc } from './ipc'
import { MemorySessionStore } from './session-store'
import { DeviceStore } from './device-store'
import { DeviceTokenManager } from './device-token'
import { RealtimeClient } from './realtime-client'
import { appUrl, createMainWindow } from './window'

let mainWindow: BrowserWindow | null = null

function showMainWindow(): void {
  if (!mainWindow) {
    mainWindow = createMainWindow()
    mainWindow.on('closed', () => {
      mainWindow = null
    })
    return
  }
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
}

function start(): void {
  app.enableSandbox()
  hardenApp()
  app.on('second-instance', () => {
    if (app.isReady()) showMainWindow()
  })
  app.on('window-all-closed', () => {
    app.quit()
  })

  void app.whenReady().then(() => {
    denyPermissions()
    const deviceStore = new DeviceStore(join(app.getPath('userData'), 'device.json'))
    let realtime: RealtimeClient | null = null
    const deviceTokenManager = new DeviceTokenManager({
      baseUrl: apiUrl(),
      deviceStore,
      onRevoked: () => {
        realtime?.stop()
        showMainWindow()
        mainWindow?.webContents.send('device:revoked')
      },
    })
    realtime = new RealtimeClient({
      baseUrl: apiUrl(),
      deviceTokenManager,
      onJobs: (jobs) => {
        // Jobs are queued for printing by the next phase (4.x). For now we only
        // record the intake point; the queue/printer is not implemented yet.
        void jobs
      },
    })
    const handlers = createHandlers({
      version: app.getVersion(),
      systemLocale: app.getPreferredSystemLanguages()[0] ?? app.getLocale(),
      settingsFile: join(app.getPath('userData'), 'settings.json'),
      apiUrl: apiUrl(),
      sessionStore: new MemorySessionStore(),
      deviceStore,
      deviceTokenManager,
      realtime,
    })
    registerIpc(ipcMain, handlers, appUrl())
    showMainWindow()
    void deviceTokenManager.start().then((outcome) => {
      if (outcome.ok || deviceStore.load()) {
        realtime?.start()
      }
    })
  })
}

// One instance only: a second launch focuses the first window and exits.
if (app.requestSingleInstanceLock()) {
  start()
} else {
  app.quit()
}
