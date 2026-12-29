import { session, type Session, type WebContents } from 'electron'
import { isTvAddress } from './tv-address'

/** On disk, so number and PIN are typed once; apart from the app's own storage. */
const TV_PARTITION = 'persist:tv'
const KEEP_AWAKE = 'screen-wake-lock'

let created: Session | null = null

/** Must run after the app is ready. */
export function tvSession(): Session {
  if (created) return created
  const tv = session.fromPartition(TV_PARTITION)
  tv.setPermissionRequestHandler((_contents, permission, callback) =>
    callback(permission === KEEP_AWAKE),
  )
  tv.setPermissionCheckHandler((_contents, permission) => permission === KEEP_AWAKE)
  tv.on('will-download', (event) => event.preventDefault())
  created = tv
  return tv
}

export function isTvContents(contents: WebContents): boolean {
  return created !== null && contents.session === created
}

/** The page is foreign content: it stays on the TV page and opens nothing. */
export function lockToTvPage(contents: WebContents, webUrl: string): void {
  contents.setWindowOpenHandler(() => ({ action: 'deny' }))
  const stay = (event: { preventDefault: () => void }, url: string) => {
    if (!isTvAddress(url, webUrl)) event.preventDefault()
  }
  contents.on('will-navigate', stay)
  contents.on('will-redirect', stay)
}
