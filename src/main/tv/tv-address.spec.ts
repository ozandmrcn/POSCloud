import { describe, expect, it } from 'vitest'
import { isTvAddress, screenQuery, tvAddress } from './tv-address'

const web = 'https://app.example.com'

describe('isTvAddress', () => {
  it('allows the TV page with and without a language', () => {
    expect(isTvAddress(`${web}/tv`, web)).toBe(true)
    expect(isTvAddress(`${web}/tr/tv?device=a&screen=b`, web)).toBe(true)
  })

  it('refuses every other address', () => {
    expect(isTvAddress(`${web}/tr/login`, web)).toBe(false)
    expect(isTvAddress(`${web}/tv/other`, web)).toBe(false)
    expect(isTvAddress('https://example.org/tv', web)).toBe(false)
    expect(isTvAddress('http://app.example.com/tv', web)).toBe(false)
    expect(isTvAddress('file:///C:/tv', web)).toBe(false)
    expect(isTvAddress('not an address', web)).toBe(false)
  })
})

describe('screenQuery', () => {
  it('keeps only the chosen screen', () => {
    expect(screenQuery(`${web}/tr/tv?screen=b&device=a&x=1`)).toBe('device=a&screen=b')
    expect(screenQuery(`${web}/tr/tv`)).toBe('')
    expect(screenQuery(`${web}/tr/tv?device=a`)).toBe('')
  })
})

describe('tvAddress', () => {
  it('builds the address to open', () => {
    expect(tvAddress(web, '')).toBe(`${web}/tv`)
    expect(tvAddress(`${web}/`, 'device=a&screen=b')).toBe(`${web}/tv?device=a&screen=b`)
  })
})
