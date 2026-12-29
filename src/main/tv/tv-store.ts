import { readFileSync, renameSync, writeFileSync } from 'node:fs'

/** A monitor that shows the TV menu. Its place and name recognise it when its id changes. */
export interface TvMonitor {
  displayId: number
  label: string
  x: number
  y: number
  width: number
  height: number
  /** Which menu screen the page showed last (see `screenQuery`). */
  query: string
}

export interface TvStore {
  load: () => TvMonitor[]
  save: (monitors: TvMonitor[]) => void
}

function isMonitor(value: unknown): value is TvMonitor {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (
    ['displayId', 'x', 'y', 'width', 'height'].every((key) => Number.isFinite(record[key])) &&
    typeof record.label === 'string' &&
    typeof record.query === 'string'
  )
}

export function fileTvStore(path: string): TvStore {
  return {
    load: () => {
      try {
        const data: unknown = JSON.parse(readFileSync(path, 'utf8'))
        return Array.isArray(data) ? data.filter(isMonitor) : []
      } catch {
        return []
      }
    },
    save: (monitors) => {
      const temporary = `${path}.tmp`
      writeFileSync(temporary, JSON.stringify(monitors), 'utf8')
      renameSync(temporary, path)
    },
  }
}
