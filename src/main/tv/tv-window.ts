import { BrowserWindow } from 'electron'
import { lockToTvPage, tvSession } from './tv-session'
import type { Bounds, TvWindow, TvWindowEvents } from './tv-screens'

/** Chromium's code for a load that was replaced by another one. */
const ABORTED = -3
const NUMBER_SHOWN_MS = 4_000

/** A full screen window without a frame, for the web app's TV page only. */
export function openTvWindow(webUrl: string, bounds: Bounds, events: TvWindowEvents): TvWindow {
  const window = new BrowserWindow({
    ...bounds,
    title: 'POS Cloud TV',
    frame: false,
    show: false,
    skipTaskbar: true,
    autoHideMenuBar: true,
    backgroundColor: '#000000',
    webPreferences: {
      session: tvSession(),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: false,
      backgroundThrottling: false,
    },
  })
  window.removeMenu()
  const contents = window.webContents
  lockToTvPage(contents, webUrl)

  let failed = false
  const fail = () => {
    failed = true
    events.onFail()
  }
  contents.on('did-start-navigation', (details) => {
    if (details.isMainFrame && !details.isSameDocument) failed = false
  })
  contents.on('did-fail-load', (_event, code, _description, _url, isMainFrame) => {
    if (isMainFrame && code !== ABORTED) fail()
  })
  contents.on('did-navigate', (_event, url, httpResponseCode) => {
    if (httpResponseCode >= 400) fail()
    else events.onAddress(url)
  })
  contents.on('did-navigate-in-page', (_event, url, isMainFrame) => {
    if (isMainFrame) events.onAddress(url)
  })
  // Also fires for Chromium's error page, which is not a loaded menu.
  contents.on('did-finish-load', () => {
    if (!failed) events.onLoaded()
  })
  contents.on('render-process-gone', fail)
  contents.on('unresponsive', () => contents.forcefullyCrashRenderer())
  contents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || input.key !== 'Escape') return
    event.preventDefault()
    events.onLeave()
  })
  window.on('closed', () => events.onLeave())

  // Without taking the keyboard away from whoever is using the computer.
  window.showInactive()
  window.setFullScreen(true)

  return {
    load: (url) => {
      // A failed load is reported through the events above.
      if (!window.isDestroyed()) window.loadURL(url).catch(() => {})
    },
    move: (next) => {
      if (window.isDestroyed()) return
      window.setFullScreen(false)
      window.setBounds(next)
      window.setFullScreen(true)
    },
    close: () => {
      if (!window.isDestroyed()) window.destroy()
    },
  }
}

/** Puts a large number on a monitor for a moment, so the user knows which is which. */
export function showMonitorNumber(bounds: Bounds, number: number): void {
  const size = 240
  const window = new BrowserWindow({
    x: Math.round(bounds.x + (bounds.width - size) / 2),
    y: Math.round(bounds.y + (bounds.height - size) / 2),
    width: size,
    height: size,
    frame: false,
    resizable: false,
    focusable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    show: false,
    backgroundColor: '#c2410c',
    webPreferences: { sandbox: true, contextIsolation: true, javascript: false },
  })
  const page = `<!doctype html><meta charset="utf-8"><body style="margin:0;display:grid;place-items:center;height:100vh;color:#fff;font:700 150px 'Segoe UI',sans-serif">${number}</body>`
  window.once('ready-to-show', () => window.showInactive())
  window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(page)}`).catch(() => {})
  setTimeout(() => {
    if (!window.isDestroyed()) window.destroy()
  }, NUMBER_SHOWN_MS)
}
