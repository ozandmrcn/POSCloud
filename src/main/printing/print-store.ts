import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { isPrintJob, type PrintJob } from '../print-jobs-api'

export type PrintResult = 'PRINTED' | 'FAILED'
export type PrintErrorCode = 'PRINTER_NOT_FOUND' | 'PRINTER_ERROR' | 'RENDER_ERROR'

/** A finished job: kept without its content, so its id is never printed again. */
export interface DonePrint {
  id: string
  station: string
  status: PrintResult
  errorCode?: PrintErrorCode
  at: string
  /** False until the server has taken the result. */
  reported: boolean
}

export interface PrintState {
  queue: PrintJob[]
  done: DonePrint[]
}

export interface PrintStore {
  load: () => PrintState
  save: (state: PrintState) => void
}

function isDone(value: unknown): value is DonePrint {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (
    typeof record.id === 'string' &&
    typeof record.station === 'string' &&
    typeof record.at === 'string' &&
    (record.status === 'PRINTED' || record.status === 'FAILED')
  )
}

export function filePrintStore(path: string): PrintStore {
  return {
    load: () => {
      try {
        const data = JSON.parse(readFileSync(path, 'utf8')) as Partial<PrintState>
        return {
          queue: Array.isArray(data.queue) ? data.queue.filter(isPrintJob) : [],
          done: Array.isArray(data.done) ? data.done.filter(isDone) : [],
        }
      } catch {
        return { queue: [], done: [] }
      }
    },
    // A temporary file first, so a power cut never leaves half a queue.
    save: (state) => {
      const temporary = `${path}.tmp`
      writeFileSync(temporary, JSON.stringify(state), 'utf8')
      renameSync(temporary, path)
    },
  }
}
