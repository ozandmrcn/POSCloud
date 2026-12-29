import { describe, expect, it } from 'vitest'
import type { PrintJob } from '../print-jobs-api'
import { finishedPage, isAllowedPageRequest } from './finished-page'

function job(document: unknown): PrintJob {
  return { payload: { document } } as unknown as PrintJob
}

describe('finishedPage', () => {
  it('takes the page and its width as they come, Turkish characters included', () => {
    const html = '<!doctype html><body>Çay şekersiz İ ğ</body>'
    expect(finishedPage(job({ html, widthMm: 58 }))).toEqual({ html, paperWidth: 58 })
    expect(finishedPage(job({ html, widthMm: 80 }))).toEqual({ html, paperWidth: 80 })
  })

  it('leaves the drawing to the app without a usable page', () => {
    expect(finishedPage(job(undefined))).toBeNull()
    expect(finishedPage(job(null))).toBeNull()
    expect(finishedPage(job({ html: '', widthMm: 80 }))).toBeNull()
    expect(finishedPage(job({ html: '<body></body>' }))).toBeNull()
    expect(finishedPage(job({ html: '<body></body>', widthMm: 0 }))).toBeNull()
    expect(finishedPage({ payload: null } as PrintJob)).toBeNull()
  })
})

describe('isAllowedPageRequest', () => {
  it('lets only inline data through', () => {
    expect(isAllowedPageRequest('data:text/html,x')).toBe(true)
    expect(isAllowedPageRequest('https://example.com/a.js')).toBe(false)
    expect(isAllowedPageRequest('http://example.com/a.png')).toBe(false)
    expect(isAllowedPageRequest('file:///C:/a.txt')).toBe(false)
    expect(isAllowedPageRequest('wss://example.com')).toBe(false)
  })
})
