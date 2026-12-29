import { app, session, shell, type WebContents } from 'electron'
import { isSafeExternalUrl } from './security'

/** Locks down every window: no new windows, no navigation, no webview, no permissions. */
export function hardenApp(isTvContents: (contents: WebContents) => boolean = () => false): void {
  app.on('web-contents-created', (_event, contents) => {
    contents.on('will-attach-webview', (event) => event.preventDefault())
    // The TV page has its own rules (`tv/tv-session.ts`): it may move inside the menu only.
    if (isTvContents(contents)) return
    contents.setWindowOpenHandler(({ url }) => {
      if (isSafeExternalUrl(url)) void shell.openExternal(url)
      return { action: 'deny' }
    })
    contents.on('will-navigate', (event) => event.preventDefault())
    contents.on('will-redirect', (event) => event.preventDefault())
  })
}

/** Must run after the app is ready. */
export function denyPermissions(): void {
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) =>
    callback(false),
  )
  session.defaultSession.setPermissionCheckHandler(() => false)
}
