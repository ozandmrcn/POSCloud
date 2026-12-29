import { describe, expect, it } from 'vitest'
import type { PrintJob } from '../print-jobs-api'
import { formatMoney, printableWidthMm, renderJobHtml } from './templates'

function job(overrides: Partial<PrintJob> = {}): PrintJob {
  return {
    id: '00000000-0000-4000-8000-000000000010',
    stationId: null,
    stationName: 'Mutfak',
    deviceId: null,
    printerName: 'POS-80',
    paperWidth: 80,
    copies: 1,
    kind: 'KITCHEN_TICKET',
    status: 'QUEUED',
    billId: null,
    receiptId: null,
    payload: {
      stationName: 'Mutfak',
      businessName: 'Cafe',
      tableName: 'Masa 4',
      billLabel: null,
      staffName: 'Ayşe',
      lines: [{ quantity: 2, name: 'Çay <şekersiz>', note: 'İnce belli', lineTotalKurus: 3000 }],
      totalKurus: 3000,
      reprint: false,
      createdAt: '2026-12-26T10:00:00.000Z',
      noFiscalValueText: 'MALİ DEĞERİ YOKTUR',
    },
    attempts: 0,
    errorCode: null,
    reprintOfId: null,
    late: false,
    createdAt: '2026-12-26T10:00:00.000Z',
    deliveredAt: null,
    printedAt: null,
    ...overrides,
  }
}

describe('renderJobHtml', () => {
  it('keeps Turkish characters and escapes text from the server', () => {
    const html = renderJobHtml(job(), 'tr')
    expect(html).toContain('<span>2×</span><span>Çay &lt;şekersiz&gt;</span>')
    expect(html).toContain('İnce belli')
    expect(html).toContain('MALİ DEĞERİ YOKTUR')
  })

  it('shows money on receipts and not on kitchen tickets', () => {
    expect(renderJobHtml(job(), 'tr')).not.toContain('30,00')
    expect(renderJobHtml(job({ kind: 'BILL_SUMMARY' }), 'tr')).toContain('30,00')
  })

  it('puts receipt lines in quantity, item and amount columns', () => {
    const html = renderJobHtml(job({ kind: 'BILL_SUMMARY' }), 'tr')
    expect(html).toContain('<span>Ad.</span><span>Ürün</span><span>Tutar</span>')
    expect(html).toContain('<span>2</span><span>Çay &lt;şekersiz&gt;</span><span>30,00</span>')
    expect(html).toContain('class="sum total"')
  })

  it('makes the table and the notes stand out on kitchen tickets', () => {
    const html = renderJobHtml(job(), 'tr')
    expect(html).toContain('<div class="table">Masa 4</div>')
    expect(html).toContain('<span class="note">İnce belli</span>')
  })

  it('marks late jobs', () => {
    expect(renderJobHtml(job({ late: true }), 'en')).toContain('LATE')
  })

  it('lays out both paper widths', () => {
    expect(renderJobHtml(job({ paperWidth: 58 }), 'en')).toContain('width: 48mm')
    expect(renderJobHtml(job({ paperWidth: 80 }), 'en')).toContain('width: 72mm')
    expect(printableWidthMm(58)).toBe(48)
  })

  it('draws a QR code for every table instead of the message', () => {
    const base = job().payload!
    const tableCodes = [
      { tableId: 't1', tableName: 'Bahçe 1', url: 'https://example.com/t/abc' },
      { tableId: 't2', tableName: 'Bahçe <2>', url: 'https://example.com/t/def' },
    ]
    const payload = { ...base, lines: [], message: 'Update the app', tableCodes }
    const html = renderJobHtml(job({ kind: 'TABLE_CODES', paperWidth: 58, payload }), 'tr') ?? ''

    expect(html.match(/<svg class="qr"/g)).toHaveLength(2)
    expect(html).toContain('Bahçe 1')
    expect(html).toContain('Bahçe &lt;2&gt;')
    expect(html).not.toContain('Update the app')
    expect(html).not.toContain('https://example.com')
  })

  it('has nothing to print without content', () => {
    expect(renderJobHtml(job({ payload: null }), 'en')).toBeNull()
  })

  it('formats money by language', () => {
    expect(formatMoney(123450, 'tr')).toBe('1.234,50')
    expect(formatMoney(123450, 'en')).toBe('1,234.50')
  })
})
