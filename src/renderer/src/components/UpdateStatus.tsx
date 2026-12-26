import { translate, type Language } from '../../../shared/i18n'
import type { UpdateState } from '../../../shared/ipc'
import { Button } from './Button'

interface UpdateStatusProps {
  language: Language
  state: UpdateState
  onCheck: () => void
  onDownload: () => void
  onRestart: () => void
}

/** What is known about a new version, and the one thing to do about it. */
export function UpdateStatus({
  language,
  state,
  onCheck,
  onDownload,
  onRestart,
}: UpdateStatusProps) {
  const message = {
    idle: null,
    up_to_date: translate(language, 'updateUpToDate'),
    check_failed: translate(language, 'updateUnavailable'),
    available:
      state.status === 'available'
        ? translate(language, 'updateAvailable', { version: state.version })
        : null,
    downloading: translate(language, 'updateDownloading'),
    download_failed: translate(language, 'updateDownloadFailed'),
    ready: translate(language, 'updateReady'),
  }[state.status]

  return (
    <>
      {message ? (
        <p className="text-sm" role="status">
          {message}
        </p>
      ) : null}
      {state.status === 'downloading' ? (
        <div className="flex items-center gap-2">
          <progress
            className="accent-primary h-2 w-full"
            max={100}
            value={state.percent}
            aria-label={translate(language, 'updateDownloading')}
          />
          <span className="text-muted text-sm">{state.percent}%</span>
        </div>
      ) : null}
      {state.status === 'ready' ? (
        <Button onClick={onRestart}>{translate(language, 'updateRestart')}</Button>
      ) : state.status === 'available' || state.status === 'download_failed' ? (
        <Button onClick={onDownload}>{translate(language, 'updateDownload')}</Button>
      ) : state.status === 'downloading' ? null : (
        <Button variant="secondary" onClick={onCheck}>
          {translate(language, 'checkUpdates')}
        </Button>
      )}
    </>
  )
}
