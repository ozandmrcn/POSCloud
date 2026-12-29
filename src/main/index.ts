import { join } from 'node:path'
import { app, BrowserWindow, ipcMain } from 'electron'
import { autoUpdater } from 'electron-updater'
import { statusMessageKey } from '../shared/connection-status'
import { resolveLanguage, translate } from '../shared/i18n'
import { HIDDEN_ARG, windowsAutoStart } from './auto-start'
import { apiUrl } from './config'
import { ConnectionStatusService } from './connection-status'
import { createHandlers } from './handlers'
import { readDefaultPrinter } from './default-printer'
import { denyPermissions, hardenApp } from './harden'
import { registerIpc } from './ipc'
import { MemorySessionStore } from './session-store'
import { finishedPage } from './printing/finished-page'
import { printHtml } from './printing/print-html'
import { PrintQueue } from './printing/print-queue'
import { filePrintStore } from './printing/print-store'
import { renderJobHtml } from './printing/templates'
import { readSettings, writeSettings } from './settings-store'
import { DeviceStore } from './device-store'
import { DeviceTokenManager } from './device-token'
import { PrintersController } from './printers'
import { reportPrintResult, requestTestPrint } from './print-jobs-api'
import { RealtimeClient } from './realtime-client'
import { TrayController } from './tray'
import { createUpdater } from './updater'
import { appUrl, createMainWindow } from './window'

let mainWindow: BrowserWindow | null = null
let quitting = false

function showMainWindow(hidden = false): void {
  if (!mainWindow) {
    mainWindow = createMainWindow(hidden)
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
  // Also the name of the Windows start entry; the uninstaller removes it.
  app.setAppUserModelId('com.poscloud.desktop')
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
          deviceStore.has() ? statusMessageKey(current) : 'statusNotConnected',
        ),
      getMenuLabels: () => ({
        open: translate(currentLanguage(), 'trayOpen'),
        testPage: translate(currentLanguage(), 'trayTestPage'),
        quit: translate(currentLanguage(), 'trayQuit'),
      }),
      canPrintTestPage: () => deviceStore.has(),
      printTestPage: () => void printTestPage(),
      activate: () => showMainWindow(),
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
    let queue: PrintQueue | null = null
    const connection = {
      start: () => {
        queue?.start()
        realtime?.start()
        printers?.start()
      },
      stop: () => {
        realtime?.stop()
        printers?.stop()
        // Only "change business" and a removed PC stop the connection.
        queue?.reset()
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
      onStatusChange: (next) => {
        status.setRealtimeStatus(next)
        if (next === 'connected') void queue?.flushReports()
      },
      onJobs: (jobs) => queue?.add(jobs),
    })
    queue = new PrintQueue({
      store: filePrintStore(join(app.getPath('userData'), 'print-queue.json')),
      onChange: () => mainWindow?.webContents.send('prints:changed'),
      listPrinters: async () => {
        if (!mainWindow) throw new Error('No window')
        return (await mainWindow.webContents.getPrintersAsync()).map((printer) => printer.name)
      },
      render: (job) => finishedPage(job)?.html ?? renderJobHtml(job, currentLanguage()),
      print: (html, job) =>
        printHtml(html, {
          printerName: job.printerName ?? '',
          paperWidth: finishedPage(job)?.paperWidth ?? job.paperWidth,
        }),
      report: async (result) => {
        const token = await deviceTokenManager.getToken()
        if (!token.ok) return 'retry'
        const response = await reportPrintResult(
          { baseUrl: apiUrl() },
          token.token.accessToken,
          result.id,
          result.status,
          result.errorCode,
        )
        if (!response) return 'retry'
        if (response.ok) return 'ok'
        if (await deviceTokenManager.noteResponse(response)) return 'retry'
        return response.status === 400 || response.status === 404 ? 'rejected' : 'retry'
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
    const updater = createUpdater({
      source: autoUpdater,
      packaged: app.isPackaged,
      autoUpdate: () => readSettings(settingsFile).autoUpdate === true,
      onChange: (state) => mainWindow?.webContents.send('update:changed', state),
    })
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
      autoStart: windowsAutoStart,
      listPrinters: async () =>
        mainWindow
          ? (await mainWindow.webContents.getPrintersAsync()).map((printer) => printer.name)
          : [],
      updater,
      recentPrints: () =>
        (queue?.recent(10) ?? []).map(({ id, station, status: result, at }) => ({
          id,
          station,
          status: result,
          at,
        })),
    })
    registerIpc(ipcMain, handlers, appUrl())
    // On by default after installing (plan 5.2, 7.2); later only the user changes it.
    const settings = readSettings(settingsFile)
    if (app.isPackaged && !settings.autoStartConfigured) {
      windowsAutoStart.set(true)
      writeSettings(settingsFile, { ...settings, autoStartConfigured: true })
    }
    showMainWindow(process.argv.includes(HIDDEN_ARG))
    void deviceTokenManager.start().then(async (outcome) => {
      if (outcome.ok || (await deviceStore.load())) connection.start()
    })
  })
}

// One instance only: a second launch focuses the first window and exits.
if (app.requestSingleInstanceLock()) {
  start()
} else {
  app.quit()
}
