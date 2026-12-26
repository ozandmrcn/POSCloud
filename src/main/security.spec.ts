import { describe, expect, it } from 'vitest'
import { contentSecurityPolicy } from './csp'
import { isAppUrl, isSafeExternalUrl } from './security'

describe('isSafeExternalUrl', () => {
  it('accepts https links', () => {
    expect(isSafeExternalUrl('https://example.com/help')).toBe(true)
  })

  it.each([
    'http://example.com',
    'file:///C:/Windows/System32/calc.exe',
    'javascript:alert(1)',
    'ms-settings:printers',
    'not a url',
    '',
  ])('refuses %s', (url) => {
    expect(isSafeExternalUrl(url)).toBe(false)
  })
})

describe('isAppUrl', () => {
  const file = 'file:///C:/app/out/renderer/index.html'

  it('matches the bundled page, with or without a hash', () => {
    expect(isAppUrl(file, file)).toBe(true)
    expect(isAppUrl(`${file}#settings`, file)).toBe(true)
  })

  it('refuses any other file', () => {
    expect(isAppUrl('file:///C:/app/out/renderer/other.html', file)).toBe(false)
    expect(isAppUrl('file://other-host/C:/app/out/renderer/index.html', file)).toBe(false)
  })

  it('matches the dev server by origin only', () => {
    expect(isAppUrl('http://localhost:5173/', 'http://localhost:5173')).toBe(true)
    expect(isAppUrl('http://localhost:5174/', 'http://localhost:5173')).toBe(false)
    expect(isAppUrl('https://example.com/', 'http://localhost:5173')).toBe(false)
  })
})

describe('contentSecurityPolicy', () => {
  it('blocks inline code and network access in production', () => {
    const policy = contentSecurityPolicy('production')
    expect(policy).toContain("default-src 'none'")
    expect(policy).toContain("connect-src 'none'")
    expect(policy).not.toContain('unsafe')
  })

  it('never allows eval', () => {
    expect(contentSecurityPolicy('development')).not.toContain('unsafe-eval')
  })
})
