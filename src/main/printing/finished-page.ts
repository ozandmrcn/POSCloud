import type { PrintJob } from '../print-jobs-api'

export interface FinishedPage {
  html: string
  paperWidth: number
}

/** The page the service already drew for this job, or null when the app has to draw it. */
export function finishedPage(job: PrintJob): FinishedPage | null {
  const page: unknown = job.payload?.document
  if (typeof page !== 'object' || page === null) return null
  const { html, widthMm } = page as Record<string, unknown>
  if (typeof html !== 'string' || html.trim() === '') return null
  if (typeof widthMm !== 'number' || !Number.isFinite(widthMm) || widthMm <= 0) return null
  return { html, paperWidth: widthMm }
}

/** A page on the print window holds everything itself; it may not fetch or open anything. */
export function isAllowedPageRequest(url: string): boolean {
  return url.startsWith('data:')
}
