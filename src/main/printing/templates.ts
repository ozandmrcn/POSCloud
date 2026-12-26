import { translate, type Language } from '../../shared/i18n'
import type { PrintJob, PrintJobLine, PrintJobPayload } from '../print-jobs-api'

/** Width the printer can actually mark, a bit narrower than the roll. */
const PRINTABLE_MM: Record<number, number> = { 58: 48, 80: 72 }

export function printableWidthMm(paperWidth: number): number {
  return PRINTABLE_MM[paperWidth] ?? 72
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

export function formatMoney(kurus: number, language: Language): string {
  return new Intl.NumberFormat(language === 'tr' ? 'tr-TR' : 'en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(kurus / 100)
}

function formatTime(iso: string, language: Language): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(language === 'tr' ? 'tr-TR' : 'en-GB', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date)
}

function line(text: string | null | undefined, className = ''): string {
  return text ? `<div class="${className}">${escapeHtml(text)}</div>` : ''
}

function row(left: string, right: string, className = ''): string {
  return `<div class="row ${className}"><span>${escapeHtml(left)}</span><span>${escapeHtml(right)}</span></div>`
}

function note(item: PrintJobLine): string {
  return item.note ? line(`* ${item.note}`, 'note') : ''
}

function kitchenLines(lines: PrintJobLine[]): string {
  return lines
    .map(
      (item) => `<div class="item">${line(`${item.quantity} x ${item.name}`)}${note(item)}</div>`,
    )
    .join('')
}

function receiptLines(lines: PrintJobLine[], language: Language): string {
  return lines
    .map((item) => {
      const total =
        item.lineTotalKurus === undefined ? '' : formatMoney(item.lineTotalKurus, language)
      return row(`${item.quantity} x ${item.name}`, total) + note(item)
    })
    .join('')
}

function totals(payload: PrintJobPayload, language: Language): string {
  const rows = [
    ['printDiscount', payload.discountTotalKurus, ''],
    ['printTotal', payload.totalKurus, 'total'],
    ['printPaid', payload.paidKurus, ''],
    ['printRemaining', payload.remainingKurus, ''],
  ] as const
  return rows
    .map(([key, value, className]) => {
      // A zero discount or remainder is noise; the total always shows.
      if (value === undefined || (value === 0 && key !== 'printTotal')) return ''
      return row(translate(language, key), formatMoney(value, language), className)
    })
    .join('')
}

function body(job: PrintJob, payload: PrintJobPayload, language: Language): string {
  const kitchen = job.kind === 'KITCHEN_TICKET'
  const receipt = job.kind === 'BILL_SUMMARY' || job.kind === 'PAYMENT_SLIP'
  const title =
    job.kind === 'BILL_SUMMARY'
      ? translate(language, 'printBillSummary')
      : job.kind === 'PAYMENT_SLIP'
        ? translate(language, 'printPaymentSlip')
        : job.kind === 'TEST'
          ? translate(language, 'printTestPage')
          : payload.stationName

  return [
    receipt ? line(payload.businessName, 'title') : '',
    line(title, 'title'),
    payload.reprint ? line(translate(language, 'printReprint'), 'flag') : '',
    job.late ? line(translate(language, 'printLate'), 'flag') : '',
    line(payload.tableName, kitchen ? 'big center' : 'center'),
    line(payload.billLabel, 'center'),
    line(payload.staffName, 'center'),
    line(formatTime(payload.createdAt, language), 'center'),
    '<hr>',
    kitchen ? kitchenLines(payload.lines) : receiptLines(payload.lines, language),
    line(payload.message, 'center'),
    receipt ? `<hr>${totals(payload, language)}` : '',
    '<hr>',
    line(payload.noFiscalValueText, 'fiscal'),
  ].join('')
}

/**
 * The whole page for one job. The text and money come from the server's snapshot; nothing is
 * computed here. Returns null when the job has no content to print.
 */
export function renderJobHtml(job: PrintJob, language: Language): string | null {
  const payload = job.payload
  if (!payload || !Array.isArray(payload.lines)) return null
  const width = printableWidthMm(job.paperWidth)
  const fontSize = job.paperWidth === 58 ? 11 : 13

  return `<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<style>
  * { margin: 0; padding: 0; }
  body { width: ${width}mm; font: ${fontSize}px/1.35 'Segoe UI', Arial, sans-serif; color: #000; overflow-wrap: anywhere; }
  .title { text-align: center; font-weight: 700; font-size: 1.3em; }
  .flag { text-align: center; font-weight: 700; font-size: 1.3em; border: 2px solid #000; margin: 2px 0; }
  .center { text-align: center; }
  .big { font-weight: 700; font-size: 1.6em; }
  .item { font-weight: 700; font-size: 1.5em; margin-bottom: 4px; }
  .note { font-size: 0.85em; font-weight: 400; padding-left: 8px; }
  .row { display: flex; justify-content: space-between; gap: 8px; }
  .row span:last-child { white-space: nowrap; }
  .total { font-weight: 700; font-size: 1.25em; }
  .fiscal { text-align: center; font-weight: 700; padding-bottom: 4mm; }
  hr { border: 0; border-top: 1px dashed #000; margin: 4px 0; }
</style>
</head>
<body>${body(job, payload, language)}</body>
</html>`
}
