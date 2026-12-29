import qrcode from 'qrcode-generator'
import { translate, type Language } from '../../shared/i18n'
import type { PrintJob, PrintJobLine, PrintJobPayload, TableCode } from '../print-jobs-api'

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

function sum(left: string, right: string, className = ''): string {
  return `<div class="sum ${className}"><span>${escapeHtml(left)}</span><span>${escapeHtml(right)}</span></div>`
}

/** One line of a receipt, in the quantity, item and amount columns. */
function cells(quantity: string, name: string, amount: string): string {
  return `<span>${escapeHtml(quantity)}</span><span>${escapeHtml(name)}</span><span>${escapeHtml(amount)}</span>`
}

function kitchenLines(lines: PrintJobLine[]): string {
  return lines
    .map((item) => {
      const note = item.note ? `<span class="note">${escapeHtml(item.note)}</span>` : ''
      return `<div class="dish"><span>${item.quantity}×</span><span>${escapeHtml(item.name)}</span>${note}</div>`
    })
    .join('')
}

function receiptLines(lines: PrintJobLine[], language: Language): string {
  const header = cells(
    translate(language, 'printQuantity'),
    translate(language, 'printItem'),
    translate(language, 'printAmount'),
  )
  const rows = lines.map((item) => {
    const total =
      item.lineTotalKurus === undefined ? '' : formatMoney(item.lineTotalKurus, language)
    const note = item.note ? `<span class="note">* ${escapeHtml(item.note)}</span>` : ''
    return `<div class="cols">${cells(String(item.quantity), item.name, total)}${note}</div>`
  })
  return `<div class="cols header">${header}</div>${rows.join('')}`
}

function totals(payload: PrintJobPayload, language: Language): string {
  const rows = [
    ['printDiscount', payload.discountTotalKurus, ''],
    ['printTotal', payload.totalKurus, 'total'],
    ['printPaid', payload.paidKurus, ''],
    ['printRemaining', payload.remainingKurus, 'strong'],
  ] as const
  return rows
    .map(([key, value, className]) => {
      // A zero discount or remainder is noise; the total always shows.
      if (value === undefined || (value === 0 && key !== 'printTotal')) return ''
      return sum(translate(language, key), formatMoney(value, language), className)
    })
    .join('')
}

function flags(job: PrintJob, payload: PrintJobPayload, language: Language): string {
  return [
    payload.reprint ? line(translate(language, 'printReprint'), 'flag') : '',
    job.late ? line(translate(language, 'printLate'), 'flag') : '',
  ].join('')
}

/** The table is what the kitchen looks for first, so it is the largest text on the ticket. */
function kitchenBody(job: PrintJob, payload: PrintJobPayload, language: Language): string {
  return [
    line(payload.stationName, 'station'),
    flags(job, payload, language),
    line(payload.tableName, 'table'),
    line(payload.billLabel, 'center'),
    `<div class="meta"><span>${escapeHtml(payload.staffName ?? '')}</span><span>${escapeHtml(formatTime(payload.createdAt, language))}</span></div>`,
    '<hr class="solid">',
    kitchenLines(payload.lines),
    line(payload.message, 'message'),
    line(payload.noFiscalValueText, 'fiscal'),
  ].join('')
}

/** Bill summaries, payment slips and the test page. */
function receiptBody(job: PrintJob, payload: PrintJobPayload, language: Language): string {
  const receipt = job.kind === 'BILL_SUMMARY' || job.kind === 'PAYMENT_SLIP'
  const title =
    job.kind === 'BILL_SUMMARY'
      ? translate(language, 'printBillSummary')
      : job.kind === 'PAYMENT_SLIP'
        ? translate(language, 'printPaymentSlip')
        : translate(language, 'printTestPage')

  return [
    receipt ? line(payload.businessName, 'business') : '',
    line(title, 'title'),
    flags(job, payload, language),
    '<hr>',
    `<div class="meta"><span class="strong">${escapeHtml(payload.tableName ?? '')}</span><span>${escapeHtml(formatTime(payload.createdAt, language))}</span></div>`,
    line(payload.billLabel),
    line(payload.staffName),
    '<hr>',
    receiptLines(payload.lines, language),
    receipt ? `<hr>${totals(payload, language)}` : '',
    line(payload.message, 'message'),
    line(payload.noFiscalValueText, 'fiscal'),
  ].join('')
}

/** Blank modules a scanner needs around the code. */
const QR_QUIET_MODULES = 4

/** Drawn as vector squares, so it stays sharp at any printer resolution. */
function qrSvg(text: string): string {
  const code = qrcode(0, 'M')
  code.addData(text)
  code.make()
  const count = code.getModuleCount()
  let path = ''
  for (let row = 0; row < count; row++) {
    for (let column = 0; column < count; column++) {
      if (!code.isDark(row, column)) continue
      path += `M${column + QR_QUIET_MODULES} ${row + QR_QUIET_MODULES}h1v1h-1z`
    }
  }
  const size = count + 2 * QR_QUIET_MODULES
  return `<svg class="qr" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><path d="${path}"/></svg>`
}

/** One block per table, with a dashed line to cut along. */
function tableCodesBody(payload: PrintJobPayload, codes: TableCode[]): string {
  const blocks = codes.map(
    (code) =>
      `<div class="code">${line(payload.businessName, 'business')}${line(code.tableName, 'table')}${qrSvg(code.url)}</div>`,
  )
  return blocks.join('') + line(payload.noFiscalValueText, 'fiscal')
}

function body(job: PrintJob, payload: PrintJobPayload, language: Language): string {
  if (job.kind === 'KITCHEN_TICKET') return kitchenBody(job, payload, language)
  // The message of such a job is for versions that cannot draw the codes.
  const codes = job.kind === 'TABLE_CODES' ? (payload.tableCodes ?? []) : []
  if (codes.length > 0) return tableCodesBody(payload, codes)
  return receiptBody(job, payload, language)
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
  body { width: ${width}mm; padding-bottom: 4mm; font: ${fontSize}px/1.35 'Segoe UI', Arial, sans-serif; color: #000; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
  .center { text-align: center; }
  .strong { font-weight: 700; }
  .business { text-align: center; font-weight: 700; font-size: 1.45em; }
  .title { text-align: center; font-weight: 700; }
  .station { background: #000; color: #fff; text-align: center; text-transform: uppercase; font-weight: 700; font-size: 1.3em; padding: 2px 0; }
  .flag { text-align: center; font-weight: 700; font-size: 1.3em; border: 2px solid #000; margin: 2px 0; }
  .table { text-align: center; font-weight: 800; font-size: 2.3em; line-height: 1.2; margin: 3px 0; }
  .meta, .sum { display: flex; justify-content: space-between; gap: 6px; }
  .meta span:last-child, .sum span:last-child { white-space: nowrap; }
  .dish { display: grid; grid-template-columns: 2.6em 1fr; column-gap: 4px; font-weight: 700; font-size: 1.5em; padding: 4px 0; border-bottom: 1px dashed #000; }
  .dish .note { grid-column: 2; font-size: 0.8em; font-weight: 600; border-left: 3px solid #000; padding-left: 5px; margin-top: 2px; }
  .cols { display: grid; grid-template-columns: 2.2em 1fr auto; column-gap: 6px; padding: 2px 0; }
  .cols span:nth-child(3) { text-align: right; white-space: nowrap; }
  .cols .note { grid-column: 2 / 4; font-size: 0.9em; }
  .header { font-weight: 700; border-bottom: 1px solid #000; }
  .total { font-weight: 800; font-size: 1.7em; border-top: 2px solid #000; border-bottom: 2px solid #000; margin: 4px 0; padding: 2px 0; }
  .message { text-align: center; margin-top: 6px; }
  .fiscal { text-align: center; font-weight: 700; border: 1px solid #000; padding: 2px; margin-top: 6px; }
  hr { border: 0; border-top: 1px dashed #000; margin: 5px 0; }
  hr.solid { border-top: 2px solid #000; }
  .code { break-inside: avoid; border-bottom: 1px dashed #000; padding: 4mm 0; }
  .qr { display: block; width: 80%; margin: 0 auto; fill: #000; }
</style>
</head>
<body>${body(job, payload, language)}</body>
</html>`
}
