import { describe, expect, it } from 'vitest'
import { parseApiUrl } from './api-url'

const release = { development: false }
const development = { development: true }

describe('parseApiUrl', () => {
  it('accepts https and drops the trailing slash', () => {
    expect(parseApiUrl('https://api.example.com/', release)).toBe('https://api.example.com')
    expect(parseApiUrl('https://api.example.com/pos', release)).toBe('https://api.example.com/pos')
  })

  it.each(['http://localhost:3000', 'http://127.0.0.1:3000'])(
    'accepts %s only in development',
    (value) => {
      expect(parseApiUrl(value, development)).toBe(value)
      expect(() => parseApiUrl(value, release)).toThrow('https')
    },
  )

  it.each(['http://api.example.com', 'http://localhost.example.com', 'ws://localhost'])(
    'refuses %s even in development',
    (value) => {
      expect(() => parseApiUrl(value, development)).toThrow('https')
    },
  )

  it.each([
    undefined,
    '',
    'api.example.com',
    'https://user:pass@api.example.com',
    'https://api.example.com?key=1',
  ])('refuses %s', (value) => {
    expect(() => parseApiUrl(value, release)).toThrow('POS_API_URL')
  })

  it('never repeats the value in the error', () => {
    expect(() => parseApiUrl('http://private-host.test', release)).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining('private-host') }),
    )
  })
})
