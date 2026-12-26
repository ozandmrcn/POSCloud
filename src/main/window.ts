import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { app, BrowserWindow, nativeTheme } from 'electron'

const indexHtml = join(__dirname, '../renderer/index.html')

/** The page the window loads: the dev server while developing, the bundled file otherwise. */
export function appUrl(): string {
  const devServerUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devServerUrl) return devServerUrl
  return pathToFileURL(indexHtml).href
}

export function createMainWindow(hidden = false): BrowserWindow {
  const window = new BrowserWindow({
    title: 'POS Cloud',
    width: 420,
    height: 640,
    minWidth: 360,
    minHeight: 480,
    useContentSize: true,
    maximizable: false,
    fullscreenable: false,
    autoHideMenuBar: true,
    show: false,
    // Matches `--background` in the renderer, so the window never flashes another color.
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#17130f' : '#faf7f2',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webviewTag: false,
    },
  })
  if (app.isPackaged) window.removeMenu()
  window.once('ready-to-show', () => {
    if (!hidden) window.show()
  })

  void window.loadURL(appUrl())
  return window
}
