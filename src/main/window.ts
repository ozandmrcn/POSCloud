import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { app, BrowserWindow } from 'electron'

const indexHtml = join(__dirname, '../renderer/index.html')

/** The page the window loads: the dev server while developing, the bundled file otherwise. */
export function appUrl(): string {
  const devServerUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devServerUrl) return devServerUrl
  return pathToFileURL(indexHtml).href
}

export function createMainWindow(): BrowserWindow {
  const window = new BrowserWindow({
    title: 'POS Cloud',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webviewTag: false,
    },
  })
  if (app.isPackaged) window.removeMenu()

  void window.loadURL(appUrl())
  return window
}
