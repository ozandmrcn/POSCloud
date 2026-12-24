import { app, BrowserWindow, ipcMain } from 'electron'
import { denyPermissions, hardenApp } from './harden'
import { registerIpc } from './ipc'
import { noArgs } from './ipc-validation'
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
    registerIpc(
      ipcMain,
      { 'app:getInfo': { parse: noArgs, run: () => ({ version: app.getVersion() }) } },
      appUrl(),
    )
    showMainWindow()
  })
}

// One instance only: a second launch focuses the first window and exits.
if (app.requestSingleInstanceLock()) {
  start()
} else {
  app.quit()
}
