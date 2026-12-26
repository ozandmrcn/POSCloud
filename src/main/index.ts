import { join } from 'node:path'
import { app, BrowserWindow, ipcMain } from 'electron'
import { statusMessageKey } from '../shared/connection-status'
import { resolveLanguage, translate } from '../shared/i18n'
import { apiUrl } from './config'
import { ConnectionStatusService } from './connection-status'
import { createHandlers } from './handlers'
import { readDefaultPrinter } from './default-printer'
import { denyPermissions, hardenApp } from './harden'
import { registerIpc } from './ipc'
import { MemorySessionStore } from './session-store'
import { readSettings } from './settings-store'
import { DeviceStore } from './device-store'
import { DeviceTokenManager } from './device-token'
import { PrintersController } from './printers'
import { requestTestPrint } from './print-jobs-api'
import { RealtimeClient } from './realtime-client'
import { TrayController } from './tray'
import { appUrl, createMainWindow } from './window'

let mainWindow: BrowserWindow | null = null
let quitting = false

function showMainWindow(): void {
  if (!mainWindow) {
    mainWindow = createMainWindow()
    // Closing the window keeps printing: the app stays in the tray until "Quit".
    mainWindow.on('close', (event) => {
      if (quitting) return
      event.preventDefault()
      mainWindow?.hide()
    })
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
  app.on('before-quit', () => {
    quitting = true
  })
  // A listener keeps the app running when no window is left.
  app.on('window-all-closed', () => {})

  void app.whenReady().then(() => {
    denyPermissions()
    const settingsFile = join(app.getPath('userData'), 'settings.json')
    const deviceStore = new DeviceStore(join(app.getPath('userData'), 'device.json'))
    const status = new ConnectionStatusService()
    const currentLanguage = () =>
      resolveLanguage(
        readSettings(settingsFile).language,
        app.getPreferredSystemLanguages()[0] ?? app.getLocale(),
      )
    const tray = new TrayController({
      getStatus: () => status.get(),
      getStatusLabel: (current) =>
        translate(
          currentLanguage(),
          deviceStore.load() ? statusMessageKey(current) : 'statusNotConnected',
        ),
      getMenuLabels: () => ({
        open: translate(currentLanguage(), 'trayOpen'),
        testPage: translate(currentLanguage(), 'trayTestPage'),
        quit: translate(currentLanguage(), 'trayQuit'),
      }),
      canPrintTestPage: () => deviceStore.load() !== null,
      printTestPage: () => void printTestPage(),
      activate: showMainWindow,
      quit: () => app.quit(),
    })
    tray.show()
    status.subscribe((next) => {
      mainWindow?.webContents.send('status:changed', next)
      tray.setStatus(next)
    })
    // Everything that runs only while this PC is paired.
    let realtime: RealtimeClient | null = null
    let printers: PrintersController | null = null
    const connection = {
      start: () => {
        realtime?.start()
        printers?.start()
      },
      stop: () => {
        realtime?.stop()
        printers?.stop()
      },
    }
    const deviceTokenManager = new DeviceTokenManager({
      baseUrl: apiUrl(),
      deviceStore,
      onRevoked: () => {
        status.setRealtimeStatus('revoked')
        tray.refresh()
        connection.stop()
        showMainWindow()
        mainWindow?.webContents.send('device:revoked')
      },
    })
    realtime = new RealtimeClient({
      baseUrl: apiUrl(),
      deviceTokenManager,
      onStatusChange: (next) => status.setRealtimeStatus(next),
      onJobs: (jobs) => {
        // Jobs are queued for printing by the next phase (4.x). For now we only
        // record the intake point; the queue/printer is not implemented yet.
        void jobs
      },
    })
    printers = new PrintersController({
      getPrinters: async () => {
        if (!mainWindow) throw new Error('No window')
        return mainWindow.webContents.getPrintersAsync()
      },
      getDefaultPrinter: readDefaultPrinter,
      baseUrl: apiUrl(),
      deviceTokenManager,
      onChange: (list) => status.setPrinters(true, list.length > 0),
    })
    // The default printer, or the first one when Windows has none set.
    const printTestPage = async () => {
      const window = mainWindow
      const token = await deviceTokenManager.getToken()
      if (!window || !token.ok) return
      const installed = await window.webContents.getPrintersAsync()
      const printerName = (await readDefaultPrinter()) ?? installed[0]?.name
      if (!printerName) return
      await requestTestPrint({ baseUrl: apiUrl() }, token.token.accessToken, printerName, 80)
    }
    const handlers = createHandlers({
      version: app.getVersion(),
      systemLocale: app.getPreferredSystemLanguages()[0] ?? app.getLocale(),
      settingsFile,
      apiUrl: apiUrl(),
      sessionStore: new MemorySessionStore(),
      deviceStore,
      deviceTokenManager,
      realtime: connection,
      status,
      tray,
    })
    registerIpc(ipcMain, handlers, appUrl())
    showMainWindow()
    void deviceTokenManager.start().then((outcome) => {
      if (outcome.ok || deviceStore.load()) connection.start()
    })
  })
}

// One instance only: a second launch focuses the first window and exits.
if (app.requestSingleInstanceLock()) {
  start()
} else {
  app.quit()
}
