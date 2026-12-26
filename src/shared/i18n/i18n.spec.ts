import { describe, expect, it } from 'vitest'
import { isLanguage, messages, resolveLanguage, translate } from '.'

const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort()

describe('message files', () => {
  it('have the same keys', () => {
    expect(Object.keys(messages.tr).sort()).toEqual(Object.keys(messages.en).sort())
  })

  it('have no empty text and the same placeholders', () => {
    for (const key of Object.keys(messages.en) as (keyof typeof messages.en)[]) {
      expect(messages.en[key].trim()).not.toBe('')
      expect(messages.tr[key].trim()).not.toBe('')
      expect(placeholders(messages.tr[key])).toEqual(placeholders(messages.en[key]))
    }
  })

  it('keep Turkish characters', () => {
    expect(translate('tr', 'statusNotConnected')).toBe('Bağlı değil')
    expect(translate('tr', 'statusPrinterNotFound')).toBe('Yazıcı bulunamadı')
  })

  it('translate every connection status in both languages', () => {
    const keys = [
      'statusConnected',
      'statusConnecting',
      'statusNoInternet',
      'statusServerUnreachable',
      'statusPrinterNotFound',
    ] as const
    for (const key of keys) {
      expect(translate('en', key).length).toBeGreaterThan(0)
      expect(translate('tr', key).length).toBeGreaterThan(0)
    }
    expect(translate('en', 'statusConnected')).toBe('Connected')
    expect(translate('en', 'statusNoInternet')).toBe('No internet')
    expect(translate('en', 'statusServerUnreachable')).toBe('Server unreachable')
  })

  it('use the required wording when a device is removed', () => {
    expect(translate('en', 'deviceRevoked')).toBe('This PC was removed from the business')
    expect(translate('tr', 'deviceRevoked')).not.toBe('')
  })
})

describe('resolveLanguage', () => {
  it.each([
    ['tr-TR', 'tr'],
    ['tr', 'tr'],
    ['en-US', 'en'],
    ['de-DE', 'en'],
    ['', 'en'],
  ])('follows the system locale %s', (locale, expected) => {
    expect(resolveLanguage(undefined, locale)).toBe(expected)
  })

  it('prefers the chosen language', () => {
    expect(resolveLanguage('en', 'tr-TR')).toBe('en')
  })
})

describe('translate', () => {
  it('fills placeholders and leaves unknown ones', () => {
    expect(translate('en', 'version', { version: '1.0.0' })).toBe('Version 1.0.0')
    expect(translate('en', 'version')).toBe('Version {version}')
  })

  it('knows only the two languages', () => {
    expect(isLanguage('tr')).toBe(true)
    expect(isLanguage('de')).toBe(false)
    expect(isLanguage(undefined)).toBe(false)
  })
})
