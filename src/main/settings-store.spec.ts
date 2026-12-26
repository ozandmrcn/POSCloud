import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readSettings, writeSettings } from './settings-store'

describe('settings store', () => {
  let folder: string
  let file: string

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'pos-cloud-'))
    file = join(folder, 'settings.json')
  })

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
  })

  it('returns the defaults when there is no file', () => {
    expect(readSettings(file)).toEqual({})
  })

  it('keeps what was written', () => {
    writeSettings(file, { language: 'tr' })
    expect(readSettings(file)).toEqual({ language: 'tr' })
  })

  it.each(['{ broken', 'null', '{"language":"de"}', '[]'])('ignores bad content %s', (content) => {
    writeFileSync(file, content, 'utf8')
    expect(readSettings(file)).toEqual({})
  })
})

describe('one-time flags', () => {
  it('keeps the tutorial and auto-start flags', () => {
    const folder = mkdtempSync(join(tmpdir(), 'pos-cloud-'))
    const path = join(folder, 'settings.json')
    writeSettings(path, { tutorialSeen: true, autoStartConfigured: true })
    expect(readSettings(path)).toEqual({ tutorialSeen: true, autoStartConfigured: true })
    rmSync(folder, { recursive: true, force: true })
  })
})

describe('update setting', () => {
  it('is off until the user turns it on', () => {
    const folder = mkdtempSync(join(tmpdir(), 'pos-cloud-'))
    const path = join(folder, 'settings.json')
    expect(readSettings(path).autoUpdate).toBeUndefined()
    writeSettings(path, { autoUpdate: true })
    expect(readSettings(path)).toEqual({ autoUpdate: true })
    writeSettings(path, { autoUpdate: false })
    expect(readSettings(path)).toEqual({})
    rmSync(folder, { recursive: true, force: true })
  })
})
